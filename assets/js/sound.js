// orchard · sound, written in code. No files. A coin drops, rings, a stem grows, a gold leaf chimes, then a low warm pad.
export class Score {
  constructor(){ this.on = localStorage.getItem("orchard:snd") !== "off"; this.ctx = null; this.pad = null; }
  wake(){ if (this.ctx || !this.on) return !!this.ctx; try { const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C(); } catch (e) { return false; }
    const c = this.ctx; this.out = c.createGain(); this.out.gain.value = .9; const comp = c.createDynamicsCompressor(); this.out.connect(comp); comp.connect(c.destination);
    this.verb = this.reverb(2.8); this.verb.connect(this.out); return true; }
  toggle(){ this.on = !this.on; localStorage.setItem("orchard:snd", this.on ? "on" : "off"); if (!this.on && this.ctx) { this.ctx.close(); this.ctx = null; this.pad = null; } return this.on; }
  get t(){ return this.ctx ? this.ctx.currentTime : 0; }
  reverb(sec){ const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6); }
    const v = c.createConvolver(); v.buffer = b; const g = c.createGain(); g.gain.value = .35; v.connect(g); const o = c.createGain(); o.connect(v); o.connect(this.out); o._wet = g; g.connect(this.out); return o; }
  env(g, t, a, peak, d){ g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); }
  tone(f, t, peak, d, type, a){ const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = type || "sine"; o.frequency.value = f; this.env(g, t, a || .004, peak, d); o.connect(g); g.connect(this.verb); o.start(t); o.stop(t + d + .1); return o; }
  noise(t, d, f0, f1, peak, q){ const c = this.ctx, n = c.sampleRate * d, b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b; const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = q || 1.2; bp.frequency.setValueAtTime(f0, t); bp.frequency.exponentialRampToValueAtTime(f1, t + d);
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + d * .4); g.gain.linearRampToValueAtTime(0, t + d); s.connect(bp); bp.connect(g); g.connect(this.verb); s.start(t); }
  // a struck coin: inharmonic partials that ring and fade
  ring(t, f, k){ k = k || 1; [[1, .5], [2.76, .22], [5.4, .1], [8.93, .05]].forEach(([r, a], i) => this.tone(f * r, t, a * .2 * k, 2.6 - i * .5)); }
  cue(name, at){ if (!this.ctx) return; const t = Math.max(this.t, at == null ? this.t : at);
    if (name === "drop") { this.noise(t, .7, 6000, 900, .05, 2); this.tone(2200, t + .55, .03, .4); }
    if (name === "land") { const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + .35); this.env(g, t, .004, .5, .5); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + .7);
      this.noise(t, .25, 900, 200, .12, .8); this.ring(t + .01, 932, 1.2); }
    if (name === "grow") { this.noise(t, 2.4, 300, 3200, .05, 3); [523, 659, 784, 988].forEach((f, i) => this.tone(f, t + .3 + i * .42, .05, 1.6, "triangle", .08)); }
    if (name === "gold") { const c = this.ctx, car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain(); car.frequency.value = 1046.5; mod.frequency.value = 1046.5 * 3.5; mg.gain.setValueAtTime(1800, t); mg.gain.exponentialRampToValueAtTime(20, t + 2.5);
      mod.connect(mg); mg.connect(car.frequency); this.env(g, t, .004, .16, 3.2); car.connect(g); g.connect(this.verb); car.start(t); mod.start(t); car.stop(t + 3.5); mod.stop(t + 3.5); this.tone(523.25, t, .08, 3, "sine"); this.tone(1568, t + .12, .04, 2.2); }
    if (name === "tick") { this.tone(1760, t, .025, .18); this.tone(2637, t + .01, .012, .12); }
    if (name === "leaf") { this.ring(t, 1318, .6); } }
  // the warm low bed after the intro
  bed(){ if (!this.ctx || this.pad) return; const c = this.ctx, t = this.t, g = c.createGain(), lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 520; lp.Q.value = .6;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.035, t + 6); lp.connect(g); g.connect(this.verb);
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = .05; lg.gain.value = 180; lfo.connect(lg); lg.connect(lp.frequency); lfo.start(t);
    const os = [110, 110.7, 164.8, 220.4, 277.2].map((f, i) => { const o = c.createOscillator(); o.type = i < 2 ? "sawtooth" : "triangle"; o.frequency.value = f; const og = c.createGain(); og.gain.value = i < 2 ? .5 : .25; o.connect(og); og.connect(lp); o.start(t); return o; });
    this.pad = { g, os, lfo }; } }
