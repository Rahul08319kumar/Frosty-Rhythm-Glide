import { ytPlayables } from '../ytPlayables';

export type OutfitId =
  | 'classic_frost'
  | 'rose_quartz'
  | 'midnight_aurora'
  | 'golden_starlight'
  | 'diamond_prism';

export interface OutfitMilestone {
  type: 'default' | 'tracks_completed' | 'max_combo' | 'total_score';
  target: number;
  label: string;
}

export interface OutfitDefinition {
  id: OutfitId;
  name: string;
  tagline: string;
  swatchPrimary: number;
  swatchSecondary: number;
  swatchHex: string;
  spriteTint: number;
  shimmerPrimary: number;
  shimmerSecondary: number;
  trailColor: number;
  trailAccentColor: number;
  crystalColors: number[];
  auraColor: number;
  prismCycle?: boolean;
  milestone: OutfitMilestone;
}

export interface OutfitProgressMetrics {
  totalScore: number;
  tracksCompleted: number;
  bestMaxCombo: number;
}

export const DEFAULT_OUTFIT_ID: OutfitId = 'classic_frost';

export const OUTFITS: OutfitDefinition[] = [
  {
    id: 'classic_frost',
    name: 'Classic Frost',
    tagline: 'Glacier blue & silver shimmer',
    swatchPrimary: 0x6fd8ff,
    swatchSecondary: 0xeafbff,
    swatchHex: '#6fd8ff',
    spriteTint: 0xffffff,
    shimmerPrimary: 0x8ae8ff,
    shimmerSecondary: 0xffffff,
    trailColor: 0xcaf6ff,
    trailAccentColor: 0xffd97d,
    crystalColors: [0x6cd8ff, 0xb8f2ff, 0xffffff],
    auraColor: 0x7ce8ff,
    milestone: {
      type: 'default',
      target: 0,
      label: 'Unlocked',
    },
  },
  {
    id: 'rose_quartz',
    name: 'Rose Quartz',
    tagline: 'Blush petal & pearl sparkle',
    swatchPrimary: 0xff8ec4,
    swatchSecondary: 0xffe3f1,
    swatchHex: '#ff8ec4',
    spriteTint: 0xffc4df,
    shimmerPrimary: 0xff85c2,
    shimmerSecondary: 0xfff0f7,
    trailColor: 0xffb8dc,
    trailAccentColor: 0xffe49e,
    crystalColors: [0xff85c0, 0xffd1e8, 0xffffff],
    auraColor: 0xff99cc,
    milestone: {
      type: 'default',
      target: 0,
      label: 'Unlocked',
    },
  },
  {
    id: 'midnight_aurora',
    name: 'Midnight Aurora',
    tagline: 'Amethyst velvet & northern teal',
    swatchPrimary: 0x9f85ff,
    swatchSecondary: 0x5cf2c8,
    swatchHex: '#5cf2c8',
    spriteTint: 0xb9a6ff,
    shimmerPrimary: 0x5cf2c8,
    shimmerSecondary: 0xc8a4ff,
    trailColor: 0x7ef2d4,
    trailAccentColor: 0xc49eff,
    crystalColors: [0x5cf2c8, 0xb894ff, 0x80e8ff],
    auraColor: 0x72f0cf,
    milestone: {
      type: 'tracks_completed',
      target: 1,
      label: 'Complete 1 routine',
    },
  },
  {
    id: 'golden_starlight',
    name: 'Golden Starlight',
    tagline: 'Champagne gold & sunburst trim',
    swatchPrimary: 0xffd24d,
    swatchSecondary: 0xfff5cc,
    swatchHex: '#ffd24d',
    spriteTint: 0xffe194,
    shimmerPrimary: 0xffd15c,
    shimmerSecondary: 0xfff8db,
    trailColor: 0xffe082,
    trailAccentColor: 0xffffff,
    crystalColors: [0xffd24d, 0xfff0a8, 0xffffff],
    auraColor: 0xffd966,
    milestone: {
      type: 'max_combo',
      target: 10,
      label: 'Reach 10+ combo',
    },
  },
  {
    id: 'diamond_prism',
    name: 'Diamond Prism',
    tagline: 'Iridescent crystal rainbow sheen',
    swatchPrimary: 0xb8f4ff,
    swatchSecondary: 0xffb8f0,
    swatchHex: '#e3ccff',
    spriteTint: 0xf4edff,
    shimmerPrimary: 0x9ef4ff,
    shimmerSecondary: 0xffa8f0,
    trailColor: 0xd6f4ff,
    trailAccentColor: 0xffb8f0,
    crystalColors: [0x7ef4ff, 0xffa3e8, 0xffe680, 0xc2a8ff],
    auraColor: 0xc7f0ff,
    prismCycle: true,
    milestone: {
      type: 'total_score',
      target: 5000,
      label: '5,000 total score',
    },
  },
];

export function getOutfitById(id: string): OutfitDefinition {
  return OUTFITS.find((o) => o.id === id) ?? OUTFITS[0];
}

export function isOutfitMilestoneMet(
  outfit: OutfitDefinition,
  metrics: OutfitProgressMetrics,
  adUnlockedIds: readonly string[] = []
): boolean {
  if (adUnlockedIds.includes(outfit.id)) {
    return true;
  }
  switch (outfit.milestone.type) {
    case 'default':
      return true;
    case 'tracks_completed':
      return metrics.tracksCompleted >= outfit.milestone.target;
    case 'max_combo':
      return metrics.bestMaxCombo >= outfit.milestone.target;
    case 'total_score':
      return metrics.totalScore >= outfit.milestone.target;
  }
}

export function computeUnlockedOutfits(
  existing: OutfitId[],
  metrics: OutfitProgressMetrics,
  adUnlockedIds: readonly string[] = []
): OutfitId[] {
  const unlocked = new Set<OutfitId>(existing);
  for (const outfit of OUTFITS) {
    if (isOutfitMilestoneMet(outfit, metrics, adUnlockedIds)) {
      unlocked.add(outfit.id);
    }
  }
  return OUTFITS.map((o) => o.id).filter((id) => unlocked.has(id));
}

export function formatOutfitUnlockProgress(
  outfit: OutfitDefinition,
  metrics: OutfitProgressMetrics
): string {
  switch (outfit.milestone.type) {
    case 'default':
      return 'Unlocked';
    case 'tracks_completed':
      return outfit.milestone.label;
    case 'max_combo':
      return `${outfit.milestone.label} (${ytPlayables.formatNumber(Math.min(metrics.bestMaxCombo, outfit.milestone.target))}/${ytPlayables.formatNumber(outfit.milestone.target)})`;
    case 'total_score':
      return `${outfit.milestone.label} (${ytPlayables.formatNumber(Math.min(metrics.totalScore, outfit.milestone.target))}/${ytPlayables.formatNumber(outfit.milestone.target)})`;
  }
}
