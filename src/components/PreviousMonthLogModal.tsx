import React, { useState, useEffect, useMemo } from 'react';
import { AuditParameters, PreviousMonthLog, TravelDayRow } from '../types/audit';
import { parseMonthYear, getPreviousMonthInfo, SHORT_MONTH_NAMES } from '../utils/calendarEngine';
import {
  X,
  Fuel,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';

export const STORAGE_KEY_CARRYOVER_BY_MONTH = 'fuel_audit_carryover_by_month_v1';

export function loadSavedCarryoverMap(): Record<string, PreviousMonthLog> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CARRYOVER_BY_MONTH);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCarryoverForMonth(monthYear: string, log: PreviousMonthLog): void {
  try {
    const map = loadSavedCarryoverMap();
    map[monthYear] = log;
    localStorage.setItem(STORAGE_KEY_CARRYOVER_BY_MONTH, JSON.stringify(map));
  } catch (e) {
    console.warn('Carryover localStorage save error:', e);
  }
}

interface PreviousMonthLogModalProps {
  isOpen: boolean;
  onClose: () => void;
  params: AuditParameters;
  travelDays?: TravelDayRow[];
  onApplyCarryover: (carryoverKm: number, carryoverLitres: number, logDetails: PreviousMonthLog) => void;
}

function inferPostRefillKms(log: PreviousMonthLog | undefined, defaultMileage: number, fallbackKm: number): number {
  if (!log) return fallbackKm;
  if (typeof log.postRefillKms === 'number' && !isNaN(log.postRefillKms)) {
    return log.postRefillKms;
  }
  const eff = typeof log.mileageKmL === 'number' && log.mileageKmL > 0 ? log.mileageKmL : defaultMileage;
  const consumedL = Math.max(0, (log.closingFuelVolumeL ?? 0) - (log.carryoverRemainingLitres ?? 0));
  return Math.round(consumedL * eff);
}

function toIsoDateValue(dateStr: string, fallbackYear: number, fallbackMonthIndex: number): string {
  const trimmed = (dateStr || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;

  // Match DD-Mmm-YYYY or DD-Mmm
  const namedMatch = trimmed.match(/^(\d{1,2})[\s\-/]([A-Za-z]{3,})[\s\-/]?(\d{2,4})?$/);
  if (namedMatch) {
    const day = namedMatch[1].padStart(2, '0');
    const monPrefix = namedMatch[2].slice(0, 3).toLowerCase();
    const monIdx = SHORT_MONTH_NAMES.findIndex((m) => m.toLowerCase() === monPrefix);
    if (monIdx !== -1) {
      let yr = fallbackYear;
      if (namedMatch[3]) {
        yr = namedMatch[3].length === 2 ? 2000 + parseInt(namedMatch[3], 10) : parseInt(namedMatch[3], 10);
      }
      return `${yr}-${String(monIdx + 1).padStart(2, '0')}-${day}`;
    }
  }

  // Match DD/MM/YYYY or DD-MM-YYYY
  const numericMatch = trimmed.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/);
  if (numericMatch) {
    const day = numericMatch[1].padStart(2, '0');
    const mon = numericMatch[2].padStart(2, '0');
    const yr = numericMatch[3].length === 2 ? `20${numericMatch[3]}` : numericMatch[3];
    return `${yr}-${mon}-${day}`;
  }

  return `${fallbackYear}-${String(fallbackMonthIndex + 1).padStart(2, '0')}-28`;
}

function fromIsoDateValue(isoStr: string): string {
  const match = (isoStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoStr;
  const yr = match[1];
  const monIdx = parseInt(match[2], 10) - 1;
  const day = match[3];
  const shortMon = SHORT_MONTH_NAMES[monIdx] || match[2];
  return `${day}-${shortMon}-${yr}`;
}

export const PreviousMonthLogModal: React.FC<PreviousMonthLogModalProps> = ({
  isOpen,
  onClose,
  params,
  travelDays = [],
  onApplyCarryover,
}) => {
  const targetMonthName = params.monthYear || 'September 2026';
  const targetInfo = useMemo(() => parseMonthYear(targetMonthName), [targetMonthName]);
  const prevInfo = useMemo(() => getPreviousMonthInfo(targetInfo), [targetInfo]);
  const isTargetOctober = targetMonthName.toLowerCase().includes('oct');

  const resolveInitialLog = (): PreviousMonthLog | undefined => {
    const savedMap = loadSavedCarryoverMap();
    const savedForMonth = savedMap[targetMonthName];
    // Prefer explicitly persisted per-month values or params.previousMonthLog with saved fields
    if (savedForMonth) return savedForMonth;
    return params.previousMonthLog;
  };

  const initialLog = resolveInitialLog();
  const defaultMileage = initialLog?.mileageKmL && initialLog.mileageKmL > 0 ? initialLog.mileageKmL : 11.75;
  const fallbackKms = isTargetOctober ? 85 : 80;

  const [prevMonthName, setPrevMonthName] = useState(
    initialLog?.monthName || prevInfo.monthYear
  );
  const [lastRefillDate, setLastRefillDate] = useState(
    initialLog?.closingBillDate || `28-${prevInfo.shortMonth}-${prevInfo.year}`
  );
  const [lastRefillStation, setLastRefillStation] = useState(
    initialLog?.closingBillStation ||
      (isTargetOctober
        ? 'IOCL AUTO CARE CENTRE - SECTOR 62'
        : 'BPCL Sec-Ecotech 1, Greater Noida')
  );
  const [lastRefillLitresInput, setLastRefillLitresInput] = useState<string>(
    String(initialLog?.closingFuelVolumeL ?? (isTargetOctober ? 28.39 : 33.5))
  );
  const [postRefillKmsInput, setPostRefillKmsInput] = useState<string>(
    String(inferPostRefillKms(initialLog, defaultMileage, fallbackKms))
  );
  const [mileageKmLInput, setMileageKmLInput] = useState<string>(
    String(defaultMileage)
  );
  const [csvInput, setCsvInput] = useState('');
  const [isCsvMode, setIsCsvMode] = useState(false);

  // Sync whenever modal opens or target month changes
  useEffect(() => {
    if (!isOpen) return;
    const savedMap = loadSavedCarryoverMap();
    const sourceLog = savedMap[targetMonthName] || params.previousMonthLog;
    const eff = sourceLog?.mileageKmL && sourceLog.mileageKmL > 0 ? sourceLog.mileageKmL : 11.75;

    setPrevMonthName(sourceLog?.monthName || prevInfo.monthYear);
    setLastRefillDate(sourceLog?.closingBillDate || `28-${prevInfo.shortMonth}-${prevInfo.year}`);
    setLastRefillStation(
      sourceLog?.closingBillStation ||
        (isTargetOctober
          ? 'IOCL AUTO CARE CENTRE - SECTOR 62'
          : 'BPCL Sec-Ecotech 1, Greater Noida')
    );
    setLastRefillLitresInput(String(sourceLog?.closingFuelVolumeL ?? (isTargetOctober ? 28.39 : 33.5)));
    setPostRefillKmsInput(String(inferPostRefillKms(sourceLog, eff, isTargetOctober ? 85 : 80)));
    setMileageKmLInput(String(eff));
  }, [isOpen, targetMonthName, params.previousMonthLog, prevInfo.monthYear, prevInfo.shortMonth, prevInfo.year, isTargetOctober]);

  // Parsed numeric values
  const lastRefillLitres = Math.max(0, parseFloat(lastRefillLitresInput) || 0);
  const postRefillKms = Math.max(0, parseFloat(postRefillKmsInput) || 0);
  const parsedMileage = parseFloat(mileageKmLInput);
  const mileageKmL = !isNaN(parsedMileage) && parsedMileage > 0 ? parsedMileage : 11.75;

  // Computed Carryover Fuel
  const postRefillFuelConsumed = Number((postRefillKms / mileageKmL).toFixed(2));
  const unclockedLitres = Math.max(0, Number((lastRefillLitres - postRefillFuelConsumed).toFixed(2)));
  const unclockedKm = Math.round(unclockedLitres * mileageKmL);

  // Persist edits automatically as draft so reopening always restores last added values
  const persistCurrentValues = (
    dateVal: string,
    litresVal: number,
    kmsVal: number,
    effVal: number
  ) => {
    const safeEff = effVal > 0 ? effVal : 11.75;
    const consumed = Number((kmsVal / safeEff).toFixed(2));
    const remLitres = Math.max(0, Number((litresVal - consumed).toFixed(2)));
    const remKm = Math.round(remLitres * safeEff);
    saveCarryoverForMonth(targetMonthName, {
      monthName: prevMonthName,
      closingBillDate: dateVal,
      closingBillStation: lastRefillStation,
      closingFuelVolumeL: litresVal,
      postRefillKms: kmsVal,
      mileageKmL: safeEff,
      carryoverRemainingLitres: remLitres,
      carryoverEstimatedKm: remKm,
    });
  };

  if (!isOpen) return null;

  // Determine exact first required refill date from active travel days
  const activeTravelDays = travelDays.filter((d) => !d.disabled);
  const avgDailyKm =
    activeTravelDays.length > 0
      ? Math.round(
          activeTravelDays.reduce((sum, d) => sum + (d.kms || 0), 0) / activeTravelDays.length
        )
      : 80;

  let coveredDaysCount = 0;
  let firstRequiredFillDate = `01-${targetInfo.shortMonth}-${targetInfo.year}`;

  if (activeTravelDays.length > 0) {
    if (unclockedKm <= 0 || unclockedLitres <= 0) {
      coveredDaysCount = 0;
      firstRequiredFillDate = `${activeTravelDays[0].fullDate} (Day 1)`;
    } else {
      let cumKm = 0;
      let fillIdx = 0;
      while (fillIdx < activeTravelDays.length - 1) {
        const dayKm = activeTravelDays[fillIdx].kms || avgDailyKm;
        if (cumKm + dayKm > unclockedKm) {
          break;
        }
        cumKm += dayKm;
        fillIdx++;
      }
      const maxStartIdx = Math.max(1, Math.min(6, activeTravelDays.length - params.billCountMode * 2));
      const clampedIdx = Math.min(maxStartIdx, Math.max(1, fillIdx));
      coveredDaysCount = clampedIdx;
      firstRequiredFillDate = activeTravelDays[clampedIdx]?.fullDate || activeTravelDays[0].fullDate;
    }
  } else {
    if (unclockedKm <= 0) {
      coveredDaysCount = 0;
      firstRequiredFillDate = `01-${targetInfo.shortMonth}-${targetInfo.year} (Day 1)`;
    } else {
      coveredDaysCount = Math.min(5, Math.max(1, Math.round(unclockedKm / avgDailyKm)));
      const dayNum = Math.min(10, coveredDaysCount + 2);
      firstRequiredFillDate = `${String(dayNum).padStart(2, '0')}-${targetInfo.shortMonth}-${targetInfo.year}`;
    }
  }

  // Parse CSV if user pastes previous month spreadsheet
  const handleParseCsv = () => {
    if (!csvInput.trim()) return;
    const lines = csvInput.trim().split('\n');
    let kmsAfterLastBill = 0;
    let foundLitres = lastRefillLitres || 33.5;
    let lastDate = lastRefillDate;
    let sawBill = false;

    lines.forEach((line) => {
      const parts = line.split(/[,\t]/);
      if (parts.length >= 3) {
        const kms = parseFloat(parts[2]);
        const hasBill = parts.length >= 5 && Boolean(parts[4]?.trim());
        if (hasBill) {
          sawBill = true;
          kmsAfterLastBill = 0;
          lastDate = parts[0]?.trim() || lastDate;
          const amt = parseFloat(parts[5]);
          if (!isNaN(amt) && amt > 0) {
            const refRate = params.ratePremium || params.rateRegular || 102.2;
            foundLitres = Number((amt / refRate).toFixed(2));
          }
        } else if (sawBill && !isNaN(kms)) {
          kmsAfterLastBill += kms;
        }
      }
    });

    const resolvedLitres = foundLitres > 0 ? foundLitres : 28.39;
    const resolvedKms = Math.max(0, Math.round(kmsAfterLastBill));
    setLastRefillDate(lastDate);
    setLastRefillLitresInput(String(resolvedLitres));
    setPostRefillKmsInput(String(resolvedKms));
    persistCurrentValues(lastDate, resolvedLitres, resolvedKms, mileageKmL);
    setIsCsvMode(false);
  };

  const handleApply = () => {
    const logDetails: PreviousMonthLog = {
      monthName: prevMonthName,
      closingBillDate: lastRefillDate,
      closingBillStation: lastRefillStation,
      closingFuelVolumeL: lastRefillLitres,
      postRefillKms,
      mileageKmL,
      carryoverRemainingLitres: unclockedLitres,
      carryoverEstimatedKm: unclockedKm,
    };
    saveCarryoverForMonth(targetMonthName, logDetails);
    onApplyCarryover(unclockedKm, unclockedLitres, logDetails);
    onClose();
  };

  const tankPercent = params.tankCapacityL > 0
    ? Math.min(100, Math.round((unclockedLitres / params.tankCapacityL) * 100))
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-xl w-full border border-slate-200 shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Fuel className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Previous Month Fuel Log &amp; Carryover Validator
              </h3>
              <p className="text-[11px] text-slate-500">
                Audits fuel remaining in tank from {prevMonthName} to schedule {targetMonthName}&apos;s first refill.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Switcher: Visual Calculator vs CSV Paste */}
          <div className="flex items-center justify-between border-b border-slate-200 pb-2">
            <span className="font-semibold text-slate-700">{prevMonthName} Ending Log Data:</span>
            <button
              type="button"
              onClick={() => setIsCsvMode(!isCsvMode)}
              className="text-[11px] text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
            >
              {isCsvMode ? '← Use Form Validator' : 'Paste CSV/TSV Log'}
            </button>
          </div>

          {isCsvMode ? (
            <div className="space-y-2">
              <label className="block text-slate-600 text-[11px]">
                Paste previous month table rows (Date, Purpose, Kms, Bill Date, Bill No, Amount):
              </label>
              <textarea
                value={csvInput}
                onChange={(e) => setCsvInput(e.target.value)}
                placeholder="28-Aug	Customer Visit	84	28-Aug	B-9201	3420.50&#10;29-Aug	Product Demo	42&#10;30-Aug	Site Survey	38"
                className="w-full h-28 bg-slate-50 border border-slate-300 rounded-lg p-2 font-mono text-[11px] text-slate-800"
              />
              <button
                type="button"
                onClick={handleParseCsv}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-semibold cursor-pointer"
              >
                Parse &amp; Calculate Carryover
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Last Fuel Bill Date</label>
                <input
                  type="date"
                  value={toIsoDateValue(lastRefillDate, prevInfo.year, prevInfo.monthIndex)}
                  onChange={(e) => {
                    const isoVal = e.target.value;
                    if (!isoVal) return;
                    const formatted = fromIsoDateValue(isoVal);
                    setLastRefillDate(formatted);
                    persistCurrentValues(formatted, lastRefillLitres, postRefillKms, mileageKmL);
                  }}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900 text-xs cursor-pointer"
                />
                <span className="text-[10px] text-slate-400 block mt-0.5 font-mono">
                  Selected: {lastRefillDate}
                </span>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Fuel Dispensed (L)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={lastRefillLitresInput}
                  onChange={(e) => {
                    const nextStr = e.target.value;
                    setLastRefillLitresInput(nextStr);
                    persistCurrentValues(lastRefillDate, Math.max(0, parseFloat(nextStr) || 0), postRefillKms, mileageKmL);
                  }}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">
                  Kms Clocked After Refill
                </label>
                <input
                  type="number"
                  min="0"
                  value={postRefillKmsInput}
                  onChange={(e) => {
                    const nextStr = e.target.value;
                    setPostRefillKmsInput(nextStr);
                    persistCurrentValues(lastRefillDate, lastRefillLitres, Math.max(0, parseFloat(nextStr) || 0), mileageKmL);
                  }}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900 text-xs"
                />
                <span className="text-[10px] text-slate-400 block mt-0.5">Post-refill business travel</span>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1">Vehicle Efficiency</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  value={mileageKmLInput}
                  onChange={(e) => {
                    const nextStr = e.target.value;
                    setMileageKmLInput(nextStr);
                    const nextEff = parseFloat(nextStr);
                    if (!isNaN(nextEff) && nextEff > 0) {
                      persistCurrentValues(lastRefillDate, lastRefillLitres, postRefillKms, nextEff);
                    }
                  }}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900 text-xs"
                />
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  {params.vehicleModel || 'Vehicle'} (km/L)
                </span>
              </div>
            </div>
          )}

          {/* Mathematical Carryover Results Box */}
          <div className="p-3.5 bg-blue-50/70 border border-blue-200 rounded-xl space-y-2.5 text-blue-950">
            <div className="flex items-center justify-between border-b border-blue-200 pb-1.5">
              <span className="font-bold flex items-center gap-1.5 text-xs text-blue-900">
                <ShieldCheck className="w-4 h-4 text-blue-700" />
                <span>Audit Reconciliation Result:</span>
              </span>
              <span className={`font-mono font-bold text-xs px-2 py-0.5 rounded border ${
                unclockedLitres > 0
                  ? 'text-emerald-700 bg-emerald-100 border-emerald-300'
                  : 'text-amber-800 bg-amber-100 border-amber-300'
              }`}>
                {unclockedLitres} L (~{unclockedKm} km)
              </span>
            </div>

            <div className="space-y-1 text-[11px] text-blue-900">
              <div className="flex justify-between">
                <span>{prevMonthName} fuel consumed after {lastRefillDate}:</span>
                <span className="font-mono font-semibold">{postRefillFuelConsumed} L ({postRefillKms} km)</span>
              </div>
              <div className="flex justify-between">
                <span>Unclocked tank fuel crossing into {targetMonthName}:</span>
                <span className="font-mono font-bold text-blue-800">{unclockedLitres} L ({unclockedKm} km)</span>
              </div>
              <div className="flex justify-between">
                <span>Tank capacity level at month start:</span>
                <span className="font-mono font-semibold">{tankPercent}% Full</span>
              </div>
            </div>

            {/* Travel Days Justification */}
            <div className="p-2.5 bg-white rounded-lg border border-blue-200 text-[11px] space-y-1">
              <span className="font-bold text-slate-800 block">
                {unclockedLitres > 0 ? 'Travel Days Covered by Carryover:' : 'Carryover Status — Immediate Refill Needed:'}
              </span>
              {unclockedLitres > 0 ? (
                <p className="text-slate-600 leading-relaxed">
                  At ~{avgDailyKm} km/day, your {unclockedKm} km carryover ({unclockedLitres} L) covers the first {coveredDaysCount} travel day{coveredDaysCount === 1 ? '' : 's'} of {targetInfo.monthName}. Refilling before this fuel is depleted would exceed your {params.tankCapacityL}L tank ceiling.
                </p>
              ) : (
                <p className="text-slate-600 leading-relaxed">
                  All {lastRefillLitres} L from {lastRefillDate} was consumed across {postRefillKms} km (~{postRefillFuelConsumed} L required) before {targetMonthName} began. No carryover fuel remains, so the first refill is scheduled immediately on Day 1.
                </p>
              )}
              <div className="pt-1 flex items-center gap-2 font-semibold text-emerald-800">
                <span>First {targetInfo.monthName} Petrol Refill Required:</span>
                <span className="font-mono px-2 py-0.5 bg-emerald-100 rounded border border-emerald-300">
                  {firstRequiredFillDate}
                </span>
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors font-medium text-xs cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg shadow-xs transition-colors flex items-center gap-1.5 text-xs cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Apply Carryover to {targetMonthName} Log</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
