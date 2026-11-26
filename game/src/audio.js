// Synthesised sound: engine hum, wind, chimes, thuds. No audio files.
// Everything is built with WebAudio oscillators/noise on first user gesture.
export class Sound {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
    this.started = false;
  }

  ensure() {
    if (this.started) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      // Engine: two detuned saws through a lowpass, pitch follows throttle.
      this.engineOsc = this.ctx.createOscillator();
      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.value = 52;
      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sawtooth'; osc2.frequency.value = 55;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 320; lp.Q.value = 1.2;
      this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;
      this.engineOsc.connect(lp); osc2.connect(lp);
      lp.connect(this.engineGain); this.engineGain.connect(this.ctx.destination);
      this.engineOsc.start(); osc2.start();
      this.engineOsc2 = osc2;
      // Wind: looped noise buffer through a bandpass.
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf; noise.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 480; bp.Q.value = 0.6;
      this.windGain = this.ctx.createGain(); this.windGain.gain.value = 0;
      noise.connect(bp); bp.connect(this.windGain); this.windGain.connect(this.ctx.destination);
      noise.start();
      this.started = true;
    } catch { /* audio is optional */ }
  }

  setEngine(throttle, speedKmh, boosting) {
    if (!this.started || !this.enabled) return;
    const t = this.ctx.currentTime;
    const f = 48 + throttle * 70 + (boosting ? 30 : 0);
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.08);
    this.engineOsc2.frequency.setTargetAtTime(f * 1.01, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.045 + throttle * 0.05, t, 0.1);
    this.windGain.gain.setTargetAtTime(Math.min(0.06, speedKmh / 4200), t, 0.15);
  }

  duck() {
    if (!this.started) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.05);
    this.windGain.gain.setTargetAtTime(0, t, 0.05);
  }

  blip(freq, dur, type, vol, when = 0) {
    if (!this.started || !this.enabled) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type || 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.16, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + dur + 0.05);
  }

  ring() { this.blip(880, 0.22, 'sine', 0.2); this.blip(1318, 0.3, 'sine', 0.16, 0.07); }
  pickup() { this.blip(660, 0.14, 'triangle', 0.18); this.blip(990, 0.18, 'triangle', 0.14, 0.06); }
  deliver() { [523, 659, 784, 1046].forEach((f, i) => this.blip(f, 0.24, 'sine', 0.17, i * 0.09)); }
  crash() {
    if (!this.started || !this.enabled) return;
    const t = this.ctx.currentTime;
    const len = this.ctx.sampleRate * 0.4;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const g = this.ctx.createGain(); g.gain.value = 0.4;
    src.connect(g); g.connect(this.ctx.destination); src.start(t);
    this.blip(70, 0.4, 'sine', 0.3);
  }
  click() { this.blip(520, 0.07, 'square', 0.06); }
}
