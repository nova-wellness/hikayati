// Generated ambience — every note is synthesised in the browser, so there is
// no track to license and nothing to rip. Maqam-flavoured, slow, warm.

const SCALES = {
  hijaz: [293.66, 311.13, 369.99, 392.0, 440.0, 466.16, 523.25],
  nahawand: [261.63, 293.66, 311.13, 349.23, 392.0, 415.3, 466.16],
  rast: [261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 466.16],
  bayati: [293.66, 311.13, 329.63, 392.0, 440.0, 466.16, 523.25],
};

const MOOD_TEMPO = { warm: 2.0, dreamy: 2.7, festive: 1.4, calm: 3.1 };
const MOOD_SCALE = { warm: 'hijaz', dreamy: 'nahawand', festive: 'rast', calm: 'bayati' };

export class Ambience {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.streamDest = null;
    this.timer = null;
    this.mood = 'warm';
    this.playing = false;
    this.nodes = [];
    this.step = 0;
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.0;
    this.streamDest = ctx.createMediaStreamDestination();

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 3;

    this.master.connect(comp);
    comp.connect(ctx.destination);
    comp.connect(this.streamDest);

    // reverb
    const conv = ctx.createConvolver();
    conv.buffer = this.makeImpulse(ctx, 3.2, 2.4);
    this.reverb = ctx.createGain();
    this.reverb.gain.value = 0.42;
    this.reverb.connect(conv);
    conv.connect(this.master);
    this.conv = conv;
    return ctx;
  }

  makeImpulse(ctx, seconds, decay) {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const n = Math.pow(1 - i / len, decay);
        d[i] = (Math.random() * 2 - 1) * n * 0.6;
      }
    }
    return buf;
  }

  getStream() {
    return this.streamDest ? this.streamDest.stream : null;
  }

  async start(mood = 'warm') {
    const ctx = this.ensure();
    if (ctx.state === 'suspended') await ctx.resume();
    this.mood = mood;
    this.playing = true;
    this.master.gain.cancelScheduledValues(ctx.currentTime);
    this.master.gain.setTargetAtTime(0.5, ctx.currentTime, 0.8);
    this.buildPad();
    this.schedule();
  }

  setMood(mood) {
    this.mood = mood;
    if (!this.ctx || !this.playing) return;
    this.buildPad();
    this.schedule();
  }

  buildPad() {
    const ctx = this.ctx;
    if (this.pad) {
      this.pad.forEach((n) => {
        try {
          n.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.6);
          setTimeout(() => { try { n.osc.stop(); } catch (e) {} }, 2200);
        } catch (e) {}
      });
    }
    const scale = SCALES[MOOD_SCALE[this.mood] || 'hijaz'];
    const base = scale[0] / 2;
    const voices = [base, scale[4] / 2, scale[2], scale[5]];
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 320;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    const g = ctx.createGain();
    g.gain.value = 0.0;
    g.gain.setTargetAtTime(0.055, ctx.currentTime, 1.4);
    filter.connect(g);
    g.connect(this.master);
    g.connect(this.reverb);

    this.pad = voices.map((f, i) => {
      const osc = ctx.createOscillator();
      osc.type = i % 2 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = (i - 1.5) * 4;
      const vg = ctx.createGain();
      vg.gain.value = 0.3 / (i + 1);
      const trem = ctx.createOscillator();
      trem.frequency.value = 0.11 + i * 0.03;
      const tg = ctx.createGain();
      tg.gain.value = 0.12 / (i + 1);
      trem.connect(tg);
      tg.connect(vg.gain);
      trem.start();
      osc.connect(vg);
      vg.connect(filter);
      osc.start();
      return { osc, gain: vg };
    });
    this.padFilter = filter;
  }

  pluck(freq, when, gain = 0.16) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = freq * 2.01;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, when);
    g.gain.linearRampToValueAtTime(gain, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, when + 1.6);
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(2600, when);
    filt.frequency.exponentialRampToValueAtTime(700, when + 1.4);
    osc.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(filt);
    filt.connect(this.master);
    filt.connect(this.reverb);
    osc.start(when);
    osc2.start(when);
    osc.stop(when + 1.8);
    osc2.stop(when + 1.8);
  }

  schedule() {
    if (this.timer) clearTimeout(this.timer);
    const loop = () => {
      if (!this.playing || !this.ctx) return;
      const scale = SCALES[MOOD_SCALE[this.mood] || 'hijaz'];
      const tempo = MOOD_TEMPO[this.mood] || 2.0;
      const t = this.ctx.currentTime + 0.05;
      const pattern = [0, 2, 4, 3, 5, 4, 2, 1];
      const idx = pattern[this.step % pattern.length];
      const octave = this.step % 8 === 0 ? 1 : (this.step % 3 === 0 ? 2 : 1);
      this.pluck(scale[idx] * octave, t, 0.13);
      if (this.step % 4 === 2) this.pluck(scale[(idx + 3) % 7] * 2, t + tempo * 0.5, 0.07);
      this.step++;
      this.timer = setTimeout(loop, tempo * 1000 * (0.92 + Math.random() * 0.16));
    };
    loop();
  }

  stop() {
    this.playing = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.ctx && this.master) {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    }
  }

  async resume() {
    if (this.ctx && this.ctx.state === 'suspended') await this.ctx.resume();
  }
}
