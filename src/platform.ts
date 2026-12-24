import {
  computeUnlockedOutfits,
  DEFAULT_OUTFIT_ID,
  OUTFITS,
  type OutfitId,
} from './rhythm/Outfits';
import {
  createDefaultAchievements,
  evaluateAchievements,
  VALID_ACHIEVEMENT_IDS,
  type AchievementId,
  type AchievementStats,
  type SavedAchievements,
} from './rhythm/Achievements';
import type {
  BeatFlourishType,
  CustomRoutineMarker,
  SavedCustomRoutine,
  SavedCustomRoutinesMap,
} from './types';
import { getUtf8ByteLength, ytPlayables } from './ytPlayables';

const BEST_SCORE_KEY = 'frosty_rhythm_glide_best_v1';
const TRACK_BESTS_KEY = 'frosty_rhythm_glide_track_bests_v2';
const OUTFIT_PROGRESS_KEY = 'frosty_rhythm_glide_outfits_v1';
const ACHIEVEMENTS_KEY = 'frosty_rhythm_glide_achievements_v1';
const TOUR_PROGRESS_KEY = 'frosty_rhythm_glide_tour_v1';
const CUSTOM_ROUTINES_KEY = 'frosty_rhythm_glide_custom_routines_v1';

const MAX_CLOUD_SAVE_BYTES = 2.5 * 1024 * 1024; // Safety margin below 3 MiB ytgame.game.saveData limit
const HOST_STORAGE_TIMEOUT_MS = 1200;

export interface SavedBest {
  bestScore: number;
  bestGrade: string;
  bestMaxCombo: number;
}

export type SavedTrackBests = Record<string, SavedBest>;

export interface SavedOutfitProgress {
  equippedOutfitId: OutfitId;
  unlockedOutfitIds: OutfitId[];
  adUnlockedOutfitIds?: OutfitId[];
  totalScore: number;
  tracksCompleted: number;
  bestMaxCombo: number;
}

export interface SavedTourProgress {
  highestUnlockedLevel: number; // 1..55
  levelStars: Record<number, number>; // levelNum -> 1..3
  levelBestScores: Record<number, number>; // levelNum -> score
}

interface UnifiedCloudSave {
  v: 1;
  trackBests?: SavedTrackBests;
  outfitProgress?: SavedOutfitProgress;
  achievements?: SavedAchievements;
  tourProgress?: SavedTourProgress;
  customRoutines?: SavedCustomRoutinesMap;
}

interface HostStorage {
  get?: (key: string, defaultValue: unknown) => Promise<unknown> | unknown;
  set?: (key: string, value: unknown) => Promise<unknown> | unknown;
}

const VALID_OUTFIT_IDS = new Set<string>(OUTFITS.map((o) => o.id));
const VALID_FLOURISHES = new Set<string>(['glide', 'spin', 'leap']);
const memoryFallback = new Map<string, unknown>();

let cloudHydrated = false;
let cloudHydratePromise: Promise<void> | null = null;
let cloudCache: UnifiedCloudSave = { v: 1 };
let cloudDirty = false;
let cloudSaveInFlight = false;
let cloudSavePendingPayload: string | null = null;

function getHostStorage(): HostStorage | undefined {
  if (ytPlayables.isInPlayablesEnv()) return undefined;
  const pf = (globalThis as { pillowfort?: { storage?: HostStorage } }).pillowfort;
  return pf?.storage;
}

function readLocalStorage<T>(key: string, defaultValue: T): T {
  if (memoryFallback.has(key)) {
    return memoryFallback.get(key) as T;
  }
  if (!ytPlayables.isInPlayablesEnv()) {
    try {
      const raw = globalThis.localStorage?.getItem(key);
      if (raw !== null && raw !== undefined) {
        const parsed = JSON.parse(raw) as T;
        memoryFallback.set(key, parsed);
        return parsed;
      }
    } catch {
      // Sandboxed iframes may throw SecurityError on localStorage
    }
  }
  return defaultValue;
}

function writeLocalStorage(key: string, value: unknown): void {
  memoryFallback.set(key, value);
  if (ytPlayables.isInPlayablesEnv()) return;
  try {
    if (value === undefined) {
      globalThis.localStorage?.removeItem(key);
      return;
    }
    const serialized = JSON.stringify(value);
    if (serialized !== undefined) {
      globalThis.localStorage?.setItem(key, serialized);
    }
  } catch {
    // Ignore SecurityError / QuotaExceededError
  }
}

async function loadLocalState<T>(key: string, defaultValue: T): Promise<T> {
  const hostStorage = getHostStorage();
  if (hostStorage?.get) {
    try {
      const value = await Promise.race([
        Promise.resolve().then(() => hostStorage.get!(key, defaultValue)),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), HOST_STORAGE_TIMEOUT_MS)),
      ]);
      if (value !== null && value !== undefined) {
        return value as T;
      }
    } catch {
      // Fall back to localStorage / memory
    }
  }
  return readLocalStorage(key, defaultValue);
}

async function saveLocalState(key: string, value: unknown): Promise<void> {
  writeLocalStorage(key, value);
  const hostStorage = getHostStorage();
  if (hostStorage?.set) {
    try {
      await Promise.race([
        Promise.resolve().then(() => hostStorage.set!(key, value)),
        new Promise<void>((resolve) => setTimeout(resolve, HOST_STORAGE_TIMEOUT_MS)),
      ]);
    } catch {
      // Ignore host storage errors
    }
  }
}

function buildCloudSaveString(): string {
  const payload: UnifiedCloudSave = {
    v: 1,
    ...(cloudCache.trackBests ? { trackBests: cloudCache.trackBests } : {}),
    ...(cloudCache.outfitProgress ? { outfitProgress: cloudCache.outfitProgress } : {}),
    ...(cloudCache.achievements ? { achievements: cloudCache.achievements } : {}),
    ...(cloudCache.tourProgress ? { tourProgress: cloudCache.tourProgress } : {}),
    ...(cloudCache.customRoutines ? { customRoutines: cloudCache.customRoutines } : {}),
  };
  let serialized = JSON.stringify(payload);
  if (getUtf8ByteLength(serialized) > MAX_CLOUD_SAVE_BYTES && payload.customRoutines) {
    // Trim oldest custom routines first if custom charts ever push near 3 MiB
    const trimmed: UnifiedCloudSave = { ...payload, customRoutines: {} };
    serialized = JSON.stringify(trimmed);
  }
  if (getUtf8ByteLength(serialized) > MAX_CLOUD_SAVE_BYTES) {
    // Fallback minimal core progression payload
    serialized = JSON.stringify({
      v: 1,
      trackBests: payload.trackBests,
      outfitProgress: payload.outfitProgress,
      tourProgress: payload.tourProgress,
    });
  }
  return serialized;
}

async function flushCloudSaveString(serialized: string): Promise<void> {
  if (!ytPlayables.isSdkPresent()) return;
  if (cloudSaveInFlight) {
    cloudSavePendingPayload = serialized;
    return;
  }
  cloudSaveInFlight = true;
  try {
    let next: string | null = serialized;
    while (next !== null) {
      cloudSavePendingPayload = null;
      await ytPlayables.saveData(next);
      next = cloudSavePendingPayload;
    }
    cloudDirty = false;
  } catch {
    ytPlayables.logWarning();
  } finally {
    cloudSaveInFlight = false;
  }
}

function scheduleCloudSave(): void {
  cloudDirty = true;
  if (!ytPlayables.isSdkPresent() || !cloudHydrated) return;
  void flushCloudSaveString(buildCloudSaveString());
}

/**
 * Hydrates the unified YouTube Playables cloud save once at startup.
 */
export async function hydrateCloudSave(): Promise<void> {
  if (cloudHydrated) return;
  if (cloudHydratePromise) return cloudHydratePromise;

  cloudHydratePromise = (async () => {
    if (ytPlayables.isSdkPresent()) {
      const sdkRaw = await ytPlayables.loadData();
      if (sdkRaw) {
        try {
          const parsed = JSON.parse(sdkRaw) as Partial<UnifiedCloudSave>;
          if (parsed && typeof parsed === 'object') {
            cloudCache = {
              v: 1,
              trackBests: parsed.trackBests,
              outfitProgress: parsed.outfitProgress,
              achievements: parsed.achievements,
              tourProgress: parsed.tourProgress,
              customRoutines: parsed.customRoutines,
            };
          }
        } catch {
          ytPlayables.logWarning();
        }
      }
    }
    cloudHydrated = true;
  })();

  return cloudHydratePromise;
}

/**
 * Immediately flushes pending cloud save data to YouTube Playables (e.g., onPause before eviction).
 */
export async function flushCloudSaveNow(): Promise<void> {
  if (!ytPlayables.isSdkPresent() || !cloudHydrated) return;
  if (!cloudDirty && !cloudSavePendingPayload && !cloudSaveInFlight) {
    // Still ensure latest snapshot is persisted on system pause if anything was hydrated
    return;
  }
  await flushCloudSaveString(buildCloudSaveString());
}

function parseSavedBest(raw: unknown): SavedBest | null {
  let obj: unknown = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object') return null;
  const rec = obj as Partial<SavedBest>;
  if (typeof rec.bestScore !== 'number' || !Number.isFinite(rec.bestScore) || rec.bestScore <= 0) {
    return null;
  }
  return {
    bestScore: Math.floor(rec.bestScore),
    bestGrade: typeof rec.bestGrade === 'string' ? rec.bestGrade : '-',
    bestMaxCombo:
      typeof rec.bestMaxCombo === 'number' && Number.isFinite(rec.bestMaxCombo)
        ? Math.max(0, Math.floor(rec.bestMaxCombo))
        : 0,
  };
}

export async function loadSavedTrackBests(): Promise<SavedTrackBests> {
  await hydrateCloudSave();
  const result: SavedTrackBests = {};
  try {
    let rawV2: unknown = cloudCache.trackBests ?? null;
    if (!rawV2 && !ytPlayables.isInPlayablesEnv()) {
      rawV2 = await loadLocalState<Record<string, unknown> | null>(TRACK_BESTS_KEY, null);
    }
    if (rawV2 && typeof rawV2 === 'object') {
      for (const [trackId, value] of Object.entries(rawV2 as Record<string, unknown>)) {
        const parsed = parseSavedBest(value);
        if (parsed) {
          result[trackId] = parsed;
        }
      }
    }
    // Hydrate legacy v1 best into winter_gala if not yet present
    if (!result.winter_gala && !ytPlayables.isInPlayablesEnv()) {
      const rawV1 = await loadLocalState<unknown>(BEST_SCORE_KEY, null);
      const parsedV1 = parseSavedBest(rawV1);
      if (parsedV1) {
        result.winter_gala = parsedV1;
      }
    }
  } catch {
    // Ignore parse/storage errors
  }
  cloudCache.trackBests = result;
  return result;
}

export async function saveTrackBests(bests: SavedTrackBests): Promise<void> {
  cloudCache.trackBests = bests;
  scheduleCloudSave();
  if (!ytPlayables.isInPlayablesEnv()) {
    try {
      await saveLocalState(TRACK_BESTS_KEY, bests);
    } catch {
      // Ignore transient storage errors.
    }
  }
}

export function createDefaultOutfitProgress(): SavedOutfitProgress {
  const defaultMetrics = { totalScore: 0, tracksCompleted: 0, bestMaxCombo: 0 };
  return {
    equippedOutfitId: DEFAULT_OUTFIT_ID,
    unlockedOutfitIds: computeUnlockedOutfits([], defaultMetrics, []),
    adUnlockedOutfitIds: [],
    totalScore: 0,
    tracksCompleted: 0,
    bestMaxCombo: 0,
  };
}

export async function loadOutfitProgress(
  trackBests: SavedTrackBests = {}
): Promise<SavedOutfitProgress> {
  await hydrateCloudSave();
  const fallback = createDefaultOutfitProgress();
  let raw: unknown = cloudCache.outfitProgress ?? null;
  if (!raw && !ytPlayables.isInPlayablesEnv()) {
    try {
      raw = await loadLocalState<unknown>(OUTFIT_PROGRESS_KEY, null);
      if (typeof raw === 'string') {
        raw = JSON.parse(raw);
      }
    } catch {
      raw = null;
    }
  }

  const rec = raw && typeof raw === 'object' ? (raw as Partial<SavedOutfitProgress>) : {};

  // Credit any legacy saved track records so returning players immediately unlock earned outfits
  let bestsTotalScore = 0;
  let bestsMaxCombo = 0;
  let bestsCompleted = 0;
  for (const best of Object.values(trackBests)) {
    if (best && best.bestScore > 0) {
      bestsCompleted += 1;
      bestsTotalScore += best.bestScore;
      bestsMaxCombo = Math.max(bestsMaxCombo, best.bestMaxCombo || 0);
    }
  }

  const totalScore = Math.max(
    Number.isFinite(rec.totalScore) ? Math.max(0, Math.floor(rec.totalScore!)) : 0,
    bestsTotalScore
  );
  const tracksCompleted = Math.max(
    Number.isFinite(rec.tracksCompleted) ? Math.max(0, Math.floor(rec.tracksCompleted!)) : 0,
    bestsCompleted
  );
  const bestMaxCombo = Math.max(
    Number.isFinite(rec.bestMaxCombo) ? Math.max(0, Math.floor(rec.bestMaxCombo!)) : 0,
    bestsMaxCombo
  );

  const savedUnlocked: OutfitId[] = Array.isArray(rec.unlockedOutfitIds)
    ? rec.unlockedOutfitIds.filter(
        (id): id is OutfitId => typeof id === 'string' && VALID_OUTFIT_IDS.has(id)
      )
    : [];

  const adUnlockedOutfitIds: OutfitId[] = Array.isArray(rec.adUnlockedOutfitIds)
    ? rec.adUnlockedOutfitIds.filter(
        (id): id is OutfitId => typeof id === 'string' && VALID_OUTFIT_IDS.has(id)
      )
    : [];

  const unlockedOutfitIds = computeUnlockedOutfits(
    savedUnlocked,
    {
      totalScore,
      tracksCompleted,
      bestMaxCombo,
    },
    adUnlockedOutfitIds
  );

  const requestedEquipped =
    typeof rec.equippedOutfitId === 'string' && VALID_OUTFIT_IDS.has(rec.equippedOutfitId)
      ? (rec.equippedOutfitId as OutfitId)
      : fallback.equippedOutfitId;

  const equippedOutfitId = unlockedOutfitIds.includes(requestedEquipped)
    ? requestedEquipped
    : DEFAULT_OUTFIT_ID;

  const normalized: SavedOutfitProgress = {
    equippedOutfitId,
    unlockedOutfitIds,
    adUnlockedOutfitIds,
    totalScore,
    tracksCompleted,
    bestMaxCombo,
  };
  cloudCache.outfitProgress = normalized;
  return normalized;
}

export async function saveOutfitProgress(progress: SavedOutfitProgress): Promise<void> {
  cloudCache.outfitProgress = progress;
  scheduleCloudSave();
  if (!ytPlayables.isInPlayablesEnv()) {
    try {
      await saveLocalState(OUTFIT_PROGRESS_KEY, progress);
    } catch {
      // Ignore transient storage errors.
    }
  }
}

export async function loadSavedAchievements(
  trackBests: SavedTrackBests = {},
  outfitProgress?: SavedOutfitProgress
): Promise<SavedAchievements> {
  await hydrateCloudSave();
  const fallback = createDefaultAchievements();
  let raw: unknown = cloudCache.achievements ?? null;
  if (!raw && !ytPlayables.isInPlayablesEnv()) {
    try {
      raw = await loadLocalState<unknown>(ACHIEVEMENTS_KEY, null);
      if (typeof raw === 'string') {
        raw = JSON.parse(raw);
      }
    } catch {
      raw = null;
    }
  }

  const rec = raw && typeof raw === 'object' ? (raw as Partial<SavedAchievements>) : {};
  const rawStats: Partial<AchievementStats> =
    rec.stats && typeof rec.stats === 'object' ? rec.stats : {};

  // Hydrate lifetime records from existing trackBests & outfitProgress for returning players
  const completedSet = new Set<string>(
    Array.isArray(rawStats.completedTrackIds)
      ? rawStats.completedTrackIds.filter((id): id is string => typeof id === 'string')
      : []
  );
  let bestSingleScore = Number.isFinite(rawStats.highestSingleScore)
    ? Math.max(0, Math.floor(rawStats.highestSingleScore!))
    : 0;
  let bestCombo = Number.isFinite(rawStats.highestCombo)
    ? Math.max(0, Math.floor(rawStats.highestCombo!))
    : 0;
  let sGradeCount = Number.isFinite(rawStats.sGradeCount)
    ? Math.max(0, Math.floor(rawStats.sGradeCount!))
    : 0;

  for (const [trackId, best] of Object.entries(trackBests)) {
    if (best && best.bestScore > 0) {
      completedSet.add(trackId);
      bestSingleScore = Math.max(bestSingleScore, best.bestScore);
      bestCombo = Math.max(bestCombo, best.bestMaxCombo || 0);
      if (best.bestGrade === 'S' && sGradeCount === 0) {
        sGradeCount = 1;
      }
    }
  }
  if (outfitProgress) {
    bestCombo = Math.max(bestCombo, outfitProgress.bestMaxCombo || 0);
  }

  const savedUnlocked: AchievementId[] = Array.isArray(rec.unlockedIds)
    ? rec.unlockedIds.filter(
        (id): id is AchievementId => typeof id === 'string' && VALID_ACHIEVEMENT_IDS.has(id)
      )
    : [];

  const hydrated: SavedAchievements = {
    unlockedIds: savedUnlocked,
    stats: {
      totalBeatsHit: Number.isFinite(rawStats.totalBeatsHit)
        ? Math.max(0, Math.floor(rawStats.totalBeatsHit!))
        : fallback.stats.totalBeatsHit,
      completedTrackIds: Array.from(completedSet),
      highestSingleScore: bestSingleScore,
      highestCombo: bestCombo,
      highestPerfectsInRun: Number.isFinite(rawStats.highestPerfectsInRun)
        ? Math.max(0, Math.floor(rawStats.highestPerfectsInRun!))
        : 0,
      sGradeCount,
    },
  };

  evaluateAchievements(hydrated);
  cloudCache.achievements = hydrated;
  return hydrated;
}

export async function saveAchievements(achievements: SavedAchievements): Promise<void> {
  cloudCache.achievements = achievements;
  scheduleCloudSave();
  if (!ytPlayables.isInPlayablesEnv()) {
    try {
      await saveLocalState(ACHIEVEMENTS_KEY, achievements);
    } catch {
      // Ignore transient storage errors.
    }
  }
}

export function createDefaultTourProgress(): SavedTourProgress {
  return {
    highestUnlockedLevel: 1,
    levelStars: {},
    levelBestScores: {},
  };
}

export function getTotalTourStars(progress: SavedTourProgress): number {
  let sum = 0;
  for (const val of Object.values(progress.levelStars)) {
    if (typeof val === 'number' && val > 0) {
      sum += Math.min(3, Math.floor(val));
    }
  }
  return sum;
}

export async function loadTourProgress(): Promise<SavedTourProgress> {
  await hydrateCloudSave();
  const fallback = createDefaultTourProgress();
  let raw: unknown = cloudCache.tourProgress ?? null;
  if (!raw && !ytPlayables.isInPlayablesEnv()) {
    try {
      raw = await loadLocalState<unknown>(TOUR_PROGRESS_KEY, null);
      if (typeof raw === 'string') {
        raw = JSON.parse(raw);
      }
    } catch {
      raw = null;
    }
  }

  if (!raw || typeof raw !== 'object') {
    cloudCache.tourProgress = fallback;
    return fallback;
  }
  const rec = raw as Partial<SavedTourProgress>;

  const highestUnlockedLevel = Number.isFinite(rec.highestUnlockedLevel)
    ? Math.max(1, Math.min(55, Math.floor(rec.highestUnlockedLevel!)))
    : 1;

  const levelStars: Record<number, number> = {};
  if (rec.levelStars && typeof rec.levelStars === 'object') {
    for (const [k, v] of Object.entries(rec.levelStars)) {
      const lv = Number.parseInt(k, 10);
      if (Number.isFinite(lv) && lv >= 1 && lv <= 55 && typeof v === 'number' && v >= 1) {
        levelStars[lv] = Math.min(3, Math.floor(v));
      }
    }
  }

  const levelBestScores: Record<number, number> = {};
  if (rec.levelBestScores && typeof rec.levelBestScores === 'object') {
    for (const [k, v] of Object.entries(rec.levelBestScores)) {
      const lv = Number.parseInt(k, 10);
      if (Number.isFinite(lv) && lv >= 1 && lv <= 55 && typeof v === 'number' && v > 0) {
        levelBestScores[lv] = Math.floor(v);
      }
    }
  }

  const normalized: SavedTourProgress = {
    highestUnlockedLevel,
    levelStars,
    levelBestScores,
  };
  cloudCache.tourProgress = normalized;
  return normalized;
}

export async function saveTourProgress(progress: SavedTourProgress): Promise<void> {
  cloudCache.tourProgress = progress;
  scheduleCloudSave();
  if (!ytPlayables.isInPlayablesEnv()) {
    try {
      await saveLocalState(TOUR_PROGRESS_KEY, progress);
    } catch {
      // Ignore transient storage errors.
    }
  }
}

function sanitizeRoutineMarker(raw: unknown, idx: number): CustomRoutineMarker | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<CustomRoutineMarker>;
  if (typeof r.beat !== 'number' || !Number.isFinite(r.beat) || r.beat < 0.25) return null;
  const kind: 'tap' | 'hold' = r.kind === 'hold' ? 'hold' : 'tap';
  const flourish: BeatFlourishType =
    kind === 'hold'
      ? 'spin'
      : typeof r.flourish === 'string' && VALID_FLOURISHES.has(r.flourish)
      ? (r.flourish as BeatFlourishType)
      : 'glide';
  const marker: CustomRoutineMarker = {
    id:
      typeof r.id === 'string' && r.id.length > 0
        ? r.id.slice(0, 32)
        : `m_${idx}_${Math.round(r.beat * 100)}`,
    beat: Math.round(r.beat * 100) / 100,
    kind,
    flourish,
  };
  if (kind === 'hold') {
    const dur =
      typeof r.durationBeats === 'number' && Number.isFinite(r.durationBeats)
        ? Math.max(0.5, Math.min(6.0, Math.round(r.durationBeats * 100) / 100))
        : 1.5;
    marker.durationBeats = dur;
  }
  return marker;
}

export async function loadCustomRoutines(): Promise<SavedCustomRoutinesMap> {
  await hydrateCloudSave();
  const result: SavedCustomRoutinesMap = {};
  try {
    let raw: unknown = cloudCache.customRoutines ?? null;
    if (!raw && !ytPlayables.isInPlayablesEnv()) {
      raw = await loadLocalState<unknown>(CUSTOM_ROUTINES_KEY, null);
      if (typeof raw === 'string') {
        raw = JSON.parse(raw);
      }
    }
    if (!raw || typeof raw !== 'object') return result;

    for (const [key, entry] of Object.entries(raw as Record<string, unknown>)) {
      if (!key || !entry || typeof entry !== 'object') continue;
      const rec = entry as Partial<SavedCustomRoutine>;
      if (!Array.isArray(rec.markers)) continue;
      const sanitized: CustomRoutineMarker[] = [];
      for (let i = 0; i < Math.min(300, rec.markers.length); i++) {
        const m = sanitizeRoutineMarker(rec.markers[i], i);
        if (m) sanitized.push(m);
      }
      sanitized.sort((a, b) => a.beat - b.beat);
      if (sanitized.length > 0) {
        result[key] = {
          key,
          markers: sanitized,
          updatedAt: Number.isFinite(rec.updatedAt) ? Number(rec.updatedAt) : Date.now(),
        };
      }
    }
  } catch {
    // Ignore parse/storage errors
  }
  cloudCache.customRoutines = result;
  return result;
}

export async function saveCustomRoutines(routines: SavedCustomRoutinesMap): Promise<void> {
  const payload: SavedCustomRoutinesMap = {};
  try {
    // Keep at most 12 most recently updated routines to stay comfortably within host storage quota
    const entries = Object.values(routines)
      .filter((r) => r && Array.isArray(r.markers) && r.markers.length > 0)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, 12);

    for (const entry of entries) {
      payload[entry.key] = {
        key: entry.key,
        markers: entry.markers.slice(0, 300),
        updatedAt: entry.updatedAt || Date.now(),
      };
    }
  } catch {
    // Ignore sanitization errors
  }
  cloudCache.customRoutines = payload;
  scheduleCloudSave();
  if (!ytPlayables.isInPlayablesEnv()) {
    try {
      await saveLocalState(CUSTOM_ROUTINES_KEY, payload);
    } catch {
      // Ignore transient storage errors.
    }
  }
}

export function getOverallBestScore(
  trackBests: SavedTrackBests,
  tourProgress: SavedTourProgress,
  achievements: SavedAchievements
): number {
  let best = Number.isFinite(achievements.stats.highestSingleScore)
    ? Math.max(0, Math.floor(achievements.stats.highestSingleScore))
    : 0;
  for (const rec of Object.values(trackBests)) {
    if (rec && Number.isFinite(rec.bestScore)) {
      best = Math.max(best, Math.floor(rec.bestScore));
    }
  }
  for (const sc of Object.values(tourProgress.levelBestScores)) {
    if (typeof sc === 'number' && Number.isFinite(sc)) {
      best = Math.max(best, Math.floor(sc));
    }
  }
  return Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, best));
}

export function isCoarsePointer(): boolean {
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

export function triggerHaptic(ms = 12): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const ua = (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } })
        .userActivation;
      if (ua && !ua.hasBeenActive) return;
      navigator.vibrate(ms);
    }
  } catch {
    // Unsupported on iOS / desktop
  }
}
