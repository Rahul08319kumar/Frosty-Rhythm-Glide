import type {
  DifficultyLevel,
  RhythmPatternType,
  StageTheme,
  TrackDefinition,
  TrackSection,
} from './Tracks';

export type CustomUploadDensity = 'Easy' | 'Standard' | 'Fast';

export type SynthVoiceId =
  | 'crystal_bell'
  | 'warm_pad'
  | 'ice_pluck'
  | 'retro_square';

export type SynthScaleId =
  | 'winter_major'
  | 'frost_minor'
  | 'aurora_pentatonic'
  | 'midnight_dorian';

export type SynthPatternId =
  | 'classic_waltz'
  | 'pop_glide'
  | 'syncopated_spin'
  | 'double_time';

export interface SynthStudioConfig {
  bpm: number;
  voice: SynthVoiceId;
  scale: SynthScaleId;
  pattern: SynthPatternId;
}

export interface UploadedTrackConfig {
  fileName: string;
  title: string;
  duration: number;
  detectedBpm: number;
  bpm: number;
  offsetMs: number;
  density: CustomUploadDensity;
}

export interface SynthOptionMeta<T extends string> {
  id: T;
  label: string;
  shortLabel: string;
}

export const SYNTH_VOICES: SynthOptionMeta<SynthVoiceId>[] = [
  { id: 'crystal_bell', label: 'Crystal Bell', shortLabel: 'Crystal Bell' },
  { id: 'warm_pad', label: 'Warm Pad', shortLabel: 'Warm Pad' },
  { id: 'ice_pluck', label: 'Ice Pluck', shortLabel: 'Ice Pluck' },
  { id: 'retro_square', label: 'Retro Square', shortLabel: 'Retro Square' },
];

export const SYNTH_SCALES: SynthOptionMeta<SynthScaleId>[] = [
  { id: 'winter_major', label: 'Winter Major', shortLabel: 'Winter Major' },
  { id: 'frost_minor', label: 'Frost Minor', shortLabel: 'Frost Minor' },
  { id: 'aurora_pentatonic', label: 'Aurora Pentatonic', shortLabel: 'Aurora Penta' },
  { id: 'midnight_dorian', label: 'Midnight Dorian', shortLabel: 'Midnight Dorian' },
];

export const SYNTH_PATTERNS: SynthOptionMeta<SynthPatternId>[] = [
  { id: 'classic_waltz', label: 'Classic Waltz (3/4)', shortLabel: 'Waltz (3/4)' },
  { id: 'pop_glide', label: 'Pop Glide (4/4)', shortLabel: 'Pop Glide' },
  { id: 'syncopated_spin', label: 'Syncopated Spin', shortLabel: 'Syncopated' },
  { id: 'double_time', label: 'Double-Time', shortLabel: 'Double-Time' },
];

export const DEFAULT_SYNTH_CONFIG: SynthStudioConfig = {
  bpm: 118,
  voice: 'crystal_bell',
  scale: 'winter_major',
  pattern: 'pop_glide',
};

const CUSTOM_UPLOAD_THEME: StageTheme = {
  bgTop: 0x091630,
  bgBottom: 0x162b54,
  rinkTint: 0xeaf6ff,
  cornerGlowColor: 0x7ce8ff,
  auroraColors: [0x66e0ff, 0xff94d6, 0xffd97d],
  pathBackingColor: 0x1d3f7a,
  pathRibbonColor: 0xaef0ff,
  ringAccentColor: 0x7ce8ff,
  glintTint: 0xe6f8ff,
};

const SCALE_THEMES: Record<SynthScaleId, StageTheme> = {
  winter_major: {
    bgTop: 0x09162b,
    bgBottom: 0x102544,
    rinkTint: 0xffffff,
    cornerGlowColor: 0xffd97d,
    auroraColors: [0x66e0ff, 0x7ef2c8, 0xffd97d],
    pathBackingColor: 0x164c82,
    pathRibbonColor: 0xbef5ff,
    ringAccentColor: 0x7ce8ff,
    glintTint: 0xffffff,
  },
  frost_minor: {
    bgTop: 0x0b1029,
    bgBottom: 0x1b2452,
    rinkTint: 0xdce6ff,
    cornerGlowColor: 0x9bb8ff,
    auroraColors: [0x82b4ff, 0xc794ff, 0x7ce8ff],
    pathBackingColor: 0x22306b,
    pathRibbonColor: 0xc2d4ff,
    ringAccentColor: 0x9ec0ff,
    glintTint: 0xdce8ff,
  },
  aurora_pentatonic: {
    bgTop: 0x051a24,
    bgBottom: 0x0e3342,
    rinkTint: 0xd8fff4,
    cornerGlowColor: 0x5cf2c8,
    auroraColors: [0x36f5c8, 0x7ef2ff, 0xc98cff],
    pathBackingColor: 0x0d524c,
    pathRibbonColor: 0x7effdf,
    ringAccentColor: 0x5cf2c8,
    glintTint: 0x9effe6,
  },
  midnight_dorian: {
    bgTop: 0x130826,
    bgBottom: 0x241247,
    rinkTint: 0xedd8ff,
    cornerGlowColor: 0xe28cff,
    auroraColors: [0xe07aff, 0x62e8ff, 0xffd97d],
    pathBackingColor: 0x451a6e,
    pathRibbonColor: 0xf0a8ff,
    ringAccentColor: 0xe28cff,
    glintTint: 0xf5b8ff,
  },
};

interface ScaleMusicData {
  chords: string[][];
  bassRoots: string[];
  finaleChord: string[];
  finaleLead: [string, string];
  melodyIntro: (string | null)[];
  melodyVerse: (string | null)[];
  melodyChorus: (string | null)[];
  melodyBridge: (string | null)[];
}

const SCALE_MUSIC: Record<SynthScaleId, ScaleMusicData> = {
  winter_major: {
    // Dmaj7 -> Bm7 -> Gmaj7 -> A7
    chords: [
      ['D3', 'Fs3', 'A3', 'Cs4'],
      ['B2', 'D3', 'Fs3', 'A3'],
      ['G2', 'B2', 'D3', 'Fs3'],
      ['A2', 'Cs3', 'E3', 'G3'],
    ],
    bassRoots: ['D2', 'B2', 'G2', 'A2'],
    finaleChord: ['D3', 'Fs3', 'A3', 'D4', 'Fs4'],
    finaleLead: ['D6', 'A5'],
    melodyIntro: [
      'D5', null, 'Fs5', null, 'A5', null, 'Fs5', null,
      'B4', null, 'D5', null, 'Fs5', null, 'D5', null,
      'G4', null, 'B4', null, 'D5', null, 'Fs5', null,
      'E5', null, 'Cs5', null, 'A4', null, 'Cs5', null,
    ],
    melodyVerse: [
      'Fs5', null, 'E5', 'D5', 'A5', null, 'Fs5', null,
      'D5', null, 'E5', 'Fs5', 'B4', null, 'D5', null,
      'B4', 'D5', 'G5', null, 'Fs5', null, 'D5', null,
      'E5', null, 'Fs5', 'E5', 'Cs5', null, 'A4', null,
    ],
    melodyChorus: [
      'A5', null, 'Fs5', 'A5', 'D6', null, 'A5', 'Fs5',
      'B5', null, 'A5', 'Fs5', 'D5', null, 'Fs5', null,
      'G5', null, 'Fs5', 'G5', 'B5', null, 'A5', 'G5',
      'A5', null, 'G5', 'Fs5', 'E5', null, 'Cs5', null,
    ],
    melodyBridge: [
      'D6', null, null, 'A5', 'Fs5', null, 'D5', null,
      'B5', null, null, 'Fs5', 'D5', null, 'B4', null,
      'G5', null, 'B5', null, 'D6', null, 'B5', null,
      'A5', null, 'G5', 'Fs5', 'E5', null, 'A5', null,
    ],
  },
  frost_minor: {
    // Cm7 -> Abmaj7 -> Fm7 -> G7
    chords: [
      ['C3', 'Ds3', 'G3', 'As3'],
      ['Gs2', 'C3', 'Ds3', 'G3'],
      ['F2', 'Gs2', 'C3', 'Ds3'],
      ['G2', 'B2', 'D3', 'F3'],
    ],
    bassRoots: ['C2', 'Gs2', 'F2', 'G2'],
    finaleChord: ['C3', 'Ds3', 'G3', 'C4', 'G4'],
    finaleLead: ['C6', 'G5'],
    melodyIntro: [
      'C5', null, 'Ds5', null, 'G5', null, 'Ds5', null,
      'Gs4', null, 'C5', null, 'Ds5', null, 'C5', null,
      'F4', null, 'Gs4', null, 'C5', null, 'Ds5', null,
      'D5', null, 'B4', null, 'G4', null, 'D5', null,
    ],
    melodyVerse: [
      'G5', null, 'F5', 'Ds5', 'C5', null, 'G5', null,
      'Ds5', null, 'F5', 'G5', 'Gs5', null, 'G5', null,
      'F5', 'Ds5', 'C5', null, 'Gs4', null, 'C5', null,
      'D5', null, 'Ds5', 'F5', 'G5', null, 'B4', null,
    ],
    melodyChorus: [
      'C6', null, 'G5', 'Ds5', 'C6', null, 'As5', 'G5',
      'Gs5', null, 'G5', 'Ds5', 'C5', null, 'Ds5', null,
      'F5', null, 'Gs5', 'C6', 'As5', null, 'Gs5', 'F5',
      'G5', null, 'F5', 'Ds5', 'D5', null, 'B4', null,
    ],
    melodyBridge: [
      'G5', null, null, 'C6', 'As5', null, 'G5', null,
      'Gs5', null, null, 'Ds5', 'C5', null, 'Gs4', null,
      'F5', null, 'Gs5', null, 'C6', null, 'Gs5', null,
      'G5', null, 'F5', 'Ds5', 'D5', null, 'G5', null,
    ],
  },
  aurora_pentatonic: {
    // Gmaj7 -> Em7 -> Cmaj7 -> D6 (pure pentatonic sparkle)
    chords: [
      ['G3', 'B3', 'D4', 'E4'],
      ['E3', 'G3', 'B3', 'D4'],
      ['C3', 'E3', 'G3', 'A3'],
      ['D3', 'E3', 'A3', 'B3'],
    ],
    bassRoots: ['G2', 'E2', 'C2', 'D2'],
    finaleChord: ['G3', 'B3', 'D4', 'G4', 'B4'],
    finaleLead: ['G6', 'D6'],
    melodyIntro: [
      'G5', null, 'A5', null, 'B5', null, 'D6', null,
      'E5', null, 'G5', null, 'B5', null, 'A5', null,
      'E5', null, 'G5', null, 'A5', null, 'B5', null,
      'A5', null, 'G5', null, 'E5', null, 'D5', null,
    ],
    melodyVerse: [
      'B5', null, 'A5', 'G5', 'D6', null, 'B5', null,
      'G5', null, 'A5', 'B5', 'E5', null, 'G5', null,
      'E5', 'G5', 'A5', null, 'B5', null, 'G5', null,
      'A5', null, 'B5', 'A5', 'G5', null, 'D5', null,
    ],
    melodyChorus: [
      'D6', null, 'B5', 'D6', 'G6', null, 'E6', 'D6',
      'B5', null, 'A5', 'G5', 'E5', null, 'G5', null,
      'G5', null, 'A5', 'B5', 'D6', null, 'B5', 'A5',
      'B5', null, 'A5', 'G5', 'A5', null, 'D6', null,
    ],
    melodyBridge: [
      'G6', null, null, 'E6', 'D6', null, 'B5', null,
      'E6', null, null, 'B5', 'G5', null, 'E5', null,
      'G5', null, 'B5', null, 'D6', null, 'B5', null,
      'A5', null, 'G5', 'E5', 'D5', null, 'A5', null,
    ],
  },
  midnight_dorian: {
    // Am7 -> D7 -> Fmaj7 -> G6 (lush A Dorian modal groove)
    chords: [
      ['A2', 'C3', 'E3', 'G3'],
      ['D3', 'Fs3', 'A3', 'C4'],
      ['F2', 'A2', 'C3', 'E3'],
      ['G2', 'B2', 'D3', 'E3'],
    ],
    bassRoots: ['A2', 'D2', 'F2', 'G2'],
    finaleChord: ['A2', 'C3', 'E3', 'A3', 'E4'],
    finaleLead: ['A5', 'E6'],
    melodyIntro: [
      'A4', null, 'C5', null, 'E5', null, 'Fs5', null,
      'D5', null, 'Fs5', null, 'A5', null, 'G5', null,
      'E5', null, 'C5', null, 'A4', null, 'C5', null,
      'D5', null, 'E5', null, 'G5', null, 'E5', null,
    ],
    melodyVerse: [
      'E5', null, 'G5', 'A5', 'C6', null, 'A5', null,
      'Fs5', null, 'A5', 'G5', 'D5', null, 'Fs5', null,
      'E5', 'G5', 'A5', null, 'C5', null, 'E5', null,
      'G5', null, 'Fs5', 'E5', 'D5', null, 'B4', null,
    ],
    melodyChorus: [
      'A5', null, 'G5', 'A5', 'C6', null, 'A5', 'G5',
      'Fs5', null, 'A5', 'D6', 'C6', null, 'A5', null,
      'G5', null, 'E5', 'G5', 'A5', null, 'G5', 'E5',
      'D5', null, 'E5', 'Fs5', 'G5', null, 'E5', null,
    ],
    melodyBridge: [
      'C6', null, null, 'A5', 'G5', null, 'E5', null,
      'D6', null, null, 'A5', 'Fs5', null, 'D5', null,
      'E5', null, 'G5', null, 'C6', null, 'A5', null,
      'G5', null, 'Fs5', 'E5', 'D5', null, 'A5', null,
    ],
  },
};

function buildDynamicSections(totalBeats: number, names: string[]): TrackSection[] {
  const safeTotal = Math.max(16, totalBeats);
  const cuts = [
    0,
    Math.round(safeTotal * 0.14),
    Math.round(safeTotal * 0.44),
    Math.round(safeTotal * 0.72),
    Math.round(safeTotal * 0.86),
  ];
  return names.map((name, idx) => ({
    startBeat: cuts[idx] ?? 0,
    name,
  }));
}

/**
 * Estimates musical tempo (BPM) from a decoded WebAudio AudioBuffer using
 * short-window RMS energy onset flux + autocorrelation in the 70-175 BPM band.
 */
export function estimateBpmFromAudioBuffer(buffer: AudioBuffer): number {
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  if (!sampleRate || length < sampleRate * 2) {
    return 120;
  }

  // Analyze up to the first 60 seconds (or middle 60s for longer tracks) for fast, accurate estimation
  const maxAnalyzeSec = 60;
  const maxSamples = Math.min(length, Math.floor(sampleRate * maxAnalyzeSec));
  const startSample =
    length > maxSamples * 1.5 ? Math.floor((length - maxSamples) * 0.35) : 0;

  const numChannels = Math.min(2, buffer.numberOfChannels);
  const ch0 = buffer.getChannelData(0);
  const ch1 = numChannels > 1 ? buffer.getChannelData(1) : null;

  // 100 Hz envelope (10ms hop)
  const envRate = 100;
  const hop = Math.max(1, Math.floor(sampleRate / envRate));
  const numFrames = Math.floor(maxSamples / hop);
  if (numFrames < 200) {
    return 120;
  }

  const energies = new Float32Array(numFrames);
  let maxEnergy = 0;
  for (let f = 0; f < numFrames; f++) {
    const base = startSample + f * hop;
    let sumSq = 0;
    // Stride by 2 samples for speed while keeping full transient accuracy
    for (let i = 0; i < hop; i += 2) {
      const idx = base + i;
      const s = ch1 ? (ch0[idx] + ch1[idx]) * 0.5 : ch0[idx];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, hop / 2));
    energies[f] = rms;
    if (rms > maxEnergy) maxEnergy = rms;
  }

  if (maxEnergy < 0.001) {
    return 120;
  }

  // Half-wave rectified onset strength (energy flux)
  const flux = new Float32Array(numFrames);
  for (let f = 1; f < numFrames; f++) {
    const diff = energies[f] - energies[f - 1];
    flux[f] = diff > 0 ? diff : 0;
  }

  // Local mean subtraction (adaptive threshold over ~0.35s window)
  const winRadius = 18;
  const onset = new Float32Array(numFrames);
  for (let f = 0; f < numFrames; f++) {
    const lo = Math.max(0, f - winRadius);
    const hi = Math.min(numFrames - 1, f + winRadius);
    let sum = 0;
    for (let k = lo; k <= hi; k++) sum += flux[k];
    const avg = sum / (hi - lo + 1);
    onset[f] = Math.max(0, flux[f] - avg * 1.1);
  }

  // Autocorrelation over candidate BPMs from 70 to 175 BPM
  const minBpm = 70;
  const maxBpm = 175;
  let bestBpm = 120;
  let bestScore = -1;

  for (let bpm = minBpm; bpm <= maxBpm; bpm++) {
    const lag = (60 / bpm) * envRate;
    const lagInt = Math.round(lag);
    if (lagInt <= 0 || lagInt >= numFrames / 2) continue;

    let corr = 0;
    const limit = numFrames - lagInt;
    for (let f = 0; f < limit; f++) {
      corr += onset[f] * onset[f + lagInt];
    }
    // Also reinforce 2-beat harmonic lag for stability
    const lag2 = lagInt * 2;
    if (lag2 < numFrames) {
      let corr2 = 0;
      const limit2 = numFrames - lag2;
      for (let f = 0; f < limit2; f++) {
        corr2 += onset[f] * onset[f + lag2];
      }
      corr = corr / limit + 0.5 * (corr2 / limit2);
    } else {
      corr = corr / limit;
    }

    // Gentle perceptual prior favoring danceable tempos around 100-145 BPM
    const distFromCenter = (bpm - 122) / 48;
    const prior = Math.exp(-0.5 * distFromCenter * distFromCenter);
    const score = corr * (0.72 + 0.28 * prior);

    if (score > bestScore) {
      bestScore = score;
      bestBpm = bpm;
    }
  }

  return Math.max(60, Math.min(200, Math.round(bestBpm)));
}

export function cleanTrackTitleFromFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '').trim();
  const spaced = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!spaced) return 'Custom Track';
  return spaced.length > 26 ? `${spaced.slice(0, 24).trim()}...` : spaced;
}

export function buildUploadedTrackDefinition(cfg: UploadedTrackConfig): TrackDefinition {
  const bpm = Math.max(60, Math.min(200, Math.round(cfg.bpm)));
  const duration = Math.max(8, cfg.duration);
  const totalBeats = Math.max(16, Math.floor((duration * bpm) / 60));

  const patternType: RhythmPatternType =
    cfg.density === 'Easy'
      ? 'custom_easy'
      : cfg.density === 'Fast'
      ? 'custom_fast'
      : 'custom_standard';

  const difficultyColor =
    cfg.density === 'Easy'
      ? '#7ef2c8'
      : cfg.density === 'Fast'
      ? '#ffd97d'
      : '#7ce8ff';
  const difficultyColorNum =
    cfg.density === 'Easy'
      ? 0x7ef2c8
      : cfg.density === 'Fast'
      ? 0xffd97d
      : 0x7ce8ff;

  const baseMusic = SCALE_MUSIC.winter_major;

  return {
    id: 'custom_upload',
    title: cfg.title,
    shortTitle: cfg.title.slice(0, 14),
    difficulty: cfg.density as DifficultyLevel,
    difficultyColor,
    difficultyColorNum,
    isCustom: true,
    customMode: 'upload',
    offsetSec: cfg.offsetMs / 1000,
    customDurationSec: duration,
    patternType,
    patternLabel: `Custom Upload • ${cfg.density}`,
    theme: CUSTOM_UPLOAD_THEME,
    bpm,
    totalBeats,
    tagline: `Uploaded audio • ${bpm} BPM • ${cfg.density} rings`,
    sections: buildDynamicSections(totalBeats, [
      'Opening Glide',
      'Rhythm Flow',
      'Ice Showcase',
      'Crystal Bridge',
      'Grand Finale',
    ]),
    chords: baseMusic.chords,
    bassRoots: baseMusic.bassRoots,
    finaleChord: baseMusic.finaleChord,
    finaleLead: baseMusic.finaleLead,
    melodyIntro: baseMusic.melodyIntro,
    melodyVerse: baseMusic.melodyVerse,
    melodyChorus: baseMusic.melodyChorus,
    melodyBridge: baseMusic.melodyBridge,
    synth: {
      padWave: 'triangle',
      celestaHarmonic: 2,
      celestaBrightness: 0.25,
      bassCutoff: 420,
      kickPunch: 145,
    },
  };
}

export function buildSynthStudioTrackDefinition(cfg: SynthStudioConfig): TrackDefinition {
  const bpm = Math.max(80, Math.min(160, Math.round(cfg.bpm)));
  const isWaltz = cfg.pattern === 'classic_waltz';

  // Target ~52-58 seconds of music, aligned to 12-beat (waltz) or 16-beat (4/4) phrases
  const rawBeats = Math.round((bpm * 54) / 60);
  const unit = isWaltz ? 12 : 16;
  const totalBeats = Math.max(isWaltz ? 72 : 80, Math.round(rawBeats / unit) * unit);

  const scaleMeta = SYNTH_SCALES.find((s) => s.id === cfg.scale) ?? SYNTH_SCALES[0];
  const voiceMeta = SYNTH_VOICES.find((v) => v.id === cfg.voice) ?? SYNTH_VOICES[0];
  const patternMeta = SYNTH_PATTERNS.find((p) => p.id === cfg.pattern) ?? SYNTH_PATTERNS[1];

  const patternType: RhythmPatternType =
    cfg.pattern === 'classic_waltz'
      ? 'custom_waltz'
      : cfg.pattern === 'syncopated_spin'
      ? 'custom_syncopated'
      : cfg.pattern === 'double_time'
      ? 'custom_double_time'
      : 'custom_pop';

  const difficulty: DifficultyLevel =
    cfg.pattern === 'double_time'
      ? 'Fast'
      : cfg.pattern === 'classic_waltz' && bpm < 110
      ? 'Easy'
      : 'Standard';

  const difficultyColor =
    cfg.scale === 'aurora_pentatonic'
      ? '#5cf2c8'
      : cfg.scale === 'midnight_dorian'
      ? '#e28cff'
      : cfg.scale === 'frost_minor'
      ? '#9ec0ff'
      : '#ffd97d';

  const difficultyColorNum =
    cfg.scale === 'aurora_pentatonic'
      ? 0x5cf2c8
      : cfg.scale === 'midnight_dorian'
      ? 0xe28cff
      : cfg.scale === 'frost_minor'
      ? 0x9ec0ff
      : 0xffd97d;

  const music = SCALE_MUSIC[cfg.scale];
  const theme = SCALE_THEMES[cfg.scale];

  const synthProfile =
    cfg.voice === 'warm_pad'
      ? { padWave: 'sine' as OscillatorType, celestaHarmonic: 1.5, celestaBrightness: 0.18, bassCutoff: 360, kickPunch: 132 }
      : cfg.voice === 'ice_pluck'
      ? { padWave: 'triangle' as OscillatorType, celestaHarmonic: 3, celestaBrightness: 0.34, bassCutoff: 520, kickPunch: 158 }
      : cfg.voice === 'retro_square'
      ? { padWave: 'sawtooth' as OscillatorType, celestaHarmonic: 2, celestaBrightness: 0.3, bassCutoff: 640, kickPunch: 170 }
      : { padWave: 'triangle' as OscillatorType, celestaHarmonic: 2, celestaBrightness: 0.28, bassCutoff: 440, kickPunch: 148 };

  return {
    id: 'custom_synth',
    title: `${scaleMeta.shortLabel} Synth`,
    shortTitle: 'Custom Synth',
    difficulty,
    difficultyColor,
    difficultyColorNum,
    isCustom: true,
    customMode: 'synth',
    customLeadVoice: cfg.voice,
    customBeatPattern: cfg.pattern,
    patternType,
    patternLabel: `${voiceMeta.shortLabel} • ${patternMeta.shortLabel}`,
    theme,
    bpm,
    totalBeats,
    tagline: `${voiceMeta.label} • ${scaleMeta.label} • ${patternMeta.label}`,
    sections: buildDynamicSections(totalBeats, [
      'Synth Prelude',
      'Crystal Groove',
      'Aurora Chorus',
      'Harmonic Drift',
      'Synth Finale',
    ]),
    chords: music.chords,
    bassRoots: music.bassRoots,
    finaleChord: music.finaleChord,
    finaleLead: music.finaleLead,
    melodyIntro: music.melodyIntro,
    melodyVerse: music.melodyVerse,
    melodyChorus: music.melodyChorus,
    melodyBridge: music.melodyBridge,
    synth: synthProfile,
  };
}
