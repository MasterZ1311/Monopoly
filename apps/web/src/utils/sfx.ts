const MUTE_KEY = 'monopoly:sfx_muted';

class SoundEffects {
  private ctx: AudioContext | null = null;
  private muted: boolean = false;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, String(muted));
    } catch {
      // ignore storage errors
    }
  }

  private tone(freq: number, duration: number, type: OscillatorType = 'sine', gainVal = 0.08, delay = 0): void {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playDice(): void {
    [0, 0.06, 0.13, 0.21].forEach((d, i) => {
      this.tone(240 + i * 45, 0.045, 'triangle', 0.07, d);
    });
  }

  public playHop(): void {
    this.tone(420, 0.05, 'sine', 0.05);
  }

  public playCash(): void {
    this.tone(880, 0.12, 'sine', 0.07, 0);
    this.tone(1174.66, 0.18, 'sine', 0.07, 0.07);
  }

  public playBid(): void {
    this.tone(660, 0.08, 'triangle', 0.06);
  }

  public playJail(): void {
    this.tone(130, 0.22, 'sawtooth', 0.06, 0);
    this.tone(98, 0.28, 'sawtooth', 0.05, 0.08);
  }

  public playYourTurn(): void {
    this.tone(523.25, 0.12, 'sine', 0.07, 0);
    this.tone(659.25, 0.14, 'sine', 0.07, 0.09);
    this.tone(783.99, 0.2, 'sine', 0.07, 0.18);
  }

  public playCard(): void {
    this.tone(520, 0.07, 'triangle', 0.05, 0);
    this.tone(700, 0.09, 'triangle', 0.05, 0.05);
  }

  public playWin(): void {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone(f, 0.25, 'sine', 0.08, i * 0.1);
    });
  }
}

export const sfx = new SoundEffects();
