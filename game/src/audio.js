// Verdant Acres — audio.js
// WebAudio blips, no audio files. Everything is wrapped so a missing
// AudioContext (or a browser that blocks it) never breaks the game.
// AudioContext is created lazily on the first user gesture (main.js calls
// ensure() from click / key handlers); sounds called before that are no-ops.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let master = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AC = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) || null;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      return true;
    } catch (_e) {
      ctx = null;
      return false;
    }
  }

  // One short oscillator blip: freq slides from f0 to f1 over `dur` seconds.
  function blip(f0, f1, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    try {
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(f0, t0);
      if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch (_e) { /* a failed blip must never break the game */ }
  }

  // A short burst of filtered noise (water splash).
  function splash(dur = 0.25, vol = 0.25) {
    if (!ctx || muted) return;
    try {
      const t0 = ctx.currentTime;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1200;
      filter.Q.value = 0.8;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filter); filter.connect(gain); gain.connect(master);
      src.start(t0);
    } catch (_e) { /* ignore */ }
  }

  return {
    ensure,
    setMuted(m) { muted = !!m; },
    isMuted() { return muted; },
    ready() { return !!ctx; },
    plant()   { blip(220, 110, 0.12, 'sine', 0.25); },
    water()   { splash(0.28, 0.22); blip(600, 300, 0.18, 'sine', 0.08); },
    harvest() { blip(523, 523, 0.1, 'triangle', 0.2); blip(784, 784, 0.16, 'triangle', 0.2, 0.09); },
    coin()    { blip(988, 988, 0.09, 'square', 0.1); blip(1319, 1319, 0.18, 'square', 0.1, 0.08); },
    error()   { blip(160, 90, 0.22, 'sawtooth', 0.14); },
    season()  { [523, 659, 784, 1047].forEach((f, i) => blip(f, f, 0.16, 'triangle', 0.16, i * 0.11)); },
    levelUp() { [392, 523, 659, 784].forEach((f, i) => blip(f, f, 0.14, 'triangle', 0.16, i * 0.09)); },
    click()   { blip(700, 500, 0.05, 'sine', 0.08); },
  };
}
