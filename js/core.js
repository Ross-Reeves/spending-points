// Shared by every screen. app.js fills in render and commit.
export const app = { state: null, render() {}, commit() {} };
export const actions = {};

// The only timer in the app. It stops while the app is hidden and picks up where
// it left off, so nothing runs in the background. Returns a function that cancels it.
const timers = new Set();
const start = t => { t.began = Date.now(); t.id = setTimeout(() => { timers.delete(t); t.run(); }, t.left); };
const pause = t => { if (!t.id) return; clearTimeout(t.id); t.id = null; t.left = Math.max(0, t.left - (Date.now() - t.began)); };
export function later(run, ms) {
  const t = { run, left: ms, id: null };
  timers.add(t);
  if (!document.hidden) start(t);
  return () => { clearTimeout(t.id); timers.delete(t); };
}
document.addEventListener('visibilitychange', () => { for (const t of timers) if (document.hidden) pause(t); else if (!t.id) start(t); });
