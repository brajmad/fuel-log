/**
 * Official Petrol Station Brand Logos stored in the project (/public/assets/logos/)
 * - Bharat Petroleum (BPCL): /assets/logos/bpcl_bharat_petroleum_logo.svg
 * - Indian Oil (IOCL): /assets/logos/iocl_indianoil_logo.svg
 * - Hindustan Petroleum (HPCL): /assets/logos/hpcl_hindustan_petroleum_logo.svg
 * - Shell: /assets/logos/shell_pecten_logo.svg
 */

import type { PumpBrandingAsset } from '../components/AssetsModal';

export const BPCL_OFFICIAL_LOGO = '/assets/logos/bpcl_bharat_petroleum_logo.svg';
export const IOCL_OFFICIAL_LOGO = '/assets/logos/iocl_indianoil_logo.svg';
export const HPCL_OFFICIAL_LOGO = '/assets/logos/hpcl_hindustan_petroleum_logo.svg';
export const SHELL_OFFICIAL_LOGO = '/assets/logos/shell_pecten_logo.svg';

export const DEFAULT_BRAND_LOGOS: Record<string, string> = {
  BPCL: BPCL_OFFICIAL_LOGO,
  IOCL: IOCL_OFFICIAL_LOGO,
  HPCL: HPCL_OFFICIAL_LOGO,
  Shell: SHELL_OFFICIAL_LOGO,
};

export const DEFAULT_PUMP_BRANDINGS: PumpBrandingAsset[] = [
  {
    id: 'bpcl_bharat_petroleum_logo',
    name: 'bpcl_bharat_petroleum_logo.svg',
    brand: 'BPCL',
    dataUri: BPCL_OFFICIAL_LOGO,
    isCustom: true,
  },
  {
    id: 'iocl_indianoil_logo',
    name: 'iocl_indianoil_logo.svg',
    brand: 'IOCL',
    dataUri: IOCL_OFFICIAL_LOGO,
    isCustom: true,
  },
  {
    id: 'hpcl_hindustan_petroleum_logo',
    name: 'hpcl_hindustan_petroleum_logo.svg',
    brand: 'HPCL',
    dataUri: HPCL_OFFICIAL_LOGO,
    isCustom: true,
  },
  {
    id: 'shell_pecten_logo',
    name: 'shell_pecten_logo.svg',
    brand: 'Shell',
    dataUri: SHELL_OFFICIAL_LOGO,
    isCustom: true,
  },
];

/**
 * Returns the official brand logo stored in the project, or a custom uploaded logo if specified.
 */
export function getMandatoryBrandLogo(brand: string, customLogoUri?: string): string {
  if (
    customLogoUri &&
    typeof customLogoUri === 'string' &&
    customLogoUri.trim().length > 0 &&
    customLogoUri !== 'undefined' &&
    customLogoUri !== 'null'
  ) {
    return customLogoUri;
  }
  const cleanBrand = (brand || 'BPCL').trim().toUpperCase();
  if (cleanBrand.includes('IOCL') || cleanBrand.includes('INDIAN OIL')) {
    return IOCL_OFFICIAL_LOGO;
  }
  if (cleanBrand.includes('HPCL') || cleanBrand.includes('HINDUSTAN')) {
    return HPCL_OFFICIAL_LOGO;
  }
  if (cleanBrand.includes('SHELL')) {
    return SHELL_OFFICIAL_LOGO;
  }
  return BPCL_OFFICIAL_LOGO;
}
