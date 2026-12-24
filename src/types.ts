export type GameScreen = 'title' | 'playing' | 'gameover';

export type JudgementType = 'PERFECT' | 'GREAT' | 'GOOD' | 'MISS';

export type BeatFlourishType = 'glide' | 'spin' | 'leap';

export type SkaterFlourishState =
  | 'none'
  | BeatFlourishType
  | 'stumble'
  | 'freestyle_spin'
  | 'aerial_jump';

export type HoldNoteState = 'pending' | 'active' | 'completed' | 'broken';

export interface BeatNote {
  id: number;
  beat: number;
  time: number; // exact time in seconds
  type: BeatFlourishType;
  section: string;
  judged: boolean;
  judgement?: JudgementType;
  hitDelta?: number;
  /** Non-zero for sustained freestyle spin hold notes */
  durationBeats?: number;
  endBeat?: number;
  endTime?: number;
  holdState?: HoldNoteState;
  holdProgress?: number; // 0..1
}

export interface JudgementCounts {
  PERFECT: number;
  GREAT: number;
  GOOD: number;
  MISS: number;
}

export interface RoutineStats {
  score: number;
  combo: number;
  maxCombo: number;
  multiplier: number;
  speedMultiplier: number;
  speedStreak: number;
  energy: number; // 0..1 visual energy level
  accuracy: number; // 0..100
  counts: JudgementCounts;
  totalNotes: number;
  judgedNotes: number;
  grade: 'S' | 'A' | 'B' | 'C';
}

export interface SkaterPose {
  x: number; // normalized rink coords [-1, 1]
  y: number; // normalized rink coords [-1, 1]
  angle: number; // radians
  speed: number;
}

export interface CustomRoutineMarker {
  id: string;
  beat: number;
  kind: 'tap' | 'hold';
  flourish?: BeatFlourishType;
  durationBeats?: number;
}

export interface SavedCustomRoutine {
  key: string;
  markers: CustomRoutineMarker[];
  updatedAt: number;
}

export type SavedCustomRoutinesMap = Record<string, SavedCustomRoutine>;

export type WeatherState = 'calm' | 'snow_flurry' | 'aurora_sweep' | 'aurora_flurry';

export type GraphicsQuality = 'ultra' | 'high';

export type ResolvedSoundtrackStyle =
  | 'classic_winter'
  | 'majestic_orchestral'
  | 'aurora_electronic';

export type SoundtrackThemeId = 'auto' | ResolvedSoundtrackStyle;

export type PhotoFilterPreset =
  | 'crisp_ice'
  | 'golden_hour'
  | 'aurora_neon'
  | 'aurora_noir'
  | 'pastel_dream'
  | 'frost_film';

export interface PhotoModeSettings {
  filter: PhotoFilterPreset;
  exposure: number;
  keyLight: number;
  rimLight: number;
  spotlight: number;
  bloom: number;
  vignette: number;
  fov: number;
}

export type SlowMoReason = 'none' | 'quad_jump' | 'flawless_finish';

export type DuelOutcome = 'WIN' | 'LOSE' | 'TIE';

export interface DuelSummary {
  rivalName: string;
  playerScore: number;
  rivalScore: number;
  rivalAccuracy: number;
  rivalMaxCombo: number;
  rivalGrade: 'S' | 'A' | 'B' | 'C';
  outcome: DuelOutcome;
  margin: number;
}

export interface GameStateSnapshot {
  screen: GameScreen;
  trackId: string;
  trackTitle: string;
  isBonusTrack: boolean;
  isChallengeStage: boolean;
  challengeIcePattern: string | null;
  isCustomTrack: boolean;
  isTourTrack: boolean;
  tourLevel: number | null;
  tourChapterName: string | null;
  highestUnlockedLevel: number;
  totalTourStars: number;
  difficulty: string;
  bpm: number;
  soundtrackTheme: SoundtrackThemeId;
  activeSoundtrackStyle: ResolvedSoundtrackStyle;
  outfitId: string;
  unlockedOutfits: string[];
  outfitMenuOpen: boolean;
  trophyRoomOpen: boolean;
  customTunesOpen: boolean;
  routineEditorOpen: boolean;
  unlockedAchievements: string[];
  totalBeatsHit: number;
  comboTier: number;
  score: number;
  lives: number;
  combo: number;
  maxCombo: number;
  multiplier: number;
  speedMultiplier: number;
  accuracy: number;
  songTime: number;
  songDuration: number;
  currentBeat: number;
  counts: JudgementCounts;
  grade: string;
  cameraMode: 'chase' | 'broadcast';
  cameraSwoopActive: boolean;
  cameraSwoopStyle: string;
  cameraFov: number;
  slowMoActive: boolean;
  slowMoReason: SlowMoReason;
  photoModeActive: boolean;
  photoFilter: PhotoFilterPreset;
  photoUiHidden: boolean;
  photoVignette: number;
  photoSpotlight: number;
  graphicsQuality: GraphicsQuality;
  arenaThemeId: string;
  weatherState: WeatherState;
  weatherIntensity: number;
  rivalDuelEnabled: boolean;
  rivalScore: number;
  rivalCombo: number;
  rivalAccuracy: number;
  rivalLead: number;
  rivalOutcome: DuelOutcome | null;
  inPlayablesEnv: boolean;
  language: string;
  player: {
    x: number;
    y: number;
    angle: number;
    flourish: string;
    isHoldingSpin: boolean;
    holdProgress: number;
  };
}

export interface GameHandle {
  state: GameStateSnapshot;
  sim(seconds: number): void;
  pause(): void;
  resume(): void;
  triggerTap(): void;
  triggerHoldStart(): void;
  triggerHoldRelease(): void;
  toggleCameraMode(): void;
  toggleGraphicsQuality(quality?: GraphicsQuality): GraphicsQuality;
  toggleRivalDuel(enabled?: boolean): boolean;
  setSoundtrackTheme(theme: SoundtrackThemeId): SoundtrackThemeId;
  enterPhotoMode(): void;
  exitPhotoMode(): void;
  setPhotoFilter(preset: PhotoFilterPreset): void;
  triggerSlowMoReplay(reason?: 'quad_jump' | 'flawless_finish'): void;
  startRoutine(): void;
  selectTrack(trackId: string): void;
  selectTourLevel(levelNum: number): boolean;
  selectTourChapter(chapterIndex: number): void;
  selectOutfit(outfitId: string): boolean;
  openOutfitMenu(): void;
  closeOutfitMenu(): void;
  openTrophyRoom(): void;
  closeTrophyRoom(): void;
  openCustomTunes(): void;
  closeCustomTunes(): void;
  openRoutineEditor(): void;
  closeRoutineEditor(): void;
}

declare global {
  interface Window {
    game?: GameHandle;
  }
}
