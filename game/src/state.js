// Verdant Acres — state.js
// Creates the fresh game state and resets it. Pure data + guarded
// localStorage access only (no window/document at import time), so this
// module imports cleanly in Node for smoke tests.

import {
  BED_COUNT, START_COINS, START_SEEDS, CAN_CAPACITY, GARDENER_START,
  BEST_KEY, YEAR_DAYS,
} from './config.js';
import { createRng } from './random.js';

export function readBest() {
  try {
    if (typeof localStorage === 'undefined') return 0;
    const v = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch (_e) {
    return 0;
  }
}

export function writeBest(value) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(BEST_KEY, String(value));
  } catch (_e) { /* storage unavailable — best score just isn't saved */ }
}

// A single bed: { crop, weed }
// crop: { cropId, growth, wateredToday, pest, snowCap }
//   growth: half-day points (0 .. daysToMature*2); stage is derived in world.js
//   wateredToday: reset at each day end
//   pest: an aphid is sitting on it (stalls growth until shooed)
//   snowCap: drawn by render in winter on non-winter crops
// weed: true when a weed tuft blocks this bed
export function emptyBed() {
  return { crop: null, weed: false };
}

export function createState(seed) {
  const rng = createRng(seed);
  const state = {
    rng,
    seed: rng.seed,
    screen: 'title', // 'title' | 'play' | 'paused' | 'done'
    day: 1, // 1..20
    dayTime: 0, // seconds elapsed in the current day (0..DAY_LENGTH_SEC)
    coins: START_COINS,
    seeds: START_SEEDS.slice(),
    harvest: [0, 0, 0, 0, 0, 0],
    canWater: CAN_CAPACITY,
    selectedSeed: 0, // index into CROPS
    tool: 'seed', // 'seed' | 'can'
    beds: Array.from({ length: BED_COUNT }, () => emptyBed()),
    gardener: {
      x: GARDENER_START.x, y: GARDENER_START.y,
      tx: GARDENER_START.x, ty: GARDENER_START.y,
      moving: false, walking: false,
      facing: -1, // -1 left, 1 right
      wateringAnim: 0, // >0 while the watering animation plays
    },
    pendingAction: null, // { kind, bedIndex } run when the gardener arrives
    stats: { coinsEarned: 0, harvested: 0, weedsCleared: 0, pestsShooed: 0 },
    levelIndex: 0,
    best: readBest(),
    shopOpen: false,
    muted: false,
    banner: null, // { text, until } — until is a performance.now()-style ms stamp
    shakeShop: 0, // >0 while the shop panel shakes (denied buy)
    shopError: '', // 'not enough coins' message shown in the shop
    yearDone: false,
    rating: '',
    // Event flags the main loop consumes each frame (set by world.js,
    // cleared by main.js after playing sounds / showing banners).
    events: [],
  };
  return state;
}

// Reset an existing state object in place (keeps the same rng object when
// no new seed is given, so a restart stays deterministic under ?seed=N).
export function resetGame(state, seed) {
  const fresh = createState(seed === undefined ? state.seed : seed);
  // Keep the player's best-coins and mute preference across restarts.
  fresh.best = Math.max(state.best, fresh.best);
  fresh.muted = state.muted;
  for (const key of Object.keys(fresh)) state[key] = fresh[key];
  // Particles live on state.fx, which createState() never defines — so a
  // plain key-copy would keep the old run's particles (e.g. winter snow
  // drifting over a fresh spring game after restart). Drop them here.
  delete state.fx;
  state.screen = 'play';
  return state;
}

export { YEAR_DAYS };
