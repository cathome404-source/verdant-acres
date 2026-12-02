// Verdant Acres — input.js
// Mouse + keyboard input. No DOM access at import time: call createInput(canvas)
// once the canvas exists. The main loop polls each frame:
//   takeClicks() -> [{x, y}] in logical 1280x720 coords
//   takePressed() -> Set of keys pressed since the last poll
//   held() -> Set of keys currently held down (for WASD movement)

import { LOGICAL_W, LOGICAL_H } from './config.js';

export function createInput(canvas) {
  const clicks = [];
  const held = new Set();
  const pressed = new Set();
  let pointer = { x: LOGICAL_W / 2, y: LOGICAL_H / 2, inside: false };
  let attached = false;

  function toLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = LOGICAL_W / rect.width;
    const scaleY = LOGICAL_H / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  function onPointerDown(e) {
    const p = toLogical(e.clientX, e.clientY);
    clicks.push({ x: p.x, y: p.y, button: e.button || 0 });
  }
  function onPointerMove(e) {
    const p = toLogical(e.clientX, e.clientY);
    pointer = { x: p.x, y: p.y, inside: true };
  }
  function onPointerLeave() { pointer.inside = false; }
  function onKeyDown(e) {
    const k = e.key;
    // Normalise letters to lower case, keep arrows / digits as-is.
    const norm = k.length === 1 ? k.toLowerCase() : k;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) {
      e.preventDefault(); // stop page scroll on Space / arrows
    }
    if (!e.repeat) pressed.add(norm);
    held.add(norm);
  }
  function onKeyUp(e) {
    const k = e.key;
    const norm = k.length === 1 ? k.toLowerCase() : k;
    held.delete(norm);
  }
  function onBlur() { held.clear(); }

  function attach() {
    if (attached || typeof window === 'undefined' || typeof document === 'undefined') return;
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerleave', onPointerLeave);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    attached = true;
  }
  function detach() {
    if (!attached) return;
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerleave', onPointerLeave);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    attached = false;
  }

  return {
    attach,
    detach,
    pointer() { return pointer; },
    takeClicks() { return clicks.splice(0, clicks.length); },
    takePressed() { const out = new Set(pressed); pressed.clear(); return out; },
    held() { return held; },
    // Movement direction from held WASD / arrow keys, normalised.
    moveDir() {
      let x = 0, y = 0;
      if (held.has('a') || held.has('ArrowLeft')) x -= 1;
      if (held.has('d') || held.has('ArrowRight')) x += 1;
      if (held.has('w') || held.has('ArrowUp')) y -= 1;
      if (held.has('s') || held.has('ArrowDown')) y += 1;
      if (x !== 0 && y !== 0) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
      return { x, y };
    },
  };
}
