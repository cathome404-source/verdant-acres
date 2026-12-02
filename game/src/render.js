// Verdant Acres — render.js
// ALL drawing: sky, hills, trees, fence, paths, pond, soil beds, crops
// per stage, gardener with watering can, weeds, pests, particles, HUD
// (top bar, calendar, inventories, buttons), shop panel, banners, and the
// title / paused / year-complete screens. Fresh code from SPEC.md.
//
//   draw(ctx, state, view)   ctx pre-scaled to logical 1280x720;
//                            view = { screen, shopOpen, pointer, hoverBed, time }
//   updateFx(state, dt)      advance particles (delegates to particles.js)
//   onWater(state, bedIndex) / onHarvest(state, bedIndex)
//                            hooks called from the main loop's event drain.

import {
  LOGICAL_W, LOGICAL_H, SEASONS, CROPS, cropById,
  BED_COUNT, bedRect, bedCenter, POND, FENCE_Y,
  TOP_BAR_H, BOTTOM_BAR_H, BOTTOM_BAR_Y,
  SEED_SLOT_X0, seedSlotRect, CAN_SLOT, HARVEST_AREA,
  HUD_BUTTONS, TOP_BUTTONS, CALENDAR, SHOP_PANEL, SHOP_ROW_H,
  SHOP_ROWS_Y0, SHOP_CLOSE, shopRowButtons, CAN_CAPACITY,
  DAYS_PER_SEASON,
} from './config.js';
import { seasonOf, cropStage, isMature, timeOfDay, levelName } from './world.js';
import * as fx from './particles.js';

// ---------- tiny helpers ----------

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function ellipse(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Deterministic speckles: same bed always looks the same.
function hash(i, k) {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

function leaf(ctx, x, y, len, wid, angle, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(wid, -len * 0.45, 0, -len);
  ctx.quadraticCurveTo(-wid, -len * 0.45, 0, 0);
  ctx.fill();
  ctx.restore();
}

function text(ctx, s, x, y, size, color, align, weight) {
  ctx.font = (weight || 'bold') + ' ' + size + 'px sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function textOutline(ctx, s, x, y, size, color, align, weight, outline) {
  ctx.font = (weight || 'bold') + ' ' + size + 'px sans-serif';
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 5);
  ctx.strokeStyle = outline || 'rgba(40,30,10,0.85)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

// ---------- public hooks ----------

export function updateFx(state, dt) { fx.updateFx(state, dt); }

export function onWater(state, bedIndex) {
  const c = bedCenter(bedIndex);
  fx.spawnWater(state, c.x, c.y - 6);
}

export function onHarvest(state, bedIndex) {
  const c = bedCenter(bedIndex);
  fx.spawnSparkle(state, c.x, c.y, 14);
}

// ---------- sky / background ----------

function drawSky(ctx, state, time) {
  const season = seasonOf(state);
  const tod = timeOfDay(state);
  const g = ctx.createLinearGradient(0, 0, 0, 300);
  g.addColorStop(0, season.skyTop);
  g.addColorStop(1, season.skyBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, LOGICAL_W, 300);

  // Sun on an arc across the sky; morning low-left, midday high, evening low-right.
  const sunX = 120 + tod * 1040;
  const sunY = 150 - Math.sin(tod * Math.PI) * 105;
  const glow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 130);
  glow.addColorStop(0, season.sun);
  glow.addColorStop(0.35, season.sun + 'cc');
  glow.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 140, sunY - 140, 280, 280);
  ctx.fillStyle = season.sun;
  ellipse(ctx, sunX, sunY, 34, 34);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ellipse(ctx, sunX - 10, sunY - 10, 14, 10);

  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  const clouds = [
    { x: 180, y: 66, s: 1.0 }, { x: 520, y: 44, s: 0.75 }, { x: 830, y: 88, s: 1.15 },
    { x: 1120, y: 52, s: 0.85 }, { x: 340, y: 118, s: 0.6 },
  ];
  for (const c of clouds) {
    const cx = ((c.x + time * 7 * c.s) % 1420) - 70;
    ctx.save();
    ctx.translate(cx, c.y);
    ctx.scale(c.s, c.s);
    ellipse(ctx, 0, 0, 42, 17);
    ellipse(ctx, -30, 6, 28, 13);
    ellipse(ctx, 30, 6, 30, 14);
    ellipse(ctx, 4, -11, 26, 14);
    ctx.restore();
  }

  // Time-of-day tint: morning gold, midday clear, evening amber.
  let tint = null;
  if (tod < 0.25) tint = 'rgba(255,190,80,0.10)';
  else if (tod > 0.72) tint = 'rgba(255,140,50,0.16)';
  else if (tod > 0.55) tint = 'rgba(255,170,80,0.07)';
  if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H); }
}

function drawHillsTrees(ctx, state) {
  const season = seasonOf(state);
  const winter = season.id === 'winter';
  // Distant hills.
  ctx.fillStyle = winter ? '#b9c9d8' : '#8fce6e';
  ctx.beginPath();
  ctx.moveTo(0, 168);
  ctx.quadraticCurveTo(220, 96, 470, 160);
  ctx.quadraticCurveTo(700, 216, 940, 150);
  ctx.quadraticCurveTo(1140, 104, 1280, 156);
  ctx.lineTo(1280, 220); ctx.lineTo(0, 220);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = winter ? '#a8bccd' : '#6db356';
  ctx.beginPath();
  ctx.moveTo(0, 180);
  ctx.quadraticCurveTo(320, 128, 640, 176);
  ctx.quadraticCurveTo(960, 218, 1280, 168);
  ctx.lineTo(1280, 220); ctx.lineTo(0, 220);
  ctx.closePath(); ctx.fill();

  // Tree line: a row of varied trees along the horizon.
  for (let i = 0; i < 16; i++) {
    const x = 24 + i * 80 + hash(i, 3) * 30;
    const s = 0.8 + hash(i, 7) * 0.55;
    const y = 148 + hash(i, 11) * 14;
    drawTree(ctx, x, y, s, season);
  }
}

function drawTree(ctx, x, y, s, season) {
  const winter = season.id === 'winter';
  const autumn = season.id === 'autumn';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // Trunk.
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(-4, -6, 8, 22);
  // Canopy: three stacked blobs.
  const cols = winter ? ['#dfe9f2', '#cddcec', '#e8eff6']
    : autumn ? ['#e8862a', '#d95d1e', '#f2a93b']
    : ['#3e8f3a', '#57a83f', '#2f7a2e'];
  ctx.fillStyle = cols[0];
  ellipse(ctx, -14, -16, 17, 15);
  ctx.fillStyle = cols[1];
  ellipse(ctx, 14, -16, 17, 15);
  ctx.fillStyle = cols[2];
  ellipse(ctx, 0, -30, 20, 17);
  if (winter) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ellipse(ctx, 0, -40, 13, 5);
    ellipse(ctx, -14, -26, 10, 4);
  }
  if (season.id === 'spring') {
    // Blossom dots.
    ctx.fillStyle = '#ffb7d5';
    ellipse(ctx, -10, -34, 4, 3);
    ellipse(ctx, 10, -26, 4, 3);
    ellipse(ctx, 2, -18, 3.5, 3);
  }
  ctx.restore();
}

function drawFence(ctx, state) {
  const winter = seasonOf(state).id === 'winter';
  const y = FENCE_Y;
  // Two rails.
  ctx.fillStyle = '#a9804e';
  ctx.fillRect(0, y + 6, LOGICAL_W, 8);
  ctx.fillRect(0, y + 30, LOGICAL_W, 8);
  ctx.fillStyle = '#8a6a3e';
  ctx.fillRect(0, y + 12, LOGICAL_W, 2);
  ctx.fillRect(0, y + 36, LOGICAL_W, 2);
  // Posts.
  for (let x = 8; x < LOGICAL_W; x += 86) {
    ctx.fillStyle = '#b98d58';
    ctx.beginPath();
    ctx.moveTo(x, y - 6);
    ctx.lineTo(x + 14, y - 6);
    ctx.lineTo(x + 14, y + 48);
    ctx.lineTo(x, y + 48);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a6a3e';
    ctx.beginPath();
    ctx.moveTo(x, y - 6); ctx.lineTo(x + 7, y - 14); ctx.lineTo(x + 14, y - 6);
    ctx.closePath(); ctx.fill();
    if (winter) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 1, y - 8, 16, 5);
      ctx.fillRect(x - 1, y + 4, 16, 3);
    }
  }
  if (winter) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(0, y + 5, LOGICAL_W, 3);
  }
}

function drawGround(ctx, state) {
  const season = seasonOf(state);
  const winter = season.id === 'winter';
  ctx.fillStyle = season.ground;
  ctx.fillRect(0, FENCE_Y + 48, LOGICAL_W, BOTTOM_BAR_Y - (FENCE_Y + 48));
  // Grass tufts / texture speckles.
  ctx.fillStyle = season.groundDark;
  for (let i = 0; i < 130; i++) {
    const x = hash(i, 21) * LOGICAL_W;
    const y = FENCE_Y + 56 + hash(i, 22) * (BOTTOM_BAR_Y - FENCE_Y - 66);
    const s = 2 + hash(i, 23) * 3;
    ctx.fillRect(x, y, s, 1.6);
  }
  if (winter) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(0, FENCE_Y + 48, LOGICAL_W, BOTTOM_BAR_Y - (FENCE_Y + 48));
    ctx.fillStyle = 'rgba(210,225,240,0.8)';
    for (let i = 0; i < 60; i++) {
      const x = hash(i, 31) * LOGICAL_W;
      const y = FENCE_Y + 56 + hash(i, 32) * (BOTTOM_BAR_Y - FENCE_Y - 66);
      ellipse(ctx, x, y, 8 + hash(i, 33) * 14, 3);
    }
  }
  // Dirt paths between the bed rows and to the pond.
  ctx.fillStyle = winter ? '#d8c9a8' : '#c9a86a';
  ctx.fillRect(0, 168 + 104 + 4, LOGICAL_W, 10); // between row 0 and row 1
  ctx.fillRect(0, 168 + 2 * 104 + 14 + 4, LOGICAL_W, 10); // between row 1 and row 2
  ctx.fillRect(1000, 168, 24, 380); // vertical path to the pond
  ctx.fillStyle = 'rgba(120,85,40,0.35)';
  for (let i = 0; i < 40; i++) {
    const x = hash(i, 41) * LOGICAL_W;
    const y = 168 + 104 + 4 + hash(i, 42) * 10;
    ctx.fillRect(x, y, 5, 2);
  }
}

function drawPond(ctx, state, time) {
  const winter = seasonOf(state).id === 'winter';
  const p = POND;
  // Sandy bank.
  ctx.fillStyle = winter ? '#dfe8f0' : '#d9c08a';
  rr(ctx, p.x - 8, p.y - 6, p.w + 16, p.h + 14, 46);
  ctx.fill();
  // Water.
  const g = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
  if (winter) { g.addColorStop(0, '#bcd6e8'); g.addColorStop(1, '#8fb4d4'); }
  else { g.addColorStop(0, '#5ec2f0'); g.addColorStop(1, '#2a86d8'); }
  ctx.fillStyle = g;
  rr(ctx, p.x, p.y, p.w, p.h, 42);
  ctx.fill();
  // Sky glint.
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(p.x + 60, p.y + 34, 46, 12, -0.25, 0, Math.PI * 2);
  ctx.fill();
  // Animated ripple lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const yy = p.y + 62 + i * 26;
    const xx = p.x + 40 + i * 40;
    const wob = Math.sin(time * 1.4 + i * 1.7) * 6;
    ctx.beginPath();
    ctx.moveTo(xx, yy + wob);
    ctx.quadraticCurveTo(xx + 26, yy - 5 + wob, xx + 52, yy + wob);
    ctx.stroke();
  }
  // Reeds at the far edge.
  ctx.strokeStyle = winter ? '#9aa78a' : '#3f7d33';
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i++) {
    const x = p.x + 14 + i * 12;
    const h = 22 + hash(i, 51) * 14;
    ctx.beginPath();
    ctx.moveTo(x, p.y + 4);
    ctx.quadraticCurveTo(x + 4, p.y - h * 0.6, x + 2, p.y - h);
    ctx.stroke();
  }
  if (winter) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(p.x + 150, p.y + 20, 40, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Label.
  textOutline(ctx, 'POND', p.x + p.w / 2, p.y + p.h - 14, 13, '#ffffff', 'center', 'bold', 'rgba(20,60,100,0.8)');
}

// ---------- beds & crops ----------

function drawBed(ctx, state, i, time) {
  const r = bedRect(i);
  const bed = state.beds[i];
  const winter = seasonOf(state).id === 'winter';
  const watered = bed.crop && bed.crop.wateredToday;
  // Wooden frame.
  ctx.fillStyle = '#8a6a3e';
  rr(ctx, r.x - 5, r.y - 5, r.w + 10, r.h + 10, 10);
  ctx.fill();
  ctx.fillStyle = '#a9804e';
  rr(ctx, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 9);
  ctx.fill();
  // Soil.
  const g = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
  if (watered) { g.addColorStop(0, '#4a2f1a'); g.addColorStop(1, '#5e3d22'); }
  else { g.addColorStop(0, '#7a5230'); g.addColorStop(1, '#8f6538'); }
  ctx.fillStyle = g;
  rr(ctx, r.x, r.y, r.w, r.h, 8);
  ctx.fill();
  // Furrows.
  ctx.strokeStyle = watered ? 'rgba(30,18,8,0.55)' : 'rgba(60,35,15,0.45)';
  ctx.lineWidth = 3;
  for (let f = 0; f < 4; f++) {
    const y = r.y + 18 + f * 22;
    ctx.beginPath();
    ctx.moveTo(r.x + 8, y);
    ctx.quadraticCurveTo(r.x + r.w / 2, y + 4, r.x + r.w - 8, y);
    ctx.stroke();
  }
  // Speckles.
  for (let k = 0; k < 26; k++) {
    const x = r.x + 6 + hash(i, k * 2 + 1) * (r.w - 12);
    const y = r.y + 6 + hash(i, k * 2 + 2) * (r.h - 12);
    ctx.fillStyle = hash(i, k * 3 + 5) < 0.5 ? 'rgba(40,22,8,0.5)' : 'rgba(210,170,110,0.45)';
    ctx.fillRect(x, y, 2.4, 2.4);
  }
  // Dry cracks on an unwatered bed with a crop.
  if (bed.crop && !watered) {
    ctx.strokeStyle = 'rgba(35,20,8,0.7)';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 3; k++) {
      const x = r.x + 30 + hash(i, k * 7 + 9) * (r.w - 60);
      const y = r.y + 14 + hash(i, k * 7 + 10) * (r.h - 40);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 8, y + 5);
      ctx.lineTo(x + 15, y + 3);
      ctx.stroke();
    }
  }
  // Winter snow dusting on the soil.
  if (winter) {
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(r.x + 2, r.y + 2, r.w - 4, 10);
    for (let k = 0; k < 6; k++) {
      ellipse(ctx, r.x + 12 + hash(i, k + 61) * (r.w - 24), r.y + 8 + hash(i, k + 62) * 8, 7, 3);
    }
  }
}

function drawCrop(ctx, state, i, time) {
  const bed = state.beds[i];
  if (!bed.crop) return;
  const crop = bed.crop;
  const def = cropById(crop.cropId);
  const stage = cropStage(crop);
  const c = bedCenter(i);
  const dry = !crop.wateredToday && stage > 0;
  const mature = isMature(crop);

  // Soft shadow under the crop.
  ctx.fillStyle = 'rgba(30,20,8,0.28)';
  ellipse(ctx, c.x, c.y + 34, 44 + stage * 8, 9);

  const sway = Math.sin(time * 1.6 + i * 1.3) * (dry ? 0.5 : 2);
  ctx.save();
  ctx.translate(c.x, c.y + 30);
  ctx.rotate(sway * 0.01);
  const droop = dry ? 0.5 : 0; // drooped leaves when thirsty

  if (stage === 0) {
    // Seed mound with a few dots.
    ctx.fillStyle = '#5e3d22';
    ellipse(ctx, 0, 0, 26, 9);
    ctx.fillStyle = '#3a2412';
    ellipse(ctx, -8, -3, 3, 2.4);
    ellipse(ctx, 4, -4, 3, 2.4);
    ellipse(ctx, 12, -2, 3, 2.4);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ellipse(ctx, -12, -5, 2, 1.4);
  } else if (stage === 1) {
    // Two small leaves.
    leaf(ctx, 0, 0, 22, 8, -0.7 - droop * 0.4, def.leaf);
    leaf(ctx, 0, 0, 22, 8, -2.44 + droop * 0.4, def.leaf);
    ctx.fillStyle = '#7a5230';
    ellipse(ctx, 0, 0, 12, 4);
  } else {
    drawGrowingCrop(ctx, def, stage, mature, droop, time, i);
  }
  ctx.restore();

  // Mature glow + sparkles.
  if (mature) {
    const pulse = 0.5 + 0.3 * Math.sin(time * 3 + i);
    const glow = ctx.createRadialGradient(c.x, c.y - 10, 4, c.x, c.y - 10, 62);
    glow.addColorStop(0, 'rgba(255,240,150,' + (0.5 * pulse) + ')');
    glow.addColorStop(1, 'rgba(255,240,150,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(c.x - 62, c.y - 72, 124, 124);
    // Twinkling sparkles (deterministic positions, animated alpha).
    for (let k = 0; k < 4; k++) {
      const sx = c.x - 34 + hash(i, k * 5 + 71) * 68;
      const sy = c.y - 52 + hash(i, k * 5 + 72) * 60;
      const a = 0.35 + 0.6 * Math.abs(Math.sin(time * 2.4 + k * 1.9 + i));
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = '#fff6a8';
      ctx.beginPath();
      ctx.moveTo(sx, sy - 5);
      ctx.quadraticCurveTo(sx, sy, sx + 5, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy + 5);
      ctx.quadraticCurveTo(sx, sy, sx - 5, sy);
      ctx.quadraticCurveTo(sx, sy, sx, sy - 5);
      ctx.fill();
      ctx.restore();
    }
  }

  // Snow cap on stalled winter crops.
  if (crop.snowCap) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ellipse(ctx, c.x, c.y - 26 - stage * 8, 20 + stage * 4, 7);
    ellipse(ctx, c.x - 10, c.y - 20 - stage * 8, 8, 4);
  }
}

function drawGrowingCrop(ctx, def, stage, mature, droop, time, bedIndex) {
  const big = stage === 3;
  const s = big ? 1.35 : 1.0;
  ctx.save();
  ctx.scale(s, s);
  switch (def.id) {
    case 'lettuce': {
      // Layered leafy head.
      leaf(ctx, 0, -2, 30, 13, -0.9 - droop * 0.3, '#5da83c');
      leaf(ctx, 0, -2, 30, 13, -2.24 + droop * 0.3, '#5da83c');
      leaf(ctx, 0, -4, 34, 14, -1.57, '#7ed957');
      ctx.fillStyle = '#a8e063';
      ellipse(ctx, -8, -16, 12, 10);
      ellipse(ctx, 8, -16, 12, 10);
      ellipse(ctx, 0, -24, 13, 11);
      if (big) {
        ctx.fillStyle = '#c9f29b';
        ellipse(ctx, -5, -28, 7, 6);
        ellipse(ctx, 6, -26, 6, 5);
      }
      break;
    }
    case 'tomato': {
      // Vine with red tomatoes.
      ctx.strokeStyle = '#2f7a2e';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-4, -22, 0, -40); ctx.stroke();
      leaf(ctx, -2, -14, 20, 8, -0.8 - droop * 0.4, '#3f9e3f');
      leaf(ctx, 2, -22, 20, 8, -2.3 + droop * 0.4, '#3f9e3f');
      leaf(ctx, 0, -34, 18, 7, -1.57, '#57b24a');
      const fruits = big ? [[-14, -18], [12, -24], [0, -38]] : [[-8, -16], [8, -22]];
      for (const [fx0, fy0] of fruits) {
        ctx.fillStyle = '#e63946';
        ellipse(ctx, fx0, fy0, 8, 8);
        ctx.fillStyle = '#ff6b6b';
        ellipse(ctx, fx0 - 2.5, fy0 - 2.5, 3, 2.4);
        ctx.fillStyle = '#2f7a2e';
        ctx.fillRect(fx0 - 1, fy0 - 10, 2, 4);
      }
      break;
    }
    case 'corn': {
      // Tall stalks with yellow cobs.
      for (const off of [-12, 0, 12]) {
        ctx.strokeStyle = '#3f9e3f';
        ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(off, 0); ctx.quadraticCurveTo(off + 3, -26, off, -46); ctx.stroke();
        leaf(ctx, off, -18, 22, 7, -0.7 - droop * 0.3, '#4caf50');
        leaf(ctx, off, -30, 20, 7, -2.4 + droop * 0.3, '#66bb6a');
      }
      const cobs = big ? [[-12, -26], [0, -32], [12, -26]] : [[0, -28]];
      for (const [cx, cy] of cobs) {
        ctx.fillStyle = '#ffd60a';
        rr(ctx, cx - 6, cy - 12, 12, 24, 6); ctx.fill();
        ctx.fillStyle = '#ffb703';
        for (let k = 0; k < 3; k++) ctx.fillRect(cx - 4, cy - 8 + k * 7, 8, 1.6);
        ctx.fillStyle = '#8bc34a';
        leaf(ctx, cx - 6, cy + 8, 14, 5, -0.9, '#66bb6a');
        leaf(ctx, cx + 6, cy + 8, 14, 5, -2.2, '#66bb6a');
      }
      break;
    }
    case 'berry': {
      // Bushy shrub with purple berry clusters.
      ctx.fillStyle = '#2e7d32';
      ellipse(ctx, -16, -12, 18, 14);
      ellipse(ctx, 16, -12, 18, 14);
      ellipse(ctx, 0, -24, 20, 16);
      ctx.fillStyle = '#43a047';
      ellipse(ctx, -6, -28, 12, 9);
      ellipse(ctx, 10, -20, 11, 8);
      const berries = big ? [[-18, -14], [0, -34], [18, -16], [-6, -8], [10, -30]] : [[-12, -14], [12, -18]];
      for (const [bx, by] of berries) {
        ctx.fillStyle = '#7b2fbe';
        ellipse(ctx, bx, by, 5.5, 5.5);
        ctx.fillStyle = '#b388eb';
        ellipse(ctx, bx - 1.5, by - 1.5, 2, 1.6);
      }
      break;
    }
    case 'pumpkin': {
      // Big orange pumpkin with ridges + curling vine.
      leaf(ctx, -6, -6, 26, 10, -0.6 - droop * 0.3, '#558b2f');
      leaf(ctx, 8, -6, 26, 10, -2.5 + droop * 0.3, '#6da544');
      ctx.strokeStyle = '#558b2f';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -4); ctx.quadraticCurveTo(14, -22, 26, -14); ctx.stroke();
      const pw = big ? 34 : 24;
      const ph = big ? 26 : 19;
      ctx.fillStyle = '#ff8c1a';
      ellipse(ctx, 0, -2, pw, ph);
      ctx.fillStyle = '#e56b00';
      ctx.beginPath(); ctx.ellipse(-pw * 0.45, -2, pw * 0.16, ph * 0.85, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(pw * 0.45, -2, pw * 0.16, ph * 0.85, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffb347';
      ellipse(ctx, -8, -10, 10, 6);
      ctx.fillStyle = '#4a7c2f';
      ctx.fillRect(-2, -ph - 6, 4, 8);
      if (big) {
        ctx.fillStyle = '#ff8c1a';
        ellipse(ctx, -pw + 4, 2, 12, 9);
      }
      break;
    }
    case 'carrot': {
      // Feathery green tops + pale frost carrot tips in the soil.
      for (let k = 0; k < 4; k++) {
        const a = -0.5 - k * 0.55 - droop * 0.3;
        leaf(ctx, (k - 1.5) * 6, -2, 26, 6, a, k % 2 ? '#66bb6a' : '#81c784');
      }
      const tips = big ? [[-12, 2], [0, 4], [12, 2]] : [[0, 3]];
      for (const [tx, ty] of tips) {
        ctx.fillStyle = '#f5f0e6';
        ctx.beginPath();
        ctx.moveTo(tx - 5, ty - 4);
        ctx.lineTo(tx + 5, ty - 4);
        ctx.lineTo(tx, ty + 12);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#d8cfc0';
        ctx.fillRect(tx - 4, ty + 2, 8, 1.5);
      }
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

// Miniature crop icon (mature form) for HUD slots and the shop.
function drawCropIcon(ctx, cropIndex, x, y, size) {
  const def = CROPS[cropIndex];
  ctx.save();
  ctx.translate(x, y);
  const s = size / 64;
  ctx.scale(s, s);
  drawGrowingCrop(ctx, def, 3, false, 0, 0, 0);
  ctx.restore();
}

function drawWeed(ctx, state, i, time) {
  const bed = state.beds[i];
  if (!bed.weed) return;
  const r = bedRect(i);
  const x = r.x + r.w - 34;
  const y = r.y + 26;
  const sway = Math.sin(time * 2 + i) * 0.08;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);
  // Spiky grey-green tuft.
  ctx.strokeStyle = '#6b7f5e';
  ctx.lineWidth = 3.5;
  ctx.lineCap = 'round';
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI / 2 + (k - 3) * 0.34;
    const len = 20 + (k % 3) * 6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(a) * len * 0.5, Math.sin(a) * len * 0.6, Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.fillStyle = '#556b4a';
  ellipse(ctx, 0, 0, 9, 5);
  ctx.restore();
  // "!" marker bubble.
  ctx.fillStyle = '#fff3b0';
  ellipse(ctx, x, y - 26, 11, 11);
  ctx.fillStyle = '#c0392b';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', x, y - 25);
}

function drawPest(ctx, state, i, time) {
  const bed = state.beds[i];
  if (!bed.crop || !bed.crop.pest) return;
  const c = bedCenter(i);
  const x = c.x + 26 + Math.sin(time * 3 + i) * 3;
  const y = c.y - 34 + Math.cos(time * 2.4 + i) * 2;
  // Little dark aphid with legs.
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#1c1c1c';
  ctx.lineWidth = 1.8;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath(); ctx.moveTo(-4 + k * 4, 2); ctx.lineTo(-8 + k * 4, 9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4 + k * 4, -2); ctx.lineTo(-8 + k * 4, -8); ctx.stroke();
  }
  ctx.fillStyle = '#222222';
  ellipse(ctx, 0, 0, 8, 6);
  ctx.fillStyle = '#3a3a3a';
  ellipse(ctx, 6, -1, 4, 3.5);
  ctx.fillStyle = '#e63946';
  ellipse(ctx, 7.5, -2, 1.4, 1.4);
  ctx.restore();
  // "!" marker bubble.
  ctx.fillStyle = '#fff3b0';
  ellipse(ctx, x + 12, y - 14, 10, 10);
  ctx.fillStyle = '#c0392b';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', x + 12, y - 13);
}

// ---------- gardener ----------

function drawGardener(ctx, state, time) {
  const g = state.gardener;
  const watering = g.wateringAnim > 0;
  const bob = g.walking ? Math.abs(Math.sin(time * 11)) * 3 : Math.sin(time * 2) * 1.2;
  const x = g.x;
  const y = g.y - bob;
  const f = g.facing || 1;

  // Soft shadow.
  ctx.fillStyle = 'rgba(30,20,8,0.3)';
  ellipse(ctx, g.x, g.y + 30, 34, 8);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(f, 1);

  // Boots.
  ctx.fillStyle = '#6b4a2f';
  rr(ctx, -16, 18, 13, 12, 3); ctx.fill();
  rr(ctx, 3, 18, 13, 12, 3); ctx.fill();
  ctx.fillStyle = '#54371f';
  ctx.fillRect(-16, 26, 13, 4);
  ctx.fillRect(3, 26, 13, 4);

  // Legs (overalls).
  ctx.fillStyle = '#4a6fa5';
  ctx.fillRect(-14, 2, 11, 18);
  ctx.fillRect(3, 2, 11, 18);

  // Apron + shirt.
  ctx.fillStyle = '#e2574c';
  rr(ctx, -17, -22, 34, 28, 8); ctx.fill();
  ctx.fillStyle = '#2e7d9e';
  rr(ctx, -13, -14, 26, 22, 6); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-13, -14, 26, 4);
  // Apron pocket.
  ctx.fillStyle = '#256b87';
  ctx.fillRect(-6, 0, 12, 8);

  // Arms: one holds the can out front.
  ctx.strokeStyle = '#e2574c';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-12, -16); ctx.lineTo(-20, 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(12, -16); ctx.lineTo(24, -2); ctx.stroke();

  // Head + face.
  ctx.fillStyle = '#f2c89b';
  ellipse(ctx, 0, -32, 12, 13);
  ctx.fillStyle = '#2b2b2b';
  ellipse(ctx, -4.5, -34, 1.8, 2.2);
  ellipse(ctx, 4.5, -34, 1.8, 2.2);
  ctx.strokeStyle = '#b06a3b';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, -28, 4, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  // Blush.
  ctx.fillStyle = 'rgba(230,120,100,0.6)';
  ellipse(ctx, -8, -28, 2.6, 1.8);
  ellipse(ctx, 8, -28, 2.6, 1.8);

  // Straw hat: wide brim + dome + band.
  ctx.fillStyle = '#e8c96a';
  ellipse(ctx, 0, -40, 24, 7);
  ctx.fillStyle = '#f2d98c';
  ctx.beginPath();
  ctx.arc(0, -40, 13, Math.PI, 0);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(-13, -42, 26, 4);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  ctx.fillRect(-13, -38, 26, 2);

  // Watering can — big and unmistakable, in the right hand.
  const canX = 26;
  const canY = watering ? -14 : -6;
  ctx.save();
  ctx.translate(canX, canY);
  ctx.rotate(watering ? -0.55 : -0.12);
  // Body.
  ctx.fillStyle = '#3f9e9e';
  rr(ctx, -12, -12, 26, 24, 7); ctx.fill();
  ctx.fillStyle = '#57b8b8';
  rr(ctx, -9, -9, 20, 9, 4); ctx.fill();
  // Spout (points down-forward when tilted).
  ctx.fillStyle = '#2e7d7d';
  ctx.beginPath();
  ctx.moveTo(12, -6);
  ctx.lineTo(26, 8);
  ctx.lineTo(22, 13);
  ctx.lineTo(8, 2);
  ctx.closePath(); ctx.fill();
  // Rose (sprinkler head).
  ctx.fillStyle = '#2e7d7d';
  ellipse(ctx, 25, 11, 6, 5);
  ctx.fillStyle = '#7cc7ff';
  ellipse(ctx, 25, 11, 3, 2.6);
  // Handle.
  ctx.strokeStyle = '#2e7d7d';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.arc(-12, -2, 9, Math.PI * 0.6, Math.PI * 1.5); ctx.stroke();
  ctx.restore();

  // Droplets streaming from the spout while watering.
  if (watering) {
    const tipX = canX + 30;
    const tipY = canY + 16;
    for (let k = 0; k < 7; k++) {
      const fall = ((time * 260 + k * 26) % 130);
      const dx = tipX + fall * 0.28 + Math.sin(k * 2.1) * 4;
      const dy = tipY + fall * 0.42;
      ctx.fillStyle = 'rgba(124,199,255,0.95)';
      ellipse(ctx, dx, dy, 2.6, 3.6);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ellipse(ctx, dx - 0.8, dy - 1, 1, 1.4);
    }
  }
  ctx.restore();

  // Tool label under the gardener when the can is empty.
  if (state.canWater <= 0) {
    textOutline(ctx, 'Can empty — visit the pond!', g.x, g.y + 48, 13, '#fff3b0', 'center');
  }
}

// ---------- HUD ----------

function drawCoinIcon(ctx, x, y, r) {
  ctx.fillStyle = '#ffd60a';
  ellipse(ctx, x, y, r, r);
  ctx.fillStyle = '#ffb703';
  ellipse(ctx, x, y, r * 0.72, r * 0.72);
  ctx.fillStyle = '#b8860b';
  ctx.font = 'bold ' + Math.round(r * 1.1) + 'px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('$', x, y + 1);
}

function drawTopBar(ctx, state) {
  const season = seasonOf(state);
  ctx.fillStyle = 'rgba(30,45,25,0.88)';
  ctx.fillRect(0, 0, LOGICAL_W, TOP_BAR_H);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, TOP_BAR_H - 3, LOGICAL_W, 3);

  // Title + coins.
  text(ctx, 'VERDANT ACRES', 18, 20, 21, '#ffe9a8');
  drawCoinIcon(ctx, 34, 46, 12);
  text(ctx, String(state.coins), 52, 46, 22, '#ffffff');
  text(ctx, 'coins', 52 + String(state.coins).length * 13 + 6, 47, 14, '#cfe8b0', 'left', 'normal');

  // Day + season.
  text(ctx, 'Day ' + state.day + ' / 20', 210, 22, 19, '#ffffff');
  text(ctx, season.name, 210, 46, 16, season.accent, 'left', 'normal');
  // Day clock: sun arc progress.
  const tod = timeOfDay(state);
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  rr(ctx, 330, 40, 110, 8, 4); ctx.fill();
  ctx.fillStyle = '#ffd94d';
  rr(ctx, 330, 40, 110 * tod, 8, 4); ctx.fill();
  text(ctx, 'day progress', 330, 58, 11, '#cfe8b0', 'left', 'normal');

  // Calendar strip: 4 season blocks x 5 day dots.
  const cal = CALENDAR;
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  rr(ctx, cal.x, cal.y, cal.w, cal.h, 10); ctx.fill();
  for (let s = 0; s < 4; s++) {
    const bx = cal.x + 8 + s * 102;
    const active = s === Math.floor((state.day - 1) / DAYS_PER_SEASON);
    ctx.fillStyle = active ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.06)';
    rr(ctx, bx, cal.y + 5, 94, 38, 7); ctx.fill();
    text(ctx, SEASONS[s].name.slice(0, 3).toUpperCase(), bx + 47, cal.y + 14, 10, active ? '#ffffff' : '#bcd8a8', 'center');
    for (let d = 0; d < DAYS_PER_SEASON; d++) {
      const dayNum = s * DAYS_PER_SEASON + d + 1;
      const dx = bx + 14 + d * 17;
      const dy = cal.y + 31;
      const isToday = dayNum === state.day;
      const isPast = dayNum < state.day;
      ctx.fillStyle = isToday ? '#ffd60a' : isPast ? SEASONS[s].accent : 'rgba(255,255,255,0.35)';
      ellipse(ctx, dx, dy, isToday ? 6 : 4.5, isToday ? 6 : 4.5);
      if (isToday) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(dx, dy, 8.5, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  // Garden level.
  text(ctx, 'Lv ' + (state.levelIndex + 1) + ' · ' + levelName(state), 920, 22, 17, '#ffe9a8');
  text(ctx, state.stats.harvested + ' harvested', 920, 45, 13, '#cfe8b0', 'left', 'normal');

  // Mute / pause buttons.
  for (const key of ['pause', 'mute']) {
    const b = TOP_BUTTONS[key];
    const label = key === 'pause' ? 'II' : (state.muted ? 'X' : 'M');
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rr(ctx, b.x, b.y, b.w, b.h, 6); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    rr(ctx, b.x, b.y, b.w, b.h, 6); ctx.stroke();
    text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 1, 15, '#ffffff', 'center');
  }
}

function drawButton(ctx, b, label, enabled, hover) {
  ctx.fillStyle = enabled ? (hover ? '#ffb703' : '#ffd60a') : 'rgba(255,255,255,0.25)';
  rr(ctx, b.x, b.y, b.w, b.h, 9); ctx.fill();
  ctx.strokeStyle = 'rgba(60,40,0,0.4)';
  ctx.lineWidth = 1.5;
  rr(ctx, b.x, b.y, b.w, b.h, 9); ctx.stroke();
  text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 1, 16, enabled ? '#4a2f00' : '#dddddd', 'center');
}

function pointIn(b, p) {
  return p && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
}

function drawBottomBar(ctx, state, view) {
  ctx.fillStyle = 'rgba(30,45,25,0.92)';
  ctx.fillRect(0, BOTTOM_BAR_Y, LOGICAL_W, BOTTOM_BAR_H);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, BOTTOM_BAR_Y, LOGICAL_W, 3);

  // Seed slots.
  text(ctx, 'SEEDS', SEED_SLOT_X0, 616, 11, '#cfe8b0', 'left', 'normal');
  for (let i = 0; i < CROPS.length; i++) {
    const r = seedSlotRect(i);
    const count = state.seeds[i];
    const selected = state.tool === 'seed' && state.selectedSeed === i;
    const hover = view.pointer && pointIn(r, view.pointer);
    ctx.fillStyle = count > 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.05)';
    rr(ctx, r.x, r.y, r.w, r.h, 8); ctx.fill();
    ctx.strokeStyle = selected ? '#ffd60a' : hover ? 'rgba(255,255,255,0.6)' : 'rgba(255,255,255,0.25)';
    ctx.lineWidth = selected ? 3 : 1.5;
    rr(ctx, r.x, r.y, r.w, r.h, 8); ctx.stroke();
    ctx.save();
    ctx.globalAlpha = count > 0 ? 1 : 0.35;
    drawCropIcon(ctx, i, r.x + r.w / 2, r.y + 30, 46);
    ctx.restore();
    text(ctx, CROPS[i].name.split(' ')[1] || CROPS[i].name, r.x + r.w / 2, r.y + 58, 11, count > 0 ? '#ffffff' : '#9aa88f', 'center', 'normal');
    text(ctx, 'x' + count, r.x + r.w / 2, r.y + 76, 14, count > 0 ? '#ffe9a8' : '#9aa88f', 'center');
    if (selected) {
      ctx.fillStyle = '#ffd60a';
      ctx.beginPath();
      ctx.moveTo(r.x + r.w / 2 - 7, r.y - 2);
      ctx.lineTo(r.x + r.w / 2 + 7, r.y - 2);
      ctx.lineTo(r.x + r.w / 2, r.y + 6);
      ctx.closePath(); ctx.fill();
    }
  }

  // Watering-can slot with water level.
  const can = CAN_SLOT;
  const canSelected = state.tool === 'can';
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, can.x, can.y, can.w, can.h, 8); ctx.fill();
  ctx.strokeStyle = canSelected ? '#7cc7ff' : 'rgba(255,255,255,0.25)';
  ctx.lineWidth = canSelected ? 3 : 1.5;
  rr(ctx, can.x, can.y, can.w, can.h, 8); ctx.stroke();
  drawMiniCan(ctx, can.x + 26, can.y + 34, state.canWater <= 0 ? 0.55 : 1);
  text(ctx, 'Water', can.x + can.w / 2, can.y + 58, 11, '#ffffff', 'center', 'normal');
  // Water level pips.
  for (let k = 0; k < CAN_CAPACITY; k++) {
    ctx.fillStyle = k < state.canWater ? '#7cc7ff' : 'rgba(255,255,255,0.18)';
    ctx.fillRect(can.x + 10 + k * 8, can.y + 72, 6, 8);
  }
  if (state.canWater <= 0) text(ctx, 'EMPTY', can.x + can.w / 2, can.y + 12, 10, '#ff8a7a', 'center');

  // Harvest inventory.
  const ha = HARVEST_AREA;
  text(ctx, 'HARVEST', ha.x, 616, 11, '#cfe8b0', 'left', 'normal');
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  rr(ctx, ha.x, ha.y, ha.w, ha.h, 8); ctx.fill();
  for (let i = 0; i < CROPS.length; i++) {
    const sx = ha.x + 8 + i * 44;
    const sy = ha.y + 8;
    ctx.fillStyle = state.harvest[i] > 0 ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.05)';
    rr(ctx, sx, sy, 38, 68, 6); ctx.fill();
    ctx.save();
    ctx.globalAlpha = state.harvest[i] > 0 ? 1 : 0.3;
    drawCropIcon(ctx, i, sx + 19, sy + 22, 30);
    ctx.restore();
    text(ctx, 'x' + state.harvest[i], sx + 19, sy + 52, 12, state.harvest[i] > 0 ? '#ffe9a8' : '#9aa88f', 'center');
  }

  // Buttons.
  drawButton(ctx, HUD_BUTTONS.shop, 'Shop (B)', true, pointIn(HUD_BUTTONS.shop, view.pointer));
  const hasHarvest = state.harvest.some((n) => n > 0);
  drawButton(ctx, HUD_BUTTONS.sellAll, 'Sell All (S)', hasHarvest, pointIn(HUD_BUTTONS.sellAll, view.pointer));
  drawButton(ctx, HUD_BUTTONS.sleep, 'Sleep', true, pointIn(HUD_BUTTONS.sleep, view.pointer));
}

function drawMiniCan(ctx, x, y, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#3f9e9e';
  rr(ctx, -14, -12, 28, 24, 7); ctx.fill();
  ctx.fillStyle = '#57b8b8';
  rr(ctx, -11, -9, 22, 9, 4); ctx.fill();
  ctx.fillStyle = '#2e7d7d';
  ctx.beginPath();
  ctx.moveTo(12, -6); ctx.lineTo(26, 6); ctx.lineTo(22, 11); ctx.lineTo(8, 2);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#2e7d7d';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(-13, -2, 8, Math.PI * 0.6, Math.PI * 1.5); ctx.stroke();
  ctx.restore();
}

// ---------- shop ----------

function drawShop(ctx, state, view) {
  const p = SHOP_PANEL;
  const shake = state.shakeShop > 0 ? Math.sin(view.time * 55) * 7 * state.shakeShop : 0;
  ctx.save();
  ctx.translate(shake, 0);
  // Dim the garden behind the panel (light enough that the beds beside
  // the narrower panel stay readable).
  ctx.fillStyle = 'rgba(20,30,15,0.38)';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  // Panel.
  ctx.fillStyle = '#fdf6e3';
  rr(ctx, p.x, p.y, p.w, p.h, 16); ctx.fill();
  ctx.strokeStyle = '#8a6a3e';
  ctx.lineWidth = 3;
  rr(ctx, p.x, p.y, p.w, p.h, 16); ctx.stroke();
  ctx.fillStyle = '#4a6b2f';
  rr(ctx, p.x, p.y, p.w, 56, 16); ctx.fill();
  ctx.fillRect(p.x, p.y + 40, p.w, 16);
  text(ctx, 'SEED SHOP', p.x + 24, p.y + 29, 24, '#ffe9a8');
  drawCoinIcon(ctx, p.x + p.w - 170, p.y + 29, 12);
  text(ctx, String(state.coins), p.x + p.w - 152, p.y + 29, 20, '#ffffff');
  // Close button.
  const cl = SHOP_CLOSE;
  ctx.fillStyle = '#e2574c';
  rr(ctx, cl.x, cl.y, cl.w, cl.h, 8); ctx.fill();
  text(ctx, 'X', cl.x + cl.w / 2, cl.y + cl.h / 2 + 1, 17, '#ffffff', 'center');

  for (let i = 0; i < CROPS.length; i++) {
    const y = SHOP_ROWS_Y0 + i * SHOP_ROW_H;
    const crop = CROPS[i];
    if (i % 2 === 0) {
      ctx.fillStyle = 'rgba(74,107,47,0.08)';
      ctx.fillRect(p.x + 12, y, p.w - 24, SHOP_ROW_H - 4);
    }
    drawCropIcon(ctx, i, p.x + 44, y + 30, 48);
    text(ctx, crop.name, p.x + 76, y + 18, 18, '#2b3a1e');
    text(ctx, crop.desc + '  ' + crop.daysToMature + 'd · sells ' + crop.sellPrice + 'c', p.x + 76, y + 42, 13, '#6b7a5e', 'left', 'normal');
    text(ctx, 'own x' + state.seeds[i], p.x + 76, y + 58, 12, '#8a6a3e', 'left', 'normal');
    const btns = shopRowButtons(i);
    const afford1 = state.coins >= crop.seedPrice;
    const afford5 = state.coins >= crop.seedPrice * 5;
    drawShopBuy(ctx, btns.buy1, 'Buy 1 · ' + crop.seedPrice + 'c', afford1, pointIn(btns.buy1, view.pointer));
    drawShopBuy(ctx, btns.buy5, 'Buy 5 · ' + crop.seedPrice * 5 + 'c', afford5, pointIn(btns.buy5, view.pointer));
  }
  if (state.shopError) {
    text(ctx, 'Not enough coins!', p.x + p.w / 2, p.y + p.h - 16, 17, '#c0392b', 'center');
  }
  ctx.restore();
}

function drawShopBuy(ctx, b, label, enabled, hover) {
  ctx.fillStyle = enabled ? (hover ? '#6db356' : '#57a83f') : 'rgba(120,120,120,0.45)';
  rr(ctx, b.x, b.y, b.w, b.h, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.5;
  rr(ctx, b.x, b.y, b.w, b.h, 8); ctx.stroke();
  text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 1, 12, '#ffffff', 'center');
}

// ---------- banners / overlays ----------

function drawBanner(ctx, state) {
  if (!state.banner) return;
  const w = 560;
  const x = (LOGICAL_W - w) / 2;
  ctx.fillStyle = 'rgba(30,45,25,0.92)';
  rr(ctx, x, 84, w, 52, 12); ctx.fill();
  ctx.strokeStyle = '#ffd60a';
  ctx.lineWidth = 2.5;
  rr(ctx, x, 84, w, 52, 12); ctx.stroke();
  text(ctx, state.banner.text, LOGICAL_W / 2, 111, 24, '#ffe9a8', 'center');
}

function drawHoverHint(ctx, state, view) {
  if (view.hoverBed < 0 || state.shopOpen) return;
  const bed = state.beds[view.hoverBed];
  const r = bedRect(view.hoverBed);
  ctx.strokeStyle = 'rgba(255,214,10,0.9)';
  ctx.lineWidth = 3;
  rr(ctx, r.x - 2, r.y - 2, r.w + 4, r.h + 4, 10); ctx.stroke();
  let hint = '';
  if (bed.weed) hint = 'Weed! Click to clear it';
  else if (bed.crop && bed.crop.pest) hint = 'Pest! Click to shoo it';
  else if (bed.crop && isMature(bed.crop)) hint = 'Ready! Click to harvest';
  else if (bed.crop) hint = 'Click to water';
  else hint = 'Click to plant ' + CROPS[state.selectedSeed].name;
  textOutline(ctx, hint, r.x + r.w / 2, r.y - 14, 14, '#ffffff', 'center');
}

// ---------- screens ----------

function drawGardenScene(ctx, state, view) {
  drawSky(ctx, state, view.time);
  drawHillsTrees(ctx, state);
  drawGround(ctx, state);
  drawFence(ctx, state);
  drawPond(ctx, state, view.time);
  for (let i = 0; i < BED_COUNT; i++) drawBed(ctx, state, i, view.time);
  for (let i = 0; i < BED_COUNT; i++) drawCrop(ctx, state, i, view.time);
  for (let i = 0; i < BED_COUNT; i++) drawWeed(ctx, state, i, view.time);
  for (let i = 0; i < BED_COUNT; i++) drawPest(ctx, state, i, view.time);
  drawGardener(ctx, state, view.time);
  fx.drawFx(ctx, state, view.time);
  // Warm sunlight grade over everything.
  const tod = timeOfDay(state);
  const warm = tod > 0.55 ? 'rgba(255,170,60,0.08)' : 'rgba(255,220,120,0.05)';
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
}

function drawTitle(ctx, state, view) {
  drawGardenScene(ctx, state, view);
  // Soft dim so the letters pop.
  ctx.fillStyle = 'rgba(20,35,15,0.35)';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  // Big leafy title.
  const cy = 210;
  ctx.save();
  ctx.translate(LOGICAL_W / 2, cy);
  // Leafy decorations.
  ctx.fillStyle = '#57a83f';
  for (const [lx, ly, a] of [[-330, -30, -0.7], [-310, 30, -1.2], [330, -30, 0.7], [310, 30, 1.2]]) {
    leaf(ctx, lx, ly, 44, 16, a, '#57a83f');
  }
  ctx.fillStyle = '#7ed957';
  for (const [lx, ly, a] of [[-300, -52, -0.4], [300, -52, 0.4]]) {
    leaf(ctx, lx, ly, 36, 13, a, '#7ed957');
  }
  textOutline(ctx, 'VERDANT', 0, -34, 92, '#ffe9a8', 'center', 'bold', '#2b4a1e');
  textOutline(ctx, 'ACRES', 0, 52, 92, '#a8e063', 'center', 'bold', '#2b4a1e');
  ctx.restore();

  const pulse = 0.75 + 0.25 * Math.sin(view.time * 3);
  ctx.save();
  ctx.globalAlpha = pulse;
  textOutline(ctx, 'Click or press Enter to start', LOGICAL_W / 2, 340, 26, '#ffffff', 'center');
  ctx.restore();

  // Controls card.
  ctx.fillStyle = 'rgba(30,45,25,0.85)';
  rr(ctx, 390, 380, 500, 170, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,168,0.6)';
  ctx.lineWidth = 2;
  rr(ctx, 390, 380, 500, 170, 14); ctx.stroke();
  const lines = [
    'Click a bed — plant / water / harvest',
    '1–6 select a seed · 0 / W watering can',
    'B shop · S sell all · Space sleep · P pause',
    'Click the pond to refill the watering can',
  ];
  lines.forEach((ln, k) => text(ctx, ln, 640, 406 + k * 32, 17, '#eaf5d8', 'center', 'normal'));
  if (state.best > 0) {
    textOutline(ctx, 'Best coins: ' + state.best, LOGICAL_W / 2, 585, 22, '#ffd60a', 'center');
  }
  text(ctx, 'A year lasts 20 days — 4 seasons, 5 days each.', LOGICAL_W / 2, 640, 15, '#eaf5d8', 'center', 'normal');
}

function drawPaused(ctx, state, view) {
  drawGardenScene(ctx, state, view);
  ctx.fillStyle = 'rgba(15,25,12,0.62)';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  textOutline(ctx, 'Paused', LOGICAL_W / 2, 300, 64, '#ffffff', 'center');
  textOutline(ctx, 'Press P to resume', LOGICAL_W / 2, 372, 26, '#ffe9a8', 'center');
  text(ctx, 'Day ' + state.day + ' · ' + seasonOf(state).name + ' · ' + state.coins + ' coins', LOGICAL_W / 2, 420, 18, '#eaf5d8', 'center', 'normal');
}

function drawDone(ctx, state, view) {
  drawGardenScene(ctx, state, view);
  ctx.fillStyle = 'rgba(15,25,12,0.6)';
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
  const p = { x: 340, y: 110, w: 600, h: 500 };
  ctx.fillStyle = '#fdf6e3';
  rr(ctx, p.x, p.y, p.w, p.h, 18); ctx.fill();
  ctx.strokeStyle = '#8a6a3e';
  ctx.lineWidth = 3;
  rr(ctx, p.x, p.y, p.w, p.h, 18); ctx.stroke();
  text(ctx, 'YEAR COMPLETE', p.x + p.w / 2, p.y + 44, 36, '#4a6b2f', 'center');
  text(ctx, state.rating || 'Gardener', p.x + p.w / 2, p.y + 88, 24, '#c0392b', 'center');
  const s = state.stats;
  const rows = [
    ['Coins earned', String(s.coinsEarned)],
    ['Crops harvested', String(s.harvested)],
    ['Weeds cleared', String(s.weedsCleared)],
    ['Pests shooed', String(s.pestsShooed)],
    ['Final coins', String(state.coins)],
    ['Best coins', String(state.best)],
  ];
  rows.forEach(([label, value], k) => {
    const y = p.y + 138 + k * 44;
    if (k % 2 === 0) { ctx.fillStyle = 'rgba(74,107,47,0.08)'; ctx.fillRect(p.x + 24, y - 20, p.w - 48, 40); }
    text(ctx, label, p.x + 48, y, 20, '#2b3a1e', 'left', 'normal');
    text(ctx, value, p.x + p.w - 48, y, 20, '#2b3a1e', 'right');
  });
  const pulse = 0.75 + 0.25 * Math.sin(view.time * 3);
  ctx.save();
  ctx.globalAlpha = pulse;
  text(ctx, 'Press Enter to play again', p.x + p.w / 2, p.y + 452, 22, '#4a6b2f', 'center');
  ctx.restore();
}

// ---------- main entry ----------

export function draw(ctx, state, view) {
  const screen = view.screen || state.screen;
  if (screen === 'title') { drawTitle(ctx, state, view); return; }
  if (screen === 'paused') { drawPaused(ctx, state, view); return; }
  if (screen === 'done') { drawDone(ctx, state, view); return; }

  // Play screen.
  drawGardenScene(ctx, state, view);
  drawTopBar(ctx, state);
  drawBottomBar(ctx, state, view);
  drawHoverHint(ctx, state, view);
  if (view.shopOpen) drawShop(ctx, state, view);
  drawBanner(ctx, state);
}
