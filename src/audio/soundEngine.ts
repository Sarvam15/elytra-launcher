import type { BiomeId, SoundEngineApi } from '../types/elytra';

export const ELYTRA_SOUND_STORAGE_KEY = 'elytra_sound_enabled';

type AudioContextConstructor = typeof AudioContext;

interface WindowWithWebkitAudio extends Window {
  AudioContext?: AudioContextConstructor;
  webkitAudioContext?: AudioContextConstructor;
}

interface BiomeProfile {
  scaleNotes: readonly number[];
  padVoices: readonly [number, number, number];
  subFreq: number;
  padCutoff: number;
  padGain: number;
  subGain: number;
  motifDelayMs: readonly [number, number];
  motifWet: number;
  motifBrightness: number;
  crystallineMix: number;
  emberGain: number;
  chimeRootHz: number;
}

const BIOME_PROFILES: Record<BiomeId, BiomeProfile> = {
  sky: {
    // Bright airy C Lydian / Cmaj9
    scaleNotes: [130.81, 196.0, 246.94, 293.66, 329.63, 369.99, 440.0, 587.33],
    padVoices: [196.0, 246.94, 329.63],
    subFreq: 65.41,
    padCutoff: 1420,
    padGain: 0.062,
    subGain: 0.04,
    motifDelayMs: [1650, 3100],
    motifWet: 0.62,
    motifBrightness: 1.05,
    crystallineMix: 0.28,
    emberGain: 0,
    chimeRootHz: 523.25,
  },
  overworld: {
    // Warm pastoral Dmaj7 / Gmaj9
    scaleNotes: [146.83, 220.0, 277.18, 329.63, 369.99, 440.0, 493.88, 659.25],
    padVoices: [146.83, 277.18, 369.99],
    subFreq: 73.42,
    padCutoff: 1120,
    padGain: 0.06,
    subGain: 0.042,
    motifDelayMs: [1750, 3250],
    motifWet: 0.56,
    motifBrightness: 0.88,
    crystallineMix: 0.14,
    emberGain: 0,
    chimeRootHz: 587.33,
  },
  redstone: {
    // Moody atmospheric D minor9 / Bbmaj7
    scaleNotes: [73.42, 110.0, 130.81, 164.81, 174.61, 220.0, 261.63],
    padVoices: [110.0, 174.61, 261.63],
    subFreq: 73.42,
    padCutoff: 700,
    padGain: 0.066,
    subGain: 0.052,
    motifDelayMs: [2000, 3400],
    motifWet: 0.64,
    motifBrightness: 0.62,
    crystallineMix: 0.06,
    emberGain: 0.011,
    chimeRootHz: 440.0,
  },
  end: {
    // Haunting cosmic F# minor11
    scaleNotes: [92.5, 138.59, 164.81, 207.65, 220.0, 277.18, 329.63, 415.3],
    padVoices: [138.59, 164.81, 207.65],
    subFreq: 92.5,
    padCutoff: 960,
    padGain: 0.056,
    subGain: 0.044,
    motifDelayMs: [1900, 3400],
    motifWet: 0.72,
    motifBrightness: 1.12,
    crystallineMix: 0.54,
    emberGain: 0,
    chimeRootHz: 493.88,
  },
};

const PINK_NOISE_DURATION_SEC = 1.6;
const REVERB_DURATION_SEC = 2.3;
const BIOME_CROSSFADE_TAU = 0.45;
const WHOOSH_COOLDOWN_SEC = 0.55;
const TICK_COOLDOWN_SEC = 0.032;
const HOVER_COOLDOWN_SEC = 0.045;
const SELECT_COOLDOWN_SEC = 0.045;
const CHIME_COOLDOWN_SEC = 0.045;
const CRAFT_COOLDOWN_SEC = 0.09;
const PORTAL_COOLDOWN_SEC = 0.35;

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function humanize(base: number, ratio = 0.04): number {
  return base * (1 + (Math.random() * 2 - 1) * ratio);
}

function semitoneRatio(semitones: number): number {
  return Math.pow(2, clamp(semitones, -12, 24) / 12);
}

export function readStoredSoundEnabled(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.localStorage.getItem(ELYTRA_SOUND_STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function writeStoredSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(ELYTRA_SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage quota or private-mode access errors.
  }
}

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const win = window as WindowWithWebkitAudio;
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function createPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const frameCount = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, frameCount, sampleRate);
  const data = buffer.getChannelData(0);

  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;

  for (let i = 0; i < frameCount; i += 1) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    data[i] = clamp(pink * 0.11, -1, 1);
  }

  return buffer;
}

/**
 * Generates a silky stereo algorithmic hall impulse response with
 * time-varying low-pass damping so reverb tails stay warm and free of static hiss.
 */
function createHallImpulseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const frameCount = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, frameCount, sampleRate);
  const attackFrames = Math.max(1, Math.floor(sampleRate * 0.022));
  const earlyTapsSec = [0.017, 0.031, 0.049, 0.073];

  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    let lpState = 0;
    let lpState2 = 0;

    for (let i = 0; i < frameCount; i += 1) {
      const progress = i / frameCount;
      const env = Math.pow(1 - progress, 2.9);
      const attack = i < attackFrames ? i / attackFrames : 1;
      const white = Math.random() * 2 - 1;

      const dampCoeff = 0.36 - 0.28 * progress;
      lpState += dampCoeff * (white - lpState);
      lpState2 += dampCoeff * 0.85 * (lpState - lpState2);

      data[i] = lpState2 * env * attack * 0.52;
    }

    for (let t = 0; t < earlyTapsSec.length; t += 1) {
      const tapOffset = earlyTapsSec[t] + (ch === 1 ? 0.0045 : 0);
      const idx = Math.floor(tapOffset * sampleRate);
      if (idx > 0 && idx < frameCount - 2) {
        const tapGain = 0.14 * Math.pow(0.72, t);
        data[idx] += tapGain;
        data[idx + 1] += tapGain * 0.5;
      }
    }
  }

  return buffer;
}

interface PadVoiceNodes {
  oscA: OscillatorNode;
  oscB: OscillatorNode;
  voiceGain: GainNode;
  panner: StereoPannerNode;
}

interface AmbientBedNodes {
  musicBusGain: GainNode;
  padFilter: BiquadFilterNode;
  padGain: GainNode;
  padLfo: OscillatorNode;
  padLfoDepth: GainNode;
  padVoices: PadVoiceNodes[];
  subOsc: OscillatorNode;
  subWarmOsc: OscillatorNode;
  subFilter: BiquadFilterNode;
  subGain: GainNode;
  emberSource: AudioBufferSourceNode;
  emberBandpass: BiquadFilterNode;
  emberLowpass: BiquadFilterNode;
  emberGain: GainNode;
}

interface ToneSpec {
  type: OscillatorType;
  startAt: number;
  freqStart: number;
  freqEnd?: number;
  freqRampSec?: number;
  peakGain: number;
  attackSec: number;
  decaySec: number;
  cutoffHz?: number;
  cutoffEndHz?: number;
  pan?: number;
  dry?: number;
  wet?: number;
}

interface NoiseSpec {
  startAt: number;
  filterType: BiquadFilterType;
  freqStart: number;
  freqPeak?: number;
  freqPeakSec?: number;
  freqEnd?: number;
  q: number;
  peakGain: number;
  attackSec: number;
  decaySec: number;
  dry?: number;
  wet?: number;
}

export class ElytraSoundEngine implements Omit<SoundEngineApi, 'toggle'> {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private reverbConvolver: ConvolverNode | null = null;
  private reverbReturnGain: GainNode | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private ambientBed: AmbientBedNodes | null = null;

  private _enabled = false;
  private unlocked = false;
  private currentBiome: BiomeId = 'sky';
  private motifTimerId: number | null = null;
  private lastMotifIndex = 3;
  private visibilityBound = false;

  private lastTickTime = 0;
  private lastHoverTime = 0;
  private lastSelectTime = 0;
  private lastChimeTime = 0;
  private lastCraftTime = 0;
  private lastPortalTime = 0;
  private lastWhooshTime = 0;

  public get enabled(): boolean {
    return this._enabled;
  }

  public setEnabled(next: boolean): void {
    this._enabled = next;
    if (!this.ctx || !this.masterGain) {
      if (!next) {
        this.stopMotifScheduler();
      }
      return;
    }

    const now = this.ctx.currentTime;
    try {
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(next ? 1 : 0, now, next ? 0.035 : 0.06);
    } catch {
      // Ignore audio scheduling errors in restricted contexts.
    }

    if (next) {
      if (this.unlocked && !this.isDocumentHidden()) {
        this.startMusic();
      }
    } else {
      this.stopMusic();
    }
  }

  public unlock(): AudioContext | null {
    this.unlocked = true;
    const ctx = this.ensureContext();
    if (!ctx) {
      return null;
    }

    const startIfReady = () => {
      if (this._enabled && !this.isDocumentHidden()) {
        this.startMusic();
      }
    };

    if (ctx.state === 'suspended') {
      try {
        void ctx.resume().then(startIfReady).catch(() => undefined);
      } catch {
        // Autoplay policies may reject resume outside an active user gesture.
      }
    } else {
      startIfReady();
    }

    return ctx;
  }

  public setBiome = (biome: BiomeId): void => {
    const changed = this.currentBiome !== biome;
    this.currentBiome = biome;

    if (!this.ctx || !this.ambientBed || !changed) {
      return;
    }

    this.applyBiomeProfile(this.ambientBed, BIOME_PROFILES[biome], this.ctx.currentTime);
  };

  public playTick = (pitchOffset = 0): void => {
    const ctx = this.getReadyForSfx(true);
    if (!ctx || !this.canTrigger('tick', ctx.currentTime, TICK_COOLDOWN_SEC)) {
      return;
    }

    const now = ctx.currentTime;
    const ratio = semitoneRatio(pitchOffset) * humanize(1, 0.035);
    const vel = humanize(1, 0.05);

    // Tactile 6ms filtered-pink-noise keycap contact transient
    this.playNoiseEnvelope(ctx, {
      startAt: now,
      filterType: 'bandpass',
      freqStart: clamp(1120 * ratio, 480, 2200),
      q: 1.7,
      peakGain: 0.05 * vel,
      attackSec: 0.0012,
      decaySec: 0.0085,
      dry: 1,
      wet: 0.12,
    });

    // Warm damped stone/wood body (195Hz -> 88Hz)
    this.playToneEnvelope(ctx, {
      type: 'triangle',
      startAt: now,
      freqStart: clamp(195 * ratio, 90, 420),
      freqEnd: clamp(88 * ratio, 50, 220),
      freqRampSec: 0.026,
      peakGain: 0.068 * vel,
      attackSec: 0.0015,
      decaySec: 0.036,
      cutoffHz: 560,
      dry: 1,
      wet: 0.16,
    });
  };

  public playHover = (pitchOffset = 0): void => {
    const ctx = this.getReadyForSfx(false);
    if (!ctx || !this.canTrigger('hover', ctx.currentTime, HOVER_COOLDOWN_SEC)) {
      return;
    }

    const now = ctx.currentTime;
    const ratio = semitoneRatio(pitchOffset);
    const vel = humanize(1, 0.05);
    const profile = BIOME_PROFILES[this.currentBiome];

    // Delicate brushed-felt bandpass breath (<= 0.016 gain)
    this.playNoiseEnvelope(ctx, {
      startAt: now,
      filterType: 'bandpass',
      freqStart: clamp(1550 * ratio, 700, 3200),
      q: 2.2,
      peakGain: 0.0075 * vel,
      attackSec: 0.01,
      decaySec: 0.048,
      dry: 0.55,
      wet: 0.42,
    });

    // Gentle scale-tuned sine kiss into stereo reverb
    this.playToneEnvelope(ctx, {
      type: 'sine',
      startAt: now,
      freqStart: clamp(profile.chimeRootHz * ratio * humanize(1, 0.004), 220, 1480),
      peakGain: 0.01 * vel,
      attackSec: 0.008,
      decaySec: 0.085,
      dry: 0.45,
      wet: 0.65,
    });
  };

  public playSelect = (pitchOffset = 0): void => {
    const ctx = this.getReadyForSfx(true);
    if (!ctx || !this.canTrigger('select', ctx.currentTime, SELECT_COOLDOWN_SEC)) {
      return;
    }

    const now = ctx.currentTime;
    const ratio = semitoneRatio(pitchOffset);
    const vel = humanize(1, 0.04);
    const rootHz = clamp(440 * ratio * humanize(1, 0.004), 220, 1200);

    // Clean obsidian glass detent
    this.playNoiseEnvelope(ctx, {
      startAt: now,
      filterType: 'bandpass',
      freqStart: clamp(1680 * ratio, 900, 3400),
      q: 2.4,
      peakGain: 0.032 * vel,
      attackSec: 0.0012,
      decaySec: 0.011,
      dry: 0.9,
      wet: 0.22,
    });

    this.playToneEnvelope(ctx, {
      type: 'sine',
      startAt: now,
      freqStart: clamp(235 * ratio * humanize(1, 0.03), 120, 480),
      freqEnd: clamp(122 * ratio, 70, 240),
      freqRampSec: 0.022,
      peakGain: 0.044 * vel,
      attackSec: 0.0018,
      decaySec: 0.032,
      dry: 1,
      wet: 0.18,
    });

    // Subtle harmonic fifth confirmation
    this.playToneEnvelope(ctx, {
      type: 'sine',
      startAt: now,
      freqStart: rootHz,
      peakGain: 0.026 * vel,
      attackSec: 0.004,
      decaySec: 0.14,
      dry: 0.85,
      wet: 0.42,
    });

    this.playToneEnvelope(ctx, {
      type: 'sine',
      startAt: now + 0.016,
      freqStart: rootHz * 1.498,
      peakGain: 0.02 * vel,
      attackSec: 0.004,
      decaySec: 0.16,
      dry: 0.78,
      wet: 0.48,
    });
  };

  public playChime = (pitchOffset = 0): void => {
    const ctx = this.getReadyForSfx(false);
    if (!ctx || !this.canTrigger('chime', ctx.currentTime, CHIME_COOLDOWN_SEC)) {
      return;
    }

    const now = ctx.currentTime;
    const profile = BIOME_PROFILES[this.currentBiome];
    const baseFreq = clamp(
      profile.chimeRootHz * semitoneRatio(pitchOffset) * humanize(1, 0.004),
      220,
      1760,
    );
    const vel = humanize(1, 0.04);
    const pan = clamp((pitchOffset - 2) * 0.04, -0.35, 0.35);

    // Acoustic kalimba tine pluck transient
    this.playNoiseEnvelope(ctx, {
      startAt: now,
      filterType: 'bandpass',
      freqStart: clamp(baseFreq * 2.4, 900, 3600),
      q: 2.5,
      peakGain: 0.014 * vel,
      attackSec: 0.0015,
      decaySec: 0.014,
      dry: 0.85,
      wet: 0.52,
    });

    // Fundamental + warm triangle harmonic + crystal fifth shimmer
    this.playToneEnvelope(ctx, {
      type: 'sine',
      startAt: now,
      freqStart: baseFreq,
      peakGain: 0.048 * vel,
      attackSec: 0.005,
      decaySec: 0.48,
      cutoffHz: 3400,
      cutoffEndHz: 1400,
      pan,
      dry: 0.85,
      wet: 0.56,
    });

    this.playToneEnvelope(ctx, {
      type: 'triangle',
      startAt: now,
      freqStart: baseFreq * 2,
      peakGain: 0.014 * vel,
      attackSec: 0.004,
      decaySec: 0.18,
      cutoffHz: 3000,
      pan,
      dry: 0.85,
      wet: 0.56,
    });

    this.playToneEnvelope(ctx, {
      type: 'sine',
      startAt: now + 0.028,
      freqStart: baseFreq * 1.498,
      peakGain: 0.018 * vel,
      attackSec: 0.006,
      decaySec: 0.38,
      cutoffHz: 3400,
      pan,
      dry: 0.8,
      wet: 0.62,
    });
  };

  public playCraft = (): void => {
    const ctx = this.getReadyForSfx(true);
    if (!ctx || !this.canTrigger('craft', ctx.currentTime, CRAFT_COOLDOWN_SEC)) {
      return;
    }

    const now = ctx.currentTime;
    const vel = humanize(1, 0.04);

    // Weighted timber workbench thud
    this.playNoiseEnvelope(ctx, {
      startAt: now,
      filterType: 'lowpass',
      freqStart: 760,
      q: 0.9,
      peakGain: 0.052 * vel,
      attackSec: 0.002,
      decaySec: 0.018,
      dry: 1,
      wet: 0.18,
    });

    this.playToneEnvelope(ctx, {
      type: 'triangle',
      startAt: now,
      freqStart: humanize(196, 0.03),
      freqEnd: 72,
      freqRampSec: 0.082,
      peakGain: 0.082 * vel,
      attackSec: 0.003,
      decaySec: 0.11,
      cutoffHz: 580,
      dry: 1,
      wet: 0.24,
    });

    // Micro-staggered crystalline chord (C5 + G5 + D6)
    const chord: ReadonlyArray<{
      freq: number;
      delay: number;
      gain: number;
      decay: number;
      pan: number;
    }> = [
      { freq: 523.25, delay: 0.024, gain: 0.036, decay: 0.34, pan: -0.18 },
      { freq: 783.99, delay: 0.054, gain: 0.028, decay: 0.38, pan: 0.06 },
      { freq: 1174.66, delay: 0.088, gain: 0.02, decay: 0.46, pan: 0.24 },
    ];

    for (const voice of chord) {
      this.playToneEnvelope(ctx, {
        type: 'sine',
        startAt: now + voice.delay,
        freqStart: voice.freq * humanize(1, 0.003),
        peakGain: voice.gain * vel,
        attackSec: 0.005,
        decaySec: voice.decay,
        pan: voice.pan,
        dry: 0.85,
        wet: 0.58,
      });
    }
  };

  public playPortalHum = (intensity = 0.7): void => {
    const ctx = this.getReadyForSfx(false);
    if (!ctx || !this.canTrigger('portal', ctx.currentTime, PORTAL_COOLDOWN_SEC)) {
      return;
    }

    const now = ctx.currentTime;
    const norm = clamp(intensity, 0.15, 1);

    this.playToneEnvelope(ctx, {
      type: 'sine',
      startAt: now,
      freqStart: 92.5,
      peakGain: 0.044 * norm,
      attackSec: 0.24,
      decaySec: 1.15,
      cutoffHz: 520,
      cutoffEndHz: 220,
      dry: 0.75,
      wet: 0.7,
    });

    this.playToneEnvelope(ctx, {
      type: 'triangle',
      startAt: now,
      freqStart: 138.59 * humanize(1, 0.006),
      peakGain: 0.022 * norm,
      attackSec: 0.28,
      decaySec: 1.1,
      cutoffHz: 680,
      cutoffEndHz: 220,
      dry: 0.72,
      wet: 0.7,
    });

    this.playToneEnvelope(ctx, {
      type: 'sine',
      startAt: now + 0.08,
      freqStart: 369.99,
      peakGain: 0.015 * norm,
      attackSec: 0.26,
      decaySec: 1.12,
      dry: 0.55,
      wet: 0.74,
    });
  };

  public playCloudWhoosh = (intensity = 0.65): void => {
    const ctx = this.getReadyForSfx(false);
    if (!ctx || !this.canTrigger('whoosh', ctx.currentTime, WHOOSH_COOLDOWN_SEC)) {
      return;
    }

    const now = ctx.currentTime;
    const norm = clamp(intensity, 0.1, 1);

    // Band 1: warm low-mid atmospheric air body
    this.playNoiseEnvelope(ctx, {
      startAt: now,
      filterType: 'lowpass',
      freqStart: 190,
      freqPeak: 640,
      freqPeakSec: 0.28,
      freqEnd: 150,
      q: 0.75,
      peakGain: 0.05 * norm,
      attackSec: 0.24,
      decaySec: 0.86,
      dry: 0.85,
      wet: 0.44,
    });

    // Band 2: silky high breeze shimmer
    this.playNoiseEnvelope(ctx, {
      startAt: now,
      filterType: 'bandpass',
      freqStart: 720,
      freqPeak: 1420,
      freqPeakSec: 0.3,
      freqEnd: 560,
      q: 1.1,
      peakGain: 0.018 * norm,
      attackSec: 0.28,
      decaySec: 0.84,
      dry: 0.7,
      wet: 0.52,
    });
  };

  private getReadyForSfx(allowUnlock: boolean): AudioContext | null {
    if (!this._enabled) {
      return null;
    }
    if (!this.ctx) {
      if (!allowUnlock) {
        return null;
      }
      return this.unlock();
    }
    if (this.ctx.state === 'suspended') {
      if (!allowUnlock && !this.unlocked) {
        return null;
      }
      return this.unlock();
    }
    return this.masterGain ? this.ctx : null;
  }

  private canTrigger(
    kind: 'tick' | 'hover' | 'select' | 'chime' | 'craft' | 'portal' | 'whoosh',
    now: number,
    cooldownSec: number,
  ): boolean {
    const map: Record<typeof kind, number> = {
      tick: this.lastTickTime,
      hover: this.lastHoverTime,
      select: this.lastSelectTime,
      chime: this.lastChimeTime,
      craft: this.lastCraftTime,
      portal: this.lastPortalTime,
      whoosh: this.lastWhooshTime,
    };
    if (now - map[kind] < cooldownSec) {
      return false;
    }
    if (kind === 'tick') this.lastTickTime = now;
    if (kind === 'hover') this.lastHoverTime = now;
    if (kind === 'select') this.lastSelectTime = now;
    if (kind === 'chime') this.lastChimeTime = now;
    if (kind === 'craft') this.lastCraftTime = now;
    if (kind === 'portal') this.lastPortalTime = now;
    if (kind === 'whoosh') this.lastWhooshTime = now;
    return true;
  }

  private playToneEnvelope(ctx: AudioContext, spec: ToneSpec): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = spec.type;
    osc.frequency.setValueAtTime(spec.freqStart, spec.startAt);
    if (spec.freqEnd !== undefined && spec.freqRampSec !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, spec.freqEnd),
        spec.startAt + spec.freqRampSec,
      );
    }

    gain.gain.setValueAtTime(0.0001, spec.startAt);
    gain.gain.linearRampToValueAtTime(spec.peakGain, spec.startAt + spec.attackSec);
    gain.gain.exponentialRampToValueAtTime(0.0001, spec.startAt + spec.decaySec);

    let tail: AudioNode = gain;
    osc.connect(gain);

    let filter: BiquadFilterNode | null = null;
    if (spec.cutoffHz !== undefined) {
      filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(0.7, spec.startAt);
      filter.frequency.setValueAtTime(spec.cutoffHz, spec.startAt);
      if (spec.cutoffEndHz !== undefined) {
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(80, spec.cutoffEndHz),
          spec.startAt + spec.decaySec,
        );
      }
      tail.connect(filter);
      tail = filter;
    }

    let panner: StereoPannerNode | null = null;
    if (spec.pan !== undefined) {
      panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(clamp(spec.pan, -1, 1), spec.startAt);
      tail.connect(panner);
      tail = panner;
    }

    const disconnectBus = this.routeToBus(tail, spec.dry ?? 1, spec.wet ?? 0);

    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
      filter?.disconnect();
      panner?.disconnect();
      disconnectBus();
    };

    osc.start(spec.startAt);
    osc.stop(spec.startAt + spec.decaySec + 0.025);
  }

  private playNoiseEnvelope(ctx: AudioContext, spec: NoiseSpec): void {
    const source = this.createNoiseSource(ctx);
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    filter.type = spec.filterType;
    filter.Q.setValueAtTime(spec.q, spec.startAt);
    filter.frequency.setValueAtTime(spec.freqStart, spec.startAt);

    if (spec.freqPeak !== undefined && spec.freqPeakSec !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, spec.freqPeak),
        spec.startAt + spec.freqPeakSec,
      );
    }
    if (spec.freqEnd !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(40, spec.freqEnd),
        spec.startAt + spec.decaySec,
      );
    }

    gain.gain.setValueAtTime(0.0001, spec.startAt);
    gain.gain.linearRampToValueAtTime(spec.peakGain, spec.startAt + spec.attackSec);
    gain.gain.exponentialRampToValueAtTime(0.0001, spec.startAt + spec.decaySec);

    source.connect(filter);
    filter.connect(gain);
    const disconnectBus = this.routeToBus(gain, spec.dry ?? 1, spec.wet ?? 0);

    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      disconnectBus();
    };

    const duration = spec.decaySec + 0.02;
    const maxOffset = Math.max(0, PINK_NOISE_DURATION_SEC - duration - 0.05);
    source.start(spec.startAt, Math.random() * maxOffset, duration);
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) {
      return this.ctx;
    }

    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) {
      return null;
    }

    try {
      const ctx = new AudioCtx();
      const now = ctx.currentTime;

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(this._enabled ? 1 : 0, now);

      // Soft analog tape low-pass shelf (~9500Hz)
      const tapeShelfFilter = ctx.createBiquadFilter();
      tapeShelfFilter.type = 'lowpass';
      tapeShelfFilter.frequency.setValueAtTime(9500, now);
      tapeShelfFilter.Q.setValueAtTime(0.62, now);

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-16, now);
      compressor.knee.setValueAtTime(14, now);
      compressor.ratio.setValueAtTime(3.2, now);
      compressor.attack.setValueAtTime(0.004, now);
      compressor.release.setValueAtTime(0.14, now);

      masterGain.connect(tapeShelfFilter);
      tapeShelfFilter.connect(compressor);
      compressor.connect(ctx.destination);

      // Procedural stereo hall reverb (~2.3s damped decay)
      const reverbConvolver = ctx.createConvolver();
      reverbConvolver.buffer = createHallImpulseBuffer(ctx, REVERB_DURATION_SEC);

      const reverbReturnFilter = ctx.createBiquadFilter();
      reverbReturnFilter.type = 'lowpass';
      reverbReturnFilter.frequency.setValueAtTime(4200, now);
      reverbReturnFilter.Q.setValueAtTime(0.6, now);

      const reverbReturnGain = ctx.createGain();
      reverbReturnGain.gain.setValueAtTime(0.36, now);

      reverbConvolver.connect(reverbReturnFilter);
      reverbReturnFilter.connect(reverbReturnGain);
      reverbReturnGain.connect(masterGain);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.reverbConvolver = reverbConvolver;
      this.reverbReturnGain = reverbReturnGain;
      this.pinkNoiseBuffer = createPinkNoiseBuffer(ctx, PINK_NOISE_DURATION_SEC);

      this.bindVisibilityListener();
      return ctx;
    } catch {
      return null;
    }
  }

  private createNoiseSource(ctx: AudioContext): AudioBufferSourceNode {
    if (!this.pinkNoiseBuffer) {
      this.pinkNoiseBuffer = createPinkNoiseBuffer(ctx, PINK_NOISE_DURATION_SEC);
    }
    const source = ctx.createBufferSource();
    source.buffer = this.pinkNoiseBuffer;
    return source;
  }

  private routeToBus(node: AudioNode, dryLevel: number, wetLevel: number): () => void {
    let dryGain: GainNode | null = null;
    let wetGain: GainNode | null = null;

    if (this.masterGain && dryLevel > 0) {
      if (dryLevel === 1) {
        node.connect(this.masterGain);
      } else if (this.ctx) {
        dryGain = this.ctx.createGain();
        dryGain.gain.setValueAtTime(dryLevel, this.ctx.currentTime);
        node.connect(dryGain);
        dryGain.connect(this.masterGain);
      }
    }

    if (this.reverbConvolver && wetLevel > 0 && this.ctx) {
      wetGain = this.ctx.createGain();
      wetGain.gain.setValueAtTime(wetLevel, this.ctx.currentTime);
      node.connect(wetGain);
      wetGain.connect(this.reverbConvolver);
    }

    return () => {
      dryGain?.disconnect();
      wetGain?.disconnect();
    };
  }

  private ensureAmbientBed(ctx: AudioContext): AmbientBedNodes {
    if (this.ambientBed) {
      return this.ambientBed;
    }

    const now = ctx.currentTime;
    const profile = BIOME_PROFILES[this.currentBiome];

    const musicBusGain = ctx.createGain();
    musicBusGain.gain.setValueAtTime(0, now);
    this.routeToBus(musicBusGain, 0.72, 0.56);

    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(profile.padCutoff, now);
    padFilter.Q.setValueAtTime(0.85, now);

    const padGain = ctx.createGain();
    padGain.gain.setValueAtTime(profile.padGain, now);
    padFilter.connect(padGain);
    padGain.connect(musicBusGain);

    // 0.06Hz breathing LFO modulating pad cutoff organically
    const padLfo = ctx.createOscillator();
    const padLfoDepth = ctx.createGain();
    padLfo.type = 'sine';
    padLfo.frequency.setValueAtTime(0.06, now);
    padLfoDepth.gain.setValueAtTime(210, now);
    padLfo.connect(padLfoDepth);
    padLfoDepth.connect(padFilter.frequency);
    padLfo.start(now);

    const panPositions = [-0.36, 0.02, 0.36] as const;
    const padVoices: PadVoiceNodes[] = profile.padVoices.map((freq, index) => {
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const voiceGain = ctx.createGain();
      const panner = ctx.createStereoPanner();

      oscA.type = 'triangle';
      oscA.frequency.setValueAtTime(freq * 0.9974, now);

      oscB.type = 'sine';
      oscB.frequency.setValueAtTime(freq * 1.0026, now);

      voiceGain.gain.setValueAtTime(0.34, now);
      panner.pan.setValueAtTime(panPositions[index] ?? 0, now);

      oscA.connect(voiceGain);
      oscB.connect(voiceGain);
      voiceGain.connect(panner);
      panner.connect(padFilter);

      oscA.start(now);
      oscB.start(now);

      return { oscA, oscB, voiceGain, panner };
    });

    // Deep sub root + gentle harmonic warmth
    const subOsc = ctx.createOscillator();
    const subWarmOsc = ctx.createOscillator();
    const subFilter = ctx.createBiquadFilter();
    const subGain = ctx.createGain();

    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(profile.subFreq, now);

    subWarmOsc.type = 'triangle';
    subWarmOsc.frequency.setValueAtTime(profile.subFreq * 2, now);

    subFilter.type = 'lowpass';
    subFilter.frequency.setValueAtTime(220, now);
    subFilter.Q.setValueAtTime(0.7, now);

    const warmLevel = ctx.createGain();
    warmLevel.gain.setValueAtTime(0.18, now);

    subGain.gain.setValueAtTime(profile.subGain, now);

    subOsc.connect(subFilter);
    subWarmOsc.connect(warmLevel);
    warmLevel.connect(subFilter);
    subFilter.connect(subGain);
    subGain.connect(musicBusGain);

    subOsc.start(now);
    subWarmOsc.start(now);

    // Ultra-subtle filtered ember breeze (active softly in redstone biome)
    const emberSource = this.createNoiseSource(ctx);
    emberSource.loop = true;

    const emberBandpass = ctx.createBiquadFilter();
    emberBandpass.type = 'bandpass';
    emberBandpass.frequency.setValueAtTime(290, now);
    emberBandpass.Q.setValueAtTime(1.2, now);

    const emberLowpass = ctx.createBiquadFilter();
    emberLowpass.type = 'lowpass';
    emberLowpass.frequency.setValueAtTime(480, now);

    const emberGain = ctx.createGain();
    emberGain.gain.setValueAtTime(profile.emberGain, now);

    emberSource.connect(emberBandpass);
    emberBandpass.connect(emberLowpass);
    emberLowpass.connect(emberGain);
    emberGain.connect(musicBusGain);
    emberSource.start(now);

    this.ambientBed = {
      musicBusGain,
      padFilter,
      padGain,
      padLfo,
      padLfoDepth,
      padVoices,
      subOsc,
      subWarmOsc,
      subFilter,
      subGain,
      emberSource,
      emberBandpass,
      emberLowpass,
      emberGain,
    };

    return this.ambientBed;
  }

  private applyBiomeProfile(bed: AmbientBedNodes, profile: BiomeProfile, now: number): void {
    try {
      bed.padFilter.frequency.setTargetAtTime(profile.padCutoff, now, BIOME_CROSSFADE_TAU);
      bed.padGain.gain.setTargetAtTime(profile.padGain, now, BIOME_CROSSFADE_TAU);
      bed.subGain.gain.setTargetAtTime(profile.subGain, now, BIOME_CROSSFADE_TAU);
      bed.emberGain.gain.setTargetAtTime(profile.emberGain, now, BIOME_CROSSFADE_TAU);

      bed.subOsc.frequency.setTargetAtTime(profile.subFreq, now, BIOME_CROSSFADE_TAU);
      bed.subWarmOsc.frequency.setTargetAtTime(profile.subFreq * 2, now, BIOME_CROSSFADE_TAU);

      bed.padVoices.forEach((voice, idx) => {
        const targetFreq = profile.padVoices[idx] ?? profile.padVoices[0];
        voice.oscA.frequency.setTargetAtTime(targetFreq * 0.9974, now, BIOME_CROSSFADE_TAU);
        voice.oscB.frequency.setTargetAtTime(targetFreq * 1.0026, now, BIOME_CROSSFADE_TAU);
      });

      if (this.reverbReturnGain) {
        this.reverbReturnGain.gain.setTargetAtTime(
          0.32 + profile.crystallineMix * 0.12,
          now,
          BIOME_CROSSFADE_TAU,
        );
      }
    } catch {
      // Ignore scheduling edge errors.
    }
  }

  private startMusic(): void {
    if (!this.ctx || !this._enabled || !this.unlocked || this.isDocumentHidden()) {
      return;
    }

    const bed = this.ensureAmbientBed(this.ctx);
    const now = this.ctx.currentTime;

    this.applyBiomeProfile(bed, BIOME_PROFILES[this.currentBiome], now);
    bed.musicBusGain.gain.cancelScheduledValues(now);
    bed.musicBusGain.gain.setTargetAtTime(1, now, 0.52);

    if (this.motifTimerId === null) {
      this.scheduleNextMotif(650);
    }
  }

  private stopMusic(): void {
    this.stopMotifScheduler();
    if (!this.ctx || !this.ambientBed) {
      return;
    }
    const now = this.ctx.currentTime;
    try {
      this.ambientBed.musicBusGain.gain.cancelScheduledValues(now);
      this.ambientBed.musicBusGain.gain.setTargetAtTime(0, now, 0.09);
    } catch {
      // Ignore scheduling edge errors.
    }
  }

  private stopMotifScheduler(): void {
    if (this.motifTimerId !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.motifTimerId);
      this.motifTimerId = null;
    }
  }

  private scheduleNextMotif(explicitDelayMs?: number): void {
    if (typeof window === 'undefined' || !this._enabled || !this.unlocked || this.isDocumentHidden()) {
      this.motifTimerId = null;
      return;
    }

    const profile = BIOME_PROFILES[this.currentBiome];
    const [minMs, maxMs] = profile.motifDelayMs;
    const delayMs = explicitDelayMs ?? minMs + Math.random() * (maxMs - minMs);

    this.motifTimerId = window.setTimeout(() => {
      this.motifTimerId = null;
      if (!this._enabled || !this.unlocked || this.isDocumentHidden()) {
        return;
      }
      this.triggerMotifPhrase();
      this.scheduleNextMotif();
    }, delayMs);
  }

  private triggerMotifPhrase(): void {
    if (!this.ctx || this.ctx.state !== 'running' || !this.ambientBed) {
      return;
    }

    const profile = BIOME_PROFILES[this.currentBiome];
    const notes = profile.scaleNotes;
    const idx = this.pickNextScaleIndex(notes.length);
    const freq = notes[idx] ?? notes[0];

    this.playFeltMotifNote(freq, 1, 0);

    if (Math.random() < 0.28) {
      const graceIdx = Math.min(notes.length - 1, Math.max(0, idx + (Math.random() < 0.65 ? 2 : -2)));
      if (graceIdx !== idx) {
        this.playFeltMotifNote(notes[graceIdx], 0.62, 0.14 + Math.random() * 0.16);
      }
    }
  }

  private pickNextScaleIndex(length: number): number {
    if (length <= 1) {
      return 0;
    }
    const clampedLast = clamp(this.lastMotifIndex, 0, length - 1);
    const roll = Math.random();
    let candidate = clampedLast;

    if (roll < 0.68) {
      candidate = clamp(clampedLast + (Math.random() < 0.5 ? -1 : 1), 0, length - 1);
    } else if (roll < 0.9) {
      candidate = clamp(clampedLast + (Math.random() < 0.5 ? -2 : 2), 0, length - 1);
    } else {
      candidate = Math.floor(Math.random() * length);
    }

    this.lastMotifIndex = candidate;
    return candidate;
  }

  private playFeltMotifNote(freq: number, velocityScale: number, delaySec: number): void {
    if (!this.ctx || !this.ambientBed) {
      return;
    }

    const ctx = this.ctx;
    const profile = BIOME_PROFILES[this.currentBiome];
    const startAt = ctx.currentTime + delaySec;
    const vel = humanize(0.036 * velocityScale, 0.12);
    const pan = clamp(((freq - 240) / 360) * 0.42, -0.45, 0.45);

    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, startAt);

    const dryGain = ctx.createGain();
    dryGain.gain.setValueAtTime(0.54, startAt);
    panner.connect(dryGain);
    dryGain.connect(this.ambientBed.musicBusGain);

    let wetGain: GainNode | null = null;
    if (this.reverbConvolver) {
      wetGain = ctx.createGain();
      wetGain.gain.setValueAtTime(profile.motifWet, startAt);
      panner.connect(wetGain);
      wetGain.connect(this.reverbConvolver);
    }

    // Damped felt hammer / wooden mallet transient
    const mallet = this.createNoiseSource(ctx);
    const malletFilter = ctx.createBiquadFilter();
    const malletGain = ctx.createGain();
    malletFilter.type = 'bandpass';
    malletFilter.frequency.setValueAtTime(clamp(freq * 2.2, 420, 1400), startAt);
    malletFilter.Q.setValueAtTime(1.5, startAt);
    malletGain.gain.setValueAtTime(0.0001, startAt);
    malletGain.gain.linearRampToValueAtTime(vel * 0.24, startAt + 0.004);
    malletGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.024);
    mallet.connect(malletFilter);
    malletFilter.connect(malletGain);
    malletGain.connect(panner);

    // Warm string body with closing felt low-pass
    const noteFilter = ctx.createBiquadFilter();
    noteFilter.type = 'lowpass';
    noteFilter.frequency.setValueAtTime(clamp(freq * 3.4 * profile.motifBrightness, 360, 3200), startAt);
    noteFilter.frequency.exponentialRampToValueAtTime(clamp(freq * 1.35, 220, 1400), startAt + 0.9);
    noteFilter.Q.setValueAtTime(0.65, startAt);
    noteFilter.connect(panner);

    const bodyOsc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    bodyOsc.type = 'triangle';
    bodyOsc.frequency.setValueAtTime(freq, startAt);
    bodyGain.gain.setValueAtTime(0.0001, startAt);
    bodyGain.gain.linearRampToValueAtTime(vel, startAt + 0.016);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 2.05);
    bodyOsc.connect(bodyGain);
    bodyGain.connect(noteFilter);

    // Crystalline / kalimba harmonic layer
    const overtoneOsc = ctx.createOscillator();
    const overtoneGain = ctx.createGain();
    overtoneOsc.type = 'sine';
    overtoneOsc.frequency.setValueAtTime(freq * (profile.crystallineMix > 0.35 ? 3 : 2), startAt);
    overtoneGain.gain.setValueAtTime(0.0001, startAt);
    overtoneGain.gain.linearRampToValueAtTime(Math.max(0.0002, vel * profile.crystallineMix * 0.45), startAt + 0.012);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, startAt + 1.15);
    overtoneOsc.connect(overtoneGain);
    overtoneGain.connect(noteFilter);

    mallet.onended = () => {
      mallet.disconnect();
      malletFilter.disconnect();
      malletGain.disconnect();
    };
    bodyOsc.onended = () => {
      bodyOsc.disconnect();
      bodyGain.disconnect();
      noteFilter.disconnect();
      panner.disconnect();
      dryGain.disconnect();
      wetGain?.disconnect();
    };
    overtoneOsc.onended = () => {
      overtoneOsc.disconnect();
      overtoneGain.disconnect();
    };

    mallet.start(startAt, Math.random() * 0.4, 0.028);
    bodyOsc.start(startAt);
    bodyOsc.stop(startAt + 2.1);
    overtoneOsc.start(startAt);
    overtoneOsc.stop(startAt + 1.2);
  }

  private bindVisibilityListener(): void {
    if (this.visibilityBound || typeof document === 'undefined') {
      return;
    }
    this.visibilityBound = true;

    document.addEventListener('visibilitychange', () => {
      if (this.isDocumentHidden()) {
        this.stopMusic();
      } else if (this._enabled && this.unlocked) {
        if (this.ctx && this.ctx.state === 'suspended') {
          void this.ctx.resume().then(() => this.startMusic()).catch(() => undefined);
        } else {
          this.startMusic();
        }
      }
    });
  }

  private isDocumentHidden(): boolean {
    return typeof document !== 'undefined' && document.hidden;
  }
}

export const soundEngine = new ElytraSoundEngine();
