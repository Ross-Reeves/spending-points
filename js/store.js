// Everything is saved in this phone's own storage (IndexedDB). Nothing is sent anywhere.
import { freshState } from './data.js';

const open = () => new Promise((yes, no) => {
  const r = indexedDB.open('spending-points', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('app');
  r.onsuccess = () => yes(r.result);
  r.onerror = () => no(r.error);
});
let db;

export async function load() {
  db = await open();
  navigator.storage?.persist?.().catch(() => {});
  const saved = await new Promise((yes, no) => {
    const r = db.transaction('app').objectStore('app').get('state');
    r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error);
  });
  return { ...freshState(), ...(saved || {}) };
}

export async function save(state) {
  const put = () => new Promise((yes, no) => {
    const t = db.transaction('app', 'readwrite');
    t.objectStore('app').put(state, 'state');
    t.oncomplete = yes; t.onerror = t.onabort = () => no(t.error);
  });
  // iOS can close storage while the app sleeps, so reopen once if needed.
  try { await put(); } catch { db = await open(); await put(); }
}
