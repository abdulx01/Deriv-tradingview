import json

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv('CHARTVIEW_DATA', str(tmp_path))
    (tmp_path / 'storage.json').write_text(json.dumps({'msnr-chart:sym': '"R_50"', 'other': 'x'}))
    import importlib

    import backend.app as mod
    importlib.reload(mod)
    with TestClient(mod.app) as c:
        yield c


def test_imports_legacy_store_once(client):
    assert client.get('/api/storage').json() == {'deriv-chartview:sym': '"R_50"'}   # old prefix renamed


def test_patch_upserts_and_deletes_per_key(client):
    assert client.patch('/api/storage', json={'deriv-chartview:a': '1', 'deriv-chartview:b': '2'}).status_code == 200
    client.post('/api/storage', json={'deriv-chartview:a': '3', 'deriv-chartview:sym': None})   # sendBeacon path
    assert client.get('/api/storage').json() == {'deriv-chartview:a': '3', 'deriv-chartview:b': '2'}


@pytest.mark.parametrize('body', [{'evil': 'x'}, {'deriv-chartview:a': 5}, ['deriv-chartview:a'], {'deriv-chartview:' + 'k' * 300: 'x'}])
def test_rejects_bad_bodies(client, body):
    assert client.patch('/api/storage', json=body).status_code == 400


def test_rejects_non_json(client):
    assert client.patch('/api/storage', content=b'not json').status_code == 400


def test_renames_old_prefix_keys_already_in_the_db(tmp_path, monkeypatch):
    import importlib
    import sqlite3

    import backend.app as mod
    monkeypatch.setenv('CHARTVIEW_DATA', str(tmp_path))
    importlib.reload(mod)
    with sqlite3.connect(tmp_path / 'deriv-chartview.db') as con:
        con.execute('CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated REAL NOT NULL)')
        con.executemany('INSERT INTO kv VALUES (?, ?, 0)', [('msnr-chart:tf', '60'), ('msnr-chart:sym', '"old"'), ('deriv-chartview:sym', '"new"')])
    mod.migrate_legacy()
    with sqlite3.connect(tmp_path / 'deriv-chartview.db') as con:
        assert dict(con.execute('SELECT key, value FROM kv')) == {'deriv-chartview:tf': '60', 'deriv-chartview:sym': '"new"'}
