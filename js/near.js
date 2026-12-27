// Finds nearby businesses with OpenStreetMap data.
// Servers: two public ones whose rules allow small apps. The second is only used
// when the first doesn't answer. (The main OSM server asks apps to stay away.) We stay polite:
// one lookup per place per week (saved on the phone) and never two within 15 s.
// The browser identifies this site by itself; pages can't set a User-Agent.
import { findStore } from './engine.js';
import { later } from './core.js';

// How long a location is trusted, since it is only checked once.
export const FRESH = 120000;

const SERVERS = ['https://ovp.dresel.systems/api-na/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const RADIUS = 150, WEEK = 7 * 86400000, KEY = 'near-cache';
let lastCall = 0;

const TAGS = {
  fuel: 'gas', charging_station: 'gas', restaurant: 'dining', fast_food: 'dining', cafe: 'dining', ice_cream: 'dining', bar: 'dining', pub: 'dining', food_court: 'dining',
  pharmacy: 'drugstore', chemist: 'drugstore', supermarket: 'grocery', grocery: 'grocery', department_store: 'other', wholesale: 'wholesale', sports: 'sporting', outdoor: 'sporting',
  hotel: 'hotel', motel: 'hotel', hostel: 'hotel', cinema: 'other', theatre: 'other', clinic: 'medical', dentist: 'medical', doctors: 'medical',
};

const locate = () => new Promise((yes, no) => navigator.geolocation
  ? navigator.geolocation.getCurrentPosition(p => yes(p.coords), no, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 })
  : no(new Error('No location')));

const metres = (a, b) => {
  const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371000;
};

export function readPlaces(elements, here, state) {
  const seen = new Set();
  return elements.map(e => {
    const t = e.tags || {}, at = e.center || e;
    if (!t.name || at.lat == null) return null;
    const store = findStore(t.name, state) || (t.brand && findStore(t.brand, state));
    return { name: t.name, type: store?.cat || TAGS[t.amenity] || TAGS[t.shop] || TAGS[t.tourism] || 'other', away: Math.round(metres(here, at)) };
  }).filter(Boolean).sort((a, b) => a.away - b.away)
    .filter(p => !seen.has(p.name) && seen.add(p.name)).slice(0, 3);
}

const shown = () => new Promise(done => {
  if (!document.hidden) return done();
  document.addEventListener('visibilitychange', () => done(), { once: true });
});

export async function nearby(state) {
  if (!navigator.onLine) return [];
  const c = await locate(), at = Date.now();
  // About 10 metres of precision is enough to find a store.
  const here = { lat: +c.latitude.toFixed(4), lon: +c.longitude.toFixed(4) };
  let cache = {};
  try { cache = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* start fresh */ }
  const key = `${here.lat.toFixed(3)},${here.lon.toFixed(3)}`;
  if (cache[key] && Date.now() - cache[key].at < WEEK) return readPlaces(cache[key].found, here, state);
  if (Date.now() - lastCall < 15000) return [];
  lastCall = Date.now();
  // Wide enough that a saved answer still works from anywhere in the same small square.
  const near = `(around:${RADIUS + 60},${here.lat},${here.lon})[name]`;
  const query = `[out:json][timeout:10];(nwr${near}[shop];nwr${near}[amenity~"^(fuel|charging_station|restaurant|fast_food|cafe|ice_cream|bar|pub|food_court|pharmacy|cinema|theatre|clinic|dentist|doctors)$"];nwr${near}[tourism~"^(hotel|motel|hostel)$"];);out center tags 60;`;
  for (let i = 0; i < SERVERS.length; i++) {
    await shown();
    if (Date.now() - at > FRESH) return [];
    const stop = new AbortController(), cancel = later(() => stop.abort(), 12000);
    // Hiding the app stops the request. The same server is asked again on return.
    const hide = () => { i--; stop.abort(); };
    document.addEventListener('visibilitychange', hide, { once: true });
    try {
      const r = await fetch(SERVERS[i], { method: 'POST', body: new URLSearchParams({ data: query }), signal: stop.signal });
      if (!r.ok) continue;
      const found = (await r.json()).elements.map(e => ({ lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon, tags: { name: e.tags?.name, brand: e.tags?.brand, amenity: e.tags?.amenity, shop: e.tags?.shop, tourism: e.tags?.tourism } }));
      cache[key] = { at: Date.now(), found };
      const keep = Object.entries(cache).sort((a, b) => b[1].at - a[1].at).slice(0, 40);
      try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(keep))); } catch { /* full: fine */ }
      return readPlaces(found, here, state);
    } catch { /* try the next one */ } finally { cancel(); document.removeEventListener('visibilitychange', hide); }
  }
  return [];
}
