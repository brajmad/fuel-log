import { TravelDayRow, FuelReceipt, AuditParameters, PreviousMonthLog } from '../types/audit';
import { getMandatoryBrandLogo } from './brandLogos';
import { getRandomRotation, DEFAULT_PAPER_TEXTURES, PaperTexture } from './textureLibrary';
import { getFuelPriceForCityDateType } from './auditEngine';
import { AUGUST_CLOSING_CARRYOVER, SEPTEMBER_CLOSING_CARRYOVER } from '../data/september2026Preset';

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export interface MonthYearInfo {
  year: number;
  monthIndex: number; // 0 to 11
  monthName: string;
  shortMonth: string;
  monthYear: string;
  daysInMonth: number;
}

/**
 * Parses a month-year string like "September 2026", "Oct 2026", "2026-10", or "October 2026"
 */
export function parseMonthYear(monthYearStr: string): MonthYearInfo {
  const now = new Date();
  let year = now.getFullYear();
  let monthIndex = now.getMonth();

  if (monthYearStr && typeof monthYearStr === 'string') {
    const clean = monthYearStr.trim();
    // Try "Month YYYY" or "Mmm YYYY"
    const parts = clean.split(/[\s\-_,]+/);
    if (parts.length >= 2) {
      const p0 = parts[0];
      const p1 = parts[1];

      // Check if p0 is year or month
      if (/^\d{4}$/.test(p0)) {
        year = parseInt(p0, 10);
        // p1 is month
        const mNum = parseInt(p1, 10);
        if (!isNaN(mNum) && mNum >= 1 && mNum <= 12) {
          monthIndex = mNum - 1;
        } else {
          const found = MONTH_NAMES.findIndex(
            (m) => m.toLowerCase().startsWith(p1.toLowerCase())
          );
          if (found !== -1) monthIndex = found;
        }
      } else {
        // p0 is month, p1 is year
        const yNum = parseInt(p1, 10);
        if (!isNaN(yNum) && yNum >= 2000 && yNum <= 2040) {
          year = yNum;
        }
        const found = MONTH_NAMES.findIndex(
          (m) => m.toLowerCase().startsWith(p0.toLowerCase())
        );
        if (found !== -1) monthIndex = found;
      }
    }
  }

  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthName = MONTH_NAMES[monthIndex];
  const shortMonth = SHORT_MONTH_NAMES[monthIndex];

  return {
    year,
    monthIndex,
    monthName,
    shortMonth,
    monthYear: `${monthName} ${year}`,
    daysInMonth,
  };
}

export function formatMonthYear(year: number, monthIndex: number): string {
  const safeMonth = ((monthIndex % 12) + 12) % 12;
  return `${MONTH_NAMES[safeMonth]} ${year}`;
}

export function getPreviousMonthInfo(info: MonthYearInfo): MonthYearInfo {
  let prevMonth = info.monthIndex - 1;
  let prevYear = info.year;
  if (prevMonth < 0) {
    prevMonth = 11;
    prevYear -= 1;
  }
  return parseMonthYear(`${MONTH_NAMES[prevMonth]} ${prevYear}`);
}

export function getNextMonthInfo(info: MonthYearInfo): MonthYearInfo {
  let nextMonth = info.monthIndex + 1;
  let nextYear = info.year;
  if (nextMonth > 11) {
    nextMonth = 0;
    nextYear += 1;
  }
  return parseMonthYear(`${MONTH_NAMES[nextMonth]} ${nextYear}`);
}

/**
 * Returns authentic closing fuel carryover numbers for any selected month.
 * Specifically, selecting October 2026 pulls the locked September 2026 closing numbers
 * (ending 30-Sep Bill R-7385, 28.39 L, 85 km driven post-refill, leaving 21.18 L / ~249 km carryover).
 */
export function getClosingCarryoverForMonth(year: number, monthIndex: number): PreviousMonthLog {
  if (year === 2026 && monthIndex === 9) {
    // October 2026 -> locked September 2026 numbers
    return SEPTEMBER_CLOSING_CARRYOVER;
  }
  if (year === 2026 && monthIndex === 8) {
    // September 2026 -> August 2026 numbers
    return AUGUST_CLOSING_CARRYOVER;
  }

  // General monthly dynamic calculation
  const info = parseMonthYear(`${MONTH_NAMES[monthIndex]} ${year}`);
  const prevInfo = getPreviousMonthInfo(info);
  return {
    monthName: prevInfo.monthYear,
    closingBillDate: `28-${prevInfo.shortMonth}-${prevInfo.year}`,
    closingBillStation: 'BPCL Sec-Ecotech 1',
    closingFuelVolumeL: 33.5,
    carryoverRemainingLitres: 24.5,
    carryoverEstimatedKm: 288,
  };
}

// Rich NCR Business Travel Purposes Pool categorized by business month cycle
export const EARLY_MONTH_PURPOSES = [
  'Partner Meeting',
  'Product Demo',
  'Survey Travel',
  'Customer Follow-up',
  'Territory Field Visit',
  'Strategic Partner Alignment',
  'Distributor Connect Meeting',
  'Field Feasibility Survey',
  'Product Demo & Onboarding',
  'Commercial Area Scoping',
];

export const MID_MONTH_PURPOSES = [
  'Branch Review',
  'Client Escalation Meeting',
  'Product Feedback',
  'Team Market Visit',
  'Client Visit',
  'Site Survey & Client Escalation',
  'Customer Service Review',
  'Key Account Review',
  'Vendor Coordination Meet',
  'Regional Solution Presentation',
  'Customer Visit',
  'Service Partner Assessment',
];

export const MONTH_END_PURPOSES = [
  'Month-end Business Review',
  'Branches Meet',
  'Regional Market Audit Visit',
  'Commercial Strategy Session',
  'Target Reconciliation Session',
  'Territory Sales Wrap-up',
  'Quarterly Business Review',
  'Executive Review Meeting',
];

export const SATURDAY_PURPOSES = [
  'Regional Market Audit Visit',
  'Site Survey & Client Escalation',
  'Weekend Site Inspection & Audit',
  'Emergency Client Escalation Visit',
  'Warehouse & Distribution Audit',
];

/**
 * Returns close-looking authentic business travel purposes based on the month phase.
 */
export function getRealisticBusinessPurpose(
  dayNumber: number,
  dayOfWeek: number,
  index: number
): string {
  if (dayOfWeek === 6) {
    return SATURDAY_PURPOSES[index % SATURDAY_PURPOSES.length];
  }
  if (dayNumber <= 8) {
    return EARLY_MONTH_PURPOSES[index % EARLY_MONTH_PURPOSES.length];
  } else if (dayNumber <= 22) {
    return MID_MONTH_PURPOSES[index % MID_MONTH_PURPOSES.length];
  } else {
    return MONTH_END_PURPOSES[index % MONTH_END_PURPOSES.length];
  }
}

// Authentic NCR Travel Variation Multipliers (fluctuates naturally ~58 km to ~118 km)
const NCR_KM_VARIATIONS = [
  86, 95, 92, 112, 107, 102, 85, 80, 81, 80, 76, 77, 81, 76, 81, 68, 65, 65,
  78, 60, 85, 94, 88, 72, 104, 69, 115, 64, 90, 74, 98, 62, 108, 83, 70, 87,
];

/**
 * Generates all working travel days for a specific month and year.
 * Mondays to Fridays are included; 1st & 3rd Saturdays included if includeSaturdays is true.
 */
export function generateTravelDaysForMonth(
  year: number,
  monthIndex: number,
  includeSaturdays: boolean = false
): TravelDayRow[] {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const shortMonth = SHORT_MONTH_NAMES[monthIndex];
  const travelDays: TravelDayRow[] = [];

  let saturdayCount = 0;
  let purposeIdx = 0;

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, monthIndex, day);
    const dayOfWeek = d.getDay(); // 0 = Sun, 6 = Sat

    // Sundays are strictly non-work days
    if (dayOfWeek === 0) continue;

    // Saturdays
    if (dayOfWeek === 6) {
      saturdayCount++;
      // Only include 1st and 3rd Saturday if includeSaturdays is on
      if (!includeSaturdays || (saturdayCount !== 1 && saturdayCount !== 3)) {
        continue;
      }
    }

    const dayStr = String(day).padStart(2, '0');
    const dateFormatted = `${dayStr}-${shortMonth}`;
    const fullDateFormatted = `${dayStr}-${shortMonth}-${year}`;
    const purpose = getRealisticBusinessPurpose(day, dayOfWeek, purposeIdx);

    const baseKm = NCR_KM_VARIATIONS[purposeIdx % NCR_KM_VARIATIONS.length];

    travelDays.push({
      date: dateFormatted,
      fullDate: fullDateFormatted,
      purpose,
      kms: baseKm,
    });

    purposeIdx++;
  }

  return travelDays;
}

// Verified NCR Petrol Pumps with realistic RO codes, FCC IDs, and addresses
const VERIFIED_NCR_PUMPS = [
  {
    brand: 'IOCL',
    name: 'AUTO CARE CENTRE - SECTOR 62',
    address: 'PLOT A-2, NOIDA (U.P) | TEL: 0120-2401882',
    roCode: '210842',
    fipNo: '02',
    nozzleNo: '04',
    productName: 'XP95 (95 Octane)',
    density: '750.8 Kg/m3',
  },
  {
    brand: 'HPCL',
    name: 'GREATER NOIDA HIGHWAY FUEL POINT, CHI-IV',
    address: 'CHI-IV, GREATER NOIDA EXPRESSWAY (U.P)',
    fccId: 'HP04918',
    fipNo: '01',
    nozzleNo: '02',
    productName: 'poWer / poWer95 (95 Octane)',
    density: '752.1 Kg/m3',
  },
  {
    brand: 'BPCL',
    name: 'SEC-ECOTECH 1 OPP. HOLY PUBLIC SCHOOL, G.NOIDA',
    address: 'M1937190, ECOTECH-1 INDUSTRIAL AREA, GREATER NOIDA',
    localId: '00303018',
    fipNo: '01',
    nozzleNo: '01',
    productName: 'Speed (91 Octane with multi-functional additives)',
    density: '749.8Kg/Cu.mtr',
  },
  {
    brand: 'IOCL',
    name: 'M/S HIGHWAY SERVICE STATION, NH-24',
    address: 'PLOT 14, SECTOR 63 NOIDA (U.P)',
    roCode: '219401',
    fipNo: '01',
    nozzleNo: '03',
    productName: 'XP95 (95 Octane)',
    density: '751.4 Kg/m3',
  },
  {
    brand: 'BPCL',
    name: 'EXPRESSWAY PETRO HUB, SECTOR 135',
    address: 'NOIDA-GREATER NOIDA EXPRESSWAY, NOIDA (U.P)',
    localId: '00304122',
    fipNo: '02',
    nozzleNo: '02',
    productName: 'Speed (91 Octane with multi-functional additives)',
    density: '750.2Kg/Cu.mtr',
  },
];

/**
 * Generates authentic balanced receipts for any selected month and year.
 */
export function generateDefaultReceiptsForMonth(
  year: number,
  monthIndex: number,
  billCountMode: 4 | 5,
  carryoverEnabled: boolean,
  params: AuditParameters,
  travelDays: TravelDayRow[],
  availableTextures?: PaperTexture[],
  pumpBrandings?: { brand: string; dataUri: string }[]
): FuelReceipt[] {
  const shortMonth = SHORT_MONTH_NAMES[monthIndex];
  const targetCount = billCountMode === 4 ? 4 : 5;
  const countDays = travelDays.length;

  if (countDays === 0) return [];

  // Determine ideal spaced indices across the month
  const chosenIndices: number[] = [];

  if (targetCount === 4) {
    if (carryoverEnabled) {
      // First bill after 3-4 days of carryover travel (around index 3 or 4)
      const startIdx = Math.min(4, Math.max(2, Math.floor(countDays * 0.18)));
      chosenIndices.push(startIdx);
      chosenIndices.push(Math.floor(countDays * 0.44));
      chosenIndices.push(Math.floor(countDays * 0.70));
      chosenIndices.push(Math.min(countDays - 1, Math.floor(countDays * 0.92)));
    } else {
      chosenIndices.push(0);
      chosenIndices.push(Math.floor(countDays * 0.32));
      chosenIndices.push(Math.floor(countDays * 0.64));
      chosenIndices.push(Math.min(countDays - 1, Math.floor(countDays * 0.92)));
    }
  } else {
    // 5 bills
    if (carryoverEnabled) {
      const startIdx = Math.min(4, Math.max(2, Math.floor(countDays * 0.15)));
      chosenIndices.push(startIdx);
      chosenIndices.push(Math.floor(countDays * 0.36));
      chosenIndices.push(Math.floor(countDays * 0.56));
      chosenIndices.push(Math.floor(countDays * 0.76));
      chosenIndices.push(Math.min(countDays - 1, Math.floor(countDays * 0.94)));
    } else {
      chosenIndices.push(0);
      chosenIndices.push(Math.floor(countDays * 0.25));
      chosenIndices.push(Math.floor(countDays * 0.50));
      chosenIndices.push(Math.floor(countDays * 0.72));
      chosenIndices.push(Math.min(countDays - 1, Math.floor(countDays * 0.94)));
    }
  }

  // Target budget distribution
  const targetBudget = params.targetBudget || 15000;
  const baseBillAmount = targetBudget / targetCount;
  const defaultRate = params.ratePremium || 102.20;
  const vehicleNo = params.vehicleNumber || 'UP16ES9148';

  const realisticTimes = ['08:42', '19:18', '16:28', '18:04', '09:15', '20:30'];

  const receipts: FuelReceipt[] = [];

  const texturePool =
    availableTextures && availableTextures.length > 0 ? availableTextures : DEFAULT_PAPER_TEXTURES;

  chosenIndices.forEach((dayIdx, i) => {
    const tDay = travelDays[dayIdx] || travelDays[Math.min(dayIdx, travelDays.length - 1)];
    const pump = VERIFIED_NCR_PUMPS[i % VERIFIED_NCR_PUMPS.length];

    const dayNumStr = tDay.date.split('-')[0].padStart(2, '0');
    const monthNumStr = String(monthIndex + 1).padStart(2, '0');
    const fullDateReceipt = `${dayNumStr}/${monthNumStr}/${year}`;

    // Authentic dynamic paisa pricing across the month (varying by a few paisas: 102.19, 102.21, 102.22, 102.25...)
    const billRate = getFuelPriceForCityDateType(
      params.preferredPumps?.[0]?.address?.includes('Delhi') ? 'Delhi' : 'Noida',
      fullDateReceipt,
      params.fuelGradeMode || 'premium',
      pump.brand as 'BPCL' | 'IOCL' | 'HPCL'
    ) || defaultRate;

    // Slight variance in volume to simulate natural refuels (within 85% ceiling <= 34L)
    const amountVariance = (i % 2 === 0 ? 1 : -1) * (15 + i * 7);
    const targetAmount = baseBillAmount + amountVariance;
    const billVolume = Number((targetAmount / billRate).toFixed(2));
    const billAmount = Number((billVolume * billRate).toFixed(2));

    // Authentic invoice numbers
    let invoiceNumber = '';
    if (pump.brand === 'BPCL') {
      invoiceNumber = `1937190${year.toString().slice(-2)}${monthNumStr}${304000 + i * 235}`;
    } else if (pump.brand === 'IOCL') {
      const letters = ['K', 'T', 'S', 'N', 'R'];
      invoiceNumber = `${letters[i % letters.length]}-${3100 + i * 842}`;
    } else {
      invoiceNumber = `H-${8160 + i * 192}`;
    }

    // Authentic random paper texture: can change even for the same pump brand!
    const texturePick =
      texturePool.length > 0
        ? texturePool[(i * 3 + Math.floor(Math.random() * 5)) % texturePool.length]?.id
        : 'aged-parchment';

    // Logo resolution: check if custom branding uploaded for this brand or ALL
    let selectedLogo = getMandatoryBrandLogo(pump.brand);
    if (pumpBrandings && pumpBrandings.length > 0) {
      const matchBrandLogos = pumpBrandings.filter(
        (b) => b.brand === pump.brand || b.brand === 'ALL'
      );
      if (matchBrandLogos.length > 0) {
        selectedLogo = matchBrandLogos[Math.floor(Math.random() * matchBrandLogos.length)].dataUri;
      }
    }

    const rec: FuelReceipt = {
      id: `receipt-${year}-${monthNumStr}-${i + 1}`,
      brand: pump.brand as 'BPCL' | 'IOCL' | 'HPCL',
      stationName: pump.name,
      stationAddress: pump.address,
      invoiceNumber,
      date: fullDateReceipt,
      dateDisplay: tDay.date,
      time: realisticTimes[i % realisticTimes.length],
      nozzleNo: pump.nozzleNo,
      fipNo: pump.fipNo,
      productName: pump.productName,
      density: pump.density,
      presetType: pump.brand === 'BPCL' ? 'Full Tank' : 'FULL TANK',
      presetVolume: pump.brand === 'BPCL' ? `000${billVolume.toFixed(2)}` : 'FULL TANK',
      ratePerLitre: billRate,
      volumeLitres: billVolume,
      amount: billAmount,
      vehicleNumber: vehicleNo,
      paymentMode: i % 2 === 0 ? 'UPI / GPAY' : 'POS / HDFC BANK',
      pumpAtot: `00${288301300 + i * 14520}.50`,
      pumpVtot: `0000${3034800 + i * 1420}.20`,
      barcodeCode: pump.roCode ? `${pump.roCode}${dayNumStr}${monthNumStr}${invoiceNumber}` : undefined,
      roCode: pump.roCode,
      fccId: pump.fccId,
      localId: pump.localId,
      footerNote:
        pump.brand === 'BPCL'
          ? '#8.p'
          : pump.brand === 'HPCL'
          ? '24x7 TOLL FREE: 1800 2333 555'
          : 'SAVE FUEL YAANI SAVE MONEY - INDIAN OIL',
      isFixed: false,
      textureId: texturePick,
      textureRotation: getRandomRotation(),
      paperOpacity: 85,
      showBankWatermark: i % 2 === 0,
      bankWatermarkType: (['HDFC', 'ICICI', 'SBI', 'AXIS'] as const)[i % 4],
      customLogoUri: selectedLogo,
    };

    receipts.push(rec);

    // Link this bill to the travel day
    tDay.billDate = tDay.date;
    tDay.billNumber = rec.invoiceNumber;
    tDay.billAmount = rec.amount;
    tDay.receiptId = rec.id;
  });

  return receipts;
}
