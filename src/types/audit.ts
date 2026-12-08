export type BrandType = 'BPCL' | 'IOCL' | 'HPCL' | 'Shell';

export interface FuelReceipt {
  id: string;
  brand: BrandType;
  stationName: string;
  stationAddress: string;
  stationPhone?: string;
  roCode?: string;
  fccId?: string;
  fipNo?: string;
  nozzleNo: string;
  invoiceNumber: string;
  localId?: string;
  date: string; // e.g. "01/09/2026"
  dateDisplay: string; // e.g. "01-Sep-2026"
  time: string; // e.g. "08:42"
  productName: string; // e.g. "MOTOR SPIRIT (E20)" or "XP95 (OCTANE 95)"
  density: string; // e.g. "748.4 Kg/m3"
  presetType: string; // "Volume"
  presetVolume: string; // "30.00 L"
  ratePerLitre: number;
  volumeLitres: number;
  amount: number;
  vehicleNumber: string; // "UP16ES9148" or "Not Entered"
  paymentMode: string;
  pumpAtot: string;
  pumpVtot: string;
  barcodeCode?: string;
  footerNote?: string;
  isFixed?: boolean;
  uploadedBillImageUri?: string;
  textureId?: string;
  textureRotation?: number; // 0, 90, 180, 270
  showBankWatermark?: boolean;
  customWatermarkUri?: string;
  customTextureUri?: string;
  customLogoUri?: string; // Optional petrol pump branding image displayed on top center
  bankWatermarkType?: 'HDFC' | 'ICICI' | 'SBI' | 'AXIS' | 'RANDOM'; // Bank brand printed along margin
  paperOpacity?: number; // 10 to 100 for clean scan and picture appearance
  usePineLabsFont?: boolean; // True = Pine Labs POS tall-condensed font & vertical imprint; False = Standard OMC dot-matrix thermal font
}

export interface TravelDayRow {
  date: string; // "01-Sep"
  fullDate: string; // "01-Sep-2026"
  purpose: string;
  kms: number;
  billDate?: string;
  billNumber?: string;
  billAmount?: number;
  receiptId?: string;
  disabled?: boolean; // When toggled off (e.g. Leave, Holiday, Off)
}

export interface PreviousMonthLog {
  monthName: string; // e.g. "August 2026"
  closingBillDate: string; // e.g. "28-Aug-2026"
  closingBillStation: string; // e.g. "BPCL Sec-Ecotech 1"
  closingFuelVolumeL: number; // e.g. 33.5 L
  postRefillKms?: number; // e.g. 80 km driven after last refill
  mileageKmL?: number; // e.g. 11.50 km/L efficiency used for carryover
  efficiencyIsCustom?: boolean; // false/undefined = auto-calculated from vehicle Mileage Band
  carryoverRemainingLitres: number; // e.g. 26.5 L
  carryoverEstimatedKm: number; // e.g. 315 km
}

export interface AuditParameters {
  monthYear: string; // "September 2026"
  targetBudget: number; // 15000
  budgetTolerance: number; // 100
  vehicleNumber: string; // "UP16ES9148"
  vehicleModel: string; // "Honda Elevate CVT"
  tankCapacityL: number; // 40
  expectedMileageMin: number; // 11
  expectedMileageMax: number; // 12
  workingDaysCount: number; // 19
  rateRegular: number; // 94.66
  ratePremium: number; // 101.80 to 102.22
  rateUltraPremium?: number; // 160.00 for XP100 & Speed 100
  selectedCity?: string; // "Noida", "Delhi", "Gurugram"
  fuelGradeMode?: 'regular' | 'premium' | 'ultra_premium'; // 'regular' -> "Petrol", 'premium' -> "XP95 / Speed / poWer95", 'ultra_premium' -> "XP100 / Speed 100"
  preferredPumps: {
    brand: BrandType;
    name: string;
    address: string;
  }[];
  billCountMode: 4 | 5;
  includeSaturdays?: boolean;
  saturdayCount?: number;
  carryoverEnabled: boolean;
  carryoverKm: number;
  carryoverLitres: number;
  previousMonthLog?: PreviousMonthLog;
}

export interface AuditComplianceMetric {
  title: string;
  ruleDescription: string;
  status: 'passed' | 'warning' | 'failed';
  actualValue: string;
  benchmarkValue: string;
  detail: string;
}
