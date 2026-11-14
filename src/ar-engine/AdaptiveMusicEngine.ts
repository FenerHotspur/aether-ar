export interface AdaptiveMusicMetrics {
  isPlaying: boolean;
  nearestEnemyDist: number;
  activeEnemyCount: number;
  wave: number;
  waveTotal: number;
  overdriveActive: boolean;
}

const CALM_SEMITONES = [0, 3, 7, 10, 12, 7, 3, 0];
const TENSE_SEMITONES = [0, 1, 3, 7, 8, 7, 5, 1];
const CRITICAL_SEMITONES = [0, 1, 6, 7, 12, 13, 6, 1];

export class AdaptiveMusicEngine {
  private getContext: () => AudioContext | null;
  private isEnabled: () => boolean;

  private masterGain: GainNode | null = null;
  private filterNode: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private tension = 0;
  private stepIndex = 0;
  private stepAccumulator = 0;

  constructor(
    getContext: () => AudioContext | null,
    isEnabled: () => boolean,
  ) {
    this.getContext = getContext;
    this.isEnabled = isEnabled;
  }

  private ensureBus(ctx: AudioContext): boolean {
    if (ctx.state !== 'running') return false;

    if (!this.masterGain || !this.filterNode) {
      this.filterNode = ctx.createBiquadFilter();
      this.filterNode.type = 'lowpass';
      this.filterNode.frequency.setValueAtTime(420, ctx.currentTime);
      this.filterNode.Q.setValueAtTime(2.2, ctx.currentTime);

      this.masterGain = ctx.createGain();
      this.masterGain.gain.setValueAtTime(0, ctx.currentTime);

      this.filterNode.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      // Pre-build short noise buffer for subtle percussive ticks (zero per-step alloc)
      const len = Math.floor(ctx.sampleRate * 0.045);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
      }
      this.noiseBuffer = buf;
    }

    return true;
  }

  public update(delta: number, metrics: AdaptiveMusicMetrics): void {
    const ctx = this.getContext();
    if (!ctx) return;
    if (!this.ensureBus(ctx)) return;
    if (!this.masterGain || !this.filterNode) return;

    const now = ctx.currentTime;
    const active = metrics.isPlaying && this.isEnabled();

    if (!active) {
      this.masterGain.gain.setTargetAtTime(0, now, 0.08);
      this.stepAccumulator = 0;
      return;
    }

    // 1. Compute normalized tension (0..1) from enemy proximity + wave intensity
    const proximityTension = Math.max(
      0,
      Math.min(1, 1 - (metrics.nearestEnemyDist - 1.6) / 9.5),
    );
    const enemyLoad = Math.max(
      0,
      Math.min(
        1,
        metrics.activeEnemyCount / Math.max(3, metrics.waveTotal * 0.65),
      ),
    );
    const waveEscalation = Math.max(
      0,
      Math.min(0.45, (metrics.wave - 1) * 0.09),
    );
    const targetTension = Math.max(
      0,
      Math.min(
        1,
        proximityTension * 0.55 +
          enemyLoad * 0.25 +
          waveEscalation +
          (metrics.overdriveActive ? 0.16 : 0),
      ),
    );

    const smoothRate = Math.min(1, delta * 3.4);
    this.tension += (targetTension - this.tension) * smoothRate;

    // 2. Smoothly modulate master volume and low-pass brightness with tension
    const targetVolume = 0.11 + this.tension * 0.11;
    const targetCutoff = 380 + this.tension * 2100;
    const targetQ = 1.6 + this.tension * 3.8;

    this.masterGain.gain.setTargetAtTime(targetVolume, now, 0.1);
    this.filterNode.frequency.setTargetAtTime(targetCutoff, now, 0.1);
    this.filterNode.Q.setTargetAtTime(targetQ, now, 0.1);

    // 3. Adaptive BPM (92 BPM calm -> 162 BPM high tension) on 16th-note grid
    const bpm = 92 + this.tension * 70;
    const stepDuration = 60 / bpm / 4;

    this.stepAccumulator += delta;
    if (this.stepAccumulator >= stepDuration) {
      this.stepAccumulator -= stepDuration;
      if (this.stepAccumulator > stepDuration) {
        this.stepAccumulator = 0;
      }
      this.triggerStep(ctx, now, metrics);
      this.stepIndex = (this.stepIndex + 1) % 16;
    }
  }

  private triggerStep(
    ctx: AudioContext,
    now: number,
    metrics: AdaptiveMusicMetrics,
  ): void {
    if (!this.filterNode) return;

    const step = this.stepIndex;
    const t = this.tension;

    // Root pitch ascends subtly with wave intensity and proximity tension (D2 -> G2)
    const waveShift = Math.min(3, Math.floor((metrics.wave - 1) / 2));
    const tensionShift = t > 0.72 ? 2 : t > 0.42 ? 1 : 0;
    const rootMidi = 38 + waveShift + tensionShift; // D2 = 38
    const rootFreq = 440 * Math.pow(2, (rootMidi - 69) / 12);

    // 1. Sub-bass pulse (quarter notes when calm, 8ths/16ths as tension climbs)
    const playBass =
      step % 4 === 0 ||
      (t > 0.3 && step % 2 === 0) ||
      (t > 0.78 && step % 2 === 1);

    if (playBass) {
      const bassOsc = ctx.createOscillator();
      const bassGain = ctx.createGain();
      const accent = step % 4 === 0 ? 1.0 : 0.62;
      const freqShift = step === 12 || step === 14 ? 1.122 : 1.0;

      bassOsc.type = t > 0.55 ? 'sawtooth' : 'triangle';
      bassOsc.frequency.setValueAtTime(rootFreq * freqShift, now);

      bassGain.gain.setValueAtTime(0.24 * accent, now);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      bassOsc.connect(bassGain);
      bassGain.connect(this.filterNode);
      bassOsc.start(now);
      bassOsc.stop(now + 0.15);
    }

    // 2. Adaptive tension synth arpeggio (pitch & interval scale react to danger)
    const playArp =
      (t < 0.25 && step % 4 === 2) ||
      (t >= 0.25 && t < 0.6 && step % 2 === 0) ||
      t >= 0.6;

    if (playArp) {
      const pattern =
        t > 0.7
          ? CRITICAL_SEMITONES
          : t > 0.35
            ? TENSE_SEMITONES
            : CALM_SEMITONES;
      const semitone = pattern[step % pattern.length];
      const octaveBoost = metrics.overdriveActive || t > 0.8 ? 24 : 12;
      const arpMidi = rootMidi + octaveBoost + semitone;
      const arpFreq = 440 * Math.pow(2, (arpMidi - 69) / 12);

      const arpOsc = ctx.createOscillator();
      const arpGain = ctx.createGain();
      arpOsc.type = t > 0.65 ? 'sawtooth' : 'triangle';
      arpOsc.frequency.setValueAtTime(arpFreq, now);

      const arpLevel = 0.06 + t * 0.085;
      arpGain.gain.setValueAtTime(arpLevel, now);
      arpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      arpOsc.connect(arpGain);
      arpGain.connect(this.filterNode);
      arpOsc.start(now);
      arpOsc.stop(now + 0.12);
    }

    // 3. Kick drum pulse on downbeats (+ syncopation at medium/high tension)
    const playKick =
      step === 0 ||
      step === 8 ||
      (t > 0.32 && (step === 4 || step === 12)) ||
      (t > 0.68 && step === 10);

    if (playKick) {
      const kickOsc = ctx.createOscillator();
      const kickGain = ctx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(115 + t * 30, now);
      kickOsc.frequency.exponentialRampToValueAtTime(42, now + 0.09);

      kickGain.gain.setValueAtTime(0.28 + t * 0.14, now);
      kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);

      kickOsc.connect(kickGain);
      kickGain.connect(this.filterNode);
      kickOsc.start(now);
      kickOsc.stop(now + 0.12);
    }

    // 4. Crisp off-beat hi-hat ticks as tension rises
    if (this.noiseBuffer && t > 0.28 && (step % 4 === 2 || (t > 0.65 && step % 2 === 1))) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(4200, now);

      const hatGain = ctx.createGain();
      hatGain.gain.setValueAtTime(0.03 + t * 0.06, now);
      hatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

      src.connect(hp);
      hp.connect(hatGain);
      hatGain.connect(this.filterNode);
      src.start(now);
    }
  }

  public dispose(): void {
    try {
      this.filterNode?.disconnect();
      this.masterGain?.disconnect();
    } catch {
      // Ignore Web Audio cleanup errors
    }
    this.filterNode = null;
    this.masterGain = null;
    this.noiseBuffer = null;
  }
}
