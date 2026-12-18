#!/usr/bin/env python3
"""Static file server plus a tiny settings store, so drawings and tool settings survive
server restarts, port/host changes and cleared browser storage.

GET  /api/storage -> the saved {key: value} object (data/storage.json)
PUT  /api/storage -> replace it with the request body (a JSON object of strings)
"""
import json, os, sys, tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(ROOT, 'data', 'storage.json')
MAX_BODY = 20 * 1024 * 1024


def load():
    try:
        with open(DATA, encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return {}


def save(obj):
    os.makedirs(os.path.dirname(DATA), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(DATA), suffix='.tmp')
    with os.fdopen(fd, 'w', encoding='utf-8') as f:
        json.dump(obj, f)
    os.replace(tmp, DATA)  # atomic: a crash mid-write never leaves a half-written file


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        # Without this the browser may keep running old JS/CSS after an update; 'no-cache' still allows a quick 304.
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()

    def _json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == '/api/storage':
            return self._json(200, load())
        if self.path.startswith('/data/'):  # the store is served only through the API
            return self.send_error(404)
        super().do_GET()

    def do_PUT(self):
        if self.path != '/api/storage':
            return self.send_error(404)
        n = int(self.headers.get('Content-Length') or 0)
        if not 0 < n <= MAX_BODY:
            return self.send_error(413)
        try:
            obj = json.loads(self.rfile.read(n))
            if not isinstance(obj, dict) or not all(isinstance(k, str) and isinstance(v, str) for k, v in obj.items()):
                raise ValueError
        except ValueError:
            return self.send_error(400)
        save(obj)
        self._json(200, {'ok': True})

    do_POST = do_PUT  # navigator.sendBeacon can only POST


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8090
    host = sys.argv[2] if len(sys.argv) > 2 else '127.0.0.1'
    print(f'MSNR Chart on http://{"localhost" if host == "127.0.0.1" else host}:{port}  (settings: {DATA})')
    ThreadingHTTPServer((host, port), partial(Handler, directory=ROOT)).serve_forever()
