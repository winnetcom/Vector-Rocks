/** Procedural Web Audio SFX — no sample files. */
export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private muted = false;
  private unlocked = false;
  private thrustOsc: OscillatorNode | null = null;
  private thrustGain: GainNode | null = null;
  private saucerOsc: OscillatorNode | null = null;
  private saucerGain: GainNode | null = null;
  private saucerLfo: OscillatorNode | null = null;
  private heartbeatTimer = 0;
  private heartbeatPeriod = 0.9;
  private heartbeatToggle = false;
  private thrusting = false;
  private saucerActive = false;

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): void {
    this.muted = !this.muted;
    if (this.master) {
      this.master.gain.value = this.muted ? 0 : 0.35;
    }
  }

  unlock(): void {
    if (this.unlocked) return;
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.35;
      this.master.connect(this.ctx.destination);
      void this.ctx.resume();
      this.unlocked = true;
    } catch {
      // Simulator / autoplay policy — keep game playable without audio.
      this.unlocked = false;
    }
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'square',
    vol = 0.4,
    slideTo?: number,
  ): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    }
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  private noiseBurst(dur: number, vol = 0.35, filterFreq = 1200): void {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.7;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
    src.stop(t0 + dur);
  }

  fire(): void {
    this.tone(880, 0.08, 'square', 0.22, 220);
  }

  /** Short metallic thump for ship-object bounces. */
  bounce(): void {
    this.tone(320, 0.07, 'square', 0.28, 90);
    this.noiseBurst(0.06, 0.22, 900);
  }

  explosion(size: 'small' | 'medium' | 'large'): void {
    const map = { small: 0.18, medium: 0.32, large: 0.5 } as const;
    const freqs = { small: 1800, medium: 900, large: 400 } as const;
    this.noiseBurst(map[size], 0.45, freqs[size]);
    this.tone(freqs[size] / 4, map[size], 'sawtooth', 0.2, 40);
  }

  extraLife(): void {
    if (!this.ctx || !this.master || this.muted) return;
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.12, 'square', 0.28), i * 90);
    });
  }

  setThrusting(on: boolean): void {
    this.thrusting = on;
    if (!this.ctx || !this.master) return;
    if (on && !this.thrustOsc) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      g.gain.value = this.muted ? 0 : 0.08;
      osc.connect(g);
      g.connect(this.master);
      osc.start();
      this.thrustOsc = osc;
      this.thrustGain = g;
    } else if (!on && this.thrustOsc) {
      try {
        this.thrustOsc.stop();
      } catch {
        /* ignore */
      }
      this.thrustOsc.disconnect();
      this.thrustGain?.disconnect();
      this.thrustOsc = null;
      this.thrustGain = null;
    } else if (this.thrustGain) {
      this.thrustGain.gain.value = this.muted || !on ? 0 : 0.08;
    }
  }

  setSaucer(on: boolean, small: boolean): void {
    this.saucerActive = on;
    if (!this.ctx || !this.master) return;
    if (on && !this.saucerOsc) {
      const osc = this.ctx.createOscillator();
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = small ? 880 : 440;
      lfo.type = 'sine';
      lfo.frequency.value = small ? 8 : 5;
      lfoGain.gain.value = small ? 120 : 80;
      g.gain.value = this.muted ? 0 : 0.12;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      osc.connect(g);
      g.connect(this.master);
      osc.start();
      lfo.start();
      this.saucerOsc = osc;
      this.saucerLfo = lfo;
      this.saucerGain = g;
    } else if (!on && this.saucerOsc) {
      try {
        this.saucerOsc.stop();
        this.saucerLfo?.stop();
      } catch {
        /* ignore */
      }
      this.saucerOsc.disconnect();
      this.saucerLfo?.disconnect();
      this.saucerGain?.disconnect();
      this.saucerOsc = null;
      this.saucerLfo = null;
      this.saucerGain = null;
    } else if (this.saucerGain) {
      this.saucerGain.gain.value = this.muted || !on ? 0 : 0.12;
      if (this.saucerOsc) this.saucerOsc.frequency.value = small ? 880 : 440;
    }
  }

  /** Call each fixed update with remaining rock count to pace heartbeat. */
  updateHeartbeat(dt: number, rockCount: number, playing: boolean): void {
    if (!playing || !this.unlocked) return;
    // Fewer rocks → faster thump (classic feel).
    const t = clamp01(1 - rockCount / 12);
    this.heartbeatPeriod = 0.95 - t * 0.55;
    this.heartbeatTimer -= dt;
    if (this.heartbeatTimer <= 0) {
      this.heartbeatTimer = this.heartbeatPeriod;
      const f = this.heartbeatToggle ? 70 : 55;
      this.heartbeatToggle = !this.heartbeatToggle;
      this.tone(f, 0.08, 'triangle', 0.35);
    }
  }

  refreshGains(): void {
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.35;
    if (this.thrustGain) this.thrustGain.gain.value = this.muted || !this.thrusting ? 0 : 0.08;
    if (this.saucerGain) this.saucerGain.gain.value = this.muted || !this.saucerActive ? 0 : 0.12;
  }
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}
