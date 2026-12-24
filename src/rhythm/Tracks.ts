import type { CustomRoutineMarker, ResolvedSoundtrackStyle } from '../types';

export type TrackId =
  | 'snowfall_waltz'
  | 'winter_gala'
  | 'aurora_sprint'
  | 'blizzard_finale'
  | 'aurora_borealis_rink'
  | 'starlit_glacier'
  | 'enchanted_ice_cavern'
  | 'vortex_prism_challenge'
  | 'celestial_clockwork_challenge'
  | 'hypernova_overdrive_challenge'
  | 'custom_upload'
  | 'custom_synth'
  | `tour_lv_${number}`;

export type DifficultyLevel = 'Easy' | 'Standard' | 'Fast' | 'Master' | 'Bonus' | 'Challenge' | 'Custom' | 'Tour';

export type ChallengeIcePattern = 'vortex_rings' | 'clockwork_gears' | 'hypernova_spiral';

export type RhythmPatternType =
  | 'easy'
  | 'standard'
  | 'fast'
  | 'master'
  | 'syncopated_doubles'
  | 'waltz_triplets'
  | 'finale_flurries'
  | 'challenge_vortex'
  | 'challenge_clockwork'
  | 'challenge_hypernova'
  | 'tour_progressive'
  | 'custom_easy'
  | 'custom_standard'
  | 'custom_fast'
  | 'custom_waltz'
  | 'custom_pop'
  | 'custom_syncopated'
  | 'custom_double_time';

export type ArenaThemeId =
  | 'crystal_rink'
  | 'northern_lights'
  | 'starlight_gala'
  | 'royal_ice_palace'
  | 'grand_championship';

export interface ArenaThemeProfile {
  /**
   * 0 = Crystal Frost Veins, 1 = Polar Aurora Caustics, 2 = Starlight Constellations,
   * 3 = Royal Prismatic Facets, 4 = Championship Golden Pulse,
   * 5 = Rotating Vortex Prism Rings, 6 = Rotating Celestial Clockwork Rings, 7 = Rotating Hypernova Kaleidoscope
   */
  iceShaderMode: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  icePrimaryColor: number;
  iceSecondaryColor: number;
  iceAccentColor: number;
  iceShimmerStrength: number;
  reflectorColor: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  keyLightColor: number;
  keyLightIntensity: number;
  rimLightColor: number;
  rimLightIntensity: number;
  fogDensity: number;
  dasherColor: number;
  trimColor: number;
  balconyRailColor: number;
  groundColor: number;
  snowColor: number;
  skyTintColor: number;
  skyTintOpacity: number;
}

export interface StageTheme {
  bgTop: number;
  bgBottom: number;
  rinkTint: number;
  cornerGlowColor: number;
  auroraColors: [number, number, number];
  pathBackingColor: number;
  pathRibbonColor: number;
  ringAccentColor: number;
  glintTint: number;
  arenaThemeId?: ArenaThemeId;
  arenaProfile?: ArenaThemeProfile;
  challengeIcePattern?: ChallengeIcePattern;
}

export interface TrackSection {
  startBeat: number;
  name: string;
}

export interface TrackSynthProfile {
  padWave: OscillatorType;
  celestaHarmonic: number; // harmonic multiplier for overtone
  celestaBrightness: number; // 0..1 overtone gain ratio
  bassCutoff: number; // Hz
  kickPunch: number; // starting freq Hz
}

export interface TrackDefinition {
  id: TrackId;
  title: string;
  shortTitle: string;
  difficulty: DifficultyLevel;
  difficultyColor: string;
  difficultyColorNum: number;
  isBonus?: boolean;
  isChallengeStage?: boolean;
  challengeIcePattern?: ChallengeIcePattern;
  challengeMaxSpeedMult?: number;
  soundtrackStyle?: ResolvedSoundtrackStyle;
  isCustom?: boolean;
  isTour?: boolean;
  tourLevel?: number;
  tourChapterIndex?: number;
  tourChapterName?: string;
  approachBeats?: number;
  timingScale?: number;
  pathSpeedScale?: number;
  customMode?: 'upload' | 'synth';
  offsetSec?: number;
  customDurationSec?: number;
  customLeadVoice?: 'crystal_bell' | 'warm_pad' | 'ice_pluck' | 'retro_square';
  customBeatPattern?: 'classic_waltz' | 'pop_glide' | 'syncopated_spin' | 'double_time';
  customRoutineKey?: string;
  customMarkers?: CustomRoutineMarker[];
  patternType: RhythmPatternType;
  patternLabel?: string;
  theme: StageTheme;
  bpm: number;
  totalBeats: number;
  tagline: string;
  sections: TrackSection[];
  chords: string[][];
  bassRoots: string[];
  finaleChord: string[];
  finaleLead: [string, string];
  melodyIntro: (string | null)[];
  melodyVerse: (string | null)[];
  melodyChorus: (string | null)[];
  melodyBridge: (string | null)[];
  synth: TrackSynthProfile;
}

const CLASSIC_WINTER_THEME: StageTheme = {
  bgTop: 0x09162b,
  bgBottom: 0x102544,
  rinkTint: 0xffffff,
  cornerGlowColor: 0xffd97d,
  auroraColors: [0x66e0ff, 0x7ef2c8, 0xffd97d],
  pathBackingColor: 0x164c82,
  pathRibbonColor: 0xbef5ff,
  ringAccentColor: 0x7ce8ff,
  glintTint: 0xffffff,
};

export const TRACKS: TrackDefinition[] = [
  {
    id: 'snowfall_waltz',
    title: 'Snowfall Waltz',
    shortTitle: 'Snowfall',
    difficulty: 'Easy',
    difficultyColor: '#7ef2c8',
    difficultyColorNum: 0x7ef2c8,
    patternType: 'easy',
    theme: CLASSIC_WINTER_THEME,
    bpm: 96,
    totalBeats: 96, // 60.0s
    tagline: 'Gentle music-box glide',
    sections: [
      { startBeat: 0, name: 'Moonlit Ice' },
      { startBeat: 16, name: 'Gentle Glide' },
      { startBeat: 40, name: 'Snowflake Drift' },
      { startBeat: 64, name: 'Silver Arch' },
      { startBeat: 80, name: 'Starlight Bow' },
    ],
    // Cmaj7 -> Am7 -> Fmaj7 -> G6
    chords: [
      ['C3', 'E3', 'G3', 'B3'],
      ['A2', 'C3', 'E3', 'G3'],
      ['F2', 'A2', 'C3', 'E3'],
      ['G2', 'B2', 'D3', 'E3'],
    ],
    bassRoots: ['C2', 'A2', 'F2', 'G2'],
    finaleChord: ['C3', 'E3', 'G3', 'C4', 'E4'],
    finaleLead: ['C6', 'G5'],
    melodyIntro: [
      'E5', null, null, null, 'G5', null, null, null,
      'C5', null, null, null, 'E5', null, null, null,
      'A4', null, null, null, 'C5', null, 'E5', null,
      'D5', null, null, null, 'B4', null, null, null,
    ],
    melodyVerse: [
      'G5', null, 'E5', null, 'C5', null, 'E5', null,
      'A5', null, 'E5', null, 'C5', null, 'B4', null,
      'A4', null, 'C5', null, 'F5', null, 'E5', null,
      'D5', null, 'G5', null, 'B4', null, 'D5', null,
    ],
    melodyChorus: [
      'C6', null, 'G5', null, 'E5', null, 'G5', null,
      'A5', null, 'G5', 'E5', 'C5', null, 'E5', null,
      'F5', null, 'A5', null, 'G5', null, 'E5', null,
      'D5', null, 'E5', 'F5', 'G5', null, 'B5', null,
    ],
    melodyBridge: [
      'E5', null, null, 'G5', 'C6', null, 'B5', null,
      'A5', null, null, 'E5', 'C5', null, 'A4', null,
      'F5', null, 'A5', null, 'C6', null, 'A5', null,
      'G5', null, 'E5', null, 'D5', null, 'G5', null,
    ],
    synth: {
      padWave: 'sine',
      celestaHarmonic: 2,
      celestaBrightness: 0.22,
      bassCutoff: 340,
      kickPunch: 128,
    },
  },
  {
    id: 'winter_gala',
    title: 'Winter Gala',
    shortTitle: 'Winter Gala',
    difficulty: 'Standard',
    difficultyColor: '#7ce8ff',
    difficultyColorNum: 0x7ce8ff,
    patternType: 'standard',
    theme: CLASSIC_WINTER_THEME,
    bpm: 116,
    totalBeats: 112, // ~57.9s
    tagline: 'Classic shimmering showcase',
    sections: [
      { startBeat: 0, name: 'Crystal Awakening' },
      { startBeat: 16, name: 'Figure Eight' },
      { startBeat: 48, name: 'Starlight Waltz' },
      { startBeat: 80, name: 'Aurora Glide' },
      { startBeat: 96, name: 'Grand Pirouette' },
    ],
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
    synth: {
      padWave: 'triangle',
      celestaHarmonic: 2,
      celestaBrightness: 0.25,
      bassCutoff: 420,
      kickPunch: 145,
    },
  },
  {
    id: 'aurora_sprint',
    title: 'Aurora Sprint',
    shortTitle: 'Aurora',
    difficulty: 'Fast',
    difficultyColor: '#ffd97d',
    difficultyColorNum: 0xffd97d,
    patternType: 'fast',
    theme: CLASSIC_WINTER_THEME,
    bpm: 132,
    totalBeats: 128, // ~58.2s
    tagline: 'Bright upbeat ice dance',
    sections: [
      { startBeat: 0, name: 'Northern Lights' },
      { startBeat: 16, name: 'Prism Edge' },
      { startBeat: 56, name: 'Glacier Dash' },
      { startBeat: 92, name: 'Velvet Spiral' },
      { startBeat: 108, name: 'Aurora Crescendo' },
    ],
    // Fmaj7 -> Dm7 -> Bbmaj7 -> C9sus4
    chords: [
      ['F3', 'A3', 'C4', 'E4'],
      ['D3', 'F3', 'A3', 'C4'],
      ['As2', 'D3', 'F3', 'A3'],
      ['C3', 'E3', 'G3', 'As3'],
    ],
    bassRoots: ['F2', 'D2', 'As2', 'C2'],
    finaleChord: ['F3', 'A3', 'C4', 'F4', 'A4'],
    finaleLead: ['F6', 'C6'],
    melodyIntro: [
      'F5', null, 'A5', 'C6', 'A5', null, 'F5', null,
      'D5', null, 'F5', 'A5', 'G5', null, 'F5', null,
      'As4', null, 'D5', 'F5', 'A5', null, 'G5', null,
      'G5', null, 'E5', 'C5', 'E5', null, 'G5', null,
    ],
    melodyVerse: [
      'A5', 'F5', 'C6', null, 'A5', 'G5', 'F5', null,
      'F5', 'D5', 'A5', null, 'G5', 'F5', 'D5', null,
      'D5', 'F5', 'As5', null, 'A5', 'G5', 'F5', 'D5',
      'E5', 'G5', 'C6', null, 'As5', 'A5', 'G5', null,
    ],
    melodyChorus: [
      'C6', null, 'A5', 'C6', 'F6', null, 'C6', 'A5',
      'D6', null, 'C6', 'A5', 'F5', 'A5', 'C6', null,
      'As5', null, 'A5', 'As5', 'D6', null, 'C6', 'As5',
      'C6', 'As5', 'A5', 'G5', 'E5', null, 'G5', 'A5',
    ],
    melodyBridge: [
      'F6', null, 'E6', 'C6', 'A5', null, 'F5', null,
      'D6', null, 'C6', 'A5', 'F5', null, 'D5', null,
      'As5', null, 'D6', null, 'F6', null, 'D6', null,
      'C6', 'As5', 'A5', 'G5', 'C6', null, 'E5', null,
    ],
    synth: {
      padWave: 'triangle',
      celestaHarmonic: 3,
      celestaBrightness: 0.28,
      bassCutoff: 520,
      kickPunch: 162,
    },
  },
  {
    id: 'blizzard_finale',
    title: 'Blizzard Finale',
    shortTitle: 'Blizzard',
    difficulty: 'Master',
    difficultyColor: '#ff90c8',
    difficultyColorNum: 0xff90c8,
    patternType: 'master',
    theme: CLASSIC_WINTER_THEME,
    bpm: 148,
    totalBeats: 144, // ~58.4s
    tagline: 'Dazzling high-speed gala',
    sections: [
      { startBeat: 0, name: 'Frost Ignition' },
      { startBeat: 16, name: 'Diamond Cascade' },
      { startBeat: 60, name: 'Vortex Spin' },
      { startBeat: 100, name: 'Crystal Surge' },
      { startBeat: 120, name: 'Blizzard Finale' },
    ],
    // Gmaj7 -> Em7 -> Cmaj7 -> D7
    chords: [
      ['G3', 'B3', 'D4', 'Fs4'],
      ['E3', 'G3', 'B3', 'D4'],
      ['C3', 'E3', 'G3', 'B3'],
      ['D3', 'Fs3', 'A3', 'C4'],
    ],
    bassRoots: ['G2', 'E2', 'C2', 'D2'],
    finaleChord: ['G3', 'B3', 'D4', 'G4', 'B4'],
    finaleLead: ['G6', 'D6'],
    melodyIntro: [
      'G5', 'B5', 'D6', null, 'B5', 'G5', 'Fs5', null,
      'E5', 'G5', 'B5', null, 'G5', 'E5', 'D5', null,
      'C5', 'E5', 'G5', 'B5', 'A5', null, 'G5', null,
      'Fs5', 'A5', 'D6', null, 'C6', 'B5', 'A5', null,
    ],
    melodyVerse: [
      'B5', 'D6', 'G6', 'D6', 'B5', null, 'A5', 'G5',
      'G5', 'B5', 'E6', 'B5', 'G5', null, 'Fs5', 'E5',
      'E5', 'G5', 'C6', 'B5', 'A5', 'G5', 'E5', null,
      'Fs5', 'A5', 'D6', 'C6', 'B5', 'A5', 'Fs5', null,
    ],
    melodyChorus: [
      'D6', 'B5', 'D6', 'G6', 'Fs6', 'D6', 'B5', 'G5',
      'E6', 'B5', 'E6', 'G6', 'E6', 'D6', 'B5', null,
      'C6', 'E6', 'G6', 'E6', 'D6', 'C6', 'B5', 'G5',
      'A5', 'D6', 'Fs6', 'E6', 'D6', 'C6', 'B5', 'A5',
    ],
    melodyBridge: [
      'G6', null, 'Fs6', 'D6', 'B5', 'G5', 'D5', null,
      'E6', null, 'D6', 'B5', 'G5', 'E5', 'B4', null,
      'C6', 'E6', 'G6', null, 'E6', 'C6', 'B5', null,
      'D6', 'C6', 'B5', 'A5', 'D6', null, 'Fs5', null,
    ],
    synth: {
      padWave: 'sawtooth',
      celestaHarmonic: 3,
      celestaBrightness: 0.34,
      bassCutoff: 640,
      kickPunch: 180,
    },
  },
  // ---- BONUS STAGES ----
  {
    id: 'aurora_borealis_rink',
    title: 'Aurora Borealis Rink',
    shortTitle: 'Aurora Rink',
    difficulty: 'Bonus',
    difficultyColor: '#5cf2c8',
    difficultyColorNum: 0x5cf2c8,
    isBonus: true,
    patternType: 'syncopated_doubles',
    patternLabel: 'Syncopated Double-Taps',
    theme: {
      bgTop: 0x051a24,
      bgBottom: 0x0e2f3d,
      rinkTint: 0xd8fff4,
      cornerGlowColor: 0x4ef5c8,
      auroraColors: [0x36f5c8, 0x9b72ff, 0x56d8ff],
      pathBackingColor: 0x0d524c,
      pathRibbonColor: 0x7effdf,
      ringAccentColor: 0x5cf2c8,
      glintTint: 0x9effe6,
    },
    bpm: 124,
    totalBeats: 120, // ~58.1s
    tagline: 'Emerald northern lights • Syncopated double-taps',
    sections: [
      { startBeat: 0, name: 'Polar Twilight' },
      { startBeat: 16, name: 'Emerald Ribbons' },
      { startBeat: 52, name: 'Double-Tap Drift' },
      { startBeat: 84, name: 'Solar Curtain' },
      { startBeat: 100, name: 'Borealis Crown' },
    ],
    // Emaj7 -> C#m7 -> Amaj7 -> B7
    chords: [
      ['E3', 'Gs3', 'B3', 'Ds4'],
      ['Cs3', 'E3', 'Gs3', 'B3'],
      ['A2', 'Cs3', 'E3', 'Gs3'],
      ['B2', 'Ds3', 'Fs3', 'A3'],
    ],
    bassRoots: ['E2', 'Cs2', 'A2', 'B2'],
    finaleChord: ['E3', 'Gs3', 'B3', 'E4', 'Gs4'],
    finaleLead: ['E6', 'B5'],
    melodyIntro: [
      'E5', 'Gs5', null, null, 'B5', 'Gs5', null, null,
      'Cs5', 'E5', null, null, 'Gs5', 'E5', null, null,
      'A4', 'Cs5', null, 'E5', 'Gs5', null, 'E5', null,
      'Fs5', 'Ds5', null, null, 'B4', null, 'Ds5', null,
    ],
    melodyVerse: [
      'Gs5', 'B5', null, 'Gs5', 'E5', 'Gs5', null, 'B5',
      'Gs5', 'E5', null, 'Cs5', 'E5', 'Gs5', null, 'E5',
      'Cs5', 'E5', null, 'A5', 'Gs5', 'E5', null, 'Cs5',
      'Ds5', 'Fs5', null, 'B5', 'A5', 'Gs5', 'Fs5', null,
    ],
    melodyChorus: [
      'E6', 'B5', null, 'Gs5', 'B5', 'E6', null, 'Ds6',
      'Cs6', 'Gs5', null, 'E5', 'Gs5', 'Cs6', null, 'B5',
      'A5', 'Cs6', null, 'E6', 'Ds6', 'Cs6', null, 'A5',
      'B5', 'Ds6', null, 'Fs6', 'E6', 'Ds6', 'B5', null,
    ],
    melodyBridge: [
      'B5', null, 'Gs5', 'E5', 'B5', 'Cs6', null, 'Gs5',
      'Gs5', null, 'E5', 'Cs5', 'Gs5', 'A5', null, 'E5',
      'A5', 'Cs6', null, 'E6', 'Cs6', 'A5', null, 'E5',
      'B5', 'Ds6', null, 'B5', 'Fs5', null, 'B5', null,
    ],
    synth: {
      padWave: 'triangle',
      celestaHarmonic: 2.5,
      celestaBrightness: 0.3,
      bassCutoff: 480,
      kickPunch: 155,
    },
  },
  {
    id: 'starlit_glacier',
    title: 'Starlit Glacier',
    shortTitle: 'Starlit Ice',
    difficulty: 'Bonus',
    difficultyColor: '#ffe082',
    difficultyColorNum: 0xffe082,
    isBonus: true,
    patternType: 'waltz_triplets',
    patternLabel: 'Waltz Triplets',
    theme: {
      bgTop: 0x060b24,
      bgBottom: 0x131e4a,
      rinkTint: 0xdce8ff,
      cornerGlowColor: 0xffd97d,
      auroraColors: [0xffd97d, 0x7cb4ff, 0xe4ccff],
      pathBackingColor: 0x1e2c6b,
      pathRibbonColor: 0xffe6a3,
      ringAccentColor: 0xffd97d,
      glintTint: 0xfff0b8,
    },
    bpm: 108,
    totalBeats: 108, // 60.0s (divisible by 3 for 3/4 waltz phrasing!)
    tagline: 'Celestial midnight rink • Graceful waltz triplets',
    sections: [
      { startBeat: 0, name: 'Starlight Overture' },
      { startBeat: 18, name: 'Glacier Waltz' },
      { startBeat: 48, name: 'Constellation Spin' },
      { startBeat: 78, name: 'Nebula Drift' },
      { startBeat: 90, name: 'Shooting Star Bow' },
    ],
    // Amaj7 -> F#m7 -> Dmaj7 -> E7
    chords: [
      ['A2', 'Cs3', 'E3', 'Gs3'],
      ['Fs2', 'A2', 'Cs3', 'E3'],
      ['D3', 'Fs3', 'A3', 'Cs4'],
      ['E3', 'Gs3', 'B3', 'D4'],
    ],
    bassRoots: ['A2', 'Fs2', 'D2', 'E2'],
    finaleChord: ['A2', 'Cs3', 'E3', 'A3', 'Cs4'],
    finaleLead: ['E6', 'Cs6'],
    melodyIntro: [
      'A4', null, 'Cs5', null, 'E5', null, 'A5', null,
      'Fs5', null, 'E5', null, 'Cs5', null, 'A4', null,
      'D5', null, 'Fs5', null, 'A5', null, 'Fs5', null,
      'E5', null, 'Gs5', null, 'B5', null, 'Gs5', null,
    ],
    melodyVerse: [
      'Cs6', null, 'A5', 'E5', 'A5', null, 'Cs6', null,
      'A5', null, 'Fs5', 'Cs5', 'Fs5', null, 'A5', null,
      'Fs5', null, 'D5', 'A5', 'Fs5', null, 'D5', null,
      'E5', 'Gs5', 'B5', null, 'Gs5', null, 'E5', null,
    ],
    melodyChorus: [
      'E6', null, 'Cs6', 'A5', 'E6', null, 'Cs6', null,
      'Cs6', null, 'A5', 'Fs5', 'Cs6', null, 'A5', null,
      'D6', null, 'A5', 'Fs5', 'D6', 'Cs6', 'A5', null,
      'B5', null, 'Gs5', 'E5', 'B5', 'Cs6', 'E6', null,
    ],
    melodyBridge: [
      'A5', null, 'Cs6', null, 'E6', null, 'Cs6', null,
      'Fs5', null, 'A5', null, 'Cs6', null, 'A5', null,
      'D5', null, 'Fs5', 'A5', 'D6', null, 'A5', null,
      'E5', null, 'Gs5', 'B5', 'E6', null, 'B5', null,
    ],
    synth: {
      padWave: 'sine',
      celestaHarmonic: 2,
      celestaBrightness: 0.32,
      bassCutoff: 380,
      kickPunch: 136,
    },
  },
  {
    id: 'enchanted_ice_cavern',
    title: 'Enchanted Ice Cavern',
    shortTitle: 'Ice Cavern',
    difficulty: 'Bonus',
    difficultyColor: '#e28cff',
    difficultyColorNum: 0xe28cff,
    isBonus: true,
    patternType: 'finale_flurries',
    patternLabel: 'Rapid-Fire Flurries',
    theme: {
      bgTop: 0x130826,
      bgBottom: 0x241145,
      rinkTint: 0xedd8ff,
      cornerGlowColor: 0xd980ff,
      auroraColors: [0xe07aff, 0x62e8ff, 0xff85c8],
      pathBackingColor: 0x451a6e,
      pathRibbonColor: 0xf0a8ff,
      ringAccentColor: 0xff85d8,
      glintTint: 0xf5b8ff,
    },
    bpm: 140,
    totalBeats: 136, // ~58.3s
    tagline: 'Glowing crystal grotto • Rapid-fire finale flurries',
    sections: [
      { startBeat: 0, name: 'Crystal Echo' },
      { startBeat: 16, name: 'Amethyst Arch' },
      { startBeat: 56, name: 'Prism Cascade' },
      { startBeat: 92, name: 'Grotto Resonance' },
      { startBeat: 112, name: 'Cavern Flurry' },
    ],
    // Ebmaj7 -> Cm7 -> Abmaj7 -> Bb7
    chords: [
      ['Ds3', 'G3', 'As3', 'D4'],
      ['C3', 'Ds3', 'G3', 'As3'],
      ['Gs2', 'C3', 'Ds3', 'G3'],
      ['As2', 'D3', 'F3', 'Gs3'],
    ],
    bassRoots: ['Ds2', 'C2', 'Gs2', 'As2'],
    finaleChord: ['Ds3', 'G3', 'As3', 'Ds4', 'G4'],
    finaleLead: ['G6', 'Ds6'],
    melodyIntro: [
      'Ds5', 'G5', 'As5', null, 'G5', 'Ds5', 'D5', null,
      'C5', 'Ds5', 'G5', null, 'Ds5', 'C5', 'As4', null,
      'Gs4', 'C5', 'Ds5', 'G5', 'F5', null, 'Ds5', null,
      'D5', 'F5', 'As5', null, 'Gs5', 'G5', 'F5', null,
    ],
    melodyVerse: [
      'G5', 'As5', 'Ds6', null, 'As5', 'G5', 'Ds5', 'G5',
      'Ds5', 'G5', 'C6', null, 'As5', 'G5', 'Ds5', null,
      'C5', 'Ds5', 'Gs5', 'C6', 'As5', 'Gs5', 'G5', null,
      'F5', 'As5', 'D6', 'C6', 'As5', 'G5', 'F5', null,
    ],
    melodyChorus: [
      'Ds6', 'As5', 'G5', 'As5', 'Ds6', 'F6', 'G6', 'Ds6',
      'C6', 'G5', 'Ds5', 'G5', 'C6', 'Ds6', 'C6', 'As5',
      'Gs5', 'C6', 'Ds6', 'C6', 'As5', 'Gs5', 'G5', 'Ds5',
      'F5', 'As5', 'D6', 'F6', 'Ds6', 'D6', 'C6', 'As5',
    ],
    melodyBridge: [
      'G6', null, 'F6', 'Ds6', 'As5', 'G5', 'Ds5', null,
      'C6', null, 'As5', 'G5', 'Ds5', 'C5', 'G4', null,
      'Gs5', 'C6', 'Ds6', 'G6', 'Ds6', 'C6', 'Gs5', null,
      'As5', 'D6', 'F6', 'Ds6', 'D6', null, 'As5', null,
    ],
    synth: {
      padWave: 'sawtooth',
      celestaHarmonic: 3,
      celestaBrightness: 0.36,
      bassCutoff: 600,
      kickPunch: 172,
    },
  },
  // ---- SPECIAL BONUS CHALLENGE STAGES (Rotating 3D Ice Patterns & High-Speed Beat Multipliers) ----
  {
    id: 'vortex_prism_challenge',
    title: 'Vortex Prism Challenge',
    shortTitle: 'Vortex Prism',
    difficulty: 'Challenge',
    difficultyColor: '#4cf4ff',
    difficultyColorNum: 0x4cf4ff,
    isBonus: true,
    isChallengeStage: true,
    challengeIcePattern: 'vortex_rings',
    challengeMaxSpeedMult: 3,
    soundtrackStyle: 'aurora_electronic',
    approachBeats: 2.05,
    timingScale: 0.92,
    pathSpeedScale: 1.24,
    patternType: 'challenge_vortex',
    patternLabel: 'Rotating Vortex • Up to 3x Speed',
    theme: {
      bgTop: 0x04122b,
      bgBottom: 0x0b2c59,
      rinkTint: 0xcff8ff,
      cornerGlowColor: 0x4cf4ff,
      auroraColors: [0x3ef4ff, 0x7a7cff, 0x5cf2c8],
      pathBackingColor: 0x0d3d6e,
      pathRibbonColor: 0x7af8ff,
      ringAccentColor: 0x4cf4ff,
      glintTint: 0xa6fcff,
      arenaThemeId: 'northern_lights',
      challengeIcePattern: 'vortex_rings',
      arenaProfile: {
        iceShaderMode: 5,
        icePrimaryColor: 0x3ef4ff,
        iceSecondaryColor: 0x8e72ff,
        iceAccentColor: 0x62ffd8,
        iceShimmerStrength: 0.92,
        reflectorColor: 0x225a8c,
        hemiSkyColor: 0x7ceeff,
        hemiGroundColor: 0x091a3d,
        hemiIntensity: 1.15,
        keyLightColor: 0xe2faff,
        keyLightIntensity: 1.94,
        rimLightColor: 0x4cf4ff,
        rimLightIntensity: 1.72,
        fogDensity: 0.0068,
        dasherColor: 0x16365e,
        trimColor: 0x7ef6ff,
        balconyRailColor: 0x4cf4ff,
        groundColor: 0x10284d,
        snowColor: 0xc2fbff,
        skyTintColor: 0x1866b8,
        skyTintOpacity: 0.24,
      },
    },
    bpm: 146,
    totalBeats: 136,
    tagline: 'Rotating Vortex Ice • Electronic Arps • Up to 3x Speed Multiplier',
    sections: [
      { startBeat: 0, name: 'Vortex Ignition' },
      { startBeat: 16, name: 'Prism Orbit' },
      { startBeat: 56, name: 'Hyperspeed Ring' },
      { startBeat: 92, name: 'Refraction Rush' },
      { startBeat: 112, name: 'Vortex Overdrive' },
    ],
    // Am9 -> Fmaj7 -> Cmaj7 -> G6
    chords: [
      ['A2', 'C3', 'E3', 'G3'],
      ['F2', 'A2', 'C3', 'E3'],
      ['C3', 'E3', 'G3', 'B3'],
      ['G2', 'B2', 'D3', 'E3'],
    ],
    bassRoots: ['A2', 'F2', 'C2', 'G2'],
    finaleChord: ['A2', 'C3', 'E3', 'A3', 'E4'],
    finaleLead: ['A5', 'E6'],
    melodyIntro: [
      'A5', null, 'E5', 'G5', 'A5', null, 'C6', null,
      'F5', null, 'A5', 'C6', 'G5', null, 'E5', null,
      'E5', 'G5', 'C6', null, 'B5', 'G5', 'E5', null,
      'D5', 'G5', 'B5', null, 'A5', null, 'G5', null,
    ],
    melodyVerse: [
      'A5', 'C6', 'E6', null, 'C6', 'A5', 'G5', 'E5',
      'F5', 'A5', 'C6', null, 'A5', 'G5', 'F5', null,
      'G5', 'C6', 'E6', null, 'D6', 'C6', 'B5', 'G5',
      'B5', 'D6', 'G6', null, 'E6', 'D6', 'B5', null,
    ],
    melodyChorus: [
      'E6', 'C6', 'A5', 'C6', 'E6', 'G6', 'E6', 'C6',
      'F6', 'C6', 'A5', 'C6', 'F6', 'E6', 'C6', 'A5',
      'G6', 'E6', 'C6', 'E6', 'G6', 'E6', 'D6', 'C6',
      'D6', 'B5', 'G5', 'B5', 'D6', 'E6', 'G6', 'E6',
    ],
    melodyBridge: [
      'A5', null, 'E6', 'C6', 'B5', 'A5', 'G5', null,
      'F5', null, 'C6', 'A5', 'G5', 'F5', 'E5', null,
      'C6', 'E6', 'G6', null, 'E6', 'C6', 'B5', null,
      'D6', 'B5', 'G5', 'A5', 'B5', null, 'E6', null,
    ],
    synth: {
      padWave: 'sawtooth',
      celestaHarmonic: 3,
      celestaBrightness: 0.36,
      bassCutoff: 680,
      kickPunch: 185,
    },
  },
  {
    id: 'celestial_clockwork_challenge',
    title: 'Celestial Clockwork',
    shortTitle: 'Clockwork',
    difficulty: 'Challenge',
    difficultyColor: '#ffd452',
    difficultyColorNum: 0xffd452,
    isBonus: true,
    isChallengeStage: true,
    challengeIcePattern: 'clockwork_gears',
    challengeMaxSpeedMult: 4,
    soundtrackStyle: 'majestic_orchestral',
    approachBeats: 1.9,
    timingScale: 0.88,
    pathSpeedScale: 1.32,
    patternType: 'challenge_clockwork',
    patternLabel: 'Clockwork Ice • Up to 4x Speed',
    theme: {
      bgTop: 0x0a0d2b,
      bgBottom: 0x1d1f54,
      rinkTint: 0xfff0c8,
      cornerGlowColor: 0xffd452,
      auroraColors: [0xffd452, 0x78b8ff, 0xff9ec8],
      pathBackingColor: 0x2c2b6e,
      pathRibbonColor: 0xffe48c,
      ringAccentColor: 0xffd452,
      glintTint: 0xfff3ba,
      arenaThemeId: 'starlight_gala',
      challengeIcePattern: 'clockwork_gears',
      arenaProfile: {
        iceShaderMode: 6,
        icePrimaryColor: 0xffd452,
        iceSecondaryColor: 0x6cb8ff,
        iceAccentColor: 0xfff4d4,
        iceShimmerStrength: 0.94,
        reflectorColor: 0x38437a,
        hemiSkyColor: 0xffdf9e,
        hemiGroundColor: 0x121338,
        hemiIntensity: 1.16,
        keyLightColor: 0xfff4d4,
        keyLightIntensity: 2.02,
        rimLightColor: 0xffd25a,
        rimLightIntensity: 1.72,
        fogDensity: 0.0064,
        dasherColor: 0x262457,
        trimColor: 0xffd65c,
        balconyRailColor: 0xffda66,
        groundColor: 0x161b42,
        snowColor: 0xfff3cc,
        skyTintColor: 0x2b328a,
        skyTintOpacity: 0.25,
      },
    },
    bpm: 154,
    totalBeats: 144,
    tagline: 'Rotating Clockwork Ice • Majestic Orchestral • Up to 4x Speed Multiplier',
    sections: [
      { startBeat: 0, name: 'Grand Overture' },
      { startBeat: 16, name: 'Pendulum Arc' },
      { startBeat: 60, name: 'Chrono Triplets' },
      { startBeat: 100, name: 'Brass Crescendo' },
      { startBeat: 120, name: 'Midnight Chime' },
    ],
    // Dm9 -> Bbmaj7 -> Fmaj7 -> A7
    chords: [
      ['D3', 'F3', 'A3', 'C4'],
      ['As2', 'D3', 'F3', 'A3'],
      ['F3', 'A3', 'C4', 'E4'],
      ['A2', 'Cs3', 'E3', 'G3'],
    ],
    bassRoots: ['D2', 'As2', 'F2', 'A2'],
    finaleChord: ['D3', 'Fs3', 'A3', 'D4', 'A4'],
    finaleLead: ['D6', 'A5'],
    melodyIntro: [
      'D5', null, 'F5', 'A5', 'D6', null, 'A5', null,
      'As5', null, 'A5', 'F5', 'D5', null, 'F5', null,
      'C6', null, 'A5', 'F5', 'G5', null, 'A5', null,
      'E5', 'G5', 'Cs6', null, 'A5', null, 'E5', null,
    ],
    melodyVerse: [
      'D6', 'A5', 'F5', 'A5', 'D6', null, 'C6', 'A5',
      'As5', 'F5', 'D5', 'F5', 'As5', null, 'A5', 'F5',
      'C6', 'A5', 'F5', 'A5', 'C6', 'D6', 'C6', 'A5',
      'A5', 'E5', 'Cs5', 'E5', 'A5', 'G5', 'E5', null,
    ],
    melodyChorus: [
      'D6', 'F6', 'A5', 'D6', 'F6', 'E6', 'D6', 'C6',
      'As5', 'D6', 'F6', 'D6', 'C6', 'As5', 'A5', 'F5',
      'C6', 'F6', 'E6', 'C6', 'A5', 'C6', 'F6', 'E6',
      'E6', 'Cs6', 'A5', 'E5', 'A5', 'Cs6', 'E6', 'G6',
    ],
    melodyBridge: [
      'F6', null, 'E6', 'D6', 'A5', 'F5', 'D5', null,
      'D6', null, 'C6', 'As5', 'F5', 'D5', 'As4', null,
      'C6', 'E6', 'F6', null, 'C6', 'A5', 'F5', null,
      'E6', 'Cs6', 'A5', 'G5', 'A5', null, 'D6', null,
    ],
    synth: {
      padWave: 'triangle',
      celestaHarmonic: 2.5,
      celestaBrightness: 0.34,
      bassCutoff: 560,
      kickPunch: 176,
    },
  },
  {
    id: 'hypernova_overdrive_challenge',
    title: 'Hypernova Overdrive',
    shortTitle: 'Hypernova',
    difficulty: 'Challenge',
    difficultyColor: '#ff70d8',
    difficultyColorNum: 0xff70d8,
    isBonus: true,
    isChallengeStage: true,
    challengeIcePattern: 'hypernova_spiral',
    challengeMaxSpeedMult: 4,
    soundtrackStyle: 'aurora_electronic',
    approachBeats: 1.75,
    timingScale: 0.84,
    pathSpeedScale: 1.4,
    patternType: 'challenge_hypernova',
    patternLabel: 'Hypernova Ice • Up to 4x Speed',
    theme: {
      bgTop: 0x1a0626,
      bgBottom: 0x3b104e,
      rinkTint: 0xffd6f4,
      cornerGlowColor: 0xff70d8,
      auroraColors: [0xff68d8, 0x5cf4ff, 0xffe066],
      pathBackingColor: 0x5e1664,
      pathRibbonColor: 0xff9ce8,
      ringAccentColor: 0xff70d8,
      glintTint: 0xffc4f2,
      arenaThemeId: 'grand_championship',
      challengeIcePattern: 'hypernova_spiral',
      arenaProfile: {
        iceShaderMode: 7,
        icePrimaryColor: 0xff68d8,
        iceSecondaryColor: 0x52f2ff,
        iceAccentColor: 0xffe066,
        iceShimmerStrength: 0.96,
        reflectorColor: 0x6b2c6e,
        hemiSkyColor: 0xffb2eb,
        hemiGroundColor: 0x260933,
        hemiIntensity: 1.2,
        keyLightColor: 0xfff0fb,
        keyLightIntensity: 2.08,
        rimLightColor: 0xff68d8,
        rimLightIntensity: 1.82,
        fogDensity: 0.0068,
        dasherColor: 0x54124a,
        trimColor: 0xffd65c,
        balconyRailColor: 0xff7ce0,
        groundColor: 0x2c0e38,
        snowColor: 0xffd8f5,
        skyTintColor: 0x991f7a,
        skyTintOpacity: 0.28,
      },
    },
    bpm: 166,
    totalBeats: 152,
    tagline: 'Rotating Hypernova Spiral • Rapid-Fire Bursts • Up to 4x Speed Multiplier',
    sections: [
      { startBeat: 0, name: 'Nova Spark' },
      { startBeat: 16, name: 'Plasma Spiral' },
      { startBeat: 60, name: 'Starburst Flurry' },
      { startBeat: 104, name: 'Event Horizon' },
      { startBeat: 124, name: 'Hypernova Apex' },
    ],
    // F#m7 -> Dmaj7 -> A -> E
    chords: [
      ['Fs2', 'A2', 'Cs3', 'E3'],
      ['D3', 'Fs3', 'A3', 'Cs4'],
      ['A2', 'Cs3', 'E3', 'A3'],
      ['E3', 'Gs3', 'B3', 'E4'],
    ],
    bassRoots: ['Fs2', 'D2', 'A2', 'E2'],
    finaleChord: ['Fs3', 'A3', 'Cs4', 'Fs4', 'A4'],
    finaleLead: ['Fs6', 'Cs6'],
    melodyIntro: [
      'Fs5', 'A5', 'Cs6', null, 'E6', 'Cs6', 'A5', null,
      'D5', 'Fs5', 'A5', null, 'Cs6', 'A5', 'Fs5', null,
      'A5', 'Cs6', 'E6', null, 'Cs6', 'A5', 'E5', null,
      'Gs5', 'B5', 'E6', null, 'Ds6', 'B5', 'Gs5', null,
    ],
    melodyVerse: [
      'Fs6', 'Cs6', 'A5', 'Cs6', 'E6', 'Cs6', 'A5', 'Fs5',
      'D6', 'A5', 'Fs5', 'A5', 'Cs6', 'A5', 'Fs5', 'D5',
      'E6', 'Cs6', 'A5', 'Cs6', 'E6', 'Fs6', 'E6', 'Cs6',
      'E6', 'B5', 'Gs5', 'B5', 'E6', 'Fs6', 'Gs5', 'B5',
    ],
    melodyChorus: [
      'Fs6', 'E6', 'Cs6', 'A5', 'Cs6', 'E6', 'Fs6', 'E6',
      'D6', 'Cs6', 'A5', 'Fs5', 'A5', 'Cs6', 'D6', 'E6',
      'E6', 'Cs6', 'A5', 'E5', 'A5', 'Cs6', 'E6', 'Fs6',
      'Gs5', 'B5', 'E6', 'Fs6', 'E6', 'Cs6', 'B5', 'Gs5',
    ],
    melodyBridge: [
      'Fs6', null, 'E6', 'Cs6', 'A5', 'Fs5', 'Cs5', null,
      'D6', null, 'Cs6', 'A5', 'Fs5', 'D5', 'A4', null,
      'A5', 'Cs6', 'E6', 'Fs6', 'E6', 'Cs6', 'A5', null,
      'B5', 'E6', 'Fs6', 'E6', 'Cs6', 'B5', 'Gs5', null,
    ],
    synth: {
      padWave: 'sawtooth',
      celestaHarmonic: 3,
      celestaBrightness: 0.38,
      bassCutoff: 740,
      kickPunch: 196,
    },
  },
];

export const CLASSIC_TRACKS: TrackDefinition[] = TRACKS.filter((t) => !t.isBonus);
export const BONUS_TRACKS: TrackDefinition[] = TRACKS.filter((t) => Boolean(t.isBonus));
export const STANDARD_BONUS_TRACKS: TrackDefinition[] = TRACKS.filter(
  (t) => Boolean(t.isBonus) && !t.isChallengeStage
);
export const CHALLENGE_TRACKS: TrackDefinition[] = TRACKS.filter((t) => Boolean(t.isChallengeStage));

export const DEFAULT_TRACK_ID: TrackId = 'winter_gala';

export function getTrackById(id: TrackId): TrackDefinition {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[1];
}

export function getTrackDurationSeconds(track: TrackDefinition): number {
  if (typeof track.customDurationSec === 'number' && track.customDurationSec > 0) {
    return track.customDurationSec;
  }
  return (track.totalBeats * 60) / track.bpm;
}
