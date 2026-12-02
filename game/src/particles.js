// Verdant Acres — particles.js
// The particle system: water droplets, sparkles, butterflies, petals,
// falling leaves, snow, pond ripples and floating "+coins" texts.
// Ambient particles are season-appropriate and always visible.
// Pure canvas drawing; no DOM, no audio. Safe to import in Node.

import { seasonOf } from './world.js';

// ---------- storage ----------
// Particles live on state.fx (created lazily so old states still work).
export function ensureFx(state) {
  if (!state.fx) {
    state.fx = { list: [], ambientAcc: 0, rippleAcc: 0 };
  }
  return state.fx;
}

function add(state, p) {
  const fx = ensureFx(state);
  if (fx.list.length > 420) fx.list.splice(0, fx.list.length - 420);
  fx.list.push(p);
}

// ---------- spawners (called from render hooks / shots) ----------

export function spawnWater(state, x, y) {
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.1;
    const sp = 90 + Math.random() * 130;
    add(state, {
      kind: 'drop', x: x + (Math.random() - 0.5) * 14, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.55 + Math.random() * 0.25, age: 0,
      size: 2 + Math.random() * 2.5,
    });
  }
  // A splash ring where the drops land.
  add(state, { kind: 'ring', x, y: y + 34, life: 0.5, age: 0, size: 4 });
}

export function spawnSparkle(state, x, y, n) {
  for (let i = 0; i < (n || 10); i++) {
    add(state, {
      kind: 'spark', x: x + (Math.random() - 0.5) * 70, y: y + (Math.random() - 0.5) * 46,
      vx: (Math.random() - 0.5) * 12, vy: -14 - Math.random() * 22,
      life: 0.7 + Math.random() * 0.6, age: 0,
      size: 2 + Math.random() * 3, hue: Math.random() < 0.5 ? '#fff6a8' : '#ffe066',
    });
  }
}

export function spawnFloatText(state, x, y, text, color) {
  add(state, { kind: 'text', x, y, vx: 0, vy: -34, life: 1.4, age: 0, text, color: color || '#fff3b0' });
}

export function spawnRipple(state, x, y) {
  add(state, { kind: 'ring', x, y, life: 0.9, age: 0, size: 6 });
}

export function spawnPetalBurst(state, x, y) {
  for (let i = 0; i < 8; i++) {
    add(state, {
      kind: 'petal', x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 20,
      vx: (Math.random() - 0.5) * 40, vy: 18 + Math.random() * 30,
      life: 2.2, age: 0, size: 3 + Math.random() * 3, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 4,
    });
  }
}

// ---------- ambient (season) spawners ----------

function spawnAmbient(state, dt) {
  const fx = ensureFx(state);
  const season = seasonOf(state).id;
  fx.ambientAcc += dt;
  // One ambient particle roughly every 0.12 s, capped by kind.
  if (fx.ambientAcc < 0.12) return;
  fx.ambientAcc = 0;
  const list = fx.list;
  const count = (kind) => list.reduce((n, p) => n + (p.kind === kind ? 1 : 0), 0);
  const W = 1280, H = 720;
  if (season === 'spring') {
    if (count('butterfly') < 5 && Math.random() < 0.5) {
      add(state, {
        kind: 'butterfly', x: Math.random() * W, y: 150 + Math.random() * 220,
        vx: (Math.random() < 0.5 ? -1 : 1) * (18 + Math.random() * 22), vy: 0,
        life: 9, age: 0, size: 6 + Math.random() * 3,
        color: ['#ffb7d5', '#ffe066', '#c3a6ff', '#ffffff'][Math.floor(Math.random() * 4)],
        phase: Math.random() * 6.28,
      });
    } else if (count('petal') < 14) {
      add(state, {
        kind: 'petal', x: Math.random() * W, y: -10,
        vx: -12 - Math.random() * 18, vy: 22 + Math.random() * 26,
        life: 12, age: 0, size: 3 + Math.random() * 3.5, rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 3, sway: Math.random() * 6.28,
      });
    }
  } else if (season === 'summer') {
    if (count('butterfly') < 6 && Math.random() < 0.7) {
      add(state, {
        kind: 'butterfly', x: Math.random() * W, y: 140 + Math.random() * 240,
        vx: (Math.random() < 0.5 ? -1 : 1) * (22 + Math.random() * 26), vy: 0,
        life: 9, age: 0, size: 6 + Math.random() * 3,
        color: ['#ffe066', '#ffb7d5', '#ffffff', '#ffb347'][Math.floor(Math.random() * 4)],
        phase: Math.random() * 6.28,
      });
    }
  } else if (season === 'autumn') {
    if (count('leaf') < 16) {
      add(state, {
        kind: 'leaf', x: Math.random() * W, y: -12,
        vx: -8 - Math.random() * 14, vy: 34 + Math.random() * 30,
        life: 11, age: 0, size: 4 + Math.random() * 4, rot: Math.random() * 6.28,
        vr: (Math.random() - 0.5) * 5, sway: Math.random() * 6.28,
        color: ['#ff7f2a', '#e63946', '#ffd60a', '#c96a1e'][Math.floor(Math.random() * 4)],
      });
    }
  } else if (season === 'winter') {
    if (count('snow') < 42) {
      add(state, {
        kind: 'snow', x: Math.random() * W, y: -8,
        vx: -6 - Math.random() * 10, vy: 26 + Math.random() * 34,
        life: 12, age: 0, size: 1.6 + Math.random() * 2.6, sway: Math.random() * 6.28,
      });
    }
  }
}

// ---------- update ----------

export function updateFx(state, dt) {
  const fx = ensureFx(state);
  spawnAmbient(state, dt);
  // Gentle pond ripples so the water always looks alive.
  fx.rippleAcc += dt;
  if (fx.rippleAcc > 1.4) {
    fx.rippleAcc = 0;
    add(state, { kind: 'ring', x: 1144 + (Math.random() - 0.5) * 90, y: 225 + (Math.random() - 0.5) * 60, life: 1.1, age: 0, size: 5 });
  }
  for (let i = fx.list.length - 1; i >= 0; i--) {
    const p = fx.list[i];
    p.age += dt;
    if (p.age >= p.life) { fx.list.splice(i, 1); continue; }
    switch (p.kind) {
      case 'drop':
        p.vy += 520 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        break;
      case 'spark':
        p.x += p.vx * dt; p.y += p.vy * dt;
        break;
      case 'butterfly': {
        p.x += p.vx * dt;
        p.y += Math.sin((p.age + p.phase) * 2.2) * 26 * dt;
        if (p.x < -20) p.vx = Math.abs(p.vx);
        if (p.x > 1300) p.vx = -Math.abs(p.vx);
        break;
      }
      case 'petal':
      case 'leaf':
        p.x += (p.vx + Math.sin(p.age * 2 + p.sway) * 22) * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        break;
      case 'snow':
        p.x += (p.vx + Math.sin(p.age * 1.6 + p.sway) * 14) * dt;
        p.y += p.vy * dt;
        break;
      case 'text':
        p.y += p.vy * dt;
        break;
      case 'ring':
        break;
      default:
        break;
    }
  }
}

// ---------- draw ----------

function drawStar(ctx, x, y, r) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

export function drawFx(ctx, state, time) {
  const fx = ensureFx(state);
  for (const p of fx.list) {
    const t = p.age / p.life; // 0..1
    switch (p.kind) {
      case 'drop': {
        ctx.save();
        ctx.globalAlpha = 1 - t * 0.6;
        ctx.fillStyle = '#7cc7ff';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.size * 0.55, p.size, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dff2ff';
        ctx.beginPath();
        ctx.ellipse(p.x - p.size * 0.15, p.y - p.size * 0.35, p.size * 0.22, p.size * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'spark': {
        const tw = 0.55 + 0.45 * Math.sin(time * 9 + p.x * 0.7 + p.y);
        ctx.save();
        ctx.globalAlpha = Math.max(0, (1 - t) * tw);
        ctx.fillStyle = p.hue;
        drawStar(ctx, p.x, p.y, p.size * (1.1 - t * 0.4));
        ctx.restore();
        break;
      }
      case 'butterfly': {
        const flap = Math.sin(time * 16 + p.phase) * 0.85;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(p.vx >= 0 ? 1 : -1, 1);
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.ellipse(-p.size * 0.55, -p.size * 0.25 * flap, p.size * 0.7, p.size * 0.45, -0.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(-p.size * 0.55, p.size * 0.3 * flap, p.size * 0.55, p.size * 0.35, 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(p.size * 0.55, -p.size * 0.25 * flap, p.size * 0.7, p.size * 0.45, 0.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(p.size * 0.55, p.size * 0.3 * flap, p.size * 0.55, p.size * 0.35, -0.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#3a2b22';
        ctx.fillRect(-1, -p.size * 0.7, 2, p.size * 1.4);
        ctx.restore();
        break;
      }
      case 'petal': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#ffb7d5';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff8fb8';
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 0.45, p.size * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'leaf': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.quadraticCurveTo(p.size, 0, 0, p.size);
        ctx.quadraticCurveTo(-p.size, 0, 0, -p.size);
        ctx.fill();
        ctx.strokeStyle = 'rgba(120,50,0,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, -p.size); ctx.lineTo(0, p.size); ctx.stroke();
        ctx.restore();
        break;
      }
      case 'snow': {
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 1.9, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'ring': {
        const r = p.size + t * 34;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 0.75 * (1 - t));
        ctx.strokeStyle = '#cfeeff';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r, r * 0.42, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'text': {
        ctx.save();
        ctx.globalAlpha = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(60,40,0,0.85)';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
        break;
      }
      default:
        break;
    }
  }
}
