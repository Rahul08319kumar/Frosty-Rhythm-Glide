import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { RhythmAudioEngine } from '../audio/RhythmAudioEngine';
import { createRoutineChart, getSectionName, getSkaterPose } from '../rhythm/Choreography';
import { GhostRivalEngine } from '../rhythm/GhostRival';
import { JudgementSystem } from '../rhythm/JudgementSystem';
import {
  DEFAULT_TRACK_ID,
  getTrackById,
  TRACKS,
  type TrackDefinition,
  type TrackId,
} from '../rhythm/Tracks';
import {
  computeTourStars,
  getTourLevel,
  getTourLevelById,
  TOTAL_TOUR_LEVELS,
  TOUR_CHAPTERS,
} from '../rhythm/TourLevels';
import {
  computeUnlockedOutfits,
  getOutfitById,
  OUTFITS,
  type OutfitDefinition,
  type OutfitId,
} from '../rhythm/Outfits';
import {
  createDefaultAchievements,
  evaluateAchievements,
  type AchievementDefinition,
  type SavedAchievements,
} from '../rhythm/Achievements';
import {
  createDefaultOutfitProgress,
  createDefaultTourProgress,
  flushCloudSaveNow,
  getOverallBestScore,
  getTotalTourStars,
  hydrateCloudSave,
  loadCustomRoutines,
  loadOutfitProgress,
  loadSavedAchievements,
  loadSavedTrackBests,
  loadTourProgress,
  saveAchievements,
  saveCustomRoutines,
  saveOutfitProgress,
  saveTourProgress,
  saveTrackBests,
  triggerHaptic,
  type SavedBest,
  type SavedOutfitProgress,
  type SavedTourProgress,
  type SavedTrackBests,
} from '../platform';
import { REWARD_IDS, ytPlayables } from '../ytPlayables';
import { CustomTunesOverlay } from '../ui/CustomTunesOverlay';
import { RoutineEditorOverlay } from '../ui/RoutineEditorOverlay';
import { GameUIOverlay } from '../ui/GameUIOverlay';
import { getPhotoFilterById, PhotoModeOverlay } from '../ui/PhotoModeOverlay';
import { ArenaWorld } from '../three/ArenaWorld';
import { SkaterRig3D } from '../three/SkaterRig3D';
import { RhythmVisuals3D, rinkNormToWorld } from '../three/RhythmVisuals3D';
import { warmupShaders } from '../three/ShaderWarmup';
import type {
  BeatNote,
  CustomRoutineMarker,
  DuelSummary,
  GameScreen,
  GameStateSnapshot,
  GraphicsQuality,
  PhotoFilterPreset,
  PhotoModeSettings,
  SavedCustomRoutinesMap,
  SkaterFlourishState,
  SlowMoReason,
  SoundtrackThemeId,
  WeatherState,
} from '../types';

const COLOR_PERFECT = 0xffe484;
const COLOR_GREAT = 0x5cf2c8;
const COLOR_GOOD = 0x9ed4ff;
const COLOR_MISS = 0xff7b9c;

export class RinkScene3D {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private timer = new THREE.Timer();

  private arena: ArenaWorld;
  private skater: SkaterRig3D;
  private rivalSkater: SkaterRig3D;
  private visuals: RhythmVisuals3D;
  private ui: GameUIOverlay;
  private photoModeOverlay: PhotoModeOverlay;
  private customTunesOverlay: CustomTunesOverlay;
  private routineEditorOverlay: RoutineEditorOverlay;
  private orbitControls: OrbitControls;

  private audio = new RhythmAudioEngine();
  private judgements = new JudgementSystem();
  private ghostRival = new GhostRivalEngine();

  // Game state
  private selectedTrack: TrackDefinition = getTourLevel(1);
  private stageTab: 'tour' | 'classic' | 'bonus' = 'tour';
  private tourChapterIndex = 0;
  private tourProgress: SavedTourProgress = createDefaultTourProgress();
  private savedTrackBests: SavedTrackBests = {};
  private outfitProgress: SavedOutfitProgress = createDefaultOutfitProgress();
  private selectedOutfit: OutfitDefinition = getOutfitById(this.outfitProgress.equippedOutfitId);
  private savedAchievements: SavedAchievements = createDefaultAchievements();
  private savedCustomRoutines: SavedCustomRoutinesMap = {};

  private screen: GameScreen = 'title';
  private isPaused = false;
  private outfitMenuOpen = false;
  private trophyRoomOpen = false;
  private customTunesOpen = false;
  private routineEditorOpen = false;
  private ready = false;
  private graphicsQuality: GraphicsQuality = 'ultra';
  private soundtrackTheme: SoundtrackThemeId = 'auto';
  private rivalDuelEnabled = false;
  private lastDuelSummary: DuelSummary | null = null;
  private lastWeatherState: WeatherState = 'calm';
  private lastSpeedMultiplier = 1;

  // Frozen Photo Mode state
  private photoModeActive = false;
  private photoWasPausedBefore = false;
  private photoSavedCamPos = new THREE.Vector3();
  private photoSavedCamQuat = new THREE.Quaternion();
  private photoSavedFov = 46;
  private photoSavedExposure = 1.14;
  private photoSavedBloom = 0.16;
  private photoSettings: PhotoModeSettings = {
    filter: 'crisp_ice',
    exposure: 1.14,
    keyLight: 1.9,
    rimLight: 1.5,
    spotlight: 44,
    bloom: 0.16,
    vignette: 0.24,
    fov: 46,
  };

  // Dramatic Slow-Motion Replay Camera state
  private slowMoTimer = 0;
  private slowMoDuration = 1.9;
  private slowMoReason: SlowMoReason = 'none';
  private slowMoBlend = 0;
  private slowMoOrbitStartAngle = 0;
  private slowMoSparkleAccum = 0;
  private pendingQuadSlowMo = false;
  private flawlessFinishSlowMoTriggered = false;

  // Timing & animation state
  private elapsedClock = 0;
  private titleClock = 0;
  private finishDelayTimer = 0;
  private resultsUnlockTimer = 0;
  private lastBeatFloor = -1;
  private beatPulse = 0;
  private lastSimSongTime = 0;
  private lastComboTier = 0;
  private comboEdgePulse = 0;
  private crystalSurgeTimer = 0;
  private perfectTrailBoostTimer = 0;
  private carveSprayCooldown = 0;
  private isNewBest = false;
  private newlyUnlockedOutfits: OutfitDefinition[] = [];
  private newlyUnlockedAchievements: AchievementDefinition[] = [];

  // Freestyle spin hold & aerial jump state
  private isInputHeld = false;
  private activeHoldNote: BeatNote | null = null;
  private holdTickAccum = 0;
  private freestyleSpinAngle = 0;
  private freestyleSpinSpeed = 0;
  private currentHoldProgress = 0;
  private perfectStreakCounter = 0;

  // Skater world pose & dual-blade tracking
  private skaterWorldX = 0;
  private skaterWorldZ = 0;
  private skaterAngle = 0;
  private skaterSpeed = 0.6;
  private skaterJumpHeight = 0;
  private activeFlourish: SkaterFlourishState = 'none';
  private flourishTimer = 0;
  private flourishDuration = 0.4;
  private handLeftPos = new THREE.Vector3();
  private handRightPos = new THREE.Vector3();
  private bladeLeftPos = new THREE.Vector3();
  private bladeRightPos = new THREE.Vector3();
  private rivalBladeLeftPos = new THREE.Vector3();
  private rivalBladeRightPos = new THREE.Vector3();

  // Dynamic 3/4 cinematic chase / broadcast camera state with combo swoops & close-up spins
  private cameraMode: 'chase' | 'broadcast' = 'chase';
  private camTargetPos = new THREE.Vector3(0, 5.2, 15.2);
  private camLookTarget = new THREE.Vector3(0, 1.75, -1.5);
  private camZoomKick = 0;
  private camMilestoneZoom = 0;
  private camSwayRoll = 0;
  private camShakeTimer = 0;
  private camShakeIntensity = 0;
  private camSwoopStyle: 'none' | 'perfect_swoop' | 'combo_spin' | 'freestyle_closeup' | 'aerial_swoop' = 'none';
  private camSwoopTimer = 0;
  private camSwoopDuration = 1.0;
  private camSwoopDir = 1;
  private camOrbitAngle = 0;
  private camCloseUpBlend = 0;
  private camFovOffset = 0;
  private camFovPulse = 0;
  private tempVec3 = new THREE.Vector3();

  // Gamepad edge trigger
  private prevGamepadPressed = false;
  private rafId: number | null = null;

  // YouTube Playables SDK lifecycle, ads, and system state
  private systemPaused = false;
  private pausedBySystem = false;
  private adInProgress = false;
  private completedRuns = 0;
  private lastInterstitialMs = 0;
  private lastSentBestScore = 0;
  private encoreBonusClaimedThisRun = false;
  private lastCompletedStats: import('../types').RoutineStats | null = null;
  private lastTourResult?: {
    starsEarned: number;
    hasNextLevel: boolean;
    nextLevelUnlocked: boolean;
  };
  private ytUnsubs: Array<() => void> = [];

  constructor(container: HTMLElement) {
    ytPlayables.installHealthHooks();
    this.container = container;
    this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());

    // 1. Ultra-Crisp High-DPI antialiased WebGLRenderer with ACESFilmic HDR tone mapping & crisp shadows
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const dpr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Handle WebGL context loss gracefully
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      (e) => {
        e.preventDefault();
        ytPlayables.logWarning();
      },
      false
    );

    // 2. Scene & unmistakable 3/4 cinematic perspective camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.5, 180);
    this.camera.position.set(0, 5.2, 15.2);
    this.camera.lookAt(0, 1.75, -1.5);

    this.orbitControls = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbitControls.enabled = false;
    this.orbitControls.enableDamping = true;
    this.orbitControls.dampingFactor = 0.08;
    this.orbitControls.enablePan = true;
    this.orbitControls.enableZoom = true;
    this.orbitControls.minDistance = 2.6;
    this.orbitControls.maxDistance = 24;
    this.orbitControls.maxPolarAngle = Math.PI * 0.492;
    this.orbitControls.minPolarAngle = 0.14;

    // 3. Crisp 4x MSAA HDR Selective Bloom Post-Processing Pipeline (zero aliasing, zero washout)
    const rtWidth = Math.max(1, Math.floor(window.innerWidth * dpr));
    const rtHeight = Math.max(1, Math.floor(window.innerHeight * dpr));
    const msaaTarget = new THREE.WebGLRenderTarget(rtWidth, rtHeight, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    this.composer = new EffectComposer(this.renderer, msaaTarget);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(window.innerWidth, window.innerHeight);
    const renderPass = new RenderPass(this.scene, this.camera);
    const bloomScale = 0.5;
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, Math.floor(window.innerWidth * bloomScale)),
        Math.max(1, Math.floor(window.innerHeight * bloomScale))
      ),
      0.22, // crisp selective bloom on spotlights, aurora & diamond speculars
      0.30, // tight halo radius so 8K ice & skater details stay razor-sharp
      0.94  // high threshold preserves dark stadium contrast without washing out details
    );
    const outputPass = new OutputPass();
    this.composer.addPass(renderPass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(outputPass);

    // 4. Build 3D world, articulated skater, ghost rival skater, and rhythm visuals
    this.arena = new ArenaWorld(this.scene, this.renderer);
    this.skater = new SkaterRig3D(this.scene);
    this.rivalSkater = new SkaterRig3D(this.scene, { ghostMode: true });
    this.rivalSkater.setVisible(false);
    this.visuals = new RhythmVisuals3D(this.scene);

    // 5. Build UI Overlays (full feature parity + 55-Level Tour + Rival Duel + Ultra 8K Toggle + Photo Mode)
    this.ui = new GameUIOverlay({
      onSelectTrack: (id) => this.selectTrack(id, true),
      onStartRoutine: () => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        this.startRoutine();
      },
      onOpenCustomTunes: () => this.openCustomTunes(),
      onOpenOutfits: () => this.openOutfitMenu(),
      onCloseOutfits: () => this.closeOutfitMenu(),
      onSelectOutfit: (id) => this.selectOutfit(id, true),
      onRewardedOutfitUnlock: () => void this.handleRewardedOutfitUnlock(),
      onOpenTrophies: () => this.openTrophyRoom(),
      onCloseTrophies: () => this.closeTrophyRoom(),
      onToggleMute: () => this.audio.toggleMute(),
      onTogglePause: () => this.togglePause(),
      onRestartRoutine: () => {
        if (!this.ready || this.systemPaused || this.adInProgress) return;
        this.startRoutine();
      },
      onReturnToTitle: () => this.returnToTitle(),
      onResultsReplay: () => void this.handleResultsReplayWithAd(),
      onResultsReturnToTitle: () => void this.handleResultsReturnToTitleWithAd(),
      onSwitchStageTab: (tab) => this.switchStageTab(tab),
      onSelectTourChapter: (chIdx) => this.selectTourChapter(chIdx),
      onSelectTourLevel: (lvNum) => this.selectTourLevel(lvNum, true),
      onNextTourLevel: () => void this.handleResultsNextTourLevelWithAd(),
      onRewardedEncoreBonus: () => void this.handleRewardedEncoreBonus(),
      onToggleRivalDuel: () => this.toggleRivalDuel(),
      onToggleGraphicsQuality: () => this.toggleGraphicsQuality(),
      onCycleSoundtrackTheme: () => this.cycleSoundtrackTheme(),
      onOpenPhotoMode: () => this.enterPhotoMode(),
    });

    this.photoModeOverlay = new PhotoModeOverlay({
      onSettingsChange: (settings) => this.applyPhotoSettings(settings),
      onCaptureSnapshot: () => this.capturePhotoSnapshot(),
      onResetView: () => this.resetPhotoView(),
      onToggleUiHidden: () => {
        this.audio.playUiClick();
      },
      onResume: () => this.exitPhotoMode(),
    });

    this.customTunesOverlay = new CustomTunesOverlay({
      decodeAudioFile: (buf) => this.audio.decodeAudioFile(buf),
      setCustomAudioBuffer: (buf) => this.audio.setCustomAudioBuffer(buf),
      startSynthPreview: (track) => this.audio.startSynthPreview(track),
      updateSynthPreview: (track) => this.audio.updateSynthPreview(track),
      stopSynthPreview: () => this.audio.stopSynthPreview(),
      isPreviewing: () => this.audio.isPreviewing(),
      playUiClick: () => this.audio.playUiClick(),
      getSavedRoutineMarkers: (key) => this.savedCustomRoutines[key]?.markers,
      onOpenRoutineEditor: (track, key) => this.openRoutineEditorFor(track, key),
      onStartCustomTrack: (track) => this.startCustomTrack(track),
      onClose: () => this.closeCustomTunes(),
    });

    this.routineEditorOverlay = new RoutineEditorOverlay({
      startEditorPreview: (track, startSec) => this.audio.startEditorPreview(track, startSec),
      stopEditorPreview: () => this.audio.stopEditorPreview(),
      getEditorPreviewTime: () => this.audio.getEditorPreviewTime(),
      isEditorPreviewPlaying: () => this.audio.isEditorPreviewPlaying(),
      playUiClick: () => this.audio.playUiClick(),
      playEditorMarkerTick: (isHold) => this.audio.playEditorMarkerTick(isHold),
      getCustomAudioBuffer: () => this.audio.getCustomAudioBuffer(),
      onSave: (routineKey, markers) => this.saveCustomRoutineChart(routineKey, markers),
      onClose: () => this.closeRoutineEditor(),
    });

    this.arena.applyStageTheme(this.selectedTrack.theme);
    this.ui.refreshTitleTracks(
      this.stageTab,
      this.selectedTrack,
      this.savedTrackBests,
      this.tourChapterIndex,
      this.tourProgress
    );
    this.ui.setRivalDuelEnabled(this.rivalDuelEnabled);
    this.ui.setGraphicsQuality(this.graphicsQuality);
    this.ui.setSoundtrackTheme(this.soundtrackTheme);
    this.ui.refreshOutfits(this.outfitProgress, this.selectedOutfit);
    this.ui.refreshTrophies(this.savedAchievements);
    this.ui.setMutedState(this.audio.isEffectivelyMuted());
    this.syncOutfitRewardButton();
    this.syncModalVisibility();

    this.bindEvents();
    this.registerWindowHandle();
  }

  public async init(): Promise<void> {
    this.ytUnsubs.push(
      ytPlayables.onAudioEnabledChange((isAudioEnabled) => {
        this.audio.setSystemAudioEnabled(isAudioEnabled);
        this.ui.setMutedState(this.audio.isEffectivelyMuted());
      }),
      ytPlayables.onPause(() => {
        this.handleSystemPause();
      }),
      ytPlayables.onResume(() => {
        this.handleSystemResume();
      })
    );

    const loadSafe = async (fn: () => Promise<void>) => {
      try {
        await fn();
      } catch {
        ytPlayables.logWarning();
      }
    };

    const hydrateProgression = async () => {
      await hydrateCloudSave();
      const [bests, tourProg, customRoutines] = await Promise.all([
        loadSavedTrackBests(),
        loadTourProgress(),
        loadCustomRoutines(),
      ]);
      const loadedOutfits = await loadOutfitProgress(bests);
      const loadedAchievements = await loadSavedAchievements(bests, loadedOutfits);
      return { bests, tourProg, customRoutines, loadedOutfits, loadedAchievements };
    };

    // Load 3D GLB models, PBR textures, YouTube language, and cloud progression in parallel
    const [, , , , progression] = await Promise.all([
      loadSafe(() => this.arena.loadAssets()),
      loadSafe(() => this.skater.loadModel()),
      loadSafe(() => this.visuals.loadAssets()),
      ytPlayables.getLanguage(),
      hydrateProgression(),
    ]);

    this.savedTrackBests = progression.bests;
    this.tourProgress = progression.tourProg;
    this.savedCustomRoutines = progression.customRoutines;
    this.outfitProgress = progression.loadedOutfits;
    this.selectedOutfit = getOutfitById(progression.loadedOutfits.equippedOutfitId);
    this.savedAchievements = progression.loadedAchievements;

    if (this.stageTab === 'tour' && this.selectedTrack.isTour) {
      const latestUnlocked = getTourLevel(this.tourProgress.highestUnlockedLevel);
      this.selectedTrack = latestUnlocked;
      this.tourChapterIndex = latestUnlocked.tourChapterIndex ?? 0;
    }

    this.customTunesOverlay.refreshRoutineBadges();
    if (this.selectedTrack.theme.arenaThemeId && this.selectedTrack.theme.arenaThemeId !== this.arena.getActiveThemeId()) {
      this.arena.applyStageTheme(this.selectedTrack.theme);
    }
    this.skater.applyOutfit(this.selectedOutfit, 0);
    this.rivalSkater.setVisible(false);
    this.ui.refreshTitleTracks(
      this.stageTab,
      this.selectedTrack,
      this.savedTrackBests,
      this.tourChapterIndex,
      this.tourProgress
    );
    this.ui.refreshOutfits(this.outfitProgress, this.selectedOutfit);
    this.ui.refreshTrophies(this.savedAchievements);
    this.syncOutfitRewardButton();

    this.audio.setSystemAudioEnabled(ytPlayables.isAudioEnabled());
    this.ui.setMutedState(this.audio.isEffectivelyMuted());

    const initialOverallBest = getOverallBestScore(
      this.savedTrackBests,
      this.tourProgress,
      this.savedAchievements
    );
    if (initialOverallBest > 0) {
      this.syncBestScoreToYouTube(initialOverallBest);
    }

    // Position skater cleanly on the opening figure-8 and compile active scene shaders once
    this.stepSimulation(0.016, true);
    try {
      await warmupShaders({
        renderer: this.renderer,
        scene: this.scene,
        camera: this.camera,
        composer: this.composer,
        textures: [...this.arena.texturesToWarmup, ...this.visuals.texturesToWarmup],
        includeHidden: false,
      });
    } catch {
      ytPlayables.logWarning();
    }

    ytPlayables.notifyFirstFrameReady();
    this.ready = true;
    this.ui.setReady();
    ytPlayables.notifyGameReady();

    // Stream hi-res skybox, PBR ice maps, and Ghost Rival in the background after gameReady()
    void this.arena.loadDetailTexturesInBackground(() => ytPlayables.logWarning());

    // Load Ghost Rival model in the background after gameReady() so startup stays snappy
    void loadSafe(async () => {
      await this.rivalSkater.loadModel();
      this.rivalSkater.applyOutfit(this.selectedOutfit, this.elapsedClock);
      this.rivalSkater.setVisible(
        this.rivalDuelEnabled && (this.screen === 'playing' || this.screen === 'title')
      );
    });

    // Start render loop
    this.startLoop();
  }

  private startLoop(): void {
    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      this.timer.update(now);
      const dt = Math.min(0.05, Math.max(0.001, this.timer.getDelta()));
      if (this.photoModeActive) {
        this.orbitControls.update();
        // Clamp orbit target inside the rink arena so panning stays framed on the world
        this.orbitControls.target.x = THREE.MathUtils.clamp(this.orbitControls.target.x, -15, 15);
        this.orbitControls.target.y = THREE.MathUtils.clamp(this.orbitControls.target.y, 0.35, 6.5);
        this.orbitControls.target.z = THREE.MathUtils.clamp(this.orbitControls.target.z, -10, 10);
      } else if (!this.isPaused && !this.systemPaused && !this.adInProgress) {
        this.stepSimulation(dt, false);
      }
      this.composer.render();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('blur', this.onWindowBlur);
    this.renderer.domElement.addEventListener('pointerdown', this.onCanvasPointerDown);
  }

  private getTargetPixelRatio(): number {
    const raw = window.devicePixelRatio || 1;
    const isCoarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
    if (this.graphicsQuality === 'ultra') {
      return isCoarse ? Math.min(raw, 2.0) : Math.min(raw, 3.0);
    }
    return Math.min(raw, 1.5);
  }

  private applyGraphicsQuality(): void {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = this.getTargetPixelRatio();
    const isUltra = this.graphicsQuality === 'ultra';

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);

    const bloomScale = isUltra ? 0.75 : 0.5;
    this.bloomPass.resolution.set(
      Math.max(1, Math.floor(w * bloomScale)),
      Math.max(1, Math.floor(h * bloomScale))
    );
    this.bloomPass.strength = isUltra ? 0.16 : 0.15;
    this.bloomPass.radius = isUltra ? 0.26 : 0.30;
    this.bloomPass.threshold = isUltra ? 0.96 : 0.94;

    this.arena.setGraphicsQuality(this.graphicsQuality);
    this.skater.setUltraDetail(isUltra);
    this.ui.setGraphicsQuality(this.graphicsQuality);
  }

  public toggleGraphicsQuality(force?: GraphicsQuality): GraphicsQuality {
    this.graphicsQuality =
      force === 'ultra' || force === 'high'
        ? force
        : this.graphicsQuality === 'ultra'
        ? 'high'
        : 'ultra';
    this.audio.playUiClick();
    this.applyGraphicsQuality();
    return this.graphicsQuality;
  }

  private onResize = (): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    // Slightly wider FOV on portrait phones so the 3D rink & stadium stay framed
    if (!this.photoModeActive) {
      this.camera.fov = w < h ? 56 : 46;
    }
    this.camera.updateProjectionMatrix();

    const dpr = this.getTargetPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(dpr);
    this.composer.setSize(w, h);
    const bloomScale = this.graphicsQuality === 'ultra' ? 0.75 : 0.5;
    this.bloomPass.resolution.set(
      Math.max(1, Math.floor(w * bloomScale)),
      Math.max(1, Math.floor(h * bloomScale))
    );
  };

  private onCanvasPointerDown = (): void => {
    this.audio.unlock();
    if (this.photoModeActive || this.slowMoTimer > 0 || this.systemPaused || this.adInProgress) return;
    if (this.screen === 'playing' && !this.isPaused) {
      this.isInputHeld = true;
      this.handleRhythmTap();
    }
  };

  private onPointerUp = (): void => {
    if (this.isInputHeld) {
      this.isInputHeld = false;
      this.handleRhythmRelease();
    }
  };

  private onWindowBlur = (): void => {
    if (this.isInputHeld) {
      this.isInputHeld = false;
      this.handleRhythmRelease();
    }
  };

  private isRhythmKey(code: string): boolean {
    return (
      code === 'Space' ||
      code === 'Enter' ||
      code === 'KeyJ' ||
      code === 'KeyK' ||
      code === 'KeyZ' ||
      code === 'KeyX'
    );
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.customTunesOpen || this.routineEditorOpen || this.systemPaused || this.adInProgress) return;

    if (e.code === 'KeyP' && !e.repeat) {
      if (this.photoModeActive) {
        this.exitPhotoMode();
        return;
      }
      if (this.screen === 'playing' && !this.isPaused) {
        this.enterPhotoMode();
        return;
      }
    }

    if (this.photoModeActive) {
      if (e.code === 'Escape') {
        this.exitPhotoMode();
      } else if (e.code === 'KeyH' && !e.repeat) {
        this.photoModeOverlay.setUiHidden(!this.photoModeOverlay.isUiHidden());
      }
      return;
    }

    if (e.code === 'KeyC' && this.screen === 'playing' && !this.isPaused && !e.repeat) {
      this.toggleCameraMode();
      return;
    }

    if (e.code === 'Escape') {
      if (this.outfitMenuOpen) {
        this.closeOutfitMenu();
      } else if (this.trophyRoomOpen) {
        this.closeTrophyRoom();
      } else if (this.screen === 'playing') {
        this.togglePause();
      }
      return;
    }

    if (this.screen === 'title') {
      if (this.outfitMenuOpen || this.trophyRoomOpen) return;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.cycleTrack(1);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.cycleTrack(-1);
      } else if ((e.code === 'Space' || e.code === 'Enter') && this.ready) {
        e.preventDefault();
        this.startRoutine();
      }
      return;
    }

    if (this.screen === 'playing' && !this.isPaused) {
      if (this.slowMoTimer > 0) return;
      if (this.isRhythmKey(e.code)) {
        e.preventDefault();
        if (e.repeat) return; // Keep holding cleanly without re-firing tap
        this.isInputHeld = true;
        this.handleRhythmTap();
      }
      return;
    }

    if (this.screen === 'gameover' && this.resultsUnlockTimer <= 0) {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        void this.handleResultsReplayWithAd();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (this.isRhythmKey(e.code) && this.isInputHeld) {
      this.isInputHeld = false;
      this.handleRhythmRelease();
    }
  };

  public toggleCameraMode(): void {
    this.cameraMode = this.cameraMode === 'chase' ? 'broadcast' : 'chase';
    this.audio.playUiClick();
  }

  public toggleRivalDuel(force?: boolean): boolean {
    this.rivalDuelEnabled = typeof force === 'boolean' ? force : !this.rivalDuelEnabled;
    this.audio.playUiClick();
    this.ui.setRivalDuelEnabled(this.rivalDuelEnabled);
    if (this.screen === 'title') {
      this.rivalSkater.setVisible(this.rivalDuelEnabled);
    }
    return this.rivalDuelEnabled;
  }

  public setSoundtrackTheme(theme: SoundtrackThemeId): SoundtrackThemeId {
    this.soundtrackTheme = theme;
    this.audio.setSoundtrackTheme(theme);
    this.ui.setSoundtrackTheme(theme);
    return this.soundtrackTheme;
  }

  public cycleSoundtrackTheme(): SoundtrackThemeId {
    const order: SoundtrackThemeId[] = [
      'auto',
      'majestic_orchestral',
      'aurora_electronic',
      'classic_winter',
    ];
    const next = order[(order.indexOf(this.soundtrackTheme) + 1) % order.length];
    this.audio.playUiClick();
    return this.setSoundtrackTheme(next);
  }

  // ---- Frozen Photo Mode ----

  public enterPhotoMode(): void {
    if (this.screen !== 'playing' || this.photoModeActive) return;
    this.audio.playUiClick();
    this.photoModeActive = true;
    this.photoWasPausedBefore = this.isPaused;
    this.isInputHeld = false;
    this.audio.pause();

    // Save camera, exposure, and bloom so exiting Photo Mode restores cleanly
    this.photoSavedCamPos.copy(this.camera.position);
    this.photoSavedCamQuat.copy(this.camera.quaternion);
    this.photoSavedFov = this.camera.fov;
    this.photoSavedExposure = this.renderer.toneMappingExposure;
    this.photoSavedBloom = this.bloomPass.strength;

    this.arena.snapSpotlightToSkater(this.skater.root.position);
    const baseLights = this.arena.getBaseLighting();
    this.photoSettings = {
      filter: 'crisp_ice',
      exposure: this.photoSavedExposure,
      keyLight: baseLights.keyIntensity,
      rimLight: baseLights.rimIntensity,
      spotlight: baseLights.spotlightIntensity,
      bloom: this.photoSavedBloom,
      vignette: 0.24,
      fov: Math.round(this.camera.fov),
    };

    // Frame OrbitControls directly on the frozen skater's torso
    this.orbitControls.target.set(
      this.skaterWorldX,
      1.35 + this.skaterJumpHeight,
      this.skaterWorldZ
    );
    // Nudge camera closer for an intimate hero portrait if currently far away
    const dist = this.camera.position.distanceTo(this.orbitControls.target);
    if (dist > 11) {
      const dir = this.camera.position.clone().sub(this.orbitControls.target).normalize();
      this.camera.position.copy(this.orbitControls.target).addScaledVector(dir, 7.6);
      this.camera.position.y = Math.max(1.8, this.camera.position.y * 0.72);
    }
    this.orbitControls.enabled = true;
    this.orbitControls.update();
    this.renderer.domElement.style.cursor = 'grab';

    this.applyPhotoSettings(this.photoSettings);
    this.ui.clearPopups();
    this.photoModeOverlay.open(this.photoSettings);
    this.syncModalVisibility();
  }

  public exitPhotoMode(): void {
    if (!this.photoModeActive) return;
    this.audio.playUiClick();
    this.photoModeActive = false;
    this.orbitControls.enabled = false;
    this.renderer.domElement.style.cursor = '';
    this.photoModeOverlay.close();

    // Restore canvas CSS filter, lighting, exposure, bloom, and camera
    this.renderer.domElement.style.filter = 'none';
    this.renderer.toneMappingExposure = this.photoSavedExposure;
    this.bloomPass.strength = this.photoSavedBloom;
    this.arena.setPhotoLightingOverride(null);
    this.skater.setPhotoRimBoost(1.0);

    this.camera.position.copy(this.photoSavedCamPos);
    this.camera.quaternion.copy(this.photoSavedCamQuat);
    this.camera.fov = this.photoSavedFov;
    this.camera.updateProjectionMatrix();

    if (!this.photoWasPausedBefore) {
      this.audio.resume();
    }
    this.syncModalVisibility();
  }

  public setPhotoFilter(preset: PhotoFilterPreset): void {
    if (!this.photoModeActive) return;
    this.photoSettings.filter = preset;
    this.photoModeOverlay.updateSettings(this.photoSettings);
    this.applyPhotoSettings(this.photoSettings);
  }

  private applyPhotoSettings(settings: PhotoModeSettings): void {
    this.photoSettings = { ...settings };
    const filterDef = getPhotoFilterById(settings.filter);
    this.renderer.domElement.style.filter = filterDef.cssFilter;
    this.renderer.toneMappingExposure = settings.exposure;
    this.bloomPass.strength = settings.bloom;

    const baseLights = this.arena.getBaseLighting();
    const rimRatio = settings.rimLight / Math.max(0.2, baseLights.rimIntensity);
    this.skater.setPhotoRimBoost(THREE.MathUtils.clamp(rimRatio, 0.2, 2.5));
    this.arena.setPhotoLightingOverride({
      keyIntensity: settings.keyLight,
      rimIntensity: settings.rimLight,
      spotlightIntensity: settings.spotlight,
      keyTint: filterDef.keyTint,
      rimTint: filterDef.rimTint,
      tintBlend: filterDef.tintBlend,
    });

    if (Math.abs(this.camera.fov - settings.fov) > 0.05) {
      this.camera.fov = settings.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private resetPhotoView(): void {
    if (!this.photoModeActive) return;
    this.audio.playUiClick();
    const baseLights = this.arena.getBaseLighting();
    this.photoSettings = {
      filter: 'crisp_ice',
      exposure: this.photoSavedExposure,
      keyLight: baseLights.keyIntensity,
      rimLight: baseLights.rimIntensity,
      spotlight: 44,
      bloom: this.photoSavedBloom,
      vignette: 0.24,
      fov: Math.round(this.photoSavedFov),
    };
    this.orbitControls.target.set(
      this.skaterWorldX,
      1.35 + this.skaterJumpHeight,
      this.skaterWorldZ
    );
    const angle = this.skaterAngle + 0.65;
    this.camera.position.set(
      this.skaterWorldX + Math.cos(angle) * 7.2,
      2.6 + this.skaterJumpHeight * 0.5,
      this.skaterWorldZ + Math.sin(angle) * 7.2
    );
    this.orbitControls.update();
    this.photoModeOverlay.updateSettings(this.photoSettings);
    this.applyPhotoSettings(this.photoSettings);
  }

  private capturePhotoSnapshot(): void {
    if (!this.photoModeActive) return;
    this.audio.playShutterSfx();
    this.photoModeOverlay.triggerFlashFeedback();

    try {
      // Force an immediate fresh frame so WebGL backbuffer is populated for readback
      this.composer.render();
      const srcCanvas = this.renderer.domElement;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = srcCanvas.width;
      outCanvas.height = srcCanvas.height;
      const ctx = outCanvas.getContext('2d');
      if (ctx) {
        const filterDef = getPhotoFilterById(this.photoSettings.filter);
        ctx.filter = filterDef.cssFilter;
        ctx.drawImage(srcCanvas, 0, 0, outCanvas.width, outCanvas.height);
        ctx.filter = 'none';

        // Bake cinematic radial vignette into the exported PNG
        if (this.photoSettings.vignette > 0.01) {
          const cx = outCanvas.width * 0.5;
          const cy = outCanvas.height * 0.5;
          const maxR = Math.hypot(cx, cy);
          const grad = ctx.createRadialGradient(cx, cy, maxR * 0.36, cx, cy, maxR);
          grad.addColorStop(0, 'rgba(0, 6, 18, 0)');
          grad.addColorStop(1, `rgba(2, 8, 22, ${(0.88 * this.photoSettings.vignette).toFixed(3)})`);
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);
        }

        const dataUrl = outCanvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = dataUrl;
        link.download = `frosty-rhythm-glide-${this.photoSettings.filter}.png`;
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
    } catch {
      // Ignore download restrictions in sandboxed iframes/headless environments
    }
  }

  // ---- Navigation & Modals ----

  private syncModalVisibility(): void {
    this.ui.setScreenVisibility(this.screen, {
      outfitOpen: this.outfitMenuOpen,
      trophyOpen: this.trophyRoomOpen,
      customOpen: this.customTunesOpen,
      paused: this.isPaused,
      photoMode: this.photoModeActive,
    });
  }

  private switchStageTab(tab: 'tour' | 'classic' | 'bonus'): void {
    this.audio.playUiClick();
    this.stageTab = tab;
    if (tab === 'tour') {
      if (!this.selectedTrack.isTour) {
        const targetLv = getTourLevel(this.tourProgress.highestUnlockedLevel);
        this.selectedTrack = targetLv;
        this.tourChapterIndex = targetLv.tourChapterIndex ?? 0;
        this.audio.setTrack(targetLv);
        this.arena.applyStageTheme(targetLv.theme);
      }
      this.ui.refreshTitleTracks(
        this.stageTab,
        this.selectedTrack,
        this.savedTrackBests,
        this.tourChapterIndex,
        this.tourProgress
      );
      return;
    }

    const list = tab === 'bonus' ? TRACKS.filter((t) => t.isBonus) : TRACKS.filter((t) => !t.isBonus);
    if (!list.some((t) => t.id === this.selectedTrack.id) && list.length > 0) {
      this.selectTrack(list[0].id, false);
    } else {
      this.ui.refreshTitleTracks(
        this.stageTab,
        this.selectedTrack,
        this.savedTrackBests,
        this.tourChapterIndex,
        this.tourProgress
      );
    }
  }

  public selectTourChapter(chapterIndex: number): void {
    this.audio.playUiClick();
    this.tourChapterIndex = Math.max(0, Math.min(TOUR_CHAPTERS.length - 1, chapterIndex));
    const chapter = TOUR_CHAPTERS[this.tourChapterIndex];
    if (chapter) {
      this.arena.applyStageTheme(chapter.theme);
    }
    this.ui.refreshTitleTracks(
      this.stageTab,
      this.selectedTrack,
      this.savedTrackBests,
      this.tourChapterIndex,
      this.tourProgress
    );
  }

  public selectTourLevel(levelNum: number, playClick = false): boolean {
    const clamped = Math.max(1, Math.min(TOTAL_TOUR_LEVELS, Math.floor(levelNum)));
    if (clamped > this.tourProgress.highestUnlockedLevel) {
      if (playClick) this.audio.playSoftTap();
      return false;
    }
    const lvTrack = getTourLevel(clamped);
    this.selectedTrack = lvTrack;
    this.stageTab = 'tour';
    this.tourChapterIndex = lvTrack.tourChapterIndex ?? 0;
    this.audio.setTrack(lvTrack);
    if (playClick) this.audio.playUiClick();
    this.arena.applyStageTheme(lvTrack.theme);
    this.ui.refreshTitleTracks(
      this.stageTab,
      this.selectedTrack,
      this.savedTrackBests,
      this.tourChapterIndex,
      this.tourProgress
    );
    return true;
  }

  private startNextTourLevel(): void {
    if (!this.selectedTrack.isTour || !this.selectedTrack.tourLevel) {
      this.startRoutine();
      return;
    }
    const nextNum = Math.min(TOTAL_TOUR_LEVELS, this.selectedTrack.tourLevel + 1);
    if (nextNum <= this.tourProgress.highestUnlockedLevel) {
      this.selectTourLevel(nextNum, false);
    }
    this.startRoutine();
  }

  public selectTrack(trackId: TrackId, playClick = false): void {
    const tourMatch = getTourLevelById(trackId);
    if (tourMatch && tourMatch.tourLevel) {
      this.selectTourLevel(tourMatch.tourLevel, playClick);
      return;
    }
    const nextTrack = getTrackById(trackId);
    this.selectedTrack = nextTrack;
    this.stageTab = nextTrack.isBonus ? 'bonus' : 'classic';
    this.audio.setTrack(nextTrack);
    if (playClick) this.audio.playUiClick();
    this.arena.applyStageTheme(nextTrack.theme);
    this.ui.refreshTitleTracks(
      this.stageTab,
      this.selectedTrack,
      this.savedTrackBests,
      this.tourChapterIndex,
      this.tourProgress
    );
  }

  private cycleTrack(delta: number): void {
    if (this.stageTab === 'tour' && this.selectedTrack.isTour && this.selectedTrack.tourLevel) {
      const maxUnlocked = this.tourProgress.highestUnlockedLevel;
      const nextLv = ((this.selectedTrack.tourLevel - 1 + delta + maxUnlocked) % maxUnlocked) + 1;
      this.selectTourLevel(nextLv, true);
      return;
    }
    const idx = TRACKS.findIndex((t) => t.id === this.selectedTrack.id);
    const nextIdx = (idx + delta + TRACKS.length) % TRACKS.length;
    this.selectTrack(TRACKS[nextIdx].id, true);
  }

  public openOutfitMenu(): void {
    if (this.screen !== 'title' || this.systemPaused || this.adInProgress) return;
    this.audio.playUiClick();
    this.trophyRoomOpen = false;
    this.customTunesOpen = false;
    this.outfitMenuOpen = true;
    this.ui.refreshOutfits(this.outfitProgress, this.selectedOutfit);
    this.ui.setOutfitAdNotice('');
    this.syncOutfitRewardButton();
    this.syncModalVisibility();
  }

  public closeOutfitMenu(): void {
    if (!this.outfitMenuOpen || this.adInProgress) return;
    this.audio.playUiClick();
    this.outfitMenuOpen = false;
    this.ui.setOutfitAdNotice('');
    this.syncModalVisibility();
  }

  public selectOutfit(outfitId: string, playSound = false): boolean {
    const id = outfitId as OutfitId;
    if (!this.outfitProgress.unlockedOutfitIds.includes(id)) {
      if (playSound) this.audio.playSoftTap();
      return false;
    }
    this.selectedOutfit = getOutfitById(id);
    this.outfitProgress.equippedOutfitId = this.selectedOutfit.id;
    this.skater.applyOutfit(this.selectedOutfit, this.elapsedClock);
    this.ui.refreshOutfits(this.outfitProgress, this.selectedOutfit);
    this.syncOutfitRewardButton();
    saveOutfitProgress(this.outfitProgress);
    if (playSound) {
      this.audio.playOutfitEquipSfx();
      this.visuals.spawnFrostBurst(this.skaterWorldX, this.skaterWorldZ, 18, this.selectedOutfit.swatchPrimary, 1);
    }
    return true;
  }

  public openTrophyRoom(): void {
    if (this.screen !== 'title' || this.systemPaused || this.adInProgress) return;
    this.audio.playUiClick();
    this.outfitMenuOpen = false;
    this.customTunesOpen = false;
    this.trophyRoomOpen = true;
    this.ui.refreshTrophies(this.savedAchievements);
    this.syncModalVisibility();
  }

  public closeTrophyRoom(): void {
    if (!this.trophyRoomOpen) return;
    this.audio.playUiClick();
    this.trophyRoomOpen = false;
    this.syncModalVisibility();
  }

  public openCustomTunes(): void {
    if (this.screen !== 'title' || this.systemPaused || this.adInProgress) return;
    this.audio.playUiClick();
    this.outfitMenuOpen = false;
    this.trophyRoomOpen = false;
    this.customTunesOpen = true;
    this.syncModalVisibility();
    this.customTunesOverlay.open();
  }

  public closeCustomTunes(): void {
    if (!this.customTunesOpen) return;
    this.closeRoutineEditor();
    this.customTunesOpen = false;
    this.customTunesOverlay.close(false);
    this.syncModalVisibility();
  }

  public openRoutineEditorFor(track: TrackDefinition, routineKey: string): void {
    if (this.screen !== 'title') return;
    this.routineEditorOpen = true;
    const existing = this.savedCustomRoutines[routineKey]?.markers;
    this.routineEditorOverlay.open(track, routineKey, existing);
  }

  public openRoutineEditor(): void {
    if (this.screen !== 'title') return;
    if (!this.customTunesOpen) {
      this.openCustomTunes();
    }
    const { track, key } = this.customTunesOverlay.getActiveEditorTarget();
    this.openRoutineEditorFor(track, key);
  }

  public closeRoutineEditor(): void {
    if (!this.routineEditorOpen) return;
    this.routineEditorOpen = false;
    this.routineEditorOverlay.close(false);
  }

  private saveCustomRoutineChart(routineKey: string, markers: CustomRoutineMarker[]): void {
    if (markers.length === 0) {
      delete this.savedCustomRoutines[routineKey];
    } else {
      this.savedCustomRoutines[routineKey] = {
        key: routineKey,
        markers: markers.map((m) => ({ ...m })),
        updatedAt: Date.now(),
      };
    }
    saveCustomRoutines(this.savedCustomRoutines);
    this.customTunesOverlay.refreshRoutineBadges();
  }

  private startCustomTrack(track: TrackDefinition): void {
    this.selectedTrack = track;
    this.routineEditorOpen = false;
    this.routineEditorOverlay.close(false);
    this.customTunesOpen = false;
    this.arena.applyStageTheme(track.theme);
    this.startRoutine();
  }

  public togglePause(): void {
    if (this.screen !== 'playing' || this.systemPaused || this.adInProgress) return;
    this.isPaused = !this.isPaused;
    this.pausedBySystem = false;
    if (this.isPaused) {
      this.isInputHeld = false;
      this.audio.pause();
    } else {
      this.timer.reset();
      this.audio.resume();
    }
    this.syncModalVisibility();
  }

  private handleSystemPause(): void {
    this.systemPaused = true;
    this.isInputHeld = false;
    if (this.screen === 'playing' && !this.isPaused) {
      this.isPaused = true;
      this.pausedBySystem = true;
      this.audio.pause();
    }
    this.audio.setSystemPaused(true);
    this.syncModalVisibility();
    // Flush cloud save immediately because YouTube may evict the game shortly after onPause
    void flushCloudSaveNow();
  }

  private handleSystemResume(): void {
    this.systemPaused = false;
    this.timer.reset();
    if (this.pausedBySystem && !this.adInProgress) {
      this.isPaused = false;
    }
    this.pausedBySystem = false;
    this.audio.setSystemPaused(false);
    if (this.screen === 'playing' && !this.isPaused && !this.adInProgress && !this.photoModeActive) {
      this.audio.resume();
    }
    this.syncModalVisibility();
  }

  private syncBestScoreToYouTube(score: number): void {
    const safeInt = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0;
    if (safeInt <= 0 || safeInt <= this.lastSentBestScore) return;
    this.lastSentBestScore = safeInt;
    void ytPlayables.sendScore(safeInt);
  }

  private async maybeShowInterstitialBeforeTransition(): Promise<void> {
    if (this.adInProgress || this.systemPaused) return;
    if (this.completedRuns < 1 || Date.now() - this.lastInterstitialMs < 45000) {
      return;
    }
    this.adInProgress = true;
    this.audio.setAdMuted(true);
    try {
      const ok = await ytPlayables.requestInterstitialAd();
      if (ok) {
        this.lastInterstitialMs = Date.now();
      }
    } finally {
      this.adInProgress = false;
      this.audio.setAdMuted(false);
      this.timer.reset();
    }
  }

  private async handleResultsReplayWithAd(): Promise<void> {
    if (!this.ready || this.systemPaused || this.adInProgress) return;
    await this.maybeShowInterstitialBeforeTransition();
    this.startRoutine();
  }

  private async handleResultsNextTourLevelWithAd(): Promise<void> {
    if (!this.ready || this.systemPaused || this.adInProgress) return;
    await this.maybeShowInterstitialBeforeTransition();
    this.startNextTourLevel();
  }

  private async handleResultsReturnToTitleWithAd(): Promise<void> {
    if (this.systemPaused || this.adInProgress) return;
    await this.maybeShowInterstitialBeforeTransition();
    this.returnToTitle();
  }

  private getNextLockedOutfit(): OutfitDefinition | null {
    return (
      OUTFITS.find((o) => !this.outfitProgress.unlockedOutfitIds.includes(o.id)) ?? null
    );
  }

  private syncOutfitRewardButton(): void {
    const locked = this.getNextLockedOutfit();
    if (!locked) {
      this.ui.setOutfitRewardState(false);
      return;
    }
    this.ui.setOutfitRewardState(
      true,
      `📺 UNLOCK ${locked.name.toUpperCase()} (AD)`,
      this.adInProgress
    );
  }

  private async handleRewardedOutfitUnlock(): Promise<void> {
    if (this.adInProgress || this.systemPaused || !this.outfitMenuOpen) return;
    const locked = this.getNextLockedOutfit();
    if (!locked) return;

    this.adInProgress = true;
    this.ui.setOutfitRewardState(true, 'LOADING AD...', true);
    this.ui.setOutfitAdNotice('');
    this.audio.setAdMuted(true);

    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(REWARD_IDS.UNLOCK_OUTFIT);
    } catch {
      earned = false;
    } finally {
      this.adInProgress = false;
      this.audio.setAdMuted(false);
      this.timer.reset();
    }

    if (!earned) {
      this.syncOutfitRewardButton();
      this.ui.setOutfitAdNotice(
        ytPlayables.isInPlayablesEnv()
          ? 'Ad closed early — watch the full ad to unlock this outfit.'
          : 'Rewarded ads are available when playing on YouTube Playables.'
      );
      return;
    }

    const adIds = new Set<OutfitId>(this.outfitProgress.adUnlockedOutfitIds ?? []);
    adIds.add(locked.id);
    this.outfitProgress.adUnlockedOutfitIds = Array.from(adIds);
    this.outfitProgress.unlockedOutfitIds = computeUnlockedOutfits(
      this.outfitProgress.unlockedOutfitIds,
      this.outfitProgress,
      this.outfitProgress.adUnlockedOutfitIds
    );
    this.selectedOutfit = locked;
    this.outfitProgress.equippedOutfitId = locked.id;
    this.skater.applyOutfit(this.selectedOutfit, this.elapsedClock);
    saveOutfitProgress(this.outfitProgress);
    this.audio.unlock();
    this.audio.playOutfitEquipSfx();
    this.visuals.spawnFrostBurst(
      this.skaterWorldX,
      this.skaterWorldZ,
      20,
      locked.swatchPrimary,
      2
    );
    this.ui.refreshOutfits(this.outfitProgress, this.selectedOutfit);
    this.syncOutfitRewardButton();
    this.ui.setOutfitAdNotice(`★ Unlocked & equipped ${locked.name}!`);
  }

  private async handleRewardedEncoreBonus(): Promise<void> {
    if (
      this.adInProgress ||
      this.systemPaused ||
      this.screen !== 'gameover' ||
      this.encoreBonusClaimedThisRun ||
      !this.lastCompletedStats
    ) {
      return;
    }

    this.adInProgress = true;
    this.ui.setEncoreRewardState(true, 'LOADING AD...', true);
    this.ui.setResultsAdNotice('');
    this.audio.setAdMuted(true);

    let earned = false;
    try {
      earned = await ytPlayables.requestRewardedAd(REWARD_IDS.ENCORE_BONUS);
    } catch {
      earned = false;
    } finally {
      this.adInProgress = false;
      this.audio.setAdMuted(false);
      this.timer.reset();
    }

    if (!earned) {
      this.ui.setEncoreRewardState(true, '📺 2× ENCORE BONUS (AD)', false);
      this.ui.setResultsAdNotice(
        ytPlayables.isInPlayablesEnv()
          ? 'Ad closed early — watch the full ad for a 2× Encore Score Bonus.'
          : 'Rewarded ads are available when playing on YouTube Playables.'
      );
      return;
    }

    this.encoreBonusClaimedThisRun = true;
    const encoreBonus = Math.max(500, this.lastCompletedStats.score);
    this.lastCompletedStats = {
      ...this.lastCompletedStats,
      score: this.lastCompletedStats.score + encoreBonus,
    };

    const stats = this.lastCompletedStats;
    const prevBest: SavedBest = this.savedTrackBests[this.selectedTrack.id] ?? {
      bestScore: 0,
      bestGrade: '-',
      bestMaxCombo: 0,
    };
    if (stats.score > prevBest.bestScore) {
      this.isNewBest = true;
      this.savedTrackBests[this.selectedTrack.id] = {
        bestScore: stats.score,
        bestGrade: stats.grade,
        bestMaxCombo: Math.max(stats.maxCombo, prevBest.bestMaxCombo),
      };
      saveTrackBests(this.savedTrackBests);
    }

    if (this.selectedTrack.isTour && this.selectedTrack.tourLevel) {
      const lv = this.selectedTrack.tourLevel;
      const prevLvBest = this.tourProgress.levelBestScores[lv] ?? 0;
      if (stats.score > prevLvBest) {
        this.tourProgress.levelBestScores[lv] = stats.score;
        saveTourProgress(this.tourProgress);
      }
    }

    this.ui.refreshTitleTracks(
      this.stageTab,
      this.selectedTrack,
      this.savedTrackBests,
      this.tourChapterIndex,
      this.tourProgress
    );

    const prevUnlocked = new Set(this.outfitProgress.unlockedOutfitIds);
    this.outfitProgress.totalScore += encoreBonus;
    this.outfitProgress.unlockedOutfitIds = computeUnlockedOutfits(
      this.outfitProgress.unlockedOutfitIds,
      this.outfitProgress,
      this.outfitProgress.adUnlockedOutfitIds ?? []
    );
    const newlyUnlocked = this.outfitProgress.unlockedOutfitIds
      .filter((id) => !prevUnlocked.has(id))
      .map((id) => getOutfitById(id));
    if (newlyUnlocked.length > 0) {
      this.newlyUnlockedOutfits.push(...newlyUnlocked);
    }
    saveOutfitProgress(this.outfitProgress);
    this.ui.refreshOutfits(this.outfitProgress, this.selectedOutfit);
    this.syncOutfitRewardButton();

    this.savedAchievements.stats.highestSingleScore = Math.max(
      this.savedAchievements.stats.highestSingleScore,
      stats.score
    );
    const newlyAch = evaluateAchievements(this.savedAchievements, {
      trackId: this.selectedTrack.id,
      isBonusTrack: Boolean(this.selectedTrack.isBonus),
      score: stats.score,
      combo: stats.combo,
      maxCombo: stats.maxCombo,
      perfectCount: stats.counts.PERFECT,
      hitsCount: stats.counts.PERFECT + stats.counts.GREAT + stats.counts.GOOD,
      grade: stats.grade,
      runCompleted: true,
    });
    if (newlyAch.length > 0) {
      for (const ach of newlyAch) {
        this.newlyUnlockedAchievements.push(ach);
        this.ui.queueAchievementToast(ach);
      }
    }
    saveAchievements(this.savedAchievements);
    this.ui.refreshTrophies(this.savedAchievements);

    const overallBest = getOverallBestScore(
      this.savedTrackBests,
      this.tourProgress,
      this.savedAchievements
    );
    this.syncBestScoreToYouTube(overallBest);

    if (this.lastDuelSummary) {
      this.lastDuelSummary = this.ghostRival.buildSummary(stats.score);
    }

    this.audio.unlock();
    this.audio.playFanfare('S');
    this.ui.setEncoreRewardState(false);
    this.ui.setResultsAdNotice(
      `★ 2× ENCORE BONUS CLAIMED! (+${ytPlayables.formatNumber(encoreBonus)} PTS)`
    );
    this.ui.showResults(
      this.selectedTrack,
      stats,
      this.isNewBest,
      this.newlyUnlockedOutfits,
      this.newlyUnlockedAchievements,
      this.lastTourResult,
      this.lastDuelSummary ?? undefined
    );
  }

  private resetSlowMoState(): void {
    this.slowMoTimer = 0;
    this.slowMoReason = 'none';
    this.slowMoBlend = 0;
    this.slowMoSparkleAccum = 0;
    this.pendingQuadSlowMo = false;
    this.flawlessFinishSlowMoTriggered = false;
    this.skater.setSlowMoHighlight(0);
    this.arena.setCinematicBoost(0);
    this.ui.setSlowMoBanner(false);
    this.audio.exitSlowMoDuck();
    if (!this.photoModeActive) {
      this.bloomPass.strength = this.graphicsQuality === 'ultra' ? 0.16 : 0.15;
    }
  }

  public triggerSlowMoReplay(reason: 'quad_jump' | 'flawless_finish' = 'quad_jump'): void {
    if (this.screen !== 'playing' || this.photoModeActive) return;
    if (this.slowMoTimer > 0 && this.slowMoReason === reason) return;

    this.slowMoReason = reason;
    this.slowMoDuration = reason === 'flawless_finish' ? 2.25 : 1.85;
    this.slowMoTimer = this.slowMoDuration;
    this.slowMoSparkleAccum = 0;
    this.isInputHeld = false;

    // Anchor orbit start smoothly from the camera's current azimuth around the skater
    this.slowMoOrbitStartAngle = Math.atan2(
      this.camera.position.x - this.skaterWorldX,
      this.camera.position.z - this.skaterWorldZ
    );

    const isFinish = reason === 'flawless_finish';
    this.audio.enterSlowMoDuck(isFinish);

    const stats = this.judgements.getStats();
    const comboTier = Math.max(2, this.getComboTier(stats.combo));
    const burstColor = isFinish ? 0x8ef6ff : 0xffe98a;
    this.visuals.spawnPerfectCrystalBurst(
      this.skaterWorldX,
      this.skaterWorldZ,
      burstColor,
      comboTier,
      true
    );
    this.visuals.spawnLandingFrostCloud(this.skaterWorldX, this.skaterWorldZ, 1.45, false);
    this.crystalSurgeTimer = Math.max(this.crystalSurgeTimer, this.slowMoDuration);
    this.perfectTrailBoostTimer = Math.max(this.perfectTrailBoostTimer, this.slowMoDuration);

    this.ui.setSlowMoBanner(
      true,
      '✦ SLOW-MO REPLAY',
      isFinish ? 'FLAWLESS COMBO FINISH!' : 'QUADRUPLE AXEL LANDING!'
    );
  }

  public returnToTitle(): void {
    if (this.photoModeActive) {
      this.exitPhotoMode();
    }
    this.resetSlowMoState();
    this.audio.playUiClick();
    this.audio.stopSong();
    this.screen = 'title';
    this.isPaused = false;
    this.isInputHeld = false;
    this.activeHoldNote = null;
    this.currentHoldProgress = 0;
    this.camSwoopStyle = 'none';
    this.camSwoopTimer = 0;
    this.camOrbitAngle = 0;
    this.camCloseUpBlend = 0;
    this.camFovOffset = 0;
    this.camFovPulse = 0;
    this.ui.updateFreestyleMeter(false, 0);
    this.outfitMenuOpen = false;
    this.trophyRoomOpen = false;
    this.customTunesOpen = false;
    this.customTunesOverlay.close(false);
    this.lastComboTier = 0;
    this.lastWeatherState = 'calm';
    this.lastDuelSummary = null;
    this.rivalSkater.setVisible(this.rivalDuelEnabled);
    this.visuals.clearAll();
    this.arena.clearBladeScratches();
    this.ui.clearPopups();
    if (this.selectedTrack.isCustom) {
      this.selectedTrack = getTrackById(DEFAULT_TRACK_ID);
      this.stageTab = 'classic';
    }
    this.arena.applyStageTheme(this.selectedTrack.theme);
    this.ui.refreshTitleTracks(
      this.stageTab,
      this.selectedTrack,
      this.savedTrackBests,
      this.tourChapterIndex,
      this.tourProgress
    );
    this.syncModalVisibility();
  }

  // ---- Routine Lifecycle ----

  public startRoutine(): void {
    if (this.adInProgress) return;
    if (this.photoModeActive) {
      this.exitPhotoMode();
    }
    void ytPlayables.getLanguage();
    this.resetSlowMoState();
    this.audio.stopSynthPreview();
    this.audio.playUiClick();
    this.audio.setTrack(this.selectedTrack);
    const chart = createRoutineChart(this.selectedTrack);
    this.judgements.reset(
      chart,
      this.selectedTrack.timingScale ?? 1.0,
      this.selectedTrack.challengeMaxSpeedMult ?? 1
    );
    this.lastSpeedMultiplier = 1;
    this.ghostRival.reset(chart, this.selectedTrack);
    this.lastDuelSummary = null;
    this.lastWeatherState = 'calm';
    this.rivalSkater.setVisible(this.rivalDuelEnabled);

    this.screen = 'playing';
    this.isPaused = false;
    this.pausedBySystem = false;
    this.encoreBonusClaimedThisRun = false;
    this.lastCompletedStats = null;
    this.lastTourResult = undefined;
    this.ui.setEncoreRewardState(false);
    this.ui.setResultsAdNotice('');
    this.isInputHeld = false;
    this.activeHoldNote = null;
    this.holdTickAccum = 0;
    this.freestyleSpinAngle = 0;
    this.freestyleSpinSpeed = 0;
    this.currentHoldProgress = 0;
    this.perfectStreakCounter = 0;
    this.outfitMenuOpen = false;
    this.trophyRoomOpen = false;
    this.customTunesOpen = false;
    this.customTunesOverlay.close(false);
    this.finishDelayTimer = 0;
    this.lastBeatFloor = -1;
    this.beatPulse = 0;
    this.lastSimSongTime = 0;
    this.lastComboTier = 0;
    this.comboEdgePulse = 0;
    this.crystalSurgeTimer = 0;
    this.perfectTrailBoostTimer = 0;
    this.camMilestoneZoom = 0;
    this.camSwoopStyle = 'none';
    this.camSwoopTimer = 0;
    this.camOrbitAngle = 0;
    this.camCloseUpBlend = 0;
    this.camFovOffset = 0;
    this.camFovPulse = 0;
    this.isNewBest = false;
    this.newlyUnlockedOutfits = [];
    this.newlyUnlockedAchievements = [];
    this.activeFlourish = 'none';
    this.flourishTimer = 0;

    this.visuals.clearAll();
    this.arena.clearBladeScratches();
    this.ui.clearPopups();
    this.ui.updateFreestyleMeter(false, 0);
    this.ui.updateDuelHud(this.rivalDuelEnabled, 0, 0, this.ghostRival.rivalName);
    this.arena.applyStageTheme(this.selectedTrack.theme);
    this.syncModalVisibility();

    this.audio.startSong(this.selectedTrack);
    this.ui.updateHud(this.judgements.getStats(), getSectionName(0, this.selectedTrack), 0, 0, 0);
  }

  private finishRoutine(): void {
    this.screen = 'gameover';
    this.resultsUnlockTimer = 0.45;
    this.completedRuns += 1;
    this.encoreBonusClaimedThisRun = false;
    this.audio.stopSong();

    const stats = this.judgements.getStats();
    this.lastCompletedStats = { ...stats, counts: { ...stats.counts } };
    this.lastDuelSummary = this.rivalDuelEnabled ? this.ghostRival.buildSummary(stats.score) : null;
    const prevBest: SavedBest = this.savedTrackBests[this.selectedTrack.id] ?? {
      bestScore: 0,
      bestGrade: '-',
      bestMaxCombo: 0,
    };
    this.isNewBest = stats.score > prevBest.bestScore;
    if (this.isNewBest) {
      this.savedTrackBests[this.selectedTrack.id] = {
        bestScore: stats.score,
        bestGrade: stats.grade,
        bestMaxCombo: Math.max(stats.maxCombo, prevBest.bestMaxCombo),
      };
      saveTrackBests(this.savedTrackBests);
    }

    // Tour level progression, star rating & next-level unlock
    let tourResult: { starsEarned: number; hasNextLevel: boolean; nextLevelUnlocked: boolean } | undefined;
    if (this.selectedTrack.isTour && this.selectedTrack.tourLevel) {
      const lv = this.selectedTrack.tourLevel;
      const starsEarned = computeTourStars(stats.accuracy, stats.counts.MISS, stats.judgedNotes);
      const prevStars = this.tourProgress.levelStars[lv] ?? 0;
      const prevLvBest = this.tourProgress.levelBestScores[lv] ?? 0;
      this.tourProgress.levelStars[lv] = Math.max(prevStars, starsEarned);
      this.tourProgress.levelBestScores[lv] = Math.max(prevLvBest, stats.score);

      const hasNextLevel = lv < TOTAL_TOUR_LEVELS;
      if (hasNextLevel && this.tourProgress.highestUnlockedLevel < lv + 1) {
        this.tourProgress.highestUnlockedLevel = lv + 1;
      }
      saveTourProgress(this.tourProgress);
      tourResult = {
        starsEarned,
        hasNextLevel,
        nextLevelUnlocked: hasNextLevel && this.tourProgress.highestUnlockedLevel >= lv + 1,
      };
    }
    this.lastTourResult = tourResult;

    this.ui.refreshTitleTracks(
      this.stageTab,
      this.selectedTrack,
      this.savedTrackBests,
      this.tourChapterIndex,
      this.tourProgress
    );

    const prevUnlocked = new Set(this.outfitProgress.unlockedOutfitIds);
    this.outfitProgress.totalScore += stats.score;
    this.outfitProgress.tracksCompleted += 1;
    this.outfitProgress.bestMaxCombo = Math.max(this.outfitProgress.bestMaxCombo, stats.maxCombo);
    const nextUnlocked = computeUnlockedOutfits(
      this.outfitProgress.unlockedOutfitIds,
      this.outfitProgress,
      this.outfitProgress.adUnlockedOutfitIds ?? []
    );
    this.outfitProgress.unlockedOutfitIds = nextUnlocked;
    this.newlyUnlockedOutfits = nextUnlocked
      .filter((id) => !prevUnlocked.has(id))
      .map((id) => getOutfitById(id));
    saveOutfitProgress(this.outfitProgress);
    this.ui.refreshOutfits(this.outfitProgress, this.selectedOutfit);
    this.syncOutfitRewardButton();

    this.checkAndRecordAchievements(true);
    const overallBest = getOverallBestScore(
      this.savedTrackBests,
      this.tourProgress,
      this.savedAchievements
    );
    this.syncBestScoreToYouTube(overallBest);
    this.audio.playFanfare(stats.grade);

    this.ui.setEncoreRewardState(true, '📺 2× ENCORE BONUS (AD)', false);
    this.ui.setResultsAdNotice('');
    this.ui.showResults(
      this.selectedTrack,
      stats,
      this.isNewBest,
      this.newlyUnlockedOutfits,
      this.newlyUnlockedAchievements,
      tourResult,
      this.lastDuelSummary ?? undefined
    );
    this.syncModalVisibility();
  }

  // ---- Rhythm Tap & Combo Mechanics ----

  private getComboTier(combo: number): number {
    if (combo >= 50) return 3;
    if (combo >= 25) return 2;
    if (combo >= 10) return 1;
    return 0;
  }

  private checkAndRecordAchievements(runCompleted: boolean): void {
    const stats = this.judgements.getStats();
    const s = this.savedAchievements.stats;
    s.highestSingleScore = Math.max(s.highestSingleScore, stats.score);
    s.highestCombo = Math.max(s.highestCombo, stats.maxCombo, stats.combo);
    s.highestPerfectsInRun = Math.max(s.highestPerfectsInRun, stats.counts.PERFECT);

    if (runCompleted) {
      if (!s.completedTrackIds.includes(this.selectedTrack.id)) {
        s.completedTrackIds.push(this.selectedTrack.id);
      }
      if (stats.grade === 'S') {
        s.sGradeCount += 1;
      }
    }

    const newly = evaluateAchievements(this.savedAchievements, {
      trackId: this.selectedTrack.id,
      isBonusTrack: Boolean(this.selectedTrack.isBonus),
      score: stats.score,
      combo: stats.combo,
      maxCombo: stats.maxCombo,
      perfectCount: stats.counts.PERFECT,
      hitsCount: stats.counts.PERFECT + stats.counts.GREAT + stats.counts.GOOD,
      grade: stats.grade,
      runCompleted,
    });

    if (newly.length > 0) {
      for (const ach of newly) {
        this.newlyUnlockedAchievements.push(ach);
        this.audio.playAchievementSfx();
        this.ui.queueAchievementToast(ach);
      }
      saveAchievements(this.savedAchievements);
      this.ui.refreshTrophies(this.savedAchievements);
    } else if (runCompleted) {
      saveAchievements(this.savedAchievements);
      this.ui.refreshTrophies(this.savedAchievements);
    }
  }

  private projectSkaterHeadToScreen(): { x: number; y: number } {
    this.skater.getHeadWorldPosition(this.tempVec3);
    this.tempVec3.project(this.camera);
    return {
      x: (this.tempVec3.x * 0.5 + 0.5) * window.innerWidth,
      y: (-this.tempVec3.y * 0.5 + 0.5) * window.innerHeight,
    };
  }

  private triggerSkaterFlourish(type: SkaterFlourishState): void {
    this.activeFlourish = type;
    if (type === 'freestyle_spin') {
      this.flourishDuration = 10.0; // Sustained while holding
    } else if (type === 'aerial_jump') {
      this.flourishDuration = 1.04; // Takeoff coil -> parabolic aerial arc -> cushioned landing recovery
    } else if (type === 'spin') {
      this.flourishDuration = 0.72;
    } else if (type === 'leap') {
      this.flourishDuration = 0.62;
    } else if (type === 'glide') {
      this.flourishDuration = 0.32;
    } else {
      this.flourishDuration = 0.34;
    }
    this.flourishTimer = this.flourishDuration;
  }

  private triggerCameraSwoop(
    style: 'perfect_swoop' | 'combo_spin' | 'freestyle_closeup' | 'aerial_swoop',
    duration: number
  ): void {
    // Do not interrupt a dramatic combo_spin, freestyle_closeup, or aerial_swoop with a subtle perfect_swoop
    if (
      style === 'perfect_swoop' &&
      this.camSwoopTimer > 0 &&
      (this.camSwoopStyle === 'combo_spin' ||
        this.camSwoopStyle === 'freestyle_closeup' ||
        this.camSwoopStyle === 'aerial_swoop')
    ) {
      return;
    }
    this.camSwoopStyle = style;
    this.camSwoopDuration = duration;
    this.camSwoopTimer = duration;
    this.camSwoopDir = -this.camSwoopDir;
  }

  public handleRhythmTap(): void {
    if (this.screen !== 'playing' || this.isPaused) return;
    const songTime = this.audio.getSongTime();
    const result = this.judgements.evaluateTap(songTime);

    if (!result) {
      this.audio.playSoftTap();
      this.visuals.spawnShockwave(this.skaterWorldX, this.skaterWorldZ, 2.2, 0x99d9ff, 0.24);
      return;
    }

    const { note, judgement } = result;
    const stats = this.judgements.getStats();
    const pathSpeedScale = this.selectedTrack.pathSpeedScale ?? 1.0;
    const notePose = getSkaterPose(note.beat, this.selectedTrack.totalBeats, pathSpeedScale);
    const noteWorld = rinkNormToWorld(notePose.x, notePose.y);
    const isHoldNote = Boolean(note.durationBeats && note.durationBeats > 0 && note.endTime);

    this.audio.playJudgementSfx(judgement, stats.combo, note.type);
    const screenPt = this.projectSkaterHeadToScreen();
    this.ui.spawnJudgementPopup(judgement, stats.multiplier, screenPt.x, screenPt.y);

    if (judgement !== 'MISS') {
      this.savedAchievements.stats.totalBeatsHit += 1;
      const tier = this.getComboTier(stats.combo);
      if (tier > this.lastComboTier) {
        this.lastComboTier = tier;
        this.comboEdgePulse = 1.0;
        this.camMilestoneZoom = Math.min(2.8, 1.4 + tier * 0.45);
        this.camFovPulse = Math.min(3.0, 1.4 + tier * 0.5);
        this.audio.playComboTierUpSfx(tier);
        this.audio.playCrystalBurstSfx(tier, true);
        const auroraCol = this.selectedTrack.theme.auroraColors[Math.min(2, tier - 1)];
        this.visuals.spawnPerfectCrystalBurst(this.skaterWorldX, this.skaterWorldZ, auroraCol, tier, true);
        this.ui.spawnStreakBanner(tier);
        // Dramatic cinematic close-up orbital swoop on 10+, 25+, 50+ combo milestones!
        this.triggerCameraSwoop('combo_spin', 1.95 + tier * 0.25);
      }
      if (this.selectedTrack.isChallengeStage && stats.speedMultiplier > this.lastSpeedMultiplier) {
        this.lastSpeedMultiplier = stats.speedMultiplier;
        this.ui.spawnSpeedMultiplierBanner(stats.speedMultiplier);
        this.audio.playComboTierUpSfx(Math.min(3, stats.speedMultiplier - 1));
      }
      this.checkAndRecordAchievements(false);
    } else {
      this.lastComboTier = 0;
      this.lastSpeedMultiplier = 1;
      this.perfectStreakCounter = 0;
    }

    const comboTier = this.getComboTier(stats.combo);

    // Sustained Hold Note: enter continuous Freestyle 3D Pirouette Spin with smooth momentum ramp!
    if (isHoldNote && judgement !== 'MISS') {
      note.holdState = 'active';
      note.holdProgress = 0;
      this.activeHoldNote = note;
      this.holdTickAccum = 0;
      this.freestyleSpinAngle = 0;
      this.freestyleSpinSpeed = 2.4; // Smooth initial impulse instead of snapping immediately to full speed
      this.currentHoldProgress = 0;
      this.triggerSkaterFlourish('freestyle_spin');
      this.audio.playFreestyleSpinStart();
      this.ui.updateFreestyleMeter(true, 0);
      this.perfectTrailBoostTimer = Math.max(this.perfectTrailBoostTimer, 1.35);
      this.triggerCameraSwoop('freestyle_closeup', Math.max(1.2, (note.endTime! - songTime) + 0.5));
      if (judgement === 'PERFECT') {
        this.visuals.spawnPerfectCrystalBurst(noteWorld.x, noteWorld.z, COLOR_PERFECT, comboTier, false);
        this.audio.playCrystalBurstSfx(comboTier, false);
        this.camFovPulse = -1.6;
      } else {
        this.visuals.spawnFrostBurst(this.skaterWorldX, this.skaterWorldZ, 16, 0xff94f0, comboTier);
      }
      triggerHaptic(18);
      return;
    }

    if (judgement === 'PERFECT' || judgement === 'GREAT') {
      const isPerfect = judgement === 'PERFECT';
      const ringColor = isPerfect ? COLOR_PERFECT : COLOR_GREAT;
      if (isPerfect) {
        // Dazzling multi-layered 3D ice crystal shard burst + starburst ring + prism motes + crystalline burst SFX!
        this.visuals.spawnPerfectCrystalBurst(noteWorld.x, noteWorld.z, ringColor, comboTier, note.type === 'leap');
        this.audio.playCrystalBurstSfx(comboTier, note.type === 'leap');
        this.perfectTrailBoostTimer = Math.max(this.perfectTrailBoostTimer, 1.45 + comboTier * 0.22);
        this.perfectStreakCounter += 1;

        this.camZoomKick = Math.min(2.1, 0.9 + comboTier * 0.32);
        this.camFovPulse = note.type === 'leap' ? 1.85 : -1.25 - comboTier * 0.25;
        if (comboTier >= 1 && this.perfectStreakCounter % 6 === 0) {
          this.triggerCameraSwoop('combo_spin', 1.72);
        } else if (note.type === 'leap') {
          this.triggerCameraSwoop('aerial_swoop', 1.05);
        } else {
          this.triggerCameraSwoop('perfect_swoop', 0.78);
        }
        if (comboTier >= 2) {
          this.camShakeTimer = 0.11;
          this.camShakeIntensity = comboTier >= 3 ? 0.14 : 0.085;
        }
      } else {
        this.visuals.spawnShockwave(noteWorld.x, noteWorld.z, 2.9 + comboTier * 0.5, ringColor, 0.44, false);
        this.visuals.spawnFrostBurst(this.skaterWorldX, this.skaterWorldZ, 14 + comboTier * 4, ringColor, comboTier);
      }
      this.crystalSurgeTimer = Math.max(this.crystalSurgeTimer, (isPerfect ? 0.72 : 0.28) + comboTier * 0.14);
      this.triggerSkaterFlourish(note.type === 'glide' && isPerfect ? 'spin' : note.type);
      triggerHaptic(isPerfect ? 16 + comboTier * 2 : 10);
    } else if (judgement === 'GOOD') {
      this.visuals.spawnShockwave(noteWorld.x, noteWorld.z, 2.5, COLOR_GOOD, 0.3);
      this.visuals.spawnFrostBurst(this.skaterWorldX, this.skaterWorldZ, 7, COLOR_GOOD, comboTier);
    } else {
      this.visuals.spawnShockwave(noteWorld.x, noteWorld.z, 2.0, COLOR_MISS, 0.28);
      this.triggerSkaterFlourish('stumble');
    }
  }

  public handleRhythmRelease(): void {
    if (this.screen !== 'playing' || this.isPaused || !this.activeHoldNote) return;

    const progress = this.currentHoldProgress;
    if (progress >= 0.65) {
      // Released near the end ring -> launch full graceful 3D Aerial Jump!
      this.completeActiveHold(true);
    } else if (progress >= 0.28) {
      // Partial spin -> smaller Spin Hop with partial freestyle bonus
      this.completeActiveHold(false);
    } else {
      // Released very early -> exit spin gracefully without breaking combo or snapping rotation
      this.skater.releaseSpinGracefully(this.freestyleSpinAngle);
      this.activeHoldNote.holdState = 'broken';
      this.activeHoldNote = null;
      this.currentHoldProgress = 0;
      this.freestyleSpinSpeed = 0;
      this.ui.updateFreestyleMeter(false, 0);
      if (this.activeFlourish === 'freestyle_spin') {
        this.activeFlourish = 'none';
        this.flourishTimer = 0;
      }
    }
  }

  private completeActiveHold(fullCompletion: boolean): void {
    const note = this.activeHoldNote;
    if (!note) return;

    const releaseCharge = this.currentHoldProgress;
    const releaseSpeed = this.freestyleSpinSpeed;

    note.holdState = 'completed';
    note.holdProgress = 1;
    this.activeHoldNote = null;
    this.currentHoldProgress = 0;
    this.freestyleSpinSpeed = 0;
    this.ui.updateFreestyleMeter(false, 0);

    const baseBonus = fullCompletion ? 420 : 180;
    const awarded = this.judgements.addFreestyleBonus(baseBonus, fullCompletion ? 0.14 : 0.06, fullCompletion);
    const stats = this.judgements.getStats();
    const comboTier = this.getComboTier(stats.combo);

    if (comboTier > this.lastComboTier) {
      this.lastComboTier = comboTier;
      this.comboEdgePulse = 1.0;
      this.audio.playComboTierUpSfx(comboTier);
      this.ui.spawnStreakBanner(comboTier);
    }

    // Transfer angular momentum smoothly from freestyle spin into the parabolic aerial jump arc
    const rotations = this.skater.beginAerialJumpFromSpin(
      this.freestyleSpinAngle,
      releaseSpeed,
      releaseCharge,
      comboTier,
      fullCompletion
    );
    const isQuad = fullCompletion && rotations >= 4;
    if (isQuad) {
      this.pendingQuadSlowMo = true;
    }

    // Launch into soaring 3D Quadruple/Triple Axel Aerial Jump (full) or Spin Hop (partial)
    this.triggerSkaterFlourish(fullCompletion ? 'aerial_jump' : 'leap');
    this.audio.playSpinReleaseSfx(fullCompletion);

    const burstColor = fullCompletion ? 0xffe98a : 0x7ef2ff;
    this.visuals.spawnPerfectCrystalBurst(
      this.skaterWorldX,
      this.skaterWorldZ,
      burstColor,
      comboTier,
      fullCompletion
    );
    this.visuals.spawnSpinReleaseFrostBurst(this.skaterWorldX, this.skaterWorldZ, false);
    this.perfectTrailBoostTimer = Math.max(this.perfectTrailBoostTimer, fullCompletion ? 1.85 : 0.9);
    this.crystalSurgeTimer = Math.max(this.crystalSurgeTimer, fullCompletion ? 1.15 : 0.5);

    const screenPt = this.projectSkaterHeadToScreen();
    const title = isQuad
      ? 'QUADRUPLE AXEL!'
      : fullCompletion
      ? comboTier >= 2
        ? 'TRIPLE AXEL LEAP!'
        : 'AXEL LEAP!'
      : 'SPIN HOP!';
    this.ui.spawnFreestylePopup(title, `+${ytPlayables.formatNumber(awarded)} FREESTYLE`, fullCompletion ? '#ffe98a' : '#8ef6ff', screenPt.x, screenPt.y);

    if (fullCompletion) {
      this.camZoomKick = Math.min(2.2, 1.2 + comboTier * 0.25);
      this.camFovPulse = 2.8;
      this.triggerCameraSwoop('aerial_swoop', 1.48);
      triggerHaptic(24);
    } else {
      this.camFovPulse = 1.2;
      this.triggerCameraSwoop('perfect_swoop', 0.85);
      triggerHaptic(12);
    }
    this.checkAndRecordAchievements(false);
  }

  // ---- Simulation & 3D Camera Step ----

  private stepSimulation(rawDt: number, deterministic: boolean): void {
    // Update Dramatic Slow-Motion Replay timer & smooth cinematic time dilation
    let timeScale = 1.0;
    if (this.slowMoTimer > 0 && this.screen === 'playing') {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      const progress = 1 - this.slowMoTimer / Math.max(0.01, this.slowMoDuration);
      // Fast ease into 0.24x slow-mo, hold dramatic beat, smooth ramp back to 1.0x in final 22%
      const easeIn = Math.min(1, progress / 0.14);
      const easeOut = Math.min(1, (1 - progress) / 0.22);
      const env = Math.min(easeIn, easeOut);
      this.slowMoBlend = env;
      timeScale = THREE.MathUtils.lerp(1.0, 0.24, env);

      this.skater.setSlowMoHighlight(env);
      this.arena.setCinematicBoost(env);
      if (!this.photoModeActive) {
        const baseBloom = this.graphicsQuality === 'ultra' ? 0.16 : 0.15;
        this.bloomPass.strength = baseBloom + env * 0.06;
      }

      // Shimmering crystal burst sparkles throughout the slow-mo showcase
      this.slowMoSparkleAccum += rawDt;
      if (this.slowMoSparkleAccum >= 0.28) {
        this.slowMoSparkleAccum = 0;
        const sparkleCol = this.slowMoReason === 'flawless_finish' ? 0x8ef6ff : 0xffe98a;
        this.visuals.spawnFrostBurst(this.skaterWorldX, this.skaterWorldZ, 12, sparkleCol, 3);
      }

      if (this.slowMoTimer <= 0) {
        this.slowMoReason = 'none';
        this.slowMoBlend = 0;
        this.skater.setSlowMoHighlight(0);
        this.arena.setCinematicBoost(0);
        this.ui.setSlowMoBanner(false);
        this.audio.exitSlowMoDuck();
        if (!this.photoModeActive) {
          this.bloomPass.strength = this.graphicsQuality === 'ultra' ? 0.16 : 0.15;
        }
      }
    }

    const dt = rawDt * timeScale;
    this.elapsedClock += dt;
    this.pollGamepad();

    if (this.resultsUnlockTimer > 0) this.resultsUnlockTimer = Math.max(0, this.resultsUnlockTimer - rawDt);
    if (this.crystalSurgeTimer > 0) this.crystalSurgeTimer = Math.max(0, this.crystalSurgeTimer - dt);
    if (this.perfectTrailBoostTimer > 0) this.perfectTrailBoostTimer = Math.max(0, this.perfectTrailBoostTimer - dt);
    if (this.comboEdgePulse > 0) this.comboEdgePulse = Math.max(0, this.comboEdgePulse - dt * 2.2);
    if (this.camZoomKick > 0) this.camZoomKick = Math.max(0, this.camZoomKick - rawDt * 4.5);
    if (this.camMilestoneZoom > 0) this.camMilestoneZoom = Math.max(0, this.camMilestoneZoom - rawDt * 1.4);
    if (Math.abs(this.camFovPulse) > 0.005) {
      this.camFovPulse = THREE.MathUtils.lerp(this.camFovPulse, 0, Math.min(1, rawDt * 4.2));
    } else {
      this.camFovPulse = 0;
    }
    if (this.camShakeTimer > 0) this.camShakeTimer = Math.max(0, this.camShakeTimer - rawDt);
    if (this.carveSprayCooldown > 0) this.carveSprayCooldown = Math.max(0, this.carveSprayCooldown - dt);
    if (this.camSwoopTimer > 0) {
      this.camSwoopTimer = Math.max(0, this.camSwoopTimer - rawDt);
      if (this.camSwoopTimer <= 0 && !this.activeHoldNote) {
        this.camSwoopStyle = 'none';
      }
    }

    const beatDuration = this.audio.getBeatDuration();
    const totalBeats = this.selectedTrack.totalBeats;
    const songDuration = this.audio.getSongDuration();
    const pathSpeedScale = this.selectedTrack.pathSpeedScale ?? 1.0;
    const approachBeats = this.selectedTrack.approachBeats ?? 2.6;

    if (this.screen === 'playing') {
      if (this.slowMoTimer <= 0) {
        if (deterministic) this.audio.stepDeterministic(rawDt);
        else this.audio.advanceFallbackClock(rawDt);
      }

      const songTime = this.audio.getSongTime();
      this.lastSimSongTime = songTime;
      const beat = songTime / beatDuration;

      const beatFloor = Math.floor(beat);
      if (beatFloor > this.lastBeatFloor) {
        this.lastBeatFloor = beatFloor;
        this.beatPulse = 1.0;
      }
      this.beatPulse = Math.max(0, this.beatPulse - dt * 3.8);

      // Update active sustained Freestyle Spin hold note with smooth angular momentum transfer
      if (this.activeHoldNote && this.activeHoldNote.endTime) {
        const startT = this.activeHoldNote.time;
        const endT = this.activeHoldNote.endTime;
        const span = Math.max(0.15, endT - startT);
        const progress = THREE.MathUtils.clamp((songTime - startT) / span, 0, 1);
        this.currentHoldProgress = progress;
        this.activeHoldNote.holdProgress = progress;

        if (this.isInputHeld) {
          // Smooth S-curve target spin velocity + exponential momentum damping
          const smoothCharge = progress * progress * (3 - 2 * progress);
          const targetSpeed = 4.2 + smoothCharge * 20.8;
          this.freestyleSpinSpeed = THREE.MathUtils.lerp(
            this.freestyleSpinSpeed,
            targetSpeed,
            1 - Math.exp(-dt * 6.5)
          );
          this.freestyleSpinAngle += this.freestyleSpinSpeed * dt;
          this.ui.updateFreestyleMeter(true, progress);

          this.holdTickAccum += dt;
          if (this.holdTickAccum >= 0.14) {
            this.holdTickAccum -= 0.14;
            this.judgements.addFreestyleBonus(35, 0.022, false);
            this.audio.playSpinTick(progress);
            triggerHaptic(6);
          }

          if (songTime >= endT) {
            this.completeActiveHold(true);
          }
        } else {
          this.handleRhythmRelease();
        }
      }

      if (this.slowMoTimer <= 0) {
        const missed = this.judgements.collectMissedNotes(songTime);
        if (missed.length > 0) {
          this.lastComboTier = 0;
          this.perfectStreakCounter = 0;
          const screenPt = this.projectSkaterHeadToScreen();
          for (const m of missed) {
            const mPose = getSkaterPose(m.beat, totalBeats, pathSpeedScale);
            const mw = rinkNormToWorld(mPose.x, mPose.y);
            this.audio.playJudgementSfx('MISS', 0, m.type);
            this.ui.spawnJudgementPopup('MISS', 1, screenPt.x, screenPt.y);
            this.visuals.spawnShockwave(mw.x, mw.z, 2.0, COLOR_MISS, 0.28);
            this.triggerSkaterFlourish('stumble');
          }
        }
      }

      const pose = getSkaterPose(Math.min(beat, totalBeats), totalBeats, pathSpeedScale);
      const w = rinkNormToWorld(pose.x, pose.y);
      this.skaterWorldX = w.x;
      this.skaterWorldZ = w.z;
      this.skaterAngle = pose.angle;
      this.skaterSpeed = pose.speed;

      const stats = this.judgements.getStats();
      this.ui.updateHud(
        stats,
        getSectionName(beat, this.selectedTrack),
        songTime / Math.max(1, songDuration),
        this.beatPulse,
        this.getComboTier(stats.combo)
      );

      // Step competitive Ghost Rival AI during Rival Duel mode
      if (this.rivalDuelEnabled) {
        const rivalEvents = this.ghostRival.update(dt, songTime);
        this.ui.updateDuelHud(true, stats.score, this.ghostRival.score, this.ghostRival.rivalName);

        for (const ev of rivalEvents) {
          const rPos = this.rivalSkater.root.position;
          if (ev.kind === 'hit' || ev.kind === 'spin_start') {
            this.visuals.spawnRivalBeatHit(rPos.x, rPos.z, ev.judgement ?? 'GREAT');
          } else if (ev.kind === 'spin_release') {
            this.rivalSkater.beginAerialJumpFromSpin(
              this.ghostRival.freestyleSpinAngle,
              Math.max(12, this.ghostRival.freestyleSpinSpeed),
              1.0,
              this.ghostRival.getComboTier(),
              Boolean(ev.fullCompletion)
            );
            this.visuals.spawnRivalBeatHit(rPos.x, rPos.z, 'PERFECT');
            this.visuals.spawnSpinReleaseFrostBurst(rPos.x, rPos.z, true);
          } else if (ev.kind === 'miss') {
            this.visuals.spawnRivalBeatHit(rPos.x, rPos.z, 'MISS');
          }
        }
      }

      this.visuals.updateBeatMarkersAndPath(
        true,
        this.judgements.notes,
        songTime,
        beat,
        beatDuration,
        totalBeats,
        this.selectedTrack.theme,
        approachBeats,
        pathSpeedScale,
        this.judgements.getPerfectWindow(),
        this.judgements.getGoodWindow()
      );

      // Trigger Dramatic Slow-Mo Replay on a flawless combo finish right at the finale!
      if (
        !this.flawlessFinishSlowMoTriggered &&
        songTime >= songDuration - 0.12 &&
        stats.counts.MISS === 0 &&
        stats.judgedNotes > 0
      ) {
        this.flawlessFinishSlowMoTriggered = true;
        this.triggerSlowMoReplay('flawless_finish');
      }

      if (songTime >= songDuration + 1.2 && this.slowMoTimer <= 0) {
        this.finishDelayTimer += rawDt;
        if (this.finishDelayTimer >= 0.3) {
          this.finishRoutine();
        }
      }
    } else {
      this.titleClock += dt;
      const idleBeat = -(this.titleClock / beatDuration) * 0.72;
      const pose = getSkaterPose(idleBeat, totalBeats, 1.0);
      const w = rinkNormToWorld(pose.x, pose.y);
      this.skaterWorldX = w.x;
      this.skaterWorldZ = w.z;
      this.skaterAngle = pose.angle;
      this.skaterSpeed = pose.speed;
      this.beatPulse = 0.5 + 0.5 * Math.sin(this.titleClock * 3.8);

      this.visuals.updateBeatMarkersAndPath(
        false,
        this.judgements.notes,
        0,
        0,
        beatDuration,
        totalBeats,
        this.selectedTrack.theme
      );
    }

    // Flourish progress
    let flourishProg = 0;
    if (this.activeFlourish === 'freestyle_spin') {
      flourishProg = this.currentHoldProgress;
    } else if (this.flourishTimer > 0) {
      this.flourishTimer = Math.max(0, this.flourishTimer - dt);
      flourishProg = 1 - this.flourishTimer / Math.max(0.01, this.flourishDuration);
      if (this.flourishTimer <= 0) {
        this.activeFlourish = 'none';
      }
    }

    const energy = this.screen === 'playing' ? this.judgements.energy : 0.28;
    const comboTier = this.screen === 'playing' ? this.getComboTier(this.judgements.combo) : 0;
    const isHoldingSpin = this.activeHoldNote !== null;
    const isSpinning =
      this.activeFlourish === 'spin' ||
      this.activeFlourish === 'leap' ||
      this.activeFlourish === 'freestyle_spin' ||
      this.activeFlourish === 'aerial_jump';

    const telemetry = this.skater.update(
      dt,
      this.elapsedClock,
      this.skaterWorldX,
      this.skaterWorldZ,
      this.skaterAngle,
      this.beatPulse,
      energy,
      comboTier,
      this.selectedOutfit,
      this.activeFlourish,
      flourishProg,
      this.freestyleSpinAngle,
      this.currentHoldProgress,
      this.freestyleSpinSpeed
    );
    this.skaterJumpHeight = telemetry.jumpHeight;
    this.skater.getHandWorldPositions(this.handLeftPos, this.handRightPos);
    this.skater.getBladeWorldPositions(
      this.bladeLeftPos,
      this.bladeRightPos,
      this.elapsedClock,
      this.skaterAngle
    );

    // Dynamic procedural skating SFX driven by velocity, turn rate, and grounded state
    if (this.screen === 'playing') {
      const isGrounded = telemetry.jumpHeight < 0.14;
      this.audio.updateSkatingAudio({
        speed: Math.min(1, this.skaterSpeed * 1.45),
        turnRate: telemetry.turnRate,
        isGrounded,
        isSpinning: this.activeFlourish === 'freestyle_spin' || this.activeFlourish === 'spin',
        isSlowMo: this.slowMoTimer > 0,
      });
      if (isGrounded && telemetry.turnRate > 1.25 && this.slowMoTimer <= 0) {
        this.audio.playCarveEdgeAccent(Math.min(1, (telemetry.turnRate - 0.9) * 0.55));
      }
    }

    // Jump landing frosty ice-dust cloud, twin carved landing gouge marks, landing SFX & Quad Slow-Mo!
    if (telemetry.justLanded) {
      this.visuals.spawnLandingFrostCloud(
        this.skaterWorldX,
        this.skaterWorldZ,
        telemetry.landingIntensity,
        false
      );
      this.arena.carveLandingMarks(
        this.skaterWorldX,
        this.skaterWorldZ,
        this.skaterAngle,
        telemetry.landingIntensity,
        false
      );
      if (this.screen === 'playing') {
        this.audio.playSkateLandingImpact(telemetry.landingIntensity);
        if (this.pendingQuadSlowMo) {
          this.pendingQuadSlowMo = false;
          this.triggerSlowMoReplay('quad_jump');
        }
      }
    }

    // Continuous blade-contact frosty ice-dust particles (glides, turns, spins)
    this.visuals.spawnBladeFrostDust(
      dt,
      this.bladeLeftPos,
      this.bladeRightPos,
      this.skaterAngle,
      this.skaterSpeed,
      telemetry.turnRate,
      telemetry.turnSign,
      telemetry.jumpHeight,
      this.activeFlourish === 'freestyle_spin' || this.activeFlourish === 'spin',
      false
    );

    // Update Ghost Rival 3D Skater side-by-side along the routine path
    let rivalTurnRate = 0;
    let rivalJumpHeight = 0;
    let rivalSpinning = false;
    const showRival = this.rivalDuelEnabled && (this.screen === 'playing' || this.screen === 'title');
    this.rivalSkater.setVisible(showRival);

    if (showRival) {
      const songTime = this.screen === 'playing' ? this.lastSimSongTime : 0;
      const baseBeat =
        this.screen === 'playing'
          ? Math.min(totalBeats, songTime / beatDuration)
          : -(this.titleClock / beatDuration) * 0.72;
      // Subtle lead/lag beat offset based on live score differential so the duel feels physically alive
      const scoreDiff = this.screen === 'playing' ? this.ghostRival.score - this.judgements.score : 0;
      const rivalBeatShift = THREE.MathUtils.clamp(scoreDiff / 8000, -0.14, 0.14) - 0.05;
      const rivalBeat =
        this.screen === 'playing'
          ? Math.max(0, Math.min(totalBeats, baseBeat + rivalBeatShift))
          : baseBeat - 0.35;
      const rivalPose = getSkaterPose(rivalBeat, totalBeats, this.screen === 'playing' ? pathSpeedScale : 1.0);
      const rw = rinkNormToWorld(rivalPose.x, rivalPose.y);
      // Offset rival cleanly to the right flank of the choreography path so both skaters are side-by-side
      const perpX = -Math.sin(rivalPose.angle);
      const perpZ = Math.cos(rivalPose.angle);
      const laneOffset = 1.85;
      const rx = rw.x + perpX * laneOffset;
      const rz = rw.z + perpZ * laneOffset;

      const rivalTelemetry = this.rivalSkater.update(
        dt,
        this.elapsedClock,
        rx,
        rz,
        rivalPose.angle,
        this.beatPulse,
        this.screen === 'playing' ? this.ghostRival.energy : 0.32,
        this.screen === 'playing' ? this.ghostRival.getComboTier() : 0,
        this.selectedOutfit,
        this.screen === 'playing' ? this.ghostRival.activeFlourish : 'none',
        this.screen === 'playing' ? this.ghostRival.getFlourishProgress() : 0,
        this.ghostRival.freestyleSpinAngle,
        this.ghostRival.holdProgress,
        this.ghostRival.freestyleSpinSpeed
      );
      rivalTurnRate = rivalTelemetry.turnRate;
      rivalJumpHeight = rivalTelemetry.jumpHeight;
      rivalSpinning =
        this.screen === 'playing' &&
        (this.ghostRival.activeFlourish === 'freestyle_spin' || this.ghostRival.activeFlourish === 'spin');

      this.rivalSkater.getBladeWorldPositions(
        this.rivalBladeLeftPos,
        this.rivalBladeRightPos,
        this.elapsedClock,
        rivalPose.angle
      );

      if (rivalTelemetry.justLanded && this.screen === 'playing') {
        this.visuals.spawnLandingFrostCloud(rx, rz, rivalTelemetry.landingIntensity, true);
        this.arena.carveLandingMarks(rx, rz, rivalPose.angle, rivalTelemetry.landingIntensity, true);
      }

      this.visuals.spawnBladeFrostDust(
        dt,
        this.rivalBladeLeftPos,
        this.rivalBladeRightPos,
        rivalPose.angle,
        rivalPose.speed,
        rivalTelemetry.turnRate,
        rivalTelemetry.turnSign,
        rivalTelemetry.jumpHeight,
        rivalSpinning,
        true
      );
    }

    // Spawn crisp ice-spray particle bursts when carving sharp turns on the ice
    if (telemetry.turnRate > 1.15 && telemetry.jumpHeight < 0.18 && this.carveSprayCooldown <= 0) {
      this.carveSprayCooldown = 0.055;
      this.visuals.spawnCarveSpray(
        this.skaterWorldX,
        this.skaterWorldZ,
        this.skaterAngle,
        telemetry.turnSign,
        Math.min(1.6, telemetry.turnRate * 0.5)
      );
    }

    // Subtle smooth camera sway banking into turns
    const targetRoll =
      this.screen === 'playing'
        ? THREE.MathUtils.clamp(-telemetry.turnSign * telemetry.turnRate * 0.008, -0.028, 0.028)
        : 0;
    this.camSwayRoll = THREE.MathUtils.lerp(this.camSwayRoll, targetRoll, Math.min(1, dt * 4.5));

    const perfectTrailBoost = Math.min(1, this.perfectTrailBoostTimer / 1.1);
    this.visuals.updateTrailsAndParticles(
      dt,
      this.elapsedClock,
      this.skaterWorldX,
      this.skaterWorldZ,
      this.skaterAngle,
      this.selectedOutfit,
      energy,
      comboTier,
      isSpinning,
      this.crystalSurgeTimer > 0,
      this.handLeftPos,
      this.handRightPos,
      perfectTrailBoost,
      isHoldingSpin,
      this.currentHoldProgress
    );

    const activeStats = this.screen === 'playing' ? this.judgements.getStats() : null;
    this.arena.update(
      dt,
      this.elapsedClock,
      this.skater.root.position,
      this.beatPulse,
      energy,
      comboTier,
      this.comboEdgePulse,
      telemetry.turnRate,
      telemetry.jumpHeight,
      {
        combo: activeStats?.combo ?? 0,
        score: activeStats?.score ?? 0,
        bpm: this.selectedTrack.bpm,
        speedMultiplier: activeStats?.speedMultiplier ?? 1,
        isSpinning: this.activeFlourish === 'freestyle_spin' || this.activeFlourish === 'spin',
        leftBlade: this.bladeLeftPos,
        rightBlade: this.bladeRightPos,
        rivalActive: showRival,
        rivalLeftBlade: this.rivalBladeLeftPos,
        rivalRightBlade: this.rivalBladeRightPos,
        rivalTurnRate,
        rivalJumpHeight,
        rivalSpinning,
      }
    );

    // Trigger subtle atmospheric weather banner when outdoor weather steps up during gameplay
    if (this.screen === 'playing') {
      const nextWeather = this.arena.getWeatherState();
      const rank = (w: WeatherState) =>
        w === 'aurora_flurry' ? 3 : w === 'aurora_sweep' ? 2 : w === 'snow_flurry' ? 1 : 0;
      if (rank(nextWeather) > rank(this.lastWeatherState)) {
        this.ui.spawnWeatherBanner(nextWeather);
      }
      this.lastWeatherState = nextWeather;
    }

    this.updateCamera(rawDt);
  }

  private updateCamera(dt: number): void {
    const isPortrait = window.innerWidth < window.innerHeight;
    const baseFov = isPortrait ? 56 : 46;
    let targetFovOffset = 0;

    // Dramatic Low-Angle Orbiting Slow-Motion Replay Camera
    if (this.screen === 'playing' && this.slowMoTimer > 0) {
      const p = 1 - this.slowMoTimer / Math.max(0.01, this.slowMoDuration);
      const sweepSpan = this.slowMoReason === 'flawless_finish' ? 2.15 : 1.75;
      const orbitAzimuth = this.slowMoOrbitStartAngle + p * sweepSpan * this.camSwoopDir;
      const radius = isPortrait ? 7.6 : 6.1;
      const lowHeight = 1.65 + Math.sin(p * Math.PI) * 0.55 + this.skaterJumpHeight * 0.4;

      this.camTargetPos.set(
        this.skaterWorldX + Math.sin(orbitAzimuth) * radius,
        lowHeight,
        this.skaterWorldZ + Math.cos(orbitAzimuth) * radius
      );
      this.camLookTarget.set(
        this.skaterWorldX,
        1.42 + this.skaterJumpHeight * 0.55,
        this.skaterWorldZ
      );

      this.camFovOffset = THREE.MathUtils.lerp(this.camFovOffset, -6.5, Math.min(1, dt * 5.0));
      const desiredFov = baseFov + this.camFovOffset;
      if (Math.abs(this.camera.fov - desiredFov) > 0.02) {
        this.camera.fov = desiredFov;
        this.camera.updateProjectionMatrix();
      }

      this.camera.position.lerp(this.camTargetPos, Math.min(1, dt * 6.2));
      this.camera.lookAt(this.camLookTarget);
      this.camera.rotateZ(Math.sin(p * Math.PI) * 0.035 * this.camSwoopDir);
      return;
    }

    if (this.screen === 'playing') {
      const stats = this.judgements.getStats();
      const comboTier = this.getComboTier(stats.combo);
      const isHoldingSpin = this.activeHoldNote !== null;
      const isAerial = this.activeFlourish === 'aerial_jump' || this.activeFlourish === 'leap';

      // Compute smooth cinematic orbital angle, close-up blend & FOV offset without disorienting beat-ring readability
      let targetOrbit = 0;
      let targetCloseUp = 0;

      // Gentle rhythmic broadcast crane drift during high-combo streaks (10+, 25+, 50+)
      if (comboTier >= 1) {
        targetOrbit += Math.sin(this.elapsedClock * (0.52 + comboTier * 0.09)) * (0.12 + comboTier * 0.075);
      }

      if (isHoldingSpin) {
        // Intimate smooth close-up orbital spin around the pirouetting skater
        targetOrbit += this.camSwoopDir * (0.38 + this.currentHoldProgress * 0.48);
        targetCloseUp = 0.88;
        targetFovOffset -= 2.4 + this.currentHoldProgress * 1.2;
      } else if (this.camSwoopTimer > 0) {
        const p = 1 - this.camSwoopTimer / Math.max(0.01, this.camSwoopDuration);
        const arcEnv = Math.sin(p * Math.PI); // Smooth ease-in and ease-out back to neutral
        if (this.camSwoopStyle === 'combo_spin') {
          targetOrbit += this.camSwoopDir * arcEnv * (0.64 + comboTier * 0.1);
          targetCloseUp = arcEnv * (0.76 + comboTier * 0.08);
          targetFovOffset -= arcEnv * (1.8 + comboTier * 0.4);
        } else if (this.camSwoopStyle === 'aerial_swoop') {
          targetOrbit += this.camSwoopDir * arcEnv * 0.62;
          targetCloseUp = arcEnv * 0.66;
          targetFovOffset += arcEnv * 2.4;
        } else if (this.camSwoopStyle === 'freestyle_closeup') {
          targetOrbit += this.camSwoopDir * arcEnv * 0.56;
          targetCloseUp = arcEnv * 0.8;
          targetFovOffset -= arcEnv * 2.2;
        } else if (this.camSwoopStyle === 'perfect_swoop') {
          targetOrbit += this.camSwoopDir * arcEnv * 0.25;
          targetCloseUp = arcEnv * 0.3;
          targetFovOffset -= arcEnv * 1.1;
        }
      }

      // Clamp orbital swing so arena orientation never flips and upcoming beat rings stay crystal-clear
      targetOrbit = THREE.MathUtils.clamp(targetOrbit, -0.98, 0.98);
      targetFovOffset = THREE.MathUtils.clamp(targetFovOffset + this.camFovPulse, -4.0, 3.6);

      // Broadcast mode ('C' key) stays higher and gentler so players retain wide sightlines
      const modeScale = this.cameraMode === 'broadcast' ? 0.58 : 1.0;
      this.camOrbitAngle = THREE.MathUtils.lerp(this.camOrbitAngle, targetOrbit * modeScale, Math.min(1, dt * 4.4));
      this.camCloseUpBlend = THREE.MathUtils.lerp(this.camCloseUpBlend, targetCloseUp * modeScale, Math.min(1, dt * 4.6));
      this.camFovOffset = THREE.MathUtils.lerp(this.camFovOffset, targetFovOffset * modeScale, Math.min(1, dt * 5.2));

      const totalZoom = this.camZoomKick + this.camMilestoneZoom;

      const leadX = Math.cos(this.skaterAngle) * 1.65;
      const leadZ = Math.sin(this.skaterAngle) * 1.1;

      const baseDist =
        this.cameraMode === 'chase'
          ? isPortrait
            ? 16.8
            : 13.4
          : isPortrait
          ? 20.5
          : 16.8;
      const baseHeight =
        this.cameraMode === 'chase'
          ? isPortrait
            ? 7.2
            : 5.35
          : isPortrait
          ? 10.2
          : 8.1;

      const orbitRadius = Math.max(
        8.2,
        baseDist - totalZoom * 0.65 - this.camCloseUpBlend * (this.cameraMode === 'chase' ? 3.1 : 2.5)
      );
      const minHeight = this.cameraMode === 'chase' ? 3.85 : 6.2;
      const orbitHeight = Math.max(
        minHeight,
        baseHeight -
          totalZoom * 0.22 -
          this.camCloseUpBlend * (this.cameraMode === 'chase' ? 1.05 : 1.3) +
          (isAerial ? this.skaterJumpHeight * 0.42 : 0)
      );

      const anchorX =
        this.skaterWorldX * (this.cameraMode === 'chase' ? 0.62 : 0.48) +
        leadX * (this.cameraMode === 'chase' ? 0.3 : 0.1);
      const anchorZ = this.skaterWorldZ * (this.cameraMode === 'chase' ? 0.46 : 0.36);

      const orbitOffsetX = Math.sin(this.camOrbitAngle) * orbitRadius;
      const orbitOffsetZ = Math.cos(this.camOrbitAngle) * orbitRadius;

      this.camTargetPos.set(
        anchorX + orbitOffsetX + Math.sin(this.elapsedClock * 0.55) * 0.24,
        orbitHeight,
        anchorZ + orbitOffsetZ
      );

      // Keep look target anchored on skater + slight path lookahead so upcoming beat rings stay crystal-clear
      const lookY = 1.48 + (isAerial ? this.skaterJumpHeight * 0.48 : isHoldingSpin ? 0.24 : 0);
      this.camLookTarget.set(
        this.skaterWorldX * (0.64 + this.camCloseUpBlend * 0.24) + leadX * (0.44 * (1 - this.camCloseUpBlend * 0.42)),
        lookY,
        this.skaterWorldZ * (0.48 + this.camCloseUpBlend * 0.32) + leadZ * 0.34 - 1.2 * (1 - this.camCloseUpBlend * 0.42)
      );
    } else {
      // Sweeping low-angle hero showcase over the reflective 3D rink, stadium gantries & aurora sky
      const sway = Math.sin(this.titleClock * 0.28) * 4.4;
      this.camTargetPos.set(sway, isPortrait ? 6.6 : 4.85, isPortrait ? 18.2 : 14.8);
      this.camLookTarget.set(this.skaterWorldX * 0.35, 1.85, this.skaterWorldZ * 0.22 - 1.6);
      this.camFovOffset = THREE.MathUtils.lerp(this.camFovOffset, 0, Math.min(1, dt * 4.0));
    }

    const desiredFov = baseFov + this.camFovOffset;
    if (Math.abs(this.camera.fov - desiredFov) > 0.02) {
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }

    const lerpAmt = Math.min(1, dt * 4.6);
    this.camera.position.lerp(this.camTargetPos, lerpAmt);

    if (this.camShakeTimer > 0) {
      this.camera.position.x += (Math.random() - 0.5) * this.camShakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.camShakeIntensity;
    }

    this.camera.lookAt(this.camLookTarget);
    const dynamicRoll = this.camSwayRoll + Math.sin(this.camOrbitAngle) * 0.02;
    if (Math.abs(dynamicRoll) > 0.0005) {
      this.camera.rotateZ(dynamicRoll);
    }
  }

  private pollGamepad(): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    const pads = navigator.getGamepads();
    let anyPressed = false;
    for (const pad of pads) {
      if (!pad) continue;
      for (let i = 0; i < Math.min(8, pad.buttons.length); i++) {
        if (pad.buttons[i]?.pressed) {
          anyPressed = true;
          break;
        }
      }
      if (anyPressed) break;
    }

    if (anyPressed && !this.prevGamepadPressed) {
      if (this.systemPaused || this.adInProgress) {
        this.prevGamepadPressed = anyPressed;
        return;
      }
      if (this.screen === 'title') {
        if (this.customTunesOpen) this.closeCustomTunes();
        else if (this.outfitMenuOpen) this.closeOutfitMenu();
        else if (this.trophyRoomOpen) this.closeTrophyRoom();
        else if (this.ready) this.startRoutine();
      } else if (this.screen === 'playing' && !this.isPaused && !this.photoModeActive && this.slowMoTimer <= 0) {
        this.isInputHeld = true;
        this.handleRhythmTap();
      } else if (this.screen === 'gameover' && this.resultsUnlockTimer <= 0) {
        void this.handleResultsReplayWithAd();
      }
    } else if (!anyPressed && this.prevGamepadPressed) {
      if (this.isInputHeld) {
        this.isInputHeld = false;
        this.handleRhythmRelease();
      }
    }
    this.prevGamepadPressed = anyPressed;
  }

  // ---- Deterministic `window.game` Debug/Playtest Handle ----

  private registerWindowHandle(): void {
    const getSnapshot = (): GameStateSnapshot => {
      const stats =
        this.screen === 'gameover' && this.lastCompletedStats
          ? this.lastCompletedStats
          : this.judgements.getStats();
      const songTime = this.screen === 'playing' ? this.lastSimSongTime : 0;
      const beatDur = this.audio.getBeatDuration();
      const songDur = this.audio.getSongDuration();
      return {
        screen: this.screen,
        trackId: this.selectedTrack.id,
        trackTitle: this.selectedTrack.title,
        isBonusTrack: Boolean(this.selectedTrack.isBonus),
        isChallengeStage: Boolean(this.selectedTrack.isChallengeStage),
        challengeIcePattern: this.selectedTrack.challengeIcePattern ?? null,
        isCustomTrack: Boolean(this.selectedTrack.isCustom),
        isTourTrack: Boolean(this.selectedTrack.isTour),
        tourLevel: this.selectedTrack.tourLevel ?? null,
        tourChapterName: this.selectedTrack.tourChapterName ?? null,
        highestUnlockedLevel: this.tourProgress.highestUnlockedLevel,
        totalTourStars: getTotalTourStars(this.tourProgress),
        difficulty: this.selectedTrack.difficulty,
        bpm: this.selectedTrack.bpm,
        soundtrackTheme: this.soundtrackTheme,
        activeSoundtrackStyle: this.audio.resolveSoundtrackStyle(this.selectedTrack),
        outfitId: this.selectedOutfit.id,
        unlockedOutfits: [...this.outfitProgress.unlockedOutfitIds],
        outfitMenuOpen: this.outfitMenuOpen,
        trophyRoomOpen: this.trophyRoomOpen,
        customTunesOpen: this.customTunesOpen,
        routineEditorOpen: this.routineEditorOpen,
        unlockedAchievements: [...this.savedAchievements.unlockedIds],
        totalBeatsHit: this.savedAchievements.stats.totalBeatsHit,
        comboTier: this.getComboTier(stats.combo),
        score: stats.score,
        lives: 1,
        combo: stats.combo,
        maxCombo: stats.maxCombo,
        multiplier: stats.multiplier,
        speedMultiplier: stats.speedMultiplier,
        accuracy: stats.accuracy,
        songTime: Math.round(songTime * 1000) / 1000,
        songDuration: Math.round(songDur * 1000) / 1000,
        currentBeat: Math.round((songTime / beatDur) * 100) / 100,
        counts: stats.counts,
        grade: stats.grade,
        cameraMode: this.cameraMode,
        cameraSwoopActive: this.camSwoopTimer > 0 || this.activeHoldNote !== null,
        cameraSwoopStyle: this.activeHoldNote ? 'freestyle_closeup' : this.camSwoopStyle,
        cameraFov: Math.round(this.camera.fov * 100) / 100,
        slowMoActive: this.slowMoTimer > 0,
        slowMoReason: this.slowMoReason,
        photoModeActive: this.photoModeActive,
        photoFilter: this.photoSettings.filter,
        photoUiHidden: this.photoModeOverlay.isUiHidden(),
        photoVignette: this.photoSettings.vignette,
        photoSpotlight: this.photoSettings.spotlight,
        graphicsQuality: this.graphicsQuality,
        arenaThemeId: this.arena.getActiveArenaThemeId(),
        weatherState: this.arena.getWeatherState(),
        weatherIntensity: this.arena.getWeatherIntensity(),
        rivalDuelEnabled: this.rivalDuelEnabled,
        rivalScore: this.rivalDuelEnabled ? this.ghostRival.score : 0,
        rivalCombo: this.rivalDuelEnabled ? this.ghostRival.combo : 0,
        rivalAccuracy: this.rivalDuelEnabled ? this.ghostRival.getAccuracy() : 100,
        rivalLead: this.rivalDuelEnabled ? stats.score - this.ghostRival.score : 0,
        rivalOutcome: this.lastDuelSummary?.outcome ?? null,
        inPlayablesEnv: ytPlayables.isInPlayablesEnv(),
        language: ytPlayables.getActiveLanguage(),
        player: {
          x: Math.round(this.skaterWorldX * 100) / 100,
          y: Math.round(this.skaterWorldZ * 100) / 100,
          angle: Math.round(this.skaterAngle * 100) / 100,
          flourish: this.activeFlourish,
          isHoldingSpin: this.activeHoldNote !== null,
          holdProgress: Math.round(this.currentHoldProgress * 100) / 100,
        },
      };
    };

    window.game = {
      get state() {
        return getSnapshot();
      },
      sim: (seconds: number) => {
        const steps = Math.max(1, Math.ceil(seconds / (1 / 60)));
        const dt = seconds / steps;
        for (let i = 0; i < steps; i++) {
          this.stepSimulation(dt, true);
        }
      },
      pause: () => {
        this.isPaused = true;
        this.isInputHeld = false;
        this.audio.pause();
        this.syncModalVisibility();
      },
      resume: () => {
        this.isPaused = false;
        this.audio.resume();
        this.syncModalVisibility();
      },
      triggerTap: () => this.handleRhythmTap(),
      triggerHoldStart: () => {
        this.isInputHeld = true;
        this.handleRhythmTap();
      },
      triggerHoldRelease: () => {
        this.isInputHeld = false;
        this.handleRhythmRelease();
      },
      toggleCameraMode: () => this.toggleCameraMode(),
      toggleGraphicsQuality: (quality?: GraphicsQuality) => this.toggleGraphicsQuality(quality),
      toggleRivalDuel: (enabled?: boolean) => this.toggleRivalDuel(enabled),
      setSoundtrackTheme: (theme: SoundtrackThemeId) => this.setSoundtrackTheme(theme),
      enterPhotoMode: () => this.enterPhotoMode(),
      exitPhotoMode: () => this.exitPhotoMode(),
      setPhotoFilter: (preset: PhotoFilterPreset) => this.setPhotoFilter(preset),
      triggerSlowMoReplay: (reason?: 'quad_jump' | 'flawless_finish') =>
        this.triggerSlowMoReplay(reason ?? 'quad_jump'),
      startRoutine: () => this.startRoutine(),
      selectTrack: (trackId: string) => this.selectTrack(trackId as TrackId, false),
      selectTourLevel: (levelNum: number) => this.selectTourLevel(levelNum, false),
      selectTourChapter: (chapterIndex: number) => this.selectTourChapter(chapterIndex),
      selectOutfit: (outfitId: string) => this.selectOutfit(outfitId, false),
      openOutfitMenu: () => this.openOutfitMenu(),
      closeOutfitMenu: () => this.closeOutfitMenu(),
      openTrophyRoom: () => this.openTrophyRoom(),
      closeTrophyRoom: () => this.closeTrophyRoom(),
      openCustomTunes: () => this.openCustomTunes(),
      closeCustomTunes: () => this.closeCustomTunes(),
      openRoutineEditor: () => this.openRoutineEditor(),
      closeRoutineEditor: () => this.closeRoutineEditor(),
    };
  }
}
