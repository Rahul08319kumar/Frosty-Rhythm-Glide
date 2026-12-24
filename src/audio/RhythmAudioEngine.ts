import type {
  BeatFlourishType,
  JudgementType,
  ResolvedSoundtrackStyle,
  SoundtrackThemeId,
} from '../types';
import { DEFAULT_TRACK_ID, getTrackById, type TrackDefinition } from '../rhythm/Tracks';
import { ytPlayables } from '../ytPlayables';

// Chromatic note frequencies (Hz) across C2..G6 for multi-key winter arrangements
const NOTE_FREQ: Record<string, number> = {
  C2: 65.41, Cs2: 69.30, D2: 73.42, Ds2: 77.78, E2: 82.41, F2: 87.31, Fs2: 92.50, G2: 98.00, Gs2: 103.83, A2: 110.00, As2: 116.54, B2: 123.47,
  C3: 130.81, Cs3: 138.59, D3: 146.83, Ds3: 155.56, E3: 164.81, F3: 174.61, Fs3: 185.00, G3: 196.00, Gs3: 207.65, A3: 220.00, As3: 233.08, B3: 246.94,
  C4: 261.63, Cs4: 277.18, D4: 293.66, Ds4: 311.13, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.00, Gs4: 415.30, A4: 440.00, As4: 466.16, B4: 493.88,
  C5: 523.25, Cs5: 554.37, D5: 587.33, Ds5: 622.25, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, Gs5: 830.61, A5: 880.00, As5: 932.33, B5: 987.77,
  C6: 1046.50, Cs6: 1108.73, D6: 1174.66, Ds6: 1244.51, E6: 1318.51, F6: 1396.91, Fs6: 1479.98, G6: 1567.98,
};

export class RhythmAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private sfxGain: GainNode | null = null;
  private glideGain: GainNode | null = null;
  private glideFilter: BiquadFilterNode | null = null;
  private scrapeGain: GainNode | null = null;
  private scrapeFilter: BiquadFilterNode | null = null;
  private scrapeMetalFilter: BiquadFilterNode | null = null;
  private whooshGain: GainNode | null = null;
  private whooshFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private isSlowMoDucked = false;
  private lastCarveAccentCtxTime = 0;

  private activeTrack: TrackDefinition = getTrackById(DEFAULT_TRACK_ID);
  private soundtrackTheme: SoundtrackThemeId = 'auto';
  private customAudioBuffer: AudioBuffer | null = null;
  private customAudioSource: AudioBufferSourceNode | null = null;

  private isPlaying = false;
  private isPaused = false;
  private isMuted = false;
  private systemAudioEnabled = true;
  private systemPaused = false;
  private adMuted = false;
  private pausedPreviewWasPlaying = false;
  private pausedPreviewTrack: TrackDefinition | null = null;
  private pausedEditorWasPlaying = false;
  private pausedEditorTrack: TrackDefinition | null = null;
  private pausedEditorTime = 0;

  private songStartCtxTime = 0;
  private pausedSongTime = 0;
  private fallbackSongTime = 0;

  // Eighth-note step scheduler (2 steps per beat)
  private nextStepIndex = 0;
  private schedulerTimer: number | null = null;
  private readonly lookaheadSec = 0.14;
  private readonly scheduleIntervalMs = 25;

  // Synth Studio live preview loop state
  private previewing = false;
  private previewTrack: TrackDefinition | null = null;
  private previewStepIndex = 0;
  private previewStartCtxTime = 0;
  private previewTimer: number | null = null;

  // Routine Editor seekable live preview state (supports both Uploaded Audio & Synth Studio)
  private editorPreviewPlaying = false;
  private editorPreviewTrack: TrackDefinition | null = null;
  private editorPreviewStartCtxTime = 0;
  private editorPreviewFallbackTime = 0;
  private editorPreviewStepIndex = 0;
  private editorPreviewTimer: number | null = null;
  private editorPreviewSource: AudioBufferSourceNode | null = null;
  private editorPreviewStartWallMs = 0;
  private editorPreviewStartOffsetSec = 0;

  public setTrack(track: TrackDefinition): void {
    this.activeTrack = track;
  }

  public getActiveTrack(): TrackDefinition {
    return this.activeTrack;
  }

  public setSoundtrackTheme(theme: SoundtrackThemeId): void {
    this.soundtrackTheme = theme;
  }

  public getSoundtrackTheme(): SoundtrackThemeId {
    return this.soundtrackTheme;
  }

  public resolveSoundtrackStyle(track: TrackDefinition = this.activeTrack): ResolvedSoundtrackStyle {
    if (this.soundtrackTheme !== 'auto') {
      return this.soundtrackTheme;
    }
    return track.soundtrackStyle ?? 'classic_winter';
  }

  public setCustomAudioBuffer(buffer: AudioBuffer | null): void {
    this.customAudioBuffer = buffer;
  }

  public getCustomAudioBuffer(): AudioBuffer | null {
    return this.customAudioBuffer;
  }

  public async decodeAudioFile(arrayBuffer: ArrayBuffer): Promise<AudioBuffer> {
    this.unlock();
    if (!this.ctx) {
      ytPlayables.logWarning();
      throw new Error('WebAudio is not supported in this browser.');
    }
    if (this.ctx.state === 'suspended' && !this.systemPaused && !this.adMuted) {
      try {
        await this.ctx.resume();
      } catch {
        // Continue decoding even if resume awaits another gesture
      }
    }
    try {
      return await this.ctx.decodeAudioData(arrayBuffer.slice(0));
    } catch (err) {
      ytPlayables.logWarning();
      throw err;
    }
  }

  public getBeatDuration(): number {
    return 60 / this.activeTrack.bpm;
  }

  public getTotalBeats(): number {
    return this.activeTrack.totalBeats;
  }

  public getSongDuration(): number {
    if (
      typeof this.activeTrack.customDurationSec === 'number' &&
      this.activeTrack.customDurationSec > 0
    ) {
      return this.activeTrack.customDurationSec;
    }
    return this.activeTrack.totalBeats * this.getBeatDuration();
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isEffectivelyMuted() ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 18000;
      this.musicFilter.Q.value = 0.7;
      this.musicFilter.connect(this.masterGain);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.72;
      this.musicGain.connect(this.musicFilter);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.9;
      this.sfxGain.connect(this.masterGain);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.0);
      this.setupGlideBed();
    }

    if (this.ctx && this.ctx.state === 'suspended' && !this.systemPaused && !this.adMuted) {
      this.ctx.resume().catch(() => {
        // Ignore resume failure in headless environments
      });
    }
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      // Gentle pink-ish smoothing for silky ice-blade hiss
      data[i] = (lastOut + 0.08 * white) / 1.08;
      lastOut = data[i];
      data[i] *= 2.2;
    }
    return buffer;
  }

  private setupGlideBed(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;

    // 1. Silky base ice-glide hiss
    const glideSrc = this.ctx.createBufferSource();
    glideSrc.buffer = this.noiseBuffer;
    glideSrc.loop = true;

    const glideFilter = this.ctx.createBiquadFilter();
    glideFilter.type = 'bandpass';
    glideFilter.frequency.value = 2600;
    glideFilter.Q.value = 2.4;

    const glideGain = this.ctx.createGain();
    glideGain.gain.value = 0;

    glideSrc.connect(glideFilter);
    glideFilter.connect(glideGain);
    glideGain.connect(this.sfxGain);
    glideSrc.start();

    this.glideFilter = glideFilter;
    this.glideGain = glideGain;

    // 2. Metallic steel-edge scraping layer for sharp carves & turns
    const scrapeSrc = this.ctx.createBufferSource();
    scrapeSrc.buffer = this.noiseBuffer;
    scrapeSrc.loop = true;
    scrapeSrc.playbackRate.value = 1.24;

    const scrapeFilter = this.ctx.createBiquadFilter();
    scrapeFilter.type = 'bandpass';
    scrapeFilter.frequency.value = 3400;
    scrapeFilter.Q.value = 5.8;

    const scrapeMetalFilter = this.ctx.createBiquadFilter();
    scrapeMetalFilter.type = 'peaking';
    scrapeMetalFilter.frequency.value = 5400;
    scrapeMetalFilter.Q.value = 11.0;
    scrapeMetalFilter.gain.value = 10.5;

    const scrapeGain = this.ctx.createGain();
    scrapeGain.gain.value = 0;

    scrapeSrc.connect(scrapeFilter);
    scrapeFilter.connect(scrapeMetalFilter);
    scrapeMetalFilter.connect(scrapeGain);
    scrapeGain.connect(this.sfxGain);
    scrapeSrc.start();

    this.scrapeFilter = scrapeFilter;
    this.scrapeMetalFilter = scrapeMetalFilter;
    this.scrapeGain = scrapeGain;

    // 3. Soft airy aerodynamic whoosh layer for high-speed glides & leaps
    const whooshSrc = this.ctx.createBufferSource();
    whooshSrc.buffer = this.noiseBuffer;
    whooshSrc.loop = true;
    whooshSrc.playbackRate.value = 0.72;

    const whooshFilter = this.ctx.createBiquadFilter();
    whooshFilter.type = 'bandpass';
    whooshFilter.frequency.value = 480;
    whooshFilter.Q.value = 1.3;

    const whooshGain = this.ctx.createGain();
    whooshGain.gain.value = 0;

    whooshSrc.connect(whooshFilter);
    whooshFilter.connect(whooshGain);
    whooshGain.connect(this.sfxGain);
    whooshSrc.start();

    this.whooshFilter = whooshFilter;
    this.whooshGain = whooshGain;
  }

  private stopCustomAudioSource(): void {
    if (this.customAudioSource) {
      try {
        this.customAudioSource.stop();
      } catch {
        // Ignore if source already ended
      }
      try {
        this.customAudioSource.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.customAudioSource = null;
    }
  }

  private startCustomAudioSourceAt(whenCtxTime: number, offsetSec: number): void {
    if (!this.ctx || !this.musicGain || !this.customAudioBuffer) return;
    this.stopCustomAudioSource();
    if (offsetSec >= this.customAudioBuffer.duration) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.customAudioBuffer;
    src.connect(this.musicGain);
    src.start(whenCtxTime, Math.max(0, offsetSec));
    this.customAudioSource = src;
  }

  public startSong(track?: TrackDefinition): void {
    if (track) {
      this.activeTrack = track;
    }
    this.unlock();
    this.stopSynthPreview();
    this.stopEditorPreview();
    this.stopScheduler();
    this.stopCustomAudioSource();

    this.isPlaying = true;
    this.isPaused = false;
    this.isSlowMoDucked = false;
    this.pausedSongTime = 0;
    this.fallbackSongTime = 0;
    this.nextStepIndex = 0;

    if (this.ctx && this.musicGain && this.musicFilter) {
      this.musicGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.musicGain.gain.setValueAtTime(0.72, this.ctx.currentTime);
      this.musicFilter.frequency.cancelScheduledValues(this.ctx.currentTime);
      this.musicFilter.frequency.setValueAtTime(18000, this.ctx.currentTime);
    }

    if (this.ctx) {
      // Slight 50ms lead-in so beat 0 schedules cleanly without clipping
      this.songStartCtxTime = this.ctx.currentTime + 0.05;
      if (this.activeTrack.customMode === 'upload' && this.customAudioBuffer) {
        this.startCustomAudioSourceAt(this.songStartCtxTime, 0);
      } else {
        this.startScheduler();
      }
    }
  }

  public stopSong(): void {
    this.isPlaying = false;
    this.isPaused = false;
    this.isSlowMoDucked = false;
    this.stopScheduler();
    this.stopCustomAudioSource();
    this.stopSynthPreview();
    this.stopEditorPreview();
    this.silenceSkatingAudio();
    if (this.ctx && this.musicGain && this.musicFilter) {
      this.musicGain.gain.setTargetAtTime(0.72, this.ctx.currentTime, 0.04);
      this.musicFilter.frequency.setTargetAtTime(18000, this.ctx.currentTime, 0.04);
    }
  }

  public pause(): void {
    if (!this.isPlaying || this.isPaused) return;
    this.pausedSongTime = this.getSongTime();
    this.isPaused = true;
    this.stopScheduler();
    this.stopCustomAudioSource();
    this.silenceSkatingAudio();
  }

  public resume(): void {
    if (!this.isPlaying || !this.isPaused) return;
    this.isPaused = false;
    if (this.isSlowMoDucked) {
      // Remain ducked until slow-mo finishes
      return;
    }
    if (this.ctx) {
      this.songStartCtxTime = this.ctx.currentTime - this.pausedSongTime;
      if (this.activeTrack.customMode === 'upload' && this.customAudioBuffer) {
        this.startCustomAudioSourceAt(this.ctx.currentTime, this.pausedSongTime);
      } else {
        this.nextStepIndex = Math.max(0, Math.ceil((this.pausedSongTime / this.getBeatDuration()) * 2));
        this.startScheduler();
      }
    }
  }

  /**
   * Smoothly ducks the rhythm track & holds exact beat timing during a mid-routine slow-motion replay
   * so no upcoming beats are missed and music resumes cleanly on beat.
   */
  public enterSlowMoDuck(isFinish = false): void {
    if (!this.isPlaying || this.isSlowMoDucked) return;
    this.isSlowMoDucked = true;

    if (!isFinish) {
      this.pausedSongTime = this.getSongTime();
      this.stopScheduler();
      this.stopCustomAudioSource();
    }

    if (this.ctx && this.musicGain && this.musicFilter) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.setTargetAtTime(isFinish ? 0.42 : 0.16, now, 0.08);
      this.musicFilter.frequency.setTargetAtTime(isFinish ? 2200 : 880, now, 0.1);
    }
    this.playSlowMoShimmer(isFinish);
  }

  public exitSlowMoDuck(): void {
    if (!this.isSlowMoDucked) return;
    this.isSlowMoDucked = false;

    if (this.ctx && this.musicGain && this.musicFilter) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.setTargetAtTime(0.72, now, 0.09);
      this.musicFilter.frequency.setTargetAtTime(18000, now, 0.09);
    }

    if (this.isPlaying && !this.isPaused && this.ctx) {
      this.songStartCtxTime = this.ctx.currentTime - this.pausedSongTime;
      if (this.activeTrack.customMode === 'upload' && this.customAudioBuffer) {
        this.startCustomAudioSourceAt(this.ctx.currentTime, this.pausedSongTime);
      } else {
        this.nextStepIndex = Math.max(0, Math.ceil((this.pausedSongTime / this.getBeatDuration()) * 2));
        this.startScheduler();
      }
    }
  }

  public isPreviewing(): boolean {
    return this.previewing;
  }

  public startSynthPreview(track: TrackDefinition): void {
    this.unlock();
    this.stopSynthPreview();
    this.stopEditorPreview();
    if (!this.ctx) return;

    this.previewTrack = track;
    this.previewing = true;
    this.previewStepIndex = 0;
    this.previewStartCtxTime = this.ctx.currentTime + 0.04;
    this.previewTimer = window.setInterval(() => this.schedulePreviewSteps(), this.scheduleIntervalMs);
    this.schedulePreviewSteps();
  }

  public updateSynthPreview(track: TrackDefinition): void {
    if (!this.previewing || !this.ctx) return;
    const prevBpm = this.previewTrack?.bpm ?? track.bpm;
    this.previewTrack = track;
    if (prevBpm !== track.bpm) {
      const newStepDur = 60 / track.bpm / 2;
      this.previewStartCtxTime = this.ctx.currentTime - this.previewStepIndex * newStepDur;
    }
  }

  public stopSynthPreview(): void {
    this.previewing = false;
    this.previewTrack = null;
    if (this.previewTimer !== null) {
      window.clearInterval(this.previewTimer);
      this.previewTimer = null;
    }
  }

  private schedulePreviewSteps(): void {
    if (!this.ctx || !this.previewing || !this.previewTrack || this.ctx.state !== 'running') return;
    const track = this.previewTrack;
    const stepDuration = 60 / track.bpm / 2;

    while (true) {
      const stepTime = this.previewStartCtxTime + this.previewStepIndex * stepDuration;
      if (stepTime > this.ctx.currentTime + this.lookaheadSec) {
        break;
      }
      if (stepTime >= this.ctx.currentTime - 0.05) {
        this.playMusicalStepForTrack(track, this.previewStepIndex, stepTime, true);
      }
      this.previewStepIndex++;
    }
  }

  // ---- Routine Editor Live Seekable Preview ----

  public isEditorPreviewPlaying(): boolean {
    return this.editorPreviewPlaying;
  }

  public startEditorPreview(track: TrackDefinition, startSec = 0): void {
    this.unlock();
    this.stopSynthPreview();
    this.stopEditorPreview();

    const duration =
      typeof track.customDurationSec === 'number' && track.customDurationSec > 0
        ? track.customDurationSec
        : (track.totalBeats * 60) / track.bpm;
    const clampedStart = Math.max(0, Math.min(Math.max(0, duration - 0.05), startSec));

    this.editorPreviewTrack = track;
    this.editorPreviewPlaying = true;
    this.editorPreviewStartOffsetSec = clampedStart;
    this.editorPreviewFallbackTime = clampedStart;
    this.editorPreviewStartWallMs = performance.now();

    if (!this.ctx) return;

    this.editorPreviewStartCtxTime = this.ctx.currentTime - clampedStart;

    if (track.customMode === 'upload' && this.customAudioBuffer && this.musicGain) {
      if (clampedStart < this.customAudioBuffer.duration) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.customAudioBuffer;
        src.connect(this.musicGain);
        src.start(this.ctx.currentTime, clampedStart);
        this.editorPreviewSource = src;
      }
    } else {
      const stepDur = 60 / track.bpm / 2;
      this.editorPreviewStepIndex = Math.max(0, Math.ceil(clampedStart / stepDur));
      this.editorPreviewTimer = window.setInterval(
        () => this.scheduleEditorPreviewSteps(),
        this.scheduleIntervalMs
      );
      this.scheduleEditorPreviewSteps();
    }
  }

  public stopEditorPreview(): void {
    this.editorPreviewPlaying = false;
    this.editorPreviewTrack = null;
    if (this.editorPreviewTimer !== null) {
      window.clearInterval(this.editorPreviewTimer);
      this.editorPreviewTimer = null;
    }
    if (this.editorPreviewSource) {
      try {
        this.editorPreviewSource.stop();
      } catch {
        // Ignore if already ended
      }
      try {
        this.editorPreviewSource.disconnect();
      } catch {
        // Ignore disconnect error
      }
      this.editorPreviewSource = null;
    }
  }

  public getEditorPreviewTime(): number {
    if (!this.editorPreviewPlaying || !this.editorPreviewTrack) {
      return this.editorPreviewFallbackTime;
    }
    if (this.ctx && this.ctx.state === 'running') {
      const t = Math.max(0, this.ctx.currentTime - this.editorPreviewStartCtxTime);
      this.editorPreviewFallbackTime = t;
      return t;
    }
    const elapsedWall = (performance.now() - this.editorPreviewStartWallMs) / 1000;
    const t = Math.max(0, this.editorPreviewStartOffsetSec + elapsedWall);
    this.editorPreviewFallbackTime = t;
    return t;
  }

  private scheduleEditorPreviewSteps(): void {
    if (
      !this.ctx ||
      !this.editorPreviewPlaying ||
      !this.editorPreviewTrack ||
      this.ctx.state !== 'running'
    ) {
      return;
    }
    const track = this.editorPreviewTrack;
    const stepDuration = 60 / track.bpm / 2;
    const maxSteps = track.totalBeats * 2 + 2;

    while (this.editorPreviewStepIndex < maxSteps) {
      const stepTime = this.editorPreviewStartCtxTime + this.editorPreviewStepIndex * stepDuration;
      if (stepTime > this.ctx.currentTime + this.lookaheadSec) {
        break;
      }
      if (stepTime >= this.ctx.currentTime - 0.05) {
        this.playMusicalStepForTrack(track, this.editorPreviewStepIndex, stepTime, false);
      }
      this.editorPreviewStepIndex++;
    }
  }

  public playEditorMarkerTick(isHold: boolean): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (isHold) {
      this.playCrystalBell(1046.5, now, 0.18, 0.14, 0.3);
      this.playSparkleTone(1567.98, now + 0.025, 0.16, 0.09);
    } else {
      this.playCrystalBell(880, now, 0.13, 0.12, 0.24);
    }
  }

  public isEffectivelyMuted(): boolean {
    return this.isMuted || !this.systemAudioEnabled || this.adMuted;
  }

  private syncMasterGain(): void {
    if (!this.masterGain || !this.ctx) return;
    const target = this.isEffectivelyMuted() ? 0 : 0.85;
    if (this.ctx.state === 'suspended') {
      this.masterGain.gain.value = target;
    } else {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
    }
    if (this.isEffectivelyMuted()) {
      this.silenceSkatingAudio();
    }
  }

  public setSystemAudioEnabled(enabled: boolean): void {
    this.systemAudioEnabled = Boolean(enabled);
    this.syncMasterGain();
  }

  public isSystemAudioEnabled(): boolean {
    return this.systemAudioEnabled;
  }

  public setSystemPaused(paused: boolean): void {
    const next = Boolean(paused);
    if (this.systemPaused === next) return;
    this.systemPaused = next;
    this.applySuspensionState();
  }

  public setAdMuted(adMuted: boolean): void {
    const next = Boolean(adMuted);
    if (this.adMuted === next) return;
    this.adMuted = next;
    this.syncMasterGain();
    this.applySuspensionState();
  }

  private applySuspensionState(): void {
    const shouldSuspend = this.systemPaused || this.adMuted;
    if (shouldSuspend) {
      if (this.previewing && this.previewTrack) {
        this.pausedPreviewWasPlaying = true;
        this.pausedPreviewTrack = this.previewTrack;
        this.stopSynthPreview();
      }
      if (this.editorPreviewPlaying && this.editorPreviewTrack) {
        this.pausedEditorWasPlaying = true;
        this.pausedEditorTrack = this.editorPreviewTrack;
        this.pausedEditorTime = this.getEditorPreviewTime();
        this.stopEditorPreview();
      }
      this.silenceSkatingAudio();
      if (this.ctx && this.ctx.state === 'running') {
        this.ctx.suspend().catch(() => {
          // Ignore suspend errors
        });
      }
    } else {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {
          // Ignore resume errors
        });
      }
      this.syncMasterGain();
      if (this.pausedPreviewWasPlaying && this.pausedPreviewTrack) {
        const track = this.pausedPreviewTrack;
        this.pausedPreviewWasPlaying = false;
        this.pausedPreviewTrack = null;
        this.startSynthPreview(track);
      }
      if (this.pausedEditorWasPlaying && this.pausedEditorTrack) {
        const track = this.pausedEditorTrack;
        const startSec = this.pausedEditorTime;
        this.pausedEditorWasPlaying = false;
        this.pausedEditorTrack = null;
        this.startEditorPreview(track, startSec);
      }
    }
  }

  public toggleMute(): boolean {
    this.isMuted = !this.isMuted;
    this.syncMasterGain();
    return this.isEffectivelyMuted();
  }

  public getUserMuted(): boolean {
    return this.isMuted;
  }

  public getMuted(): boolean {
    return this.isEffectivelyMuted();
  }

  public advanceFallbackClock(dt: number): void {
    if (!this.isPlaying || this.isPaused || this.isSlowMoDucked) return;
    if (!this.ctx || this.ctx.state !== 'running') {
      this.fallbackSongTime += dt;
    } else {
      this.fallbackSongTime = Math.max(0, this.ctx.currentTime - this.songStartCtxTime);
    }
  }

  /**
   * Advances song time deterministically for headless simulation (`window.game.sim`).
   */
  public stepDeterministic(dt: number): void {
    if (!this.isPlaying || this.isPaused || this.isSlowMoDucked) return;
    this.fallbackSongTime += dt;
    if (this.ctx) {
      this.songStartCtxTime = this.ctx.currentTime - this.fallbackSongTime;
    }
  }

  public getSongTime(): number {
    if (!this.isPlaying) return 0;
    if (this.isPaused || this.isSlowMoDucked) return this.pausedSongTime;
    if (this.ctx && this.ctx.state === 'running') {
      return Math.max(0, this.ctx.currentTime - this.songStartCtxTime);
    }
    return Math.max(0, this.fallbackSongTime);
  }

  public getCurrentBeat(): number {
    return this.getSongTime() / this.getBeatDuration();
  }

  public silenceSkatingAudio(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.glideGain) this.glideGain.gain.setTargetAtTime(0, now, 0.05);
    if (this.scrapeGain) this.scrapeGain.gain.setTargetAtTime(0, now, 0.05);
    if (this.whooshGain) this.whooshGain.gain.setTargetAtTime(0, now, 0.05);
  }

  public setGlideIntensity(intensity: number): void {
    this.updateSkatingAudio({
      speed: intensity,
      turnRate: 0,
      isGrounded: true,
      isSpinning: false,
      isSlowMo: false,
    });
  }

  /**
   * Dynamically drives continuous procedural skating SFX:
   * - Silky ice glide hiss (velocity-based while grounded)
   * - Metallic steel-edge scraping (turn-rate & spin-driven while grounded)
   * - Soft airy whooshes (high-speed glides and aerial arcs)
   * All routed through sfxGain so the SFX mute toggle controls them cleanly.
   */
  public updateSkatingAudio(params: {
    speed: number;
    turnRate: number;
    isGrounded: boolean;
    isSpinning: boolean;
    isSlowMo: boolean;
  }): void {
    if (!this.ctx || !this.glideGain || !this.glideFilter) return;
    const now = this.ctx.currentTime;
    const active =
      this.isPlaying &&
      !this.isPaused &&
      !this.systemPaused &&
      !this.adMuted &&
      !this.isEffectivelyMuted() &&
      this.ctx.state === 'running';
    if (!active) {
      this.silenceSkatingAudio();
      return;
    }

    const speed01 = Math.max(0, Math.min(1, params.speed));
    const turn01 = Math.max(0, Math.min(1, (params.turnRate - 0.32) / 2.2));
    const slowScale = params.isSlowMo ? 0.55 : 1.0;

    // 1. Silky base ice-glide hiss (grounded only)
    const glideTarget = params.isGrounded ? speed01 * 0.032 * slowScale : 0;
    this.glideGain.gain.setTargetAtTime(glideTarget, now, 0.055);
    this.glideFilter.frequency.setTargetAtTime(
      (2100 + speed01 * 1500) * (params.isSlowMo ? 0.68 : 1.0),
      now,
      0.06
    );

    // 2. Metallic ice-edge scraping on sharp turns/carves & grounded spins
    if (this.scrapeGain && this.scrapeFilter && this.scrapeMetalFilter) {
      const spinScrape = params.isSpinning && params.isGrounded ? 0.42 : 0;
      const carveDrive = params.isGrounded
        ? Math.min(1, Math.pow(turn01, 1.35) * (0.45 + speed01 * 0.75) + spinScrape)
        : 0;
      const scrapeTarget = carveDrive * 0.062 * slowScale;
      this.scrapeGain.gain.setTargetAtTime(scrapeTarget, now, 0.04);
      this.scrapeFilter.frequency.setTargetAtTime(
        (2950 + carveDrive * 2150) * (params.isSlowMo ? 0.72 : 1.0),
        now,
        0.045
      );
      this.scrapeMetalFilter.frequency.setTargetAtTime(
        (4600 + carveDrive * 2200) * (params.isSlowMo ? 0.75 : 1.0),
        now,
        0.05
      );
    }

    // 3. Soft airy aerodynamic whooshes during high-speed glides & airborne leaps
    if (this.whooshGain && this.whooshFilter) {
      const highSpeedDrive = Math.max(0, (speed01 - 0.38) / 0.62);
      const airBoost = params.isGrounded ? 0 : 0.48;
      const whooshDrive = Math.min(1, Math.pow(highSpeedDrive, 1.25) * 0.85 + airBoost);
      const whooshTarget = whooshDrive * 0.056 * (params.isSlowMo ? 0.72 : 1.0);
      this.whooshGain.gain.setTargetAtTime(whooshTarget, now, 0.075);
      this.whooshFilter.frequency.setTargetAtTime(
        (320 + whooshDrive * 680) * (params.isSlowMo ? 0.65 : 1.0),
        now,
        0.08
      );
    }
  }

  /**
   * Crisp rate-limited metallic blade-edge carve bite when entering a sharp turn on the ice.
   */
  public playCarveEdgeAccent(intensity: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - this.lastCarveAccentCtxTime < 0.28) return;
    this.lastCarveAccentCtxTime = now;

    const power = Math.max(0.25, Math.min(1, intensity));
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.playbackRate.value = 1.15 + power * 0.35;

    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3400 + power * 1200, now);
    bp.frequency.exponentialRampToValueAtTime(5600 + power * 1400, now + 0.14);
    bp.Q.value = 7.5;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.085 * power, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.19);
  }

  /**
   * Distinct skate-blade landing crunch + crisp steel ring when touching down from a jump.
   */
  public playSkateLandingImpact(intensity: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const power = Math.max(0.4, Math.min(1.4, intensity));

    // Crisp ice-crunch noise burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.exponentialRampToValueAtTime(4800, now + 0.16);
    bp.Q.value = 4.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.14 * Math.min(1.1, power), now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.21);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.23);

    // Subtle metallic steel-blade touchdown ping
    this.playGlassyPartial(2960, now, 0.14, 0.036 * Math.min(1.1, power));
  }

  /**
   * Cinematic time-dilation sub-sweep + crystalline shimmer chord for slow-motion replays.
   */
  public playSlowMoShimmer(isFinish: boolean): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Deep velvety sub-bass time-dilation drop
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.65);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.24, now + 0.04);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.85);

    sub.connect(subGain);
    subGain.connect(this.sfxGain);
    sub.start(now);
    sub.stop(now + 0.9);

    // Lush sparkling crystal chord swell
    const freqs = isFinish
      ? [659.25, 987.77, 1318.51, 1567.98, 2093.0]
      : [587.33, 880.0, 1174.66, 1760.0];
    freqs.forEach((f, idx) => {
      this.playGlassyPartial(f, now + 0.04 + idx * 0.055, 0.95, 0.068);
    });
  }

  /**
   * Tactile camera shutter click for Frozen Photo Mode snapshot capture.
   */
  public playShutterSfx(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Two-stage mechanical shutter click (curtain open + close)
    const click = (t: number, freq: number, vol: number) => {
      if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(freq, t);
      hp.Q.value = 3.5;

      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);

      src.connect(hp);
      hp.connect(g);
      g.connect(this.sfxGain);
      src.start(t);
      src.stop(t + 0.05);
    };

    click(now, 3200, 0.24);
    click(now + 0.065, 2400, 0.18);
    this.playSparkleTone(1567.98, now + 0.08, 0.14, 0.07);
  }

  private startScheduler(): void {
    this.stopScheduler();
    this.schedulerTimer = window.setInterval(() => this.scheduleSteps(), this.scheduleIntervalMs);
    this.scheduleSteps();
  }

  private stopScheduler(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private scheduleSteps(): void {
    if (!this.ctx || !this.isPlaying || this.isPaused || this.ctx.state !== 'running') return;

    const beatDur = this.getBeatDuration();
    const stepDuration = beatDur / 2; // eighth note
    const maxSteps = this.activeTrack.totalBeats * 2 + 2;

    while (this.nextStepIndex < maxSteps) {
      const stepTime = this.songStartCtxTime + this.nextStepIndex * stepDuration;
      if (stepTime > this.ctx.currentTime + this.lookaheadSec) {
        break;
      }
      if (stepTime >= this.ctx.currentTime - 0.05) {
        this.playMusicalStep(this.nextStepIndex, stepTime);
      }
      this.nextStepIndex++;
    }
  }

  private getSectionIndex(track: TrackDefinition, beat: number): number {
    const sections = track.sections;
    let idx = 0;
    for (let i = 0; i < sections.length; i++) {
      if (beat >= sections[i].startBeat) {
        idx = i;
      }
    }
    return idx;
  }

  private playMusicalStep(stepIndex: number, time: number): void {
    this.playMusicalStepForTrack(this.activeTrack, stepIndex, time, false);
  }

  private playMusicalStepForTrack(
    track: TrackDefinition,
    stepIndex: number,
    time: number,
    isPreview: boolean
  ): void {
    const beatDur = 60 / track.bpm;
    const totalBeats = track.totalBeats;
    const beat = stepIndex / 2;
    const isDownbeat = stepIndex % 2 === 0;
    const customPattern = track.customBeatPattern;
    const isWaltz = customPattern === 'classic_waltz';
    const beatsPerBar = isWaltz ? 3 : 4;
    const beatInBar = Math.floor(beat) % beatsPerBar;
    const barIndex = Math.floor(beat / beatsPerBar);
    const chordIdx = barIndex % track.chords.length;
    const chord = track.chords[chordIdx];

    // Grand finale resolution chord at final beat (gameplay only)
    if (!isPreview && stepIndex === totalBeats * 2) {
      this.playPadChord(track, track.finaleChord, time, 2.2, 0.2);
      this.playLeadNote(track, track.finaleLead[0], time, 1.8, 0.24);
      this.playLeadNote(track, track.finaleLead[1], time + 0.04, 1.5, 0.16);
      this.playSleighShimmer(time, 0.14);
      return;
    }
    if (!isPreview && stepIndex > totalBeats * 2) return;

    const sectionIdx = isPreview ? 2 : this.getSectionIndex(track, beat);
    const isIntro = sectionIdx === 0;
    const isVerse = sectionIdx === 1;
    const isChorus = sectionIdx === 2;
    const isBridge = sectionIdx === 3;
    const isFinale = sectionIdx >= 4;
    const isHighEnergy =
      track.difficulty === 'Fast' ||
      track.difficulty === 'Master' ||
      track.difficulty === 'Challenge' ||
      track.bpm >= 124 ||
      customPattern === 'double_time';

    const style = customPattern ? 'classic_winter' : this.resolveSoundtrackStyle(track);

    // 1. Pad / Ensemble Chord on start of each bar
    if (isDownbeat && beatInBar === 0) {
      const padVol = isChorus || isFinale ? 0.125 : isBridge ? 0.135 : 0.095;
      if (style === 'majestic_orchestral') {
        // Lush symphonic string ensemble + majestic brass swell on chorus/finale/bridge
        this.playOrchestralStrings(chord, time, beatDur * (beatsPerBar - 0.08), padVol * 1.18);
        if (isChorus || isFinale || isBridge) {
          this.playBrassSwell(chord, time, beatDur * (isFinale ? 3.2 : 2.4), isFinale ? 0.145 : 0.11);
        }
      } else if (style === 'aurora_electronic') {
        // Shimmering detuned supersaw pad
        this.playElectronicShimmerPad(chord, time, beatDur * (beatsPerBar - 0.1), padVol * 1.08);
      } else {
        this.playPadChord(track, chord, time, beatDur * (beatsPerBar - 0.15), padVol);
      }
    }

    // 1b. Style-specific rhythmic harmonic accompaniment (sample-accurate on step clock)
    if (style === 'majestic_orchestral') {
      // Sparkling orchestral harp arpeggio outlining the harmony on eighth notes
      if (!isIntro && chord.length > 0) {
        const arpNote = chord[stepIndex % chord.length];
        const octaveUp = arpNote.replace('2', '4').replace('3', '4');
        this.playHarpPluck(octaveUp, time, beatDur * 0.85, isChorus || isFinale ? 0.072 : 0.052);
      }
      // Grand orchestral crash shimmer at the start of Chorus / Finale phrases
      if (isDownbeat && beatInBar === 0 && barIndex % 4 === 0 && (isChorus || isFinale)) {
        this.playOrchestralCymbalSwell(time, 0.085);
      }
    } else if (style === 'aurora_electronic') {
      // Driving 16th-note electronic synth arpeggiator locked strictly to stepTime
      if (!isIntro && chord.length > 0) {
        const halfStep = beatDur * 0.25;
        const idxA = (stepIndex * 2) % chord.length;
        const idxB = (stepIndex * 2 + 1) % chord.length;
        const noteA = chord[idxA].replace('2', '4').replace('3', '4');
        const noteB = chord[idxB].replace('2', '5').replace('3', '5');
        const arpVol = isChorus || isFinale ? 0.082 : isBridge ? 0.055 : 0.064;
        this.playElectronicArp(noteA, time, halfStep * 0.85, arpVol, isChorus || isFinale);
        if (!isBridge || isDownbeat) {
          this.playElectronicArp(noteB, time + halfStep, halfStep * 0.82, arpVol * 0.86, isChorus || isFinale);
        }
      }
    }

    // 2. Crisp rhythmic percussion pulse
    if (customPattern) {
      if (isIntro) {
        if (isDownbeat) {
          this.playRimClick(time, beatInBar === 0 ? 0.19 : 0.11);
        }
      } else if (customPattern === 'classic_waltz') {
        if (isDownbeat && beatInBar === 0) {
          this.playKick(track, time, 0.34);
        } else if (isDownbeat && (beatInBar === 1 || beatInBar === 2)) {
          this.playRimClick(time, 0.16);
          if (isChorus || isFinale) {
            this.playSnareSnap(time, 0.1);
          }
        } else if (!isDownbeat && beatInBar === 2) {
          this.playSleighShimmer(time, 0.065);
        }
      } else if (customPattern === 'syncopated_spin') {
        if ((isDownbeat && beatInBar === 0) || (!isDownbeat && (beatInBar === 1 || beatInBar === 2))) {
          this.playKick(track, time, 0.35);
        }
        if (isDownbeat && (beatInBar === 1 || beatInBar === 3)) {
          this.playSnareSnap(time, 0.23);
        }
        if (!isDownbeat) {
          this.playHiHat(time, 0.095);
        }
      } else if (customPattern === 'double_time') {
        if (isDownbeat) {
          this.playKick(track, time, 0.38);
        }
        if (isDownbeat && (beatInBar === 1 || beatInBar === 3)) {
          this.playSnareSnap(time, 0.25);
        }
        this.playHiHat(time, isDownbeat ? 0.07 : 0.11);
        if (!isDownbeat && (beatInBar === 1 || beatInBar === 3)) {
          this.playSleighShimmer(time, 0.07);
        }
      } else {
        // pop_glide 4/4
        if (isDownbeat && (beatInBar === 0 || beatInBar === 2 || isChorus || isFinale)) {
          this.playKick(track, time, 0.35);
        }
        if (isDownbeat && (beatInBar === 1 || beatInBar === 3)) {
          this.playSnareSnap(time, 0.2);
        }
        if (!isDownbeat) {
          this.playHiHat(time, 0.085);
        }
      }
    } else if (style === 'majestic_orchestral') {
      const root = track.bassRoots[chordIdx];
      if (isIntro) {
        if (isDownbeat && beatInBar === 0) {
          this.playTimpani(root, time, 0.28);
        } else if (isDownbeat) {
          this.playRimClick(time, 0.1);
        }
      } else if (isVerse) {
        if (isDownbeat && (beatInBar === 0 || beatInBar === 2)) {
          this.playTimpani(root, time, 0.34);
        }
        if (isDownbeat && (beatInBar === 1 || beatInBar === 3)) {
          this.playSnareSnap(time, 0.13);
        }
        if (!isDownbeat && beatInBar === 3) {
          this.playSleighShimmer(time, 0.065);
        }
      } else if (isChorus || isFinale) {
        if (isDownbeat) {
          this.playTimpani(root, time, beatInBar === 0 ? 0.44 : 0.3);
          if (beatInBar === 0 || beatInBar === 2) {
            this.playKick(track, time, 0.24);
          }
        }
        if (isDownbeat && (beatInBar === 1 || beatInBar === 3)) {
          this.playSnareSnap(time, 0.22);
        }
        if (!isDownbeat && (beatInBar === 1 || beatInBar === 3)) {
          this.playSleighShimmer(time, 0.085);
        }
      } else if (isBridge) {
        if (isDownbeat && beatInBar === 0) {
          this.playTimpani(root, time, 0.32);
        } else if (!isDownbeat && beatInBar === 3) {
          this.playTimpani(root, time, 0.2);
        }
      }
    } else if (style === 'aurora_electronic') {
      const halfStep = beatDur * 0.25;
      if (isIntro) {
        if (isDownbeat) {
          this.playElectronicKick(time, beatInBar === 0 ? 0.32 : 0.22);
        }
        if (!isDownbeat) {
          this.playHiHat(time, 0.065);
        }
      } else if (isVerse) {
        if (isDownbeat) {
          this.playElectronicKick(time, 0.38);
        }
        if (isDownbeat && (beatInBar === 1 || beatInBar === 3)) {
          this.playSnareSnap(time, 0.21);
        }
        if (!isDownbeat) {
          this.playHiHat(time, 0.1);
        }
      } else if (isChorus || isFinale) {
        if (isDownbeat) {
          this.playElectronicKick(time, isFinale ? 0.46 : 0.42);
        }
        if (isDownbeat && (beatInBar === 1 || beatInBar === 3)) {
          this.playSnareSnap(time, 0.28);
        }
        this.playHiHat(time, isDownbeat ? 0.06 : 0.115);
        this.playHiHat(time + halfStep, 0.055);
      } else if (isBridge) {
        if (isDownbeat && (beatInBar === 0 || beatInBar === 2)) {
          this.playElectronicKick(time, 0.3);
        }
        if (!isDownbeat) {
          this.playHiHat(time, 0.075);
        }
      }
    } else if (isIntro) {
      if (isDownbeat) {
        this.playRimClick(time, beatInBar === 0 ? 0.18 : 0.11);
        if (track.difficulty === 'Master' && (beatInBar === 0 || beatInBar === 2)) {
          this.playKick(track, time, 0.22);
        }
      } else if (isHighEnergy && beatInBar === 3) {
        this.playHiHat(time, 0.06);
      }
    } else if (isVerse) {
      if (isDownbeat && (beatInBar === 0 || beatInBar === 2)) {
        this.playKick(track, time, track.difficulty === 'Easy' ? 0.26 : 0.34);
      }
      if (isDownbeat && (beatInBar === 1 || beatInBar === 3)) {
        this.playSnareSnap(time, track.difficulty === 'Easy' ? 0.11 : 0.17);
      }
      if (!isDownbeat) {
        this.playHiHat(time, isHighEnergy ? 0.09 : 0.068);
      }
    } else if (isChorus || isFinale) {
      if (isDownbeat) {
        this.playKick(track, time, isFinale ? 0.42 : track.difficulty === 'Easy' ? 0.3 : 0.38);
      }
      if (isDownbeat && (beatInBar === 1 || beatInBar === 3)) {
        this.playSnareSnap(time, isHighEnergy ? 0.27 : 0.22);
      }
      if (!isDownbeat) {
        this.playHiHat(time, isHighEnergy ? 0.11 : 0.09);
        if (beatInBar === 1 || beatInBar === 3) {
          this.playSleighShimmer(time, 0.07);
        }
      }
    } else if (isBridge) {
      if (isDownbeat && beatInBar === 0) {
        this.playKick(track, time, 0.28);
      }
      if (isDownbeat && beatInBar === 2) {
        this.playRimClick(time, 0.18);
      }
      if (!isDownbeat && (beatInBar === 3 || (isHighEnergy && beatInBar === 1))) {
        this.playSleighShimmer(time, 0.065);
      }
    }

    // 3. Bouncy rhythmic bass / orchestral cello / electronic sub-bass
    if (!isIntro) {
      const root = track.bassRoots[chordIdx];
      if (style === 'aurora_electronic') {
        if (isDownbeat) {
          this.playElectronicSubBass(root, time, beatDur * 0.72, isChorus || isFinale ? 0.26 : 0.21);
        } else if (isChorus || isFinale) {
          const octaveNote = root.replace('2', '3');
          this.playElectronicSubBass(octaveNote, time, beatDur * 0.42, 0.14);
        }
      } else if (style === 'majestic_orchestral') {
        if (isDownbeat && beatInBar === 0) {
          this.playBassNote(track, root, time, beatDur * 1.9, 0.24);
        } else if ((isChorus || isFinale) && isDownbeat && beatInBar === 2) {
          this.playBassNote(track, root, time, beatDur * 1.4, 0.2);
        }
      } else if (isWaltz) {
        if (isDownbeat && beatInBar === 0) {
          this.playBassNote(track, root, time, beatDur * 0.9, 0.22);
        } else if (isDownbeat && beatInBar === 2) {
          const octaveNote = root.replace('2', '3');
          this.playBassNote(track, octaveNote, time, beatDur * 0.45, 0.12);
        }
      } else if (isChorus || isFinale) {
        if (isDownbeat) {
          this.playBassNote(track, root, time, beatDur * 0.55, 0.22);
        } else {
          const octaveNote = root.replace('2', '3');
          this.playBassNote(track, octaveNote, time, beatDur * 0.35, isHighEnergy ? 0.15 : 0.12);
        }
      } else if (isVerse) {
        if (isDownbeat && (beatInBar === 0 || beatInBar === 2)) {
          this.playBassNote(track, root, time, beatDur * 0.7, 0.19);
        } else if (track.difficulty === 'Master' && !isDownbeat && beatInBar === 3) {
          const octaveNote = root.replace('2', '3');
          this.playBassNote(track, octaveNote, time, beatDur * 0.3, 0.12);
        }
      } else if (isBridge && isDownbeat && beatInBar === 0) {
        this.playBassNote(track, root, time, beatDur * 1.8, 0.18);
      }
    }

    // 4. Sparkling lead melody (dispatches to Orchestral Chimes / Electronic Lead / Synth Studio voice)
    const patternStep = stepIndex % 32;
    let melodyNote: string | null = null;
    if (isIntro) melodyNote = track.melodyIntro[patternStep];
    else if (isVerse) melodyNote = track.melodyVerse[patternStep];
    else if (isBridge) melodyNote = track.melodyBridge[patternStep];
    else melodyNote = track.melodyChorus[patternStep];

    if (melodyNote) {
      const vol = isChorus || isFinale ? 0.19 : 0.15;
      if (style === 'majestic_orchestral' && !track.customLeadVoice) {
        this.playOrchestralChime(melodyNote, time, beatDur * 1.05, vol * 1.05);
      } else if (style === 'aurora_electronic' && !track.customLeadVoice) {
        this.playElectronicLead(melodyNote, time, beatDur * 0.78, vol * 0.92);
      } else {
        this.playLeadNote(track, melodyNote, time, beatDur * 0.9, vol);
      }
    }
  }

  // ---- Majestic Orchestral & Aurora Electronic Synthesizers ----

  private playOrchestralStrings(
    notes: string[],
    time: number,
    duration: number,
    volume: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const perNote = volume / Math.max(1, notes.length);

    for (const note of notes) {
      const freq = NOTE_FREQ[note];
      if (!freq) continue;

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq * 0.996, time);

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 1.004, time);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(760, time);
      filter.frequency.linearRampToValueAtTime(2150, time + Math.min(0.45, duration * 0.35));
      filter.frequency.exponentialRampToValueAtTime(1050, time + duration);
      filter.Q.value = 1.1;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(perNote * 0.65, time + 0.16);
      gain.gain.setValueAtTime(perNote * 0.58, time + Math.max(0.18, duration * 0.72));
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + duration + 0.04);
      osc2.stop(time + duration + 0.04);
    }
  }

  private playBrassSwell(notes: string[], time: number, duration: number, volume: number): void {
    if (!this.ctx || !this.musicGain || notes.length === 0) return;
    // Play root + fifth for bold French horn / orchestral brass fanfare warmth
    const brassNotes = notes.slice(0, 2);
    const perNote = volume / brassNotes.length;

    for (const note of brassNotes) {
      const freq = NOTE_FREQ[note];
      if (!freq) continue;

      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, time);
      filter.frequency.exponentialRampToValueAtTime(1850, time + Math.min(0.32, duration * 0.3));
      filter.frequency.exponentialRampToValueAtTime(620, time + duration);
      filter.Q.value = 2.2;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(perNote * 0.68, time + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + duration + 0.04);
    }
  }

  private playTimpani(note: string, time: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const baseFreq = NOTE_FREQ[note] ?? 82.41;

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 1.24, time);
    osc.frequency.exponentialRampToValueAtTime(baseFreq, time + 0.09);

    const overtone = this.ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(baseFreq * 1.5, time);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(volume, time);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + 0.42);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(volume * 0.26, time);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

    osc.connect(g1);
    overtone.connect(g2);
    g1.connect(this.musicGain);
    g2.connect(this.musicGain);
    osc.start(time);
    overtone.start(time);
    osc.stop(time + 0.45);
    overtone.stop(time + 0.18);
  }

  private playOrchestralChime(note: string, time: number, duration: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const freq = NOTE_FREQ[note];
    if (!freq) return;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.0, time);

    const osc3 = this.ctx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(Math.min(12000, freq * 2.756), time);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(volume, time + 0.008);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(volume * 0.34, time + 0.006);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + duration * 0.55);

    const g3 = this.ctx.createGain();
    g3.gain.setValueAtTime(0.0001, time);
    g3.gain.linearRampToValueAtTime(volume * 0.14, time + 0.004);
    g3.gain.exponentialRampToValueAtTime(0.0001, time + duration * 0.32);

    osc1.connect(g1);
    osc2.connect(g2);
    osc3.connect(g3);
    g1.connect(this.musicGain);
    g2.connect(this.musicGain);
    g3.connect(this.musicGain);

    osc1.start(time);
    osc2.start(time);
    osc3.start(time);
    osc1.stop(time + duration + 0.03);
    osc2.stop(time + duration * 0.6 + 0.03);
    osc3.stop(time + duration * 0.35 + 0.03);
  }

  private playHarpPluck(note: string, time: number, duration: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const freq = NOTE_FREQ[note];
    if (!freq) return;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3200, time);
    filter.frequency.exponentialRampToValueAtTime(780, time + duration);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private playOrchestralCymbalSwell(time: number, volume: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(4200, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.65);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.7);
  }

  private playElectronicShimmerPad(
    notes: string[],
    time: number,
    duration: number,
    volume: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const perNote = volume / Math.max(1, notes.length);

    for (const note of notes) {
      const freq = NOTE_FREQ[note];
      if (!freq) continue;

      const osc1 = this.ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq * 0.994, time);

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq * 1.006, time);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(920, time);
      filter.frequency.exponentialRampToValueAtTime(2600, time + duration * 0.5);
      filter.frequency.exponentialRampToValueAtTime(1100, time + duration);
      filter.Q.value = 1.8;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(perNote * 0.44, time + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      osc1.start(time);
      osc2.start(time);
      osc1.stop(time + duration + 0.03);
      osc2.stop(time + duration + 0.03);
    }
  }

  private playElectronicArp(
    note: string,
    time: number,
    duration: number,
    volume: number,
    bright: boolean
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const freq = NOTE_FREQ[note];
    if (!freq) return;

    const osc = this.ctx.createOscillator();
    osc.type = bright ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(bright ? 4400 : 2900, time);
    filter.frequency.exponentialRampToValueAtTime(720, time + duration);
    filter.Q.value = 3.2;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume * 0.72, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private playElectronicSubBass(note: string, time: number, duration: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const freq = NOTE_FREQ[note];
    if (!freq) return;

    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq, time);

    const grit = this.ctx.createOscillator();
    grit.type = 'sawtooth';
    grit.frequency.setValueAtTime(freq * 2, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, time);

    // Sidechain-style pumping envelope so the sub-bass breathes around the kick
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.045);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    const gritGain = this.ctx.createGain();
    gritGain.gain.setValueAtTime(0.24, time);

    sub.connect(gain);
    grit.connect(filter);
    filter.connect(gritGain);
    gritGain.connect(gain);
    gain.connect(this.musicGain);

    sub.start(time);
    grit.start(time);
    sub.stop(time + duration + 0.02);
    grit.stop(time + duration + 0.02);
  }

  private playElectronicKick(time: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.095);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.15);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.17);
  }

  private playElectronicLead(note: string, time: number, duration: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const freq = NOTE_FREQ[note];
    if (!freq) return;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq * 0.997, time);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 1.003, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(4200, time);
    filter.frequency.exponentialRampToValueAtTime(1450, time + duration);
    filter.Q.value = 1.6;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume * 0.72, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.02);
    osc2.stop(time + duration + 0.02);
  }

  private playPadChord(
    track: TrackDefinition,
    notes: string[],
    time: number,
    duration: number,
    volume: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const perNoteGain = volume / Math.max(1, notes.length);
    const wave = track.synth.padWave;

    for (const note of notes) {
      const freq = NOTE_FREQ[note];
      if (!freq) continue;
      const osc = this.ctx.createOscillator();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, time);

      const gain = this.ctx.createGain();
      const peak = wave === 'sawtooth' ? perNoteGain * 0.42 : perNoteGain;
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

      if (wave === 'sawtooth') {
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1100, time);
        osc.connect(filter);
        filter.connect(gain);
      } else {
        osc.connect(gain);
      }
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + duration + 0.03);
    }
  }

  private playLeadNote(
    track: TrackDefinition,
    note: string,
    time: number,
    duration: number,
    volume: number
  ): void {
    const voice = track.customLeadVoice ?? 'crystal_bell';
    if (voice === 'warm_pad') {
      this.playWarmPadLeadNote(note, time, duration * 1.25, volume);
    } else if (voice === 'ice_pluck') {
      this.playIcePluckNote(note, time, Math.min(duration, 0.32), volume * 1.05);
    } else if (voice === 'retro_square') {
      this.playRetroSquareNote(note, time, duration * 0.72, volume * 0.62);
    } else {
      this.playCelestaNote(track, note, time, duration, volume);
    }
  }

  private playWarmPadLeadNote(note: string, time: number, duration: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const freq = NOTE_FREQ[note];
    if (!freq) return;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 1.004, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume * 0.9, time + 0.055);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.03);
    osc2.stop(time + duration + 0.03);
  }

  private playIcePluckNote(note: string, time: number, duration: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const freq = NOTE_FREQ[note];
    if (!freq) return;

    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3600, time);
    filter.frequency.exponentialRampToValueAtTime(680, time + duration);
    filter.Q.value = 2.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume * 0.72, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private playRetroSquareNote(note: string, time: number, duration: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const freq = NOTE_FREQ[note];
    if (!freq) return;

    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2500, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private playCelestaNote(
    track: TrackDefinition,
    note: string,
    time: number,
    duration: number,
    volume: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const freq = NOTE_FREQ[note];
    if (!freq) return;
    const { celestaHarmonic, celestaBrightness } = track.synth;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * celestaHarmonic, time);

    const gain1 = this.ctx.createGain();
    gain1.gain.setValueAtTime(0.0001, time);
    gain1.gain.linearRampToValueAtTime(volume, time + 0.01);
    gain1.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    const gain2 = this.ctx.createGain();
    gain2.gain.setValueAtTime(0.0001, time);
    gain2.gain.linearRampToValueAtTime(volume * celestaBrightness, time + 0.008);
    gain2.gain.exponentialRampToValueAtTime(0.0001, time + duration * 0.45);

    osc1.connect(gain1);
    osc2.connect(gain2);
    gain1.connect(this.musicGain);
    gain2.connect(this.musicGain);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.02);
    osc2.stop(time + duration * 0.5 + 0.02);
  }

  private playBassNote(
    track: TrackDefinition,
    note: string,
    time: number,
    duration: number,
    volume: number
  ): void {
    if (!this.ctx || !this.musicGain) return;
    const freq = NOTE_FREQ[note];
    if (!freq) return;

    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(track.synth.bassCutoff, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private playKick(track: TrackDefinition, time: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(track.synth.kickPunch, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.11);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.16);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  private playSnareSnap(time: number, volume: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1400, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.12);
  }

  private playHiHat(time: number, volume: number): void {
    if (!this.ctx || !this.musicGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(5200, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.055);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.065);
  }

  private playRimClick(time: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, time);
    osc.frequency.exponentialRampToValueAtTime(520, time + 0.035);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.055);
  }

  private playSleighShimmer(time: number, volume: number): void {
    if (!this.ctx || !this.musicGain) return;
    const freqs = [3135, 3951, 4698];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, time);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.linearRampToValueAtTime(volume * 0.45, time + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);
      osc.connect(gain);
      gain.connect(this.musicGain);
      osc.start(time);
      osc.stop(time + 0.16);
    }
  }

  // ---- Snappy Rhythm SFX ----

  public playJudgementSfx(judgement: JudgementType, combo: number, flourishType: BeatFlourishType): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (judgement === 'PERFECT') {
      // Bright sparkling crystal bell arpeggio with harmonic shimmer
      const scale = [880, 987.77, 1174.66, 1318.51, 1479.98];
      const baseFreq = scale[combo % scale.length];
      this.playCrystalBell(baseFreq, now, 0.3, 0.23, 0.28);
      this.playCrystalBell(baseFreq * 1.25, now + 0.022, 0.24, 0.14, 0.24);
      this.playSparkleTone(baseFreq * 2.0, now + 0.036, 0.18, 0.09);
      this.playIceScrape(
        now,
        flourishType === 'glide' ? 0.12 : 0.19,
        flourishType === 'leap' ? 4000 : 3200
      );
    } else if (judgement === 'GREAT') {
      // Clear warm double chime (distinctly softer overtones than Perfect)
      this.playWarmChime(659.25, now, 0.22, 0.19);
      this.playWarmChime(987.77, now + 0.024, 0.18, 0.11);
      this.playIceScrape(now, 0.085, 2500);
    } else if (judgement === 'GOOD') {
      // Soft rounded mellow chime
      this.playWarmChime(523.25, now, 0.16, 0.15, 1350);
    } else {
      // Subtle low muted thud + dull skate scrape
      this.playMissThud(now);
    }
  }

  public playSoftTap(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.playIceScrape(now, 0.05, 2200);
  }

  public playUiClick(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.playSparkleTone(880, now, 0.12, 0.16);
    this.playSparkleTone(1174.66, now + 0.03, 0.16, 0.14);
  }

  public playOutfitEquipSfx(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const sparkleNotes = [783.99, 1046.5, 1318.51, 1567.98];
    sparkleNotes.forEach((freq, idx) => {
      this.playCrystalBell(freq, now + idx * 0.038, 0.24, 0.14, 0.22);
    });
  }

  public playFanfare(grade: 'S' | 'A' | 'B' | 'C'): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes =
      grade === 'S'
        ? [587.33, 739.99, 880, 1174.66, 1479.98]
        : grade === 'A'
        ? [587.33, 739.99, 880, 1174.66]
        : [587.33, 739.99, 880];
    notes.forEach((freq, idx) => {
      this.playSparkleTone(freq, now + idx * 0.085, 0.45, 0.18);
    });
  }

  public playAchievementSfx(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [880, 1108.73, 1318.51, 1760];
    notes.forEach((freq, idx) => {
      this.playCrystalBell(freq, now + idx * 0.055, 0.34, 0.16, 0.32);
    });
  }

  public playComboTierUpSfx(tier: number): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const base = tier >= 3 ? 1174.66 : tier === 2 ? 987.77 : 783.99;
    this.playCrystalBell(base, now, 0.3, 0.16, 0.3);
    this.playCrystalBell(base * 1.25, now + 0.045, 0.32, 0.15, 0.3);
    this.playSparkleTone(base * 1.5, now + 0.09, 0.36, 0.14);
  }

  public playFreestyleSpinStart(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.playCrystalBell(783.99, now, 0.26, 0.16, 0.28);
    this.playSparkleTone(1174.66, now + 0.03, 0.22, 0.11);
    this.playIceScrape(now, 0.14, 3400);
  }

  public playSpinTick(progress01: number): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const p = Math.max(0, Math.min(1, progress01));
    const freq = 980 + p * 860;
    this.playSparkleTone(freq, now, 0.11, 0.075);
  }

  /**
   * Crisp, shimmering crystalline chime/sparkle SFX triggered on Perfect! crystal bursts.
   */
  public playCrystalBurstSfx(comboTier: number, isGrand = false): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const tierBoost = Math.min(3, Math.max(0, comboTier));

    // High-register crystalline chime partials (shimmering glass/ice harmonics)
    const sparkleFreqs = isGrand
      ? [1760, 2217.46, 2637.02, 3520, 4186.01]
      : [1567.98, 2093.0, 2637.02, 3135.96];
    const pitchLift = 1 + tierBoost * 0.04;

    sparkleFreqs.forEach((baseF, idx) => {
      const f = baseF * pitchLift;
      const t = now + idx * (isGrand ? 0.022 : 0.018);
      const dur = isGrand ? 0.32 - idx * 0.03 : 0.22 - idx * 0.025;
      const vol = (isGrand ? 0.095 : 0.072) * (1 - idx * 0.12);
      this.playGlassyPartial(f, t, Math.max(0.11, dur), vol);
    });

    // Airy high-frequency ice-crystal sparkle noise burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(5600, now);
      hp.frequency.exponentialRampToValueAtTime(8400, now + 0.16);
      hp.Q.value = 3.2;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(isGrand ? 0.085 : 0.055, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (isGrand ? 0.24 : 0.17));

      src.connect(hp);
      hp.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.26);
    }
  }

  /**
   * Rising air whoosh + bright harmonic release chime when launching out of a freestyle spin into an aerial jump.
   */
  public playSpinReleaseSfx(fullCompletion: boolean): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 1. Rising aerodynamic whoosh (upward bandpass noise sweep + subtle harmonic lift sweep)
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(420, now);
      bp.frequency.exponentialRampToValueAtTime(fullCompletion ? 3600 : 2500, now + (fullCompletion ? 0.28 : 0.2));
      bp.Q.value = 2.1;

      const whooshGain = this.ctx.createGain();
      whooshGain.gain.setValueAtTime(0.0001, now);
      whooshGain.gain.linearRampToValueAtTime(fullCompletion ? 0.22 : 0.15, now + 0.09);
      whooshGain.gain.exponentialRampToValueAtTime(0.0001, now + (fullCompletion ? 0.34 : 0.24));

      src.connect(bp);
      bp.connect(whooshGain);
      whooshGain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.36);
    }

    // Subtle rising tonal lift sweep reinforcing the upward leap momentum
    const liftOsc = this.ctx.createOscillator();
    liftOsc.type = 'sine';
    liftOsc.frequency.setValueAtTime(fullCompletion ? 330 : 293.66, now);
    liftOsc.frequency.exponentialRampToValueAtTime(fullCompletion ? 880 : 659.25, now + 0.2);

    const liftGain = this.ctx.createGain();
    liftGain.gain.setValueAtTime(0.0001, now);
    liftGain.gain.linearRampToValueAtTime(fullCompletion ? 0.11 : 0.075, now + 0.045);
    liftGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    liftOsc.connect(liftGain);
    liftGain.connect(this.sfxGain);
    liftOsc.start(now);
    liftOsc.stop(now + 0.26);

    // 2. Bright harmonic release chime (ascending crystal chord with shimmering upper partials)
    const chord = fullCompletion
      ? [880, 1108.73, 1318.51, 1760, 2217.46]
      : [783.99, 987.77, 1174.66, 1567.98];
    chord.forEach((freq, idx) => {
      const t = now + 0.03 + idx * 0.032;
      this.playCrystalBell(freq, t, fullCompletion ? 0.44 : 0.32, fullCompletion ? 0.145 : 0.11, 0.34);
      if (idx >= chord.length - 2) {
        this.playGlassyPartial(freq * 1.5, t + 0.015, 0.28, fullCompletion ? 0.065 : 0.045);
      }
    });

    // Crisp blade push-off edge
    this.playIceScrape(now, fullCompletion ? 0.16 : 0.12, 4200);
  }

  public playAerialJumpSfx(fullCompletion: boolean): void {
    this.playSpinReleaseSfx(fullCompletion);
  }

  private playGlassyPartial(freq: number, time: number, duration: number, volume: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);

    // Slight inharmonic bell-crystal overtone (2.756x is characteristic of crystalline glass bars)
    const osc2 = this.ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(Math.min(14000, freq * 2.756), time);

    const g1 = this.ctx.createGain();
    g1.gain.setValueAtTime(0.0001, time);
    g1.gain.linearRampToValueAtTime(volume, time + 0.003);
    g1.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.0001, time);
    g2.gain.linearRampToValueAtTime(volume * 0.32, time + 0.002);
    g2.gain.exponentialRampToValueAtTime(0.0001, time + duration * 0.42);

    osc1.connect(g1);
    osc2.connect(g2);
    g1.connect(this.sfxGain);
    g2.connect(this.sfxGain);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.02);
    osc2.stop(time + duration * 0.46 + 0.02);
  }

  private playCrystalBell(
    freq: number,
    time: number,
    duration: number,
    volume: number,
    overtoneRatio = 0.26
  ): void {
    if (!this.ctx || !this.sfxGain) return;

    const osc1 = this.ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);

    const osc2 = this.ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2.0, time);

    const gain1 = this.ctx.createGain();
    gain1.gain.setValueAtTime(0.0001, time);
    gain1.gain.linearRampToValueAtTime(volume, time + 0.005);
    gain1.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    const gain2 = this.ctx.createGain();
    gain2.gain.setValueAtTime(0.0001, time);
    gain2.gain.linearRampToValueAtTime(volume * overtoneRatio, time + 0.004);
    gain2.gain.exponentialRampToValueAtTime(0.0001, time + duration * 0.55);

    osc1.connect(gain1);
    osc2.connect(gain2);
    gain1.connect(this.sfxGain);
    gain2.connect(this.sfxGain);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + duration + 0.02);
    osc2.stop(time + duration * 0.6 + 0.02);
  }

  private playWarmChime(
    freq: number,
    time: number,
    duration: number,
    volume: number,
    cutoffHz = 2100
  ): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private playMissThud(time: number): void {
    if (!this.ctx || !this.sfxGain) return;

    // Low muffled thud
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(148, time);
    osc.frequency.exponentialRampToValueAtTime(58, time + 0.14);

    const thudFilter = this.ctx.createBiquadFilter();
    thudFilter.type = 'lowpass';
    thudFilter.frequency.setValueAtTime(340, time);

    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(0.0001, time);
    thudGain.gain.linearRampToValueAtTime(0.24, time + 0.008);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.17);

    osc.connect(thudFilter);
    thudFilter.connect(thudGain);
    thudGain.connect(this.sfxGain);
    osc.start(time);
    osc.stop(time + 0.19);

    // Subtle dull skate-blade scrape
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const scrapeFilter = this.ctx.createBiquadFilter();
      scrapeFilter.type = 'bandpass';
      scrapeFilter.frequency.setValueAtTime(680, time);
      scrapeFilter.frequency.exponentialRampToValueAtTime(380, time + 0.11);
      scrapeFilter.Q.value = 1.6;

      const scrapeGain = this.ctx.createGain();
      scrapeGain.gain.setValueAtTime(0.0001, time);
      scrapeGain.gain.linearRampToValueAtTime(0.11, time + 0.01);
      scrapeGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);

      src.connect(scrapeFilter);
      scrapeFilter.connect(scrapeGain);
      scrapeGain.connect(this.sfxGain);
      src.start(time);
      src.stop(time + 0.14);
    }
  }

  private playSparkleTone(freq: number, time: number, duration: number, volume: number): void {
    if (!this.ctx || !this.sfxGain) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(time);
    osc.stop(time + duration + 0.02);
  }

  private playIceScrape(time: number, volume: number, centerFreq: number): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(centerFreq, time);
    filter.frequency.exponentialRampToValueAtTime(centerFreq * 1.4, time + 0.12);
    filter.Q.value = 3.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(time);
    src.stop(time + 0.16);
  }
}
