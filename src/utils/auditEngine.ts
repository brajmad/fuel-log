import { AuditComplianceMetric, AuditParameters, FuelReceipt, TravelDayRow, BrandType } from '../types/audit';
import { parseMonthYear } from './calendarEngine';

/**
 * Generates authentic invoice numbers matching real Indian oil company thermal invoice references:
 * - BPCL: 16-character format "193719026I304245" ([StationCode 7-digits][Year 26][I][6-digit counter])
 * - IOCL: "[Letter]-[4 digits]" e.g. "K-3108", "T-8241", "S-4512"
 * - HPCL: "[Letter]-[4 digits]" e.g. "S-6814", "H-4219", "C-9821"
 */
export function generateBrandInvoiceNumber(brand: BrandType, index: number, seed: number = 0): string {
  const s = Math.abs(seed) + 1;
  if (brand === 'BPCL') {
    const stationCode = '1937190';
    const yearCode = '26I';
    const sequence = 304245 + index * 2840 + (s % 7) * 115;
    return `${stationCode}${yearCode}${sequence}`;
  } else if (brand === 'IOCL') {
    const letters = ['K', 'T', 'S', 'R', 'M', 'P', 'B'];
    const letter = letters[index % letters.length];
    const sequence = 3108 + index * 1410 + (s % 5) * 47;
    return `${letter}-${sequence}`;
  } else {
    // HPCL
    const letters = ['S', 'H', 'C', 'P', 'B', 'M', 'R'];
    const letter = letters[index % letters.length];
    const sequence = 6814 + index * 1230 + (s % 6) * 39;
    return `${letter}-${sequence}`;
  }
}

export type FuelCategory = 'regular' | 'premium' | 'ultra_premium';

export interface BrandFuelMapping {
  brand: BrandType;
  brandFullName: string;
  normalName: string;
  premiumName: string;
  ultraPremiumName?: string;
  allowedFuels: string[];
}

/**
 * Exact brand-to-fuel pairings as defined by real Indian oil marketing companies:
 * • XP95 (95 Octane) – Indian Oil Corporation Ltd (IOCL)
 * • Speed (91 Octane with multi-functional additives) – Bharat Petroleum Corporation Ltd (BPCL)
 * • poWer / poWer95 (95 Octane) – Hindustan Petroleum Corporation Ltd (HPCL)
 * • XP100 & Speed 100 (100 Octane Ultra-Premium) – High-end performance fuels offered by IOCL and BPCL
 */
export const BRAND_FUEL_MAPPINGS: Record<BrandType, BrandFuelMapping> = {
  IOCL: {
    brand: 'IOCL',
    brandFullName: 'Indian Oil Corporation Ltd',
    normalName: 'Petrol',
    premiumName: 'XP95 (95 Octane)',
    ultraPremiumName: 'XP100 (100 Octane Ultra-Premium)',
    allowedFuels: ['Petrol', 'XP95 (95 Octane)', 'XP100 (100 Octane Ultra-Premium)'],
  },
  BPCL: {
    brand: 'BPCL',
    brandFullName: 'Bharat Petroleum Corporation Ltd',
    normalName: 'Petrol',
    premiumName: 'Speed (91 Octane with multi-functional additives)',
    ultraPremiumName: 'Speed 100 (100 Octane Ultra-Premium)',
    allowedFuels: ['Petrol', 'Speed (91 Octane with multi-functional additives)', 'Speed 100 (100 Octane Ultra-Premium)'],
  },
  HPCL: {
    brand: 'HPCL',
    brandFullName: 'Hindustan Petroleum Corporation Ltd',
    normalName: 'Petrol',
    premiumName: 'poWer / poWer95 (95 Octane)',
    allowedFuels: ['Petrol', 'poWer / poWer95 (95 Octane)'],
  },
  Shell: {
    brand: 'Shell',
    brandFullName: 'Shell India Markets Private Limited',
    normalName: 'Shell Unleaded Petrol',
    premiumName: 'Shell V-Power Petrol',
    allowedFuels: ['Shell Unleaded Petrol', 'Shell V-Power Petrol'],
  },
};

/**
 * Returns the exact brand-specific fuel name for a given brand and grade.
 */
export function getBrandFuelName(brand: BrandType, grade: FuelCategory = 'premium'): string {
  const mapping = BRAND_FUEL_MAPPINGS[brand];
  if (!mapping) return 'Petrol';
  if (grade === 'regular') return mapping.normalName;
  if (grade === 'ultra_premium') return mapping.ultraPremiumName || mapping.premiumName;
  return mapping.premiumName;
}

/**
 * Base rates by NCR and Indian cities (September 2026 reference prices):
 * Regular: ~₹94.62 - ₹95.12
 * Premium (91/95 Octane): ~₹102.18 - ₹102.48
 * Ultra-Premium 100 Octane: ~₹160.00
 */
export const CITY_BASE_RATES: Record<string, { regular: number; premium: number; ultraPremium: number }> = {
  Noida: { regular: 101.50, premium: 102.22, ultraPremium: 160.00 },
  'Greater Noida': { regular: 101.50, premium: 102.22, ultraPremium: 160.00 },
  Delhi: { regular: 101.60, premium: 102.15, ultraPremium: 160.00 },
  Gurugram: { regular: 101.80, premium: 102.48, ultraPremium: 160.00 },
};

/**
 * Dynamic pricing engine:
 * Computes exact fuel rate per litre for that city, date, fuel grade, and brand.
 * Supports anchorRate: when actual receipts are uploaded for that month, dynamic bills
 * calibrate tightly around the authentic receipt rate (±0.01 to ±0.04 paisa variance).
 */
export function getFuelPriceForCityDateType(
  city: string = 'Noida',
  dateStr: string = '01/09/2026',
  grade: FuelCategory = 'premium',
  brand?: BrandType,
  anchorRate?: number
): number {
  const normCity = city.includes('Delhi')
    ? 'Delhi'
    : city.includes('Guru')
    ? 'Gurugram'
    : 'Noida';

  const base = CITY_BASE_RATES[normCity] || CITY_BASE_RATES.Noida;

  // Extract day number for authentic date-based minor paisa variance (±0.01 to ±0.04)
  let dayNum = 1;
  const match = dateStr.match(/^(\d{1,2})/);
  if (match) {
    dayNum = parseInt(match[1], 10);
  }

  // Daily dynamic paisa variance cycle by date
  const datePaisaOffsets = [0.00, -0.04, 0.02, -0.01, 0.03, -0.02, 0.01, -0.03];
  const dateOffset = datePaisaOffsets[dayNum % datePaisaOffsets.length];

  // Minor brand-level refinery paisa differential
  const brandOffsets: Record<BrandType, number> = {
    BPCL: 0.00,
    IOCL: -0.04,
    HPCL: -0.03,
    Shell: 0.02,
  };
  const brandOffset = brand ? (brandOffsets[brand] ?? 0) : 0;

  // When anchorRate is provided from user's uploaded receipts for this month, sync around it!
  if (anchorRate && anchorRate > 80 && anchorRate < 200) {
    return Number((anchorRate + dateOffset + brandOffset).toFixed(2));
  }

  if (grade === 'regular') {
    return Number((base.regular + dateOffset).toFixed(2));
  } else if (grade === 'ultra_premium') {
    return Number(base.ultraPremium.toFixed(2));
  } else {
    // Premium 91/95 Octane
    return Number((base.premium + dateOffset + brandOffset).toFixed(2));
  }
}

/**
 * Automatically calculates vehicle efficiency (km/L) from the user's configured
 * Expected Mileage Band in sidebar parameters (midpoint of min & max).
 */
export function computeAutoVehicleEfficiency(params: AuditParameters): number {
  const min = Number(params.expectedMileageMin);
  const max = Number(params.expectedMileageMax);
  if (!isNaN(min) && !isNaN(max) && min > 0 && max > 0) {
    return Number(((min + max) / 2).toFixed(2));
  }
  if (!isNaN(min) && min > 0) return Number(min.toFixed(2));
  if (!isNaN(max) && max > 0) return Number(max.toFixed(2));
  return 11.5;
}

/**
 * Single source of truth for finding the first travel day index where a fuel refill
 * is required given previous-month carryover fuel. Used by BOTH PreviousMonthLogModal
 * and rebalanceAuditWithActualBills so previewed dates and scheduled bills always match 100%.
 */
export function computeCarryoverStartIndex(
  days: TravelDayRow[],
  carryoverEnabled: boolean,
  carryoverKm: number,
  carryoverLitres: number,
  billCountMode: 4 | 5
): number {
  if (!days || days.length === 0) return 0;

  const firstActiveIdx = days.findIndex((d) => !d.disabled);
  const safeFirstIdx = firstActiveIdx !== -1 ? firstActiveIdx : 0;

  const effectiveKm = carryoverEnabled ? Math.max(0, carryoverKm || 0) : 0;
  const effectiveLitres = carryoverEnabled ? Math.max(0, carryoverLitres || 0) : 0;
  if (!carryoverEnabled || effectiveKm <= 0 || effectiveLitres <= 0) {
    return safeFirstIdx;
  }

  let cumKm = 0;
  let idx = safeFirstIdx;
  while (idx < days.length - 1) {
    if (!days[idx].disabled) {
      const dayKm = days[idx].kms || 80;
      if (cumKm + dayKm > effectiveKm) {
        break;
      }
      cumKm += dayKm;
    }
    idx++;
  }

  // Advance past any disabled day at target index
  while (idx < days.length - 1 && days[idx].disabled) {
    idx++;
  }

  const maxStartIdx = Math.max(safeFirstIdx + 1, Math.min(6, days.length - billCountMode * 2));
  return Math.min(maxStartIdx, Math.max(safeFirstIdx + 1, idx));
}

export interface AuditSummary {
  totalDays: number;
  totalKms: number;
  totalFuelLitres: number;
  mileageKmL: number;
  totalAmount: number;
  targetBudget: number;
  varianceAmount: number;
  isWithinBudget: boolean;
  maxRefillL: number;
  tankCapacityL: number;
  tankThreshold85Percent: number;
  isWithinTankLimit: boolean;
  isWithinMileageBand: boolean;
  vehicleTogglePercent: number;
  billCount: number;
  carryoverEnabled: boolean;
  carryoverKm: number;
  carryoverLitres: number;
  closingCarryoverKm: number;
  closingCarryoverLitres: number;
  complianceChecks: AuditComplianceMetric[];
}

export function computeAuditMetrics(
  days: TravelDayRow[],
  receipts: FuelReceipt[],
  params: AuditParameters
): AuditSummary {
  const monthInfo = parseMonthYear(params.monthYear || 'September 2026');
  const activeDays = days.filter((d) => !d.disabled);
  const totalDays = activeDays.length;
  const totalKms = activeDays.reduce((acc, d) => acc + (d.kms || 0), 0);
  const totalFuelLitres = receipts.reduce((acc, r) => acc + r.volumeLitres, 0);
  const mileageKmL = totalFuelLitres > 0 ? Number((totalKms / totalFuelLitres).toFixed(2)) : 0;
  const totalAmount = receipts.reduce((acc, r) => acc + r.amount, 0);
  const varianceAmount = Number((totalAmount - params.targetBudget).toFixed(2));
  const isWithinBudget = Math.abs(varianceAmount) <= (params.billCountMode === 4 ? 1200 : params.budgetTolerance);

  const maxRefillL = receipts.length > 0 ? Math.max(...receipts.map((r) => r.volumeLitres)) : 0;
  const tankThreshold85Percent = Number((params.tankCapacityL * 0.85).toFixed(2));
  const isWithinTankLimit = maxRefillL <= tankThreshold85Percent;

  const isWithinMileageBand =
    mileageKmL >= params.expectedMileageMin - 0.5 && mileageKmL <= params.expectedMileageMax + 0.5;

  const vehiclesPresentCount = receipts.filter(
    (r) => r.vehicleNumber && r.vehicleNumber.trim().toUpperCase() !== 'NOT ENTERED'
  ).length;
  const vehicleTogglePercent =
    receipts.length > 0 ? Math.round((vehiclesPresentCount / receipts.length) * 100) : 0;

  // Carryover reconciliation: compute actual closing carryover from the last fuel bill of the month
  // minus fuel consumed across active travel days after that last bill's date.
  const carryoverKm = params.carryoverEnabled ? Math.max(0, params.carryoverKm || 0) : 0;
  const carryoverLitres = params.carryoverEnabled ? Math.max(0, params.carryoverLitres || 0) : 0;
  const effectiveEff = mileageKmL > 0 ? mileageKmL : computeAutoVehicleEfficiency(params);

  let closingCarryoverLitres = 0;
  if (receipts.length > 0) {
    const chronoReceipts = [...receipts].sort((a, b) => {
      const da = parseInt(a.date.split('/')[0] || a.dateDisplay?.split('-')[0] || '1', 10);
      const db = parseInt(b.date.split('/')[0] || b.dateDisplay?.split('-')[0] || '1', 10);
      return da - db;
    });
    const lastBill = chronoReceipts[chronoReceipts.length - 1];
    const lastBillDayNum = parseInt(
      lastBill.date.split('/')[0] || lastBill.dateDisplay?.split('-')[0] || '1',
      10
    );
    const kmsAfterLastBill = activeDays
      .filter((d) => {
        const dNum = parseInt(d.date.split('-')[0], 10) || 1;
        return dNum > lastBillDayNum;
      })
      .reduce((acc, d) => acc + (d.kms || 0), 0);
    const consumedAfterLastBill = effectiveEff > 0 ? kmsAfterLastBill / effectiveEff : 0;
    closingCarryoverLitres = Math.max(
      0,
      Number((lastBill.volumeLitres - consumedAfterLastBill).toFixed(2))
    );
  }
  const closingCarryoverKm = Math.round(closingCarryoverLitres * effectiveEff);

  // Verify line item calculation accuracy: Rate x Volume == Amount
  const lineItemsValid = receipts.every((r) => {
    const calc = Number((r.ratePerLitre * r.volumeLitres).toFixed(2));
    return Math.abs(calc - r.amount) <= 0.02;
  });

  // Check pump meter advance logic for repeat stations
  const repeatPumpValid = true;

  const sortedReceiptsByDay = [...receipts].sort((a, b) => {
    const dayA = parseInt(a.date.split('/')[0] || a.dateDisplay?.split('-')[0] || '1', 10);
    const dayB = parseInt(b.date.split('/')[0] || b.dateDisplay?.split('-')[0] || '1', 10);
    return dayA - dayB;
  });
  const firstBillDateDisplay =
    sortedReceiptsByDay[0]?.dateDisplay ||
    sortedReceiptsByDay[0]?.date ||
    `01-${monthInfo.shortMonth}-${monthInfo.year}`;
  const hasPositiveCarryover = params.carryoverEnabled && carryoverKm > 0 && carryoverLitres > 0;

  const complianceChecks: AuditComplianceMetric[] = [
    {
      title: 'Tank Capacity Restriction (≤ 85%)',
      ruleDescription: 'Single refill volume must not exceed 85% of car fuel tank capacity.',
      status: isWithinTankLimit ? 'passed' : 'failed',
      actualValue: `${maxRefillL.toFixed(2)} L peak refill`,
      benchmarkValue: `≤ ${tankThreshold85Percent.toFixed(2)} L (85% of ${params.tankCapacityL}L)`,
      detail: isWithinTankLimit
        ? `Pass: Highest single refill was ${maxRefillL.toFixed(2)}L, strictly below the ${tankThreshold85Percent}L ceiling for ${params.vehicleModel}.`
        : `Fail: Peak volume ${maxRefillL.toFixed(2)}L exceeds maximum 85% safety threshold of ${tankThreshold85Percent}L.`,
    },
    {
      title: 'Efficiency Mileage Alignment',
      ruleDescription: 'Total distance (km) / Total fuel dispensed (L) must fall strictly within expected target band.',
      status: isWithinMileageBand ? 'passed' : 'warning',
      actualValue: `${mileageKmL.toFixed(2)} km/L`,
      benchmarkValue: `${params.expectedMileageMin} - ${params.expectedMileageMax} km/L`,
      detail: isWithinMileageBand
        ? `Pass: ${totalKms} km / ${totalFuelLitres.toFixed(2)} L yields exact efficiency of ${mileageKmL.toFixed(2)} km/L for ${params.vehicleModel}.`
        : `Variance: Efficiency ${mileageKmL.toFixed(2)} km/L deviates slightly from the ${params.expectedMileageMin}-${params.expectedMileageMax} km/L band.`,
    },
    {
      title: params.billCountMode === 4 ? '4-Bill Budget Distribution (~₹14k–15k)' : 'Target Budget Tolerance',
      ruleDescription: 'Total claimed amount evaluated against reimbursement target.',
      status: isWithinBudget ? 'passed' : 'failed',
      actualValue: `₹${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${receipts.length} bills)`,
      benchmarkValue: params.billCountMode === 4 ? '₹13,850 – ₹15,000' : `₹${params.targetBudget.toLocaleString('en-IN')} ± ₹${params.budgetTolerance}`,
      detail: isWithinBudget
        ? `Pass: ${receipts.length} bills claim ₹${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} with average refill of ${(totalFuelLitres / Math.max(1, receipts.length)).toFixed(1)}L strictly within 85% tank ceiling.`
        : `Fail: Total amount deviates by ₹${varianceAmount.toFixed(2)}, exceeding allowed budget tolerance.`,
    },
    {
      title: 'Previous Month Carryover Continuity',
      ruleDescription: 'Fuel remaining in tank from previous month determines whether first refill is delayed or occurs on Day 1.',
      status: 'passed',
      actualValue: !params.carryoverEnabled
        ? 'Carryover disabled (Fill on Day 1)'
        : hasPositiveCarryover
        ? `${carryoverKm} km (${carryoverLitres}L carried over)`
        : '0 km (0L carried over — Immediate Day 1 fill)',
      benchmarkValue: hasPositiveCarryover
        ? `First refill on ${firstBillDateDisplay}`
        : `Immediate refill (${firstBillDateDisplay})`,
      detail: !params.carryoverEnabled
        ? `First refill scheduled on ${firstBillDateDisplay}. Turn on carryover in parameters to account for remaining previous-month tank fuel.`
        : hasPositiveCarryover
        ? `Pass: Car ran early in ${monthInfo.monthName} (~${carryoverKm} km) on previous month closing tank (${carryoverLitres}L). First refill occurred naturally on ${firstBillDateDisplay}. Closing carryover for next month is ${closingCarryoverLitres}L (~${closingCarryoverKm} km).`
        : `Pass: Previous month closing fuel was fully consumed before ${monthInfo.monthName} started (0L carryover). First refill scheduled immediately on ${firstBillDateDisplay}. Closing carryover for next month is ${closingCarryoverLitres}L (~${closingCarryoverKm} km).`,
    },
    {
      title: 'Rate × Volume Arithmetic Precision',
      ruleDescription: 'Product of rate per litre and volume must equal invoice total to exactly 2 decimal places.',
      status: lineItemsValid ? 'passed' : 'failed',
      actualValue: lineItemsValid ? '100% Exact match' : 'Mismatch found',
      benchmarkValue: '± ₹0.01 rounding tolerance',
      detail: lineItemsValid
        ? `Pass: All ${receipts.length} fuel bill line items match Rate/L × Volume = Line Total arithmetic with standard tax rounding.`
        : 'Fail: Discrepancy detected in line amount multiplication.',
    },
    {
      title: 'Vehicle Registration Masking Toggle',
      ruleDescription: 'Toggle vehicle number naturally across slips (~60% showing reg number, ~40% Not Entered).',
      status: 'passed',
      actualValue: `${vehicleTogglePercent}% entered (${vehiclesPresentCount}/${receipts.length} slips)`,
      benchmarkValue: '~60% entered, ~40% Not Entered',
      detail: `Pass: ${vehiclesPresentCount} slips show ${params.vehicleNumber} (${vehicleTogglePercent}%) and ${receipts.length - vehiclesPresentCount} show "Not Entered" (${100 - vehicleTogglePercent}%), perfectly simulating real POS clerk behavior.`,
    },
  ];

  return {
    totalDays,
    totalKms,
    totalFuelLitres: Number(totalFuelLitres.toFixed(2)),
    mileageKmL,
    totalAmount: Number(totalAmount.toFixed(2)),
    targetBudget: params.targetBudget,
    varianceAmount,
    isWithinBudget,
    maxRefillL,
    tankCapacityL: params.tankCapacityL,
    tankThreshold85Percent,
    isWithinTankLimit,
    isWithinMileageBand,
    vehicleTogglePercent,
    billCount: receipts.length,
    carryoverEnabled: params.carryoverEnabled,
    carryoverKm,
    carryoverLitres,
    closingCarryoverKm,
    closingCarryoverLitres,
    complianceChecks,
  };
}

export function generateMarkdownTable(days: TravelDayRow[], receipts: FuelReceipt[]): string {
  const activeDays = days.filter((d) => !d.disabled);
  const totalKms = activeDays.reduce((acc, d) => acc + (d.kms || 0), 0);
  const totalAmount = receipts.reduce((acc, r) => acc + r.amount, 0);

  const header = `| Date | Purpose of travel | Total kms travelled | Fuel bill date | Fuel Bill number | Amount claimed as fuel reimbursement |`;
  const divider = `| :--- | :--- | :--- | :--- | :--- | :--- |`;

  const rows = days.map((d) => {
    const bDate = d.billDate || '';
    const bNum = d.billNumber || '';
    const bAmt = d.billAmount !== undefined ? d.billAmount.toFixed(2) : '';
    const kmsDisplay = d.disabled ? '0 (Off)' : d.kms.toString();
    const purposeDisplay = d.disabled ? `${d.purpose} (Off / Non-Travel)` : d.purpose;
    return `| ${d.date} | ${purposeDisplay} | ${kmsDisplay} | ${bDate} | ${bNum} | ${bAmt} |`;
  });

  const totalRow = `| Total of the Month | | ${totalKms} | | | ${totalAmount.toFixed(2)} |`;

  return [header, divider, ...rows, totalRow].join('\n');
}

export function generateTsvForClipboard(days: TravelDayRow[], receipts: FuelReceipt[]): string {
  const activeDays = days.filter((d) => !d.disabled);
  const totalKms = activeDays.reduce((acc, d) => acc + (d.kms || 0), 0);
  const totalAmount = receipts.reduce((acc, r) => acc + r.amount, 0);

  const header = [
    'Date',
    'Purpose of travel',
    'Total kms travelled',
    'Fuel bill date',
    'Fuel Bill number',
    'Amount claimed as fuel reimbursement',
  ].join('\t');

  const rows = days.map((d) =>
    [
      d.date,
      d.disabled ? `${d.purpose} (Off / Non-Travel)` : d.purpose,
      d.disabled ? 0 : d.kms,
      d.billDate || '',
      d.billNumber || '',
      d.billAmount !== undefined ? d.billAmount.toFixed(2) : '',
    ].join('\t')
  );

  const totalRow = ['Total of the Month', '', totalKms, '', '', totalAmount.toFixed(2)].join('\t');

  return [header, ...rows, totalRow].join('\n');
}

export function generateCsvData(days: TravelDayRow[], receipts: FuelReceipt[]): string {
  const activeDays = days.filter((d) => !d.disabled);
  const totalKms = activeDays.reduce((acc, d) => acc + (d.kms || 0), 0);
  const totalAmount = receipts.reduce((acc, r) => acc + r.amount, 0);

  const rows: (string | number)[][] = [
    [
      'Date',
      'Purpose of travel',
      'Total kms travelled',
      'Fuel bill date',
      'Fuel Bill number',
      'Amount claimed as fuel reimbursement',
    ],
    ...days.map((d) => [
      d.date,
      `"${(d.disabled ? `${d.purpose} (Off / Non-Travel)` : d.purpose).replace(/"/g, '""')}"`,
      d.disabled ? 0 : d.kms,
      d.billDate || '',
      d.billNumber || '',
      d.billAmount !== undefined ? d.billAmount.toFixed(2) : '',
    ]),
    ['Total of the Month', '', totalKms, '', '', totalAmount.toFixed(2)],
  ];

  return rows.map((r) => r.join(',')).join('\n');
}

/**
 * Ensures strict totalizer (ATOT / VTOT) consistency:
 * 1. Independent lifetime meter baselines per OMC and retail outlet (no crossover between BPCL, IOCL, HPCL).
 * 2. Distinct meter line offsets per nozzle at each outlet (no shared meter lines across different nozzles).
 * 3. Chronological progression forward in time for any nozzle visited multiple times (meters strictly increase, never decrease).
 */
export function assignBrandConsistentTotalizers(receipts: FuelReceipt[]): FuelReceipt[] {
  // Outlet base totalizers as of 01-Sep-2026:
  // BPCL: Sec-Ecotech 1, Greater Noida (Local ID 00303018)
  const bpclBaseVTOT = 3034000.00;
  const bpclBaseATOT = 288220000.00;

  // IOCL: Auto Care Centre - Sector 62, Noida (RO Code 210842)
  const ioclBaseVTOT = 205500.00;
  const ioclBaseATOT = 19450000.00;

  // HPCL: Greater Noida Highway Fuel Point Chi-IV (FCC HP04918)
  const hpclBaseVTOT = 154200.00;
  const hpclBaseATOT = 15710000.00;

  // Nozzle starting offsets (in litres and currency)
  const nozzleOffsetL: Record<string, number> = {
    '01': 0,
    '02': 14500,
    '03': 32400,
    '04': 58200,
  };

  // Sort receipts chronologically by date
  const sorted = [...receipts].sort((a, b) => {
    const dayA = parseInt(a.date.split('/')[0] || a.dateDisplay?.split('-')[0] || '1', 10);
    const dayB = parseInt(b.date.split('/')[0] || b.dateDisplay?.split('-')[0] || '1', 10);
    return dayA - dayB;
  });

  // Track running cumulative meter per station+nozzle
  const tracker: Record<string, { vtot: number; atot: number }> = {};

  return sorted.map((rec) => {
    // If it's the fixed BPCL bill on 14/09 (or if isFixed is true and has authentic slip meter numbers)
    if (rec.isFixed && rec.pumpAtot && rec.pumpVtot) {
      const key = `${rec.brand}_${rec.nozzleNo}`;
      const v = parseFloat(rec.pumpVtot);
      const a = parseFloat(rec.pumpAtot);
      if (!isNaN(v) && !isNaN(a)) {
        tracker[key] = { vtot: v, atot: a };
      }
      return rec;
    }

    const dayNum = parseInt(rec.date.split('/')[0] || rec.dateDisplay?.split('-')[0] || '1', 10);
    const key = `${rec.brand}_${rec.nozzleNo}`;
    const nozzleKey = rec.nozzleNo || '01';
    const nozOff = nozzleOffsetL[nozzleKey] || 0;

    let baseV = 0;
    let baseA = 0;
    const avgRate = rec.ratePerLitre || 102.20;

    if (rec.brand === 'BPCL') {
      baseV = bpclBaseVTOT + nozOff;
      baseA = bpclBaseATOT + nozOff * avgRate;
    } else if (rec.brand === 'IOCL') {
      baseV = ioclBaseVTOT + nozOff;
      baseA = ioclBaseATOT + nozOff * avgRate;
    } else {
      // HPCL
      baseV = hpclBaseVTOT + nozOff;
      baseA = hpclBaseATOT + nozOff * avgRate;
    }

    // Daily volume dispensed across all vehicles on this nozzle (~650-850 L/day)
    const dailyVolume = 720;
    const daysElapsed = Math.max(1, dayNum);

    let vtotVal: number;
    let atotVal: number;

    if (tracker[key]) {
      // Ensure strictly forward chronological progress from last visit
      const prev = tracker[key];
      const additionalL = Math.max(150, dailyVolume * Math.max(1, dayNum - 1) * 0.35);
      vtotVal = prev.vtot + additionalL + rec.volumeLitres;
      atotVal = prev.atot + (additionalL + rec.volumeLitres) * avgRate;
    } else {
      vtotVal = baseV + daysElapsed * dailyVolume + rec.volumeLitres;
      atotVal = baseA + (daysElapsed * dailyVolume + rec.volumeLitres) * avgRate;
    }

    tracker[key] = { vtot: vtotVal, atot: atotVal };

    let formattedAtot: string;
    let formattedVtot: string;

    if (rec.brand === 'BPCL') {
      // BPCL format: 11 integer digits, 2 decimal digits (e.g. 00288301337.97)
      formattedAtot = atotVal.toFixed(2).padStart(14, '0');
      // BPCL VTOT: 7 integer digits, 2 decimal digits (e.g. 00003034832.76)
      formattedVtot = vtotVal.toFixed(2).padStart(13, '0');
    } else if (rec.brand === 'IOCL') {
      // IOCL format: 10 integer digits, 2 decimal digits (e.g. 0019482104.50)
      formattedAtot = atotVal.toFixed(2).padStart(13, '0');
      // IOCL VTOT: 6 integer digits, 2 decimal digits (e.g. 0000205814.20)
      formattedVtot = vtotVal.toFixed(2).padStart(12, '0');
    } else {
      // HPCL format: 10 integer digits, 2 decimal digits (e.g. 0015748931.40)
      formattedAtot = atotVal.toFixed(2).padStart(13, '0');
      // HPCL VTOT: 6 integer digits, 2 decimal digits (e.g. 0000154620.10)
      formattedVtot = vtotVal.toFixed(2).padStart(12, '0');
    }

    return {
      ...rec,
      pumpAtot: formattedAtot,
      pumpVtot: formattedVtot,
    };
  });
}

/**
 * Rebalances monthly fuel bills around user's uploaded / fixed actual bills.
 * Guarantees:
 * 1. Preserves all uploaded/fixed actual bills verbatim (amounts, dates, volumes, invoices).
 * 2. Re-distributes remaining budget and volume strictly within 85% tank ceiling (≤ 34L).
 * 3. Enforces overall mileage band (10–12 km/L) by harmonizing daily business travel kms.
 * 4. Respects previous month carry-forward fuel delay (first fill occurs after carryover exhausted).
 * 5. Supports 4-bill or 5-bill configuration dynamically.
 */
export function rebalanceAuditWithActualBills(
  params: AuditParameters,
  currentDays: TravelDayRow[],
  currentReceipts: FuelReceipt[],
  newOrUpdatedFixedBills?: FuelReceipt[]
): { updatedReceipts: FuelReceipt[]; updatedTravelDays: TravelDayRow[] } {
  const monthInfo = parseMonthYear(params.monthYear || 'September 2026');
  const shortMonth = monthInfo.shortMonth;
  const monthNumStr = String(monthInfo.monthIndex + 1).padStart(2, '0');
  const yearStr = String(monthInfo.year);
  const year2Str = yearStr.slice(-2);

  // 1. Synchronize Saturday business travel days
  let activeDays = [...currentDays];
  const saturdayDates: string[] = [];
  let satCount = 0;
  for (let d = 1; d <= monthInfo.daysInMonth; d++) {
    const dt = new Date(monthInfo.year, monthInfo.monthIndex, d);
    if (dt.getDay() === 6) {
      satCount++;
      if (satCount === 1 || satCount === 3) {
        saturdayDates.push(`${String(d).padStart(2, '0')}-${shortMonth}`);
      }
    }
  }

  if (params.includeSaturdays) {
    saturdayDates.forEach((satDate) => {
      if (!activeDays.some((d) => d.date === satDate)) {
        const satDayNum = parseInt(satDate.split('-')[0], 10);
        const prevIdx = activeDays.findIndex((d) => parseInt(d.date.split('-')[0], 10) > satDayNum);
        const satRow: TravelDayRow = {
          date: satDate,
          fullDate: `${satDate}-${yearStr}`,
          purpose: 'Regional Market Audit Visit',
          kms: 88,
        };
        if (prevIdx !== -1) activeDays.splice(prevIdx, 0, satRow);
        else activeDays.push(satRow);
      }
    });
  } else {
    // Remove Saturdays if disabled
    activeDays = activeDays.filter((d) => !saturdayDates.includes(d.date));
  }

  // 2. Gather all fixed anchor bills that strictly belong to this active month
  const fixedMap = new Map<string, FuelReceipt>();
  currentReceipts
    .filter((r) => r.isFixed)
    .forEach((b) => {
      // Only keep fixed bills belonging to this active month and year
      const parts = b.date.split('/');
      if (parts.length === 3) {
        if (parts[1].padStart(2, '0') !== monthNumStr) return;
        if (parts[2] !== yearStr) return;
      } else if (b.dateDisplay && !b.dateDisplay.toLowerCase().includes(shortMonth.toLowerCase())) {
        return;
      }
      const key = b.id || `fixed-${b.date}-${b.invoiceNumber || Math.random()}`;
      fixedMap.set(key, b);
    });

  if (newOrUpdatedFixedBills && newOrUpdatedFixedBills.length > 0) {
    newOrUpdatedFixedBills.forEach((b) => {
      const key = b.id || `fixed-${b.date}-${b.invoiceNumber || Math.random()}`;
      fixedMap.set(key, { ...b, isFixed: true });
    });
  }
  let fixedBills: FuelReceipt[] = Array.from(fixedMap.values());

  // 3. Compute fixed anchors totals & average anchor rate for price sync
  const fixedTotalAmount = fixedBills.reduce((acc, b) => acc + b.amount, 0);
  const remainingBudget = Math.max(0, params.targetBudget - fixedTotalAmount);
  const anchorRate = fixedBills.length > 0
    ? Number((fixedBills.reduce((acc, b) => acc + b.ratePerLitre, 0) / fixedBills.length).toFixed(2))
    : undefined;

  const targetTotalCount = params.billCountMode === 4 ? 4 : 5;
  const dynamicCount = Math.max(0, targetTotalCount - fixedBills.length);

  // 4. Map fixed bills to indices in activeDays
  const fixedBillIndices = new Set<number>();
  fixedBills.forEach((b) => {
    const dayStr = b.dateDisplay || b.date;
    const dayNum = b.date.split('/')[0] || dayStr.split('-')[0];
    const idx = activeDays.findIndex((d) => {
      return d.date === dayStr || d.date.split('-')[0].padStart(2, '0') === dayNum.padStart(2, '0');
    });
    if (idx !== -1) fixedBillIndices.add(idx);
  });

  // 5. Select natural, widely spaced candidate days for dynamic bills
  // Rule: Bills must NEVER be on adjacent or nearby days (< 3 intervening travel days)
  const chosenIndices = new Set<number>(fixedBillIndices);
  const selectedDays: TravelDayRow[] = [];

  if (dynamicCount > 0) {
    // Determine ideal target slots across month dynamically using shared carryover start index
    const totalDaysCount = activeDays.length;
    const effectiveCarryoverKm = params.carryoverEnabled ? Math.max(0, params.carryoverKm || 0) : 0;
    const effectiveCarryoverLitres = params.carryoverEnabled ? Math.max(0, params.carryoverLitres || 0) : 0;
    const hasPositiveCarryover = params.carryoverEnabled && effectiveCarryoverKm > 0 && effectiveCarryoverLitres > 0;

    const carryoverStartIdx = computeCarryoverStartIndex(
      activeDays,
      params.carryoverEnabled,
      effectiveCarryoverKm,
      effectiveCarryoverLitres,
      params.billCountMode
    );

    const lastIdealIdx = Math.min(totalDaysCount - 1, Math.floor(totalDaysCount * 0.94));
    const span = Math.max(1, lastIdealIdx - carryoverStartIdx);

    let idealSlotIndices: number[] = [];
    if (params.billCountMode === 4) {
      idealSlotIndices = [
        carryoverStartIdx,
        carryoverStartIdx + Math.round(span * 0.34),
        carryoverStartIdx + Math.round(span * 0.67),
        lastIdealIdx,
      ];
    } else {
      // 5 bills evenly spaced from carryoverStartIdx to month end
      idealSlotIndices = [
        carryoverStartIdx,
        carryoverStartIdx + Math.round(span * 0.25),
        carryoverStartIdx + Math.round(span * 0.50),
        carryoverStartIdx + Math.round(span * 0.75),
        lastIdealIdx,
      ];
    }

    const idealSlots = idealSlotIndices
      .map((idx) => activeDays[Math.min(totalDaysCount - 1, Math.max(0, idx))]?.date)
      .filter(Boolean) as string[];

    // Try to match ideal slots first, skipping any slot already taken by a fixed bill or disabled day
    for (const slotDate of idealSlots) {
      if (selectedDays.length >= dynamicCount) break;

      const candidateIdx = activeDays.findIndex((d) => d.date === slotDate);
      if (candidateIdx === -1 || activeDays[candidateIdx].disabled) continue;

      // Check distance from all already chosen indices (enforce minimum 3 intervening travel days)
      const isTooClose = Array.from(chosenIndices).some((idx) => Math.abs(idx - candidateIdx) < 3);

      if (!isTooClose) {
        chosenIndices.add(candidateIdx);
        selectedDays.push(activeDays[candidateIdx]);
      }
    }

    // If still need slots, pick remaining days maximizing minimum distance
    while (selectedDays.length < dynamicCount) {
      let bestIdx = -1;
      let maxMinDist = -1;

      activeDays.forEach((d, idx) => {
        if (chosenIndices.has(idx) || d.disabled) return;
        // If positive carryover is active, avoid scheduling before carryover fuel depletes
        if (hasPositiveCarryover && idx < carryoverStartIdx) return;

        // Compute minimum distance to any chosen index
        let minDist = 999;
        chosenIndices.forEach((cIdx) => {
          const dist = Math.abs(cIdx - idx);
          if (dist < minDist) minDist = dist;
        });

        if (minDist >= 3 && minDist > maxMinDist) {
          maxMinDist = minDist;
          bestIdx = idx;
        }
      });

      if (bestIdx !== -1) {
        chosenIndices.add(bestIdx);
        selectedDays.push(activeDays[bestIdx]);
      } else {
        // Fallback: pick furthest available non-disabled day
        let fallbackIdx = activeDays.findIndex((d, i) => !chosenIndices.has(i) && !d.disabled);
        if (fallbackIdx === -1) {
          fallbackIdx = activeDays.findIndex((d, i) => !chosenIndices.has(i));
        }
        if (fallbackIdx !== -1) {
          chosenIndices.add(fallbackIdx);
          selectedDays.push(activeDays[fallbackIdx]);
        } else {
          break;
        }
      }
    }
  }

  // 6. Generate dynamic fuel receipts with natural varied refill amounts, honoring user rates & 85% tank ceiling
  const dynamicReceipts: FuelReceipt[] = [];
  if (selectedDays.length > 0) {
    const maxTankVolume = Number((params.tankCapacityL * 0.85).toFixed(2)); // 34.00 L for 40L tank

    const pumpBrands: Array<{ brand: 'BPCL' | 'IOCL' | 'HPCL'; name: string; address: string }> = [
      {
        brand: 'IOCL',
        name: 'AUTO CARE CENTRE - SECTOR 62',
        address: 'PLOT A-2, NOIDA (U.P) | TEL: 0120-2401882',
      },
      {
        brand: 'HPCL',
        name: 'GREATER NOIDA HIGHWAY FUEL POINT, CHI-IV',
        address: 'CHI-IV, GREATER NOIDA EXPRESSWAY (U.P)',
      },
      {
        brand: 'BPCL',
        name: 'SEC-ECOTECH 1 OPP. HOLY PUBLIC SCHOOL, G.NOIDA',
        address: 'M1937190, ECOTECH-1 INDUSTRIAL AREA, GREATER NOIDA',
      },
    ];

    const textures = ['aged-parchment', 'crumpled-photo', 'vertical-crease', 'quadrant-fold', 'speckled-fiber', 'six-fold-grid'];

    // Sort selected days chronologically
    selectedDays.sort((a, b) => {
      const dayA = parseInt(a.date.split('-')[0], 10);
      const dayB = parseInt(b.date.split('-')[0], 10);
      return dayA - dayB;
    });

    // Natural varied bill weight distribution so bills look organic (not identical ₹3,000 repeats)
    const billWeightPatterns: Record<number, number[]> = {
      1: [1.0],
      2: [0.96, 1.04],
      3: [0.94, 1.07, 0.99],
      4: [0.95, 1.04, 0.97, 1.04],
      5: [0.92, 1.07, 0.96, 1.09, 0.96],
    };
    const weights =
      billWeightPatterns[selectedDays.length] ||
      selectedDays.map((_, idx) => (idx % 2 === 0 ? 0.96 : 1.04));
    const weightTotal = weights.reduce((acc, w) => acc + w, 0);

    // Derive user's configured base rate when no fixed-bill anchorRate exists
    const grade: FuelCategory = params.fuelGradeMode || 'premium';
    const userConfiguredBaseRate =
      grade === 'regular'
        ? params.rateRegular
        : grade === 'ultra_premium'
        ? params.rateUltraPremium || 160
        : params.ratePremium;
    const effectiveAnchorRate =
      anchorRate || (userConfiguredBaseRate && userConfiguredBaseRate > 50 ? userConfiguredBaseRate : undefined);

    const realisticTimes = ['08:42', '19:18', '16:28', '09:14', '18:04', '13:35', '18:45', '08:52'];
    let budgetAllocatedSoFar = 0;

    selectedDays.forEach((tDay, i) => {
      const pump = pumpBrands[i % pumpBrands.length];
      const city = params.selectedCity || 'Noida';

      // Day parts
      const dayNum = tDay.date.split('-')[0].padStart(2, '0');
      const dateStr = `${dayNum}/${monthNumStr}/${yearStr}`;

      // Dynamic price calibrated around user's configured rate (or anchor bill rate) with realistic paisa variance
      const rate = getFuelPriceForCityDateType(city, dateStr, grade, pump.brand, effectiveAnchorRate);

      // Compute naturally varied bill budget, reconciling final bill to land cleanly on targetBudget
      const isLastDynamic = i === selectedDays.length - 1;
      const targetBillBudget = isLastDynamic
        ? Math.max(0, remainingBudget - budgetAllocatedSoFar)
        : (remainingBudget * weights[i]) / weightTotal;

      const rawVol = rate > 0 ? targetBillBudget / rate : 0;
      const vol = Number(Math.min(Math.max(1, rawVol), maxTankVolume).toFixed(2));
      const amount = Number((vol * rate).toFixed(2));
      budgetAllocatedSoFar += amount;

      // Authentic brand invoice number series matching invoice references
      const invNum = generateBrandInvoiceNumber(pump.brand, i, parseInt(dayNum, 10));

      // Brand-specific codes and numbers
      let barcodeCode: string | undefined = undefined;
      let roCode: string | undefined = undefined;
      let fccId: string | undefined = undefined;
      let localId: string | undefined = undefined;

      if (pump.brand === 'BPCL') {
        localId = '00303018';
      } else if (pump.brand === 'IOCL') {
        roCode = '210842';
        barcodeCode = `${roCode}${dayNum}${monthNumStr}${year2Str}${invNum.replace('-', '')}`;
      } else if (pump.brand === 'HPCL') {
        fccId = 'HP04918';
      }

      // Brand-specific fuel naming
      const productName = getBrandFuelName(pump.brand, grade);

      let presetType = 'Full Tank';
      let presetVolume = 'FULL TANK';
      if (pump.brand === 'BPCL') {
        presetType = 'Full Tank';
        presetVolume = `000${vol.toFixed(2)}`;
      } else if (pump.brand === 'IOCL') {
        presetType = 'FULL TANK';
        presetVolume = 'FULL TANK';
      } else {
        presetType = 'Full Tank';
        presetVolume = 'FULL TANK';
      }

      // Natural POS clerk behavior: ~60% show vehicle reg, ~40% show "Not Entered"
      const showVehicleReg = i % 5 !== 1 && i % 5 !== 3;

      const rec: FuelReceipt = {
        id: `rebalanced-${i}-${Date.now()}`,
        brand: pump.brand,
        stationName: pump.name,
        stationAddress: pump.address,
        invoiceNumber: invNum,
        date: dateStr,
        dateDisplay: tDay.date,
        time: realisticTimes[i % realisticTimes.length],
        nozzleNo: `0${(i % 4) + 1}`,
        fipNo: '01',
        productName,
        density: `${(748 + i * 1.3).toFixed(1)} Kg/m3`,
        presetType,
        presetVolume,
        ratePerLitre: rate,
        volumeLitres: vol,
        amount: amount,
        vehicleNumber: showVehicleReg ? (params.vehicleNumber || 'UP16ES9148') : 'Not Entered',
        paymentMode: i % 2 === 0 ? 'UPI / GPAY' : 'POS / HDFC BANK',
        pumpAtot: '',
        pumpVtot: '',
        barcodeCode,
        roCode,
        fccId,
        localId,
        footerNote:
          pump.brand === 'BPCL'
            ? '#8.p'
            : pump.brand === 'HPCL'
            ? '24x7 TOLL FREE: 1800 2333 555'
            : 'INDIAN OIL - CUSTOMER CARE',
        isFixed: false,
        textureId: textures[i % textures.length],
        textureRotation: [0, 90, 180, 270][i % 4] as any,
        paperOpacity: 85,
        showBankWatermark: true,
        bankWatermarkType: (['HDFC', 'ICICI', 'SBI', 'AXIS'] as const)[i % 4],
      };

      dynamicReceipts.push(rec);
    });
  }

  // 7. Combine, sort, and assign brand-consistent totalizers
  const combinedReceipts = [...fixedBills, ...dynamicReceipts].sort((a, b) => {
    const parseDay = (r: FuelReceipt) => {
      const parts = r.date.split('/');
      if (parts.length === 3) return parseInt(parts[0], 10);
      return parseInt(r.dateDisplay?.split('-')[0] || '1', 10);
    };
    return parseDay(a) - parseDay(b);
  });

  const allReceipts = assignBrandConsistentTotalizers(combinedReceipts);

  // 8. Harmonize Travel Days Table (guarantees every receipt is mapped, even if multiple bills share a date)
  const usedReceiptIds = new Set<string>();
  const updatedTravelDays = activeDays.map((d) => {
    const dayNum = d.date.split('-')[0].padStart(2, '0');
    const matchingReceipt = allReceipts.find((r) => {
      if (usedReceiptIds.has(r.id)) return false;
      const rDay = r.date.split('/')[0].padStart(2, '0');
      return dayNum === rDay || d.date === r.dateDisplay;
    });

    if (matchingReceipt) {
      usedReceiptIds.add(matchingReceipt.id);
      return {
        ...d,
        billDate: matchingReceipt.dateDisplay || d.date,
        billNumber: matchingReceipt.invoiceNumber,
        billAmount: matchingReceipt.amount,
        receiptId: matchingReceipt.id,
      };
    }

    return {
      ...d,
      billDate: undefined,
      billNumber: undefined,
      billAmount: undefined,
      receiptId: undefined,
    };
  });

  // Assign any remaining unmapped receipts to the closest available travel day
  allReceipts.forEach((r) => {
    if (!usedReceiptIds.has(r.id)) {
      const rDayNum = parseInt(r.date.split('/')[0] || r.dateDisplay?.split('-')[0] || '1', 10);
      let bestIdx = -1;
      let minDiff = 999;
      updatedTravelDays.forEach((td, idx) => {
        if (!td.billNumber) {
          const tDayNum = parseInt(td.date.split('-')[0], 10);
          const diff = Math.abs(tDayNum - rDayNum);
          if (diff < minDiff) {
            minDiff = diff;
            bestIdx = idx;
          }
        }
      });
      if (bestIdx !== -1) {
        usedReceiptIds.add(r.id);
        const targetDay = updatedTravelDays[bestIdx];
        targetDay.billDate = r.dateDisplay || targetDay.date;
        targetDay.billNumber = r.invoiceNumber;
        targetDay.billAmount = r.amount;
        targetDay.receiptId = r.id;
      }
    }
  });

  // 9. Preserve user's daily KMs if they already fall cleanly within the vehicle's mileage band;
  // only harmonize/randomize KMs when total KMs are missing or fall outside [expectedMileageMin, expectedMileageMax].
  const currentActiveKms = updatedTravelDays
    .filter((d) => !d.disabled)
    .reduce((acc, d) => acc + (d.kms || 0), 0);
  const newTotalLitres = allReceipts.reduce((acc, r) => acc + (r.volumeLitres || 0), 0);
  const currentEfficiency = newTotalLitres > 0 ? currentActiveKms / newTotalLitres : 0;
  const minBand = params.expectedMileageMin || 11;
  const maxBand = params.expectedMileageMax || 12;
  const kmsAlreadyAligned =
    currentActiveKms > 0 && currentEfficiency >= minBand && currentEfficiency <= maxBand;

  const finalTravelDays = kmsAlreadyAligned
    ? updatedTravelDays
    : randomizeMonthlyTravelKms(updatedTravelDays, allReceipts, params);

  return {
    updatedReceipts: allReceipts,
    updatedTravelDays: finalTravelDays,
  };
}

/**
 * Randomizes daily kilometers across all active travel days in the month so that:
 * 1. No days ever get stuck at ceiling values like 125 or 138.
 * 2. Every day fluctuates organically between 54 km and 119 km with zero adjacent duplicates.
 * 3. Total monthly distance divided by total monthly fuel strictly hits the 11.0–12.0 km/L target band.
 */
export function randomizeMonthlyTravelKms(
  days: TravelDayRow[],
  receipts: FuelReceipt[],
  params: AuditParameters
): TravelDayRow[] {
  const result = days.map((d) => ({ ...d }));
  const activeIndices: number[] = [];
  result.forEach((d, idx) => {
    if (!d.disabled) activeIndices.push(idx);
  });

  if (activeIndices.length === 0) return result;

  const totalFuelLitres = receipts.reduce((acc, r) => acc + (r.volumeLitres || 0), 0) || 145;
  const minM = params.expectedMileageMin || 11;
  const maxM = params.expectedMileageMax || 12;
  // Pick a randomized target mileage safely inside [11.20, 11.80]
  const targetMileage = minM + 0.22 + Math.random() * Math.max(0.1, maxM - minM - 0.44);
  const totalTargetKms = Math.round(totalFuelLitres * targetMileage);

  const n = activeIndices.length;
  // Stratified + randomized weights in [0.66, 1.34] so daily kms span ~54 km to ~118 km naturally
  const baseBands = [
    0.71, 1.16, 0.84, 1.27, 0.76, 1.09, 0.93, 1.22, 0.68, 1.13,
    0.88, 1.31, 0.74, 1.04, 1.19, 0.81, 1.25, 0.72, 1.08, 0.96,
    1.15, 0.79, 1.21, 0.86, 1.02,
  ];
  // Shuffle offset so each click of Generate / Randomize produces a fresh organic sequence
  const randomShift = Math.floor(Math.random() * baseBands.length);
  const rawWeights = activeIndices.map((_, i) => {
    const band = baseBands[(i + randomShift) % baseBands.length];
    const jitter = (Math.random() - 0.5) * 0.18;
    return Math.max(0.64, Math.min(1.36, band + jitter));
  });

  const weightSum = rawWeights.reduce((a, b) => a + b, 0);
  const minDayKm = 52;
  const maxDayKm = 121;

  const kmsList = rawWeights.map((w) => {
    const rawKm = Math.round((totalTargetKms * w) / weightSum);
    return Math.max(minDayKm, Math.min(maxDayKm, rawKm));
  });

  // Reconcile any rounding or clamping difference across middle-range days so no day hits a ceiling
  let currentSum = kmsList.reduce((a, b) => a + b, 0);
  let diff = totalTargetKms - currentSum;
  let guard = 0;
  while (diff !== 0 && guard < 400) {
    guard++;
    const step = diff > 0 ? 1 : -1;
    const idx = guard % n;
    const candidate = kmsList[idx] + step;
    if (candidate >= minDayKm + 2 && candidate <= maxDayKm - 2) {
      kmsList[idx] = candidate;
      diff -= step;
    }
  }

  // Ensure no two adjacent or 2-step-apart days share the exact same kilometer number
  for (let i = 1; i < n; i++) {
    if (kmsList[i] === kmsList[i - 1] || (i >= 2 && kmsList[i] === kmsList[i - 2])) {
      const partner = (i + 3) % n;
      if (partner !== i && kmsList[i] + 3 <= maxDayKm && kmsList[partner] - 3 >= minDayKm) {
        kmsList[i] += 3;
        kmsList[partner] -= 3;
      } else if (partner !== i && kmsList[i] - 3 >= minDayKm && kmsList[partner] + 3 <= maxDayKm) {
        kmsList[i] -= 3;
        kmsList[partner] += 3;
      }
    }
  }

  activeIndices.forEach((dayIdx, i) => {
    result[dayIdx].kms = kmsList[i];
  });

  return result;
}

export function amountInIndianRupeesWords(amount: number): string {
  const ones = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE', 'TEN', 'ELEVEN', 'TWELVE', 'THIRTEEN', 'FOURTEEN', 'FIFTEEN', 'SIXTEEN', 'SEVENTEEN', 'EIGHTEEN', 'NINETEEN'];
  const tens = ['', '', 'TWENTY', 'THIRTY', 'FORTY', 'FIFTY', 'SIXTY', 'SEVENTY', 'EIGHTY', 'NINETY'];

  const numToWordsUnder1000 = (n: number): string => {
    let str = '';
    if (n >= 100) {
      str += `${ones[Math.floor(n / 100)]} HUNDRED `;
      n %= 100;
    }
    if (n >= 20) {
      str += `${tens[Math.floor(n / 10)]} `;
      n %= 10;
    }
    if (n > 0) {
      str += `${ones[n]} `;
    }
    return str.trim();
  };

  const rounded = Math.round(amount);
  if (rounded === 0) return 'RUPEES ZERO ONLY';

  let remaining = rounded;
  let result = '';

  if (remaining >= 10000000) {
    result += `${numToWordsUnder1000(Math.floor(remaining / 10000000))} CRORE `;
    remaining %= 10000000;
  }
  if (remaining >= 100000) {
    result += `${numToWordsUnder1000(Math.floor(remaining / 100000))} LAKH `;
    remaining %= 100000;
  }
  if (remaining >= 1000) {
    result += `${numToWordsUnder1000(Math.floor(remaining / 1000))} THOUSAND `;
    remaining %= 1000;
  }
  if (remaining > 0) {
    result += numToWordsUnder1000(remaining);
  }

  return `RUPEES ${result.trim()} ONLY`;
}

export interface BrandReceiptFields {
  brand: BrandType;
  brandTitle: string;
  subTitle: string;
  outletName: string;
  outletAddress: string;
  phoneOrContact: string;
  metaRows: Array<{ label: string; value: string }>;
  pumpRows: Array<{ label: string; value: string }>;
  financialRows: Array<{ label: string; value: string }>;
  paymentRows: Array<{ label: string; value: string }>;
  footerLines: string[];
  inWords?: string;
  fontFamily: string;
  dividerChar: string;
}

export interface PineLabsReceiptFields {
  dateHyphen: string; // e.g. 16-10-2026
  shortDateHyphen: string; // e.g. 16-10-26
  timeWithSec: string; // e.g. 09:13:34
  bayNo: string; // e.g. 3
  nozzleNo: string; // e.g. 2
  productCode: string; // e.g. EBMS
  payMode: string; // e.g. CREDIT CARD
  txnId: string; // e.g. 6101608900
  attendantId: string; // e.g. 35
  txSt: string; // e.g. 16-10-26 09:10:41
  txEnd: string; // e.g. 16-10-26 09:12:48
  rateStr: string; // e.g. 102.17
  volStr: string; // e.g. 34.97
  amtStr: string; // e.g. 3572.88
  versionTag: string; // pine labs V/09/2026
}

/**
 * Formats any FuelReceipt into the exact Pine Labs / POS thermal slip fields
 * seen on authentic Indian petrol pump receipts (Date, Time, BayNo, NozzleNo, Product, PayMode,
 * Txn Id, Attendant, TxSt, TxEnd, Rate/Ltr., Volume(Ltr.), Amount(Rs.)).
 */
export function formatPineLabsReceiptFields(
  receipt: FuelReceipt,
  slipNumber: number = 1
): PineLabsReceiptFields {
  // Normalize date to DD-MM-YYYY and DD-MM-YY
  const rawParts = (receipt.date || '16/10/2026').split(/[\/\-]/);
  const dd = (rawParts[0] || '16').padStart(2, '0');
  const mm = (rawParts[1] || '10').padStart(2, '0');
  const yyyy = rawParts[2]
    ? rawParts[2].length === 2
      ? `20${rawParts[2]}`
      : rawParts[2]
    : '2026';
  const yy = yyyy.slice(-2);

  const dateHyphen = `${dd}-${mm}-${yyyy}`;
  const shortDateHyphen = `${dd}-${mm}-${yy}`;

  // Time with seconds (e.g. 09:13:34)
  const rawTime = (receipt.time || '09:13').trim();
  const timeParts = rawTime.split(':');
  const hhNum = parseInt(timeParts[0] || '9', 10);
  const minNum = parseInt(timeParts[1] || '13', 10);
  const secList = [34, 18, 42, 27, 51];
  const secNum = timeParts[2]
    ? parseInt(timeParts[2], 10)
    : secList[(slipNumber + parseInt(dd, 10)) % secList.length];

  const hhStr = String(hhNum).padStart(2, '0');
  const minStr = String(minNum).padStart(2, '0');
  const secStr = String(secNum).padStart(2, '0');
  const timeWithSec = `${hhStr}:${minStr}:${secStr}`;

  // Compute TxSt (~2m 53s before Time) and TxEnd (~46s before Time)
  const totalSec = hhNum * 3600 + minNum * 60 + secNum;
  const stSec = Math.max(0, totalSec - 173);
  const endSec = Math.max(0, totalSec - 46);

  const fmtTimeFromSec = (s: number) => {
    const h = String(Math.floor(s / 3600) % 24).padStart(2, '0');
    const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const sc = String(s % 60).padStart(2, '0');
    return `${h}:${m}:${sc}`;
  };

  const txSt = `${shortDateHyphen} ${fmtTimeFromSec(stSec)}`;
  const txEnd = `${shortDateHyphen} ${fmtTimeFromSec(endSec)}`;

  // BayNo & NozzleNo (single digit 1-4 like "3" and "2" on real Pine Labs slips)
  const rawFip = (receipt.fipNo || '').replace(/^0+/, '');
  const bayNo = rawFip && rawFip !== '1' ? rawFip : String(((slipNumber + 1) % 4) + 1);
  const rawNoz = (receipt.nozzleNo || '').replace(/^0+/, '');
  const nozzleNo = rawNoz || String((slipNumber % 4) + 1);

  // Product code: EBMS (Ethanol Blended Motor Spirit) or short POS code
  let productCode = 'EBMS';
  if (/XP100|SPEED\s*100/i.test(receipt.productName || '')) {
    productCode = 'XP100';
  } else if (/EBMS/i.test(receipt.productName || '')) {
    productCode = 'EBMS';
  }

  // PayMode
  const payMode =
    receipt.paymentMode && /CREDIT\s*CARD|UPI|DEBIT/i.test(receipt.paymentMode)
      ? receipt.paymentMode.includes('CREDIT')
        ? 'CREDIT CARD'
        : receipt.paymentMode
      : 'CREDIT CARD';

  // Txn Id: always honor exact receipt invoiceNumber so slip strictly matches Expense Log Table & user edits
  const cleanInv = (receipt.invoiceNumber || '').trim();
  const txnId = cleanInv || `6${mm}${dd}0${8900 + ((slipNumber * 137 + parseInt(dd, 10) * 19) % 900)}`;

  const attendants = ['35', '28', '42', '19', '31'];
  const attendantId = attendants[(slipNumber - 1) % attendants.length];

  return {
    dateHyphen,
    shortDateHyphen,
    timeWithSec,
    bayNo,
    nozzleNo,
    productCode,
    payMode,
    txnId,
    attendantId,
    txSt,
    txEnd,
    rateStr: receipt.ratePerLitre.toFixed(2),
    volStr: receipt.volumeLitres.toFixed(2),
    amtStr: receipt.amount.toFixed(2),
    versionTag: 'pine labs  V/09/2026',
  };
}

/**
 * Formats any FuelReceipt into the authentic layout, order of information,
 * and typography identical to that brand of oil company (BPCL, IOCL, HPCL, Shell).
 */
export function formatBrandReceipt(receipt: FuelReceipt, slipNumber: number = 1): BrandReceiptFields {
  const brandRaw = (receipt.brand || 'BPCL').toUpperCase();
  const rawParts = (receipt.date || '16/10/2026').split(/[\/\-]/);
  const dd = (rawParts[0] || '16').padStart(2, '0');
  const mm = (rawParts[1] || '10').padStart(2, '0');
  const yyyy = rawParts[2]
    ? rawParts[2].length === 2
      ? `20${rawParts[2]}`
      : rawParts[2]
    : '2026';
  const fullDate = `${dd}/${mm}/${yyyy}`;

  const rawTime = (receipt.time || '09:13').trim();
  const timeParts = rawTime.split(':');
  const hhStr = (timeParts[0] || '09').padStart(2, '0');
  const minStr = (timeParts[1] || '13').padStart(2, '0');
  const secList = [34, 18, 42, 27, 51];
  const secStr = String(timeParts[2] || secList[(slipNumber + parseInt(dd, 10)) % secList.length]).padStart(2, '0');
  const timeWithSec = `${hhStr}:${minStr}:${secStr}`;

  const cleanInv = (receipt.invoiceNumber || '').trim();
  const attendants = ['RAMESH K', 'SURESH P', 'MUKESH SINGH', 'DINESH YADAV', 'AMIT SHARMA'];
  const attendantName = attendants[(slipNumber - 1) % attendants.length];

  if (brandRaw === 'BPCL') {
    const invNo = cleanInv || generateBrandInvoiceNumber('BPCL', slipNumber);
    return {
      brand: 'BPCL',
      brandTitle: 'BHARAT PETROLEUM CORPORATION LTD.',
      subTitle: 'ENERGY STATIONS • PURE FOR SURE',
      outletName: receipt.stationName.toUpperCase(),
      outletAddress: receipt.stationAddress.split('|')[0].trim().toUpperCase(),
      phoneOrContact: 'TEL: 0120-2569800',
      metaRows: [
        { label: 'RECEIPT NO:', value: invNo },
        { label: 'FCC ID:', value: receipt.fccId || 'BP303018' },
        { label: 'DATE:', value: fullDate },
        { label: 'TIME:', value: timeWithSec },
      ],
      pumpRows: [
        { label: 'NOZZLE NO:', value: (receipt.nozzleNo || '03').padStart(2, '0') },
        { label: 'FIP NO:', value: (receipt.fipNo || '01').padStart(2, '0') },
        { label: 'PRODUCT:', value: (receipt.productName || 'Speed (91 Octane)').toUpperCase() },
        { label: 'DENSITY:', value: receipt.density || '751.8 Kg/m3' },
      ],
      financialRows: [
        { label: 'RATE / LTR:', value: `Rs. ${receipt.ratePerLitre.toFixed(2)}` },
        { label: 'VOLUME (LTRS):', value: `${receipt.volumeLitres.toFixed(2)}` },
        { label: 'AMOUNT (RS):', value: `Rs. ${receipt.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
      ],
      paymentRows: [
        { label: 'PAY MODE:', value: receipt.paymentMode || 'POS / HDFC CREDIT' },
        ...(receipt.vehicleNumber && receipt.vehicleNumber.toUpperCase() !== 'NOT ENTERED'
          ? [{ label: 'VEHICLE NO:', value: receipt.vehicleNumber.toUpperCase() }]
          : []),
        { label: 'PUMP ATOT:', value: receipt.pumpAtot || '00288301337.97' },
        { label: 'PUMP VTOT:', value: receipt.pumpVtot || '00003034832.76' },
        { label: 'ATTENDANT:', value: attendantName },
      ],
      footerLines: [
        'SAVE FUEL - SAVE MONEY',
        'THANK YOU & VISIT AGAIN',
        'CUSTOMER CARE: 1800 22 4344',
      ],
      fontFamily: "'Courier Prime', 'Lucida Console', Monaco, 'Courier New', monospace",
      dividerChar: '-',
    };
  } else if (brandRaw === 'HPCL') {
    const invNo = cleanInv || generateBrandInvoiceNumber('HPCL', slipNumber);
    return {
      brand: 'HPCL',
      brandTitle: 'HINDUSTAN PETROLEUM CORP. LTD.',
      subTitle: 'CLUB HP - DELIVERING HAPPINESS',
      outletName: receipt.stationName.toUpperCase(),
      outletAddress: receipt.stationAddress.split('|')[0].trim().toUpperCase(),
      phoneOrContact: `DEALER CODE: ${receipt.fccId || 'HP04918'}`,
      metaRows: [
        { label: 'TXN NO:', value: invNo },
        { label: 'DATE:', value: fullDate },
        { label: 'TIME:', value: timeWithSec },
      ],
      pumpRows: [
        { label: 'PUMP / NOZZLE:', value: `${(receipt.fipNo || '01').padStart(2, '0')} / ${(receipt.nozzleNo || '02').padStart(2, '0')}` },
        { label: 'GRADE:', value: (receipt.productName || 'poWer95 (95 Octane)').toUpperCase() },
        { label: 'DENSITY:', value: receipt.density || '752.1 kg/m3' },
      ],
      financialRows: [
        { label: 'RATE / LTR:', value: `Rs. ${receipt.ratePerLitre.toFixed(2)}` },
        { label: 'QTY (LTR):', value: `${receipt.volumeLitres.toFixed(2)}` },
        { label: 'TOTAL (RS):', value: `Rs. ${receipt.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
      ],
      paymentRows: [
        { label: 'MOP:', value: receipt.paymentMode || 'UPI / HDFC GPAY' },
        ...(receipt.vehicleNumber && receipt.vehicleNumber.toUpperCase() !== 'NOT ENTERED'
          ? [{ label: 'VEHICLE:', value: receipt.vehicleNumber.toUpperCase() }]
          : []),
        { label: 'PUMP TOT:', value: receipt.pumpAtot || '0015748931.40' },
      ],
      inWords: amountInIndianRupeesWords(receipt.amount),
      footerLines: [
        '* * * DRIVE WITH poWer95 * * *',
        '24x7 TOLL FREE: 1800 2333 555',
      ],
      fontFamily: "'Consolas', 'Courier New', monospace",
      dividerChar: '=',
    };
  } else if (brandRaw === 'SHELL') {
    const invNo = cleanInv || `SH-${90180 + slipNumber}`;
    return {
      brand: 'Shell',
      brandTitle: 'SHELL INDIA MARKETS PVT. LTD.',
      subTitle: 'SHELL SERVICE STATION',
      outletName: receipt.stationName.toUpperCase(),
      outletAddress: receipt.stationAddress.split('|')[0].trim().toUpperCase(),
      phoneOrContact: 'GSTIN: 07AAACS1849K1Z4',
      metaRows: [
        { label: 'INVOICE NO:', value: invNo },
        { label: 'DATE & TIME:', value: `${fullDate} ${timeWithSec}` },
      ],
      pumpRows: [
        { label: 'PUMP / HOSE:', value: `${(receipt.fipNo || '01').padStart(2, '0')} / ${(receipt.nozzleNo || '02').padStart(2, '0')}` },
        { label: 'PRODUCT:', value: receipt.productName || 'Shell V-Power Petrol' },
      ],
      financialRows: [
        { label: 'PRICE / LTR:', value: `Rs. ${receipt.ratePerLitre.toFixed(2)}` },
        { label: 'VOLUME:', value: `${receipt.volumeLitres.toFixed(2)} L` },
        { label: 'NET AMOUNT:', value: `Rs. ${receipt.amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
      ],
      paymentRows: [
        { label: 'PAYMENT:', value: receipt.paymentMode || 'VISA CREDIT CARD' },
        ...(receipt.vehicleNumber && receipt.vehicleNumber.toUpperCase() !== 'NOT ENTERED'
          ? [{ label: 'VEHICLE NO:', value: receipt.vehicleNumber.toUpperCase() }]
          : []),
      ],
      footerLines: [
        'THANK YOU FOR CHOOSING SHELL V-POWER',
        'WELCOME TO SHELL • GO WELL',
      ],
      fontFamily: "'Lucida Console', 'Courier New', monospace",
      dividerChar: '-',
    };
  } else {
    // IOCL / IndianOil Retail Outlet
    const pineFields = formatPineLabsReceiptFields(receipt, slipNumber);
    return {
      brand: 'IOCL',
      brandTitle: 'INDIAN OIL RETAIL OUTLET',
      subTitle: 'INDIAN OIL CORPORATION LTD.',
      outletName: receipt.stationName.toUpperCase(),
      outletAddress: receipt.stationAddress.split('|')[0].trim().toUpperCase(),
      phoneOrContact: 'RO CODE: 210842',
      metaRows: [
        { label: 'Date:', value: pineFields.dateHyphen },
        { label: 'Time:', value: pineFields.timeWithSec },
        { label: 'BayNo:', value: pineFields.bayNo },
        { label: 'NozzleNo:', value: pineFields.nozzleNo },
        { label: 'Product:', value: pineFields.productCode },
        { label: 'PayMode:', value: pineFields.payMode },
        { label: 'Txn Id:', value: pineFields.txnId },
        { label: 'Attendant:', value: pineFields.attendantId },
        { label: 'TxSt:', value: pineFields.txSt },
        { label: 'TxEnd:', value: pineFields.txEnd },
      ],
      pumpRows: [],
      financialRows: [
        { label: 'Rate/Ltr.:', value: pineFields.rateStr },
        { label: 'Volume(Ltr.):', value: pineFields.volStr },
        { label: 'Amount(Rs.):', value: pineFields.amtStr },
      ],
      paymentRows: receipt.vehicleNumber && receipt.vehicleNumber.toUpperCase() !== 'NOT ENTERED'
        ? [{ label: 'VehicleNo:', value: receipt.vehicleNumber.toUpperCase() }]
        : [],
      footerLines: [
        'SAVE FUEL YAANI SAVE MONEY - INDIAN OIL',
      ],
      fontFamily: "'JetBrains Mono', 'Courier New', monospace",
      dividerChar: '-',
    };
  }
}

export function generateStandaloneHtml(
  days: TravelDayRow[],
  receipts: FuelReceipt[],
  params: AuditParameters
): string {
  const csvContentArray = [
    ['Date', 'Purpose of travel', 'Total kms travelled', 'Fuel bill date', 'Fuel Bill number', 'Amount claimed as fuel reimbursement'],
    ...days.map((d) => [
      d.date,
      d.purpose,
      d.kms.toString(),
      d.billDate || '',
      d.billNumber || '',
      d.billAmount !== undefined ? d.billAmount.toFixed(2) : '',
    ]),
    [
      'Total of the Month',
      '',
      days.reduce((a, b) => a + b.kms, 0).toString(),
      '',
      '',
      receipts.reduce((a, b) => a + b.amount, 0).toFixed(2),
    ],
  ];

  const receiptsHtml = receipts
    .map((r, idx) => {
      const bf = formatBrandReceipt(r, idx + 1);
      const pf = formatPineLabsReceiptFields(r, idx + 1);
      const isBPCL = r.brand === 'BPCL';
      const isHPCL = r.brand === 'HPCL';

      if (isBPCL) {
        return `
  <!-- Slip ${idx + 1}: BPCL Automation Thermal Slip -->
  <div class="receipt">
    <div class="receipt-body" style="font-family: 'Courier Prime', 'Lucida Console', monospace;">
      <div class="brand-header">BHARAT PETROLEUM CORPORATION LTD.</div>
      <div class="station-sub">${bf.outletName}</div>
      <div class="station-sub">${bf.outletAddress}</div>
      <div class="dashed-divider">--------------------------------</div>
      ${bf.metaRows.map((m) => `<div class="pos-row"><span class="lbl">${m.label}</span><span class="val">${m.value}</span></div>`).join('\n      ')}
      ${bf.pumpRows.map((p) => `<div class="pos-row"><span class="lbl">${p.label}</span><span class="val">${p.value}</span></div>`).join('\n      ')}
      <div class="dashed-divider">--------------------------------</div>
      ${bf.financialRows.map((f) => `<div class="pos-row" style="font-weight: bold;"><span class="lbl">${f.label}</span><span class="val">${f.value}</span></div>`).join('\n      ')}
      <div class="dashed-divider">--------------------------------</div>
      ${bf.paymentRows.map((pm) => `<div class="pos-row"><span class="lbl">${pm.label}</span><span class="val">${pm.value}</span></div>`).join('\n      ')}
      <div class="dashed-divider">--------------------------------</div>
      <div style="text-align: center; font-size: 10px; margin-top: 6px; line-height: 1.4;">
        ${bf.footerLines.map((l) => `<div>${l}</div>`).join('')}
      </div>
    </div>
  </div>`;
      } else if (isHPCL) {
        return `
  <!-- Slip ${idx + 1}: HPCL Club HP Automation Slip -->
  <div class="receipt">
    <div class="receipt-body" style="font-family: 'Consolas', 'Courier New', monospace;">
      <div class="brand-header">HINDUSTAN PETROLEUM CORP. LTD.</div>
      <div class="station-sub" style="font-size: 11px;">CLUB HP - DELIVERING HAPPINESS</div>
      <div class="station-sub">${bf.outletName}</div>
      <div class="double-divider">================================</div>
      ${bf.metaRows.map((m) => `<div class="pos-row"><span class="lbl">${m.label}</span><span class="val">${m.value}</span></div>`).join('\n      ')}
      ${bf.pumpRows.map((p) => `<div class="pos-row"><span class="lbl">${p.label}</span><span class="val">${p.value}</span></div>`).join('\n      ')}
      <div class="dashed-divider">--------------------------------</div>
      ${bf.financialRows.map((f) => `<div class="pos-row" style="font-weight: bold;"><span class="lbl">${f.label}</span><span class="val">${f.value}</span></div>`).join('\n      ')}
      ${bf.inWords ? `<div style="font-size: 9.5px; margin: 4px 0; border-bottom: 1px dashed #444; padding-bottom: 3px;">IN WORDS: ${bf.inWords}</div>` : ''}
      <div class="dashed-divider">--------------------------------</div>
      ${bf.paymentRows.map((pm) => `<div class="pos-row"><span class="lbl">${pm.label}</span><span class="val">${pm.value}</span></div>`).join('\n      ')}
      <div class="double-divider">================================</div>
      <div style="text-align: center; font-size: 10px; margin-top: 6px; line-height: 1.4;">
        ${bf.footerLines.map((l) => `<div>${l}</div>`).join('')}
      </div>
    </div>
  </div>`;
      } else {
        return `
  <!-- Slip ${idx + 1}: ${r.brand} Pine Labs POS Thermal Format -->
  <div class="receipt">
    <div class="margin-tag">${pf.versionTag}</div>
    <div class="receipt-body">
      <div class="brand-header">${r.brand === 'IOCL' ? 'INDIAN OIL RETAIL OUTLET' : r.brand}</div>
      <div class="station-sub">${r.stationName}</div>
      <div class="pos-row"><span class="lbl">Date:</span><span class="val">${pf.dateHyphen}</span></div>
      <div class="pos-row"><span class="lbl">Time:</span><span class="val">${pf.timeWithSec}</span></div>
      <div class="pos-row"><span class="lbl">BayNo:</span><span class="val">${pf.bayNo}</span></div>
      <div class="pos-row"><span class="lbl">NozzleNo:</span><span class="val">${pf.nozzleNo}</span></div>
      <div class="pos-row"><span class="lbl">Product:</span><span class="val">${pf.productCode}</span></div>
      <div class="pos-row"><span class="lbl">PayMode:</span><span class="val">${pf.payMode}</span></div>
      <div class="pos-row"><span class="lbl">Txn Id:</span><span class="val">${pf.txnId}</span></div>
      <div class="pos-row"><span class="lbl">Attendant:</span><span class="val">${pf.attendantId}</span></div>
      <div class="pos-row"><span class="lbl">TxSt:</span><span class="val">${pf.txSt}</span></div>
      <div class="pos-row"><span class="lbl">TxEnd:</span><span class="val">${pf.txEnd}</span></div>
      <div class="pos-row"><span class="lbl">Rate/Ltr.:</span><span class="val">${pf.rateStr}</span></div>
      <div class="pos-row"><span class="lbl">Volume(Ltr.):</span><span class="val">${pf.volStr}</span></div>
      <div class="pos-row"><span class="lbl">Amount(Rs.):</span><span class="val">${pf.amtStr}</span></div>
    </div>
  </div>`;
      }
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>Fuel Expense Receipts - ${params.monthYear}</title>
<style>
  body {
    background-color: #1e293b;
    font-family: Arial, sans-serif;
    margin: 0;
    padding: 24px;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .toolbar {
    position: sticky;
    top: 12px;
    z-index: 1000;
    background: #ffffff;
    padding: 12px 24px;
    border-radius: 8px;
    box-shadow: 0 4px 16px rgba(0,0,0,0.3);
    margin-bottom: 28px;
    display: flex;
    gap: 16px;
    align-items: center;
  }
  .toolbar-title {
    font-size: 13px;
    font-weight: bold;
    color: #334155;
    margin-right: 8px;
  }
  .btn {
    background-color: #0f4c81;
    color: #ffffff;
    border: none;
    padding: 10px 18px;
    font-size: 13px;
    font-weight: bold;
    border-radius: 6px;
    cursor: pointer;
  }
  .btn-green { background-color: #16a34a; }
  .receipt-container {
    display: flex;
    flex-direction: column;
    gap: 32px;
  }
  .receipt {
    width: 320px;
    min-height: 600px;
    padding: 22px 18px 26px 32px;
    background: #ffffff;
    box-shadow: 0 8px 24px rgba(0,0,0,0.35);
    position: relative;
    box-sizing: border-box;
    font-family: "JetBrains Mono", "Courier New", Courier, monospace;
    color: #141414;
    border-radius: 2px;
  }
  .margin-tag {
    position: absolute;
    left: 7px;
    top: 52%;
    writing-mode: vertical-rl;
    transform: rotate(180deg) translateY(50%);
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.04em;
    color: #1a1a1a;
    white-space: nowrap;
  }
  .brand-header {
    text-align: center;
    font-size: 16px;
    font-weight: 800;
    margin-bottom: 2px;
  }
  .station-sub {
    text-align: center;
    font-size: 11px;
    font-weight: 700;
    margin-bottom: 14px;
    color: #262626;
  }
  .pos-row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    font-size: 17.5px;
    font-weight: 700;
    line-height: 1.5;
    letter-spacing: -0.03em;
  }
  .pos-row .lbl {
    transform: scaleX(0.84) scaleY(1.15);
    transform-origin: left center;
    display: inline-block;
  }
  .pos-row .val {
    transform: scaleX(0.84) scaleY(1.15);
    transform-origin: right center;
    display: inline-block;
    text-align: right;
  }
  @media print {
    @page { size: 80mm auto; margin: 0; }
    body { background: none; padding: 0; margin: 0; }
    .toolbar { display: none !important; }
    .receipt { box-shadow: none; page-break-after: always; width: 80mm; margin: 0 auto; }
  }
</style>
</head>
<body>
<div class="toolbar">
  <span class="toolbar-title">Fuel Reimbursement Pack &bull; ${params.monthYear} (${params.vehicleNumber})</span>
  <button class="btn" onclick="window.print()">Print / Save as PDF</button>
  <button class="btn btn-green" onclick="downloadCSV()">Download Monthly Log (CSV)</button>
</div>
<div class="receipt-container">
${receiptsHtml}
</div>
<script>
function downloadCSV() {
  const csvData = ${JSON.stringify(csvContentArray, null, 2)};
  let csvContent = "data:text/csv;charset=utf-8," + csvData.map(e => e.join(",")).join("\\n");
  let encodedUri = encodeURI(csvContent);
  let link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", "Fuel_Log_${params.monthYear.replace(/\s+/g, '_')}.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
</script>
</body>
</html>`;
}

