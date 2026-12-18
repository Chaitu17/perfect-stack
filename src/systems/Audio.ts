import { Storage } from '@/systems/Storage';

/**
 * Procedural Web Audio. Zero asset weight.
 * Rising pentatonic notes on each placement; chord on perfect; sweep on game over.
 */
export class AudioController {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  private readonly notes = [
    261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0,
  ];

  /** Lazily create the context on the first user gesture (autoplay policy). */
  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.applyVolume();
    } catch {
      this.ctx = null;
    }
    return this.ctx;
  }

  resume(): void {
    const ctx = this.ensure();
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  }

  applyVolume(): void {
    if (!this.master) return;
    const { muted, volume } = Storage.settings;
    this.master.gain.value = muted ? 0 : volume;
  }

  /** Note index rises with score/combo for the classic satisfying ramp. */
  playNote(index: number): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    this.resume();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const noteFreq = this.notes[index % this.notes.length];
    const octave = Math.floor(index / this.notes.length);
    osc.frequency.setValueAtTime(noteFreq * Math.pow(2, octave), ctx.currentTime);
    osc.type = 'sine';

    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  }

  playPerfect(comboLevel = 0): void {
    // Shift the chord up a little per combo step for an escalating reward.
    const shift = Math.pow(2, Math.min(comboLevel, 8) / 12);
    this.playChord([261.63, 329.63, 392.0, 523.25].map((f) => f * shift));
  }

  private playChord(freqs: number[]): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    this.resume();

    freqs.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = f;
      osc.type = 'triangle';
      gain.gain.setValueAtTime(0.05, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6 + i * 0.1);
      osc.connect(gain);
      gain.connect(this.master!);
      osc.start();
      osc.stop(ctx.currentTime + 1.0);
    });
  }

  playGameOver(): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    this.resume();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(100, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(30, ctx.currentTime + 0.5);
    osc.type = 'sawtooth';
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start();
    osc.stop(ctx.currentTime + 0.5);
  }
}
