// audio.js — every sound is synthesised live with WebAudio: no audio files,
// no network. A tiny helper builds short oscillator sweeps and filtered noise
// bursts, and each game event gets its own small recipe.

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.noiseBuf = null;
  }

  /** Create the context on the first user gesture; browsers require that. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    const len = Math.floor(this.ctx.sampleRate * 0.5);
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type, vol, slideTo = null, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol, filterFreq, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  swing() {
    this.noise(0.09, 0.16, 2600);
    this.tone(320, 0.08, 'sine', 0.08, 140);
  }

  hit(heavy) {
    this.noise(heavy ? 0.16 : 0.1, heavy ? 0.5 : 0.34, heavy ? 900 : 1400);
    this.tone(heavy ? 130 : 190, heavy ? 0.18 : 0.1, 'triangle', 0.4, 55);
  }

  block() {
    this.tone(620, 0.07, 'square', 0.14, 420);
    this.noise(0.05, 0.12, 4200);
  }

  jump() {
    this.tone(240, 0.12, 'sine', 0.12, 520);
  }

  land() {
    this.noise(0.06, 0.12, 500);
  }

  special() {
    this.tone(180, 0.28, 'sawtooth', 0.2, 980);
    this.noise(0.25, 0.22, 3200);
  }

  ko() {
    this.tone(90, 0.7, 'sine', 0.55, 32);
    this.noise(0.5, 0.4, 600);
    this.tone(440, 0.12, 'square', 0.1, 880, 0.05);
  }

  round() {
    this.tone(523, 0.1, 'triangle', 0.22);
    this.tone(784, 0.16, 'triangle', 0.22, null, 0.1);
  }

  win() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => this.tone(n, 0.22, 'triangle', 0.22, null, i * 0.11));
  }

  ui() {
    this.tone(880, 0.06, 'sine', 0.14, 660);
  }
}
