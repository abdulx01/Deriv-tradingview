"""deriv-chartview backend: per-key settings store (SQLite) + serves the built web app.

GET   /api/storage  -> {key: value} of everything saved
PATCH /api/storage  -> {key: value | null}: upsert, null deletes. POST does the same (navigator.sendBeacon can only POST).
"""
import json
import os
import sqlite3
import time
from contextlib import asynccontextmanager, closing
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parent.parent


def load_dotenv(path: Path) -> None:
    """Load simple KEY=value entries without overriding an explicit environment."""
    if not path.exists():
        return
    for raw in path.read_text(encoding='utf-8').splitlines():
        line = raw.strip()
        if not line or line.startswith('#'):
            continue
        if line.startswith('export '):
            line = line[7:].lstrip()
        if '=' not in line:
            continue
        key, value = line.split('=', 1)
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {'"', "'"}:
            value = value[1:-1]
        if key:
            os.environ.setdefault(key, value)


load_dotenv(ROOT / '.env')
DATA_DIR = Path(os.environ.get('CHARTVIEW_DATA', ROOT / 'data'))
DB = DATA_DIR / 'deriv-chartview.db'
LEGACY = DATA_DIR / 'storage.json'          # the old server.py store
DIST = ROOT / 'web' / 'dist'
PFX = 'deriv-chartview:'
OLD_PFX = 'msnr-chart:'                    # key prefix of the first version (MSNR Chart)
MAX_BODY = 20 * 1024 * 1024
MAX_KEY = 256


def db() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(DB)
    con.execute('CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated REAL NOT NULL)')
    return con


def renamed(k: str) -> str:
    return PFX + k[len(OLD_PFX):] if k.startswith(OLD_PFX) else k


def migrate_legacy() -> None:
    """One-time carry-over of the old app's data: import data/storage.json, rename old-prefix keys."""
    with closing(db()) as con, con:
        if LEGACY.exists() and not con.execute('SELECT 1 FROM kv LIMIT 1').fetchone():
            old = json.loads(LEGACY.read_text(encoding='utf-8'))
            con.executemany('INSERT OR IGNORE INTO kv VALUES (?, ?, ?)',
                            [(renamed(k), v, time.time()) for k, v in old.items() if isinstance(k, str) and isinstance(v, str) and k.startswith(OLD_PFX)])
        rows = con.execute('SELECT key, value, updated FROM kv WHERE key LIKE ?', (OLD_PFX + '%',)).fetchall()
        con.executemany('INSERT OR IGNORE INTO kv VALUES (?, ?, ?)', [(renamed(k), v, u) for k, v, u in rows])   # a newer key already there wins
        con.executemany('DELETE FROM kv WHERE key = ?', [(k,) for k, _, _ in rows])


@asynccontextmanager
async def lifespan(_app):
    migrate_legacy()
    yield


app = FastAPI(title='deriv-chartview', docs_url=None, redoc_url=None, lifespan=lifespan)


def telegram_token() -> str | None:
    token = os.environ.get('TELEGRAM_BOT_TOKEN', '').strip()
    if token.lower().startswith('bot'):
        token = token[3:]
    return token or None


@app.get('/api/telegram/status')
def telegram_status() -> dict:
    configured = bool(telegram_token() and os.environ.get('TELEGRAM_CHAT_ID'))
    return {'configured': configured, 'message': 'Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID' if not configured else 'Telegram bot is configured'}


@app.post('/api/telegram/send')
async def telegram_send(request: Request) -> dict:
    token = telegram_token()
    chat_id = os.environ.get('TELEGRAM_CHAT_ID')
    if not token or not chat_id:
        raise HTTPException(503, 'Telegram is not configured on the backend')
    try:
        body = await request.json()
    except ValueError:
        raise HTTPException(400, 'invalid JSON')
    message = body.get('message') if isinstance(body, dict) else None
    if not isinstance(message, str) or not message.strip() or len(message) > 4096:
        raise HTTPException(400, 'message must be a non-empty string of at most 4096 characters')
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.post(
                f'https://api.telegram.org/bot{token}/sendMessage',
                data={'chat_id': chat_id, 'text': message, 'disable_web_page_preview': 'true'},
            )
        payload = response.json()
    except (httpx.HTTPError, ValueError) as error:
        raise HTTPException(502, f'Telegram request failed: {error}')
    if response.status_code != 200 or not payload.get('ok'):
        raise HTTPException(502, 'Telegram rejected the message')
    return {'ok': True}


@app.get('/api/storage')
def get_storage() -> dict:
    with closing(db()) as con:
        return dict(con.execute('SELECT key, value FROM kv'))


@app.api_route('/api/storage', methods=['PATCH', 'POST'])
async def patch_storage(request: Request) -> dict:
    body = await request.body()
    if not 0 < len(body) <= MAX_BODY:
        raise HTTPException(413 if body else 400)
    try:
        obj = json.loads(body)
    except ValueError:
        raise HTTPException(400, 'invalid JSON')
    if not isinstance(obj, dict) or not all(
            isinstance(k, str) and k.startswith(PFX) and len(k) <= MAX_KEY and (v is None or isinstance(v, str))
            for k, v in obj.items()):
        raise HTTPException(400, f'expected {{"{PFX}...": string | null}}')
    now = time.time()
    with closing(db()) as con, con:
        con.executemany('DELETE FROM kv WHERE key = ?', [(k,) for k, v in obj.items() if v is None])
        con.executemany('INSERT INTO kv VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated = excluded.updated',
                        [(k, v, now) for k, v in obj.items() if v is not None])
    return {'ok': True, 'saved': len(obj)}


if DIST.exists():    # production: one server for app + API. In development, Vite serves the app and proxies /api.
    app.mount('/', StaticFiles(directory=DIST, html=True), name='web')
