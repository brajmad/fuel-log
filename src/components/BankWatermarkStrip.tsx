import React from 'react';

export type BankType = 'HDFC' | 'ICICI' | 'SBI' | 'AXIS';

interface BankWatermarkStripProps {
  customWatermarkUri?: string;
  bankType?: BankType | 'RANDOM';
  seed?: number;
  isPhotoInkMode?: boolean;
  colorMode?: 'blue' | 'grayscale';
}

interface BankPreset {
  name: string;
  tagline: string;
  symbol: string;
  code: string;
  blueColor: string;
  grayColor: string;
}

const BANK_PRESETS: Record<BankType, BankPreset> = {
  HDFC: {
    name: 'HDFC BANK',
    tagline: 'POS AUDIT ROLL',
    symbol: '★',
    code: 'HDFC-POS',
    blueColor: 'rgba(30, 64, 175, 0.78)', // Authentic Deep Navy Blue
    grayColor: 'rgba(55, 65, 81, 0.75)', // Authentic Charcoal Grayscale
  },
  ICICI: {
    name: 'ICICI BANK',
    tagline: 'ELECTRONIC JOURNAL',
    symbol: '◆',
    code: 'ICICI-MERCHANT',
    blueColor: 'rgba(37, 99, 235, 0.78)', // Authentic Cobalt Blue
    grayColor: 'rgba(75, 85, 99, 0.75)', // Authentic Slate Grayscale
  },
  SBI: {
    name: 'STATE BANK OF INDIA',
    tagline: 'SBI POS JOURNAL',
    symbol: '●',
    code: 'SBI-ROLL',
    blueColor: 'rgba(29, 78, 216, 0.78)', // Authentic Royal Blue
    grayColor: 'rgba(51, 65, 85, 0.75)', // Authentic Carbon Grayscale
  },
  AXIS: {
    name: 'AXIS BANK',
    tagline: 'AUDIT RIBBON',
    symbol: '▲',
    code: 'AXIS-POS',
    blueColor: 'rgba(30, 58, 138, 0.78)', // Authentic Indigo/Navy Blue
    grayColor: 'rgba(71, 85, 105, 0.75)', // Authentic Thermal Carbon
  },
};

export const BankWatermarkStrip: React.FC<BankWatermarkStripProps> = ({
  customWatermarkUri,
  bankType = 'RANDOM',
  seed = 0,
  isPhotoInkMode = true,
  colorMode,
}) => {
  // If random, select bank deterministically based on seed
  const bankKeys: BankType[] = ['HDFC', 'ICICI', 'SBI', 'AXIS'];
  const resolvedBank: BankType =
    bankType && bankType !== 'RANDOM'
      ? (bankType as BankType)
      : bankKeys[Math.abs(seed) % bankKeys.length];

  const preset = BANK_PRESETS[resolvedBank] || BANK_PRESETS.HDFC;

  // Blue or Greyscale ONLY as requested by user
  const isBlue = colorMode ? colorMode === 'blue' : Math.abs(seed) % 2 === 0;
  const activeColor = isBlue ? preset.blueColor : preset.grayColor;

  return (
    <div
      /*
       * 1/3rd size strip pushed flush to the right edge (w-[18px]), right-0.
       * Zero overlapping: neatly spaced vertical ribbon without edge borders.
       */
      className="absolute right-0 top-0 bottom-0 w-[18px] overflow-hidden flex flex-col items-center justify-between select-none pointer-events-none z-20"
      style={{
        mixBlendMode: 'multiply',
        opacity: 0.90,
      }}
    >
      {customWatermarkUri ? (
        /*
         * Uploaded bank strip:
         * 1/3rd size, pushed flush to the right edge.
         * Rendered strictly in BLUE or GRAYSCALE (forced via filter).
         * ZERO OVERLAP: single elegant top-to-bottom fit, no-repeat duplicate clutter.
         */
        <div
          className="w-full h-full select-none pointer-events-none flex flex-col items-center justify-center p-0"
          style={{
            filter: isBlue
              ? 'grayscale(100%) sepia(100%) hue-rotate(185deg) saturate(2.8) contrast(1.15) brightness(0.95)'
              : 'grayscale(100%) contrast(1.15)',
          }}
        >
          <div
            className="w-full h-full"
            style={{
              backgroundImage: `url("${customWatermarkUri}")`,
              backgroundRepeat: 'no-repeat',
              backgroundPosition: 'right center',
              backgroundSize: 'contain',
            }}
          />
        </div>
      ) : (
        /*
         * Authentic compact procedural bank security roll ribbon (1/3rd size, zero overlap).
         * Rendered in BLUE or GREYSCALE ONLY with ZERO OVERLAPPING.
         * Two well-spaced vertical stamps spanning the top and bottom halves cleanly.
         */
        <div className="w-full h-full flex flex-col items-center justify-between py-6 font-mono select-none overflow-hidden">
          {/* Stamp 1: Upper half */}
          <div
            className="flex flex-col items-center select-none"
            style={{
              color: activeColor,
              writingMode: 'vertical-rl',
              transform: 'rotate(180deg)',
              filter: isPhotoInkMode ? 'blur(0.2px)' : 'none',
              maxHeight: '40%',
            }}
          >
            <div className="text-[9.5px] font-black tracking-[2px] uppercase whitespace-nowrap leading-none">
              {preset.symbol} {preset.name} {preset.symbol}
            </div>
            <div className="text-[6.5px] font-bold tracking-[1.5px] uppercase whitespace-nowrap opacity-85 mt-0.5 leading-none">
              {preset.tagline} &bull; {preset.code}
            </div>
          </div>

          {/* Stamp 2: Lower half (guaranteed separate, never overlapping) */}
          <div
            className="flex flex-col items-center select-none"
            style={{
              color: activeColor,
              writingMode: 'vertical-rl',
              transform: 'rotate(180deg)',
              filter: isPhotoInkMode ? 'blur(0.2px)' : 'none',
              maxHeight: '40%',
            }}
          >
            <div className="text-[9.5px] font-black tracking-[2px] uppercase whitespace-nowrap leading-none">
              {preset.symbol} {preset.name} {preset.symbol}
            </div>
            <div className="text-[6.5px] font-bold tracking-[1.5px] uppercase whitespace-nowrap opacity-85 mt-0.5 leading-none">
              {preset.tagline} &bull; {preset.code}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
