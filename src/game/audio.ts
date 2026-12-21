import { SurfaceType } from '../shared/types';

export class HorrorAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientStarted = false;
  private droneOsc: OscillatorNode | null = null;
  private buzzOsc: OscillatorNode | null = null;
  private heartbeatTimer = 0;
  private ambientClangTimer = 7;

  private masterVol = 0.75;
  private sfxVol = 0.85;
  private ambVol = 0.65;
  private muted = false;

  public unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();
    this.ambienceGain = this.ctx.createGain();
    this.sfxGain.connect(this.masterGain);
    this.ambienceGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
    this.applyVolumes();

    // Generate reusable white noise buffer (2 seconds)
    const sampleRate = this.ctx.sampleRate;
    const len = sampleRate * 2;
    this.noiseBuffer = this.ctx.createBuffer(1, len, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.startAmbience();
  }

  public isUnlocked(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  public setVolumes(master: number, sfx: number, ambience: number, muted: boolean): void {
    this.masterVol = master;
    this.sfxVol = sfx;
    this.ambVol = ambience;
    this.muted = muted;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.masterGain || !this.sfxGain || !this.ambienceGain || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, t, 0.04);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, t, 0.04);
    this.ambienceGain.gain.setTargetAtTime(this.ambVol, t, 0.04);
  }

  private startAmbience(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer || this.ambientStarted) return;
    this.ambientStarted = true;

    // Low ventilation drone
    this.droneOsc = this.ctx.createOscillator();
    this.droneOsc.type = 'sawtooth';
    this.droneOsc.frequency.value = 46;
    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 110;
    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0.09;
    this.droneOsc.connect(droneFilter).connect(droneGain).connect(this.ambienceGain);
    this.droneOsc.start();

    // Subtle filtered air vent wind noise
    const wind = this.ctx.createBufferSource();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    const windFilter = this.ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 280;
    windFilter.Q.value = 1.4;
    const windGain = this.ctx.createGain();
    windGain.gain.value = 0.055;
    wind.connect(windFilter).connect(windGain).connect(this.ambienceGain);
    wind.start();

    // Faint fluorescent hum
    this.buzzOsc = this.ctx.createOscillator();
    this.buzzOsc.type = 'triangle';
    this.buzzOsc.frequency.value = 120;
    const buzzGain = this.ctx.createGain();
    buzzGain.gain.value = 0.009;
    this.buzzOsc.connect(buzzGain).connect(this.ambienceGain);
    this.buzzOsc.start();
  }

  public updateAmbience(dt: number, monsterDist: number, chasing: boolean, powerOn: boolean): void {
    if (!this.ctx || !this.ambienceGain || this.muted) return;

    // Subtle distant facility metallic impact for atmospheric dread
    this.ambientClangTimer -= dt;
    if (this.ambientClangTimer <= 0) {
      this.ambientClangTimer = 11 + Math.random() * 14;
      this.playDistantClang();
    }

    // Subtle heartbeat when Subject 09 is close or chasing
    if (monsterDist < 16 || chasing) {
      const intensity = chasing ? 1 : Math.max(0, 1 - monsterDist / 16);
      const interval = chasing ? 0.55 : 0.95 - intensity * 0.3;
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = interval;
        this.playHeartbeat(0.12 + intensity * 0.28);
      }
    }

    if (this.droneOsc) {
      this.droneOsc.frequency.setTargetAtTime(powerOn ? 58 : 44, this.ctx.currentTime, 0.4);
    }
  }

  private playHeartbeat(volume: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const thump = (offset: number, freq: number, gain: number) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);
      osc.frequency.exponentialRampToValueAtTime(32, now + offset + 0.14);
      g.gain.setValueAtTime(0.001, now + offset);
      g.gain.linearRampToValueAtTime(gain, now + offset + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(now + offset);
      osc.stop(now + offset + 0.18);
    };
    thump(0, 66, volume);
    thump(0.18, 56, volume * 0.7);
  }

  private playDistantClang(): void {
    if (!this.ctx || !this.ambienceGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 180 + Math.random() * 240;
    filter.Q.value = 8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.07, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0005, now + 1.4);
    src.connect(filter).connect(g).connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 1.45);
  }

  public playFootstep(surface: SurfaceType, sprinting: boolean, crouching: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const vol = crouching ? 0.045 : sprinting ? 0.2 : 0.11;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    if (surface === 'metal') {
      filter.type = 'bandpass';
      filter.frequency.value = 950 + Math.random() * 350;
      filter.Q.value = 3.5;
    } else if (surface === 'clinical' || surface === 'tile') {
      filter.type = 'highpass';
      filter.frequency.value = 480 + Math.random() * 140;
    } else {
      filter.type = 'lowpass';
      filter.frequency.value = 320 + Math.random() * 120;
    }
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (surface === 'metal' ? 0.14 : 0.09));
    src.connect(filter).connect(g).connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.16);
  }

  public playFlashlightClick(on: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(on ? 1600 : 1150, now);
    osc.frequency.exponentialRampToValueAtTime(on ? 2400 : 680, now + 0.03);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public playPickup(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.setValueAtTime(640, now + 0.07);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playDoor(open: boolean): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(open ? 190 : 280, now);
    filter.frequency.linearRampToValueAtTime(open ? 420 : 140, now + 0.35);
    filter.Q.value = 5.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    src.connect(filter).connect(g).connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.45);
  }

  public playGeneratorStart(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(38, now);
    osc.frequency.exponentialRampToValueAtTime(118, now + 1.4);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 280;
    g.gain.setValueAtTime(0.02, now);
    g.gain.linearRampToValueAtTime(0.28, now + 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
    osc.connect(filter).connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 1.85);
  }

  public playSwitch(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.22);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playKeypadBeep(success: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = success ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(success ? 880 : 190, now);
    if (success) osc.frequency.setValueAtTime(1180, now + 0.09);
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (success ? 0.35 : 0.28));
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playMonsterRoar(distance: number, pan = 0): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const atten = Math.max(0.12, Math.min(1, 1 - distance / 36));
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.75);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 340;
    filter.Q.value = 2.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32 * atten, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      osc.connect(filter).connect(g).connect(panner).connect(this.sfxGain);
    } else {
      osc.connect(filter).connect(g).connect(this.sfxGain);
    }
    osc.start(now);
    osc.stop(now + 0.9);
  }

  public playMonsterFootstep(distance: number, pan = 0): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || distance > 28) return;
    const atten = Math.max(0.06, Math.min(1, 1 - distance / 28));
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(72, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.19);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28 * atten, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    if (typeof this.ctx.createStereoPanner === 'function') {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      osc.connect(g).connect(panner).connect(this.sfxGain);
    } else {
      osc.connect(g).connect(this.sfxGain);
    }
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playAttackHit(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.38);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.44);
  }

  public playPing(): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(1120, now + 0.14);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  public playOutcomeSting(victory: boolean): void {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const notes = victory ? [330, 440, 554, 659] : [185, 165, 130, 92];
    notes.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = victory ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.18);
      g.gain.setValueAtTime(0.001, now + idx * 0.18);
      g.gain.linearRampToValueAtTime(0.18, now + idx * 0.18 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.18 + 0.55);
      osc.connect(g).connect(this.sfxGain!);
      osc.start(now + idx * 0.18);
      osc.stop(now + idx * 0.18 + 0.6);
    });
  }

  public dispose(): void {
    try {
      this.droneOsc?.stop();
      this.buzzOsc?.stop();
      void this.ctx?.close();
    } catch {
      // ignore close errors
    }
    this.ctx = null;
  }
}
