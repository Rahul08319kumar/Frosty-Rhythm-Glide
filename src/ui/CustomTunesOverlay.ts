import {
  buildSynthStudioTrackDefinition,
  buildUploadedTrackDefinition,
  cleanTrackTitleFromFileName,
  DEFAULT_SYNTH_CONFIG,
  estimateBpmFromAudioBuffer,
  SYNTH_PATTERNS,
  SYNTH_SCALES,
  SYNTH_VOICES,
  type CustomUploadDensity,
  type SynthPatternId,
  type SynthScaleId,
  type SynthStudioConfig,
  type SynthVoiceId,
  type UploadedTrackConfig,
} from '../rhythm/CustomTracks';
import type { TrackDefinition } from '../rhythm/Tracks';
import type { CustomRoutineMarker } from '../types';

export interface CustomTunesCallbacks {
  decodeAudioFile: (arrayBuffer: ArrayBuffer) => Promise<AudioBuffer>;
  setCustomAudioBuffer: (buffer: AudioBuffer | null) => void;
  startSynthPreview: (track: TrackDefinition) => void;
  updateSynthPreview: (track: TrackDefinition) => void;
  stopSynthPreview: () => void;
  isPreviewing: () => boolean;
  playUiClick: () => void;
  getSavedRoutineMarkers: (routineKey: string) => CustomRoutineMarker[] | undefined;
  onOpenRoutineEditor: (track: TrackDefinition, routineKey: string) => void;
  onStartCustomTrack: (track: TrackDefinition) => void;
  onClose: () => void;
}

type CustomMode = 'upload' | 'synth';

const STYLE_ELEMENT_ID = 'custom-tunes-overlay-styles';

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export class CustomTunesOverlay {
  private callbacks: CustomTunesCallbacks;
  private root: HTMLDivElement;
  private fileInput: HTMLInputElement;

  private isOpen = false;
  private mode: CustomMode = 'upload';

  // Upload state
  private uploadedConfig: UploadedTrackConfig | null = null;
  private uploadedBuffer: AudioBuffer | null = null;
  private uploadStatusText = '';
  private uploadErrorText = '';
  private isDecoding = false;
  private tapTimestamps: number[] = [];

  // Synth Studio state
  private synthConfig: SynthStudioConfig = { ...DEFAULT_SYNTH_CONFIG };

  // DOM references
  private uploadTabBtn!: HTMLButtonElement;
  private synthTabBtn!: HTMLButtonElement;
  private uploadPanel!: HTMLDivElement;
  private synthPanel!: HTMLDivElement;

  // Upload DOM
  private dropZone!: HTMLDivElement;
  private fileInfoEl!: HTMLDivElement;
  private uploadBpmValEl!: HTMLSpanElement;
  private detectedBadgeEl!: HTMLSpanElement;
  private tapHintEl!: HTMLSpanElement;
  private offsetValEl!: HTMLSpanElement;
  private densityBtns = new Map<CustomUploadDensity, HTMLButtonElement>();
  private uploadEditBtn!: HTMLButtonElement;
  private uploadSkateBtn!: HTMLButtonElement;
  private uploadChartBadgeEl!: HTMLDivElement;

  // Synth DOM
  private synthBpmSlider!: HTMLInputElement;
  private synthBpmValEl!: HTMLSpanElement;
  private voiceBtns = new Map<SynthVoiceId, HTMLButtonElement>();
  private scaleBtns = new Map<SynthScaleId, HTMLButtonElement>();
  private patternBtns = new Map<SynthPatternId, HTMLButtonElement>();
  private previewBtn!: HTMLButtonElement;
  private synthEditBtn!: HTMLButtonElement;
  private synthSummaryEl!: HTMLDivElement;
  private synthChartBadgeEl!: HTMLDivElement;

  constructor(callbacks: CustomTunesCallbacks) {
    this.callbacks = callbacks;
    this.ensureStyles();

    this.root = document.createElement('div');
    this.root.className = 'ct-backdrop';
    this.root.style.display = 'none';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('keydown', (e) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        this.close(true);
      } else {
        e.stopPropagation();
      }
    });

    this.fileInput = document.createElement('input');
    this.fileInput.type = 'file';
    this.fileInput.accept = 'audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac';
    this.fileInput.style.display = 'none';
    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files?.[0];
      if (file) {
        this.handleFileSelected(file);
      }
      this.fileInput.value = '';
    });

    this.root.appendChild(this.fileInput);
    this.buildDom();
    document.body.appendChild(this.root);
    this.syncUi();
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  public open(initialMode?: CustomMode): void {
    if (initialMode) {
      this.mode = initialMode;
    }
    this.isOpen = true;
    this.root.style.display = 'flex';
    this.syncUi();
  }

  public close(notify = false): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.callbacks.stopSynthPreview();
    this.root.style.display = 'none';
    this.syncPreviewButton();
    if (notify) {
      this.callbacks.onClose();
    }
  }

  public getSynthRoutineKey(): string {
    return `custom_synth:${this.synthConfig.scale}:${this.synthConfig.pattern}`;
  }

  public getUploadRoutineKey(): string | null {
    if (!this.uploadedConfig) return null;
    const clean = this.uploadedConfig.fileName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 48);
    return `custom_upload:${clean || 'track'}`;
  }

  public getActiveEditorTarget(): { track: TrackDefinition; key: string } {
    if (this.mode === 'upload') {
      const up = this.getCurrentUploadTrack();
      const upKey = this.getUploadRoutineKey();
      if (up && upKey) {
        return { track: up, key: upKey };
      }
    }
    return { track: this.getCurrentSynthTrack(), key: this.getSynthRoutineKey() };
  }

  public refreshRoutineBadges(): void {
    this.syncUi();
  }

  public getCurrentSynthTrack(): TrackDefinition {
    const track = buildSynthStudioTrackDefinition(this.synthConfig);
    const key = this.getSynthRoutineKey();
    const saved = this.callbacks.getSavedRoutineMarkers(key);
    track.customRoutineKey = key;
    if (saved && saved.length > 0) {
      track.customMarkers = saved;
    }
    return track;
  }

  public getCurrentUploadTrack(): TrackDefinition | null {
    if (!this.uploadedConfig || !this.uploadedBuffer) return null;
    const track = buildUploadedTrackDefinition(this.uploadedConfig);
    const key = this.getUploadRoutineKey();
    if (key) {
      track.customRoutineKey = key;
      const saved = this.callbacks.getSavedRoutineMarkers(key);
      if (saved && saved.length > 0) {
        track.customMarkers = saved;
      }
    }
    return track;
  }

  public destroy(): void {
    this.callbacks.stopSynthPreview();
    this.root.remove();
  }

  private ensureStyles(): void {
    if (document.getElementById(STYLE_ELEMENT_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = `
      .ct-backdrop {
        position: fixed;
        inset: 0;
        z-index: 60;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: max(10px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left));
        background: rgba(5, 14, 30, 0.56);
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
        pointer-events: auto;
        font-family: 'Varela Round', sans-serif;
        color: #eaf7ff;
      }
      .ct-card {
        width: min(94vw, 660px);
        max-height: calc(100dvh - 20px);
        overflow-y: auto;
        background: linear-gradient(180deg, rgba(13, 34, 66, 0.96) 0%, rgba(8, 22, 46, 0.97) 100%);
        border: 2.5px solid rgba(255, 217, 125, 0.88);
        border-radius: 22px;
        box-shadow: 0 18px 48px rgba(0, 8, 24, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.22);
        padding: 16px 20px 18px;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .ct-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
      }
      .ct-title-wrap {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .ct-title {
        font-family: 'Lilita One', sans-serif;
        font-size: clamp(22px, 4vw, 30px);
        letter-spacing: 1px;
        color: #ffffff;
        text-shadow: 0 3px 0 #0d2b52;
        line-height: 1.05;
      }
      .ct-subtitle {
        font-size: 12px;
        color: #b7e3ff;
      }
      .ct-back-btn {
        min-height: 40px;
        min-width: 78px;
        padding: 8px 14px;
        border-radius: 999px;
        border: 1.5px solid rgba(110, 203, 255, 0.72);
        background: rgba(16, 43, 82, 0.92);
        color: #e8f7ff;
        font-family: 'Lilita One', sans-serif;
        font-size: 15px;
        letter-spacing: 0.8px;
        cursor: pointer;
        transition: transform 0.12s ease, background 0.12s ease;
      }
      .ct-back-btn:hover {
        background: rgba(26, 67, 120, 0.98);
        transform: scale(1.03);
      }
      .ct-tabs {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
      .ct-tab {
        min-height: 42px;
        padding: 8px 12px;
        border-radius: 999px;
        border: 1.5px solid rgba(77, 169, 230, 0.45);
        background: rgba(9, 25, 50, 0.82);
        color: #9ac5e6;
        font-family: 'Lilita One', sans-serif;
        font-size: 15px;
        letter-spacing: 0.8px;
        cursor: pointer;
        transition: all 0.14s ease;
      }
      .ct-tab.active {
        background: linear-gradient(180deg, #1b4b8a 0%, #133768 100%);
        border-color: #ffd97d;
        color: #ffe794;
        box-shadow: 0 0 14px rgba(124, 232, 255, 0.25);
      }
      .ct-panel {
        display: flex;
        flex-direction: column;
        gap: 11px;
      }
      .ct-dropzone {
        border: 2px dashed rgba(124, 232, 255, 0.6);
        border-radius: 16px;
        background: rgba(11, 31, 61, 0.72);
        padding: 14px 16px;
        text-align: center;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      .ct-dropzone.dragover {
        border-color: #ffd97d;
        background: rgba(28, 66, 118, 0.88);
      }
      .ct-file-btn {
        min-height: 40px;
        padding: 8px 18px;
        border-radius: 999px;
        border: 1.5px solid #7ce8ff;
        background: linear-gradient(180deg, #1e5596 0%, #143c70 100%);
        color: #ffffff;
        font-family: 'Lilita One', sans-serif;
        font-size: 15px;
        letter-spacing: 0.7px;
        cursor: pointer;
      }
      .ct-file-btn:hover {
        filter: brightness(1.1);
      }
      .ct-file-info {
        font-size: 13px;
        color: #d6f2ff;
        line-height: 1.35;
      }
      .ct-file-info.error {
        color: #ff94ad;
      }
      .ct-file-info.ready {
        color: #7ef2c8;
      }
      .ct-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        background: rgba(9, 24, 48, 0.72);
        border: 1px solid rgba(110, 203, 255, 0.25);
        border-radius: 14px;
        padding: 9px 12px;
      }
      .ct-row-col {
        display: flex;
        flex-direction: column;
        gap: 6px;
        background: rgba(9, 24, 48, 0.72);
        border: 1px solid rgba(110, 203, 255, 0.25);
        border-radius: 14px;
        padding: 9px 12px;
      }
      .ct-label-group {
        display: flex;
        align-items: center;
        gap: 8px;
        flex-wrap: wrap;
      }
      .ct-label {
        font-family: 'Lilita One', sans-serif;
        font-size: 13px;
        letter-spacing: 0.8px;
        color: #9ee0ff;
        text-transform: uppercase;
      }
      .ct-badge {
        font-size: 11px;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(126, 242, 200, 0.16);
        border: 1px solid rgba(126, 242, 200, 0.5);
        color: #7ef2c8;
      }
      .ct-controls {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .ct-step-btn {
        min-width: 38px;
        min-height: 36px;
        padding: 4px 9px;
        border-radius: 10px;
        border: 1.5px solid rgba(110, 203, 255, 0.55);
        background: rgba(18, 46, 86, 0.92);
        color: #ffffff;
        font-family: 'Lilita One', sans-serif;
        font-size: 14px;
        cursor: pointer;
      }
      .ct-step-btn:hover {
        background: rgba(30, 74, 130, 0.98);
      }
      .ct-tap-btn {
        min-height: 36px;
        padding: 4px 12px;
        border-radius: 10px;
        border: 1.5px solid rgba(255, 217, 125, 0.8);
        background: rgba(66, 52, 22, 0.88);
        color: #ffe794;
        font-family: 'Lilita One', sans-serif;
        font-size: 13px;
        letter-spacing: 0.6px;
        cursor: pointer;
      }
      .ct-tap-btn:active {
        transform: scale(0.96);
        background: rgba(102, 80, 28, 0.95);
      }
      .ct-value {
        min-width: 72px;
        text-align: center;
        font-family: 'Lilita One', sans-serif;
        font-size: 18px;
        color: #ffffff;
      }
      .ct-pills {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 6px;
      }
      .ct-pills-3 {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 6px;
        flex: 1;
        min-width: 190px;
      }
      .ct-pill {
        min-height: 38px;
        padding: 6px 8px;
        border-radius: 11px;
        border: 1.5px solid rgba(84, 165, 224, 0.42);
        background: rgba(12, 34, 66, 0.86);
        color: #cbeaff;
        font-family: 'Varela Round', sans-serif;
        font-size: 12px;
        font-weight: 700;
        cursor: pointer;
        text-align: center;
        line-height: 1.15;
        transition: all 0.12s ease;
      }
      .ct-pill:hover {
        border-color: rgba(156, 226, 255, 0.85);
      }
      .ct-pill.active {
        background: rgba(27, 74, 134, 0.98);
        border-color: #ffd97d;
        color: #ffe794;
        box-shadow: 0 0 10px rgba(255, 217, 125, 0.25);
      }
      .ct-slider-wrap {
        display: flex;
        align-items: center;
        gap: 8px;
        flex: 1;
        min-width: 210px;
      }
      .ct-slider {
        flex: 1;
        accent-color: #ffd97d;
        height: 6px;
        cursor: pointer;
      }
      .ct-summary {
        text-align: center;
        font-size: 12px;
        color: #bfe7ff;
      }
      .ct-actions {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        flex-wrap: wrap;
        margin-top: 2px;
      }
      .ct-preview-btn {
        min-height: 48px;
        min-width: 148px;
        padding: 10px 18px;
        border-radius: 999px;
        border: 2px solid #7ce8ff;
        background: rgba(16, 45, 86, 0.95);
        color: #eaf8ff;
        font-family: 'Lilita One', sans-serif;
        font-size: 18px;
        letter-spacing: 0.9px;
        cursor: pointer;
        transition: transform 0.12s ease, background 0.12s ease;
      }
      .ct-preview-btn.playing {
        border-color: #5cf2c8;
        background: rgba(16, 82, 74, 0.95);
        color: #b4ffea;
        box-shadow: 0 0 16px rgba(92, 242, 200, 0.35);
      }
      .ct-preview-btn:hover {
        transform: scale(1.03);
      }
      .ct-edit-btn {
        min-height: 48px;
        min-width: 152px;
        padding: 10px 18px;
        border-radius: 999px;
        border: 2px solid #ff94e8;
        background: linear-gradient(180deg, rgba(84, 28, 108, 0.94) 0%, rgba(52, 18, 72, 0.96) 100%);
        color: #ffe6fb;
        font-family: 'Lilita One', sans-serif;
        font-size: 17px;
        letter-spacing: 0.9px;
        cursor: pointer;
        transition: transform 0.12s ease, filter 0.12s ease;
      }
      .ct-edit-btn:hover:not(:disabled) {
        transform: scale(1.03);
        filter: brightness(1.1);
      }
      .ct-edit-btn:disabled {
        opacity: 0.45;
        cursor: not-allowed;
      }
      .ct-routine-badge {
        text-align: center;
        font-size: 12px;
        font-weight: 700;
        color: #ffaff0;
        min-height: 16px;
      }
      .ct-skate-btn {
        min-height: 48px;
        min-width: 186px;
        padding: 10px 26px;
        border-radius: 999px;
        border: 2.5px solid #ffffff;
        background: linear-gradient(180deg, #ffe680 0%, #ffd24d 100%);
        color: #0c2340;
        font-family: 'Lilita One', sans-serif;
        font-size: 24px;
        letter-spacing: 1.4px;
        cursor: pointer;
        box-shadow: 0 6px 20px rgba(255, 217, 102, 0.32);
        transition: transform 0.12s ease, filter 0.12s ease;
      }
      .ct-skate-btn:hover:not(:disabled) {
        transform: scale(1.04);
        filter: brightness(1.06);
      }
      .ct-skate-btn:disabled {
        opacity: 0.48;
        cursor: not-allowed;
        box-shadow: none;
      }
      .ct-tap-hint {
        font-size: 11px;
        color: #9ecae8;
      }
      @media (max-width: 560px) {
        .ct-card {
          padding: 13px 14px 15px;
          gap: 9px;
        }
        .ct-pills {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .ct-skate-btn {
          min-width: 156px;
          font-size: 21px;
        }
      }
      @media (max-height: 440px) {
        .ct-card {
          padding: 10px 14px 12px;
          gap: 7px;
        }
        .ct-dropzone {
          padding: 9px 12px;
        }
        .ct-row, .ct-row-col {
          padding: 7px 10px;
        }
        .ct-skate-btn, .ct-preview-btn {
          min-height: 42px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  private buildDom(): void {
    const card = document.createElement('div');
    card.className = 'ct-card';

    // Header
    const header = document.createElement('div');
    header.className = 'ct-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'ct-title-wrap';
    const title = document.createElement('div');
    title.className = 'ct-title';
    title.textContent = 'CUSTOM TUNES';
    const sub = document.createElement('div');
    sub.className = 'ct-subtitle';
    sub.textContent = 'Skate to your own music file or craft a custom synth routine';
    titleWrap.append(title, sub);

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'ct-back-btn';
    backBtn.textContent = 'BACK';
    backBtn.addEventListener('click', () => {
      this.callbacks.playUiClick();
      this.close(true);
    });

    header.append(titleWrap, backBtn);

    // Mode Tabs
    const tabs = document.createElement('div');
    tabs.className = 'ct-tabs';

    this.uploadTabBtn = document.createElement('button');
    this.uploadTabBtn.type = 'button';
    this.uploadTabBtn.className = 'ct-tab';
    this.uploadTabBtn.textContent = 'UPLOAD TRACK';
    this.uploadTabBtn.addEventListener('click', () => {
      this.callbacks.playUiClick();
      this.callbacks.stopSynthPreview();
      this.mode = 'upload';
      this.syncUi();
    });

    this.synthTabBtn = document.createElement('button');
    this.synthTabBtn.type = 'button';
    this.synthTabBtn.className = 'ct-tab';
    this.synthTabBtn.textContent = 'SYNTH STUDIO';
    this.synthTabBtn.addEventListener('click', () => {
      this.callbacks.playUiClick();
      this.mode = 'synth';
      this.syncUi();
    });

    tabs.append(this.uploadTabBtn, this.synthTabBtn);

    // Panels
    this.uploadPanel = this.buildUploadPanel();
    this.synthPanel = this.buildSynthPanel();

    card.append(header, tabs, this.uploadPanel, this.synthPanel);
    this.root.appendChild(card);
  }

  private buildUploadPanel(): HTMLDivElement {
    const panel = document.createElement('div');
    panel.className = 'ct-panel';

    // Drag-and-drop zone
    this.dropZone = document.createElement('div');
    this.dropZone.className = 'ct-dropzone';

    const chooseBtn = document.createElement('button');
    chooseBtn.type = 'button';
    chooseBtn.className = 'ct-file-btn';
    chooseBtn.textContent = 'CHOOSE AUDIO FILE';
    chooseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.playUiClick();
      this.fileInput.click();
    });

    this.fileInfoEl = document.createElement('div');
    this.fileInfoEl.className = 'ct-file-info';
    this.fileInfoEl.textContent = 'Drop an .mp3, .wav, .ogg, or .m4a file here, or click to browse';

    this.dropZone.append(chooseBtn, this.fileInfoEl);
    this.dropZone.addEventListener('click', () => {
      this.callbacks.playUiClick();
      this.fileInput.click();
    });
    this.dropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      this.dropZone.classList.add('dragover');
    });
    this.dropZone.addEventListener('dragleave', () => {
      this.dropZone.classList.remove('dragover');
    });
    this.dropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      this.dropZone.classList.remove('dragover');
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        this.handleFileSelected(file);
      }
    });

    // BPM row
    const bpmRow = document.createElement('div');
    bpmRow.className = 'ct-row';
    const bpmLabelGroup = document.createElement('div');
    bpmLabelGroup.className = 'ct-label-group';
    const bpmLabel = document.createElement('span');
    bpmLabel.className = 'ct-label';
    bpmLabel.textContent = 'TEMPO (BPM)';
    this.detectedBadgeEl = document.createElement('span');
    this.detectedBadgeEl.className = 'ct-badge';
    this.detectedBadgeEl.style.display = 'none';
    this.tapHintEl = document.createElement('span');
    this.tapHintEl.className = 'ct-tap-hint';
    bpmLabelGroup.append(bpmLabel, this.detectedBadgeEl, this.tapHintEl);

    const bpmControls = document.createElement('div');
    bpmControls.className = 'ct-controls';
    const bpmMinus5 = this.makeStepBtn('-5', () => this.nudgeUploadBpm(-5));
    const bpmMinus1 = this.makeStepBtn('-1', () => this.nudgeUploadBpm(-1));
    this.uploadBpmValEl = document.createElement('span');
    this.uploadBpmValEl.className = 'ct-value';
    this.uploadBpmValEl.textContent = '120';
    const bpmPlus1 = this.makeStepBtn('+1', () => this.nudgeUploadBpm(1));
    const bpmPlus5 = this.makeStepBtn('+5', () => this.nudgeUploadBpm(5));

    const tapBtn = document.createElement('button');
    tapBtn.type = 'button';
    tapBtn.className = 'ct-tap-btn';
    tapBtn.textContent = 'TAP TEMPO';
    tapBtn.addEventListener('click', () => this.handleTapTempo());

    bpmControls.append(bpmMinus5, bpmMinus1, this.uploadBpmValEl, bpmPlus1, bpmPlus5, tapBtn);
    bpmRow.append(bpmLabelGroup, bpmControls);

    // Beat Offset row
    const offsetRow = document.createElement('div');
    offsetRow.className = 'ct-row';
    const offsetLabel = document.createElement('span');
    offsetLabel.className = 'ct-label';
    offsetLabel.textContent = 'BEAT OFFSET';

    const offsetControls = document.createElement('div');
    offsetControls.className = 'ct-controls';
    const offsetMinus = this.makeStepBtn('-50ms', () => this.nudgeUploadOffset(-50));
    this.offsetValEl = document.createElement('span');
    this.offsetValEl.className = 'ct-value';
    this.offsetValEl.textContent = '0 ms';
    const offsetPlus = this.makeStepBtn('+50ms', () => this.nudgeUploadOffset(50));
    const offsetReset = this.makeStepBtn('0', () => this.setUploadOffset(0));

    offsetControls.append(offsetMinus, this.offsetValEl, offsetPlus, offsetReset);
    offsetRow.append(offsetLabel, offsetControls);

    // Difficulty / Density row
    const densityRow = document.createElement('div');
    densityRow.className = 'ct-row';
    const densityLabel = document.createElement('span');
    densityLabel.className = 'ct-label';
    densityLabel.textContent = 'RING DENSITY';

    const densityPills = document.createElement('div');
    densityPills.className = 'ct-pills-3';
    const densities: CustomUploadDensity[] = ['Easy', 'Standard', 'Fast'];
    for (const d of densities) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ct-pill';
      btn.textContent = d.toUpperCase();
      btn.addEventListener('click', () => {
        this.callbacks.playUiClick();
        if (this.uploadedConfig) {
          this.uploadedConfig.density = d;
        } else {
          this.defaultDensity = d;
        }
        this.syncUi();
      });
      this.densityBtns.set(d, btn);
      densityPills.appendChild(btn);
    }
    densityRow.append(densityLabel, densityPills);

    // Saved custom chart badge
    this.uploadChartBadgeEl = document.createElement('div');
    this.uploadChartBadgeEl.className = 'ct-routine-badge';

    // Actions: Edit Routine + Skate!
    const actions = document.createElement('div');
    actions.className = 'ct-actions';

    this.uploadEditBtn = document.createElement('button');
    this.uploadEditBtn.type = 'button';
    this.uploadEditBtn.className = 'ct-edit-btn';
    this.uploadEditBtn.textContent = 'EDIT ROUTINE';
    this.uploadEditBtn.addEventListener('click', () => {
      const track = this.getCurrentUploadTrack();
      const key = this.getUploadRoutineKey();
      if (!track || !key || !this.uploadedBuffer) return;
      this.callbacks.playUiClick();
      this.callbacks.setCustomAudioBuffer(this.uploadedBuffer);
      this.callbacks.onOpenRoutineEditor(track, key);
    });

    this.uploadSkateBtn = document.createElement('button');
    this.uploadSkateBtn.type = 'button';
    this.uploadSkateBtn.className = 'ct-skate-btn';
    this.uploadSkateBtn.textContent = 'SKATE!';
    this.uploadSkateBtn.addEventListener('click', () => {
      const track = this.getCurrentUploadTrack();
      if (!track || !this.uploadedBuffer) return;
      this.callbacks.setCustomAudioBuffer(this.uploadedBuffer);
      this.close(false);
      this.callbacks.onStartCustomTrack(track);
    });
    actions.append(this.uploadEditBtn, this.uploadSkateBtn);

    panel.append(this.dropZone, bpmRow, offsetRow, densityRow, this.uploadChartBadgeEl, actions);
    return panel;
  }

  private defaultDensity: CustomUploadDensity = 'Standard';
  private defaultBpm = 120;
  private defaultOffsetMs = 0;

  private buildSynthPanel(): HTMLDivElement {
    const panel = document.createElement('div');
    panel.className = 'ct-panel';

    // BPM Slider + Steppers
    const bpmRow = document.createElement('div');
    bpmRow.className = 'ct-row';
    const bpmLabel = document.createElement('span');
    bpmLabel.className = 'ct-label';
    bpmLabel.textContent = 'TEMPO (BPM)';

    const sliderWrap = document.createElement('div');
    sliderWrap.className = 'ct-slider-wrap';
    const minusBtn = this.makeStepBtn('-', () => this.setSynthBpm(this.synthConfig.bpm - 2));
    this.synthBpmSlider = document.createElement('input');
    this.synthBpmSlider.type = 'range';
    this.synthBpmSlider.min = '80';
    this.synthBpmSlider.max = '160';
    this.synthBpmSlider.step = '1';
    this.synthBpmSlider.value = String(this.synthConfig.bpm);
    this.synthBpmSlider.className = 'ct-slider';
    this.synthBpmSlider.addEventListener('input', () => {
      this.setSynthBpm(Number(this.synthBpmSlider.value), false);
    });
    const plusBtn = this.makeStepBtn('+', () => this.setSynthBpm(this.synthConfig.bpm + 2));
    this.synthBpmValEl = document.createElement('span');
    this.synthBpmValEl.className = 'ct-value';
    this.synthBpmValEl.textContent = `${this.synthConfig.bpm}`;

    sliderWrap.append(minusBtn, this.synthBpmSlider, plusBtn, this.synthBpmValEl);
    bpmRow.append(bpmLabel, sliderWrap);

    // Synth Voice
    const voiceRow = document.createElement('div');
    voiceRow.className = 'ct-row-col';
    const voiceLabel = document.createElement('span');
    voiceLabel.className = 'ct-label';
    voiceLabel.textContent = 'SYNTH VOICE / LEAD';
    const voiceGrid = document.createElement('div');
    voiceGrid.className = 'ct-pills';
    for (const v of SYNTH_VOICES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ct-pill';
      btn.textContent = v.label;
      btn.addEventListener('click', () => {
        this.callbacks.playUiClick();
        this.synthConfig.voice = v.id;
        this.onSynthConfigChanged();
      });
      this.voiceBtns.set(v.id, btn);
      voiceGrid.appendChild(btn);
    }
    voiceRow.append(voiceLabel, voiceGrid);

    // Musical Scale / Mood
    const scaleRow = document.createElement('div');
    scaleRow.className = 'ct-row-col';
    const scaleLabel = document.createElement('span');
    scaleLabel.className = 'ct-label';
    scaleLabel.textContent = 'MUSICAL SCALE / MOOD';
    const scaleGrid = document.createElement('div');
    scaleGrid.className = 'ct-pills';
    for (const s of SYNTH_SCALES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ct-pill';
      btn.textContent = s.label;
      btn.addEventListener('click', () => {
        this.callbacks.playUiClick();
        this.synthConfig.scale = s.id;
        this.onSynthConfigChanged();
      });
      this.scaleBtns.set(s.id, btn);
      scaleGrid.appendChild(btn);
    }
    scaleRow.append(scaleLabel, scaleGrid);

    // Beat Pattern
    const patternRow = document.createElement('div');
    patternRow.className = 'ct-row-col';
    const patternLabel = document.createElement('span');
    patternLabel.className = 'ct-label';
    patternLabel.textContent = 'BEAT PATTERN';
    const patternGrid = document.createElement('div');
    patternGrid.className = 'ct-pills';
    for (const p of SYNTH_PATTERNS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ct-pill';
      btn.textContent = p.label;
      btn.addEventListener('click', () => {
        this.callbacks.playUiClick();
        this.synthConfig.pattern = p.id;
        this.onSynthConfigChanged();
      });
      this.patternBtns.set(p.id, btn);
      patternGrid.appendChild(btn);
    }
    patternRow.append(patternLabel, patternGrid);

    // Summary line + saved custom chart badge
    this.synthSummaryEl = document.createElement('div');
    this.synthSummaryEl.className = 'ct-summary';
    this.synthChartBadgeEl = document.createElement('div');
    this.synthChartBadgeEl.className = 'ct-routine-badge';

    // Actions: Preview + Edit Routine + Skate!
    const actions = document.createElement('div');
    actions.className = 'ct-actions';

    this.previewBtn = document.createElement('button');
    this.previewBtn.type = 'button';
    this.previewBtn.className = 'ct-preview-btn';
    this.previewBtn.textContent = 'PREVIEW';
    this.previewBtn.addEventListener('click', () => {
      if (this.callbacks.isPreviewing()) {
        this.callbacks.stopSynthPreview();
      } else {
        this.callbacks.startSynthPreview(this.getCurrentSynthTrack());
      }
      this.syncPreviewButton();
    });

    this.synthEditBtn = document.createElement('button');
    this.synthEditBtn.type = 'button';
    this.synthEditBtn.className = 'ct-edit-btn';
    this.synthEditBtn.textContent = 'EDIT ROUTINE';
    this.synthEditBtn.addEventListener('click', () => {
      this.callbacks.playUiClick();
      this.callbacks.stopSynthPreview();
      this.syncPreviewButton();
      this.callbacks.onOpenRoutineEditor(this.getCurrentSynthTrack(), this.getSynthRoutineKey());
    });

    const skateBtn = document.createElement('button');
    skateBtn.type = 'button';
    skateBtn.className = 'ct-skate-btn';
    skateBtn.textContent = 'SKATE!';
    skateBtn.addEventListener('click', () => {
      const track = this.getCurrentSynthTrack();
      this.callbacks.stopSynthPreview();
      this.close(false);
      this.callbacks.onStartCustomTrack(track);
    });

    actions.append(this.previewBtn, this.synthEditBtn, skateBtn);
    panel.append(bpmRow, voiceRow, scaleRow, patternRow, this.synthSummaryEl, this.synthChartBadgeEl, actions);
    return panel;
  }

  private makeStepBtn(label: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ct-step-btn';
    btn.textContent = label;
    btn.addEventListener('click', onClick);
    return btn;
  }

  private async handleFileSelected(file: File): Promise<void> {
    this.isDecoding = true;
    this.uploadErrorText = '';
    this.uploadStatusText = `Decoding "${file.name}"...`;
    this.syncUi();

    try {
      const arrayBuf = await file.arrayBuffer();
      const decoded = await this.callbacks.decodeAudioFile(arrayBuf);
      const detectedBpm = estimateBpmFromAudioBuffer(decoded);
      this.uploadedBuffer = decoded;
      this.callbacks.setCustomAudioBuffer(decoded);
      this.uploadedConfig = {
        fileName: file.name,
        title: cleanTrackTitleFromFileName(file.name),
        duration: decoded.duration,
        detectedBpm,
        bpm: detectedBpm,
        offsetMs: this.defaultOffsetMs,
        density: this.defaultDensity,
      };
      this.tapTimestamps = [];
      this.uploadStatusText = `${this.uploadedConfig.title}  •  ${formatDuration(decoded.duration)}  •  Ready to skate!`;
      this.uploadErrorText = '';
    } catch {
      this.uploadErrorText =
        'Could not decode audio file. Please try an .mp3, .wav, .ogg, or .m4a track.';
      this.uploadStatusText = '';
    } finally {
      this.isDecoding = false;
      this.syncUi();
    }
  }

  private nudgeUploadBpm(delta: number): void {
    this.callbacks.playUiClick();
    if (this.uploadedConfig) {
      this.uploadedConfig.bpm = Math.max(60, Math.min(200, this.uploadedConfig.bpm + delta));
    } else {
      this.defaultBpm = Math.max(60, Math.min(200, this.defaultBpm + delta));
    }
    this.syncUi();
  }

  private handleTapTempo(): void {
    this.callbacks.playUiClick();
    const now = performance.now();
    // Reset sequence if >2.4s since last tap
    if (this.tapTimestamps.length > 0 && now - this.tapTimestamps[this.tapTimestamps.length - 1] > 2400) {
      this.tapTimestamps = [];
    }
    this.tapTimestamps.push(now);
    if (this.tapTimestamps.length > 8) {
      this.tapTimestamps.shift();
    }
    if (this.tapTimestamps.length >= 2) {
      let sum = 0;
      for (let i = 1; i < this.tapTimestamps.length; i++) {
        sum += this.tapTimestamps[i] - this.tapTimestamps[i - 1];
      }
      const avgMs = sum / (this.tapTimestamps.length - 1);
      if (avgMs > 250 && avgMs < 1500) {
        const bpm = Math.max(60, Math.min(200, Math.round(60000 / avgMs)));
        if (this.uploadedConfig) {
          this.uploadedConfig.bpm = bpm;
        } else {
          this.defaultBpm = bpm;
        }
      }
    }
    this.syncUi();
  }

  private nudgeUploadOffset(deltaMs: number): void {
    this.callbacks.playUiClick();
    const cur = this.uploadedConfig ? this.uploadedConfig.offsetMs : this.defaultOffsetMs;
    this.setUploadOffset(cur + deltaMs);
  }

  private setUploadOffset(ms: number): void {
    const clamped = Math.max(-500, Math.min(500, Math.round(ms)));
    if (this.uploadedConfig) {
      this.uploadedConfig.offsetMs = clamped;
    } else {
      this.defaultOffsetMs = clamped;
    }
    this.syncUi();
  }

  private setSynthBpm(bpm: number, playClick = true): void {
    if (playClick) {
      this.callbacks.playUiClick();
    }
    this.synthConfig.bpm = Math.max(80, Math.min(160, Math.round(bpm)));
    this.onSynthConfigChanged();
  }

  private onSynthConfigChanged(): void {
    if (this.callbacks.isPreviewing()) {
      this.callbacks.updateSynthPreview(this.getCurrentSynthTrack());
    }
    this.syncUi();
  }

  private syncPreviewButton(): void {
    const active = this.callbacks.isPreviewing();
    this.previewBtn.textContent = active ? 'STOP PREVIEW' : 'PREVIEW';
    this.previewBtn.classList.toggle('playing', active);
  }

  private syncUi(): void {
    const isUpload = this.mode === 'upload';
    this.uploadTabBtn.classList.toggle('active', isUpload);
    this.synthTabBtn.classList.toggle('active', !isUpload);
    this.uploadPanel.style.display = isUpload ? 'flex' : 'none';
    this.synthPanel.style.display = isUpload ? 'none' : 'flex';

    // Upload UI state
    const curBpm = this.uploadedConfig ? this.uploadedConfig.bpm : this.defaultBpm;
    const curOffset = this.uploadedConfig ? this.uploadedConfig.offsetMs : this.defaultOffsetMs;
    const curDensity = this.uploadedConfig ? this.uploadedConfig.density : this.defaultDensity;

    this.uploadBpmValEl.textContent = `${curBpm}`;
    this.offsetValEl.textContent = curOffset > 0 ? `+${curOffset} ms` : `${curOffset} ms`;

    if (this.uploadedConfig) {
      this.detectedBadgeEl.style.display = 'inline-block';
      this.detectedBadgeEl.textContent = `Auto: ${this.uploadedConfig.detectedBpm} BPM`;
    } else {
      this.detectedBadgeEl.style.display = 'none';
    }

    this.tapHintEl.textContent =
      this.tapTimestamps.length === 1 ? '(tap again...)' : '';

    if (this.uploadErrorText) {
      this.fileInfoEl.className = 'ct-file-info error';
      this.fileInfoEl.textContent = this.uploadErrorText;
    } else if (this.uploadStatusText) {
      this.fileInfoEl.className = this.isDecoding ? 'ct-file-info' : 'ct-file-info ready';
      this.fileInfoEl.textContent = this.uploadStatusText;
    } else {
      this.fileInfoEl.className = 'ct-file-info';
      this.fileInfoEl.textContent =
        'Drop an .mp3, .wav, .ogg, or .m4a file here, or click to browse';
    }

    for (const [d, btn] of this.densityBtns.entries()) {
      btn.classList.toggle('active', d === curDensity);
    }

    const uploadReady = Boolean(this.uploadedConfig && this.uploadedBuffer && !this.isDecoding);
    this.uploadSkateBtn.disabled = !uploadReady;
    this.uploadEditBtn.disabled = !uploadReady;

    const upKey = this.getUploadRoutineKey();
    const upSaved = upKey ? this.callbacks.getSavedRoutineMarkers(upKey) : undefined;
    if (upSaved && upSaved.length > 0) {
      const holds = upSaved.filter((m) => m.kind === 'hold').length;
      this.uploadChartBadgeEl.textContent = `Custom Routine Saved: ${upSaved.length} markers (${holds} spin holds)`;
    } else {
      this.uploadChartBadgeEl.textContent = '';
    }

    // Synth Studio UI state
    this.synthBpmSlider.value = String(this.synthConfig.bpm);
    this.synthBpmValEl.textContent = `${this.synthConfig.bpm}`;

    for (const [id, btn] of this.voiceBtns.entries()) {
      btn.classList.toggle('active', id === this.synthConfig.voice);
    }
    for (const [id, btn] of this.scaleBtns.entries()) {
      btn.classList.toggle('active', id === this.synthConfig.scale);
    }
    for (const [id, btn] of this.patternBtns.entries()) {
      btn.classList.toggle('active', id === this.synthConfig.pattern);
    }

    const previewTrack = this.getCurrentSynthTrack();
    const durSec = Math.round((previewTrack.totalBeats * 60) / previewTrack.bpm);
    this.synthSummaryEl.textContent = `${previewTrack.title.toUpperCase()}  •  ${previewTrack.bpm} BPM  •  ${durSec}s  •  ${previewTrack.patternLabel}`;

    const synthSaved = this.callbacks.getSavedRoutineMarkers(this.getSynthRoutineKey());
    if (synthSaved && synthSaved.length > 0) {
      const holds = synthSaved.filter((m) => m.kind === 'hold').length;
      this.synthChartBadgeEl.textContent = `Custom Routine Saved: ${synthSaved.length} markers (${holds} spin holds)`;
    } else {
      this.synthChartBadgeEl.textContent = '';
    }
    this.syncPreviewButton();
  }
}
