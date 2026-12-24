export type AchievementId =
  | 'first_glide'
  | 'streak_10'
  | 'streak_25'
  | 'streak_50'
  | 'perfect_25'
  | 'score_15k'
  | 'grade_s'
  | 'bonus_clear'
  | 'all_bonus'
  | 'beats_150';

export type AchievementIconType =
  | 'skate'
  | 'spark'
  | 'diamond'
  | 'aurora'
  | 'star'
  | 'trophy'
  | 'medal'
  | 'snowflake'
  | 'crown'
  | 'note';

export interface AchievementDefinition {
  id: AchievementId;
  title: string;
  requirement: string;
  icon: AchievementIconType;
  accentColor: number;
  accentHex: string;
}

export interface AchievementStats {
  totalBeatsHit: number;
  completedTrackIds: string[];
  highestSingleScore: number;
  highestCombo: number;
  highestPerfectsInRun: number;
  sGradeCount: number;
}

export interface SavedAchievements {
  unlockedIds: AchievementId[];
  stats: AchievementStats;
}

export interface RunEvaluationInput {
  trackId: string;
  isBonusTrack: boolean;
  score: number;
  combo: number;
  maxCombo: number;
  perfectCount: number;
  hitsCount: number;
  grade?: 'S' | 'A' | 'B' | 'C';
  runCompleted: boolean;
}

export const BONUS_TRACK_IDS = [
  'aurora_borealis_rink',
  'starlit_glacier',
  'enchanted_ice_cavern',
] as const;

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first_glide',
    title: 'First Glide',
    requirement: 'Complete any routine',
    icon: 'skate',
    accentColor: 0x7ce8ff,
    accentHex: '#7ce8ff',
  },
  {
    id: 'streak_10',
    title: 'Frost Spark',
    requirement: 'Reach a 10+ combo',
    icon: 'spark',
    accentColor: 0x5cf2c8,
    accentHex: '#5cf2c8',
  },
  {
    id: 'streak_25',
    title: 'Crystal Surge',
    requirement: 'Reach a 25+ combo',
    icon: 'diamond',
    accentColor: 0x8ad8ff,
    accentHex: '#8ad8ff',
  },
  {
    id: 'streak_50',
    title: 'Aurora Legend',
    requirement: 'Reach a 50+ combo',
    icon: 'aurora',
    accentColor: 0xe08cff,
    accentHex: '#e08cff',
  },
  {
    id: 'perfect_25',
    title: 'Silver Precision',
    requirement: '25+ Perfects in a run',
    icon: 'star',
    accentColor: 0xffe484,
    accentHex: '#ffe484',
  },
  {
    id: 'score_15k',
    title: 'Ice Virtuoso',
    requirement: 'Score 15,000+ in a run',
    icon: 'trophy',
    accentColor: 0xffd24d,
    accentHex: '#ffd24d',
  },
  {
    id: 'grade_s',
    title: 'Grand Gala Star',
    requirement: 'Earn an S Grade',
    icon: 'medal',
    accentColor: 0xffb8e6,
    accentHex: '#ffb8e6',
  },
  {
    id: 'bonus_clear',
    title: 'Winter Explorer',
    requirement: 'Clear any Bonus Stage',
    icon: 'snowflake',
    accentColor: 0x62f5d4,
    accentHex: '#62f5d4',
  },
  {
    id: 'all_bonus',
    title: 'Glacier Champion',
    requirement: 'Clear all 3 Bonus Stages',
    icon: 'crown',
    accentColor: 0xffd97d,
    accentHex: '#ffd97d',
  },
  {
    id: 'beats_150',
    title: 'Rhythm Devotee',
    requirement: 'Hit 150 total beats',
    icon: 'note',
    accentColor: 0x9ebcff,
    accentHex: '#9ebcff',
  },
];

export const VALID_ACHIEVEMENT_IDS = new Set<string>(ACHIEVEMENTS.map((a) => a.id));

export function getAchievementById(id: AchievementId): AchievementDefinition {
  return ACHIEVEMENTS.find((a) => a.id === id) ?? ACHIEVEMENTS[0];
}

export function createDefaultAchievements(): SavedAchievements {
  return {
    unlockedIds: [],
    stats: {
      totalBeatsHit: 0,
      completedTrackIds: [],
      highestSingleScore: 0,
      highestCombo: 0,
      highestPerfectsInRun: 0,
      sGradeCount: 0,
    },
  };
}

export function isAchievementMet(
  id: AchievementId,
  stats: AchievementStats,
  liveRun?: RunEvaluationInput
): boolean {
  const bestScore = Math.max(stats.highestSingleScore, liveRun?.score ?? 0);
  const bestCombo = Math.max(stats.highestCombo, liveRun?.maxCombo ?? 0, liveRun?.combo ?? 0);
  const bestPerfects = Math.max(stats.highestPerfectsInRun, liveRun?.perfectCount ?? 0);
  const completedSet = new Set(stats.completedTrackIds);
  if (liveRun?.runCompleted) {
    completedSet.add(liveRun.trackId);
  }
  const sGrades = stats.sGradeCount + (liveRun?.runCompleted && liveRun.grade === 'S' ? 1 : 0);

  switch (id) {
    case 'first_glide':
      return completedSet.size >= 1;
    case 'streak_10':
      return bestCombo >= 10;
    case 'streak_25':
      return bestCombo >= 25;
    case 'streak_50':
      return bestCombo >= 50;
    case 'perfect_25':
      return bestPerfects >= 25;
    case 'score_15k':
      return bestScore >= 15000;
    case 'grade_s':
      return sGrades >= 1;
    case 'bonus_clear':
      return BONUS_TRACK_IDS.some((tid) => completedSet.has(tid));
    case 'all_bonus':
      return BONUS_TRACK_IDS.every((tid) => completedSet.has(tid));
    case 'beats_150':
      return stats.totalBeatsHit >= 150;
  }
}

export function evaluateAchievements(
  saved: SavedAchievements,
  liveRun?: RunEvaluationInput
): AchievementDefinition[] {
  const existing = new Set<AchievementId>(saved.unlockedIds);
  const newlyUnlocked: AchievementDefinition[] = [];

  for (const def of ACHIEVEMENTS) {
    if (existing.has(def.id)) continue;
    if (isAchievementMet(def.id, saved.stats, liveRun)) {
      existing.add(def.id);
      newlyUnlocked.push(def);
    }
  }

  saved.unlockedIds = ACHIEVEMENTS.map((a) => a.id).filter((id) => existing.has(id));
  return newlyUnlocked;
}

export function formatAchievementProgress(
  def: AchievementDefinition,
  saved: SavedAchievements
): string {
  if (saved.unlockedIds.includes(def.id)) {
    return 'UNLOCKED';
  }
  const s = saved.stats;
  switch (def.id) {
    case 'streak_10':
      return `${def.requirement} (${Math.min(s.highestCombo, 10)}/10)`;
    case 'streak_25':
      return `${def.requirement} (${Math.min(s.highestCombo, 25)}/25)`;
    case 'streak_50':
      return `${def.requirement} (${Math.min(s.highestCombo, 50)}/50)`;
    case 'perfect_25':
      return `${def.requirement} (${Math.min(s.highestPerfectsInRun, 25)}/25)`;
    case 'all_bonus': {
      const count = BONUS_TRACK_IDS.filter((id) => s.completedTrackIds.includes(id)).length;
      return `${def.requirement} (${count}/3)`;
    }
    case 'beats_150':
      return `${def.requirement} (${Math.min(s.totalBeatsHit, 150)}/150)`;
    default:
      return def.requirement;
  }
}
