// Verdant Acres — main.js
// Boot + the one game loop: fixed 1/60 s steps, input -> world -> render.
// Screens: title / play / paused / year-complete.
// URL params: ?seed=N fixes the RNG, ?shot=name stages a screenshot scene
// (see shots.js, written by the rendering executor) and sets window.__shotReady.
//
// Module interface for the rendering executor (render.js):
//   render.draw(ctx, state, view)
//     ctx   — 2d canvas context, already scaled to logical 1280x720
//     state — the game state (see state.js)
//     view  — { screen, shopOpen, pointer, hoverBed, time }
//   render.updateFx(state, dt) — optional; advances particles each frame.
//   render.onWater(state, bedIndex) / render.onHarvest(state, bedIndex) —
//     optional hooks the main loop calls so render can spawn droplets /
//     floating "+coins" text at the right bed.
// shots.js (rendering executor) must export:
//   stageShot(name, state) -> { screen } — builds a deterministic scene
//     from the real simulation for each screenshot name.

import { LOGICAL_W, LOGICAL_H, CAN_SLOT, HUD_BUTTONS, TOP_BUTTONS,
  seedSlotAt, pointInRect, shopRowButtons,
  SHOP_PANEL, SHOP_CLOSE, bedAt, pondAt,
  SEASON_BANNER_MS, LEVEL_BANNER_MS, CROPS } from './config.js';
import { seedFromQuery } from './random.js';
import { createState, resetGame } from './state.js';
import * as world from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import * as render from './render.js';

const STEP = 1 / 60;

function qs() {
  return (typeof window !== 'undefined' && window.location) ? window.location.search : '';
}
function shotParam() {
  const m = /(?:^|[?&])shot=([^&]*)/.exec(qs());
  return m ? decodeURIComponent(m[1]) : null;
}

export function boot() {
  const canvas = document.getElementById('game');
  const statusEl = document.getElementById('status');
  const ctx = canvas.getContext('2d');

  const seed = seedFromQuery(qs());
  const state = createState(seed);
  const input = createInput(canvas);
  input.attach();
  const audio = createAudio();
  audio.setMuted(state.muted);

  let shotMode = shotParam();
  let shotReady = false;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.floor(window.innerWidth * dpr);
    canvas.height = Math.floor(window.innerHeight * dpr);
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
  }
  window.addEventListener('resize', resize);
  resize();

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function showBanner(text, ms) {
    state.banner = { text, until: performance.now() + ms };
  }

  // Drain world events into sounds / banners / the status line.
  function drainEvents() {
    for (const ev of state.events.splice(0, state.events.length)) {
      if (ev.type === 'plant') audio.plant();
      else if (ev.type === 'water') { audio.water(); if (render.onWater) render.onWater(state, ev.bedIndex); }
      else if (ev.type === 'harvest') {
        audio.harvest();
        if (render.onHarvest) render.onHarvest(state, ev.bedIndex);
        if (ev.leveledUp) { audio.levelUp(); showBanner('Level up! You are now ' + world.levelName(state), LEVEL_BANNER_MS); }
      }
      else if (ev.type === 'weed') audio.click();
      else if (ev.type === 'pest') audio.click();
      else if (ev.type === 'refill') audio.water();
      else if (ev.type === 'buy') audio.coin();
      else if (ev.type === 'sell') { audio.coin(); showBanner('Sold harvest for +' + ev.total + ' coins!', 2000); }
      else if (ev.type === 'error') audio.error();
      else if (ev.type === 'season') { audio.season(); showBanner(ev.seasonName + ' has arrived', SEASON_BANNER_MS); }
      else if (ev.type === 'year-complete') { audio.season(); }
    }
  }

  function startGame() {
    resetGame(state);
    state.screen = 'play';
    setStatus('Day 1 of Spring. Plant seeds, water them, harvest for coins.');
    showBanner('Spring — Day 1', 2200);
  }

  // ---------- click handling ----------
  function handleClick(x, y) {
    audio.ensure();
    if (state.screen === 'title') { startGame(); return; }
    if (state.screen === 'done') { startGame(); return; }
    if (state.screen === 'paused') {
      if (pointInRect(x, y, TOP_BUTTONS.pause)) { state.screen = 'play'; }
      return;
    }
    // Play screen.
    if (pointInRect(x, y, TOP_BUTTONS.mute)) {
      state.muted = !state.muted; audio.setMuted(state.muted); return;
    }
    if (pointInRect(x, y, TOP_BUTTONS.pause)) { state.screen = 'paused'; return; }

    if (state.shopOpen) {
      if (pointInRect(x, y, SHOP_CLOSE)) { state.shopOpen = false; state.shopError = ''; return; }
      for (let i = 0; i < CROPS.length; i++) {
        const btns = shopRowButtons(i);
        if (pointInRect(x, y, btns.buy1)) { world.buySeed(state, i, 1); drainEvents(); return; }
        if (pointInRect(x, y, btns.buy5)) { world.buySeed(state, i, 5); drainEvents(); return; }
      }
      // Clicks inside the panel but not on a button do nothing.
      if (pointInRect(x, y, SHOP_PANEL)) return;
      state.shopOpen = false; // click outside closes the shop
      return;
    }

    if (pointInRect(x, y, HUD_BUTTONS.shop)) { state.shopOpen = true; audio.click(); return; }
    if (pointInRect(x, y, HUD_BUTTONS.sellAll)) { world.sellAll(state); drainEvents(); return; }
    if (pointInRect(x, y, HUD_BUTTONS.sleep)) { world.endDay(state); drainEvents(); return; }

    const slot = seedSlotAt(x, y);
    if (slot >= 0) { state.selectedSeed = slot; state.tool = 'seed'; audio.click(); return; }
    if (pointInRect(x, y, CAN_SLOT)) { state.tool = 'can'; audio.click(); return; }

    if (pondAt(x, y)) {
      if (state.pendingAction && state.gardener.moving) showBanner('Changed course — the last job was dropped', 1500);
      world.walkToPond(state); return;
    }
    const bed = bedAt(x, y);
    if (bed >= 0) {
      if (state.pendingAction && state.gardener.moving) showBanner('Changed course — the last job was dropped', 1500);
      world.walkToBed(state, bed); return;
    }
    // Click anywhere else: just walk there.
    if (state.pendingAction && state.gardener.moving) showBanner('Changed course — the last job was dropped', 1500);
    world.walkTo(state, x, y, null);
  }

  // ---------- key handling ----------
  function handlePressed(pressed) {
    for (const k of pressed) {
      audio.ensure();
      if (state.screen === 'title') {
        if (k === 'Enter' || k === ' ') startGame();
        continue;
      }
      if (state.screen === 'done') {
        if (k === 'Enter' || k === ' ') startGame();
        continue;
      }
      if (k === 'p') {
        state.screen = state.screen === 'paused' ? 'play' : 'paused';
        continue;
      }
      if (k === 'm') {
        state.muted = !state.muted; audio.setMuted(state.muted); continue;
      }
      if (state.screen !== 'play') continue;
      if (k >= '1' && k <= '6') { state.selectedSeed = Number(k) - 1; state.tool = 'seed'; }
      else if (k === '0' || k === 'w') { state.tool = 'can'; }
      else if (k === 'b') { state.shopOpen = !state.shopOpen; state.shopError = ''; }
      else if (k === 's') { world.sellAll(state); drainEvents(); }
      else if (k === ' ') { world.endDay(state); drainEvents(); }
      else if (k === 'r') {
        if (world.nearPond(state)) { world.refillCan(state); drainEvents(); }
        else { setStatus('Walk to the pond to refill the watering can.'); }
      }
    }
  }

  // ---------- fixed-step update ----------
  function update(dt) {
    if (state.banner && performance.now() > state.banner.until) state.banner = null;
    if (state.shakeShop > 0) state.shakeShop = Math.max(0, state.shakeShop - dt);

    const pressed = input.takePressed();
    // A throw in one click/key handler must never freeze the game: guard
    // the input drain so the loop keeps running and the error is logged.
    try {
      if (pressed.size > 0) handlePressed(pressed);
      for (const c of input.takeClicks()) handleClick(c.x, c.y);
    } catch (err) {
      console.error('Verdant Acres: input handler error (game continues)', err);
    }

    if (state.screen !== 'play') return;

    // Keyboard movement overrides click-to-walk. keyHeld is cleared each
    // frame first, so it is only true on frames a movement key is held.
    state.gardener.keyHeld = false;
    const dir = input.moveDir();
    if (dir.x !== 0 || dir.y !== 0) world.moveGardenerKeys(state, dir, dt);
    else if (!state.gardener.moving) state.gardener.walking = false;
    try {
      world.updateGardener(state, dt);
    } catch (err) {
      console.error('Verdant Acres: gardener update error (game continues)', err);
      state.gardener.moving = false;
      state.pendingAction = null;
    }
    let info = null;
    try {
      info = world.tickDayTimer(state, dt);
    } catch (err) {
      console.error('Verdant Acres: day-timer error (game continues)', err);
    }
    // Season banners/sounds come from the 'season' event drained below —
    // do not duplicate them here from `info`.
    if (info && info.yearComplete) {
      setStatus('Year complete! ' + state.rating + '. Press Enter to play again.');
    }
    if (render.updateFx) render.updateFx(state, dt);
    drainEvents();
  }

  // ---------- frame ----------
  let last = performance.now();
  let acc = 0;
  let framesPainted = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25; // tab-switch clamp
    acc += dt;
    let steps = 0;
    // Guard the whole step: one bad frame must never kill the loop.
    try {
      while (acc >= STEP && steps < 5) { update(STEP); acc -= STEP; steps += 1; }
    } catch (err) {
      console.error('Verdant Acres: update error (game continues)', err);
      acc = 0;
    }
    if (steps === 5) acc = 0;

    // Draw: scale logical 1280x720 to the window, letterboxed.
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = canvas.width / dpr;
    const ch = canvas.height / dpr;
    const scale = Math.min(cw / LOGICAL_W, ch / LOGICAL_H);
    const ox = (cw - LOGICAL_W * scale) / 2;
    const oy = (ch - LOGICAL_H * scale) / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#1d2b1a';
    ctx.fillRect(0, 0, cw, ch);
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
    const pointer = input.pointer();
    // In ?shot= mode the pointer sits at screen centre over a bed, which
    // used to float a "Click to water" hint across the staged screenshots.
    const hoverBed = shotMode ? -1 : (state.screen === 'play' ? bedAt(pointer.x, pointer.y) : -1);
    render.draw(ctx, state, {
      screen: state.screen,
      shopOpen: state.shopOpen,
      pointer,
      hoverBed,
      time: now / 1000,
    });
    framesPainted += 1;
    if (shotMode && !shotReady && framesPainted >= 2) {
      shotReady = true;
      window.__shotReady = true;
    }
  }

  // ---------- shot mode ----------
  async function initShot() {
    try {
      const shots = await import('./shots.js');
      const staged = shots.stageShot(shotMode, state);
      if (staged && staged.screen) state.screen = staged.screen;
    } catch (_e) {
      // shots.js missing (rendering executor hasn't landed yet) — fall back
      // to the plain title screen so the page still loads.
      state.screen = 'title';
    }
    requestAnimationFrame(frame);
  }

  if (shotMode) {
    // Stage the scene first, then start the loop.
    initShot();
  } else {
    requestAnimationFrame(frame);
  }
  setStatus('Verdant Acres — press Enter or click to start.');
}

// Auto-boot when loaded as a module from index.html.
if (typeof document !== 'undefined') {
  boot();
}
