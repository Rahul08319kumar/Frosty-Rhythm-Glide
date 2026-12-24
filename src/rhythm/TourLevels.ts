import { TRACKS, type StageTheme, type TrackDefinition, type TrackId } from './Tracks';

export interface TourChapter {
  index: number;
  id: string;
  name: string;
  shortName: string;
  subtitle: string;
  accentHex: string;
  accentNum: number;
  levelStart: number; // 1-based inclusive
  levelEnd: number;   // 1-based inclusive
  theme: StageTheme;
}

export const TOTAL_TOUR_LEVELS = 55;
export const LEVELS_PER_CHAPTER = 11;

export const TOUR_CHAPTERS: TourChapter[] = [
  {
    index: 0,
    id: 'crystal_rink',
    name: 'Crystal Rink',
    shortName: 'Crystal',
    subtitle: 'Foundational glides & graceful arcs',
    accentHex: '#7ce8ff',
    accentNum: 0x7ce8ff,
    levelStart: 1,
    levelEnd: 11,
    theme: {
      bgTop: 0x08162c,
      bgBottom: 0x122a4d,
      rinkTint: 0xe6f8ff,
      cornerGlowColor: 0xffdf88,
      auroraColors: [0x66e0ff, 0x8ef5d2, 0xffe082],
      pathBackingColor: 0x164c82,
      pathRibbonColor: 0xc2f6ff,
      ringAccentColor: 0x7ce8ff,
      glintTint: 0xffffff,
      arenaThemeId: 'crystal_rink',
      arenaProfile: {
        iceShaderMode: 0,
        icePrimaryColor: 0x7ce8ff,
        iceSecondaryColor: 0xd8f8ff,
        iceAccentColor: 0xffe69c,
        iceShimmerStrength: 0.62,
        reflectorColor: 0x4e7aa6,
        hemiSkyColor: 0x9ad8ff,
        hemiGroundColor: 0x0d1d3b,
        hemiIntensity: 1.08,
        keyLightColor: 0xeef8ff,
        keyLightIntensity: 1.88,
        rimLightColor: 0x74d8ff,
        rimLightIntensity: 1.38,
        fogDensity: 0.0066,
        dasherColor: 0x6b2f20,
        trimColor: 0xf2c96b,
        balconyRailColor: 0x5cc8ff,
        groundColor: 0x223a60,
        snowColor: 0xeefbff,
        skyTintColor: 0x1e4a7a,
        skyTintOpacity: 0.14,
      },
    },
  },
  {
    index: 1,
    id: 'northern_lights',
    name: 'Northern Lights',
    shortName: 'Aurora',
    subtitle: 'Syncopated rhythms beneath polar curtains',
    accentHex: '#5cf2c8',
    accentNum: 0x5cf2c8,
    levelStart: 12,
    levelEnd: 22,
    theme: {
      bgTop: 0x041d26,
      bgBottom: 0x0b3a47,
      rinkTint: 0xcffff0,
      cornerGlowColor: 0x5cf2c8,
      auroraColors: [0x36f5c8, 0x8e72ff, 0x56d8ff],
      pathBackingColor: 0x0d524c,
      pathRibbonColor: 0x82ffe0,
      ringAccentColor: 0x5cf2c8,
      glintTint: 0xa6ffe8,
      arenaThemeId: 'northern_lights',
      arenaProfile: {
        iceShaderMode: 1,
        icePrimaryColor: 0x36f5c8,
        iceSecondaryColor: 0x58d4ff,
        iceAccentColor: 0xa57cff,
        iceShimmerStrength: 0.82,
        reflectorColor: 0x2d787a,
        hemiSkyColor: 0x6cf5d8,
        hemiGroundColor: 0x08242e,
        hemiIntensity: 1.16,
        keyLightColor: 0xd4fff2,
        keyLightIntensity: 1.78,
        rimLightColor: 0x4ef5c8,
        rimLightIntensity: 1.62,
        fogDensity: 0.0072,
        dasherColor: 0x1e444e,
        trimColor: 0x7ef5d8,
        balconyRailColor: 0x36f5c8,
        groundColor: 0x113640,
        snowColor: 0xb8fff0,
        skyTintColor: 0x148c78,
        skyTintOpacity: 0.24,
      },
    },
  },
  {
    index: 2,
    id: 'starlight_gala',
    name: 'Starlight Gala',
    shortName: 'Starlight',
    subtitle: 'Midnight waltz triplets & gilded spins',
    accentHex: '#ffe082',
    accentNum: 0xffe082,
    levelStart: 23,
    levelEnd: 33,
    theme: {
      bgTop: 0x060b28,
      bgBottom: 0x152259,
      rinkTint: 0xdbe7ff,
      cornerGlowColor: 0xffd97d,
      auroraColors: [0xffd97d, 0x7cb4ff, 0xe8ccff],
      pathBackingColor: 0x1f2f70,
      pathRibbonColor: 0xffe8a8,
      ringAccentColor: 0xffd97d,
      glintTint: 0xfff2c2,
      arenaThemeId: 'starlight_gala',
      arenaProfile: {
        iceShaderMode: 2,
        icePrimaryColor: 0xffe082,
        iceSecondaryColor: 0x7cb8ff,
        iceAccentColor: 0xffffff,
        iceShimmerStrength: 0.86,
        reflectorColor: 0x334782,
        hemiSkyColor: 0x9cb8ff,
        hemiGroundColor: 0x101336,
        hemiIntensity: 1.05,
        keyLightColor: 0xfff0cc,
        keyLightIntensity: 1.95,
        rimLightColor: 0xffd56e,
        rimLightIntensity: 1.55,
        fogDensity: 0.0064,
        dasherColor: 0x1c234d,
        trimColor: 0xffd970,
        balconyRailColor: 0xffdc78,
        groundColor: 0x141d42,
        snowColor: 0xfff2c8,
        skyTintColor: 0x222a78,
        skyTintOpacity: 0.24,
      },
    },
  },
  {
    index: 3,
    id: 'royal_ice_palace',
    name: 'Royal Ice Palace',
    shortName: 'Palace',
    subtitle: 'Double-beats & crystal chandeliers',
    accentHex: '#e496ff',
    accentNum: 0xe496ff,
    levelStart: 34,
    levelEnd: 44,
    theme: {
      bgTop: 0x17082e,
      bgBottom: 0x2d1454,
      rinkTint: 0xf2dcff,
      cornerGlowColor: 0xe28cff,
      auroraColors: [0xe07aff, 0x62e8ff, 0xff85c8],
      pathBackingColor: 0x4b1d75,
      pathRibbonColor: 0xf4b2ff,
      ringAccentColor: 0xff85d8,
      glintTint: 0xf7c4ff,
      arenaThemeId: 'royal_ice_palace',
      arenaProfile: {
        iceShaderMode: 3,
        icePrimaryColor: 0xe488ff,
        iceSecondaryColor: 0x6ce8ff,
        iceAccentColor: 0xff94d8,
        iceShimmerStrength: 0.88,
        reflectorColor: 0x5b3b82,
        hemiSkyColor: 0xe0a8ff,
        hemiGroundColor: 0x1d0e38,
        hemiIntensity: 1.14,
        keyLightColor: 0xfbe8ff,
        keyLightIntensity: 1.92,
        rimLightColor: 0xe07aff,
        rimLightIntensity: 1.65,
        fogDensity: 0.007,
        dasherColor: 0x451b5c,
        trimColor: 0xf4c8ff,
        balconyRailColor: 0xe488ff,
        groundColor: 0x281447,
        snowColor: 0xf7d6ff,
        skyTintColor: 0x6a2499,
        skyTintOpacity: 0.26,
      },
    },
  },
  {
    index: 4,
    id: 'grand_championship',
    name: 'Grand Championship',
    shortName: 'Grand',
    subtitle: 'Elite tempo, rapid flurries & championship gold',
    accentHex: '#ff96b8',
    accentNum: 0xff96b8,
    levelStart: 45,
    levelEnd: 55,
    theme: {
      bgTop: 0x1a0820,
      bgBottom: 0x36163c,
      rinkTint: 0xfff0f5,
      cornerGlowColor: 0xffd24d,
      auroraColors: [0xff7eb6, 0xffd970, 0x70eaff],
      pathBackingColor: 0x521d4f,
      pathRibbonColor: 0xffe09e,
      ringAccentColor: 0xff94c2,
      glintTint: 0xfff2d6,
      arenaThemeId: 'grand_championship',
      arenaProfile: {
        iceShaderMode: 4,
        icePrimaryColor: 0xffd25a,
        iceSecondaryColor: 0xff78b4,
        iceAccentColor: 0x70f0ff,
        iceShimmerStrength: 0.92,
        reflectorColor: 0x6b3e58,
        hemiSkyColor: 0xffcfa0,
        hemiGroundColor: 0x260f28,
        hemiIntensity: 1.2,
        keyLightColor: 0xfff4de,
        keyLightIntensity: 2.08,
        rimLightColor: 0xff8ac4,
        rimLightIntensity: 1.72,
        fogDensity: 0.0068,
        dasherColor: 0x59162e,
        trimColor: 0xffd452,
        balconyRailColor: 0xffb866,
        groundColor: 0x2e132b,
        snowColor: 0xffe8c4,
        skyTintColor: 0x8f2456,
        skyTintOpacity: 0.26,
      },
    },
  },
];

const CHAPTER_LEVEL_NAMES: string[][] = [
  [
    'First Frost',
    'Morning Glaze',
    'Silver Edge',
    'Snowdrop Waltz',
    'Icicle Sway',
    'Glass Ribbon',
    'Winter Whisper',
    'Frosting Arc',
    'Diamond Skate',
    'Glacier Waltz',
    'Crystal Finale',
  ],
  [
    'Polar Dawn',
    'Emerald Drift',
    'Borealis Pulse',
    'Arctic Ribbon',
    'Teal Horizon',
    'Magnetic Spin',
    'Solar Breeze',
    'Northern Echo',
    'Sky Curtain',
    'Prism Glide',
    'Aurora Crown',
  ],
  [
    'Velvet Dusk',
    'Starlight Step',
    'Moonbeam Leap',
    'Comet Trail',
    'Nebula Waltz',
    'Golden Orbit',
    'Celestial Turn',
    'Astral Cascade',
    'Midnight Bow',
    'Supernova Spin',
    'Starlight Gala',
  ],
  [
    'Marble Ice',
    'Chandelier Glow',
    'Amethyst Edge',
    'Velvet Spiral',
    'Sovereign Glide',
    'Sapphire Arch',
    'Courtly Flourish',
    'Royal Double',
    'Imperial Surge',
    'Crown Pirouette',
    'Palace Crescendo',
  ],
  [
    'Qualifier Dash',
    'Blizzard Spark',
    'Platinum Edge',
    'Velocity Spiral',
    'Apex Cadence',
    'Tempest Flurry',
    'Radiant Axel',
    'Virtuoso Rush',
    'Legend Overture',
    'Champion Zenith',
    'Eternal Crown',
  ],
];

function getDifficultyDescriptor(level: number): string {
  if (level <= 11) return 'Novice';
  if (level <= 22) return 'Rising';
  if (level <= 33) return 'Artisan';
  if (level <= 44) return 'Virtuoso';
  return 'Champion';
}

function buildTourLevel(levelNum: number): TrackDefinition {
  const chapterIndex = Math.min(4, Math.floor((levelNum - 1) / LEVELS_PER_CHAPTER));
  const indexInChapter = (levelNum - 1) % LEVELS_PER_CHAPTER;
  const chapter = TOUR_CHAPTERS[chapterIndex];
  const progress01 = (levelNum - 1) / (TOTAL_TOUR_LEVELS - 1); // 0..1

  // Smooth level-by-level BPM progression: 92 -> 170 BPM
  const bpm = Math.round(92 + progress01 * 78);

  // Duration stays tight and engaging (~38s on Lv1 up to ~52s on Lv55)
  const targetSec = 38 + progress01 * 14;
  const totalBeats = Math.max(64, Math.round((targetSec * bpm) / 60 / 8) * 8);

  // Beat ring approach speed tightens smoothly (2.8 beats -> 1.55 beats)
  const approachBeats = Math.round((2.8 - progress01 * 1.25) * 100) / 100;

  // Timing window scale tightens smoothly (1.12 -> 0.78)
  const timingScale = Math.round((1.12 - progress01 * 0.34) * 100) / 100;

  // Skating choreography speed & turn tightness scales up (0.95 -> 1.45)
  const pathSpeedScale = Math.round((0.95 + progress01 * 0.5) * 100) / 100;

  // Pick rich musical foundation from our hand-crafted arrangements, cycling smoothly
  const donorTrack = TRACKS[(chapterIndex * 2 + indexInChapter) % TRACKS.length];
  const stageName = CHAPTER_LEVEL_NAMES[chapterIndex][indexInChapter] ?? `Stage ${levelNum}`;
  const tierLabel = getDifficultyDescriptor(levelNum);

  // High-level Tour stages (Chapters 4 & 5, Lv 34-55) feature tailored Majestic Orchestral & Aurora Electronic soundtracks
  let soundtrackStyle: 'classic_winter' | 'majestic_orchestral' | 'aurora_electronic' = 'classic_winter';
  let soundtrackBadge = '';
  if (chapterIndex === 3) {
    // Chapter 4 (Lv 34-44): Royal Ice Palace — lush symphonic orchestral arrangements
    soundtrackStyle = indexInChapter % 4 === 2 ? 'aurora_electronic' : 'majestic_orchestral';
    soundtrackBadge = soundtrackStyle === 'majestic_orchestral' ? 'Orchestral' : 'Electronic';
  } else if (chapterIndex === 4) {
    // Chapter 5 (Lv 45-55): Grand Championship — alternating Aurora Electronic & Majestic Orchestral, ending with Grand Orchestral Finale
    soundtrackStyle =
      levelNum === TOTAL_TOUR_LEVELS || indexInChapter % 2 === 1
        ? 'majestic_orchestral'
        : 'aurora_electronic';
    soundtrackBadge = soundtrackStyle === 'majestic_orchestral' ? 'Orchestral' : 'Electronic';
  }

  const b1 = Math.floor(totalBeats * 0.16);
  const b2 = Math.floor(totalBeats * 0.45);
  const b3 = Math.floor(totalBeats * 0.72);
  const b4 = Math.floor(totalBeats * 0.86);

  return {
    id: `tour_lv_${levelNum}` as TrackId,
    title: `Lv.${levelNum} • ${stageName}`,
    shortTitle: `LV ${levelNum}`,
    difficulty: 'Tour',
    difficultyColor: chapter.accentHex,
    difficultyColorNum: chapter.accentNum,
    isTour: true,
    tourLevel: levelNum,
    tourChapterIndex: chapterIndex,
    tourChapterName: chapter.name,
    soundtrackStyle,
    approachBeats,
    timingScale,
    pathSpeedScale,
    patternType: 'tour_progressive',
    patternLabel: soundtrackBadge ? `${tierLabel} • ${soundtrackBadge}` : `${tierLabel} • Ch.${chapterIndex + 1}`,
    theme: chapter.theme,
    bpm,
    totalBeats,
    tagline: soundtrackBadge
      ? `${chapter.name} • ${soundtrackBadge} Score • ${bpm} BPM`
      : `${chapter.name} • ${tierLabel} • ${bpm} BPM`,
    sections: [
      { startBeat: 0, name: `${chapter.name}` },
      { startBeat: b1, name: stageName },
      { startBeat: b2, name: levelNum >= 23 ? 'Syncopated Spin' : 'Figure Eight' },
      { startBeat: b3, name: levelNum >= 34 ? 'Crystal Cascade' : 'Aurora Glide' },
      { startBeat: b4, name: levelNum >= 45 ? 'Championship Finale' : 'Grand Pirouette' },
    ],
    chords: donorTrack.chords,
    bassRoots: donorTrack.bassRoots,
    finaleChord: donorTrack.finaleChord,
    finaleLead: donorTrack.finaleLead,
    melodyIntro: donorTrack.melodyIntro,
    melodyVerse: donorTrack.melodyVerse,
    melodyChorus: donorTrack.melodyChorus,
    melodyBridge: donorTrack.melodyBridge,
    synth: {
      ...donorTrack.synth,
      celestaBrightness: Math.min(0.4, donorTrack.synth.celestaBrightness + progress01 * 0.08),
      kickPunch: Math.round(donorTrack.synth.kickPunch + progress01 * 18),
    },
  };
}

export const TOUR_LEVELS: TrackDefinition[] = Array.from(
  { length: TOTAL_TOUR_LEVELS },
  (_, idx) => buildTourLevel(idx + 1)
);

export function getTourLevel(levelNum: number): TrackDefinition {
  const clamped = Math.max(1, Math.min(TOTAL_TOUR_LEVELS, Math.floor(levelNum)));
  return TOUR_LEVELS[clamped - 1];
}

export function getTourLevelById(id: string): TrackDefinition | null {
  if (!id.startsWith('tour_lv_')) return null;
  const num = Number.parseInt(id.slice('tour_lv_'.length), 10);
  if (!Number.isFinite(num) || num < 1 || num > TOTAL_TOUR_LEVELS) return null;
  return TOUR_LEVELS[num - 1];
}

export function getChapterLevels(chapterIndex: number): TrackDefinition[] {
  const clamped = Math.max(0, Math.min(TOUR_CHAPTERS.length - 1, chapterIndex));
  const start = clamped * LEVELS_PER_CHAPTER;
  return TOUR_LEVELS.slice(start, start + LEVELS_PER_CHAPTER);
}

export function computeTourStars(accuracy: number, missCount: number, judgedNotes: number): number {
  if (judgedNotes <= 0) return 1;
  if (accuracy >= 90 && missCount <= 4) return 3;
  if (accuracy >= 72) return 2;
  return 1;
}
