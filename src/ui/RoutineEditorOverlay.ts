import { convertTrackAutoChartToMarkers } from '../rhythm/Choreography';
import type { TrackDefinition } from '../rhythm/Tracks';
import type { BeatFlourishType, CustomRoutineMarker } from '../types';

export interface RoutineEditorCallbacks {
  startEditorPreview: (track: TrackDefinition, startSec: number) => void;
  stopEditorPreview: () => void;
  getEditorPreviewTime: () => number;
  isEditorPreviewPlaying: () => boolean;
  playUiClick: () => void;
  playEditorMarkerTick: (isHold: boolean) => void;
  getCustomAudioBuffer: () => AudioBuffer | null;
  onSave: (routineKey: string, markers: CustomRoutineMarker[]) => void;
  onClose: () => void;
}

type EditorTool = 'tap' | 'hold' | 'erase';
type SnapDivision = 1 | 2 | 4;

const STYLE_ID = 'routine-editor-overlay-styles';
const RULER_H = 30;
const CANVAS_H = 192;
const LEFT_PAD = 28;
const RIGHT_PAD = 64;

function formatTimeSec(sec: number): string {
  const clamped = Math.max(0, sec);
  const mins = Math.floor(clamped / 60);
  const rem = clamped % 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${mins}:${whole.toString().padStart(2, '0')}.${tenths}`;
}

export class RoutineEditorOverlay {
  private cb: RoutineEditorCallbacks;
  private root: HTMLDivElement;

  private isOpen = false;
  private track: TrackDefinition | null = null;
  private routineKey = '';
  private markers: CustomRoutineMarker[] = [];
  private selectedId: string | null = null;

  private tool: EditorTool = 'tap';
  private snap: SnapDivision = 2; // default 1/2 beat
  private pxPerBeat = 58;
  private playheadSec = 0;
  private lastTickBeat = -1;
  private rafId: number | null = null;

  // Waveform peaks cache for uploaded audio
  private waveformPeaks: Float32Array | null = null;

  // Pointer drag state
  private dragMode: 'none' | 'scrub' | 'move' | 'resize' = 'none';
  private dragMarkerId: string | null = null;
  private dragStartBeat = 0;
  private dragOrigBeat = 0;
  private dragOrigDur = 1.5;

  // DOM references
  private titleEl!: HTMLDivElement;
  private metaEl!: HTMLDivElement;
  private playBtn!: HTMLButtonElement;
  private timeReadoutEl!: HTMLSpanElement;
  private toolBtns = new Map<EditorTool, HTMLButtonElement>();
  private snapBtns = new Map<SnapDivision, HTMLButtonElement>();
  private scrollWrap!: HTMLDivElement;
  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;
  private inspectorEl!: HTMLDivElement;
  private nextIdCounter = 1;

  constructor(callbacks: RoutineEditorCallbacks) {
    this.cb = callbacks;
    this.ensureStyles();

    this.root = document.createElement('div');
    this.root.className = 're-backdrop';
    this.root.style.display = 'none';
    this.root.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.root.addEventListener('keydown', (e) => this.handleKeyDown(e));

    this.buildDom();
    document.body.appendChild(this.root);
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  public open(
    track: TrackDefinition,
    routineKey: string,
    existingMarkers?: CustomRoutineMarker[]
  ): void {
    this.track = track;
    this.routineKey = routineKey;
    this.selectedId = null;
    this.playheadSec = 0;
    this.lastTickBeat = -1;
    this.dragMode = 'none';
    this.cb.stopEditorPreview();

    if (existingMarkers && existingMarkers.length > 0) {
      this.markers = existingMarkers.map((m) => ({ ...m }));
    } else {
      this.markers = convertTrackAutoChartToMarkers(track);
    }
    this.markers.sort((a, b) => a.beat - b.beat);
    this.waveformPeaks = this.buildWaveformPeaks(track);

    this.isOpen = true;
    this.root.style.display = 'flex';
    this.root.tabIndex = -1;
    this.root.focus({ preventScroll: true });

    this.resizeCanvas();
    this.syncUi();
    this.scrollWrap.scrollLeft = 0;
    this.startRenderLoop();
  }

  public close(notify = false): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.cb.stopEditorPreview();
    this.stopRenderLoop();
    this.root.style.display = 'none';
    if (notify) {
      this.cb.onClose();
    }
  }

  public destroy(): void {
    this.close(false);
    this.root.remove();
  }

  private getTrackDuration(): number {
    if (!this.track) return 30;
    if (typeof this.track.customDurationSec === 'number' && this.track.customDurationSec > 0) {
      return this.track.customDurationSec;
    }
    return (this.track.totalBeats * 60) / this.track.bpm;
  }

  private getBeatDuration(): number {
    return this.track ? 60 / this.track.bpm : 0.5;
  }

  private getTotalBeats(): number {
    return this.track ? Math.max(16, this.track.totalBeats) : 64;
  }

  private snapBeat(rawBeat: number): number {
    const step = 1 / this.snap;
    const snapped = Math.round(rawBeat / step) * step;
    const maxBeat = Math.max(1, this.getTotalBeats() - 0.5);
    return Math.round(Math.max(0.5, Math.min(maxBeat, snapped)) * 100) / 100;
  }

  private beatToX(beat: number): number {
    return LEFT_PAD + beat * this.pxPerBeat;
  }

  private xToBeat(x: number): number {
    return Math.max(0, (x - LEFT_PAD) / this.pxPerBeat);
  }

  private secToBeat(sec: number): number {
    const offset = this.track?.offsetSec ?? 0;
    return Math.max(0, (sec - offset) / this.getBeatDuration());
  }

  private beatToSec(beat: number): number {
    const offset = this.track?.offsetSec ?? 0;
    return Math.max(0, beat * this.getBeatDuration() + offset);
  }

  private buildWaveformPeaks(track: TrackDefinition): Float32Array | null {
    if (track.customMode !== 'upload') return null;
    const buf = this.cb.getCustomAudioBuffer();
    if (!buf || buf.length === 0) return null;

    const bins = Math.min(1200, Math.max(160, Math.ceil(track.totalBeats * 8)));
    const peaks = new Float32Array(bins);
    const ch = buf.getChannelData(0);
    const samplesPerBin = Math.max(1, Math.floor(ch.length / bins));

    let globalMax = 0.001;
    for (let b = 0; b < bins; b++) {
      const start = b * samplesPerBin;
      const end = Math.min(ch.length, start + samplesPerBin);
      let peak = 0;
      const stride = Math.max(1, Math.floor((end - start) / 48));
      for (let i = start; i < end; i += stride) {
        const a = Math.abs(ch[i]);
        if (a > peak) peak = a;
      }
      peaks[b] = peak;
      if (peak > globalMax) globalMax = peak;
    }
    for (let b = 0; b < bins; b++) {
      peaks[b] /= globalMax;
    }
    return peaks;
  }

  private ensureStyles(): void {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .re-backdrop {
        position: fixed;
        inset: 0;
        z-index: 70;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: max(8px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left));
        background: rgba(4, 11, 24, 0.76);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        pointer-events: auto;
        font-family: 'Varela Round', sans-serif;
        color: #eaf7ff;
        outline: none;
      }
      .re-card {
        width: min(96vw, 900px);
        max-height: calc(100dvh - 16px);
        overflow-y: auto;
        background: linear-gradient(180deg, rgba(13, 35, 68, 0.98) 0%, rgba(7, 20, 42, 0.98) 100%);
        border: 2.5px solid rgba(124, 232, 255, 0.88);
        border-radius: 22px;
        box-shadow: 0 22px 56px rgba(0, 8, 24, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.22);
        padding: 14px 18px 16px;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .re-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        flex-wrap: wrap;
      }
      .re-title-group {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .re-title {
        font-family: 'Lilita One', sans-serif;
        font-size: clamp(20px, 3.2vw, 27px);
        letter-spacing: 0.9px;
        color: #ffffff;
        text-shadow: 0 3px 0 #0d2b52;
        line-height: 1.05;
      }
      .re-meta {
        font-size: 12px;
        color: #a8dcff;
      }
      .re-header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .re-btn {
        min-height: 38px;
        padding: 6px 12px;
        border-radius: 12px;
        border: 1.5px solid rgba(110, 203, 255, 0.55);
        background: rgba(16, 44, 84, 0.92);
        color: #e8f7ff;
        font-family: 'Lilita One', sans-serif;
        font-size: 13px;
        letter-spacing: 0.6px;
        cursor: pointer;
        transition: transform 0.1s ease, background 0.12s ease, border-color 0.12s ease;
        white-space: nowrap;
      }
      .re-btn:hover {
        background: rgba(28, 70, 124, 0.98);
      }
      .re-btn:active {
        transform: scale(0.96);
      }
      .re-btn.active {
        background: linear-gradient(180deg, #1d5596 0%, #143c70 100%);
        border-color: #ffd97d;
        color: #ffe794;
        box-shadow: 0 0 10px rgba(255, 217, 125, 0.25);
      }
      .re-btn.hold-tool.active {
        background: linear-gradient(180deg, #6b2478 0%, #481754 100%);
        border-color: #ff94e8;
        color: #ffe2fb;
      }
      .re-btn.erase-tool.active {
        background: linear-gradient(180deg, #7a223b 0%, #541428 100%);
        border-color: #ff8aa8;
        color: #ffd9e3;
      }
      .re-btn.playing {
        border-color: #5cf2c8;
        background: rgba(16, 86, 76, 0.96);
        color: #c2ffef;
      }
      .re-btn.save {
        min-height: 42px;
        padding: 8px 18px;
        border-radius: 999px;
        border: 2px solid #ffffff;
        background: linear-gradient(180deg, #ffe680 0%, #ffd24d 100%);
        color: #0c2340;
        font-size: 16px;
        letter-spacing: 0.9px;
      }
      .re-btn.cancel {
        min-height: 42px;
        padding: 8px 14px;
        border-radius: 999px;
      }
      .re-btn.danger {
        border-color: rgba(255, 123, 156, 0.72);
        background: rgba(94, 24, 44, 0.88);
        color: #ffc2d1;
      }
      .re-toolbar {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        background: rgba(8, 22, 46, 0.78);
        border: 1px solid rgba(110, 203, 255, 0.28);
        border-radius: 14px;
        padding: 8px 10px;
      }
      .re-group {
        display: flex;
        align-items: center;
        gap: 6px;
        flex-wrap: wrap;
      }
      .re-group-label {
        font-family: 'Lilita One', sans-serif;
        font-size: 11px;
        letter-spacing: 0.7px;
        color: #8ccbf5;
        text-transform: uppercase;
        margin-right: 2px;
      }
      .re-time {
        font-family: 'Lilita One', sans-serif;
        font-size: 14px;
        color: #ffe794;
        min-width: 122px;
        text-align: center;
        background: rgba(6, 16, 34, 0.8);
        border: 1px solid rgba(110, 203, 255, 0.3);
        border-radius: 9px;
        padding: 6px 8px;
      }
      .re-timeline-frame {
        position: relative;
        background: rgba(6, 16, 34, 0.92);
        border: 1.5px solid rgba(124, 232, 255, 0.42);
        border-radius: 14px;
        overflow: hidden;
      }
      .re-timeline-scroll {
        overflow-x: auto;
        overflow-y: hidden;
        width: 100%;
        touch-action: pan-x;
        scrollbar-color: rgba(124, 232, 255, 0.5) rgba(8, 22, 46, 0.8);
      }
      .re-timeline-canvas {
        display: block;
        height: ${CANVAS_H}px;
        cursor: crosshair;
        touch-action: none;
      }
      .re-inspector {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-height: 46px;
        background: rgba(9, 25, 50, 0.76);
        border: 1px solid rgba(110, 203, 255, 0.25);
        border-radius: 14px;
        padding: 7px 12px;
        font-size: 13px;
        color: #bfe7ff;
      }
      .re-hint {
        color: #96c8ea;
        font-size: 12px;
      }
      @media (max-width: 600px) {
        .re-card {
          padding: 10px 12px 12px;
          gap: 8px;
        }
        .re-btn {
          min-height: 40px;
          font-size: 12px;
          padding: 6px 10px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  private buildDom(): void {
    const card = document.createElement('div');
    card.className = 're-card';

    // Header
    const header = document.createElement('div');
    header.className = 're-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 're-title-group';
    this.titleEl = document.createElement('div');
    this.titleEl.className = 're-title';
    this.titleEl.textContent = 'ROUTINE EDITOR';
    this.metaEl = document.createElement('div');
    this.metaEl.className = 're-meta';
    titleGroup.append(this.titleEl, this.metaEl);

    const headerActions = document.createElement('div');
    headerActions.className = 're-header-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 're-btn cancel';
    cancelBtn.textContent = 'CANCEL';
    cancelBtn.addEventListener('click', () => {
      this.cb.playUiClick();
      this.close(true);
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 're-btn save';
    saveBtn.textContent = 'SAVE ROUTINE';
    saveBtn.addEventListener('click', () => {
      this.cb.playUiClick();
      const sorted = [...this.markers].sort((a, b) => a.beat - b.beat);
      this.cb.onSave(this.routineKey, sorted);
      this.close(true);
    });

    headerActions.append(cancelBtn, saveBtn);
    header.append(titleGroup, headerActions);

    // Transport + Tools + Snap bar
    const toolbar = document.createElement('div');
    toolbar.className = 're-toolbar';

    // Playback group
    const playGroup = document.createElement('div');
    playGroup.className = 're-group';

    const rewindBtn = document.createElement('button');
    rewindBtn.type = 'button';
    rewindBtn.className = 're-btn';
    rewindBtn.textContent = '|<<';
    rewindBtn.title = 'Rewind to Start';
    rewindBtn.addEventListener('click', () => {
      this.cb.playUiClick();
      this.seekTo(0);
    });

    this.playBtn = document.createElement('button');
    this.playBtn.type = 'button';
    this.playBtn.className = 're-btn';
    this.playBtn.textContent = 'PLAY';
    this.playBtn.addEventListener('click', () => this.togglePlayback());

    this.timeReadoutEl = document.createElement('span');
    this.timeReadoutEl.className = 're-time';
    this.timeReadoutEl.textContent = '0:00.0 • B0.0';

    playGroup.append(rewindBtn, this.playBtn, this.timeReadoutEl);

    // Placement Tool group
    const toolGroup = document.createElement('div');
    toolGroup.className = 're-group';
    const toolLbl = document.createElement('span');
    toolLbl.className = 're-group-label';
    toolLbl.textContent = 'PLACE:';
    toolGroup.appendChild(toolLbl);

    const tools: Array<{ id: EditorTool; label: string; cls?: string }> = [
      { id: 'tap', label: 'TAP BEAT' },
      { id: 'hold', label: 'SPIN HOLD', cls: 'hold-tool' },
      { id: 'erase', label: 'ERASE', cls: 'erase-tool' },
    ];
    for (const t of tools) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `re-btn${t.cls ? ` ${t.cls}` : ''}`;
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        this.cb.playUiClick();
        this.tool = t.id;
        this.syncUi();
      });
      this.toolBtns.set(t.id, btn);
      toolGroup.appendChild(btn);
    }

    // Snap & Zoom & Quick Chart actions
    const gridGroup = document.createElement('div');
    gridGroup.className = 're-group';
    const snapLbl = document.createElement('span');
    snapLbl.className = 're-group-label';
    snapLbl.textContent = 'SNAP:';
    gridGroup.appendChild(snapLbl);

    const snaps: Array<{ div: SnapDivision; label: string }> = [
      { div: 1, label: '1/1' },
      { div: 2, label: '1/2' },
      { div: 4, label: '1/4' },
    ];
    for (const s of snaps) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 're-btn';
      btn.textContent = s.label;
      btn.addEventListener('click', () => {
        this.cb.playUiClick();
        this.snap = s.div;
        this.syncUi();
      });
      this.snapBtns.set(s.div, btn);
      gridGroup.appendChild(btn);
    }

    const zoomOutBtn = document.createElement('button');
    zoomOutBtn.type = 'button';
    zoomOutBtn.className = 're-btn';
    zoomOutBtn.textContent = 'Z-';
    zoomOutBtn.title = 'Zoom Out Timeline';
    zoomOutBtn.addEventListener('click', () => {
      this.cb.playUiClick();
      this.pxPerBeat = Math.max(30, this.pxPerBeat - 14);
      this.resizeCanvas();
      this.drawTimeline();
    });

    const zoomInBtn = document.createElement('button');
    zoomInBtn.type = 'button';
    zoomInBtn.className = 're-btn';
    zoomInBtn.textContent = 'Z+';
    zoomInBtn.title = 'Zoom In Timeline';
    zoomInBtn.addEventListener('click', () => {
      this.cb.playUiClick();
      this.pxPerBeat = Math.min(116, this.pxPerBeat + 14);
      this.resizeCanvas();
      this.drawTimeline();
    });

    const autoFillBtn = document.createElement('button');
    autoFillBtn.type = 'button';
    autoFillBtn.className = 're-btn';
    autoFillBtn.textContent = 'AUTO-FILL';
    autoFillBtn.addEventListener('click', () => {
      if (!this.track) return;
      this.cb.playUiClick();
      this.markers = convertTrackAutoChartToMarkers(this.track);
      this.selectedId = null;
      this.syncUi();
    });

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 're-btn danger';
    clearBtn.textContent = 'CLEAR';
    clearBtn.addEventListener('click', () => {
      this.cb.playUiClick();
      this.markers = [];
      this.selectedId = null;
      this.syncUi();
    });

    gridGroup.append(zoomOutBtn, zoomInBtn, autoFillBtn, clearBtn);
    toolbar.append(playGroup, toolGroup, gridGroup);

    // Interactive Beat Timeline Canvas
    const timelineFrame = document.createElement('div');
    timelineFrame.className = 're-timeline-frame';

    this.scrollWrap = document.createElement('div');
    this.scrollWrap.className = 're-timeline-scroll';

    this.canvas = document.createElement('canvas');
    this.canvas.className = 're-timeline-canvas';
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D canvas context for Routine Editor');
    this.ctx = ctx;

    this.canvas.addEventListener('pointerdown', (e) => this.onCanvasPointerDown(e));
    this.canvas.addEventListener('pointermove', (e) => this.onCanvasPointerMove(e));
    this.canvas.addEventListener('pointerup', (e) => this.onCanvasPointerUp(e));
    this.canvas.addEventListener('pointercancel', (e) => this.onCanvasPointerUp(e));
    this.canvas.addEventListener('contextmenu', (e) => this.onCanvasContextMenu(e));

    this.scrollWrap.appendChild(this.canvas);
    timelineFrame.appendChild(this.scrollWrap);

    // Selected Marker Inspector Bar
    this.inspectorEl = document.createElement('div');
    this.inspectorEl.className = 're-inspector';

    card.append(header, toolbar, timelineFrame, this.inspectorEl);
    this.root.appendChild(card);
  }

  private resizeCanvas(): void {
    const totalBeats = this.getTotalBeats();
    const cssWidth = Math.max(760, Math.ceil(LEFT_PAD + totalBeats * this.pxPerBeat + RIGHT_PAD));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${CANVAS_H}px`;
    this.canvas.width = Math.floor(cssWidth * dpr);
    this.canvas.height = Math.floor(CANVAS_H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private togglePlayback(): void {
    if (!this.track) return;
    if (this.cb.isEditorPreviewPlaying()) {
      this.playheadSec = this.cb.getEditorPreviewTime();
      this.cb.stopEditorPreview();
    } else {
      const dur = this.getTrackDuration();
      if (this.playheadSec >= dur - 0.1) {
        this.playheadSec = 0;
      }
      this.lastTickBeat = this.secToBeat(this.playheadSec);
      this.cb.startEditorPreview(this.track, this.playheadSec);
    }
    this.syncUi();
  }

  private seekTo(sec: number): void {
    const dur = this.getTrackDuration();
    this.playheadSec = Math.max(0, Math.min(dur, sec));
    this.lastTickBeat = this.secToBeat(this.playheadSec);
    if (this.cb.isEditorPreviewPlaying() && this.track) {
      this.cb.startEditorPreview(this.track, this.playheadSec);
    }
    this.updateTimeReadout();
    this.drawTimeline();
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.isOpen) return;
    e.stopPropagation();
    if (e.code === 'Escape') {
      e.preventDefault();
      this.close(true);
    } else if (e.code === 'Space') {
      e.preventDefault();
      this.togglePlayback();
    } else if ((e.code === 'Delete' || e.code === 'Backspace') && this.selectedId) {
      e.preventDefault();
      this.deleteMarker(this.selectedId);
    }
  }

  private getCanvasLocalPos(e: PointerEvent | MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  private hitTestMarker(
    x: number,
    y: number
  ): { marker: CustomRoutineMarker; part: 'body' | 'resize' } | null {
    // Check hold markers first (lower lane: y in 108..164)
    for (let i = this.markers.length - 1; i >= 0; i--) {
      const m = this.markers[i];
      if (m.kind !== 'hold') continue;
      const x0 = this.beatToX(m.beat);
      const x1 = this.beatToX(m.beat + (m.durationBeats ?? 1.5));
      if (y >= 104 && y <= 168) {
        if (Math.abs(x - x1) <= 13) {
          return { marker: m, part: 'resize' };
        }
        if (x >= x0 - 10 && x <= x1 + 6) {
          return { marker: m, part: 'body' };
        }
      }
    }
    // Check tap markers (upper lane: y in 42..100)
    for (let i = this.markers.length - 1; i >= 0; i--) {
      const m = this.markers[i];
      if (m.kind !== 'tap') continue;
      const mx = this.beatToX(m.beat);
      if (Math.abs(x - mx) <= 16 && y >= 40 && y <= 104) {
        return { marker: m, part: 'body' };
      }
    }
    return null;
  }

  private onCanvasPointerDown(e: PointerEvent): void {
    if (e.button === 2) return; // handled by contextmenu
    const { x, y } = this.getCanvasLocalPos(e);
    this.canvas.setPointerCapture(e.pointerId);

    // Top ruler: scrub playhead
    if (y <= RULER_H) {
      this.dragMode = 'scrub';
      const beat = Math.max(0, this.xToBeat(x));
      this.seekTo(this.beatToSec(beat));
      return;
    }

    const hit = this.hitTestMarker(x, y);
    if (hit) {
      if (this.tool === 'erase') {
        this.deleteMarker(hit.marker.id);
        return;
      }
      this.selectedId = hit.marker.id;
      this.dragMarkerId = hit.marker.id;
      this.dragStartBeat = this.xToBeat(x);
      this.dragOrigBeat = hit.marker.beat;
      this.dragOrigDur = hit.marker.durationBeats ?? 1.5;
      this.dragMode = hit.part === 'resize' ? 'resize' : 'move';
      this.cb.playEditorMarkerTick(hit.marker.kind === 'hold');
      this.syncUi();
      return;
    }

    // Empty timeline click: place new marker if tool is tap or hold
    if (this.tool === 'erase') {
      this.selectedId = null;
      this.syncUi();
      return;
    }

    const snappedBeat = this.snapBeat(this.xToBeat(x));
    const kind: 'tap' | 'hold' =
      this.tool === 'hold' || y >= 112 ? (this.tool === 'tap' && y < 112 ? 'tap' : this.tool === 'hold' ? 'hold' : 'tap') : 'tap';

    // Remove duplicate marker on the exact same beat if present
    const existing = this.markers.find((m) => Math.abs(m.beat - snappedBeat) < 0.08);
    if (existing) {
      this.selectedId = existing.id;
      this.syncUi();
      return;
    }

    const newMarker: CustomRoutineMarker = {
      id: `custom_${Date.now()}_${this.nextIdCounter++}`,
      beat: snappedBeat,
      kind,
      flourish: kind === 'hold' ? 'spin' : 'glide',
      durationBeats: kind === 'hold' ? 1.5 : undefined,
    };
    this.markers.push(newMarker);
    this.markers.sort((a, b) => a.beat - b.beat);
    this.selectedId = newMarker.id;
    this.dragMarkerId = newMarker.id;
    this.dragStartBeat = snappedBeat;
    this.dragOrigBeat = snappedBeat;
    this.dragOrigDur = newMarker.durationBeats ?? 1.5;
    this.dragMode = 'move';
    this.cb.playEditorMarkerTick(kind === 'hold');
    this.syncUi();
  }

  private onCanvasPointerMove(e: PointerEvent): void {
    const { x, y } = this.getCanvasLocalPos(e);

    if (this.dragMode === 'none') {
      if (y <= RULER_H) {
        this.canvas.style.cursor = 'ew-resize';
      } else {
        const hit = this.hitTestMarker(x, y);
        if (hit) {
          this.canvas.style.cursor =
            this.tool === 'erase'
              ? 'pointer'
              : hit.part === 'resize'
              ? 'col-resize'
              : 'grab';
        } else {
          this.canvas.style.cursor = this.tool === 'erase' ? 'default' : 'crosshair';
        }
      }
      return;
    }

    if (this.dragMode === 'scrub') {
      const beat = Math.max(0, this.xToBeat(x));
      this.seekTo(this.beatToSec(beat));
      return;
    }

    const marker = this.markers.find((m) => m.id === this.dragMarkerId);
    if (!marker) return;

    const curBeat = this.xToBeat(x);
    if (this.dragMode === 'move') {
      const delta = curBeat - this.dragStartBeat;
      const nextBeat = this.snapBeat(this.dragOrigBeat + delta);
      if (nextBeat !== marker.beat) {
        marker.beat = nextBeat;
        this.markers.sort((a, b) => a.beat - b.beat);
        this.syncInspector();
        this.drawTimeline();
      }
    } else if (this.dragMode === 'resize' && marker.kind === 'hold') {
      const step = 1 / this.snap;
      const rawDur = curBeat - marker.beat;
      const snappedDur = Math.max(0.5, Math.min(4.0, Math.round(rawDur / step) * step));
      const cleanDur = Math.round(snappedDur * 100) / 100;
      if (cleanDur !== marker.durationBeats) {
        marker.durationBeats = cleanDur;
        this.syncInspector();
        this.drawTimeline();
      }
    }
  }

  private onCanvasPointerUp(e: PointerEvent): void {
    if (this.canvas.hasPointerCapture(e.pointerId)) {
      this.canvas.releasePointerCapture(e.pointerId);
    }
    this.dragMode = 'none';
    this.dragMarkerId = null;
  }

  private onCanvasContextMenu(e: MouseEvent): void {
    e.preventDefault();
    const { x, y } = this.getCanvasLocalPos(e);
    const hit = this.hitTestMarker(x, y);
    if (hit) {
      this.deleteMarker(hit.marker.id);
    }
  }

  private deleteMarker(id: string): void {
    const idx = this.markers.findIndex((m) => m.id === id);
    if (idx === -1) return;
    this.markers.splice(idx, 1);
    if (this.selectedId === id) {
      this.selectedId = null;
    }
    this.cb.playUiClick();
    this.syncUi();
  }

  private startRenderLoop(): void {
    this.stopRenderLoop();
    const tick = () => {
      if (!this.isOpen) return;
      this.rafId = requestAnimationFrame(tick);

      if (this.cb.isEditorPreviewPlaying()) {
        const dur = this.getTrackDuration();
        const t = this.cb.getEditorPreviewTime();
        const prevBeat = this.lastTickBeat;
        const curBeat = this.secToBeat(t);

        // Play subtle preview chime as playhead crosses charted markers
        for (const m of this.markers) {
          if (m.beat > prevBeat && m.beat <= curBeat) {
            this.cb.playEditorMarkerTick(m.kind === 'hold');
            break;
          }
        }
        this.lastTickBeat = curBeat;

        if (t >= dur) {
          this.playheadSec = 0;
          this.cb.stopEditorPreview();
          this.syncUi();
        } else {
          this.playheadSec = t;
          this.updateTimeReadout();
          // Keep playhead in view during playback
          const px = this.beatToX(curBeat);
          const viewLeft = this.scrollWrap.scrollLeft;
          const viewW = this.scrollWrap.clientWidth;
          if (px > viewLeft + viewW - 90 || px < viewLeft + 24) {
            this.scrollWrap.scrollLeft = Math.max(0, px - viewW * 0.25);
          }
        }
      }
      this.drawTimeline();
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopRenderLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private updateTimeReadout(): void {
    const beat = this.secToBeat(this.playheadSec);
    this.timeReadoutEl.textContent = `${formatTimeSec(this.playheadSec)} • B${beat.toFixed(1)}`;
  }

  private syncUi(): void {
    if (!this.track) return;
    const tapCount = this.markers.filter((m) => m.kind === 'tap').length;
    const holdCount = this.markers.filter((m) => m.kind === 'hold').length;
    this.titleEl.textContent = `ROUTINE EDITOR — ${this.track.title.toUpperCase()}`;
    this.metaEl.textContent = `${this.track.bpm} BPM  •  ${Math.round(this.getTrackDuration())}s  •  ${tapCount} Tap Beats  •  ${holdCount} Spin Holds`;

    const playing = this.cb.isEditorPreviewPlaying();
    this.playBtn.textContent = playing ? 'PAUSE' : 'PLAY';
    this.playBtn.classList.toggle('playing', playing);

    for (const [id, btn] of this.toolBtns.entries()) {
      btn.classList.toggle('active', id === this.tool);
    }
    for (const [div, btn] of this.snapBtns.entries()) {
      btn.classList.toggle('active', div === this.snap);
    }

    this.updateTimeReadout();
    this.syncInspector();
    this.drawTimeline();
  }

  private syncInspector(): void {
    this.inspectorEl.innerHTML = '';
    const sel = this.markers.find((m) => m.id === this.selectedId);
    if (!sel) {
      const hint = document.createElement('span');
      hint.className = 're-hint';
      hint.textContent =
        'Click timeline to place markers • Drag to move • Drag right edge of a Spin Hold to resize • Click ruler to scrub • Right-click to delete';
      this.inspectorEl.appendChild(hint);
      return;
    }

    const info = document.createElement('div');
    info.className = 're-group';
    const badge = document.createElement('span');
    badge.className = 're-group-label';
    badge.style.color = sel.kind === 'hold' ? '#ff94e8' : '#7ce8ff';
    badge.textContent =
      sel.kind === 'hold'
        ? `SELECTED: SPIN HOLD @ BEAT ${sel.beat.toFixed(2)}`
        : `SELECTED: TAP BEAT @ BEAT ${sel.beat.toFixed(2)}`;
    info.appendChild(badge);

    const controls = document.createElement('div');
    controls.className = 're-group';

    // Toggle Tap <-> Hold
    const toggleKindBtn = document.createElement('button');
    toggleKindBtn.type = 'button';
    toggleKindBtn.className = 're-btn';
    toggleKindBtn.textContent = sel.kind === 'hold' ? 'TO TAP' : 'TO SPIN HOLD';
    toggleKindBtn.addEventListener('click', () => {
      this.cb.playUiClick();
      if (sel.kind === 'hold') {
        sel.kind = 'tap';
        sel.flourish = 'glide';
        sel.durationBeats = undefined;
      } else {
        sel.kind = 'hold';
        sel.flourish = 'spin';
        sel.durationBeats = 1.5;
      }
      this.syncUi();
    });
    controls.appendChild(toggleKindBtn);

    if (sel.kind === 'tap') {
      const flourishes: BeatFlourishType[] = ['glide', 'leap', 'spin'];
      for (const fl of flourishes) {
        const fBtn = document.createElement('button');
        fBtn.type = 'button';
        fBtn.className = `re-btn${(sel.flourish ?? 'glide') === fl ? ' active' : ''}`;
        fBtn.textContent = fl.toUpperCase();
        fBtn.addEventListener('click', () => {
          this.cb.playUiClick();
          sel.flourish = fl;
          this.syncUi();
        });
        controls.appendChild(fBtn);
      }
    } else {
      const durMinus = document.createElement('button');
      durMinus.type = 'button';
      durMinus.className = 're-btn';
      durMinus.textContent = 'HOLD -0.25';
      durMinus.addEventListener('click', () => {
        this.cb.playUiClick();
        sel.durationBeats = Math.max(0.5, Math.round(((sel.durationBeats ?? 1.5) - 0.25) * 100) / 100);
        this.syncUi();
      });

      const durVal = document.createElement('span');
      durVal.style.fontWeight = '700';
      durVal.style.color = '#ffe794';
      durVal.textContent = `${(sel.durationBeats ?? 1.5).toFixed(2)} beats`;

      const durPlus = document.createElement('button');
      durPlus.type = 'button';
      durPlus.className = 're-btn';
      durPlus.textContent = 'HOLD +0.25';
      durPlus.addEventListener('click', () => {
        this.cb.playUiClick();
        sel.durationBeats = Math.min(4.0, Math.round(((sel.durationBeats ?? 1.5) + 0.25) * 100) / 100);
        this.syncUi();
      });

      controls.append(durMinus, durVal, durPlus);
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 're-btn danger';
    delBtn.textContent = 'DELETE';
    delBtn.addEventListener('click', () => this.deleteMarker(sel.id));
    controls.appendChild(delBtn);

    this.inspectorEl.append(info, controls);
  }

  private drawTimeline(): void {
    if (!this.track) return;
    const ctx = this.ctx;
    const w = this.canvas.clientWidth || 760;
    const h = CANVAS_H;
    const totalBeats = this.getTotalBeats();
    const beatsPerBar = this.track.customBeatPattern === 'classic_waltz' ? 3 : 4;

    // Background
    ctx.fillStyle = '#071429';
    ctx.fillRect(0, 0, w, h);

    // Top ruler band
    ctx.fillStyle = '#0d2244';
    ctx.fillRect(0, 0, w, RULER_H);

    // Lane backgrounds & subtle labels
    ctx.fillStyle = 'rgba(18, 46, 86, 0.34)';
    ctx.fillRect(0, RULER_H, w, 74); // Tap lane
    ctx.fillStyle = 'rgba(42, 18, 66, 0.26)';
    ctx.fillRect(0, RULER_H + 74, w, h - (RULER_H + 74)); // Hold lane

    ctx.strokeStyle = 'rgba(124, 232, 255, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, RULER_H);
    ctx.lineTo(w, RULER_H);
    ctx.moveTo(0, RULER_H + 74);
    ctx.lineTo(w, RULER_H + 74);
    ctx.stroke();

    // Waveform preview (for uploaded audio)
    if (this.waveformPeaks) {
      const peaks = this.waveformPeaks;
      const trackWidth = totalBeats * this.pxPerBeat;
      const midY = RULER_H + (h - RULER_H) * 0.5;
      ctx.fillStyle = 'rgba(124, 232, 255, 0.14)';
      const stepW = trackWidth / peaks.length;
      for (let i = 0; i < peaks.length; i++) {
        const amp = peaks[i] * 56;
        const bx = LEFT_PAD + i * stepW;
        ctx.fillRect(bx, midY - amp, Math.max(1, stepW - 0.5), amp * 2);
      }
    }

    // Beat & subdivision gridlines
    const subStep = 1 / this.snap;
    for (let b = 0; b <= totalBeats; b += subStep) {
      const bx = this.beatToX(b);
      const isWhole = Math.abs(b - Math.round(b)) < 0.001;
      const isBar = isWhole && Math.round(b) % beatsPerBar === 0;

      ctx.beginPath();
      ctx.moveTo(bx, isBar ? 0 : RULER_H);
      ctx.lineTo(bx, h);
      if (isBar) {
        ctx.strokeStyle = 'rgba(255, 217, 125, 0.38)';
        ctx.lineWidth = 1.5;
      } else if (isWhole) {
        ctx.strokeStyle = 'rgba(124, 232, 255, 0.2)';
        ctx.lineWidth = 1;
      } else {
        ctx.strokeStyle = 'rgba(124, 232, 255, 0.08)';
        ctx.lineWidth = 1;
      }
      ctx.stroke();

      if (isWhole) {
        const beatNum = Math.round(b);
        if (isBar || this.pxPerBeat >= 44) {
          ctx.fillStyle = isBar ? '#ffe794' : '#89bee3';
          ctx.font = isBar ? 'bold 11px "Varela Round", sans-serif' : '10px "Varela Round", sans-serif';
          ctx.fillText(`${beatNum}`, bx + 4, 19);
        }
      }
    }

    // Lane corner watermark labels (positioned near scroll left so always legible)
    const labelX = Math.max(8, this.scrollWrap.scrollLeft + 8);
    ctx.fillStyle = 'rgba(146, 224, 255, 0.65)';
    ctx.font = 'bold 10px "Varela Round", sans-serif';
    ctx.fillText('TAP BEATS', labelX, RULER_H + 15);
    ctx.fillStyle = 'rgba(255, 168, 238, 0.65)';
    ctx.fillText('SPIN / JUMP HOLDS', labelX, RULER_H + 89);

    // Draw markers
    for (const m of this.markers) {
      const isSel = m.id === this.selectedId;
      if (m.kind === 'hold') {
        const x0 = this.beatToX(m.beat);
        const dur = m.durationBeats ?? 1.5;
        const x1 = this.beatToX(m.beat + dur);
        const barW = Math.max(20, x1 - x0);
        const barY = RULER_H + 98;
        const barH = 38;

        const grad = ctx.createLinearGradient(x0, barY, x0 + barW, barY);
        grad.addColorStop(0, '#ff6fe2');
        grad.addColorStop(1, '#ffd97d');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x0, barY, barW, barH, 10);
        ctx.fill();

        ctx.strokeStyle = isSel ? '#ffffff' : 'rgba(255, 255, 255, 0.55)';
        ctx.lineWidth = isSel ? 2.8 : 1.4;
        ctx.stroke();

        // Right resize handle grip
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.roundRect(x0 + barW - 8, barY + 6, 5, barH - 12, 2);
        ctx.fill();

        // Label inside hold bar
        if (barW >= 46) {
          ctx.fillStyle = '#190826';
          ctx.font = 'bold 11px "Varela Round", sans-serif';
          ctx.fillText(`SPIN ${dur.toFixed(1)}b`, x0 + 8, barY + 23);
        }
      } else {
        const mx = this.beatToX(m.beat);
        const my = RULER_H + 40;
        const r = isSel ? 13 : 11;
        const col =
          m.flourish === 'leap'
            ? '#ffe484'
            : m.flourish === 'spin'
            ? '#ff94e8'
            : '#6ee8ff';

        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = col;
        ctx.fillRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
        ctx.strokeStyle = isSel ? '#ffffff' : '#0b2242';
        ctx.lineWidth = isSel ? 2.6 : 1.6;
        ctx.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44);
        ctx.restore();
      }
    }

    // Playhead line + handle triangle
    const playBeat = this.secToBeat(this.playheadSec);
    const px = this.beatToX(playBeat);
    ctx.strokeStyle = '#5cf2c8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, h);
    ctx.stroke();

    ctx.fillStyle = '#5cf2c8';
    ctx.beginPath();
    ctx.moveTo(px - 7, 0);
    ctx.lineTo(px + 7, 0);
    ctx.lineTo(px, 11);
    ctx.closePath();
    ctx.fill();
  }
}
