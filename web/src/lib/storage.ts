// Settings and drawings live in localStorage under 'deriv-chartview:*'. With the backend running they are mirrored
// to it key by key, so they survive cleared browser data and a different port. Writes go per key: two open tabs no longer overwrite each other's keys.
export const PFX = 'deriv-chartview:';
const OLD_PFX = 'msnr-chart:';   // first version's prefix: its keys are renamed once
const API = '/api/storage';

export const LS = {
  get<T>(k: string, d: T): T {
    try { const v = localStorage.getItem(PFX + k); return v === null ? d : (JSON.parse(v) as T); } catch { return d; }
  },
  set(k: string, v: unknown) { try { localStorage.setItem(PFX + k, JSON.stringify(v)); } catch { /* quota: keep running */ } },
};

let synced = false;
const dirty = new Set<string>();
let timer = 0;

function flush(beacon = false) {
  clearTimeout(timer); timer = 0;
  const keys = [...dirty]; dirty.clear();
  if (!keys.length) return;
  const body = JSON.stringify(Object.fromEntries(keys.map((k) => [k, localStorage.getItem(k)])));   // null = deleted
  if (beacon) navigator.sendBeacon(API, new Blob([body], { type: 'application/json' }));
  else fetch(API, { method: 'PATCH', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {
    keys.forEach((k) => dirty.add(k));   // server down: retry with the next write
  });
}
function mark(k: string) {
  if (!synced || !k.startsWith(PFX)) return;
  dirty.add(k);
  clearTimeout(timer); timer = window.setTimeout(flush, 300);
}

// Must run before anything reads settings: the server copy wins over this browser's.
export async function initStorage() {
  for (const k of Object.keys(localStorage).filter((x) => x.startsWith(OLD_PFX))) {
    const nk = PFX + k.slice(OLD_PFX.length);
    if (localStorage.getItem(nk) === null) localStorage.setItem(nk, localStorage.getItem(k)!);
    localStorage.removeItem(k);
  }
  try {
    const r = await fetch(API);
    if (!r.ok) return;
    const saved: Record<string, string> = await r.json();
    const local = Object.keys(localStorage).filter((k) => k.startsWith(PFX));
    for (const [k, v] of Object.entries(saved)) if (k.startsWith(PFX)) localStorage.setItem(k, v);
    synced = true;
    local.filter((k) => !(k in saved)).forEach(mark);    // upload what only this browser had
  } catch { /* no backend: localStorage alone */ }
  // shortcut: patches Storage.prototype so the drawing engine's own writes are mirrored too; pass it a store if more storage code appears.
  const set = Storage.prototype.setItem, rm = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k: string, v: string) { set.call(this, k, v); if (this === localStorage) mark(String(k)); };
  Storage.prototype.removeItem = function (k: string) { rm.call(this, k); if (this === localStorage) mark(String(k)); };
  addEventListener('pagehide', () => flush(true));
}
