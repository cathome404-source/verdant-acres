// Verdant Acres — config.js
// Every tuning number, crop, season, price, palette and layout constant
// lives here. The pure-logic modules (config / random / state / world)
// use no browser APIs so they can be imported in Node for smoke tests.

export const LOGICAL_W = 1280;
export const LOGICAL_H = 720;

// ---- Time ----
export const DAY_LENGTH_SEC = 45; // one in-game day lasts ~45 s of play
export const DAYS_PER_SEASON = 5;
export const SEASON_COUNT = 4;
export const YEAR_DAYS = DAYS_PER_SEASON * SEASON_COUNT; // 20

// ---- Seasons ----
export const SEASONS = [
  { id: 'spring', name: 'Spring', skyTop: '#7ec8f7', skyBottom: '#dff3ff',
    sun: '#ffd94d', ground: '#7ec850', groundDark: '#5da83c', accent: '#ffb7d5' },
  { id: 'summer', name: 'Summer', skyTop: '#3fa9f5', skyBottom: '#cfeeff',
    sun: '#ffdf3d', ground: '#69b844', groundDark: '#4f9a33', accent: '#ffe066' },
  { id: 'autumn', name: 'Autumn', skyTop: '#f7b267', skyBottom: '#ffe8c2',
    sun: '#ff9d2e', ground: '#b98a3e', groundDark: '#96692c', accent: '#ff7f2a' },
  { id: 'winter', name: 'Winter', skyTop: '#aebfd4', skyBottom: '#eef3f8',
    sun: '#fff3c4', ground: '#e8eef4', groundDark: '#c9d6e2', accent: '#9fc6e8' },
];

// ---- Crops (6) ----
// daysToMature: watered days at full speed needed to reach maturity.
// growth is tracked in half-day points: totalPoints = daysToMature * 2,
// a watered day adds 2 points at full speed, 1 at half speed, 0 when stalled.
// bestSeasons: full speed there; out of season (non-winter) = half speed;
// in winter every crop except Frost Carrot stalls completely.
export const CROPS = [
  { id: 'lettuce', name: 'Sunny Lettuce', daysToMature: 2, sellPrice: 8,  seedPrice: 4,
    bestSeasons: ['spring', 'summer', 'autumn'],
    leaf: '#7ed957', fruit: '#a8e063', desc: 'Grows in spring, summer and autumn.' },
  { id: 'tomato',  name: 'Ruby Tomato',  daysToMature: 3, sellPrice: 18, seedPrice: 8,
    bestSeasons: ['spring', 'summer'],
    leaf: '#3f9e3f', fruit: '#e63946', desc: 'Best in spring / summer.' },
  { id: 'corn',    name: 'Golden Corn',  daysToMature: 4, sellPrice: 30, seedPrice: 12,
    bestSeasons: ['summer'],
    leaf: '#4caf50', fruit: '#ffd60a', desc: 'Best in summer.' },
  { id: 'berry',   name: 'Berry Bush',   daysToMature: 5, sellPrice: 45, seedPrice: 15,
    bestSeasons: ['summer', 'autumn'],
    leaf: '#2e7d32', fruit: '#7b2fbe', desc: 'Best in summer / autumn.' },
  { id: 'pumpkin', name: 'Moon Pumpkin', daysToMature: 6, sellPrice: 60, seedPrice: 18,
    bestSeasons: ['autumn'],
    leaf: '#558b2f', fruit: '#ff8c1a', desc: 'Best in autumn.' },
  { id: 'carrot',  name: 'Frost Carrot', daysToMature: 3, sellPrice: 15, seedPrice: 6,
    bestSeasons: ['winter'],
    leaf: '#66bb6a', fruit: '#f5f0e6', desc: 'The winter crop.' },
];
export const CROP_COUNT = CROPS.length;
export function cropById(id) { return CROPS.find((c) => c.id === id) || null; }
export function cropIndex(id) { return CROPS.findIndex((c) => c.id === id); }

// ---- Economy ----
export const START_COINS = 50;
export const START_SEEDS = [5, 3, 2, 0, 0, 0]; // lettuce, tomato, corn, berry, pumpkin, carrot
export const BUY_QTY_1 = 1;
export const BUY_QTY_5 = 5;

// ---- Watering can ----
export const CAN_CAPACITY = 8;

// ---- Garden layout (logical 1280x720 coordinates) ----
export const TOP_BAR_H = 64;
export const BOTTOM_BAR_H = 116;
export const BOTTOM_BAR_Y = LOGICAL_H - BOTTOM_BAR_H; // 604

export const BED_COLS = 4;
export const BED_ROWS = 3;
export const BED_COUNT = BED_COLS * BED_ROWS; // 12
export const BED_W = 200;
export const BED_H = 104;
export const BED_GAP_X = 16;
export const BED_GAP_Y = 14;
export const BED_ORIGIN_X = 150;
export const BED_ORIGIN_Y = 168;

export function bedRect(index) {
  const col = index % BED_COLS;
  const row = Math.floor(index / BED_COLS);
  return {
    x: BED_ORIGIN_X + col * (BED_W + BED_GAP_X),
    y: BED_ORIGIN_Y + row * (BED_H + BED_GAP_Y),
    w: BED_W,
    h: BED_H,
  };
}
export function bedCenter(index) {
  const r = bedRect(index);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
}
export function bedAt(x, y) {
  for (let i = 0; i < BED_COUNT; i++) {
    const r = bedRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
  }
  return -1;
}

// Pond (refill spot), right of the beds.
export const POND = { x: 1036, y: 150, w: 216, h: 150 };
export function pondAt(x, y) {
  return x >= POND.x && x <= POND.x + POND.w && y >= POND.y && y <= POND.y + POND.h;
}
export function pondCenter() { return { x: POND.x + POND.w / 2, y: POND.y + POND.h / 2 }; }

// Fence line across the back of the garden.
export const FENCE_Y = 118;

// Gardener.
export const GARDENER_START = { x: 640, y: 560 };
export const GARDENER_SPEED = 240; // logical px per second (keyboard)
export const GARDENER_WALK_SPEED = 260; // logical px per second (click-to-walk)
export const GARDENER_RADIUS = 26;
export const POND_REFILL_RADIUS = 130; // R refills when this close to pond centre

// ---- Weeds & pests ----
export const MAX_WEEDS = 4;
export const MAX_PESTS = 2;
export const WEEDS_PER_DAY_MIN = 0;
export const WEEDS_PER_DAY_MAX = 2;
export const PEST_SPAWN_CHANCE = 0.4; // per day, if a growing crop exists

// ---- Levels: every 10 harvests raises the level ----
export const LEVELS = ['Sprout', 'Gardener', 'Green Thumb', 'Master Gardener'];
export const HARVESTS_PER_LEVEL = 10;
export function levelIndexFor(harvestCount) {
  return Math.min(LEVELS.length - 1, Math.floor(harvestCount / HARVESTS_PER_LEVEL));
}

// ---- HUD geometry (shared by main.js hit-testing and render.js drawing) ----
export const SEED_SLOT_W = 76;
export const SEED_SLOT_H = 88;
export const SEED_SLOT_Y = 620;
export const SEED_SLOT_X0 = 16;
export const SEED_SLOT_GAP = 6;
export function seedSlotRect(i) {
  return { x: SEED_SLOT_X0 + i * (SEED_SLOT_W + SEED_SLOT_GAP), y: SEED_SLOT_Y, w: SEED_SLOT_W, h: SEED_SLOT_H };
}
export function seedSlotAt(x, y) {
  for (let i = 0; i < CROP_COUNT; i++) {
    const r = seedSlotRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
  }
  return -1;
}
export const CAN_SLOT = { x: 530, y: 620, w: 80, h: 88 };
export const HARVEST_AREA = { x: 626, y: 624, w: 274, h: 84 };

// Bottom-bar buttons: Shop / Sell All / Sleep.
export const HUD_BUTTONS = {
  shop:    { x: 920,  y: 648, w: 96, h: 44, label: 'Shop' },
  sellAll: { x: 1024, y: 648, w: 96, h: 44, label: 'Sell All' },
  sleep:   { x: 1128, y: 648, w: 96, h: 44, label: 'Sleep' },
};
// Top-bar small buttons: Pause / Mute.
export const TOP_BUTTONS = {
  pause: { x: 1212, y: 18, w: 28, h: 28, label: 'II' },
  mute:  { x: 1244, y: 18, w: 28, h: 28, label: 'M' },
};
// Calendar strip (top bar).
export const CALENDAR = { x: 470, y: 8, w: 420, h: 48 };

// ---- Shop panel ----
// Right-of-centre and narrower than the old centred panel, so the left
// columns of beds (and their mature glowing crops) stay visible while
// the shop is open — the harvest screenshot reads as a harvest, not a UI.
export const SHOP_PANEL = { x: 680, y: 110, w: 560, h: 494 };
export const SHOP_ROW_H = 64;
export const SHOP_ROWS_Y0 = 196;
export const SHOP_CLOSE = { x: SHOP_PANEL.x + SHOP_PANEL.w - 44, y: SHOP_PANEL.y + 10, w: 32, h: 32 };
export function shopRowButtons(i) {
  const y = SHOP_ROWS_Y0 + i * SHOP_ROW_H + 12;
  return {
    buy1: { x: SHOP_PANEL.x + SHOP_PANEL.w - 168, y, w: 72, h: 40 },
    buy5: { x: SHOP_PANEL.x + SHOP_PANEL.w - 88,  y, w: 72, h: 40 },
  };
}
export function pointInRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

// ---- Year-complete rating ----
export function ratingFor(stats) {
  // stats: { coinsEarned, harvested, weedsCleared, pestsShooed }
  const score = stats.harvested + stats.coinsEarned / 40;
  if (score >= 60) return 'Legendary Gardener';
  if (score >= 40) return 'Master Gardener';
  if (score >= 25) return 'Green Thumb';
  if (score >= 12) return 'Skilled Gardener';
  if (score >= 5)  return 'Budding Gardener';
  return 'First Sprout';
}

// ---- Misc ----
export const BEST_KEY = 'verdant-acres-best-coins';
export const SEASON_BANNER_MS = 2600;
export const LEVEL_BANNER_MS = 2600;
