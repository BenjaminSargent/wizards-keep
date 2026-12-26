// Registers the copy of the game kept on the device (sw.js) and says when a newer version has been stored. No DOM here.
export const offline = { ready: false, fresh: false, failed: false };
const sw = navigator.serviceWorker, wanted = location.hostname !== 'localhost' || location.search.includes('offline'); // not while working on the game
export function start(updated) {
  if (!sw || !wanted) return;
  let had = !!sw.controller; offline.ready = had;
  sw.addEventListener('controllerchange', () => { offline.ready = true; if (had) { offline.fresh = true; updated(); } had = true; });
  sw.register('sw.js', { updateViaCache: 'none' }).then(r => { offline.reg = r; }).catch(() => { offline.failed = true; });
}
export const lookForUpdate = () => { offline.reg?.update().catch(() => {}); }; // no connection: try again next time
