// Verdant Acres — world.js
// The simulation ONLY: no drawing, no DOM, no audio calls. Every function
// takes the state and returns a small result object so the main loop can
// play sounds / show banners. Imports cleanly in Node for smoke tests.

import {
  CROPS, SEASONS, DAYS_PER_SEASON, YEAR_DAYS, DAY_LENGTH_SEC,
  CAN_CAPACITY, MAX_WEEDS, MAX_PESTS, WEEDS_PER_DAY_MIN, WEEDS_PER_DAY_MAX,
  PEST_SPAWN_CHANCE, LEVELS, HARVESTS_PER_LEVEL, levelIndexFor, ratingFor,
  bedCenter, pondCenter, GARDENER_WALK_SPEED, GARDENER_SPEED, POND_REFILL_RADIUS,
  POND,
} from './config.js';
import { writeBest } from './state.js';

// ---------- derived helpers ----------

export function seasonIndexForDay(day) {
  return Math.min(SEASONS.length - 1, Math.floor((day - 1) / DAYS_PER_SEASON));
}
export function seasonForDay(day) { return SEASONS[seasonIndexForDay(day)]; }
export function seasonOf(state) { return seasonForDay(state.day); }

// Growth speed multiplier for a crop in a season id:
// 1 = full speed, 0.5 = half speed, 0 = stalled.
// Lettuce grows everywhere; Frost Carrot is the only winter grower.
export function growthRate(cropId, seasonId) {
  const crop = CROPS.find((c) => c.id === cropId);
  if (!crop) return 0;
  if (crop.bestSeasons.includes(seasonId)) return 1;
  if (seasonId === 'winter') return 0;
  return 0.5;
}

// Visible stage 0..3 from growth points. total = daysToMature * 2 points.
export function cropStage(crop) {
  const def = CROPS.find((c) => c.id === crop.cropId);
  if (!def) return 0;
  const total = def.daysToMature * 2;
  return Math.min(3, Math.floor((crop.growth * 3) / total));
}
export function isMature(crop) {
  const def = CROPS.find((c) => c.id === crop.cropId);
  if (!def) return false;
  return crop.growth >= def.daysToMature * 2;
}
export function weedCount(state) { return state.beds.filter((b) => b.weed).length; }
export function pestCount(state) { return state.beds.filter((b) => b.crop && b.crop.pest).length; }
export function growingCropCount(state) { return state.beds.filter((b) => b.crop && !isMature(b.crop)).length; }

// ---------- tool actions (gardener is at the bed) ----------

export function plantBed(state, bedIndex) {
  const bed = state.beds[bedIndex];
  if (!bed) return { ok: false, reason: 'no-bed' };
  if (bed.weed) return { ok: false, reason: 'weed' };
  if (bed.crop) return { ok: false, reason: 'occupied' };
  const seedIdx = state.selectedSeed;
  if (state.seeds[seedIdx] <= 0) return { ok: false, reason: 'no-seeds' };
  state.seeds[seedIdx] -= 1;
  bed.crop = { cropId: CROPS[seedIdx].id, growth: 0, wateredToday: false, pest: false, snowCap: false };
  state.events.push({ type: 'plant', bedIndex });
  return { ok: true };
}

export function waterBed(state, bedIndex) {
  const bed = state.beds[bedIndex];
  if (!bed) return { ok: false, reason: 'no-bed' };
  if (!bed.crop) return { ok: false, reason: 'empty' };
  if (state.canWater <= 0) return { ok: false, reason: 'can-empty' };
  if (bed.crop.wateredToday) return { ok: false, reason: 'already-watered' };
  state.canWater -= 1;
  bed.crop.wateredToday = true;
  state.gardener.wateringAnim = 0.6; // seconds, render plays droplets
  state.events.push({ type: 'water', bedIndex });
  return { ok: true };
}

export function harvestBed(state, bedIndex) {
  const bed = state.beds[bedIndex];
  if (!bed) return { ok: false, reason: 'no-bed' };
  if (!bed.crop) return { ok: false, reason: 'empty' };
  if (!isMature(bed.crop)) return { ok: false, reason: 'not-mature' };
  const idx = CROPS.findIndex((c) => c.id === bed.crop.cropId);
  bed.crop = null;
  state.harvest[idx] += 1;
  state.stats.harvested += 1;
  const newLevel = levelIndexFor(state.stats.harvested);
  let leveledUp = false;
  if (newLevel > state.levelIndex) {
    state.levelIndex = newLevel;
    leveledUp = true;
  }
  state.events.push({ type: 'harvest', bedIndex, cropIndex: idx, leveledUp });
  return { ok: true, cropIndex: idx, leveledUp };
}

export function clearWeed(state, bedIndex) {
  const bed = state.beds[bedIndex];
  if (!bed) return { ok: false, reason: 'no-bed' };
  if (!bed.weed) return { ok: false, reason: 'no-weed' };
  bed.weed = false;
  state.stats.weedsCleared += 1;
  state.events.push({ type: 'weed', bedIndex });
  return { ok: true };
}

export function shooPest(state, bedIndex) {
  const bed = state.beds[bedIndex];
  if (!bed || !bed.crop) return { ok: false, reason: 'no-crop' };
  if (!bed.crop.pest) return { ok: false, reason: 'no-pest' };
  bed.crop.pest = false;
  state.stats.pestsShooed += 1;
  state.events.push({ type: 'pest', bedIndex });
  return { ok: true };
}

// Decide what the current tool does on a bed, honouring weeds/pests first.
export function doBedJob(state, bedIndex) {
  const bed = state.beds[bedIndex];
  if (!bed) return { ok: false, reason: 'no-bed' };
  if (bed.weed) return clearWeed(state, bedIndex);
  if (bed.crop && bed.crop.pest) return shooPest(state, bedIndex);
  if (bed.crop && isMature(bed.crop)) return harvestBed(state, bedIndex);
  if (state.tool === 'can') return waterBed(state, bedIndex);
  return plantBed(state, bedIndex);
}

export function refillCan(state) {
  if (state.canWater >= CAN_CAPACITY) return { ok: false, reason: 'full' };
  state.canWater = CAN_CAPACITY;
  state.events.push({ type: 'refill' });
  return { ok: true };
}

// ---------- economy ----------

export function buySeed(state, cropIndex, qty) {
  const crop = CROPS[cropIndex];
  if (!crop) return { ok: false, reason: 'no-crop' };
  const cost = crop.seedPrice * qty;
  if (state.coins < cost) {
    state.shakeShop = 0.4;
    state.shopError = 'not enough coins';
    state.events.push({ type: 'error', reason: 'coins' });
    return { ok: false, reason: 'coins', cost };
  }
  state.coins -= cost;
  state.seeds[cropIndex] += qty;
  state.shopError = '';
  state.events.push({ type: 'buy', cropIndex, qty, cost });
  return { ok: true, cost };
}

export function sellAll(state) {
  let total = 0;
  let count = 0;
  for (let i = 0; i < CROPS.length; i++) {
    if (state.harvest[i] > 0) {
      total += state.harvest[i] * CROPS[i].sellPrice;
      count += state.harvest[i];
      state.harvest[i] = 0;
    }
  }
  if (count === 0) return { ok: false, reason: 'empty', total: 0, count: 0 };
  state.coins += total;
  state.stats.coinsEarned += total;
  state.events.push({ type: 'sell', total, count });
  return { ok: true, total, count };
}

// ---------- day / season ----------

function spawnWeeds(state) {
  const current = weedCount(state);
  const room = MAX_WEEDS - current;
  if (room <= 0) return 0;
  const n = Math.min(room, state.rng.int(WEEDS_PER_DAY_MIN, WEEDS_PER_DAY_MAX));
  if (n <= 0) return 0;
  // Candidate beds: any bed without a weed already.
  const candidates = [];
  state.beds.forEach((b, i) => { if (!b.weed) candidates.push(i); });
  state.rng.shuffle(candidates);
  let spawned = 0;
  for (let k = 0; k < n && k < candidates.length; k++) {
    state.beds[candidates[k]].weed = true;
    spawned += 1;
  }
  return spawned;
}

function spawnPests(state) {
  if (pestCount(state) >= MAX_PESTS) return 0;
  const growing = [];
  state.beds.forEach((b, i) => {
    if (b.crop && !isMature(b.crop) && !b.crop.pest) growing.push(i);
  });
  if (growing.length === 0) return 0;
  if (!state.rng.chance(PEST_SPAWN_CHANCE)) return 0;
  const target = state.rng.pick(growing);
  state.beds[target].crop.pest = true;
  return 1;
}

function growCropsAtDayEnd(state) {
  const seasonId = seasonOf(state).id;
  for (const bed of state.beds) {
    const crop = bed.crop;
    if (!crop) continue;
    // A pest stalls growth for the day; an unwatered crop does not advance.
    if (crop.pest) { crop.wateredToday = false; continue; }
    if (crop.wateredToday) {
      const rate = growthRate(crop.cropId, seasonId);
      crop.growth += 2 * rate;
      // Winter snow cap on non-winter crops (visual flag for render).
      crop.snowCap = seasonId === 'winter' && crop.cropId !== 'carrot';
    } else {
      crop.snowCap = seasonId === 'winter' && crop.cropId !== 'carrot';
    }
    crop.wateredToday = false;
  }
}

// End the current day: grow crops, spawn weeds/pests, advance the calendar.
// Returns an info object the main loop uses for banners/sounds.
export function endDay(state) {
  growCropsAtDayEnd(state);
  const weeds = spawnWeeds(state);
  const pests = spawnPests(state);
  const prevSeason = seasonIndexForDay(state.day);
  state.day += 1;
  state.dayTime = 0;
  const info = { weeds, pests, seasonChanged: false, yearComplete: false };
  if (state.day > YEAR_DAYS) {
    state.yearDone = true;
    state.screen = 'done';
    state.rating = ratingFor(state.stats);
    if (state.coins > state.best) {
      state.best = state.coins;
      writeBest(state.best);
    }
    info.yearComplete = true;
    state.events.push({ type: 'year-complete' });
    return info;
  }
  const newSeason = seasonIndexForDay(state.day);
  if (newSeason !== prevSeason) {
    info.seasonChanged = true;
    info.seasonName = SEASONS[newSeason].name;
    state.events.push({ type: 'season', seasonName: SEASONS[newSeason].name });
  }
  return info;
}

// Advance the day clock; auto-ends the day at DAY_LENGTH_SEC.
export function tickDayTimer(state, dt) {
  if (state.screen !== 'play' || state.shopOpen) return null;
  state.dayTime += dt;
  if (state.dayTime >= DAY_LENGTH_SEC) return endDay(state);
  return null;
}

// ---------- gardener movement ----------

// Keyboard movement: dir {x, y} in -1..1. Clears any click target.
// The walk target is re-aimed AT the gardener's new position AFTER the
// move, and keyHeld is set, so updateGardener() cannot snap the gardener
// back toward the stale click target on the same frame (that snap-back
// is what used to net keyboard movement to zero).
export function moveGardenerKeys(state, dir, dt) {
  const g = state.gardener;
  if (dir.x === 0 && dir.y === 0) return;
  g.moving = true;
  g.walking = true;
  g.keyHeld = true;
  state.pendingAction = null;
  g.x += dir.x * GARDENER_SPEED * dt;
  g.y += dir.y * GARDENER_SPEED * dt;
  if (dir.x !== 0) g.facing = dir.x > 0 ? 1 : -1;
  clampGardener(state);
  // Re-aim the walk target at where the gardener now stands, so the
  // click-to-walk stepper has nothing stale to pull toward.
  g.tx = g.x; g.ty = g.y;
}

// Click-to-walk: set a target; optionally a job to run on arrival.
export function walkTo(state, x, y, pendingAction) {
  const g = state.gardener;
  g.tx = x; g.ty = y;
  g.moving = true;
  g.walking = true;
  state.pendingAction = pendingAction || null;
}

export function walkToBed(state, bedIndex) {
  const c = bedCenter(bedIndex);
  // Stand just below the bed so the gardener doesn't cover the crop.
  walkTo(state, c.x, c.y + 86, { kind: 'bed', bedIndex });
}
export function walkToPond(state) {
  const c = pondCenter();
  walkTo(state, c.x - 40, c.y + POND.h / 2 + 30, { kind: 'pond' });
}

export function nearPond(state) {
  const c = pondCenter();
  const dx = state.gardener.x - c.x;
  const dy = state.gardener.y - c.y;
  return Math.hypot(dx, dy) <= POND_REFILL_RADIUS;
}

// Step the walk each fixed tick. Runs the pending action on arrival.
export function updateGardener(state, dt) {
  const g = state.gardener;
  if (g.wateringAnim > 0) g.wateringAnim = Math.max(0, g.wateringAnim - dt);
  // While a movement key is held, keyboard velocity owns the gardener:
  // the click-to-walk stepper must not pull toward any target this frame.
  if (g.keyHeld) return;
  if (!g.moving) return;
  const dx = g.tx - g.x;
  const dy = g.ty - g.y;
  const dist = Math.hypot(dx, dy);
  const step = GARDENER_WALK_SPEED * dt;
  if (dist <= step) {
    g.x = g.tx; g.y = g.ty;
    g.moving = false;
    g.walking = false;
    const action = state.pendingAction;
    state.pendingAction = null;
    if (action) {
      if (action.kind === 'bed') {
        const res = doBedJob(state, action.bedIndex);
        if (!res.ok) state.events.push({ type: 'error', reason: res.reason });
      } else if (action.kind === 'pond') refillCan(state);
    }
    return;
  }
  g.x += (dx / dist) * step;
  g.y += (dy / dist) * step;
  if (dx !== 0) g.facing = dx > 0 ? 1 : -1;
  clampGardener(state);
}

function clampGardener(state) {
  const g = state.gardener;
  // Keep the gardener inside the garden area (below the fence, above the HUD).
  g.x = Math.max(30, Math.min(1250, g.x));
  g.y = Math.max(140, Math.min(600, g.y));
}

// ---------- misc ----------

export function levelName(state) { return LEVELS[state.levelIndex]; }
export function timeOfDay(state) { return Math.min(1, state.dayTime / DAY_LENGTH_SEC); }
