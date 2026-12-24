import { isCoarsePointer } from '../platform';
import type { PhotoFilterPreset, PhotoModeSettings } from '../types';

export interface PhotoFilterDefinition {
  id: PhotoFilterPreset;
  label: string;
  cssFilter: string;
  keyTint?: number;
  rimTint?: number;
  tintBlend?: number;
}

export const PHOTO_FILTER_PRESETS: PhotoFilterDefinition[] = [
  {
    id: 'crisp_ice',
    label: 'Winter Crisp',
    cssFilter: 'contrast(1.04) saturate(1.06)',
    keyTint: 0xebf8ff,
    rimTint: 0x86e8ff,
    tintBlend: 0.25,
  },
  {
    id: 'golden_hour',
    label: 'Golden Hour',
    cssFilter: 'sepia(0.24) saturate(1.30) contrast(1.07) brightness(1.04)',
    keyTint: 0xffc67c,
    rimTint: 0xff98b4,
    tintBlend: 0.65,
  },
  {
    id: 'aurora_neon',
    label: 'Aurora Neon',
    cssFilter: 'saturate(1.48) contrast(1.16) brightness(1.02) hue-rotate(-10deg)',
    keyTint: 0x7ef8ff,
    rimTint: 0xe672ff,
    tintBlend: 0.68,
  },
  {
    id: 'aurora_noir',
    label: 'Classic Noir',
    cssFilter: 'grayscale(0.92) contrast(1.38) brightness(0.96)',
    keyTint: 0xe4f0ff,
    rimTint: 0xa6e6ff,
    tintBlend: 0.45,
  },
  {
    id: 'pastel_dream',
    label: 'Pastel Dream',
    cssFilter: 'saturate(1.24) brightness(1.08) contrast(0.94) hue-rotate(-14deg)',
    keyTint: 0xffdaf4,
    rimTint: 0xb6e8ff,
    tintBlend: 0.58,
  },
  {
    id: 'frost_film',
    label: 'Frost Film',
    cssFilter: 'contrast(1.16) saturate(1.14) hue-rotate(8deg) brightness(1.01)',
    keyTint: 0xc2f4ff,
    rimTint: 0xffe49c,
    tintBlend: 0.45,
  },
];

export function getPhotoFilterById(id: PhotoFilterPreset): PhotoFilterDefinition {
  return PHOTO_FILTER_PRESETS.find((p) => p.id === id) ?? PHOTO_FILTER_PRESETS[0];
}

export interface PhotoModeCallbacks {
  onSettingsChange: (settings: PhotoModeSettings) => void;
  onCaptureSnapshot: () => void;
  onResetView: () => void;
  onToggleUiHidden: (hidden: boolean) => void;
  onResume: () => void;
}

const PHOTO_STYLE_ID = 'frg3d-photo-mode-styles';

export class PhotoModeOverlay {
  private cb: PhotoModeCallbacks;
  private root: HTMLDivElement;
  private vignetteEl: HTMLDivElement;
  private dock: HTMLDivElement;
  private showUiPill: HTMLButtonElement;
  private flashEl: HTMLDivElement;
  private statusToast: HTMLDivElement;

  private presetButtons = new Map<PhotoFilterPreset, HTMLButtonElement>();
  private exposureSlider!: HTMLInputElement;
  private exposureVal!: HTMLSpanElement;
  private keySlider!: HTMLInputElement;
  private keyVal!: HTMLSpanElement;
  private rimSlider!: HTMLInputElement;
  private rimVal!: HTMLSpanElement;
  private spotSlider!: HTMLInputElement;
  private spotVal!: HTMLSpanElement;
  private bloomSlider!: HTMLInputElement;
  private bloomVal!: HTMLSpanElement;
  private vignetteSlider!: HTMLInputElement;
  private vignetteVal!: HTMLSpanElement;
  private fovSlider!: HTMLInputElement;
  private fovVal!: HTMLSpanElement;

  private isOpen = false;
  private uiHidden = false;
  private settings: PhotoModeSettings = {
    filter: 'crisp_ice',
    exposure: 1.14,
    keyLight: 1.9,
    rimLight: 1.5,
    spotlight: 44,
    bloom: 0.16,
    vignette: 0.24,
    fov: 46,
  };

  constructor(callbacks: PhotoModeCallbacks) {
    this.cb = callbacks;
    this.ensureStyles();

    this.root = document.createElement('div');
    this.root.className = 'frg-photo-root';
    document.body.appendChild(this.root);

    this.vignetteEl = document.createElement('div');
    this.vignetteEl.className = 'frg-photo-vignette';
    this.root.appendChild(this.vignetteEl);

    this.flashEl = document.createElement('div');
    this.flashEl.className = 'frg-photo-flash';
    this.root.appendChild(this.flashEl);

    this.statusToast = document.createElement('div');
    this.statusToast.className = 'frg-photo-toast';
    this.statusToast.textContent = 'SNAPSHOT SAVED!';
    this.root.appendChild(this.statusToast);

    this.showUiPill = document.createElement('button');
    this.showUiPill.type = 'button';
    this.showUiPill.className = 'frg-photo-show-pill';
    this.showUiPill.textContent = isCoarsePointer() ? 'SHOW UI' : 'SHOW UI (H)';
    this.showUiPill.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.showUiPill.addEventListener('click', () => this.setUiHidden(false));
    this.root.appendChild(this.showUiPill);

    this.dock = document.createElement('div');
    this.dock.className = 'frg-photo-dock';
    this.dock.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.dock.addEventListener('wheel', (e) => e.stopPropagation());
    this.buildDockContent();
    this.root.appendChild(this.dock);
  }

  private ensureStyles(): void {
    if (document.getElementById(PHOTO_STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = PHOTO_STYLE_ID;
    style.textContent = `
      .frg-photo-root {
        position: fixed;
        inset: 0;
        z-index: 48;
        pointer-events: none;
        display: none;
        font-family: 'Varela Round', sans-serif;
        color: #eef8ff;
      }
      .frg-photo-root.visible {
        display: block;
      }
      .frg-photo-vignette {
        position: fixed;
        inset: 0;
        pointer-events: none;
        background: radial-gradient(circle at 50% 50%, rgba(0, 6, 18, 0) 44%, rgba(2, 8, 22, 0.88) 100%);
        opacity: 0.24;
      }
      .frg-photo-flash {
        position: fixed;
        inset: 0;
        background: #ffffff;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.34s ease-out;
      }
      .frg-photo-flash.active {
        opacity: 0.85;
        transition: none;
      }
      .frg-photo-toast {
        position: fixed;
        top: max(18px, env(safe-area-inset-top));
        left: 50%;
        transform: translate(-50%, -18px);
        padding: 7px 18px;
        border-radius: 999px;
        background: rgba(8, 26, 54, 0.92);
        border: 1.5px solid #ffe484;
        color: #ffe996;
        font-family: 'Lilita One', sans-serif;
        font-size: 14px;
        letter-spacing: 1px;
        opacity: 0;
        pointer-events: none;
        transition: opacity 0.24s ease, transform 0.24s ease;
        box-shadow: 0 8px 24px rgba(0, 10, 28, 0.65);
      }
      .frg-photo-toast.show {
        opacity: 1;
        transform: translate(-50%, 0);
      }
      .frg-photo-show-pill {
        position: fixed;
        bottom: max(16px, env(safe-area-inset-bottom));
        right: max(16px, env(safe-area-inset-right));
        min-height: 44px;
        padding: 0 16px;
        border-radius: 999px;
        border: 1.5px solid rgba(138, 234, 255, 0.72);
        background: rgba(8, 22, 46, 0.78);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        color: #eef8ff;
        font-family: 'Lilita One', sans-serif;
        font-size: 13px;
        letter-spacing: 0.8px;
        cursor: pointer;
        pointer-events: auto;
        display: none;
      }
      .frg-photo-show-pill.visible {
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .frg-photo-dock {
        position: fixed;
        top: max(16px, env(safe-area-inset-top));
        right: max(16px, env(safe-area-inset-right));
        width: min(306px, calc(100vw - 28px));
        max-height: calc(100dvh - 32px);
        overflow-y: auto;
        padding: 14px 16px 15px;
        border-radius: 20px;
        background: linear-gradient(180deg, rgba(8, 24, 52, 0.86) 0%, rgba(5, 16, 36, 0.92) 100%);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        border: 1.8px solid rgba(128, 228, 255, 0.62);
        box-shadow: 0 18px 44px rgba(0, 8, 24, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.22);
        pointer-events: auto;
        display: flex;
        flex-direction: column;
        gap: 11px;
      }
      .frg-photo-dock.hidden {
        display: none;
      }
      .frg-photo-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .frg-photo-title {
        font-family: 'Lilita One', sans-serif;
        font-size: 20px;
        letter-spacing: 1px;
        color: #ffffff;
        text-shadow: 0 2px 6px rgba(4, 16, 36, 0.85);
      }
      .frg-photo-badge {
        font-size: 10px;
        font-weight: 700;
        letter-spacing: 1.1px;
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(124, 232, 255, 0.16);
        border: 1px solid rgba(124, 232, 255, 0.55);
        color: #9eeaff;
      }
      .frg-photo-hint {
        font-size: 11px;
        color: #a4d4f2;
        line-height: 1.3;
      }
      .frg-photo-section-lbl {
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 1.2px;
        color: #8fd8ff;
        text-transform: uppercase;
        margin-bottom: 4px;
      }
      .frg-photo-presets {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }
      .frg-photo-preset-btn {
        min-height: 34px;
        padding: 4px 10px;
        border-radius: 999px;
        border: 1.4px solid rgba(102, 192, 245, 0.42);
        background: rgba(10, 28, 56, 0.85);
        color: #c8ebff;
        font-family: 'Varela Round', sans-serif;
        font-size: 11.5px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.12s ease;
      }
      .frg-photo-preset-btn:hover {
        border-color: #9cecff;
        color: #ffffff;
      }
      .frg-photo-preset-btn.active {
        background: linear-gradient(135deg, #2162b0 0%, #15407a 100%);
        border-color: #ffe285;
        color: #fff2b2;
        box-shadow: 0 0 12px rgba(255, 224, 130, 0.32);
      }
      .frg-photo-sliders {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .frg-photo-slider-row {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .frg-photo-slider-head {
        display: flex;
        justify-content: space-between;
        font-size: 11.5px;
        font-weight: 700;
        color: #d6f1ff;
      }
      .frg-photo-slider-val {
        color: #ffe484;
        font-variant-numeric: tabular-nums;
      }
      .frg-photo-range {
        width: 100%;
        height: 6px;
        accent-color: #7ee8ff;
        cursor: pointer;
      }
      .frg-photo-actions {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 7px;
        margin-top: 2px;
      }
      .frg-photo-btn {
        min-height: 40px;
        padding: 6px 10px;
        border-radius: 12px;
        border: 1.5px solid rgba(124, 220, 255, 0.62);
        background: rgba(14, 40, 78, 0.9);
        color: #eef8ff;
        font-family: 'Lilita One', sans-serif;
        font-size: 13px;
        letter-spacing: 0.6px;
        cursor: pointer;
        transition: transform 0.12s ease, background 0.12s ease, border-color 0.12s ease;
      }
      .frg-photo-btn:hover {
        background: rgba(24, 62, 114, 0.98);
        border-color: #ffe484;
        transform: translateY(-1px);
      }
      .frg-photo-btn.primary {
        grid-column: span 2;
        min-height: 44px;
        border: 2px solid #ffffff;
        background: linear-gradient(180deg, #ffe98a 0%, #ffd24d 100%);
        color: #0b2242;
        font-size: 15px;
        letter-spacing: 0.9px;
      }
      .frg-photo-btn.resume {
        grid-column: span 2;
        border-color: rgba(114, 245, 208, 0.72);
        background: rgba(12, 58, 72, 0.9);
        color: #b4ffea;
      }
      @media (max-width: 680px), (max-height: 500px) {
        .frg-photo-dock {
          top: auto;
          bottom: max(10px, env(safe-area-inset-bottom));
          left: 50%;
          right: auto;
          transform: translateX(-50%);
          width: min(94vw, 440px);
          max-height: 44dvh;
          padding: 10px 12px 12px;
          gap: 8px;
        }
        .frg-photo-title {
          font-size: 16px;
        }
        .frg-photo-btn {
          min-height: 42px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  private buildDockContent(): void {
    const header = document.createElement('div');
    header.className = 'frg-photo-header';
    const title = document.createElement('div');
    title.className = 'frg-photo-title';
    title.textContent = 'FROZEN PHOTO MODE';
    const badge = document.createElement('span');
    badge.className = 'frg-photo-badge';
    badge.textContent = 'PAUSED';
    header.append(title, badge);

    const hint = document.createElement('div');
    hint.className = 'frg-photo-hint';
    hint.textContent = isCoarsePointer()
      ? 'Drag to orbit • Pinch to zoom • Two-finger pan'
      : 'Drag to orbit • Scroll to zoom • Right-drag to pan';

    // Aesthetic Filter Presets
    const presetWrap = document.createElement('div');
    const presetLbl = document.createElement('div');
    presetLbl.className = 'frg-photo-section-lbl';
    presetLbl.textContent = 'Aesthetic Filter';
    const presetGrid = document.createElement('div');
    presetGrid.className = 'frg-photo-presets';

    for (const preset of PHOTO_FILTER_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'frg-photo-preset-btn';
      btn.textContent = preset.label;
      btn.addEventListener('click', () => {
        this.settings.filter = preset.id;
        this.syncControlsFromSettings();
        this.cb.onSettingsChange({ ...this.settings });
      });
      this.presetButtons.set(preset.id, btn);
      presetGrid.appendChild(btn);
    }
    presetWrap.append(presetLbl, presetGrid);

    // Lighting & Camera Sliders
    const sliderWrap = document.createElement('div');
    const sliderLbl = document.createElement('div');
    sliderLbl.className = 'frg-photo-section-lbl';
    sliderLbl.textContent = 'Lighting & Lens';
    const sliders = document.createElement('div');
    sliders.className = 'frg-photo-sliders';

    const makeSlider = (
      label: string,
      min: number,
      max: number,
      step: number,
      onInput: (val: number) => void
    ): { input: HTMLInputElement; valEl: HTMLSpanElement } => {
      const row = document.createElement('div');
      row.className = 'frg-photo-slider-row';
      const head = document.createElement('div');
      head.className = 'frg-photo-slider-head';
      const lbl = document.createElement('span');
      lbl.textContent = label;
      const valEl = document.createElement('span');
      valEl.className = 'frg-photo-slider-val';
      head.append(lbl, valEl);

      const input = document.createElement('input');
      input.type = 'range';
      input.className = 'frg-photo-range';
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.addEventListener('input', () => {
        onInput(parseFloat(input.value));
        this.cb.onSettingsChange({ ...this.settings });
      });
      row.append(head, input);
      sliders.appendChild(row);
      return { input, valEl };
    };

    const exp = makeSlider('Exposure', 0.6, 1.75, 0.02, (v) => {
      this.settings.exposure = v;
      this.exposureVal.textContent = v.toFixed(2);
    });
    this.exposureSlider = exp.input;
    this.exposureVal = exp.valEl;

    const key = makeSlider('Key Light', 0.2, 3.4, 0.05, (v) => {
      this.settings.keyLight = v;
      this.keyVal.textContent = v.toFixed(2);
    });
    this.keySlider = key.input;
    this.keyVal = key.valEl;

    const rim = makeSlider('Rim Glow', 0.0, 3.6, 0.05, (v) => {
      this.settings.rimLight = v;
      this.rimVal.textContent = v.toFixed(2);
    });
    this.rimSlider = rim.input;
    this.rimVal = rim.valEl;

    const spot = makeSlider('Spotlight', 0, 110, 2, (v) => {
      this.settings.spotlight = v;
      this.spotVal.textContent = `${Math.round(v)}`;
    });
    this.spotSlider = spot.input;
    this.spotVal = spot.valEl;

    const bloom = makeSlider('Ice Bloom', 0.0, 0.6, 0.02, (v) => {
      this.settings.bloom = v;
      this.bloomVal.textContent = v.toFixed(2);
    });
    this.bloomSlider = bloom.input;
    this.bloomVal = bloom.valEl;

    const vig = makeSlider('Vignette', 0.0, 0.85, 0.02, (v) => {
      this.settings.vignette = v;
      this.vignetteVal.textContent = `${Math.round(v * 100)}%`;
      this.vignetteEl.style.opacity = String(v);
    });
    this.vignetteSlider = vig.input;
    this.vignetteVal = vig.valEl;

    const fov = makeSlider('Lens FOV', 26, 68, 1, (v) => {
      this.settings.fov = v;
      this.fovVal.textContent = `${Math.round(v)}°`;
    });
    this.fovSlider = fov.input;
    this.fovVal = fov.valEl;

    sliderWrap.append(sliderLbl, sliders);

    // Actions
    const actions = document.createElement('div');
    actions.className = 'frg-photo-actions';

    const snapBtn = document.createElement('button');
    snapBtn.type = 'button';
    snapBtn.className = 'frg-photo-btn primary';
    snapBtn.textContent = 'CAPTURE SNAPSHOT';
    snapBtn.addEventListener('click', () => this.cb.onCaptureSnapshot());

    const hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.className = 'frg-photo-btn';
    hideBtn.textContent = isCoarsePointer() ? 'HIDE UI' : 'HIDE UI (H)';
    hideBtn.addEventListener('click', () => this.setUiHidden(true));

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'frg-photo-btn';
    resetBtn.textContent = 'RESET VIEW';
    resetBtn.addEventListener('click', () => this.cb.onResetView());

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'frg-photo-btn resume';
    resumeBtn.textContent = isCoarsePointer() ? 'RESUME ROUTINE' : 'RESUME ROUTINE (P)';
    resumeBtn.addEventListener('click', () => this.cb.onResume());

    actions.append(snapBtn, hideBtn, resetBtn, resumeBtn);
    this.dock.append(header, hint, presetWrap, sliderWrap, actions);
  }

  public open(initialSettings: PhotoModeSettings): void {
    this.isOpen = true;
    this.uiHidden = false;
    this.settings = { ...initialSettings };
    this.syncControlsFromSettings();
    this.root.classList.add('visible');
    this.dock.classList.remove('hidden');
    this.showUiPill.classList.remove('visible');
  }

  public close(): void {
    this.isOpen = false;
    this.uiHidden = false;
    this.root.classList.remove('visible');
    this.dock.classList.remove('hidden');
    this.showUiPill.classList.remove('visible');
  }

  public updateSettings(next: PhotoModeSettings): void {
    this.settings = { ...next };
    this.syncControlsFromSettings();
  }

  public setUiHidden(hidden: boolean): void {
    if (!this.isOpen) return;
    this.uiHidden = hidden;
    this.dock.classList.toggle('hidden', hidden);
    this.showUiPill.classList.toggle('visible', hidden);
    this.cb.onToggleUiHidden(hidden);
  }

  public isUiHidden(): boolean {
    return this.uiHidden;
  }

  public triggerFlashFeedback(): void {
    this.flashEl.classList.add('active');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        this.flashEl.classList.remove('active');
      });
    });

    this.statusToast.classList.add('show');
    window.setTimeout(() => {
      this.statusToast.classList.remove('show');
    }, 1500);
  }

  private syncControlsFromSettings(): void {
    for (const [id, btn] of this.presetButtons.entries()) {
      btn.classList.toggle('active', id === this.settings.filter);
    }
    this.exposureSlider.value = String(this.settings.exposure);
    this.exposureVal.textContent = this.settings.exposure.toFixed(2);
    this.keySlider.value = String(this.settings.keyLight);
    this.keyVal.textContent = this.settings.keyLight.toFixed(2);
    this.rimSlider.value = String(this.settings.rimLight);
    this.rimVal.textContent = this.settings.rimLight.toFixed(2);
    this.spotSlider.value = String(Math.round(this.settings.spotlight));
    this.spotVal.textContent = `${Math.round(this.settings.spotlight)}`;
    this.bloomSlider.value = String(this.settings.bloom);
    this.bloomVal.textContent = this.settings.bloom.toFixed(2);
    this.vignetteSlider.value = String(this.settings.vignette);
    this.vignetteVal.textContent = `${Math.round(this.settings.vignette * 100)}%`;
    this.vignetteEl.style.opacity = String(this.settings.vignette);
    this.fovSlider.value = String(Math.round(this.settings.fov));
    this.fovVal.textContent = `${Math.round(this.settings.fov)}°`;
  }

  public destroy(): void {
    this.root.remove();
  }
}
