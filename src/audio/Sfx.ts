export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private lastImpact = 0;

  unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private noise(duration: number, filterFreq: number, gain: number) {
    if (!this.ctx || !this.master) return;
    const sr = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, Math.ceil(sr * duration), sr);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 1.7;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.8;
    const amp = this.ctx.createGain();
    amp.gain.value = gain;
    src.connect(filter).connect(amp).connect(this.master);
    src.start();
  }

  gateSnap() {
    this.unlock();
    this.noise(0.075, 1500, 0.9);
    if (!this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(130, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(70, this.ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.12, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.09);
    osc.connect(gain).connect(this.master);
    osc.start();
    osc.stop(this.ctx.currentTime + 0.1);
  }

  impact(intensity = 1) {
    if (!this.ctx) return;
    const now = performance.now();
    if (now - this.lastImpact < 90) return;
    this.lastImpact = now;
    this.noise(0.045 + Math.min(0.05, intensity * 0.01), 750 + intensity * 120, Math.min(0.65, 0.16 + intensity * 0.035));
  }

  finish() {
    this.unlock();
    if (!this.ctx || !this.master) return;
    for (const [freq, delay] of [[660, 0], [880, 0.09], [1320, 0.18]] as const) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const t = this.ctx.currentTime + delay;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.35);
    }
  }
}
