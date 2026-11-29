// audio.js - tiny WebAudio synth: no sound files, every hit, whoosh, throw and
// overdrive roar is built from oscillators and short noise bursts at play time.

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.enabled = true;
    this.muted = false;
  }

  unlock() {
    if (this.ctx || !this.enabled) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) { this.enabled = false; return; }
    try {
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.32;
      this.master.connect(this.ctx.destination);
    } catch { this.enabled = false; }
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master) this.master.gain.value = muted ? 0 : 0.32;
  }

  noise(duration) {
    if (!this.noiseBuffer) {
      const length = Math.floor(this.ctx.sampleRate * 0.5);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;
    }
    const source = this.ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.8;
    source.connect(filter).connect(gain).connect(this.master);
    const now = this.ctx.currentTime;
    gain.gain.setValueAtTime(0.5, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.start(now);
    source.stop(now + duration + 0.02);
    return filter;
  }

  tone(freq, to, duration, type = 'sine', volume = 0.5, delay = 0) {
    if (!this.ctx) return;
    const start = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
    osc.connect(gain).connect(this.master);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  play(name, power = 1) {
    if (!this.ctx || this.ctx.state === 'suspended' || this.muted) return;
    try {
      if (name === 'jab') {
        this.noise(0.09).frequency.value = 1500;
        this.tone(180, 70, 0.09, 'triangle', 0.5);
      } else if (name === 'heavy') {
        this.noise(0.16).frequency.value = 700;
        this.tone(120, 42, 0.24, 'sawtooth', 0.6);
      } else if (name === 'kick') {
        this.noise(0.13).frequency.value = 1000;
        this.tone(150, 60, 0.15, 'triangle', 0.5);
      } else if (name === 'block') {
        this.noise(0.08).frequency.value = 3400;
        this.tone(880, 520, 0.07, 'square', 0.18);
      } else if (name === 'whiff') {
        this.noise(0.1).frequency.value = 2200;
      } else if (name === 'jump') {
        this.tone(260, 480, 0.09, 'sine', 0.16);
      } else if (name === 'dash') {
        this.noise(0.16).frequency.value = 3000;
      } else if (name === 'throw') {
        this.noise(0.2).frequency.value = 520;
        this.tone(96, 38, 0.3, 'square', 0.45);
        this.noise(0.1).frequency.value = 2400;
      } else if (name === 'wall') {
        this.noise(0.24).frequency.value = 900;
        this.tone(140, 48, 0.32, 'sawtooth', 0.4);
        this.tone(2600, 1800, 0.12, 'sine', 0.12);
      } else if (name === 'super') {
        this.noise(0.55).frequency.value = 260;
        this.tone(60, 220, 0.7, 'sawtooth', 0.5);
        this.tone(320, 90, 0.5, 'square', 0.2, 0.12);
        this.tone(880, 2200, 0.6, 'sine', 0.14, 0.2);
      } else if (name === 'meter') {
        this.tone(660, 990, 0.12, 'triangle', 0.2);
        this.tone(990, 1320, 0.16, 'sine', 0.12, 0.08);
      } else if (name === 'ko') {
        this.noise(0.7).frequency.value = 300;
        this.tone(82, 28, 0.9, 'sawtooth', 0.55);
        this.tone(220, 55, 0.5, 'square', 0.18);
      } else if (name === 'bell') {
        this.tone(880, 870, 0.5, 'sine', 0.25);
        this.tone(1320, 1310, 0.4, 'sine', 0.12);
      } else if (name === 'select') {
        this.tone(520, 820, 0.1, 'square', 0.18);
      } else if (name === 'win') {
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.24, i * 0.095));
      }
      this.master.gain.value = (this.muted ? 0 : 0.32) * (0.8 + Math.min(1.4, power) * 0.2);
    } catch { /* never let audio break the fight */ }
  }
}
