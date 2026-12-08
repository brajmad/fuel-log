/**
 * High-Fidelity Photographic Paper Texture Generator
 * Generates genuine photorealistic paper textures
 * with authentic subtle 3D creases, fold ridges, paper pulp fibers,
 * and natural matte ambient lighting for 80mm thermal POS receipts.
 * 100% matte paper finish: No dark plastic gloss, no black backgrounds.
 */

export interface PhotographicTexture {
  id: string;
  name: string;
  style: string;
  dataUri: string;
}

// Helper to encode SVG into a clean data URI
function toSvgDataUri(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

/**
 * Creates high-fidelity SVG textures with real paper lighting, creases,
 * fibers, and leuco-dye reactive paper teeth.
 */
export function generateSvgPaperTexture(
  type:
    | 'aged-parchment'
    | 'speckled-fiber'
    | 'crumpled-photo'
    | 'deep-wrinkles'
    | 'vertical-crease'
    | 'quadrant-fold'
    | 'six-fold-grid'
    | 'clean-thermal'
): string {
  const width = 600;
  const height = 960;

  // Base paper tones (Warm off-white / ivory physical thermal paper, matte finish)
  let bgColor = '#FAF8F5'; // Clean 80mm register thermal roll
  if (type === 'aged-parchment') bgColor = '#F5EFE4';
  else if (type === 'clean-thermal') bgColor = '#FAF8F5';
  else if (type === 'speckled-fiber') bgColor = '#F6F3EC';
  else if (type === 'crumpled-photo') bgColor = '#F8F6F1';
  else if (type === 'deep-wrinkles') bgColor = '#F5F2EB';
  else if (type === 'vertical-crease') bgColor = '#F9F7F2';
  else if (type === 'quadrant-fold') bgColor = '#F8F5EF';
  else if (type === 'six-fold-grid') bgColor = '#F7F4ED';

  let creaseElements = '';
  let specialLayers = '';

  if (type === 'vertical-crease') {
    // Single authentic vertical fold spine (receipt kept folded lengthwise in wallet)
    creaseElements = `
      <!-- Soft wide valley shading along vertical fold -->
      <path d="M 296 0 Q 299 480 295 960" stroke="rgba(55,45,35,0.08)" stroke-width="5" fill="none" />
      <path d="M 295 0 Q 298 480 294 960" stroke="rgba(55,45,35,0.04)" stroke-width="16" fill="none" />
      <!-- Subtle ridge highlight catching overhead light -->
      <path d="M 300 0 Q 303 480 299 960" stroke="rgba(255,255,255,0.70)" stroke-width="2" fill="none" />
    `;
  } else if (type === 'quadrant-fold') {
    // 4-Quadrant cross fold (folded twice in pocket)
    creaseElements = `
      <!-- Vertical fold -->
      <path d="M 296 0 Q 299 480 295 960" stroke="rgba(55,45,35,0.08)" stroke-width="4.5" fill="none" />
      <path d="M 295 0 Q 298 480 294 960" stroke="rgba(55,45,35,0.035)" stroke-width="14" fill="none" />
      <path d="M 300 0 Q 303 480 299 960" stroke="rgba(255,255,255,0.65)" stroke-width="2" fill="none" />
      <!-- Horizontal fold -->
      <path d="M 0 478 Q 300 473 600 480" stroke="rgba(55,45,35,0.085)" stroke-width="4.5" fill="none" />
      <path d="M 0 477 Q 300 472 600 479" stroke="rgba(55,45,35,0.04)" stroke-width="14" fill="none" />
      <path d="M 0 482 Q 300 477 600 484" stroke="rgba(255,255,255,0.65)" stroke-width="2" fill="none" />
      <!-- Center intersection pinch stress mark -->
      <circle cx="297" cy="478" r="16" fill="rgba(50,42,32,0.04)" />
      <circle cx="299" cy="480" r="6" fill="rgba(255,255,255,0.4)" />
    `;
  } else if (type === 'six-fold-grid') {
    // 6-Panel grid wallet fold (two horizontal folds, one vertical fold)
    creaseElements = `
      <!-- Vertical spine -->
      <path d="M 298 0 Q 295 480 299 960" stroke="rgba(55,45,35,0.08)" stroke-width="4" fill="none" />
      <path d="M 297 0 Q 294 480 298 960" stroke="rgba(55,45,35,0.035)" stroke-width="12" fill="none" />
      <path d="M 301 0 Q 298 480 302 960" stroke="rgba(255,255,255,0.65)" stroke-width="1.8" fill="none" />
      <!-- Top horizontal fold -->
      <path d="M 0 318 Q 300 323 600 316" stroke="rgba(55,45,35,0.08)" stroke-width="4" fill="none" />
      <path d="M 0 317 Q 300 322 600 315" stroke="rgba(55,45,35,0.035)" stroke-width="12" fill="none" />
      <path d="M 0 322 Q 300 327 600 320" stroke="rgba(255,255,255,0.65)" stroke-width="1.8" fill="none" />
      <!-- Bottom horizontal fold -->
      <path d="M 0 638 Q 300 633 600 641" stroke="rgba(55,45,35,0.08)" stroke-width="4" fill="none" />
      <path d="M 0 637 Q 300 632 600 640" stroke="rgba(55,45,35,0.035)" stroke-width="12" fill="none" />
      <path d="M 0 642 Q 300 637 600 645" stroke="rgba(255,255,255,0.65)" stroke-width="1.8" fill="none" />
    `;
  } else if (type === 'crumpled-photo' || type === 'deep-wrinkles') {
    // Organic multi-faceted crumpled receipt creases on real thermal paper
    creaseElements = `
      <!-- Soft paper facet transitions -->
      <polygon points="0,0 600,0 580,310 280,230 0,140" fill="rgba(255,255,255,0.05)" />
      <polygon points="0,140 280,230 340,330 50,380 0,390" fill="rgba(50,42,32,0.02)" />
      <polygon points="280,230 580,310 600,430 340,330" fill="rgba(50,42,32,0.025)" />
      <polygon points="50,380 340,330 570,430 560,590 300,630 30,580" fill="rgba(255,255,255,0.04)" />
      <polygon points="30,580 300,630 380,760 70,810 0,790" fill="rgba(50,42,32,0.02)" />

      <!-- Primary authentic crumple ridges & shadowed valleys -->
      <path d="M 15 80 Q 180 185 280 230 T 490 175 L 590 310" stroke="rgba(50,42,32,0.04)" stroke-width="12" fill="none" />
      <path d="M 15 80 Q 180 185 280 230 T 490 175 L 590 310" stroke="rgba(50,42,32,0.09)" stroke-width="3" fill="none" />
      <path d="M 18 77 Q 183 182 283 227 T 493 172 L 593 307" stroke="rgba(255,255,255,0.70)" stroke-width="1.8" fill="none" />

      <path d="M 35 380 Q 240 325 340 330 T 585 430" stroke="rgba(50,42,32,0.035)" stroke-width="12" fill="none" />
      <path d="M 35 380 Q 240 325 340 330 T 585 430" stroke="rgba(50,42,32,0.085)" stroke-width="3" fill="none" />
      <path d="M 38 377 Q 243 322 343 327 T 588 427" stroke="rgba(255,255,255,0.65)" stroke-width="1.8" fill="none" />

      <path d="M 20 580 Q 210 635 300 630 T 575 585" stroke="rgba(50,42,32,0.04)" stroke-width="12" fill="none" />
      <path d="M 20 580 Q 210 635 300 630 T 575 585" stroke="rgba(50,42,32,0.09)" stroke-width="3" fill="none" />
      <path d="M 23 577 Q 213 632 303 627 T 578 582" stroke="rgba(255,255,255,0.70)" stroke-width="1.8" fill="none" />

      <path d="M 55 810 Q 270 755 380 760 T 575 885" stroke="rgba(50,42,32,0.035)" stroke-width="10" fill="none" />
      <path d="M 55 810 Q 270 755 380 760 T 575 885" stroke="rgba(50,42,32,0.08)" stroke-width="2.8" fill="none" />
      <path d="M 58 807 Q 273 752 383 757 T 578 882" stroke="rgba(255,255,255,0.65)" stroke-width="1.6" fill="none" />

      <!-- Diagonal cross tension wrinkles -->
      <path d="M 160 170 Q 110 370 85 520" stroke="rgba(50,42,32,0.07)" stroke-width="2.5" fill="none" />
      <path d="M 163 168 Q 113 368 88 518" stroke="rgba(255,255,255,0.55)" stroke-width="1.5" fill="none" />
      <path d="M 450 215 Q 515 490 465 710" stroke="rgba(50,42,32,0.07)" stroke-width="2.5" fill="none" />
      <path d="M 240 430 Q 385 620 370 815" stroke="rgba(50,42,32,0.075)" stroke-width="2.5" fill="none" />
      <path d="M 243 428 Q 388 618 373 813" stroke="rgba(255,255,255,0.55)" stroke-width="1.5" fill="none" />
    `;

    if (type === 'deep-wrinkles') {
      creaseElements += `
        <!-- Secondary micro-creases -->
        <path d="M 65 115 L 145 215" stroke="rgba(50,42,32,0.06)" stroke-width="2" fill="none" />
        <path d="M 385 105 L 465 195" stroke="rgba(50,42,32,0.06)" stroke-width="2" fill="none" />
        <path d="M 225 275 L 155 355" stroke="rgba(50,42,32,0.06)" stroke-width="2" fill="none" />
        <path d="M 425 345 L 515 395" stroke="rgba(50,42,32,0.06)" stroke-width="2" fill="none" />
        <path d="M 115 665 L 215 745" stroke="rgba(50,42,32,0.06)" stroke-width="2" fill="none" />
        <path d="M 415 645 L 495 755" stroke="rgba(50,42,32,0.06)" stroke-width="2" fill="none" />
        <path d="M 275 815 L 335 925" stroke="rgba(50,42,32,0.06)" stroke-width="2" fill="none" />
      `;
    }
  } else if (type === 'aged-parchment') {
    // Aged thermal paper: warm toning, natural margin patina
    specialLayers = `
      <rect x="0" y="660" width="600" height="300" fill="url(#bottomAgeGrad)" opacity="0.35" />
      <rect x="0" y="0" width="600" height="180" fill="url(#topAgeGrad)" opacity="0.25" />
      <path d="M 296 0 Q 303 480 295 960" stroke="rgba(70,55,35,0.08)" stroke-width="3" fill="none" />
      <path d="M 299 0 Q 306 480 298 960" stroke="rgba(255,255,255,0.60)" stroke-width="1.8" fill="none" />
      <path d="M 0 510 Q 300 502 600 514" stroke="rgba(70,55,35,0.08)" stroke-width="3" fill="none" />
      <path d="M 0 513 Q 300 505 600 517" stroke="rgba(255,255,255,0.60)" stroke-width="1.8" fill="none" />
      <rect x="0" y="0" width="28" height="960" fill="url(#leftEdgePatina)" opacity="0.18" />
    `;
  } else if (type === 'speckled-fiber') {
    // Speckled recycled thermal paper pulp with soft pocket crease
    specialLayers = `
      <path d="M 0 460 Q 300 468 600 456" stroke="rgba(50,42,32,0.08)" stroke-width="3" fill="none" />
      <path d="M 0 463 Q 300 471 600 459" stroke="rgba(255,255,255,0.65)" stroke-width="1.8" fill="none" />
      <g opacity="0.30">
        <circle cx="85" cy="140" r="1.5" fill="#6c5a45" />
        <circle cx="210" cy="85" r="1.1" fill="#5a4c3a" />
        <circle cx="430" cy="190" r="1.8" fill="#6c5a45" />
        <circle cx="340" cy="380" r="1.3" fill="#5a4c3a" />
        <circle cx="110" cy="490" r="1.6" fill="#6c5a45" />
        <circle cx="510" cy="540" r="1.3" fill="#5a4c3a" />
        <circle cx="270" cy="670" r="1.6" fill="#6c5a45" />
        <circle cx="190" cy="810" r="1.3" fill="#5a4c3a" />
        <circle cx="440" cy="860" r="1.5" fill="#6c5a45" />
        <line x1="150" y1="220" x2="157" y2="226" stroke="#6c5a45" stroke-width="1.0" />
        <line x1="380" y1="460" x2="388" y2="464" stroke="#5a4c3a" stroke-width="1.0" />
        <line x1="240" y1="730" x2="246" y2="738" stroke="#6c5a45" stroke-width="1.0" />
      </g>
    `;
  }

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <!-- Clean paper tooth fiber pattern (100% reliable across all browsers & thumbnails, never black) -->
    <pattern id="paperFiberTooth" width="12" height="12" patternUnits="userSpaceOnUse">
      <rect width="12" height="12" fill="${bgColor}" />
      <circle cx="2" cy="3" r="0.65" fill="#4a3e2e" opacity="0.06" />
      <circle cx="8" cy="2" r="0.5" fill="#4a3e2e" opacity="0.04" />
      <circle cx="5" cy="8" r="0.7" fill="#4a3e2e" opacity="0.05" />
      <circle cx="11" cy="10" r="0.55" fill="#4a3e2e" opacity="0.04" />
      <line x1="1" y1="9" x2="3" y2="11" stroke="#4a3e2e" stroke-width="0.4" opacity="0.05" />
      <line x1="7" y1="5" x2="10" y2="4" stroke="#4a3e2e" stroke-width="0.35" opacity="0.04" />
    </pattern>

    <!-- Natural soft ambient paper roll curvature lighting -->
    <radialGradient id="paperAmbient" cx="42%" cy="36%" r="75%">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.30" />
      <stop offset="70%" stop-color="#ffffff" stop-opacity="0.0" />
      <stop offset="100%" stop-color="#4a3e2e" stop-opacity="0.06" />
    </radialGradient>

    <!-- Aging gradients -->
    <linearGradient id="bottomAgeGrad" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#E8D5B0" stop-opacity="0.0" />
      <stop offset="100%" stop-color="#CBB285" stop-opacity="0.3" />
    </linearGradient>
    <linearGradient id="topAgeGrad" x1="0%" y1="100%" x2="0%" y2="0%">
      <stop offset="0%" stop-color="#E8D5B0" stop-opacity="0.0" />
      <stop offset="100%" stop-color="#D5BF96" stop-opacity="0.2" />
    </linearGradient>
    <linearGradient id="leftEdgePatina" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#554430" stop-opacity="0.12" />
      <stop offset="100%" stop-color="#554430" stop-opacity="0.0" />
    </linearGradient>
  </defs>

  <!-- Base paper sheet background -->
  <rect width="${width}" height="${height}" fill="${bgColor}" />

  <!-- Authentic Paper Noise Fiber Overlay -->
  <rect width="${width}" height="${height}" fill="url(#paperFiberTooth)" />

  <!-- Special layers (aging, fibers) -->
  ${specialLayers}

  <!-- Physical Creases & Folds -->
  ${creaseElements}

  <!-- Natural ambient paper roll lighting -->
  <rect width="${width}" height="${height}" fill="url(#paperAmbient)" />
</svg>
`;

  return toSvgDataUri(svg);
}

/**
 * Returns the complete suite of 8 guaranteed photographic textures
 * matching real-world receipts and authentic matte paper.
 */
export function getPhotographicTextureSuite(): PhotographicTexture[] {
  return [
    {
      id: 'clean-thermal',
      name: '1. Fresh POS Register Roll',
      style: 'Smooth 80mm register receipt paper with natural matte finish',
      dataUri: generateSvgPaperTexture('clean-thermal'),
    },
    {
      id: 'aged-parchment',
      name: '2. Aged Station Thermal Slip',
      style: 'Warm ivory tone with gentle corner aging and wallet crease',
      dataUri: generateSvgPaperTexture('aged-parchment'),
    },
    {
      id: 'vertical-crease',
      name: '3. Wallet Spine Vertical Crease',
      style: 'Center lengthwise fold down middle with soft shadow trough & highlight',
      dataUri: generateSvgPaperTexture('vertical-crease'),
    },
    {
      id: 'quadrant-fold',
      name: '4. Quadrant Cross Fold (4 Panels)',
      style: 'Cross-folded crease lines with center stress pinch mark',
      dataUri: generateSvgPaperTexture('quadrant-fold'),
    },
    {
      id: 'speckled-fiber',
      name: '5. Speckled Cardstock Tooth',
      style: 'Fine tactile paper pulp fibers and organic flecks',
      dataUri: generateSvgPaperTexture('speckled-fiber'),
    },
    {
      id: 'crumpled-photo',
      name: '6. Multi-Faceted Crumpled Paper',
      style: 'Authentic 3D paper folds with natural crease ridges',
      dataUri: generateSvgPaperTexture('crumpled-photo'),
    },
    {
      id: 'deep-wrinkles',
      name: '7. Heavily Crushed & Rumpled',
      style: 'Dense micro-creases and multi-facet shadow relief',
      dataUri: generateSvgPaperTexture('deep-wrinkles'),
    },
    {
      id: 'six-fold-grid',
      name: '8. Six-Panel Purse Fold Grid',
      style: 'Two horizontal folds & one vertical fold with panel lighting',
      dataUri: generateSvgPaperTexture('six-fold-grid'),
    },
  ];
}

export const getPhotographicPaperTextures = getPhotographicTextureSuite;
