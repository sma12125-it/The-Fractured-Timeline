import type { AudioSettings, WeatherState } from '../types/game';
import { SpatialAudioManager, type SpatialAudioContextInfo } from './spatialAudio';

export class ProceduralAudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public readonly spatial = new SpatialAudioManager();

  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private sirenOsc: OscillatorNode | null = null;
  private sirenGain: GainNode | null = null;
  private sirenPhase = 0;

  private clubStepTimer = 0;
  private clubStepIndex = 0;

  private initialized = false;
  private settings: AudioSettings = {
    master: 0.7,
    ambience: 0.6,
    sfx: 0.8,
    muted: false,
  };

  public initOnUserGesture() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.ambienceGain = ctx.createGain();
      this.sfxGain = ctx.createGain();

      this.ambienceGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(ctx.destination);

      // Shared procedural noise buffer (3 seconds)
      const bufferSize = ctx.sampleRate * 3;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        output[i] = (b0 + b1 + b2) * 0.45;
      }
      this.noiseBuffer = noiseBuffer;

      // Qazvin plateau ambient breeze (bandpass)
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuffer;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 480;
      windFilter.Q.value = 2.4;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.14;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(this.ambienceGain);
      windSrc.start();
      this.windFilter = windFilter;
      this.windGain = windGain;

      // Rain hiss layer (highpass)
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noiseBuffer;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1800;
      const rainGain = ctx.createGain();
      rainGain.gain.value = 0.0;
      rainSrc.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(this.ambienceGain);
      rainSrc.start();
      this.rainGain = rainGain;

      // Continuous Car Engine Synthesizer (muted unless driving)
      const engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 54;
      const engineSubOsc = ctx.createOscillator();
      engineSubOsc.type = 'triangle';
      engineSubOsc.frequency.value = 27;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 160;
      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      engineOsc.connect(engineFilter);
      engineSubOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(this.sfxGain);
      engineOsc.start();
      engineSubOsc.start();

      this.engineOsc = engineOsc;
      this.engineSubOsc = engineSubOsc;
      this.engineFilter = engineFilter;
      this.engineGain = engineGain;

      // Police Cruiser Siren Oscillator (muted unless wantedLevel > 0)
      const sirenOsc = ctx.createOscillator();
      sirenOsc.type = 'triangle';
      sirenOsc.frequency.value = 650;
      const sirenGain = ctx.createGain();
      sirenGain.gain.value = 0;
      sirenOsc.connect(sirenGain);
      sirenGain.connect(this.sfxGain);
      sirenOsc.start();
      this.sirenOsc = sirenOsc;
      this.sirenGain = sirenGain;

      this.spatial.init(ctx, this.ambienceGain, noiseBuffer);
      this.initialized = true;
      this.applySettings(this.settings);
    } catch {
      // Web Audio blocked or unavailable
    }
  }

  public applySettings(settings: AudioSettings) {
    this.settings = { ...settings };
    if (!this.ctx || !this.masterGain || !this.ambienceGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    const master = settings.muted ? 0 : settings.master;
    this.masterGain.gain.setTargetAtTime(master, now, 0.06);
    this.ambienceGain.gain.setTargetAtTime(settings.ambience, now, 0.06);
    this.sfxGain.gain.setTargetAtTime(settings.sfx, now, 0.06);
  }

  public updateEnvironment(weather: WeatherState, windStrength: number, _distToCoast: number, isIndoors = false) {
    if (!this.ctx || !this.windFilter || !this.rainGain || !this.windGain) return;
    const now = this.ctx.currentTime;
    if (isIndoors) {
      this.rainGain.gain.setTargetAtTime(0.0, now, 0.25);
      this.windGain.gain.setTargetAtTime(0.015, now, 0.25);
      return;
    }
    const targetWindGain = weather === 'storm' ? 0.22 : weather === 'snow' ? 0.09 : 0.11;
    this.windGain.gain.setTargetAtTime(targetWindGain, now, 0.35);

    const targetRain =
      weather === 'storm' ? 0.28 : weather === 'rain' ? 0.18 : weather === 'mist' ? 0.03 : 0.0;
    this.rainGain.gain.setTargetAtTime(targetRain, now, 0.5);
    this.windFilter.frequency.setTargetAtTime(weather === 'snow' ? 310 : 380 + windStrength * 280, now, 0.4);
  }

  public updateSpatial(dt: number, info: SpatialAudioContextInfo) {
    this.spatial.update(dt, this.settings.muted, info);
  }

  public updateVehicleAudio(active: boolean, speedMps: number) {
    if (!this.ctx || !this.engineOsc || !this.engineSubOsc || !this.engineFilter || !this.engineGain) return;
    const now = this.ctx.currentTime;
    if (!active || this.settings.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const norm = Math.min(1, Math.abs(speedMps) / 24);
    const freq = 52 + norm * 96;
    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.08);
    this.engineSubOsc.frequency.setTargetAtTime(freq * 0.5, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(150 + norm * 360, now, 0.08);
    this.engineGain.gain.setTargetAtTime(0.055 + norm * 0.05, now, 0.08);
  }

  public updateSiren(active: boolean, dt: number) {
    if (!this.ctx || !this.sirenOsc || !this.sirenGain) return;
    const now = this.ctx.currentTime;
    if (!active || this.settings.muted) {
      this.sirenGain.gain.setTargetAtTime(0, now, 0.12);
      return;
    }
    this.sirenPhase += dt * 3.4;
    const wail = 640 + Math.sin(this.sirenPhase) * 240;
    this.sirenOsc.frequency.setTargetAtTime(wail, now, 0.04);
    this.sirenGain.gain.setTargetAtTime(0.045, now, 0.1);
  }

  public playCarHorn(isModern: boolean) {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const f1 = isModern ? 420 : 370;
    const f2 = isModern ? 525 : 465;
    for (const freq of [f1, f2]) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.02);
      gain.gain.setValueAtTime(0.10, now + 0.24);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  public playCrashImpact(intensity = 0.7) {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const clamped = Math.max(0.2, Math.min(1.0, intensity));

    // Metallic thump
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.22);
    g.gain.setValueAtTime(0.24 * clamped, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);

    // Crunch noise burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(780, now);
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.22 * clamped, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.22);
    }
  }

  public playPunchHit(heavy = false) {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 185 : 145, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    g.gain.setValueAtTime(heavy ? 0.26 : 0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playThunder() {
    if (!this.ctx || !this.ambienceGain || this.settings.muted || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(220, now);
    lp.frequency.exponentialRampToValueAtTime(75, now + 1.8);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.38, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.ambienceGain);
    src.start(now);
    src.stop(now + 2.3);
  }

  public updateClubMusic(inClub: boolean, dt: number) {
    if (!inClub || !this.ctx || !this.ambienceGain || this.settings.muted) {
      this.clubStepTimer = 0;
      return;
    }
    this.clubStepTimer += dt;
    const stepInterval = 0.24; // ~125 BPM 8th-note groove
    if (this.clubStepTimer >= stepInterval) {
      this.clubStepTimer -= stepInterval;
      const now = this.ctx.currentTime;
      const step = this.clubStepIndex % 8;
      this.clubStepIndex++;

      if (step % 2 === 0) {
        const kick = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        kick.type = 'sine';
        kick.frequency.setValueAtTime(118, now);
        kick.frequency.exponentialRampToValueAtTime(40, now + 0.14);
        kGain.gain.setValueAtTime(0.18, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        kick.connect(kGain);
        kGain.connect(this.ambienceGain);
        kick.start(now);
        kick.stop(now + 0.17);
      }

      const bassNotes = [55, 65.41, 73.42, 82.41];
      if (step % 2 === 1 || step === 0) {
        const bass = this.ctx.createOscillator();
        const bFilter = this.ctx.createBiquadFilter();
        const bGain = this.ctx.createGain();
        bass.type = 'triangle';
        const note = bassNotes[Math.floor(this.clubStepIndex / 4) % bassNotes.length];
        bass.frequency.setValueAtTime(note * (step % 4 === 3 ? 2 : 1), now);
        bFilter.type = 'lowpass';
        bFilter.frequency.setValueAtTime(420, now);
        bGain.gain.setValueAtTime(0.08, now);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.20);
        bass.connect(bFilter);
        bFilter.connect(bGain);
        bGain.connect(this.ambienceGain);
        bass.start(now);
        bass.stop(now + 0.21);
      }
    }
  }

  public playDoorTransition(isVehicle = false) {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isVehicle ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isVehicle ? 140 : 280, now);
    osc.frequency.exponentialRampToValueAtTime(isVehicle ? 75 : 440, now + 0.12);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playFootstep(surface: 'grass' | 'sand' | 'wood' | 'stone') {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    const baseFreq = surface === 'wood' ? 115 : surface === 'stone' ? 150 : surface === 'sand' ? 75 : 95;
    osc.type = surface === 'wood' ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(baseFreq + Math.random() * 25, now);
    osc.frequency.exponentialRampToValueAtTime(35, now + 0.07);

    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playMechanicalClick(pitch = 1.0) {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(320 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(110 * pitch, now + 0.06);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playScannerPing(resonance = 1.0) {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620 * resonance, now);
    osc.frequency.exponentialRampToValueAtTime(1180 * resonance, now + 0.22);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  public playTimeWarp(toPast: boolean) {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'sine';

    const startF = toPast ? 520 : 140;
    const endF = toPast ? 110 : 660;

    osc1.frequency.setValueAtTime(startF, now);
    osc1.frequency.exponentialRampToValueAtTime(endF, now + 1.1);

    osc2.frequency.setValueAtTime(startF * 1.5, now);
    osc2.frequency.exponentialRampToValueAtTime(endF * 1.5, now + 1.1);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(320, now + 1.15);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.18);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.25);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.3);
    osc2.stop(now + 1.3);
  }

  public playConsequenceChime() {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.11, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.55);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + 0.58);
    });
  }

  public dispose() {
    this.spatial.dispose();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.initialized = false;
    }
  }
}
