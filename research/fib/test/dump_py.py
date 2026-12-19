"""Parity check, step 1: fetch Deriv candles and run the scanner's Python fib_engine on them.
Writes research/fib/test/parity_<SYM>.json (candles + Python results) for research/fib/test/parity.mjs.

    /root/msnr-signal/.venv/bin/python research/fib/test/dump_py.py R_25 R_10 R_50
"""
import asyncio, json, sys, time
from pathlib import Path
sys.path.insert(0, "/root/msnr-signal")
import websockets
from engine import Candle
from fib_engine import FibEngine

WS = "wss://api.derivws.com/trading/v1/options/ws/public"
OUT = Path(__file__).resolve().parent


async def candles(ws, sym, gran, count):
    await ws.send(json.dumps({"ticks_history": sym, "adjust_start_time": 1, "count": count, "end": "latest",
                              "start": 1, "style": "candles", "granularity": gran}))
    m = json.loads(await asyncio.wait_for(ws.recv(), 40))
    if m.get("error"): raise RuntimeError(m["error"])
    return [Candle(int(c["epoch"]), float(c["open"]), float(c["high"]), float(c["low"]), float(c["close"])) for c in m["candles"]]


def fibs_of(e):
    return [dict(dir=f.dir, i1=f.i1, i0=f.i0, p1=f.p1, p0=f.p0, bos_idx=f.bos_idx, mss_idx=f.mss_idx, mss_px=f.mss_px,
                 n_ext=f.n_ext, n_sig=f.n_sig, end_idx=f.end_idx) for f in e.fibs]


async def main(syms):
    async with websockets.connect(WS, ping_interval=None, max_size=None) as ws:
        for sym in syms:
            now = time.time()
            h1 = [c for c in await candles(ws, sym, 3600, 2000) if c.t + 3600 <= now]
            m15 = [c for c in await candles(ws, sym, 900, 2000) if c.t + 900 <= now]
            out = dict(symbol=sym, h1=[c.__dict__ for c in h1], m15=[c.__dict__ for c in m15])
            for gate in (False, True):
                e = FibEngine(dict(mss15=gate)); e.replay(h1, m15)
                out["gate_on" if gate else "gate_off"] = dict(
                    fibs=fibs_of(e), signals=[{k: s[k] for k in ("t", "side", "entry", "sl", "tp")} | {"mss15_t": s["fib"]["mss15_t"]} for s in e.signals])
            (OUT / f"parity_{sym}.json").write_text(json.dumps(out))
            print(sym, len(h1), "1H", len(m15), "15M", "fibs", len(out["gate_off"]["fibs"]), "signals off/on",
                  len(out["gate_off"]["signals"]), len(out["gate_on"]["signals"]))

asyncio.run(main(sys.argv[1:] or ["R_25", "R_10", "R_50"]))
