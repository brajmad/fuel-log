export interface PaperTexture {
  id: string;
  name: string;
  description: string;
  dataUri: string;
  isCustom?: boolean;
}

// 8 Real Photographic Textured Paper JPEGs stored in the project (/public/assets/textures/)
export const DEFAULT_PAPER_TEXTURES: PaperTexture[] = [
  {
    id: 'aged-parchment',
    name: '1. Aged BPCL Thermal Paper (JPEG)',
    description: 'Warm ivory tone with natural thermal paper creases and subtle aging',
    dataUri: '/assets/textures/aged_station_paper.jpg',
    isCustom: false,
  },
  {
    id: 'crumpled-photo',
    name: '2. Multi-Faceted Crumpled Paper (JPEG)',
    description: 'Authentic 3D photographic paper folds with natural shadow valleys',
    dataUri: '/assets/textures/crumpled_thermal_paper.jpg',
    isCustom: false,
  },
  {
    id: 'vertical-crease',
    name: '3. Wallet Spine Vertical Crease (JPEG)',
    description: 'Center lengthwise wallet fold down middle with soft crease ridge',
    dataUri: '/assets/textures/wallet_spine_crease.jpg',
    isCustom: false,
  },
  {
    id: 'quadrant-fold',
    name: '4. Quadrant Cross Fold (4 Panels JPEG)',
    description: 'Cross-folded pocket receipt texture with 4-quadrant crease relief',
    dataUri: '/assets/textures/quadrant_cross_fold.jpg',
    isCustom: false,
  },
  {
    id: 'speckled-fiber',
    name: '5. Speckled Cardstock Tooth (JPEG)',
    description: 'Fine tactile paper fibers and subtle crumpled surface relief',
    dataUri: '/assets/textures/speckled_fiber_pulp.jpg',
    isCustom: false,
  },
  {
    id: 'deep-wrinkles',
    name: '6. Heavily Crushed & Rumpled (JPEG)',
    description: 'Dense photographic crinkles and multi-faceted paper creases',
    dataUri: '/assets/textures/heavily_crushed_wrinkles.jpg',
    isCustom: false,
  },
  {
    id: 'six-fold-grid',
    name: '7. Six-Panel Purse Fold Grid (JPEG)',
    description: 'Two horizontal folds across genuine crumpled receipt paper',
    dataUri: '/assets/textures/six_panel_purse_grid.jpg',
    isCustom: false,
  },
  {
    id: 'clean-thermal',
    name: '8. Fresh POS Register Roll (JPEG)',
    description: 'Lightly handled 80mm thermal paper roll with natural matte texture',
    dataUri: '/assets/textures/clean_thermal_roll.jpg',
    isCustom: false,
  },
];

export const ROTATION_ANGLES = [0, 90, 180, 270] as const;
export type RotationAngle = (typeof ROTATION_ANGLES)[number];

export function getRandomTextureId(textures: PaperTexture[]): string | undefined {
  if (!textures || !textures.length) return undefined;
  const idx = Math.floor(Math.random() * textures.length);
  return textures[idx].id;
}

export function getRandomRotation(): RotationAngle {
  const angles: RotationAngle[] = [0, 90, 180, 270];
  const idx = Math.floor(Math.random() * angles.length);
  return angles[idx];
}
