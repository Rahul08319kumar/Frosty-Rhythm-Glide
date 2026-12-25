import {
  ACHIEVEMENTS,
  formatAchievementProgress,
  type AchievementDefinition,
  type AchievementIconType,
  type SavedAchievements,
} from '../rhythm/Achievements';
import {
  formatOutfitUnlockProgress,
  OUTFITS,
  type OutfitDefinition,
  type OutfitId,
} from '../rhythm/Outfits';
import {
  BONUS_TRACKS,
  CHALLENGE_TRACKS,
  CLASSIC_TRACKS,
  getTrackDurationSeconds,
  STANDARD_BONUS_TRACKS,
  type TrackDefinition,
  type TrackId,
} from '../rhythm/Tracks';
import {
  getChapterLevels,
  LEVELS_PER_CHAPTER,
  TOTAL_TOUR_LEVELS,
  TOUR_CHAPTERS,
} from '../rhythm/TourLevels';
import {
  getTotalTourStars,
  isCoarsePointer,
  type SavedOutfitProgress,
  type SavedTourProgress,
  type SavedTrackBests,
} from '../platform';
import type {
  DuelSummary,
  GraphicsQuality,
  JudgementType,
  RoutineStats,
  SoundtrackThemeId,
  WeatherState,
} from '../types';
import { ytPlayables } from '../ytPlayables';

export interface GameUICallbacks {
  onSelectTrack: (trackId: TrackId) => void;
  onStartRoutine: () => void;
  onOpenCustomTunes: () => void;
  onOpenOutfits: () => void;
  onCloseOutfits: () => void;
  onSelectOutfit: (outfitId: OutfitId) => void;
  onRewardedOutfitUnlock: () => void;
  onOpenTrophies: () => void;
  onCloseTrophies: () => void;
  onToggleMute: () => boolean;
  onTogglePause: () => void;
  onRestartRoutine: () => void;
  onReturnToTitle: () => void;
  onResultsReplay: () => void;
  onResultsReturnToTitle: () => void;
  onSwitchStageTab: (tab: 'tour' | 'classic' | 'bonus') => void;
  onSelectTourChapter: (chapterIndex: number) => void;
  onSelectTourLevel: (levelNum: number) => void;
  onNextTourLevel: () => void;
  onRewardedEncoreBonus: () => void;
  onToggleRivalDuel: () => void;
  onToggleGraphicsQuality: () => void;
  onCycleSoundtrackTheme: () => void;
  onOpenPhotoMode: () => void;
}

const STYLE_ID = 'frg3d-ui-styles';

function getBadgeSvg(icon: AchievementIconType, accentHex: string, unlocked: boolean): string {
  const fg = unlocked ? '#ffffff' : '#6c8bb0';
  const sub = unlocked ? accentHex : '#486588';
  switch (icon) {
    case 'skate':
      return `<svg viewBox="0 0 36 36" width="28" height="28"><rect x="9" y="7" width="11" height="12" rx="3" fill="${fg}"/><rect x="9" y="15" width="17" height="7" rx="3" fill="${fg}"/><path d="M6 26 L26 26 L30 22" fill="none" stroke="${sub}" stroke-width="2.6" stroke-linecap="round"/></svg>`;
    case 'spark':
      return `<svg viewBox="0 0 36 36" width="28" height="28"><path d="M18 4 L21.5 14.5 L32 18 L21.5 21.5 L18 32 L14.5 21.5 L4 18 L14.5 14.5 Z" fill="${fg}"/><circle cx="18" cy="18" r="3.4" fill="${sub}"/></svg>`;
    case 'diamond':
      return `<svg viewBox="0 0 36 36" width="28" height="28"><polygon points="18,4 30,18 18,32 6,18" fill="${fg}" stroke="${sub}" stroke-width="2"/><line x1="7" y1="18" x2="29" y2="18" stroke="${sub}" stroke-width="1.8"/></svg>`;
    case 'aurora':
      return `<svg viewBox="0 0 36 36" width="28" height="28"><path d="M5 23 L14 11 L22 20 L31 9" fill="none" stroke="${sub}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M7 27 L16 16 L23 24 L30 14" fill="none" stroke="${fg}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    case 'star':
      return `<svg viewBox="0 0 36 36" width="28" height="28"><polygon points="18,4 22.2,12.8 32,14.1 24.8,20.9 26.6,30.6 18,25.9 9.4,30.6 11.2,20.9 4,14.1 13.8,12.8" fill="${fg}" stroke="${sub}" stroke-width="1.5"/></svg>`;
    case 'trophy':
      return `<svg viewBox="0 0 36 36" width="28" height="28"><rect x="10" y="6" width="16" height="13" rx="4" fill="${fg}"/><rect x="15.5" y="18" width="5" height="8" fill="${fg}"/><rect x="10" y="25" width="16" height="4" rx="2" fill="${fg}"/><circle cx="8" cy="12" r="3.5" fill="none" stroke="${sub}" stroke-width="2.2"/><circle cx="28" cy="12" r="3.5" fill="none" stroke="${sub}" stroke-width="2.2"/></svg>`;
    case 'medal':
      return `<svg viewBox="0 0 36 36" width="28" height="28"><polygon points="10,4 16,15 8,15" fill="${sub}"/><polygon points="26,4 20,15 28,15" fill="${sub}"/><circle cx="18" cy="21" r="9.5" fill="${fg}" stroke="${sub}" stroke-width="2.2"/></svg>`;
    case 'snowflake':
      return `<svg viewBox="0 0 36 36" width="28" height="28"><g stroke="${fg}" stroke-width="2.4" stroke-linecap="round"><line x1="18" y1="5" x2="18" y2="31"/><line x1="6.7" y1="11.5" x2="29.3" y2="24.5"/><line x1="29.3" y1="11.5" x2="6.7" y2="24.5"/></g><circle cx="18" cy="18" r="4" fill="${sub}"/></svg>`;
    case 'crown':
      return `<svg viewBox="0 0 36 36" width="28" height="28"><polygon points="6,26 5,12 13,18 18,8 23,18 31,12 30,26" fill="${fg}"/><circle cx="18" cy="8" r="2.5" fill="${sub}"/></svg>`;
    case 'note':
      return `<svg viewBox="0 0 36 36" width="28" height="28"><ellipse cx="12" cy="25" rx="4.5" ry="3.2" fill="${fg}"/><ellipse cx="24" cy="23" rx="4.5" ry="3.2" fill="${fg}"/><path d="M15.5 24 L15.5 9 L27.5 6.5 L27.5 22" fill="none" stroke="${fg}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
}

export class GameUIOverlay {
  private cb: GameUICallbacks;
  private root: HTMLDivElement;

  // Persistent top-right photo + pause + mute controls
  private topRightControls!: HTMLDivElement;
  private photoBtn!: HTMLButtonElement;
  private pauseBtn!: HTMLButtonElement;
  private muteBtn!: HTMLButtonElement;

  // Slow-motion replay cinema overlay
  private slowMoOverlay!: HTMLDivElement;
  private slowMoTitleEl!: HTMLDivElement;
  private slowMoSubEl!: HTMLDivElement;

  // Gameplay HUD
  private hudLayer!: HTMLDivElement;
  private hudScoreVal!: HTMLDivElement;
  private hudAccVal!: HTMLDivElement;
  private hudSectionVal!: HTMLDivElement;
  private hudProgFill!: HTMLDivElement;
  private hudComboVal!: HTMLDivElement;
  private hudMultVal!: HTMLDivElement;
  private hudSpeedPill!: HTMLDivElement;
  private hudEnergyFill!: HTMLDivElement;
  private hudBeatDot!: HTMLDivElement;
  private hudSpinMeter!: HTMLDivElement;
  private hudSpinLabel!: HTMLDivElement;
  private hudSpinFill!: HTMLDivElement;
  private hudDuelBar!: HTMLDivElement;
  private hudDuelYouScore!: HTMLSpanElement;
  private hudDuelRivalScore!: HTMLSpanElement;
  private hudDuelLeadBadge!: HTMLSpanElement;
  private hudDuelYouFill!: HTMLDivElement;
  private popupLayer!: HTMLDivElement;

  // Title Screen
  private titleBackdrop!: HTMLDivElement;
  private tabTourBtn!: HTMLButtonElement;
  private tabClassicBtn!: HTMLButtonElement;
  private tabBonusBtn!: HTMLButtonElement;
  private tabCustomBtn!: HTMLButtonElement;
  private tourHeaderEl!: HTMLDivElement;
  private chapterBar!: HTMLDivElement;
  private tourDiffStrip!: HTMLDivElement;
  private tourDiffRow!: HTMLDivElement;
  private tourDiffFill!: HTMLDivElement;
  private trackGrid!: HTMLDivElement;
  private trackDetailEl!: HTMLDivElement;
  private trackBestEl!: HTMLDivElement;
  private duelToggleBtn!: HTMLButtonElement;
  private gfxToggleBtn!: HTMLButtonElement;
  private soundtrackToggleBtn!: HTMLButtonElement;
  private startBtn!: HTMLButtonElement;
  private outfitsBtn!: HTMLButtonElement;
  private trophiesBtn!: HTMLButtonElement;

  // Modals
  private outfitBackdrop!: HTMLDivElement;
  private outfitSubEl!: HTMLDivElement;
  private outfitGrid!: HTMLDivElement;
  private outfitRewardBtn!: HTMLButtonElement;
  private outfitAdNoticeEl!: HTMLDivElement;

  private trophyBackdrop!: HTMLDivElement;
  private trophySubEl!: HTMLDivElement;
  private trophyGrid!: HTMLDivElement;

  private pauseBackdrop!: HTMLDivElement;
  private pauseGfxBtn!: HTMLButtonElement;

  private resultsBackdrop!: HTMLDivElement;
  private resultsTrackEl!: HTMLDivElement;
  private resultsStarsEl!: HTMLDivElement;
  private resultsDuelBox!: HTMLDivElement;
  private resultsGradeEl!: HTMLDivElement;
  private resultsScoreEl!: HTMLDivElement;
  private resultsNewBestEl!: HTMLDivElement;
  private resultsMetaEl!: HTMLDivElement;
  private resultsBreakEl!: HTMLDivElement;
  private resultsUnlockEl!: HTMLDivElement;
  private encoreBonusBtn!: HTMLButtonElement;
  private resultsAdNoticeEl!: HTMLDivElement;
  private nextLevelBtn!: HTMLButtonElement;

  // Achievement Toast
  private toastEl!: HTMLDivElement;
  private toastIconEl!: HTMLDivElement;
  private toastTitleEl!: HTMLDivElement;
  private toastQueue: AchievementDefinition[] = [];
  private toastActive = false;

  private popupStagger = 0;

  constructor(callbacks: GameUICallbacks) {
    this.cb = callbacks;
    this.ensureStyles();

    this.root = document.createElement('div');
    this.root.className = 'frg-root';
    document.body.appendChild(this.root);

    this.buildHud();
    this.buildTopRightControls();
    this.buildTitleScreen();
    this.buildOutfitModal();
    this.buildTrophyModal();
    this.buildPauseModal();
    this.buildResultsModal();
    this.buildToast();
  }

  private ensureStyles(): void {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .frg-root {
        position: fixed;
        inset: 0;
        z-index: 20;
        pointer-events: none;
        font-family: 'Varela Round', sans-serif;
        color: #eef8ff;
        overflow: hidden;
      }
      .frg-interactive {
        pointer-events: auto;
      }

      /* Top-right persistent controls */
      .frg-top-controls {
        position: fixed;
        top: max(12px, env(safe-area-inset-top));
        right: max(12px, env(safe-area-inset-right));
        z-index: 45;
        display: flex;
        gap: 8px;
        pointer-events: auto;
      }
      .frg-ctrl-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 40px;
        min-width: 44px;
        padding: 0 13px;
        border-radius: 12px;
        border: 1.5px solid rgba(124, 232, 255, 0.65);
        background: rgba(8, 24, 48, 0.86);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        color: #eaf8ff;
        font-family: 'Varela Round', sans-serif;
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 0.6px;
        cursor: pointer;
        transition: transform 0.12s ease, background 0.12s ease, border-color 0.12s ease;
      }
      .frg-ctrl-btn:hover {
        background: rgba(20, 52, 96, 0.94);
        border-color: #ffd97d;
      }
      .frg-ctrl-btn.muted {
        border-color: rgba(255, 123, 156, 0.8);
        background: rgba(45, 22, 42, 0.88);
        color: #ff9cb5;
      }

      /* Gameplay HUD */
      .frg-hud {
        position: fixed;
        inset: 0;
        padding: max(12px, env(safe-area-inset-top)) max(14px, env(safe-area-inset-right)) max(14px, env(safe-area-inset-bottom)) max(14px, env(safe-area-inset-left));
        display: none;
        pointer-events: none;
      }
      .frg-hud.visible {
        display: block;
      }
      .frg-plate {
        background: rgba(7, 20, 42, 0.78);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        border: 1.5px solid rgba(116, 214, 255, 0.48);
        border-radius: 14px;
        box-shadow: 0 6px 22px rgba(0, 10, 28, 0.48);
      }
      .frg-score-plate {
        position: absolute;
        top: max(12px, env(safe-area-inset-top));
        left: max(14px, env(safe-area-inset-left));
        padding: 7px 14px 8px;
        min-width: 148px;
      }
      .frg-hud-label {
        font-size: 11px;
        letter-spacing: 1.4px;
        color: #9edcff;
        text-transform: uppercase;
      }
      .frg-score-val {
        font-family: 'Lilita One', sans-serif;
        font-size: 27px;
        line-height: 1.05;
        color: #ffffff;
        text-shadow: 0 2px 6px rgba(4, 16, 36, 0.9);
      }
      .frg-acc-val {
        font-size: 12px;
        color: #d6f3ff;
        margin-top: 1px;
      }
      .frg-progress-plate {
        position: absolute;
        top: max(12px, env(safe-area-inset-top));
        left: calc(50% - 62px);
        transform: translateX(-50%);
        width: min(260px, calc(100vw - 540px));
        min-width: 140px;
        padding: 8px 14px 10px;
        text-align: center;
      }
      .frg-section-val {
        font-size: 12px;
        font-weight: 700;
        letter-spacing: 1.1px;
        color: #eaf8ff;
        margin-bottom: 6px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .frg-prog-track {
        height: 7px;
        background: rgba(18, 46, 86, 0.9);
        border-radius: 999px;
        overflow: hidden;
      }
      .frg-prog-fill {
        height: 100%;
        width: 0%;
        background: linear-gradient(90deg, #66dbff 0%, #ffe082 100%);
        border-radius: 999px;
      }
      .frg-combo-plate {
        position: absolute;
        top: max(12px, env(safe-area-inset-top));
        right: calc(max(12px, env(safe-area-inset-right)) + 252px);
        padding: 7px 14px 8px;
        min-width: 118px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .frg-mult-val {
        font-family: 'Lilita One', sans-serif;
        font-size: 20px;
        color: #ffd97d;
        text-shadow: 0 2px 5px rgba(8, 18, 36, 0.85);
      }
      .frg-combo-right {
        text-align: right;
      }
      .frg-combo-val {
        font-family: 'Lilita One', sans-serif;
        font-size: 28px;
        line-height: 1.0;
        color: #ffffff;
        text-shadow: 0 2px 6px rgba(4, 16, 36, 0.9);
      }
      .frg-energy-wrap {
        position: absolute;
        bottom: max(12px, env(safe-area-inset-bottom));
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        padding: 6px 14px 8px;
        border-radius: 14px;
        background: rgba(7, 20, 42, 0.76);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        border: 1px solid rgba(116, 214, 255, 0.4);
      }
      .frg-energy-row {
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .frg-energy-track {
        width: min(300px, 58vw);
        height: 10px;
        padding: 2px;
        border-radius: 999px;
        background: rgba(8, 22, 44, 0.82);
        border: 1px solid rgba(116, 214, 255, 0.5);
      }
      .frg-energy-fill {
        height: 100%;
        width: 15%;
        border-radius: 999px;
        background: linear-gradient(90deg, #62dbff 0%, #8ff8d4 100%);
        transition: width 0.08s linear;
      }
      .frg-energy-fill.high {
        background: linear-gradient(90deg, #ffd24d 0%, #fff2a6 100%);
        box-shadow: 0 0 12px rgba(255, 217, 125, 0.75);
      }
      .frg-beat-dot {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: #ffd97d;
        box-shadow: 0 0 10px rgba(255, 217, 125, 0.9);
        transform: scale(1);
      }

      /* Floating popups & streak banners */
      .frg-popup-layer {
        position: fixed;
        inset: 0;
        pointer-events: none;
        overflow: hidden;
        z-index: 25;
      }
      .frg-judge-pop {
        position: absolute;
        transform: translate(-50%, -50%) scale(0.5);
        font-family: 'Lilita One', sans-serif;
        letter-spacing: 0.8px;
        white-space: nowrap;
        text-shadow: 0 3px 0 #0a1e3c, 0 0 14px rgba(10, 28, 56, 0.9);
        animation: frgJudgeAnim 0.65s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      @keyframes frgJudgeAnim {
        0% { opacity: 0.15; transform: translate(-50%, -40%) scale(0.5); }
        20% { opacity: 1; transform: translate(-50%, -65%) scale(1.14); }
        55% { opacity: 1; transform: translate(-50%, -85%) scale(1.02); }
        100% { opacity: 0; transform: translate(-50%, -135%) scale(0.92); }
      }
      .frg-streak-banner {
        position: fixed;
        left: 50%;
        bottom: max(58px, calc(env(safe-area-inset-bottom) + 48px));
        transform: translateX(-50%);
        font-family: 'Lilita One', sans-serif;
        font-size: clamp(22px, 4vw, 32px);
        letter-spacing: 1.4px;
        text-shadow: 0 4px 0 #081936, 0 0 22px rgba(124, 232, 255, 0.75);
        animation: frgStreakAnim 1.15s ease-out forwards;
      }
      @keyframes frgStreakAnim {
        0% { opacity: 0; transform: translate(-50%, 16px) scale(0.6); }
        18% { opacity: 1; transform: translate(-50%, 0) scale(1.08); }
        70% { opacity: 1; transform: translate(-50%, -6px) scale(1.02); }
        100% { opacity: 0; transform: translate(-50%, -28px) scale(0.95); }
      }
      .frg-spin-meter {
        position: absolute;
        bottom: max(68px, calc(env(safe-area-inset-bottom) + 64px));
        left: 50%;
        transform: translateX(-50%);
        display: none;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        padding: 6px 16px 8px;
        border-radius: 999px;
        background: rgba(16, 12, 42, 0.84);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        border: 1.5px solid rgba(255, 217, 125, 0.85);
        box-shadow: 0 0 20px rgba(255, 130, 230, 0.42);
      }
      .frg-spin-meter.visible {
        display: flex;
      }
      .frg-spin-label {
        font-family: 'Lilita One', sans-serif;
        font-size: 13px;
        letter-spacing: 1.2px;
        color: #ffe98a;
        text-shadow: 0 2px 6px rgba(8, 12, 32, 0.9);
      }
      .frg-spin-track {
        width: min(210px, 48vw);
        height: 8px;
        border-radius: 999px;
        background: rgba(25, 22, 60, 0.9);
        overflow: hidden;
        border: 1px solid rgba(255, 217, 125, 0.55);
      }
      .frg-spin-fill {
        height: 100%;
        width: 0%;
        border-radius: 999px;
        background: linear-gradient(90deg, #ff7de8 0%, #ffe680 65%, #8ef6ff 100%);
        box-shadow: 0 0 12px rgba(255, 217, 125, 0.8);
      }
      .frg-freestyle-pop {
        position: absolute;
        transform: translate(-50%, -50%) scale(0.55);
        font-family: 'Lilita One', sans-serif;
        letter-spacing: 1px;
        white-space: nowrap;
        text-align: center;
        text-shadow: 0 3px 0 #091836, 0 0 18px rgba(255, 210, 120, 0.85);
        animation: frgFreestyleAnim 0.95s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      @keyframes frgFreestyleAnim {
        0% { opacity: 0.1; transform: translate(-50%, -25%) scale(0.55); }
        18% { opacity: 1; transform: translate(-50%, -68%) scale(1.16); }
        68% { opacity: 1; transform: translate(-50%, -95%) scale(1.03); }
        100% { opacity: 0; transform: translate(-50%, -148%) scale(0.92); }
      }

      /* Backdrop & Glass Frost Cards */
      .frg-modal-backdrop {
        position: fixed;
        inset: 0;
        z-index: 35;
        display: none;
        align-items: center;
        justify-content: center;
        padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
        background: rgba(5, 14, 30, 0.34);
        pointer-events: auto;
      }
      .frg-modal-backdrop.visible {
        display: flex;
      }
      .frg-card {
        width: min(94vw, 650px);
        max-height: calc(100dvh - 24px);
        overflow-y: auto;
        background: linear-gradient(180deg, rgba(10, 28, 58, 0.86) 0%, rgba(6, 18, 40, 0.92) 100%);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        border: 2px solid rgba(138, 236, 255, 0.74);
        border-radius: 26px;
        box-shadow: 0 24px 64px rgba(0, 8, 26, 0.72), 0 0 32px rgba(102, 218, 255, 0.16), inset 0 1.5px 0 rgba(255, 255, 255, 0.28);
        padding: 18px 22px 20px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 11px;
        text-align: center;
      }
      .frg-title {
        font-family: 'Lilita One', sans-serif;
        font-size: clamp(28px, 5vw, 44px);
        letter-spacing: 1.5px;
        line-height: 1.02;
        background: linear-gradient(180deg, #ffffff 15%, #c8f3ff 82%, #9ee4ff 100%);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        filter: drop-shadow(0 4px 0 #0a254d) drop-shadow(0 0 22px rgba(124, 232, 255, 0.48));
      }
      .frg-subtitle {
        font-size: 13px;
        color: #c2ebff;
        letter-spacing: 0.45px;
      }
      .frg-tabs {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 7px;
        width: 100%;
      }
      .frg-tab-btn {
        min-height: 38px;
        padding: 6px 8px;
        border-radius: 999px;
        border: 1.5px solid rgba(90, 178, 240, 0.45);
        background: rgba(9, 25, 50, 0.78);
        color: #a4d0ef;
        font-family: 'Lilita One', sans-serif;
        font-size: 13px;
        letter-spacing: 0.7px;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .frg-tab-btn.active {
        background: linear-gradient(180deg, #1f5ca6 0%, #13396c 100%);
        border-color: #ffd97d;
        color: #ffea9c;
        box-shadow: 0 0 16px rgba(255, 217, 125, 0.34);
      }
      .frg-tab-btn.custom {
        border-color: rgba(255, 217, 125, 0.65);
        color: #ffe494;
      }
      .frg-tour-header {
        display: none;
        width: 100%;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 12px;
        color: #cbeeff;
        padding: 0 4px;
      }
      .frg-tour-header.visible {
        display: flex;
      }
      .frg-tour-stars-pill {
        font-family: 'Lilita One', sans-serif;
        font-size: 13px;
        color: #ffe082;
        background: rgba(255, 217, 125, 0.14);
        border: 1px solid rgba(255, 217, 125, 0.55);
        padding: 2px 10px;
        border-radius: 999px;
        white-space: nowrap;
      }
      .frg-chapter-bar {
        display: none;
        grid-template-columns: repeat(5, minmax(0, 1fr));
        gap: 5px;
        width: 100%;
      }
      .frg-chapter-bar.visible {
        display: grid;
      }
      .frg-chapter-btn {
        min-height: 40px;
        padding: 4px 4px;
        border-radius: 11px;
        border: 1.5px solid rgba(92, 178, 240, 0.36);
        background: rgba(8, 22, 46, 0.82);
        color: #9ecae8;
        font-family: 'Varela Round', sans-serif;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        line-height: 1.15;
        transition: all 0.12s ease;
      }
      .frg-chapter-btn.active {
        background: linear-gradient(180deg, rgba(28, 72, 132, 0.96) 0%, rgba(18, 46, 88, 0.96) 100%);
        border-color: #ffd97d;
        color: #ffffff;
        box-shadow: 0 0 14px rgba(124, 232, 255, 0.28);
      }
      .frg-chapter-range {
        font-size: 9.5px;
        color: #8cc4e8;
        opacity: 0.92;
      }
      .frg-chapter-stars {
        font-size: 10px;
        color: #ffe082;
        opacity: 0.92;
      }
      .frg-diff-strip {
        display: none;
        width: 100%;
        padding: 7px 12px;
        border-radius: 12px;
        background: rgba(6, 18, 38, 0.78);
        border: 1px solid rgba(116, 214, 255, 0.34);
        flex-direction: column;
        gap: 5px;
      }
      .frg-diff-strip.visible {
        display: flex;
      }
      .frg-diff-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-size: 11.5px;
        font-weight: 700;
        color: #cbeeff;
        flex-wrap: wrap;
      }
      .frg-diff-meter {
        width: 100%;
        height: 6px;
        border-radius: 999px;
        background: rgba(16, 40, 74, 0.92);
        overflow: hidden;
      }
      .frg-diff-fill {
        height: 100%;
        width: 5%;
        border-radius: 999px;
        background: linear-gradient(90deg, #7ce8ff 0%, #5cf2c8 28%, #ffe082 55%, #e496ff 78%, #ff7eb6 100%);
        transition: width 0.2s ease;
      }
      .frg-track-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
        width: 100%;
      }
      .frg-track-grid.bonus {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      .frg-track-grid.tour {
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 6px;
      }
      .frg-level-tile {
        min-height: 52px;
        padding: 5px 4px;
        border-radius: 12px;
        border: 1.5px solid rgba(92, 178, 240, 0.38);
        background: rgba(10, 28, 56, 0.84);
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        transition: transform 0.12s ease, border-color 0.12s ease, background 0.12s ease;
      }
      .frg-level-tile:hover:not(.locked) {
        border-color: rgba(156, 226, 255, 0.92);
        transform: translateY(-1px);
      }
      .frg-level-tile.selected {
        background: linear-gradient(180deg, rgba(30, 82, 148, 0.96) 0%, rgba(18, 50, 96, 0.96) 100%);
        border-color: #ffd97d;
        box-shadow: 0 0 14px rgba(255, 217, 125, 0.34);
      }
      .frg-level-tile.locked {
        opacity: 0.44;
        cursor: not-allowed;
        background: rgba(7, 18, 36, 0.72);
      }
      .frg-level-num {
        font-family: 'Lilita One', sans-serif;
        font-size: 16px;
        color: #ffffff;
        line-height: 1;
      }
      .frg-level-bpm {
        font-size: 9.5px;
        color: #a4d6f5;
        line-height: 1;
      }
      .frg-level-stars {
        font-size: 11px;
        letter-spacing: 1px;
        line-height: 1;
      }
      .frg-results-stars {
        font-size: 32px;
        letter-spacing: 6px;
        color: #ffe082;
        text-shadow: 0 0 16px rgba(255, 217, 125, 0.7);
        display: none;
      }
      .frg-track-card {
        min-height: 58px;
        padding: 8px 8px;
        border-radius: 14px;
        border: 1.5px solid rgba(92, 178, 240, 0.4);
        background: rgba(10, 28, 56, 0.82);
        cursor: pointer;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3px;
        transition: transform 0.12s ease, border-color 0.12s ease, background 0.12s ease;
      }
      .frg-track-card:hover {
        border-color: rgba(156, 226, 255, 0.9);
        transform: translateY(-1px);
      }
      .frg-track-card.selected {
        background: linear-gradient(180deg, rgba(28, 76, 138, 0.96) 0%, rgba(18, 50, 96, 0.96) 100%);
        border-color: #ffd97d;
        box-shadow: 0 0 16px rgba(255, 217, 125, 0.28);
      }
      .frg-track-name {
        font-family: 'Lilita One', sans-serif;
        font-size: 15px;
        color: #ffffff;
        line-height: 1.1;
      }
      .frg-track-meta {
        font-size: 11px;
        font-weight: 700;
        line-height: 1.15;
      }
      .frg-detail-line {
        font-family: 'Lilita One', sans-serif;
        font-size: 15px;
        letter-spacing: 0.7px;
      }
      .frg-best-line {
        font-size: 13px;
        color: #d6f0ff;
      }
      .frg-cta-row {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        flex-wrap: wrap;
        width: 100%;
        margin-top: 2px;
      }
      .frg-btn-primary {
        min-height: 50px;
        min-width: 210px;
        padding: 10px 28px;
        border-radius: 999px;
        border: 2.5px solid #ffffff;
        background: linear-gradient(180deg, #ffe98a 0%, #ffd24d 100%);
        color: #0b2242;
        font-family: 'Lilita One', sans-serif;
        font-size: 22px;
        letter-spacing: 1.2px;
        cursor: pointer;
        box-shadow: 0 8px 24px rgba(255, 217, 102, 0.38);
        transition: transform 0.12s ease, filter 0.12s ease;
      }
      .frg-btn-primary:hover:not(:disabled) {
        transform: scale(1.04);
        filter: brightness(1.06);
      }
      .frg-btn-primary:disabled {
        opacity: 0.65;
        cursor: wait;
      }
      .frg-btn-secondary {
        min-height: 46px;
        min-width: 126px;
        padding: 8px 16px;
        border-radius: 999px;
        border: 1.8px solid rgba(116, 214, 255, 0.78);
        background: rgba(14, 40, 78, 0.92);
        color: #eaf8ff;
        font-family: 'Lilita One', sans-serif;
        font-size: 15px;
        letter-spacing: 0.8px;
        cursor: pointer;
        transition: transform 0.12s ease, background 0.12s ease;
      }
      .frg-btn-secondary:hover {
        background: rgba(24, 62, 114, 0.98);
        border-color: #ffd97d;
        transform: scale(1.03);
      }
      .frg-btn-reward {
        min-height: 44px;
        padding: 8px 18px;
        border-radius: 999px;
        border: 2px solid #8ef6ff;
        background: linear-gradient(135deg, rgba(16, 78, 128, 0.95) 0%, rgba(44, 58, 146, 0.95) 100%);
        color: #fff6d2;
        font-family: 'Lilita One', sans-serif;
        font-size: 14.5px;
        letter-spacing: 0.7px;
        cursor: pointer;
        box-shadow: 0 0 18px rgba(114, 232, 255, 0.34);
        transition: transform 0.12s ease, filter 0.12s ease;
      }
      .frg-btn-reward:hover:not(:disabled) {
        transform: scale(1.03);
        border-color: #ffe484;
        filter: brightness(1.08);
      }
      .frg-btn-reward:disabled {
        opacity: 0.6;
        cursor: wait;
      }
      .frg-ad-notice {
        min-height: 16px;
        font-size: 12px;
        color: #a9e4ff;
        text-align: center;
        letter-spacing: 0.3px;
      }
      .frg-hint {
        font-size: 12px;
        color: #9ecae8;
        letter-spacing: 0.6px;
      }

      /* Outfit Grid */
      .frg-outfit-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(112px, 1fr));
        gap: 9px;
        width: 100%;
      }
      .frg-outfit-card {
        padding: 10px 8px;
        border-radius: 16px;
        border: 1.5px solid rgba(92, 178, 240, 0.42);
        background: rgba(10, 28, 56, 0.84);
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        cursor: pointer;
        transition: transform 0.12s ease, border-color 0.12s ease;
      }
      .frg-outfit-card.equipped {
        border-color: #ffd97d;
        background: rgba(24, 64, 118, 0.95);
        box-shadow: 0 0 16px rgba(255, 217, 125, 0.28);
      }
      .frg-outfit-card.locked {
        opacity: 0.62;
      }
      .frg-swatch {
        width: 38px;
        height: 38px;
        border-radius: 50%;
        border: 2.5px solid #ffffff;
        box-shadow: 0 0 12px rgba(255, 255, 255, 0.35);
      }
      .frg-outfit-name {
        font-family: 'Lilita One', sans-serif;
        font-size: 14px;
        color: #ffffff;
      }
      .frg-outfit-status {
        font-size: 11px;
        color: #b7e3ff;
        line-height: 1.25;
      }

      /* Trophy Grid */
      .frg-trophy-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 8px;
        width: 100%;
      }
      .frg-trophy-card {
        padding: 9px 11px;
        border-radius: 14px;
        border: 1.5px solid rgba(92, 178, 240, 0.35);
        background: rgba(10, 26, 52, 0.84);
        display: flex;
        align-items: center;
        gap: 10px;
        text-align: left;
      }
      .frg-trophy-card.unlocked {
        border-color: rgba(255, 217, 125, 0.72);
        background: rgba(18, 46, 86, 0.92);
      }
      .frg-badge-medallion {
        width: 42px;
        height: 42px;
        flex-shrink: 0;
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(9, 24, 48, 0.95);
        border: 2px solid rgba(92, 134, 178, 0.55);
      }
      .frg-trophy-title {
        font-family: 'Lilita One', sans-serif;
        font-size: 14px;
        color: #ffffff;
      }
      .frg-trophy-req {
        font-size: 11px;
        color: #a8d4f2;
        line-height: 1.25;
      }

      /* Results */
      .frg-grade-big {
        font-family: 'Lilita One', sans-serif;
        font-size: clamp(54px, 9vw, 76px);
        line-height: 0.95;
        text-shadow: 0 5px 0 #091d3d, 0 0 28px rgba(255, 224, 130, 0.45);
      }
      .frg-results-score {
        font-family: 'Lilita One', sans-serif;
        font-size: clamp(30px, 5vw, 40px);
        color: #ffffff;
      }
      .frg-new-best {
        font-family: 'Lilita One', sans-serif;
        font-size: 15px;
        letter-spacing: 1px;
        color: #ffe082;
        background: rgba(255, 217, 125, 0.16);
        border: 1px solid rgba(255, 217, 125, 0.65);
        padding: 3px 12px;
        border-radius: 999px;
      }
      .frg-results-meta {
        font-size: 14px;
        color: #d6f3ff;
        font-weight: 700;
      }
      .frg-results-break {
        font-size: 13px;
        color: #a7d8f7;
      }
      .frg-results-unlock {
        font-family: 'Lilita One', sans-serif;
        font-size: 15px;
        letter-spacing: 0.7px;
      }

      /* Toast */
      .frg-toast {
        position: fixed;
        top: max(14px, env(safe-area-inset-top));
        left: 50%;
        transform: translate(-50%, -120px);
        z-index: 55;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px 18px 8px 10px;
        border-radius: 999px;
        background: rgba(9, 28, 58, 0.95);
        border: 2px solid #ffd97d;
        box-shadow: 0 10px 28px rgba(0, 10, 30, 0.65);
        transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.32s ease;
        opacity: 0;
        pointer-events: none;
      }
      .frg-toast.show {
        transform: translate(-50%, 0);
        opacity: 1;
      }
      .frg-toast-sub {
        font-size: 10px;
        letter-spacing: 1.2px;
        color: #ffe484;
      }
      .frg-toast-title {
        font-family: 'Lilita One', sans-serif;
        font-size: 16px;
        color: #ffffff;
      }

      /* Responsive mobile & compact viewport adjustments */
      @media (max-width: 820px), (max-height: 720px) {
        .frg-modal-backdrop {
          padding-top: max(56px, calc(env(safe-area-inset-top) + 48px));
          padding-bottom: max(10px, env(safe-area-inset-bottom));
        }
        .frg-card {
          max-height: calc(100dvh - 68px);
          padding: 12px 16px 14px;
          gap: 7px;
        }
        .frg-title {
          font-size: clamp(24px, 5vw, 34px);
        }
        .frg-chapter-btn {
          min-height: 34px;
          padding: 3px 3px;
        }
        .frg-level-tile {
          min-height: 42px;
          padding: 3px 2px;
        }
        .frg-diff-strip {
          padding: 5px 10px;
          gap: 4px;
        }
        .frg-duel-toggle,
        .frg-score-toggle,
        .frg-gfx-toggle {
          min-height: 32px;
          padding: 4px 11px;
          font-size: 11.5px;
        }
        .frg-btn-primary {
          min-height: 42px;
          min-width: 175px;
          padding: 8px 20px;
          font-size: 18px;
        }
        .frg-btn-secondary {
          min-height: 38px;
          min-width: 112px;
          padding: 6px 14px;
          font-size: 13.5px;
        }
      }
      @media (max-width: 680px) {
        .frg-card {
          width: min(96vw, 640px);
          padding: 11px 11px 13px;
          gap: 6px;
          border-radius: 20px;
        }
        .frg-title {
          font-size: clamp(22px, 6.2vw, 30px);
        }
        .frg-subtitle {
          font-size: 11px;
        }
        .frg-tabs {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 5px;
        }
        .frg-tab-btn {
          min-height: 32px;
          padding: 4px 6px;
          font-size: 12px;
        }
        .frg-tour-header {
          font-size: 11px;
        }
        .frg-chapter-bar {
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 4px;
        }
        .frg-chapter-btn {
          min-height: 32px;
          font-size: 10px;
          padding: 2px 2px;
        }
        .frg-chapter-range {
          display: none;
        }
        .frg-track-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 5px;
        }
        .frg-track-grid.bonus {
          grid-template-columns: repeat(1, minmax(0, 1fr));
        }
        .frg-track-grid.tour {
          grid-template-columns: repeat(6, minmax(0, 1fr));
          gap: 4px;
        }
        .frg-level-tile {
          min-height: 40px;
          border-radius: 9px;
        }
        .frg-level-num {
          font-size: 13px;
        }
        .frg-level-bpm {
          font-size: 9px;
        }
        .frg-diff-row {
          font-size: 10px;
          gap: 4px;
        }
        .frg-detail-line {
          font-size: 13px;
        }
        .frg-best-line {
          font-size: 11.5px;
        }
        .frg-toggles-row {
          gap: 5px;
        }
        .frg-duel-toggle,
        .frg-score-toggle,
        .frg-gfx-toggle {
          min-height: 30px;
          padding: 3px 9px;
          font-size: 10.5px;
          gap: 4px;
        }
        .frg-hint {
          font-size: 10.5px;
        }
        .frg-trophy-grid {
          grid-template-columns: 1fr;
        }
        .frg-progress-plate {
          display: none;
        }
        .frg-score-plate {
          min-width: 118px;
          padding: 6px 10px;
        }
        .frg-score-val {
          font-size: 22px;
        }
        .frg-combo-plate {
          right: auto;
          left: max(14px, env(safe-area-inset-left));
          top: max(76px, calc(env(safe-area-inset-top) + 70px));
          min-width: 96px;
          padding: 5px 10px;
        }
        .frg-combo-val {
          font-size: 20px;
        }
        .frg-ctrl-btn {
          padding: 0 9px;
          font-size: 11px;
        }
      }
      @media (max-height: 440px) {
        .frg-card {
          padding: 8px 14px 10px;
          gap: 5px;
          width: min(96vw, 720px);
        }
        .frg-title {
          font-size: 22px;
        }
        .frg-subtitle, .frg-hint, .frg-chapter-range, .frg-diff-strip {
          display: none !important;
        }
        .frg-tab-btn {
          min-height: 28px;
          padding: 3px 6px;
          font-size: 12px;
        }
        .frg-tour-header {
          font-size: 11px;
        }
        .frg-chapter-btn {
          min-height: 28px;
          padding: 2px 3px;
          font-size: 10px;
        }
        .frg-track-grid.tour {
          grid-template-columns: repeat(11, minmax(0, 1fr));
          gap: 4px;
        }
        .frg-level-tile {
          min-height: 40px;
          padding: 3px 2px;
          border-radius: 8px;
        }
        .frg-level-num {
          font-size: 13px;
        }
        .frg-level-bpm {
          display: none;
        }
        .frg-level-stars {
          font-size: 9px;
          letter-spacing: 0;
        }
        .frg-detail-line {
          font-size: 13px;
        }
        .frg-best-line {
          font-size: 11px;
        }
        .frg-btn-primary {
          min-height: 36px;
          min-width: 170px;
          padding: 6px 20px;
          font-size: 17px;
        }
        .frg-btn-secondary {
          min-height: 34px;
          min-width: 110px;
          padding: 5px 12px;
          font-size: 13px;
        }
        .frg-duel-toggle,
        .frg-gfx-toggle {
          min-height: 32px;
          padding: 4px 12px;
          font-size: 11.5px;
        }
      }

      /* Ghost-Rival Duel & Graphics Quality Toggle Row on Start Card */
      .frg-toggles-row {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        flex-wrap: wrap;
        width: 100%;
      }
      .frg-duel-toggle {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        min-height: 40px;
        padding: 6px 16px;
        border-radius: 999px;
        border: 1.8px solid rgba(164, 134, 255, 0.55);
        background: rgba(18, 22, 54, 0.84);
        color: #d6ccff;
        font-family: 'Lilita One', sans-serif;
        font-size: 13.5px;
        letter-spacing: 0.7px;
        cursor: pointer;
        transition: transform 0.12s ease, background 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
      }
      .frg-duel-toggle:hover {
        transform: scale(1.02);
        border-color: rgba(196, 168, 255, 0.92);
      }
      .frg-duel-toggle.active {
        background: linear-gradient(135deg, rgba(84, 46, 168, 0.95) 0%, rgba(34, 96, 152, 0.95) 100%);
        border-color: #d8b4ff;
        color: #ffffff;
        box-shadow: 0 0 18px rgba(154, 114, 255, 0.52);
      }
      .frg-duel-dot {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #7c89a8;
        box-shadow: none;
      }
      .frg-duel-toggle.active .frg-duel-dot {
        background: #a4f8ff;
        box-shadow: 0 0 10px #a4f8ff;
      }

      /* Graphics Quality: Ultra (8K) / High Toggle Pill */
      .frg-gfx-toggle {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        min-height: 40px;
        padding: 6px 16px;
        border-radius: 999px;
        border: 1.8px solid rgba(114, 212, 255, 0.55);
        background: rgba(10, 28, 56, 0.86);
        color: #bceeff;
        font-family: 'Lilita One', sans-serif;
        font-size: 13.5px;
        letter-spacing: 0.7px;
        cursor: pointer;
        transition: transform 0.12s ease, background 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
      }
      .frg-gfx-toggle:hover {
        transform: scale(1.02);
        border-color: #ffe484;
      }
      .frg-gfx-toggle.ultra {
        background: linear-gradient(135deg, rgba(16, 68, 128, 0.96) 0%, rgba(28, 108, 156, 0.94) 100%);
        border-color: #ffe484;
        color: #fff6d2;
        box-shadow: 0 0 18px rgba(114, 232, 255, 0.42);
      }
      .frg-gfx-badge {
        display: inline-flex;
        align-items: center;
        padding: 1px 7px;
        border-radius: 999px;
        background: rgba(255, 228, 132, 0.22);
        border: 1px solid rgba(255, 228, 132, 0.72);
        color: #ffe994;
        font-size: 11px;
        letter-spacing: 0.6px;
      }
      .frg-gfx-toggle:not(.ultra) .frg-gfx-badge {
        background: rgba(124, 210, 255, 0.16);
        border-color: rgba(124, 210, 255, 0.52);
        color: #9ee4ff;
      }

      /* Soundtrack Theme Selector Pill */
      .frg-score-toggle {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 7px;
        min-height: 40px;
        padding: 6px 15px;
        border-radius: 999px;
        border: 1.8px solid rgba(255, 212, 118, 0.62);
        background: rgba(24, 20, 56, 0.88);
        color: #ffe8b0;
        font-family: 'Lilita One', sans-serif;
        font-size: 13.5px;
        letter-spacing: 0.7px;
        cursor: pointer;
        transition: transform 0.12s ease, background 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease;
      }
      .frg-score-toggle:hover {
        transform: scale(1.02);
        border-color: #7ef6ff;
      }
      .frg-score-badge {
        display: inline-flex;
        align-items: center;
        padding: 1px 7px;
        border-radius: 999px;
        background: rgba(124, 232, 255, 0.18);
        border: 1px solid rgba(124, 232, 255, 0.62);
        color: #9ef6ff;
        font-size: 11px;
        letter-spacing: 0.5px;
      }
      .frg-bonus-divider {
        grid-column: 1 / -1;
        margin-top: 2px;
        padding: 3px 10px;
        border-radius: 999px;
        background: linear-gradient(90deg, rgba(76, 244, 255, 0.14) 0%, rgba(255, 112, 216, 0.2) 50%, rgba(255, 212, 82, 0.16) 100%);
        border: 1px solid rgba(255, 212, 82, 0.48);
        font-family: 'Lilita One', sans-serif;
        font-size: 11.5px;
        letter-spacing: 0.9px;
        color: #ffe694;
      }
      .frg-track-card.challenge {
        border-color: rgba(255, 180, 110, 0.68);
        background: linear-gradient(180deg, rgba(24, 24, 68, 0.9) 0%, rgba(16, 16, 48, 0.94) 100%);
        box-shadow: inset 0 1px 0 rgba(255, 230, 140, 0.2);
      }
      .frg-track-card.challenge.selected {
        border-color: #ffe484;
        box-shadow: 0 0 18px rgba(255, 128, 224, 0.42);
      }
      .frg-speed-pill {
        position: absolute;
        top: max(76px, calc(env(safe-area-inset-top) + 72px));
        right: calc(max(12px, env(safe-area-inset-right)) + 252px);
        display: none;
        align-items: center;
        gap: 6px;
        padding: 4px 12px;
        border-radius: 999px;
        background: rgba(16, 14, 46, 0.88);
        border: 1.6px solid rgba(76, 244, 255, 0.78);
        box-shadow: 0 0 16px rgba(76, 244, 255, 0.36);
        font-family: 'Lilita One', sans-serif;
        font-size: 13px;
        letter-spacing: 0.9px;
        color: #7ef6ff;
      }
      .frg-speed-pill.visible {
        display: inline-flex;
      }
      .frg-speed-pill.tier2 {
        border-color: #5cf2c8;
        color: #7effdf;
      }
      .frg-speed-pill.tier3 {
        border-color: #ffe066;
        color: #ffea88;
        box-shadow: 0 0 18px rgba(255, 212, 82, 0.5);
      }
      .frg-speed-pill.tier4 {
        border-color: #ff70d8;
        color: #ffb4ee;
        box-shadow: 0 0 22px rgba(255, 112, 216, 0.64);
      }
      @media (max-width: 680px) {
        .frg-speed-pill {
          right: auto;
          left: max(14px, env(safe-area-inset-left));
          top: max(124px, calc(env(safe-area-inset-top) + 118px));
        }
      }

      /* Live Head-to-Head Rival Duel HUD Bar */
      .frg-duel-bar {
        position: absolute;
        top: max(68px, calc(env(safe-area-inset-top) + 62px));
        left: calc(50% - 62px);
        transform: translateX(-50%);
        width: min(350px, calc(100vw - 28px));
        padding: 6px 12px 7px;
        border-radius: 14px;
        background: rgba(12, 16, 44, 0.82);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        border: 1.5px solid rgba(176, 138, 255, 0.65);
        box-shadow: 0 6px 20px rgba(8, 8, 30, 0.55);
        display: none;
        flex-direction: column;
        gap: 4px;
      }
      @media (max-width: 680px) {
        .frg-duel-bar {
          left: 50%;
          top: max(66px, calc(env(safe-area-inset-top) + 60px));
        }
      }
      .frg-duel-bar.visible {
        display: flex;
      }
      .frg-duel-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        font-family: 'Lilita One', sans-serif;
        font-size: 13px;
        letter-spacing: 0.6px;
      }
      .frg-duel-you {
        color: #8ef4ff;
      }
      .frg-duel-rival {
        color: #d4b0ff;
      }
      .frg-duel-lead {
        font-size: 11px;
        padding: 1px 8px;
        border-radius: 999px;
        background: rgba(124, 232, 255, 0.16);
        border: 1px solid rgba(124, 232, 255, 0.5);
        color: #ffe484;
        white-space: nowrap;
      }
      .frg-duel-lead.behind {
        background: rgba(186, 114, 255, 0.2);
        border-color: rgba(212, 140, 255, 0.6);
        color: #ffb2d2;
      }
      .frg-duel-meter {
        position: relative;
        height: 6px;
        border-radius: 999px;
        background: linear-gradient(90deg, rgba(144, 92, 255, 0.82) 0%, rgba(188, 128, 255, 0.92) 100%);
        overflow: hidden;
      }
      .frg-duel-meter-you {
        height: 100%;
        width: 50%;
        background: linear-gradient(90deg, #5ce4ff 0%, #ffe484 100%);
        border-right: 2px solid #ffffff;
        transition: width 0.14s ease-out;
      }

      /* Results Duel Summary Box */
      .frg-results-duel {
        display: none;
        width: 100%;
        padding: 10px 14px;
        border-radius: 16px;
        border: 1.8px solid rgba(184, 146, 255, 0.72);
        background: linear-gradient(135deg, rgba(36, 24, 78, 0.88) 0%, rgba(14, 38, 72, 0.88) 100%);
        flex-direction: column;
        align-items: center;
        gap: 4px;
      }
      .frg-results-duel.visible {
        display: flex;
      }
      .frg-results-duel-title {
        font-family: 'Lilita One', sans-serif;
        font-size: 20px;
        letter-spacing: 1px;
      }
      .frg-results-duel-scores {
        font-size: 13px;
        font-weight: 700;
        color: #dceeff;
      }

      /* Weather event atmospheric banner */
      .frg-weather-banner {
        position: fixed;
        left: 50%;
        top: max(124px, calc(env(safe-area-inset-top) + 118px));
        transform: translateX(-50%);
        padding: 5px 16px;
        border-radius: 999px;
        background: rgba(8, 24, 52, 0.78);
        border: 1.5px solid rgba(126, 244, 255, 0.65);
        font-family: 'Lilita One', sans-serif;
        font-size: 14px;
        letter-spacing: 1.2px;
        color: #aef8ff;
        text-shadow: 0 2px 6px rgba(4, 14, 32, 0.9);
        white-space: nowrap;
        animation: frgWeatherAnim 2.1s ease-out forwards;
      }
      @keyframes frgWeatherAnim {
        0% { opacity: 0; transform: translate(-50%, -8px) scale(0.92); }
        16% { opacity: 1; transform: translate(-50%, 0) scale(1.0); }
        78% { opacity: 1; transform: translate(-50%, 0) scale(1.0); }
        100% { opacity: 0; transform: translate(-50%, -10px) scale(0.96); }
      }
      /* Dramatic Slow-Motion Replay Cinema Overlay */
      .frg-slowmo-overlay {
        position: fixed;
        inset: 0;
        z-index: 28;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.28s ease;
      }
      .frg-slowmo-overlay.visible {
        opacity: 1;
      }
      .frg-slowmo-bar-top,
      .frg-slowmo-bar-bottom {
        position: fixed;
        left: 0;
        right: 0;
        height: 44px;
        background: linear-gradient(180deg, rgba(4, 10, 24, 0.86) 0%, rgba(4, 10, 24, 0) 100%);
      }
      .frg-slowmo-bar-top {
        top: 0;
      }
      .frg-slowmo-bar-bottom {
        bottom: 0;
        background: linear-gradient(0deg, rgba(4, 10, 24, 0.86) 0%, rgba(4, 10, 24, 0) 100%);
      }
      .frg-slowmo-badge {
        position: fixed;
        top: max(76px, calc(env(safe-area-inset-top) + 68px));
        left: 50%;
        transform: translateX(-50%);
        padding: 7px 20px 8px;
        border-radius: 999px;
        background: rgba(8, 22, 48, 0.82);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        border: 1.6px solid rgba(255, 226, 134, 0.86);
        box-shadow: 0 0 26px rgba(124, 232, 255, 0.36);
        text-align: center;
        white-space: nowrap;
      }
      .frg-slowmo-title {
        font-family: 'Lilita One', sans-serif;
        font-size: clamp(16px, 2.8vw, 21px);
        letter-spacing: 1.4px;
        color: #ffe994;
        text-shadow: 0 2px 6px rgba(4, 14, 34, 0.9);
      }
      .frg-slowmo-sub {
        font-size: 11px;
        font-weight: 700;
        letter-spacing: 1.1px;
        color: #b8f2ff;
        margin-top: 1px;
      }
    `;
    document.head.appendChild(style);
  }

  private buildTopRightControls(): void {
    this.topRightControls = document.createElement('div');
    this.topRightControls.className = 'frg-top-controls';
    this.topRightControls.addEventListener('pointerdown', (e) => e.stopPropagation());

    this.photoBtn = document.createElement('button');
    this.photoBtn.type = 'button';
    this.photoBtn.className = 'frg-ctrl-btn';
    this.photoBtn.textContent = 'PHOTO';
    this.photoBtn.title = 'Frozen Photo Mode (P)';
    this.photoBtn.style.display = 'none';
    this.photoBtn.addEventListener('click', () => this.cb.onOpenPhotoMode());

    this.pauseBtn = document.createElement('button');
    this.pauseBtn.type = 'button';
    this.pauseBtn.className = 'frg-ctrl-btn';
    this.pauseBtn.textContent = 'PAUSE';
    this.pauseBtn.style.display = 'none';
    this.pauseBtn.addEventListener('click', () => this.cb.onTogglePause());

    this.muteBtn = document.createElement('button');
    this.muteBtn.type = 'button';
    this.muteBtn.className = 'frg-ctrl-btn';
    this.muteBtn.textContent = 'SFX ON';
    this.muteBtn.addEventListener('click', () => {
      const muted = this.cb.onToggleMute();
      this.setMutedState(muted);
    });

    this.topRightControls.append(this.photoBtn, this.pauseBtn, this.muteBtn);
    this.root.appendChild(this.topRightControls);

    // Slow-motion replay cinema overlay
    this.slowMoOverlay = document.createElement('div');
    this.slowMoOverlay.className = 'frg-slowmo-overlay';
    const barTop = document.createElement('div');
    barTop.className = 'frg-slowmo-bar-top';
    const barBot = document.createElement('div');
    barBot.className = 'frg-slowmo-bar-bottom';
    const badge = document.createElement('div');
    badge.className = 'frg-slowmo-badge';
    this.slowMoTitleEl = document.createElement('div');
    this.slowMoTitleEl.className = 'frg-slowmo-title';
    this.slowMoTitleEl.textContent = '✦ SLOW-MO REPLAY';
    this.slowMoSubEl = document.createElement('div');
    this.slowMoSubEl.className = 'frg-slowmo-sub';
    this.slowMoSubEl.textContent = 'QUADRUPLE AXEL LANDING';
    badge.append(this.slowMoTitleEl, this.slowMoSubEl);
    this.slowMoOverlay.append(barTop, barBot, badge);
    this.root.appendChild(this.slowMoOverlay);
  }

  private buildHud(): void {
    this.hudLayer = document.createElement('div');
    this.hudLayer.className = 'frg-hud';

    const scorePlate = document.createElement('div');
    scorePlate.className = 'frg-plate frg-score-plate';
    const scoreLbl = document.createElement('div');
    scoreLbl.className = 'frg-hud-label';
    scoreLbl.textContent = 'SCORE';
    this.hudScoreVal = document.createElement('div');
    this.hudScoreVal.className = 'frg-score-val';
    this.hudScoreVal.textContent = '0';
    this.hudAccVal = document.createElement('div');
    this.hudAccVal.className = 'frg-acc-val';
    this.hudAccVal.textContent = 'ACC 100.0%';
    scorePlate.append(scoreLbl, this.hudScoreVal, this.hudAccVal);

    const progPlate = document.createElement('div');
    progPlate.className = 'frg-plate frg-progress-plate';
    this.hudSectionVal = document.createElement('div');
    this.hudSectionVal.className = 'frg-section-val';
    this.hudSectionVal.textContent = 'CRYSTAL AWAKENING';
    const progTrack = document.createElement('div');
    progTrack.className = 'frg-prog-track';
    this.hudProgFill = document.createElement('div');
    this.hudProgFill.className = 'frg-prog-fill';
    progTrack.appendChild(this.hudProgFill);
    progPlate.append(this.hudSectionVal, progTrack);

    const comboPlate = document.createElement('div');
    comboPlate.className = 'frg-plate frg-combo-plate';
    this.hudMultVal = document.createElement('div');
    this.hudMultVal.className = 'frg-mult-val';
    this.hudMultVal.textContent = 'x1';
    const comboRight = document.createElement('div');
    comboRight.className = 'frg-combo-right';
    this.hudComboVal = document.createElement('div');
    this.hudComboVal.className = 'frg-combo-val';
    this.hudComboVal.textContent = '0';
    const comboLbl = document.createElement('div');
    comboLbl.className = 'frg-hud-label';
    comboLbl.textContent = 'COMBO';
    comboRight.append(this.hudComboVal, comboLbl);
    comboPlate.append(this.hudMultVal, comboRight);

    const energyWrap = document.createElement('div');
    energyWrap.className = 'frg-energy-wrap';
    const energyLbl = document.createElement('div');
    energyLbl.className = 'frg-hud-label';
    energyLbl.textContent = 'RHYTHM ENERGY';
    const energyRow = document.createElement('div');
    energyRow.className = 'frg-energy-row';
    const energyTrack = document.createElement('div');
    energyTrack.className = 'frg-energy-track';
    this.hudEnergyFill = document.createElement('div');
    this.hudEnergyFill.className = 'frg-energy-fill';
    energyTrack.appendChild(this.hudEnergyFill);
    this.hudBeatDot = document.createElement('div');
    this.hudBeatDot.className = 'frg-beat-dot';
    energyRow.append(energyTrack, this.hudBeatDot);
    energyWrap.append(energyLbl, energyRow);

    this.hudSpinMeter = document.createElement('div');
    this.hudSpinMeter.className = 'frg-spin-meter';
    this.hudSpinLabel = document.createElement('div');
    this.hudSpinLabel.className = 'frg-spin-label';
    this.hudSpinLabel.textContent = 'FREESTYLE SPIN • HOLD TO LEAP!';
    const spinTrack = document.createElement('div');
    spinTrack.className = 'frg-spin-track';
    this.hudSpinFill = document.createElement('div');
    this.hudSpinFill.className = 'frg-spin-fill';
    spinTrack.appendChild(this.hudSpinFill);
    this.hudSpinMeter.append(this.hudSpinLabel, spinTrack);

    // Head-to-Head Ghost Rival Duel HUD Bar
    this.hudDuelBar = document.createElement('div');
    this.hudDuelBar.className = 'frg-duel-bar';
    const duelRow = document.createElement('div');
    duelRow.className = 'frg-duel-row';
    this.hudDuelYouScore = document.createElement('span');
    this.hudDuelYouScore.className = 'frg-duel-you';
    this.hudDuelYouScore.textContent = 'YOU 0';
    this.hudDuelLeadBadge = document.createElement('span');
    this.hudDuelLeadBadge.className = 'frg-duel-lead';
    this.hudDuelLeadBadge.textContent = 'TIED';
    this.hudDuelRivalScore = document.createElement('span');
    this.hudDuelRivalScore.className = 'frg-duel-rival';
    this.hudDuelRivalScore.textContent = 'RIVAL 0';
    duelRow.append(this.hudDuelYouScore, this.hudDuelLeadBadge, this.hudDuelRivalScore);
    const duelMeter = document.createElement('div');
    duelMeter.className = 'frg-duel-meter';
    this.hudDuelYouFill = document.createElement('div');
    this.hudDuelYouFill.className = 'frg-duel-meter-you';
    duelMeter.appendChild(this.hudDuelYouFill);
    this.hudDuelBar.append(duelRow, duelMeter);

    this.hudSpeedPill = document.createElement('div');
    this.hudSpeedPill.className = 'frg-speed-pill';
    this.hudSpeedPill.textContent = '⚡ SPEED 1x';

    this.hudLayer.append(scorePlate, progPlate, comboPlate, this.hudSpeedPill, this.hudDuelBar, energyWrap, this.hudSpinMeter);
    this.root.appendChild(this.hudLayer);

    this.popupLayer = document.createElement('div');
    this.popupLayer.className = 'frg-popup-layer';
    this.root.appendChild(this.popupLayer);
  }

  private buildTitleScreen(): void {
    this.titleBackdrop = document.createElement('div');
    this.titleBackdrop.className = 'frg-modal-backdrop visible';
    this.titleBackdrop.addEventListener('pointerdown', (e) => e.stopPropagation());

    const card = document.createElement('div');
    card.className = 'frg-card';

    const title = document.createElement('div');
    title.className = 'frg-title';
    title.textContent = 'FROSTY RHYTHM GLIDE';

    const sub = document.createElement('div');
    sub.className = 'frg-subtitle';
    sub.textContent = '3D Ultra-Crisp Ice Dancing • 55-Level World Tour • Tap beats & hold gold rings to spin';

    const tabs = document.createElement('div');
    tabs.className = 'frg-tabs';

    this.tabTourBtn = document.createElement('button');
    this.tabTourBtn.type = 'button';
    this.tabTourBtn.className = 'frg-tab-btn active';
    this.tabTourBtn.textContent = `TOUR (${TOTAL_TOUR_LEVELS})`;
    this.tabTourBtn.addEventListener('click', () => this.cb.onSwitchStageTab('tour'));

    this.tabClassicBtn = document.createElement('button');
    this.tabClassicBtn.type = 'button';
    this.tabClassicBtn.className = 'frg-tab-btn';
    this.tabClassicBtn.textContent = 'CLASSIC';
    this.tabClassicBtn.addEventListener('click', () => this.cb.onSwitchStageTab('classic'));

    this.tabBonusBtn = document.createElement('button');
    this.tabBonusBtn.type = 'button';
    this.tabBonusBtn.className = 'frg-tab-btn';
    this.tabBonusBtn.textContent = `BONUS (${BONUS_TRACKS.length})`;
    this.tabBonusBtn.addEventListener('click', () => this.cb.onSwitchStageTab('bonus'));

    this.tabCustomBtn = document.createElement('button');
    this.tabCustomBtn.type = 'button';
    this.tabCustomBtn.className = 'frg-tab-btn custom';
    this.tabCustomBtn.textContent = 'CUSTOM';
    this.tabCustomBtn.addEventListener('click', () => this.cb.onOpenCustomTunes());

    tabs.append(this.tabTourBtn, this.tabClassicBtn, this.tabBonusBtn, this.tabCustomBtn);

    this.tourHeaderEl = document.createElement('div');
    this.tourHeaderEl.className = 'frg-tour-header';

    this.chapterBar = document.createElement('div');
    this.chapterBar.className = 'frg-chapter-bar';

    this.tourDiffStrip = document.createElement('div');
    this.tourDiffStrip.className = 'frg-diff-strip';
    this.tourDiffRow = document.createElement('div');
    this.tourDiffRow.className = 'frg-diff-row';
    const diffMeter = document.createElement('div');
    diffMeter.className = 'frg-diff-meter';
    this.tourDiffFill = document.createElement('div');
    this.tourDiffFill.className = 'frg-diff-fill';
    diffMeter.appendChild(this.tourDiffFill);
    this.tourDiffStrip.append(this.tourDiffRow, diffMeter);

    this.trackGrid = document.createElement('div');
    this.trackGrid.className = 'frg-track-grid';

    this.trackDetailEl = document.createElement('div');
    this.trackDetailEl.className = 'frg-detail-line';

    this.trackBestEl = document.createElement('div');
    this.trackBestEl.className = 'frg-best-line';

    const togglesRow = document.createElement('div');
    togglesRow.className = 'frg-toggles-row';

    this.duelToggleBtn = document.createElement('button');
    this.duelToggleBtn.type = 'button';
    this.duelToggleBtn.className = 'frg-duel-toggle';
    this.duelToggleBtn.innerHTML = '<span class="frg-duel-dot"></span><span>RIVAL DUEL: OFF • SOLO</span>';
    this.duelToggleBtn.addEventListener('click', () => this.cb.onToggleRivalDuel());

    this.soundtrackToggleBtn = document.createElement('button');
    this.soundtrackToggleBtn.type = 'button';
    this.soundtrackToggleBtn.className = 'frg-score-toggle';
    this.soundtrackToggleBtn.innerHTML = '<span>SCORE:</span><span class="frg-score-badge">STAGE AUTO</span>';
    this.soundtrackToggleBtn.addEventListener('click', () => this.cb.onCycleSoundtrackTheme());

    this.gfxToggleBtn = document.createElement('button');
    this.gfxToggleBtn.type = 'button';
    this.gfxToggleBtn.className = 'frg-gfx-toggle ultra';
    this.gfxToggleBtn.innerHTML = '<span>GRAPHICS:</span><span class="frg-gfx-badge">ULTRA (8K)</span>';
    this.gfxToggleBtn.addEventListener('click', () => this.cb.onToggleGraphicsQuality());

    togglesRow.append(this.duelToggleBtn, this.soundtrackToggleBtn, this.gfxToggleBtn);

    const ctaRow = document.createElement('div');
    ctaRow.className = 'frg-cta-row';

    this.startBtn = document.createElement('button');
    this.startBtn.type = 'button';
    this.startBtn.className = 'frg-btn-primary';
    this.startBtn.textContent = 'LOADING 3D...';
    this.startBtn.disabled = true;
    this.startBtn.setAttribute('data-gate', 'loading');
    this.startBtn.addEventListener('click', () => this.cb.onStartRoutine());

    this.outfitsBtn = document.createElement('button');
    this.outfitsBtn.type = 'button';
    this.outfitsBtn.className = 'frg-btn-secondary';
    this.outfitsBtn.textContent = 'OUTFITS (2/5)';
    this.outfitsBtn.addEventListener('click', () => this.cb.onOpenOutfits());

    this.trophiesBtn = document.createElement('button');
    this.trophiesBtn.type = 'button';
    this.trophiesBtn.className = 'frg-btn-secondary';
    this.trophiesBtn.textContent = 'TROPHIES (0/10)';
    this.trophiesBtn.addEventListener('click', () => this.cb.onOpenTrophies());

    ctaRow.append(this.startBtn, this.outfitsBtn, this.trophiesBtn);

    const hint = document.createElement('div');
    hint.className = 'frg-hint';
    hint.textContent = isCoarsePointer()
      ? 'TAP ON BEATS • HOLD GOLD RINGS FOR FREESTYLE SPINS'
      : 'SPACE / CLICK ON BEATS • HOLD GOLD RINGS TO SPIN & LEAP • C CAMERA • P PHOTO';

    card.append(
      title,
      sub,
      tabs,
      this.tourHeaderEl,
      this.chapterBar,
      this.trackGrid,
      this.tourDiffStrip,
      this.trackDetailEl,
      this.trackBestEl,
      togglesRow,
      ctaRow,
      hint
    );
    this.titleBackdrop.appendChild(card);
    this.root.appendChild(this.titleBackdrop);
  }

  private buildOutfitModal(): void {
    this.outfitBackdrop = document.createElement('div');
    this.outfitBackdrop.className = 'frg-modal-backdrop';
    this.outfitBackdrop.addEventListener('pointerdown', (e) => e.stopPropagation());

    const card = document.createElement('div');
    card.className = 'frg-card';

    const heading = document.createElement('div');
    heading.className = 'frg-title';
    heading.style.fontSize = 'clamp(24px, 4vw, 34px)';
    heading.textContent = 'SKATER OUTFITS';

    this.outfitSubEl = document.createElement('div');
    this.outfitSubEl.className = 'frg-subtitle';

    this.outfitGrid = document.createElement('div');
    this.outfitGrid.className = 'frg-outfit-grid';

    this.outfitAdNoticeEl = document.createElement('div');
    this.outfitAdNoticeEl.className = 'frg-ad-notice';
    this.outfitAdNoticeEl.style.display = 'none';

    const ctaRow = document.createElement('div');
    ctaRow.className = 'frg-cta-row';

    this.outfitRewardBtn = document.createElement('button');
    this.outfitRewardBtn.type = 'button';
    this.outfitRewardBtn.className = 'frg-btn-reward';
    this.outfitRewardBtn.style.display = 'none';
    this.outfitRewardBtn.addEventListener('click', () => this.cb.onRewardedOutfitUnlock());

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'frg-btn-primary';
    doneBtn.style.minWidth = '160px';
    doneBtn.textContent = 'DONE';
    doneBtn.addEventListener('click', () => this.cb.onCloseOutfits());

    ctaRow.append(this.outfitRewardBtn, doneBtn);
    card.append(heading, this.outfitSubEl, this.outfitGrid, this.outfitAdNoticeEl, ctaRow);
    this.outfitBackdrop.appendChild(card);
    this.root.appendChild(this.outfitBackdrop);
  }

  private buildTrophyModal(): void {
    this.trophyBackdrop = document.createElement('div');
    this.trophyBackdrop.className = 'frg-modal-backdrop';
    this.trophyBackdrop.addEventListener('pointerdown', (e) => e.stopPropagation());

    const card = document.createElement('div');
    card.className = 'frg-card';

    const heading = document.createElement('div');
    heading.className = 'frg-title';
    heading.style.fontSize = 'clamp(24px, 4vw, 34px)';
    heading.textContent = 'TROPHY ROOM';

    this.trophySubEl = document.createElement('div');
    this.trophySubEl.className = 'frg-subtitle';

    this.trophyGrid = document.createElement('div');
    this.trophyGrid.className = 'frg-trophy-grid';

    const doneBtn = document.createElement('button');
    doneBtn.type = 'button';
    doneBtn.className = 'frg-btn-primary';
    doneBtn.style.minWidth = '160px';
    doneBtn.textContent = 'DONE';
    doneBtn.addEventListener('click', () => this.cb.onCloseTrophies());

    card.append(heading, this.trophySubEl, this.trophyGrid, doneBtn);
    this.trophyBackdrop.appendChild(card);
    this.root.appendChild(this.trophyBackdrop);
  }

  private buildPauseModal(): void {
    this.pauseBackdrop = document.createElement('div');
    this.pauseBackdrop.className = 'frg-modal-backdrop';
    this.pauseBackdrop.addEventListener('pointerdown', (e) => e.stopPropagation());

    const card = document.createElement('div');
    card.className = 'frg-card';
    card.style.maxWidth = '400px';

    const heading = document.createElement('div');
    heading.className = 'frg-title';
    heading.style.fontSize = '34px';
    heading.textContent = 'PAUSED';

    this.pauseGfxBtn = document.createElement('button');
    this.pauseGfxBtn.type = 'button';
    this.pauseGfxBtn.className = 'frg-gfx-toggle ultra';
    this.pauseGfxBtn.innerHTML = '<span>GRAPHICS:</span><span class="frg-gfx-badge">ULTRA (8K)</span>';
    this.pauseGfxBtn.addEventListener('click', () => this.cb.onToggleGraphicsQuality());

    const ctaRow = document.createElement('div');
    ctaRow.className = 'frg-cta-row';

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'frg-btn-primary';
    resumeBtn.textContent = 'RESUME';
    resumeBtn.addEventListener('click', () => this.cb.onTogglePause());

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'frg-btn-secondary';
    restartBtn.textContent = 'RESTART';
    restartBtn.addEventListener('click', () => this.cb.onRestartRoutine());

    const tracksBtn = document.createElement('button');
    tracksBtn.type = 'button';
    tracksBtn.className = 'frg-btn-secondary';
    tracksBtn.textContent = 'TRACKS';
    tracksBtn.addEventListener('click', () => this.cb.onReturnToTitle());

    ctaRow.append(resumeBtn, restartBtn, tracksBtn);
    card.append(heading, this.pauseGfxBtn, ctaRow);
    this.pauseBackdrop.appendChild(card);
    this.root.appendChild(this.pauseBackdrop);
  }

  private buildResultsModal(): void {
    this.resultsBackdrop = document.createElement('div');
    this.resultsBackdrop.className = 'frg-modal-backdrop';
    this.resultsBackdrop.addEventListener('pointerdown', (e) => e.stopPropagation());

    const card = document.createElement('div');
    card.className = 'frg-card';
    card.style.maxWidth = '540px';

    const heading = document.createElement('div');
    heading.className = 'frg-title';
    heading.style.fontSize = 'clamp(24px, 4vw, 34px)';
    heading.textContent = 'ROUTINE COMPLETE';

    this.resultsTrackEl = document.createElement('div');
    this.resultsTrackEl.className = 'frg-detail-line';

    this.resultsStarsEl = document.createElement('div');
    this.resultsStarsEl.className = 'frg-results-stars';

    this.resultsDuelBox = document.createElement('div');
    this.resultsDuelBox.className = 'frg-results-duel';

    this.resultsGradeEl = document.createElement('div');
    this.resultsGradeEl.className = 'frg-grade-big';

    this.resultsScoreEl = document.createElement('div');
    this.resultsScoreEl.className = 'frg-results-score';

    this.resultsNewBestEl = document.createElement('div');
    this.resultsNewBestEl.className = 'frg-new-best';
    this.resultsNewBestEl.textContent = 'NEW PERSONAL BEST!';
    this.resultsNewBestEl.style.display = 'none';

    this.resultsMetaEl = document.createElement('div');
    this.resultsMetaEl.className = 'frg-results-meta';

    this.resultsBreakEl = document.createElement('div');
    this.resultsBreakEl.className = 'frg-results-break';

    this.resultsUnlockEl = document.createElement('div');
    this.resultsUnlockEl.className = 'frg-results-unlock';
    this.resultsUnlockEl.style.display = 'none';

    this.resultsAdNoticeEl = document.createElement('div');
    this.resultsAdNoticeEl.className = 'frg-ad-notice';
    this.resultsAdNoticeEl.style.display = 'none';

    const rewardRow = document.createElement('div');
    rewardRow.className = 'frg-cta-row';
    this.encoreBonusBtn = document.createElement('button');
    this.encoreBonusBtn.type = 'button';
    this.encoreBonusBtn.className = 'frg-btn-reward';
    this.encoreBonusBtn.textContent = '📺 2× ENCORE BONUS (AD)';
    this.encoreBonusBtn.style.display = 'none';
    this.encoreBonusBtn.addEventListener('click', () => this.cb.onRewardedEncoreBonus());
    rewardRow.appendChild(this.encoreBonusBtn);

    const ctaRow = document.createElement('div');
    ctaRow.className = 'frg-cta-row';

    this.nextLevelBtn = document.createElement('button');
    this.nextLevelBtn.type = 'button';
    this.nextLevelBtn.className = 'frg-btn-primary';
    this.nextLevelBtn.textContent = 'NEXT LEVEL →';
    this.nextLevelBtn.style.display = 'none';
    this.nextLevelBtn.addEventListener('click', () => this.cb.onNextTourLevel());

    const replayBtn = document.createElement('button');
    replayBtn.type = 'button';
    replayBtn.className = 'frg-btn-primary';
    replayBtn.textContent = 'SKATE AGAIN';
    replayBtn.addEventListener('click', () => this.cb.onResultsReplay());

    const tracksBtn = document.createElement('button');
    tracksBtn.type = 'button';
    tracksBtn.className = 'frg-btn-secondary';
    tracksBtn.textContent = 'TRACKS';
    tracksBtn.addEventListener('click', () => this.cb.onResultsReturnToTitle());

    ctaRow.append(this.nextLevelBtn, replayBtn, tracksBtn);
    card.append(
      heading,
      this.resultsTrackEl,
      this.resultsStarsEl,
      this.resultsDuelBox,
      this.resultsGradeEl,
      this.resultsScoreEl,
      this.resultsNewBestEl,
      this.resultsMetaEl,
      this.resultsBreakEl,
      this.resultsUnlockEl,
      rewardRow,
      this.resultsAdNoticeEl,
      ctaRow
    );
    this.resultsBackdrop.appendChild(card);
    this.root.appendChild(this.resultsBackdrop);
  }

  private buildToast(): void {
    this.toastEl = document.createElement('div');
    this.toastEl.className = 'frg-toast';

    this.toastIconEl = document.createElement('div');
    this.toastIconEl.className = 'frg-badge-medallion';
    this.toastIconEl.style.width = '38px';
    this.toastIconEl.style.height = '38px';

    const textWrap = document.createElement('div');
    const sub = document.createElement('div');
    sub.className = 'frg-toast-sub';
    sub.textContent = 'BADGE UNLOCKED!';
    this.toastTitleEl = document.createElement('div');
    this.toastTitleEl.className = 'frg-toast-title';
    textWrap.append(sub, this.toastTitleEl);

    this.toastEl.append(this.toastIconEl, textWrap);
    this.root.appendChild(this.toastEl);
  }

  public setReady(): void {
    this.startBtn.disabled = false;
    this.startBtn.textContent = 'START SKATING';
    this.startBtn.setAttribute('data-gate', 'ready');
  }

  public setGraphicsQuality(quality: GraphicsQuality): void {
    const isUltra = quality === 'ultra';
    const html = isUltra
      ? '<span>GRAPHICS:</span><span class="frg-gfx-badge">ULTRA (8K)</span>'
      : '<span>GRAPHICS:</span><span class="frg-gfx-badge">HIGH</span>';
    for (const btn of [this.gfxToggleBtn, this.pauseGfxBtn]) {
      if (!btn) continue;
      btn.classList.toggle('ultra', isUltra);
      btn.innerHTML = html;
    }
  }

  public setSoundtrackTheme(theme: SoundtrackThemeId): void {
    if (!this.soundtrackToggleBtn) return;
    const label =
      theme === 'majestic_orchestral'
        ? 'ORCHESTRAL'
        : theme === 'aurora_electronic'
        ? 'ELECTRONIC'
        : theme === 'classic_winter'
        ? 'CLASSIC'
        : 'STAGE AUTO';
    this.soundtrackToggleBtn.innerHTML = `<span>SCORE:</span><span class="frg-score-badge">${label}</span>`;
  }

  public setRivalDuelEnabled(enabled: boolean): void {
    this.duelToggleBtn.classList.toggle('active', enabled);
    this.duelToggleBtn.innerHTML = enabled
      ? '<span class="frg-duel-dot"></span><span>RIVAL DUEL: ON • GHOST</span>'
      : '<span class="frg-duel-dot"></span><span>RIVAL DUEL: OFF • SOLO</span>';
    this.hudDuelBar.classList.toggle('visible', enabled);
  }

  public updateDuelHud(active: boolean, playerScore: number, rivalScore: number, rivalName: string): void {
    this.hudDuelBar.classList.toggle('visible', active);
    if (!active) return;

    const lead = playerScore - rivalScore;
    this.hudDuelYouScore.textContent = `YOU ${ytPlayables.formatNumber(playerScore)}`;
    this.hudDuelRivalScore.textContent = `${rivalName.split(' ')[0]} ${ytPlayables.formatNumber(rivalScore)}`;

    if (lead > 0) {
      this.hudDuelLeadBadge.textContent = `+${ytPlayables.formatNumber(lead)} LEAD`;
      this.hudDuelLeadBadge.classList.remove('behind');
    } else if (lead < 0) {
      this.hudDuelLeadBadge.textContent = `${ytPlayables.formatNumber(lead)} BEHIND`;
      this.hudDuelLeadBadge.classList.add('behind');
    } else {
      this.hudDuelLeadBadge.textContent = 'TIED';
      this.hudDuelLeadBadge.classList.remove('behind');
    }

    const total = Math.max(1, playerScore + rivalScore);
    const ratio = playerScore === rivalScore ? 0.5 : Math.max(0.08, Math.min(0.92, playerScore / total));
    this.hudDuelYouFill.style.width = `${Math.round(ratio * 100)}%`;
  }

  public spawnWeatherBanner(state: WeatherState): void {
    if (state === 'calm') return;
    const label =
      state === 'aurora_flurry'
        ? '✦ RADIANT AURORA FLURRY!'
        : state === 'aurora_sweep'
        ? '✦ NORTHERN LIGHTS SWEEP'
        : '❄ SHIMMERING SNOW FLURRY';
    const color =
      state === 'aurora_flurry'
        ? '#f4b4ff'
        : state === 'aurora_sweep'
        ? '#6cf7d4'
        : '#aef4ff';

    this.popupLayer.querySelectorAll('.frg-weather-banner').forEach((node) => node.remove());
    const el = document.createElement('div');
    el.className = 'frg-weather-banner';
    el.style.color = color;
    el.style.borderColor = color;
    el.textContent = label;
    this.popupLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 2150);
  }

  public setMutedState(muted: boolean): void {
    this.muteBtn.textContent = muted ? 'MUTED' : 'SFX ON';
    this.muteBtn.classList.toggle('muted', muted);
  }

  public setOutfitRewardState(visible: boolean, label = '📺 UNLOCK NEXT OUTFIT (AD)', busy = false): void {
    this.outfitRewardBtn.style.display = visible ? 'inline-flex' : 'none';
    this.outfitRewardBtn.textContent = label;
    this.outfitRewardBtn.disabled = busy;
  }

  public setOutfitAdNotice(msg: string): void {
    this.outfitAdNoticeEl.textContent = msg;
    this.outfitAdNoticeEl.style.display = msg ? 'block' : 'none';
  }

  public setEncoreRewardState(visible: boolean, label = '📺 2× ENCORE BONUS (AD)', busy = false): void {
    this.encoreBonusBtn.style.display = visible ? 'inline-flex' : 'none';
    this.encoreBonusBtn.textContent = label;
    this.encoreBonusBtn.disabled = busy;
  }

  public setResultsAdNotice(msg: string): void {
    this.resultsAdNoticeEl.textContent = msg;
    this.resultsAdNoticeEl.style.display = msg ? 'block' : 'none';
  }

  public setSlowMoBanner(active: boolean, title = '✦ SLOW-MO REPLAY', subtitle = ''): void {
    this.slowMoOverlay.classList.toggle('visible', active);
    if (active) {
      this.slowMoTitleEl.textContent = title;
      this.slowMoSubEl.textContent = subtitle;
    }
  }

  public setScreenVisibility(
    screen: 'title' | 'playing' | 'gameover',
    opts: {
      outfitOpen: boolean;
      trophyOpen: boolean;
      customOpen: boolean;
      paused: boolean;
      photoMode?: boolean;
    }
  ): void {
    const inPhoto = Boolean(opts.photoMode);
    const showTitle = screen === 'title' && !opts.outfitOpen && !opts.trophyOpen && !opts.customOpen;
    this.titleBackdrop.classList.toggle('visible', showTitle);
    this.outfitBackdrop.classList.toggle('visible', screen === 'title' && opts.outfitOpen);
    this.trophyBackdrop.classList.toggle('visible', screen === 'title' && opts.trophyOpen);
    this.hudLayer.classList.toggle('visible', screen === 'playing' && !inPhoto);
    this.topRightControls.style.display = inPhoto ? 'none' : 'flex';
    this.photoBtn.style.display = screen === 'playing' ? 'inline-flex' : 'none';
    this.pauseBtn.style.display = screen === 'playing' ? 'inline-flex' : 'none';
    this.pauseBackdrop.classList.toggle('visible', screen === 'playing' && opts.paused && !inPhoto);
    this.resultsBackdrop.classList.toggle('visible', screen === 'gameover');
    this.slowMoOverlay.style.display = inPhoto ? 'none' : '';
    if (inPhoto || screen !== 'playing') {
      this.slowMoOverlay.classList.remove('visible');
    }
  }

  public refreshTitleTracks(
    stageTab: 'tour' | 'classic' | 'bonus',
    selectedTrack: TrackDefinition,
    savedBests: SavedTrackBests,
    tourChapterIndex = 0,
    tourProgress?: SavedTourProgress
  ): void {
    this.tabTourBtn.classList.toggle('active', stageTab === 'tour');
    this.tabClassicBtn.classList.toggle('active', stageTab === 'classic');
    this.tabBonusBtn.classList.toggle('active', stageTab === 'bonus');

    const isTourTab = stageTab === 'tour';
    this.tourHeaderEl.classList.toggle('visible', isTourTab);
    this.chapterBar.classList.toggle('visible', isTourTab);
    this.tourDiffStrip.classList.toggle('visible', isTourTab);

    if (isTourTab && tourProgress) {
      const totalStars = getTotalTourStars(tourProgress);
      const maxStars = TOTAL_TOUR_LEVELS * 3;
      const activeChapter = TOUR_CHAPTERS[tourChapterIndex] ?? TOUR_CHAPTERS[0];
      this.tourHeaderEl.innerHTML = '';

      const chTitle = document.createElement('span');
      chTitle.textContent = `CH.${activeChapter.index + 1} ${activeChapter.name.toUpperCase()} (LV ${activeChapter.levelStart}–${activeChapter.levelEnd}) — ${activeChapter.subtitle}`;
      chTitle.style.color = activeChapter.accentHex;
      chTitle.style.fontWeight = '700';

      const starsPill = document.createElement('span');
      starsPill.className = 'frg-tour-stars-pill';
      starsPill.textContent = `★ ${totalStars}/${maxStars}`;

      this.tourHeaderEl.append(chTitle, starsPill);

      // Chapter buttons with level range and star count
      this.chapterBar.innerHTML = '';
      for (const ch of TOUR_CHAPTERS) {
        let chStars = 0;
        for (let lv = ch.levelStart; lv <= ch.levelEnd; lv++) {
          chStars += tourProgress.levelStars[lv] ?? 0;
        }
        const chBtn = document.createElement('button');
        chBtn.type = 'button';
        chBtn.className = `frg-chapter-btn${ch.index === tourChapterIndex ? ' active' : ''}`;
        if (ch.index === tourChapterIndex) {
          chBtn.style.borderColor = ch.accentHex;
        }

        const nameSpan = document.createElement('span');
        nameSpan.textContent = `${ch.index + 1}. ${ch.shortName}`;

        const rangeSpan = document.createElement('span');
        rangeSpan.className = 'frg-chapter-range';
        rangeSpan.textContent = `Lv ${ch.levelStart}–${ch.levelEnd}`;

        const starSpan = document.createElement('span');
        starSpan.className = 'frg-chapter-stars';
        starSpan.textContent = `★ ${chStars}/${LEVELS_PER_CHAPTER * 3}`;

        chBtn.append(nameSpan, rangeSpan, starSpan);
        chBtn.addEventListener('click', () => this.cb.onSelectTourChapter(ch.index));
        this.chapterBar.appendChild(chBtn);
      }

      // Live level-by-level difficulty curve readout for the selected Tour level
      const lvForDiff = selectedTrack.isTour && selectedTrack.tourLevel ? selectedTrack.tourLevel : activeChapter.levelStart;
      const diffPct = Math.max(4, Math.round((lvForDiff / TOTAL_TOUR_LEVELS) * 100));
      const speedMult = (selectedTrack.pathSpeedScale ?? 1.0).toFixed(2);
      const timingScale = selectedTrack.timingScale ?? 1.0;
      const precisionLabel =
        timingScale >= 1.05
          ? 'Relaxed'
          : timingScale >= 0.96
          ? 'Standard'
          : timingScale >= 0.88
          ? 'Tight'
          : timingScale >= 0.82
          ? 'Elite'
          : 'Master';
      this.tourDiffRow.innerHTML = `
        <span>DIFFICULTY: <strong style="color:${selectedTrack.difficultyColor}">LV ${lvForDiff}/${TOTAL_TOUR_LEVELS}</strong></span>
        <span>TEMPO: <strong>${selectedTrack.bpm} BPM</strong></span>
        <span>SKATE SPEED: <strong>${speedMult}x</strong></span>
        <span>PRECISION: <strong>${precisionLabel}</strong></span>
      `;
      this.tourDiffFill.style.width = `${diffPct}%`;

      // 11-level tile grid for the active chapter
      this.trackGrid.className = 'frg-track-grid tour';
      this.trackGrid.innerHTML = '';
      const levels = getChapterLevels(tourChapterIndex);
      for (const lvTrack of levels) {
        const lvNum = lvTrack.tourLevel ?? 1;
        const unlocked = lvNum <= tourProgress.highestUnlockedLevel;
        const stars = tourProgress.levelStars[lvNum] ?? 0;
        const isSelected = selectedTrack.id === lvTrack.id;

        const tile = document.createElement('button');
        tile.type = 'button';
        tile.className = `frg-level-tile${isSelected ? ' selected' : ''}${!unlocked ? ' locked' : ''}`;
        tile.disabled = !unlocked;

        const numEl = document.createElement('div');
        numEl.className = 'frg-level-num';
        numEl.textContent = unlocked ? `${lvNum}` : `🔒${lvNum}`;

        const bpmEl = document.createElement('div');
        bpmEl.className = 'frg-level-bpm';
        bpmEl.textContent = `${lvTrack.bpm} BPM`;

        const starEl = document.createElement('div');
        starEl.className = 'frg-level-stars';
        const filled = '★'.repeat(stars);
        const empty = '☆'.repeat(3 - stars);
        starEl.innerHTML = `<span style="color:#ffe082">${filled}</span><span style="color:#48698c">${empty}</span>`;

        tile.append(numEl, bpmEl, starEl);
        if (unlocked) {
          tile.addEventListener('click', () => this.cb.onSelectTourLevel(lvNum));
        }
        this.trackGrid.appendChild(tile);
      }
    } else {
      this.trackGrid.className = stageTab === 'bonus' ? 'frg-track-grid bonus' : 'frg-track-grid';
      this.trackGrid.innerHTML = '';

      const appendTrackCard = (track: TrackDefinition) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `frg-track-card${track.isChallengeStage ? ' challenge' : ''}${
          selectedTrack.id === track.id ? ' selected' : ''
        }`;
        const nameEl = document.createElement('div');
        nameEl.className = 'frg-track-name';
        nameEl.textContent = track.isChallengeStage ? `⚡ ${track.shortTitle}` : track.shortTitle;

        const metaEl = document.createElement('div');
        metaEl.className = 'frg-track-meta';
        metaEl.style.color = track.difficultyColor;
        metaEl.textContent = track.isChallengeStage
          ? `UP TO ${track.challengeMaxSpeedMult ?? 3}x • ${track.bpm} BPM`
          : track.isBonus
          ? `${track.patternLabel ?? 'BONUS'} • ${track.bpm}`
          : `${track.difficulty.toUpperCase()} • ${track.bpm}`;

        btn.append(nameEl, metaEl);
        btn.addEventListener('click', () => this.cb.onSelectTrack(track.id));
        this.trackGrid.appendChild(btn);
      };

      if (stageTab === 'bonus') {
        for (const track of STANDARD_BONUS_TRACKS) {
          appendTrackCard(track);
        }
        const divider = document.createElement('div');
        divider.className = 'frg-bonus-divider';
        divider.textContent = '⚡ SPECIAL BONUS CHALLENGES • ROTATING ICE • HIGH-SPEED MULTIPLIERS';
        this.trackGrid.appendChild(divider);
        for (const track of CHALLENGE_TRACKS) {
          appendTrackCard(track);
        }
      } else {
        for (const track of CLASSIC_TRACKS) {
          appendTrackCard(track);
        }
      }
    }

    const durSec = Math.round(getTrackDurationSeconds(selectedTrack));
    if (selectedTrack.isTour) {
      this.trackDetailEl.textContent = `${selectedTrack.title.toUpperCase()} • ${selectedTrack.bpm} BPM • ${durSec}s`;
    } else if (selectedTrack.isChallengeStage) {
      this.trackDetailEl.textContent = `⚡ ${selectedTrack.title.toUpperCase()} • ${selectedTrack.bpm} BPM • UP TO ${selectedTrack.challengeMaxSpeedMult ?? 3}x SPEED`;
    } else if (selectedTrack.isBonus) {
      this.trackDetailEl.textContent = `${selectedTrack.title.toUpperCase()} • ${selectedTrack.bpm} BPM • ${durSec}s`;
    } else {
      this.trackDetailEl.textContent = `${selectedTrack.title.toUpperCase()} • ${selectedTrack.difficulty.toUpperCase()} • ${selectedTrack.bpm} BPM • ${durSec}s`;
    }
    this.trackDetailEl.style.color = selectedTrack.difficultyColor;

    const best = savedBests[selectedTrack.id];
    if (selectedTrack.isTour && selectedTrack.tourLevel && tourProgress) {
      const lvStars = tourProgress.levelStars[selectedTrack.tourLevel] ?? 0;
      const lvBest = tourProgress.levelBestScores[selectedTrack.tourLevel] ?? best?.bestScore ?? 0;
      if (lvBest > 0) {
        this.trackBestEl.textContent = `BEST: ${ytPlayables.formatNumber(lvBest)} • ${'★'.repeat(lvStars)}${'☆'.repeat(3 - lvStars)} • ${selectedTrack.patternLabel ?? ''}`;
      } else {
        this.trackBestEl.textContent = `${selectedTrack.tagline} • Complete to unlock Level ${Math.min(TOTAL_TOUR_LEVELS, selectedTrack.tourLevel + 1)}`;
      }
    } else if (best && best.bestScore > 0) {
      this.trackBestEl.textContent = `BEST: ${ytPlayables.formatNumber(best.bestScore)} • GRADE ${best.bestGrade} • MAX COMBO ${ytPlayables.formatNumber(best.bestMaxCombo)}`;
    } else {
      this.trackBestEl.textContent = selectedTrack.tagline;
    }
  }

  public refreshOutfits(progress: SavedOutfitProgress, selected: OutfitDefinition): void {
    const unlockedCount = progress.unlockedOutfitIds.length;
    this.outfitsBtn.textContent = `OUTFITS (${unlockedCount}/${OUTFITS.length})`;
    this.outfitSubEl.textContent = `EQUIPPED: ${selected.name.toUpperCase()} • ${unlockedCount}/${OUTFITS.length} UNLOCKED • SCORE ${ytPlayables.formatNumber(progress.totalScore)}`;

    this.outfitGrid.innerHTML = '';
    for (const outfit of OUTFITS) {
      const unlocked = progress.unlockedOutfitIds.includes(outfit.id);
      const equipped = selected.id === outfit.id;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `frg-outfit-card${equipped ? ' equipped' : ''}${!unlocked ? ' locked' : ''}`;

      const swatch = document.createElement('div');
      swatch.className = 'frg-swatch';
      if (outfit.prismCycle) {
        swatch.style.background = 'conic-gradient(#7ef4ff, #ffa3e8, #ffe680, #c2a8ff, #7ef4ff)';
      } else {
        const c1 = `#${outfit.swatchPrimary.toString(16).padStart(6, '0')}`;
        const c2 = `#${outfit.swatchSecondary.toString(16).padStart(6, '0')}`;
        swatch.style.background = `linear-gradient(135deg, ${c1} 0%, ${c2} 100%)`;
      }

      const nameEl = document.createElement('div');
      nameEl.className = 'frg-outfit-name';
      nameEl.textContent = outfit.name;

      const statusEl = document.createElement('div');
      statusEl.className = 'frg-outfit-status';
      statusEl.textContent = equipped
        ? 'EQUIPPED'
        : unlocked
        ? outfit.tagline
        : formatOutfitUnlockProgress(outfit, progress);
      if (equipped) statusEl.style.color = '#ffe082';

      card.append(swatch, nameEl, statusEl);
      card.addEventListener('click', () => this.cb.onSelectOutfit(outfit.id));
      this.outfitGrid.appendChild(card);
    }
  }

  public refreshTrophies(saved: SavedAchievements): void {
    const unlockedCount = saved.unlockedIds.length;
    this.trophiesBtn.textContent = `TROPHIES (${unlockedCount}/${ACHIEVEMENTS.length})`;
    this.trophySubEl.textContent = `${unlockedCount}/${ACHIEVEMENTS.length} BADGES UNLOCKED • TOTAL BEATS HIT: ${ytPlayables.formatNumber(saved.stats.totalBeatsHit)}`;

    this.trophyGrid.innerHTML = '';
    for (const ach of ACHIEVEMENTS) {
      const unlocked = saved.unlockedIds.includes(ach.id);
      const card = document.createElement('div');
      card.className = `frg-trophy-card${unlocked ? ' unlocked' : ''}`;

      const iconBox = document.createElement('div');
      iconBox.className = 'frg-badge-medallion';
      if (unlocked) {
        iconBox.style.borderColor = ach.accentHex;
        iconBox.style.boxShadow = `0 0 12px ${ach.accentHex}55`;
      }
      iconBox.innerHTML = getBadgeSvg(ach.icon, ach.accentHex, unlocked);

      const textWrap = document.createElement('div');
      const titleEl = document.createElement('div');
      titleEl.className = 'frg-trophy-title';
      titleEl.textContent = ach.title;

      const reqEl = document.createElement('div');
      reqEl.className = 'frg-trophy-req';
      reqEl.textContent = formatAchievementProgress(ach, saved);
      if (unlocked) reqEl.style.color = ach.accentHex;

      textWrap.append(titleEl, reqEl);
      card.append(iconBox, textWrap);
      this.trophyGrid.appendChild(card);
    }
  }

  public updateHud(
    stats: RoutineStats,
    sectionName: string,
    progress01: number,
    beatPulse: number,
    comboTier: number,
    isChallengeStage = false
  ): void {
    this.hudScoreVal.textContent = ytPlayables.formatNumber(stats.score);
    this.hudAccVal.textContent = `ACC ${stats.accuracy.toFixed(1)}%`;
    this.hudSectionVal.textContent = sectionName.toUpperCase();
    this.hudProgFill.style.width = `${Math.round(Math.max(0, Math.min(1, progress01)) * 1000) / 10}%`;

    this.hudComboVal.textContent = String(stats.combo);
    this.hudComboVal.style.color =
      comboTier >= 3 ? '#f4a8ff' : comboTier === 2 ? '#7ef2ff' : comboTier === 1 ? '#7ef2c8' : '#ffffff';

    this.hudMultVal.textContent = `x${stats.multiplier}`;
    this.hudMultVal.style.color =
      stats.multiplier >= 4 ? '#ffe082' : stats.multiplier >= 2 ? '#78f3ff' : '#a9dcff';

    this.hudSpeedPill.classList.toggle('visible', isChallengeStage);
    this.hudSpeedPill.style.display = isChallengeStage ? 'inline-flex' : 'none';
    if (isChallengeStage) {
      const sm = stats.speedMultiplier;
      this.hudSpeedPill.classList.toggle('tier2', sm === 2);
      this.hudSpeedPill.classList.toggle('tier3', sm === 3);
      this.hudSpeedPill.classList.toggle('tier4', sm >= 4);
      this.hudSpeedPill.textContent =
        sm >= 4
          ? '⚡ 4x SUPERNOVA'
          : sm === 3
          ? '⚡ 3x HYPER SPEED'
          : sm === 2
          ? '⚡ 2x OVERDRIVE'
          : '⚡ SPEED 1x';
    }

    this.hudEnergyFill.style.width = `${Math.round(Math.max(0.05, Math.min(1, stats.energy)) * 100)}%`;
    this.hudEnergyFill.classList.toggle('high', stats.energy > 0.72);
    this.hudBeatDot.style.transform = `scale(${(0.85 + beatPulse * 0.55).toFixed(2)})`;
  }

  public spawnSpeedMultiplierBanner(speedMult: number): void {
    if (speedMult < 2) return;
    const label =
      speedMult >= 4
        ? '⚡ 4x SUPERNOVA MULTIPLIER!'
        : speedMult === 3
        ? '⚡ 3x HYPER SPEED MULTIPLIER!'
        : '⚡ 2x SPEED OVERDRIVE!';
    const color = speedMult >= 4 ? '#ff8ae4' : speedMult === 3 ? '#ffe066' : '#5cf2c8';

    const el = document.createElement('div');
    el.className = 'frg-streak-banner';
    el.style.color = color;
    el.textContent = label;
    this.popupLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 1200);
  }

  public spawnJudgementPopup(
    judgement: JudgementType,
    multiplier: number,
    screenX: number,
    screenY: number
  ): void {
    const label =
      judgement === 'PERFECT'
        ? 'PERFECT!'
        : judgement === 'GREAT'
        ? 'GREAT!'
        : judgement === 'GOOD'
        ? 'GOOD'
        : 'MISS';
    const color =
      judgement === 'PERFECT'
        ? '#ffe97a'
        : judgement === 'GREAT'
        ? '#5cf2c8'
        : judgement === 'GOOD'
        ? '#9ed4ff'
        : '#ff8a9b';
    const fontSize =
      judgement === 'PERFECT'
        ? '32px'
        : judgement === 'GREAT'
        ? '27px'
        : judgement === 'GOOD'
        ? '23px'
        : '22px';

    const stagger = ((this.popupStagger++ % 3) - 1) * 16;
    const x = Math.max(80, Math.min(window.innerWidth - 80, screenX + stagger));
    const y = Math.max(96, Math.min(window.innerHeight - 100, screenY - 12));

    // Replace any active judgment popup so consecutive hits/misses stay crisp and never overlap
    this.popupLayer.querySelectorAll('.frg-judge-pop').forEach((node) => node.remove());

    const el = document.createElement('div');
    el.className = 'frg-judge-pop';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = color;
    el.style.fontSize = fontSize;
    const suffix = judgement === 'PERFECT' && multiplier >= 2 ? ` x${multiplier}` : '';
    el.textContent = `${label}${suffix}`;

    this.popupLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 680);
  }

  public updateFreestyleMeter(active: boolean, progress01: number): void {
    this.hudSpinMeter.classList.toggle('visible', active);
    if (!active) return;
    const pct = Math.round(Math.max(0, Math.min(1, progress01)) * 100);
    this.hudSpinFill.style.width = `${pct}%`;
    this.hudSpinLabel.textContent =
      progress01 >= 0.72 ? 'RELEASE FOR AERIAL LEAP!' : 'FREESTYLE SPIN • HOLD!';
  }

  public spawnFreestylePopup(
    title: string,
    bonusText: string,
    colorHex: string,
    screenX: number,
    screenY: number
  ): void {
    const x = Math.max(96, Math.min(window.innerWidth - 96, screenX));
    const y = Math.max(108, Math.min(window.innerHeight - 110, screenY - 34));

    this.popupLayer.querySelectorAll('.frg-freestyle-pop').forEach((node) => node.remove());

    const el = document.createElement('div');
    el.className = 'frg-freestyle-pop';
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.color = colorHex;
    el.style.fontSize = '30px';
    el.innerHTML = `<div>${title}</div><div style="font-size:16px;color:#ffffff;letter-spacing:1.2px">${bonusText}</div>`;

    this.popupLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 980);
  }

  public spawnStreakBanner(tier: number): void {
    const label =
      tier >= 3 ? 'AURORA OVERDRIVE!' : tier === 2 ? 'CRYSTAL SURGE!' : 'FROST SPARK!';
    const color = tier >= 3 ? '#f4a8ff' : tier === 2 ? '#7ef2ff' : '#7ef2c8';

    const el = document.createElement('div');
    el.className = 'frg-streak-banner';
    el.style.color = color;
    el.textContent = label;
    this.popupLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 1200);
  }

  public queueAchievementToast(ach: AchievementDefinition): void {
    this.toastQueue.push(ach);
    if (!this.toastActive) {
      this.showNextToast();
    }
  }

  private showNextToast(): void {
    const next = this.toastQueue.shift();
    if (!next) {
      this.toastActive = false;
      return;
    }
    this.toastActive = true;
    this.toastEl.style.borderColor = next.accentHex;
    this.toastIconEl.style.borderColor = next.accentHex;
    this.toastIconEl.innerHTML = getBadgeSvg(next.icon, next.accentHex, true);
    this.toastTitleEl.textContent = next.title.toUpperCase();
    this.toastEl.classList.add('show');

    window.setTimeout(() => {
      this.toastEl.classList.remove('show');
      window.setTimeout(() => this.showNextToast(), 360);
    }, 2400);
  }

  public showResults(
    track: TrackDefinition,
    stats: RoutineStats,
    isNewBest: boolean,
    newOutfits: OutfitDefinition[],
    newAchievements: AchievementDefinition[],
    tourResult?: { starsEarned: number; hasNextLevel: boolean; nextLevelUnlocked: boolean },
    duelSummary?: DuelSummary
  ): void {
    this.resultsTrackEl.textContent = track.isTour
      ? `${track.title.toUpperCase()} • ${track.tourChapterName?.toUpperCase() ?? 'TOUR'} • ${track.bpm} BPM`
      : `${track.title.toUpperCase()} • ${track.difficulty.toUpperCase()} • ${track.bpm} BPM`;
    this.resultsTrackEl.style.color = track.difficultyColor;

    if (duelSummary) {
      const outcomeTitle =
        duelSummary.outcome === 'WIN'
          ? `DUEL VICTORY! (+${ytPlayables.formatNumber(duelSummary.margin)})`
          : duelSummary.outcome === 'LOSE'
          ? `RIVAL VICTORY (${ytPlayables.formatNumber(duelSummary.margin)})`
          : 'PHOTO FINISH TIE!';
      const outcomeColor =
        duelSummary.outcome === 'WIN'
          ? '#7ef2c8'
          : duelSummary.outcome === 'LOSE'
          ? '#d6a4ff'
          : '#ffe484';
      this.resultsDuelBox.innerHTML = `
        <div class="frg-results-duel-title" style="color:${outcomeColor}">${outcomeTitle}</div>
        <div class="frg-results-duel-scores">YOU ${ytPlayables.formatNumber(duelSummary.playerScore)} &nbsp;VS&nbsp; ${duelSummary.rivalName} ${ytPlayables.formatNumber(duelSummary.rivalScore)} (${duelSummary.rivalAccuracy.toFixed(1)}% • GRADE ${duelSummary.rivalGrade})</div>
      `;
      this.resultsDuelBox.classList.add('visible');
    } else {
      this.resultsDuelBox.classList.remove('visible');
      this.resultsDuelBox.innerHTML = '';
    }

    if (tourResult && track.isTour) {
      const s = Math.max(1, Math.min(3, tourResult.starsEarned));
      this.resultsStarsEl.innerHTML = `<span style="color:#ffe082">${'★'.repeat(s)}</span><span style="color:#3e5c7d">${'☆'.repeat(3 - s)}</span>`;
      this.resultsStarsEl.style.display = 'block';
      this.nextLevelBtn.style.display =
        tourResult.hasNextLevel && tourResult.nextLevelUnlocked ? 'inline-block' : 'none';
      if (track.tourLevel) {
        this.nextLevelBtn.textContent = `LEVEL ${track.tourLevel + 1} →`;
      }
    } else {
      this.resultsStarsEl.style.display = 'none';
      this.nextLevelBtn.style.display = 'none';
    }

    const gradeColor =
      stats.grade === 'S'
        ? '#ffe082'
        : stats.grade === 'A'
        ? '#78f3ff'
        : stats.grade === 'B'
        ? '#a7d8ff'
        : '#ffb3c7';
    this.resultsGradeEl.textContent = stats.grade;
    this.resultsGradeEl.style.color = gradeColor;

    this.resultsScoreEl.textContent = ytPlayables.formatNumber(stats.score);
    this.resultsNewBestEl.style.display = isNewBest ? 'inline-block' : 'none';
    this.resultsMetaEl.textContent = `MAX COMBO ${ytPlayables.formatNumber(stats.maxCombo)}  |  ACCURACY ${stats.accuracy.toFixed(1)}%`;
    this.resultsBreakEl.textContent = `PERFECT ${stats.counts.PERFECT}  •  GREAT ${stats.counts.GREAT}  •  GOOD ${stats.counts.GOOD}  •  MISS ${stats.counts.MISS}`;

    if (newOutfits.length > 0) {
      this.resultsUnlockEl.textContent = `NEW OUTFIT UNLOCKED: ${newOutfits.map((o) => o.name.toUpperCase()).join(', ')}!`;
      this.resultsUnlockEl.style.color = '#7ef2c8';
      this.resultsUnlockEl.style.display = 'block';
    } else if (newAchievements.length > 0) {
      this.resultsUnlockEl.textContent = `BADGE UNLOCKED: ${newAchievements.map((a) => a.title.toUpperCase()).join(', ')}!`;
      this.resultsUnlockEl.style.color = '#ffe082';
      this.resultsUnlockEl.style.display = 'block';
    } else if (tourResult && tourResult.hasNextLevel && tourResult.nextLevelUnlocked && track.tourLevel) {
      this.resultsUnlockEl.textContent = `LEVEL ${track.tourLevel + 1} UNLOCKED!`;
      this.resultsUnlockEl.style.color = '#7ce8ff';
      this.resultsUnlockEl.style.display = 'block';
    } else {
      this.resultsUnlockEl.style.display = 'none';
    }
  }

  public clearPopups(): void {
    this.popupLayer.innerHTML = '';
  }

  public destroy(): void {
    this.root.remove();
  }
}
