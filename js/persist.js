/* Mirrors every 'msnr-chart:*' localStorage key to the server (server.py -> data/storage.json), so settings
 * survive server restarts, a different port/host and cleared browser data. Must load before the other scripts.
 * Without server.py (any plain static server) it does nothing and localStorage alone is used.
 */
(function () {
  'use strict';
  var PFX = 'msnr-chart:', URL = 'api/storage', on = false, timer = null;

  function snapshot() {
    var o = {};
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(PFX) === 0) o[k] = localStorage.getItem(k); }
    return JSON.stringify(o);
  }
  function push() { clearTimeout(timer); timer = null; fetch(URL, { method: 'PUT', body: snapshot(), keepalive: true }).catch(function () {}); }
  function later() { if (on) { clearTimeout(timer); timer = setTimeout(push, 300); } }

  // Synchronous on purpose: app.js reads settings as soon as it runs, so the server copy must be in place first.
  try {
    var x = new XMLHttpRequest();
    x.open('GET', URL, false); x.send();
    if (x.status === 200) {
      var saved = JSON.parse(x.responseText), had = snapshot() !== '{}';
      Object.keys(saved).forEach(function (k) { if (k.indexOf(PFX) === 0) localStorage.setItem(k, saved[k]); });   // the file wins
      on = true;
      if (had) push();   // upload settings this browser had before the file existed (one-time migration)
    }
  } catch (e) {}
  if (!on) return;

  // One hook catches every write in app.js and drawings.js. shortcut: patches Storage.prototype; switch to a shared helper if more storage code is added.
  var set = Storage.prototype.setItem, rm = Storage.prototype.removeItem;
  Storage.prototype.setItem = function (k, v) { set.call(this, k, v); if (this === localStorage && String(k).indexOf(PFX) === 0) later(); };
  Storage.prototype.removeItem = function (k) { rm.call(this, k); if (this === localStorage && String(k).indexOf(PFX) === 0) later(); };
  addEventListener('pagehide', function () { if (timer) navigator.sendBeacon(URL, snapshot()); });   // flush a pending save on close
})();
