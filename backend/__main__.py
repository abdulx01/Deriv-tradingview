"""python -m backend [port] [host]   (defaults: 8090, 127.0.0.1)"""
import sys

import uvicorn

port = int(sys.argv[1]) if len(sys.argv) > 1 else 8090
host = sys.argv[2] if len(sys.argv) > 2 else '127.0.0.1'
print(f'deriv-chartview on http://{"localhost" if host == "127.0.0.1" else host}:{port}')
uvicorn.run('backend.app:app', host=host, port=port)
