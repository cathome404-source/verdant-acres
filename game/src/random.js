// Verdant Acres — random.js
// Seeded RNG (mulberry32) + small helpers. Pure functions, no browser APIs,
// so this module imports cleanly in Node for smoke tests.
// `?seed=N` in the page URL fixes the seed; unseeded runs use a random seed.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Create a fresh RNG object. Accepts a number, a numeric string, or nothing
// (random seed from time + Math.random).
export function createRng(seed) {
  let s;
  if (seed === undefined || seed === null || seed === '') {
    s = (Date.now() ^ (Math.floor(Math.random() * 0xFFFFFFFF) >>> 0)) >>> 0;
  } else if (typeof seed === 'string') {
    s = 0;
    for (let i = 0; i < seed.length; i++) s = ((s * 31) + seed.charCodeAt(i)) >>> 0;
  } else {
    s = seed >>> 0;
  }
  const next = mulberry32(s);
  return {
    seed: s,
    next,
    // Float in [0, 1).
    float() { return next(); },
    // Integer in [min, max] inclusive.
    int(min, max) { return min + Math.floor(next() * (max - min + 1)); },
    // True with probability p (0..1).
    chance(p) { return next() < p; },
    // Random element of a non-empty array.
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
    // In-place Fisher-Yates shuffle, returns the same array.
    shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    },
  };
}

// Parse `?seed=N` from a query string (or window.location.search).
export function seedFromQuery(query) {
  if (!query) return null;
  const m = /(?:^|[?&])seed=([^&]*)/.exec(query);
  if (!m) return null;
  const v = decodeURIComponent(m[1]);
  if (v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : v;
}
