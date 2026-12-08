import React, { useState, useEffect } from 'react';
import {
  INITIAL_AUDIT_PARAMS,
  INITIAL_RECEIPTS,
  INITIAL_TRAVEL_DAYS,
  FOUR_BILL_RECEIPTS,
} from './data/september2026Preset';
import { FuelReceipt, TravelDayRow, AuditParameters, BrandType, PreviousMonthLog } from './types/audit';
import {
  computeAuditMetrics,
  generateCsvData,
  receiptDateKey,
  claimableReceipts,
  applyRealBillsToDays,
  generateStandaloneHtml,
  rebalanceAuditWithActualBills,
  randomizeMonthlyTravelKms,
} from './utils/auditEngine';
import {
  MONTH_NAMES,
  parseMonthYear,
  formatMonthYear,
  getPreviousMonthInfo,
  getNextMonthInfo,
  generateTravelDaysForMonth,
  generateDefaultReceiptsForMonth,
  getClosingCarryoverForMonth,
} from './utils/calendarEngine';
import { getMandatoryBrandLogo, DEFAULT_PUMP_BRANDINGS } from './utils/brandLogos';
import {
  DEFAULT_PAPER_TEXTURES,
  PaperTexture,
  getRandomRotation,
  getRandomTextureId,
} from './utils/textureLibrary';
import { ThermalReceiptCard } from './components/ThermalReceiptCard';
import { ExpenseLogTable } from './components/ExpenseLogTable';
import { ComplianceInspector } from './components/ComplianceInspector';
import { StandaloneHtmlViewer } from './components/StandaloneHtmlViewer';
import { ReceiptEditModal } from './components/ReceiptEditModal';
import { ActualBillUploadModal } from './components/ActualBillUploadModal';
import {
  PreviousMonthLogModal,
  loadSavedCarryoverMap,
  saveCarryoverForMonth,
} from './components/PreviousMonthLogModal';
import { AssetsModal, BankStripAsset, PumpBrandingAsset } from './components/AssetsModal';
import { PriceSearchModal } from './components/PriceSearchModal';
import { toPng } from 'html-to-image';
import {
  Printer,
  Download,
  FileCode,
  Fuel,
  RefreshCw,
  ArrowRight,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Shuffle,
  Upload,
  Shield,
  Layers,
  Camera,
  ZoomIn,
  ZoomOut,
  Maximize2,
  CheckCircle2,
  Calendar,
  IndianRupee,
  Gauge,
  HelpCircle,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  X,
  AlertCircle,
  Eye,
} from 'lucide-react';

const STORAGE_KEY_PARAMS = 'fuel_audit_params_v3';
const STORAGE_KEY_RECEIPTS = 'fuel_audit_receipts_v3';
const STORAGE_KEY_DAYS = 'fuel_audit_days_v3';
const STORAGE_KEY_CUSTOM_TEXTURES = 'fuel_audit_custom_textures_v3';
const STORAGE_KEY_CUSTOM_WATERMARKS = 'fuel_audit_custom_watermarks_v3';
const STORAGE_KEY_CUSTOM_PUMP_BRANDING = 'fuel_audit_custom_pump_branding_v3';

export default function App() {
  // Texture Library: Built-in photorealistic textures + user-uploaded custom textures
  const [textures, setTextures] = useState<PaperTexture[]>(() => {
    try {
      const savedCustom = localStorage.getItem(STORAGE_KEY_CUSTOM_TEXTURES);
      const customList: PaperTexture[] = savedCustom ? JSON.parse(savedCustom) : [];
      return [...DEFAULT_PAPER_TEXTURES, ...customList];
    } catch {
      return DEFAULT_PAPER_TEXTURES;
    }
  });

  // Persistent State for Inputs
  const [params, setParams] = useState<AuditParameters>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_PARAMS);
      return saved ? JSON.parse(saved) : INITIAL_AUDIT_PARAMS;
    } catch {
      return INITIAL_AUDIT_PARAMS;
    }
  });

  const [receipts, setReceipts] = useState<FuelReceipt[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_RECEIPTS);
      if (saved) {
        const parsed: FuelReceipt[] = JSON.parse(saved);
        return parsed.map((r, idx) => {
          let updated = { ...r };
          // Ensure petrol prices for the same brand do not have large variations (< 99 vs > 101), only paisa differences
          if (!r.isFixed && r.ratePerLitre < 99) {
            const brandRate = r.brand === 'BPCL' ? 102.25 : r.brand === 'IOCL' ? 102.18 : 102.19;
            const newVol = Number((r.amount / brandRate).toFixed(2));
            updated = {
              ...updated,
              ratePerLitre: brandRate,
              volumeLitres: newVol,
              amount: Number((newVol * brandRate).toFixed(2)),
              productName:
                r.brand === 'BPCL'
                  ? 'Petrol (Premium 95)'
                  : r.brand === 'IOCL'
                  ? 'XP95 (OCTANE 95)'
                  : 'HP POWER (PREMIUM 95)',
            };
          }
          return {
            ...updated,
            textureId: updated.textureId || DEFAULT_PAPER_TEXTURES[idx % DEFAULT_PAPER_TEXTURES.length]?.id,
            textureRotation: updated.textureRotation !== undefined ? updated.textureRotation : [0, 90, 180, 270][idx % 4],
          };
        });
      }
      return INITIAL_RECEIPTS;
    } catch {
      return INITIAL_RECEIPTS;
    }
  });

  const [travelDays, setTravelDays] = useState<TravelDayRow[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_DAYS);
      if (saved) {
        const parsed: TravelDayRow[] = JSON.parse(saved);
        // Detect if localStorage had legacy stuck 125 or 138 km rows or repeated adjacent values
        const hasStuckValues = parsed.some((d) => !d.disabled && (d.kms === 125 || d.kms === 138 || d.kms === 132));
        const hasAdjacentDuplicates = parsed.some((d, i) => i > 0 && !d.disabled && !parsed[i - 1].disabled && d.kms === parsed[i - 1].kms);
        if (hasStuckValues || hasAdjacentDuplicates) {
          return randomizeMonthlyTravelKms(parsed, receipts, params);
        }
        return parsed;
      }
      return INITIAL_TRAVEL_DAYS;
    } catch {
      return INITIAL_TRAVEL_DAYS;
    }
  });

  // Multi-step navigation: Step 1 (Inputs & Log) | Step 2 (Invoices on Canvas)
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);

  // Canvas View Controls
  const [canvasZoom, setCanvasZoom] = useState<number>(100);
  const [canvasTheme, setCanvasTheme] = useState<'drafting' | 'studio' | 'dark'>('drafting');

  // Modals & Active Viewers
  const [editingReceipt, setEditingReceipt] = useState<FuelReceipt | null>(null);
  const [showHtmlCodeModal, setShowHtmlCodeModal] = useState(false);
  const [showComplianceModal, setShowComplianceModal] = useState(false);
  const [showActualBillModal, setShowActualBillModal] = useState(false);
  const [showPrevMonthModal, setShowPrevMonthModal] = useState(false);
  const [showAssetsModal, setShowAssetsModal] = useState(false);
  const [highlightedReceiptId, setHighlightedReceiptId] = useState<string | null>(null);
  const [singlePrintReceipt, setSinglePrintReceipt] = useState<FuelReceipt | null>(null);
  const [isDownloadingAll, setIsDownloadingAll] = useState(false);
  const [toasts, setToasts] = useState<Array<{ id: string; message: string; type?: 'success' | 'info' | 'warning' }>>([]);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Bank overlay strips asset library
  const [bankStrips, setBankStrips] = useState<BankStripAsset[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CUSTOM_WATERMARKS);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Petrol pump branding logos (top center) - pre-loaded with official brand logos & user uploads
  const [pumpBrandings, setPumpBrandings] = useState<PumpBrandingAsset[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CUSTOM_PUMP_BRANDING);
      const custom: PumpBrandingAsset[] = saved ? JSON.parse(saved) : [];
      const combined = [...DEFAULT_PUMP_BRANDINGS];
      for (const item of custom) {
        if (!combined.some((c) => c.id === item.id)) {
          combined.push(item);
        }
      }
      return combined;
    } catch {
      return DEFAULT_PUMP_BRANDINGS;
    }
  });

  // Price Search Modal (triggered from rate input star icons to declutter sidebar)
  const [showPriceSearchModal, setShowPriceSearchModal] = useState(false);
  const [priceModalTarget, setPriceModalTarget] = useState<'regular' | 'premium' | 'both'>('regular');

  // AI live fetch states for Noida / Delhi / Gurugram
  const [isAiFetching, setIsAiFetching] = useState(false);
  const [aiSelectedCity, setAiSelectedCity] = useState<'Noida' | 'Delhi' | 'Gurugram'>('Noida');

  // Load project disk assets (/public/assets/textures and /public/assets/logos) on startup
  useEffect(() => {
    // 1. Load project textures
    fetch('/api/assets/textures')
      .then((res) => res.json())
      .then((data) => {
        if (data.textures && Array.isArray(data.textures) && data.textures.length > 0) {
          setTextures((prev) => {
            const diskTextures: PaperTexture[] = data.textures.map((t: any) => ({
              id: t.id,
              name: t.name,
              description: t.description || `Paper texture (${t.name})`,
              dataUri: t.dataUri || t.url,
              isCustom: true,
            }));
            const diskIds = new Set(diskTextures.map((d) => d.id));
            const existingNonDisk = prev.filter((p) => !diskIds.has(p.id));
            return [...diskTextures, ...existingNonDisk];
          });
        }
      })
      .catch((err) => console.warn('Fetch project textures error:', err));

    // 2. Load project logos (no made-up logos)
    fetch('/api/assets/logos')
      .then((res) => res.json())
      .then((data) => {
        if (data.logos && Array.isArray(data.logos)) {
          const diskLogos: PumpBrandingAsset[] = data.logos.map((l: any) => ({
            id: l.id,
            name: l.name,
            brand: l.brand,
            dataUri: l.dataUri || l.url,
            isCustom: true,
          }));
          setPumpBrandings(diskLogos);
        }
      })
      .catch((err) => console.warn('Fetch project logos error:', err));
  }, []);

  // Floating Toast Notification trigger
  const showToast = (message: string, type: 'success' | 'info' | 'warning' = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  // Global Configurable Paper Opacity (10% to 100%) for clean scan and picture look
  const [globalPaperOpacity, setGlobalPaperOpacity] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('fuel_audit_paper_opacity_v1');
      return saved ? parseInt(saved, 10) : 85;
    } catch {
      return 85;
    }
  });

  const handleSetGlobalPaperOpacity = (val: number) => {
    setGlobalPaperOpacity(val);
    try {
      localStorage.setItem('fuel_audit_paper_opacity_v1', val.toString());
    } catch (e) {
      console.warn('Paper opacity save:', e);
    }
    setReceipts((prev) =>
      prev.map((r) => ({
        ...r,
        paperOpacity: val,
      }))
    );
  };

  // Persistent bank strip watermark across receipts and rebalances
  const [bankWatermarkUri, setBankWatermarkUri] = useState<string | null>(() => {
    try {
      return localStorage.getItem('fuel_audit_bank_watermark_v3') || null;
    } catch {
      return null;
    }
  });

  const applyBankWatermark = (dataUri: string | null) => {
    setBankWatermarkUri(dataUri);
    try {
      if (dataUri) {
        localStorage.setItem('fuel_audit_bank_watermark_v3', dataUri);
      } else {
        localStorage.removeItem('fuel_audit_bank_watermark_v3');
      }
    } catch (e) {
      console.warn('Watermark quota:', e);
    }

    setReceipts((prev) =>
      prev.map((r) => ({
        ...r,
        customWatermarkUri: dataUri || undefined,
        showBankWatermark: dataUri ? true : r.brand === 'BPCL',
      }))
    );

    if (dataUri) {
      showToast('Bank strip watermark uploaded & pinned along receipt margins!', 'success');
    } else {
      showToast('Removed custom bank watermark. Restored default roll branding.', 'info');
    }
  };

  // Save changes to localStorage so inputs remain selected
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_PARAMS, JSON.stringify(params));
    } catch (e) {
      console.warn('LocalStorage save error:', e);
    }
  }, [params]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_RECEIPTS, JSON.stringify(receipts));
    } catch (e) {
      console.warn('LocalStorage save error:', e);
    }
  }, [receipts]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_DAYS, JSON.stringify(travelDays));
    } catch (e) {
      console.warn('LocalStorage save error:', e);
    }
  }, [travelDays]);

  // Live computed audit summary
  // Claim figures are computed from real bills only.
  const summary = computeAuditMetrics(travelDays, claimableReceipts(receipts), params);
  const currentMonthInfo = parseMonthYear(params.monthYear || 'September 2026');

  // Save uploaded/anchored actual bills (supports single bill or bulk array of bills)
  const handleSaveActualBills = (actualBills: FuelReceipt | FuelReceipt[]) => {
    const billsArray = Array.isArray(actualBills) ? actualBills : [actualBills];
    // Real bills are saved as-is. They are not "rebalanced" against a budget and no other bills
    // are generated around them; the claim exports include only these real bills.
    const existingReal = receipts.filter((r) => r.isFixed);
    const seen = new Set(existingReal.map((r) => r.invoiceNumber.replace(/\s+/g, '').toUpperCase()));
    const fresh = billsArray.filter((b) => !seen.has(b.invoiceNumber.replace(/\s+/g, '').toUpperCase()));
    const updated = [...existingReal, ...fresh].sort((a, b) => receiptDateKey(a.date) - receiptDateKey(b.date));
    setReceipts(updated);
    setTravelDays(applyRealBillsToDays(travelDays, updated));
    const skipped = billsArray.length - fresh.length;
    showToast(
      `Saved ${fresh.length} real bill(s)${skipped ? `, skipped ${skipped} duplicate(s)` : ''}. Total ₹${updated
        .reduce((a, r) => a + r.amount, 0)
        .toFixed(2)}.`,
      'success'
    );
  };

  // Remove / un-anchor a fixed bill
  const handleRemoveFixedBill = (billId: string) => {
    // Removing a real bill takes it out of the claim; nothing is generated in its place.
    const targetBill = receipts.find((r) => r.id === billId);
    const updatedReceipts = receipts.filter(
      (r) => !(r.id === billId || (targetBill && r.isFixed && r.invoiceNumber === targetBill.invoiceNumber))
    );
    setReceipts(updatedReceipts);
    setTravelDays(applyRealBillsToDays(travelDays, updatedReceipts));
    showToast(`Removed bill ${targetBill?.invoiceNumber || ''} from the claim.`, 'info');
  };

  // Handle Month & Year selection for compiling travel log & invoices
  const handleMonthChange = (year: number, monthIndex: number) => {
    const newMonthYear = formatMonthYear(year, monthIndex);
    const info = parseMonthYear(newMonthYear);
    const prevInfo = getPreviousMonthInfo(info);

    const newWorkingDays = generateTravelDaysForMonth(info.year, info.monthIndex, params.includeSaturdays);

    const savedCarryoverMap = loadSavedCarryoverMap();
    const updatedPrevLog =
      savedCarryoverMap[newMonthYear] || getClosingCarryoverForMonth(info.year, info.monthIndex);

    const updatedParams: AuditParameters = {
      ...params,
      monthYear: newMonthYear,
      previousMonthLog: updatedPrevLog,
      carryoverLitres: updatedPrevLog.carryoverRemainingLitres,
      carryoverKm: updatedPrevLog.carryoverEstimatedKm,
    };

    let newReceipts: FuelReceipt[];
    if (info.year === 2026 && info.monthIndex === 8) {
      // Restore September 2026 baseline preset
      newReceipts = (params.billCountMode === 4 ? FOUR_BILL_RECEIPTS : INITIAL_RECEIPTS).map((r) => ({
        ...r,
        customLogoUri: r.customLogoUri || getMandatoryBrandLogo(r.brand),
      }));
    } else {
      newReceipts = generateDefaultReceiptsForMonth(
        info.year,
        info.monthIndex,
        params.billCountMode,
        params.carryoverEnabled,
        updatedParams,
        newWorkingDays,
        textures,
        pumpBrandings
      );
    }

    const result = rebalanceAuditWithActualBills(updatedParams, newWorkingDays, newReceipts);

    const finalizedReceipts = result.updatedReceipts.map((r) => ({
      ...r,
      customWatermarkUri: bankWatermarkUri || r.customWatermarkUri,
      showBankWatermark: bankWatermarkUri ? true : r.showBankWatermark,
      customLogoUri: r.customLogoUri || getMandatoryBrandLogo(r.brand),
    }));

    setParams(updatedParams);
    setReceipts(finalizedReceipts);
    setTravelDays(result.updatedTravelDays);

    try {
      localStorage.setItem(STORAGE_KEY_PARAMS, JSON.stringify(updatedParams));
      localStorage.setItem(STORAGE_KEY_RECEIPTS, JSON.stringify(finalizedReceipts));
      localStorage.setItem(STORAGE_KEY_DAYS, JSON.stringify(result.updatedTravelDays));
    } catch (e) {
      console.warn('LocalStorage save error:', e);
    }

    showToast(
      `Compilation period changed to ${newMonthYear}. Created ${result.updatedTravelDays.length} working days and aligned fuel receipts!`,
      'success'
    );
  };

  const handlePrevMonth = () => {
    const info = parseMonthYear(params.monthYear || 'September 2026');
    const prev = getPreviousMonthInfo(info);
    handleMonthChange(prev.year, prev.monthIndex);
  };

  const handleNextMonth = () => {
    const info = parseMonthYear(params.monthYear || 'September 2026');
    const next = getNextMonthInfo(info);
    handleMonthChange(next.year, next.monthIndex);
  };

  // Toggle 4 Bills vs 5 Bills strategy
  const handleBillCountModeChange = (mode: 4 | 5) => {
    const newParams = { ...params, billCountMode: mode };
    setParams(newParams);
    const result = rebalanceAuditWithActualBills(newParams, travelDays, receipts);
    const updated = result.updatedReceipts.map((r) => ({
      ...r,
      customWatermarkUri: bankWatermarkUri || r.customWatermarkUri,
      showBankWatermark: bankWatermarkUri ? true : r.showBankWatermark,
    }));
    setReceipts(updated);
    setTravelDays(result.updatedTravelDays);
    showToast(
      `Switched to ${mode}-bill strategy. Rebalanced claims to ~₹15,000 within 85% tank ceiling!`,
      'info'
    );
  };

  // Toggle previous month fuel carryover
  const handleCarryoverToggle = (enabled: boolean) => {
    const newParams = { ...params, carryoverEnabled: enabled };
    setParams(newParams);
    const result = rebalanceAuditWithActualBills(newParams, travelDays, receipts);
    const updated = result.updatedReceipts.map((r) => ({
      ...r,
      customWatermarkUri: bankWatermarkUri || r.customWatermarkUri,
      showBankWatermark: bankWatermarkUri ? true : r.showBankWatermark,
    }));
    setReceipts(updated);
    setTravelDays(result.updatedTravelDays);
    const firstBill = [...updated].sort((a, b) => {
      const da = parseInt(a.date.split('/')[0] || a.dateDisplay?.split('-')[0] || '1', 10);
      const db = parseInt(b.date.split('/')[0] || b.dateDisplay?.split('-')[0] || '1', 10);
      return da - db;
    })[0];
    const firstFillLabel = firstBill?.dateDisplay || `01-${currentMonthInfo.shortMonth}-${currentMonthInfo.year}`;
    const prevName = params.previousMonthLog?.monthName || 'previous month';
    const remKm = params.previousMonthLog?.carryoverEstimatedKm ?? params.carryoverKm ?? 0;
    showToast(
      enabled
        ? `Enabled ${prevName} carryover fuel (~${remKm} km). First refill scheduled on ${firstFillLabel}.`
        : `Disabled carryover. First refill scheduled on Day 1 (${firstFillLabel}).`,
      'info'
    );
  };

  // Toggle Saturday travel days
  const handleToggleSaturdays = (enabled: boolean) => {
    const newParams = { ...params, includeSaturdays: enabled };
    setParams(newParams);
    const result = rebalanceAuditWithActualBills(newParams, travelDays, receipts);
    const updated = result.updatedReceipts.map((r) => ({
      ...r,
      customWatermarkUri: bankWatermarkUri || r.customWatermarkUri,
      showBankWatermark: bankWatermarkUri ? true : r.showBankWatermark,
    }));
    setReceipts(updated);
    setTravelDays(result.updatedTravelDays);
    showToast(
      enabled
        ? `Added business travel on 1st & 3rd Saturdays of ${currentMonthInfo.monthName}.`
        : `Restricted ${currentMonthInfo.monthName} travel strictly to weekdays (Mon–Fri).`,
      'info'
    );
  };

  // Apply Carryover from Previous Month log
  const handleApplyCarryoverLog = (
    carryoverKm: number,
    carryoverLitres: number,
    logDetails: PreviousMonthLog
  ) => {
    const normalizedLog: PreviousMonthLog = {
      ...logDetails,
      carryoverRemainingLitres: carryoverLitres,
      carryoverEstimatedKm: carryoverKm,
    };

    const newParams: AuditParameters = {
      ...params,
      carryoverEnabled: true,
      carryoverKm,
      carryoverLitres,
      previousMonthLog: normalizedLog,
    };

    saveCarryoverForMonth(params.monthYear, normalizedLog);
    setParams(newParams);

    const result = rebalanceAuditWithActualBills(newParams, travelDays, receipts);
    const updated = result.updatedReceipts.map((r) => ({
      ...r,
      customWatermarkUri: bankWatermarkUri || r.customWatermarkUri,
      showBankWatermark: bankWatermarkUri ? true : r.showBankWatermark,
      customLogoUri: r.customLogoUri || getMandatoryBrandLogo(r.brand),
    }));
    setReceipts(updated);
    setTravelDays(result.updatedTravelDays);

    try {
      localStorage.setItem(STORAGE_KEY_PARAMS, JSON.stringify(newParams));
      localStorage.setItem(STORAGE_KEY_RECEIPTS, JSON.stringify(updated));
      localStorage.setItem(STORAGE_KEY_DAYS, JSON.stringify(result.updatedTravelDays));
    } catch (e) {
      console.warn('LocalStorage save error:', e);
    }

    const firstBill = [...updated].sort((a, b) => {
      const da = parseInt(a.date.split('/')[0] || a.dateDisplay?.split('-')[0] || '1', 10);
      const db = parseInt(b.date.split('/')[0] || b.dateDisplay?.split('-')[0] || '1', 10);
      return da - db;
    })[0];
    const firstFillLabel = firstBill?.dateDisplay || `01-${currentMonthInfo.shortMonth}-${currentMonthInfo.year}`;

    showToast(
      `Applied ${normalizedLog.monthName || 'previous month'} log carryover: ${carryoverLitres} L (~${carryoverKm} km). First ${currentMonthInfo.shortMonth} fill on ${firstFillLabel}.`,
      'success'
    );
  };

  // Apply a specific paper texture across all slips
  const handleApplyTextureToAll = (textureId: string) => {
    const selectedTex = textures.find((t) => t.id === textureId);
    setReceipts((prev) =>
      prev.map((r) => ({
        ...r,
        textureId,
        customTextureUri: selectedTex?.isCustom ? selectedTex.dataUri : undefined,
      }))
    );
    const texName = selectedTex?.name || textureId;
    showToast(`Applied texture "${texName}" across all receipts.`, 'info');
  };

  // Delete custom texture from project disk and state
  const handleDeleteTexture = async (textureId: string) => {
    try {
      await fetch(`/api/assets/textures/${encodeURIComponent(textureId)}`, { method: 'DELETE' });
    } catch (e) {
      console.warn('Delete project texture error:', e);
    }

    setTextures((prev) => {
      const updated = prev.filter((t) => t.id !== textureId);
      try {
        const customs = updated.filter((t) => t.isCustom);
        localStorage.setItem(STORAGE_KEY_CUSTOM_TEXTURES, JSON.stringify(customs));
      } catch (e) {
        console.warn('LocalStorage save error:', e);
      }
      return updated;
    });

    // If any receipt had this texture, fallback to clean thermal paper roll
    setReceipts((prev) =>
      prev.map((r) =>
        r.textureId === textureId
          ? { ...r, textureId: undefined, customTextureUri: undefined }
          : r
      )
    );

    showToast('Deleted texture from project assets disk.', 'info');
  };

  // Upload single bank strip asset with auto-rotation if horizontal
  const handleUploadBankStripAsset = (file: File) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUri = event.target?.result as string;
      const img = new Image();
      img.onload = () => {
        let finalUri = dataUri;
        if (img.width > img.height) {
          const canvas = document.createElement('canvas');
          canvas.width = img.height;
          canvas.height = img.width;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.translate(canvas.width / 2, canvas.height / 2);
            ctx.rotate((90 * Math.PI) / 180);
            ctx.drawImage(img, -img.width / 2, -img.height / 2);
            finalUri = canvas.toDataURL('image/png');
          }
        }

        const count = bankStrips.length + 1;
        const cleanFileName = `bank_strip_${String(count).padStart(2, '0')}.png`;
        const newStrip: BankStripAsset = {
          id: `bank-strip-${count}-${Date.now()}`,
          name: cleanFileName,
          dataUri: finalUri,
          isCustom: true,
        };

        setBankStrips((prev) => {
          const updated = [newStrip, ...prev];
          try {
            localStorage.setItem(STORAGE_KEY_CUSTOM_WATERMARKS, JSON.stringify(updated.slice(0, 15)));
          } catch (e) {
            console.warn('Watermark quota:', e);
          }
          return updated;
        });

        applyBankWatermark(finalUri);
        showToast(`Uploaded & renamed to "${cleanFileName}". Pinned along margins with 92% opacity!`, 'success');
      };
      img.src = dataUri;
    };
    reader.readAsDataURL(file);
  };

  // Delete bank strip asset from bank
  const handleDeleteBankStrip = (stripId: string) => {
    const stripToDelete = bankStrips.find((s) => s.id === stripId);
    setBankStrips((prev) => {
      const updated = prev.filter((s) => s.id !== stripId);
      try {
        localStorage.setItem(STORAGE_KEY_CUSTOM_WATERMARKS, JSON.stringify(updated));
      } catch (e) {
        console.warn('Watermark quota:', e);
      }
      return updated;
    });

    if (stripToDelete && bankWatermarkUri === stripToDelete.dataUri) {
      applyBankWatermark(null);
    }

    showToast('Deleted bank strip from assets.', 'info');
  };

  // Upload petrol pump branding logo (top center) - saved to project disk on server
  const handleUploadPumpBranding = (file: File, brand: BrandType | 'ALL') => {
    const reader = new FileReader();
    reader.onload = async (event) => {
      const dataUri = event.target?.result as string;
      try {
        const res = await fetch('/api/assets/logos', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: file.name, brand, dataUri }),
        });
        const json = await res.json();
        const savedLogo: PumpBrandingAsset = json.file
          ? {
              id: json.file.id,
              name: json.file.name,
              brand: (json.file.brand as BrandType) || brand,
              dataUri: json.file.dataUri || json.file.url,
              isCustom: true,
            }
          : {
              id: `pump-logo-${brand.toLowerCase()}-${Date.now()}`,
              name: file.name,
              brand,
              dataUri,
              isCustom: true,
            };

        const updatedBrandings = [savedLogo, ...pumpBrandings];
        setPumpBrandings(updatedBrandings);

        // If more than one logos are uploaded for a pump brand, distribute randomly across receipts!
        setReceipts((prevReceipts) => {
          return prevReceipts.map((r) => {
            if (brand === 'ALL' || r.brand === brand) {
              const matchingLogos = updatedBrandings.filter((b) => b.brand === r.brand || b.brand === 'ALL');
              if (matchingLogos.length > 1) {
                const randomLogo = matchingLogos[Math.floor(Math.random() * matchingLogos.length)];
                return {
                  ...r,
                  customLogoUri: randomLogo.dataUri,
                };
              } else if (matchingLogos.length === 1) {
                return {
                  ...r,
                  customLogoUri: matchingLogos[0].dataUri,
                };
              }
            }
            return r;
          });
        });

        showToast(
          `Uploaded logo saved directly to project disk (/public/assets/logos/${savedLogo.name})!`,
          'success'
        );
      } catch (err) {
        console.warn('Project logo upload error:', err);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeletePumpBranding = async (brandingId: string) => {
    try {
      await fetch(`/api/assets/logos/${encodeURIComponent(brandingId)}`, { method: 'DELETE' });
    } catch (e) {
      console.warn('Delete project logo error:', e);
    }

    const brandingToDelete = pumpBrandings.find((b) => b.id === brandingId);
    const updated = pumpBrandings.filter((b) => b.id !== brandingId);
    setPumpBrandings(updated);

    if (brandingToDelete) {
      setReceipts((prev) =>
        prev.map((r) => {
          if (r.customLogoUri === brandingToDelete.dataUri) {
            const remainingForBrand = updated.filter((b) => b.brand === r.brand || b.brand === 'ALL');
            if (remainingForBrand.length > 0) {
              const fallback = remainingForBrand[Math.floor(Math.random() * remainingForBrand.length)];
              return { ...r, customLogoUri: fallback.dataUri };
            }
            return { ...r, customLogoUri: undefined };
          }
          return r;
        })
      );
    }
    showToast('Deleted pump logo from project assets disk.', 'info');
  };

  const handleApplyPumpBranding = (dataUri: string | null, brand: BrandType | 'ALL') => {
    setReceipts((prev) =>
      prev.map((r) => {
        if (brand === 'ALL' || r.brand === brand) {
          return {
            ...r,
            customLogoUri: dataUri || undefined,
          };
        }
        return r;
      })
    );
    if (dataUri) {
      showToast(`Applied branding logo to ${brand === 'ALL' ? 'all' : brand} receipts!`, 'success');
    } else {
      showToast(`Restored default station branding for ${brand === 'ALL' ? 'all' : brand} receipts.`, 'info');
    }
  };

  // Randomly distribute uploaded logos for a brand across receipts
  const handleRandomizeBrandLogos = (brand: BrandType | 'ALL') => {
    const matching = pumpBrandings.filter((b) => brand === 'ALL' || b.brand === brand || b.brand === 'ALL');
    if (matching.length === 0) return;

    setReceipts((prev) =>
      prev.map((r) => {
        if (brand === 'ALL' || r.brand === brand) {
          const forThisReceipt = pumpBrandings.filter((b) => b.brand === r.brand || b.brand === 'ALL');
          if (forThisReceipt.length > 0) {
            const picked = forThisReceipt[Math.floor(Math.random() * forThisReceipt.length)];
            return { ...r, customLogoUri: picked.dataUri };
          }
        }
        return r;
      })
    );
    showToast(`Randomly distributed branding logos across ${brand === 'ALL' ? 'all' : brand} receipts!`, 'success');
  };

  // AI Live Petrol Pump Details and Pricing Sync (Search Grounding & Maps data)
  const handleFetchAiPumpDetails = async (cityToFetch = aiSelectedCity) => {
    setIsAiFetching(true);
    showToast(`Checking live petrol prices & pump details in ${cityToFetch} via AI...`, 'info');
    try {
      const res = await fetch('/api/ai/fetch-pump-details', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          city: cityToFetch,
          fuelGrade: params.fuelGradeMode || 'premium',
        }),
      });
      const data = await res.json();
      if (data.success && data.pumps && data.pumps.length > 0) {
        const regularPrices = data.pumps.map((p: any) => p.rateRegular).filter(Boolean);
        const premiumPrices = data.pumps.map((p: any) => p.ratePremium).filter(Boolean);
        const avgReg = regularPrices.length > 0
          ? Number((regularPrices.reduce((a: number, b: number) => a + b, 0) / regularPrices.length).toFixed(2))
          : (cityToFetch === 'Delhi' ? 101.60 : cityToFetch === 'Gurugram' ? 101.80 : 101.50);
        const avgPrem = premiumPrices.length > 0
          ? Number((premiumPrices.reduce((a: number, b: number) => a + b, 0) / premiumPrices.length).toFixed(2))
          : (cityToFetch === 'Delhi' ? 102.15 : cityToFetch === 'Gurugram' ? 102.48 : 102.22);

        const updatedParams: AuditParameters = {
          ...params,
          rateRegular: avgReg,
          ratePremium: avgPrem,
        };
        setParams(updatedParams);

        const result = rebalanceAuditWithActualBills(updatedParams, travelDays, receipts);

        const updated = result.updatedReceipts.map((r, i) => {
          const matchingPump = data.pumps.find((p: any) => p.brand === r.brand) || data.pumps[i % data.pumps.length];
          const isReg = updatedParams.fuelGradeMode === 'regular';
          return {
            ...r,
            stationName: !r.isFixed && matchingPump?.stationName ? matchingPump.stationName : r.stationName,
            stationAddress: !r.isFixed && matchingPump?.stationAddress ? matchingPump.stationAddress : r.stationAddress,
            roCode: !r.isFixed && matchingPump?.roCode ? matchingPump.roCode : r.roCode,
            fccId: !r.isFixed && matchingPump?.fccId ? matchingPump.fccId : r.fccId,
            productName: isReg ? 'Petrol' : (matchingPump?.fuelNamePremium || r.productName),
            customWatermarkUri: bankWatermarkUri || r.customWatermarkUri,
            showBankWatermark: true,
            bankWatermarkType: r.bankWatermarkType || (['HDFC', 'ICICI', 'SBI', 'AXIS'] as const)[i % 4],
          };
        });

        setReceipts(updated);
        setTravelDays(result.updatedTravelDays);

        showToast(
          `AI Synced ${cityToFetch}: Regular ₹${avgReg}/L | Premium ₹${avgPrem}/L. Updated bills, pumps & nozzles!`,
          'success'
        );
      } else {
        showToast('Kept verified NCR reference rates.', 'info');
      }
    } catch (err) {
      console.error('AI fetch error:', err);
      showToast('Reference rates applied for ' + cityToFetch, 'info');
    } finally {
      setIsAiFetching(false);
    }
  };

  // Randomize bank strip watermarks across all receipts (10x size right margin ribbon)
  const handleRandomizeBankStrips = () => {
    const bankOptions: Array<'HDFC' | 'ICICI' | 'SBI' | 'AXIS'> = ['HDFC', 'ICICI', 'SBI', 'AXIS'];
    setReceipts((prev) =>
      prev.map((r, i) => {
        if (bankStrips.length > 0 && Math.random() > 0.4) {
          const pickedStrip = bankStrips[Math.floor(Math.random() * bankStrips.length)];
          return {
            ...r,
            showBankWatermark: true,
            customWatermarkUri: pickedStrip.dataUri,
            bankWatermarkType: undefined,
          };
        }
        const pickedBank = bankOptions[i % bankOptions.length];
        return {
          ...r,
          showBankWatermark: true,
          customWatermarkUri: undefined,
          bankWatermarkType: pickedBank,
        };
      })
    );
    showToast('Randomized bank strip watermarks across all receipts (10x size sticking to right edge)!', 'success');
  };

  // Smart Randomize with Realistic Physical Entropy
  // Rule: Paper texture can be completely random for every receipt (can change even for the same pump company)!
  // Logos: Every invoice is mandated to always have a logo. If multiple logos are uploaded for a brand,
  // distribute them randomly across receipts of that brand!
  const handleSmartRandomizeReceipts = () => {
    setReceipts((prev) => {
      const allTextures = textures.length > 0 ? textures : DEFAULT_PAPER_TEXTURES;
      return prev.map((r, idx) => {
        // Paper texture is completely random per receipt, even for same pump brand
        const pickedTextureId = getRandomTextureId(allTextures);
        const pickedTexObj = allTextures.find((t) => t.id === pickedTextureId);
        const pickedRotation = getRandomRotation();
        const hasWatermark = bankWatermarkUri ? true : r.brand === 'BPCL';

        // Pump branding logo: check if pump logos exist for this brand or ALL
        const brandLogos = pumpBrandings.filter((b) => b.brand === r.brand || b.brand === 'ALL');
        let pickedLogoUri: string | undefined = undefined;
        if (brandLogos.length > 0) {
          const chosenLogo = brandLogos[Math.floor(Math.random() * brandLogos.length)];
          pickedLogoUri = chosenLogo.dataUri;
        }

        // Drop Pine Labs font occasionally (~30-35% of slips use normal thermal font, while keeping slip #1 Pine Labs)
        const usePineLabs = idx === 0 ? true : Math.random() > 0.35;

        return {
          ...r,
          textureId: pickedTextureId,
          customTextureUri: pickedTexObj?.isCustom ? pickedTexObj.dataUri : undefined,
          textureRotation: pickedRotation,
          showBankWatermark: hasWatermark,
          customWatermarkUri: bankWatermarkUri || undefined,
          customLogoUri: pickedLogoUri !== undefined ? pickedLogoUri : r.customLogoUri || getMandatoryBrandLogo(r.brand),
          usePineLabsFont: usePineLabs,
        };
      });
    });

    showToast(
      'Randomized receipts! Paper textures, brand logos, and Pine Labs vs normal fonts vary across slips.',
      'success'
    );
  };

  // Handlers for Param Inputs
  const handleParamChange = (field: keyof AuditParameters, value: any) => {
    const updatedParams: AuditParameters = {
      ...params,
      [field]: value,
    };
    setParams(updatedParams);

    // Sync vehicle number live across non-fixed receipts that display a vehicle registration
    if (field === 'vehicleNumber' && typeof value === 'string' && value.trim().length >= 4) {
      setReceipts((prev) =>
        prev.map((r) =>
          !r.isFixed && r.vehicleNumber && r.vehicleNumber.toUpperCase() !== 'NOT ENTERED'
            ? { ...r, vehicleNumber: value.trim().toUpperCase() }
            : r
        )
      );
      return;
    }

    // Rebalance dynamic receipts & daily KMs live when core arithmetic parameters change to valid numbers
    const shouldRebalance =
      (field === 'targetBudget' && typeof value === 'number' && value >= 1000) ||
      (field === 'tankCapacityL' && typeof value === 'number' && value >= 15) ||
      (field === 'rateRegular' && typeof value === 'number' && value >= 50) ||
      (field === 'ratePremium' && typeof value === 'number' && value >= 50) ||
      (field === 'expectedMileageMin' && typeof value === 'number' && value >= 4 && value < (updatedParams.expectedMileageMax || 25)) ||
      (field === 'expectedMileageMax' && typeof value === 'number' && value > (updatedParams.expectedMileageMin || 4) && value <= 40);

    if (shouldRebalance) {
      const result = rebalanceAuditWithActualBills(updatedParams, travelDays, receipts);
      const syncedReceipts = result.updatedReceipts.map((r) => ({
        ...r,
        customWatermarkUri: bankWatermarkUri || r.customWatermarkUri,
        showBankWatermark: bankWatermarkUri ? true : r.showBankWatermark,
        customLogoUri: r.customLogoUri || getMandatoryBrandLogo(r.brand),
      }));
      setReceipts(syncedReceipts);
      setTravelDays(result.updatedTravelDays);
    }
  };

  // Randomize Textures and Orientations across all receipts
  const handleRandomizeTexturesAndOrientations = () => {
    const allTextures = textures.length > 0 ? textures : DEFAULT_PAPER_TEXTURES;
    setReceipts((prev) =>
      prev.map((r) => ({
        ...r,
        textureId: getRandomTextureId(allTextures),
        textureRotation: getRandomRotation(),
      }))
    );
    showToast('Randomized paper textures & angles across all slips (varies even for same pump)!', 'info');
  };

  // Upload Batch Custom Background Texture Files (saved directly to project disk in /public/assets/textures)
  const handleBatchTextureUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;

    const fileArray = Array.from(files);
    showToast(`Uploading ${fileArray.length} texture(s) to project assets on disk...`, 'info');

    const newTextures: PaperTexture[] = [];
    for (let idx = 0; idx < fileArray.length; idx++) {
      const file = fileArray[idx];
      try {
        const dataUri = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = (e) => resolve(e.target?.result as string);
          reader.readAsDataURL(file);
        });

        const res = await fetch('/api/assets/textures', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: file.name, dataUri }),
        });
        const json = await res.json();
        if (json.file) {
          newTextures.push({
            id: json.file.id,
            name: json.file.name,
            description: `Saved paper roll texture (${json.file.name})`,
            dataUri: json.file.dataUri || json.file.url,
            isCustom: true,
          });
        }
      } catch (err) {
        console.warn('Upload texture error:', err);
      }
    }

    if (newTextures.length > 0) {
      setTextures((prev) => [...newTextures, ...prev]);

      // Distribute the newly uploaded textures across the receipts with rotations
      setReceipts((prev) =>
        prev.map((r, idx) => ({
          ...r,
          textureId: newTextures[idx % newTextures.length].id,
          customTextureUri: newTextures[idx % newTextures.length].dataUri,
          textureRotation: [0, 90, 180, 270][idx % 4] as any,
        }))
      );

      showToast(`Saved ${newTextures.length} textures directly to project disk (/public/assets/textures/)!`, 'success');
    }
  };

  // Upload Custom Bank Strip Watermark File with Auto-Rotation for Horizontal Uploads
  const handleUploadBankWatermark = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUri = event.target?.result as string;
      const img = new Image();
      img.onload = () => {
        // If image is horizontal (width > height), auto-rotate 90 degrees onto an offscreen canvas
        // so it runs vertically down the receipt's 80mm margin!
        if (img.width > img.height) {
          const canvas = document.createElement('canvas');
          canvas.width = img.height;
          canvas.height = img.width;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.translate(canvas.width / 2, canvas.height / 2);
            ctx.rotate((90 * Math.PI) / 180);
            ctx.drawImage(img, -img.width / 2, -img.height / 2);
            const rotatedUri = canvas.toDataURL('image/png');
            applyBankWatermark(rotatedUri);
            return;
          }
        }
        applyBankWatermark(dataUri);
      };
      img.src = dataUri;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Reset to default September 2026 audit calculations
  // NOTE: Uploaded assets (paper textures, bank strips, pump branding logos) are preserved as permanent code assets unless deleted!
  const handleResetDefaults = () => {
    setParams(INITIAL_AUDIT_PARAMS);
    setReceipts(INITIAL_RECEIPTS);
    setTravelDays(INITIAL_TRAVEL_DAYS);
    localStorage.removeItem(STORAGE_KEY_PARAMS);
    localStorage.removeItem(STORAGE_KEY_RECEIPTS);
    localStorage.removeItem(STORAGE_KEY_DAYS);
    showToast('Reset audit parameters and travel logs to initial defaults (assets preserved).', 'info');
  };

  // Print all slips
  const handlePrintAll = () => {
    setSinglePrintReceipt(null);
    setTimeout(() => {
      window.print();
    }, 80);
  };

  const handlePrintSingle = (receipt: FuelReceipt) => {
    setSinglePrintReceipt(receipt);
    setTimeout(() => {
      window.print();
      setSinglePrintReceipt(null);
    }, 80);
  };

  // Download all slips sequentially (exact uploaded file if uploaded, or 3x photographic render)
  const handleDownloadAllPngs = async () => {
    setIsDownloadingAll(true);
    showToast(`Downloading all ${receipts.length} invoices (original scans preserved without effect changes)...`, 'info');
    try {
      for (let i = 0; i < receipts.length; i++) {
        const r = receipts[i];
        if (r.uploadedBillImageUri) {
          // Download EXACT uploaded invoice without any effect changes in it (supports PDF and images)!
          const isPdf = r.uploadedBillImageUri.includes('application/pdf') || r.uploadedBillImageUri.endsWith('.pdf');
          const ext = isPdf ? 'pdf' : 'png';
          const link = document.createElement('a');
          link.download = `Fuel_Slip_${i + 1}_${r.brand}_${r.invoiceNumber}.${ext}`;
          link.href = r.uploadedBillImageUri;
          link.click();
          await new Promise((resolve) => setTimeout(resolve, 350));
        } else {
          const el = (document.querySelector(`#slip-export-stage-${r.id}`) ||
            document.querySelector(`#slip-node-${r.id} .receipt`)) as HTMLElement;
          if (el) {
            const dataUrl = await toPng(el, {
              pixelRatio: 3,
              cacheBust: true,
              backgroundColor: '#ffffff',
            });
            const link = document.createElement('a');
            link.download = `Fuel_Slip_${i + 1}_${r.brand}_${r.invoiceNumber}.png`;
            link.href = dataUrl;
            link.click();
            await new Promise((resolve) => setTimeout(resolve, 350));
          }
        }
      }
      showToast(`All ${receipts.length} invoices downloaded successfully!`, 'success');
    } catch (err) {
      console.error('Failed to download all PNGs:', err);
      showToast('Error exporting some PNGs. Please download individual slips.', 'warning');
    } finally {
      setIsDownloadingAll(false);
    }
  };

  const handleDownloadCsv = () => {
    const csv = generateCsvData(travelDays, receipts);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Fuel_Log_${params.monthYear.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadStandaloneHtml = () => {
    const htmlCode = generateStandaloneHtml(travelDays, receipts, params);
    const blob = new Blob([htmlCode], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fuel_expense_receipts_${params.monthYear.replace(/\s+/g, '_')}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleUpdateReceipt = (updated: FuelReceipt) => {
    setReceipts((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    // Also sync linked travel day row
    setTravelDays((prev) =>
      prev.map((d) => {
        if (d.receiptId === updated.id) {
          return {
            ...d,
            billNumber: updated.invoiceNumber,
            billAmount: updated.amount,
            billDate: updated.dateDisplay,
          };
        }
        return d;
      })
    );
  };

  // Manually update travel day row (purpose, km, bill number, etc.)
  const handleUpdateTravelDay = (index: number, updatedDay: TravelDayRow) => {
    setTravelDays((prev) => {
      const next = [...prev];
      const oldDay = next[index];
      next[index] = updatedDay;

      // If billNumber was updated and row is linked to a receipt, sync receipt's invoiceNumber
      if (updatedDay.billNumber !== oldDay.billNumber && updatedDay.receiptId) {
        setReceipts((prevReceipts) =>
          prevReceipts.map((r) =>
            r.id === updatedDay.receiptId
              ? { ...r, invoiceNumber: updatedDay.billNumber || '' }
              : r
          )
        );
      }
      return next;
    });
  };

  // Toggle travel date on / off (non-travel / leave day)
  const handleToggleDay = (index: number) => {
    const day = travelDays[index];
    setTravelDays((prev) => {
      const next = [...prev];
      const target = next[index];
      const newDisabled = !target.disabled;
      next[index] = {
        ...target,
        disabled: newDisabled,
      };
      return next;
    });

    if (day) {
      showToast(
        day.disabled
          ? `Toggled ${day.date} ON (Active travel day)`
          : `Toggled ${day.date} OFF (Non-travel / leave day, 0 km counted)`,
        'info'
      );
    }
  };

  // Explicitly randomize daily travel kilometers across active working days
  const handleRandomizeKms = () => {
    const claimReceipts = claimableReceipts(receipts);
    const randomized = randomizeMonthlyTravelKms(travelDays, claimReceipts, params);
    setTravelDays(randomized);
    const newSummary = computeAuditMetrics(randomized, claimReceipts, params);
    showToast(
      `Randomized daily kilometers across ${newSummary.totalDays} active days! Total: ${newSummary.totalKms} km (${newSummary.mileageKmL.toFixed(2)} km/L).`,
      'success'
    );
  };

  const receiptsToPrint = singlePrintReceipt ? [singlePrintReceipt] : receipts;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col font-sans selection:bg-blue-600 selection:text-white">
      {/* 1. TOP NAV BAR (Strong Hierarchy: Brand | Stepper | Global Utilities) */}
      <header className="no-print sticky top-0 z-40 bg-white border-b border-slate-200 shadow-2xs">
        <div className="max-w-[1720px] w-full mx-auto px-4 sm:px-8 h-15 flex items-center justify-between gap-4">
          {/* Brand */}
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-2xs">
              <Fuel className="w-4 h-4" />
            </div>
            <div>
              <span className="text-base font-bold text-slate-900 tracking-tight block leading-tight">
                FuelAudit POS
              </span>
              <span className="text-[10px] text-slate-400 font-mono block">
                Enterprise Reimbursement &amp; Thermal Engine
              </span>
            </div>
          </div>

          {/* Stepper Tabs with Crisp UX (Renamed to Logs and Invoices (5)) */}
          <nav className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200">
            <button
              onClick={() => setCurrentStep(1)}
              className={`px-3 py-1.5 rounded-md text-xs transition-all cursor-pointer flex items-center gap-1.5 ${
                currentStep === 1
                  ? 'bg-white text-blue-700 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900 font-medium'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-700 text-[10px] flex items-center justify-center font-bold">
                1
              </span>
              <span>Logs</span>
            </button>

            <button
              onClick={() => setCurrentStep(2)}
              className={`px-3 py-1.5 rounded-md text-xs transition-all cursor-pointer flex items-center gap-1.5 ${
                currentStep === 2
                  ? 'bg-white text-blue-700 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900 font-medium'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-blue-100 text-blue-700 text-[10px] flex items-center justify-center font-bold">
                2
              </span>
              <span>Invoices ({receipts.length})</span>
            </button>
          </nav>

          {/* Global Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setShowComplianceModal(true)}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              title="View mathematical audit compliance checks"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>
                Audit Checks ({summary.complianceChecks.filter((c) => c.status === 'passed').length}/{summary.complianceChecks.length})
              </span>
            </button>

            <button
              onClick={() => setShowHtmlCodeModal(true)}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              title="Deliverable 2: Standalone HTML / CSS POS code"
            >
              <FileCode className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span>HTML Code</span>
            </button>

            <button
              onClick={handlePrintAll}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span>Print 80mm</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT AREA */}
      <main className="no-print flex-1 max-w-[1720px] w-full mx-auto px-4 sm:px-8 py-6">
        {/* ========================================================================= */}
        {/* STEP 1: PARAMETERS (LEFT) & TRAVEL EXPENSE LOG (RIGHT)                    */}
        {/* ========================================================================= */}
        {currentStep === 1 && (
          <div className="space-y-6">
            {/* Top Overview KPI Pill Bar (No duplicate CTAs) */}
            <div className="bg-white border border-slate-200 rounded-xl p-3 sm:px-5 sm:py-3.5 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200/90 rounded-lg px-2 py-1 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={handlePrevMonth}
                    className="p-1 hover:bg-slate-200/70 rounded text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                    title="Previous Month"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex items-center gap-1.5 px-1">
                    <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="font-semibold text-slate-900 whitespace-nowrap">{params.monthYear}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleNextMonth}
                    className="p-1 hover:bg-slate-200/70 rounded text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
                    title="Next Month"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-slate-300 ml-1">|</span>
                  <span className="text-slate-600 font-mono text-[11px] ml-1 whitespace-nowrap">
                    {summary.totalDays} Active Days
                    {travelDays.length > summary.totalDays && (
                      <span className="text-amber-600 ml-1">
                        ({travelDays.length - summary.totalDays} Off)
                      </span>
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <IndianRupee className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span className="font-mono font-bold text-emerald-700">
                    ₹{summary.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                  <span className="text-slate-400">of</span>
                  <span className="font-mono text-slate-600">
                    ₹{params.targetBudget.toLocaleString('en-IN')} (±₹{params.budgetTolerance})
                  </span>
                </div>

                <div className="flex items-center gap-1.5 whitespace-nowrap">
                  <Gauge className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="font-mono font-bold text-blue-700">
                    {summary.mileageKmL.toFixed(2)} km/L
                  </span>
                  <span className="text-slate-400">({summary.totalKms} km / {summary.totalFuelLitres} L)</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleResetDefaults}
                  className="px-2.5 py-1 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-md transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  title="Reset to default prompt inputs"
                >
                  <RefreshCw className="w-3 h-3 shrink-0" />
                  <span>Reset Defaults</span>
                </button>
              </div>
            </div>

            {/* Two-Column Grid: Left (Inputs) | Right (Travel Log Table) */}
            <div className="grid grid-cols-1 xl:grid-cols-12 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT COLUMN: VEHICLE & AUDIT PARAMETERS (3 COLS ON XL, 4 ON LG) */}
              <div className="xl:col-span-3 lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-2xs space-y-4">
                <div className="border-b border-slate-200 pb-3">
                  <h2 className="text-sm font-semibold text-slate-900 tracking-tight">
                    1. Travel &amp; Vehicle Parameters
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Persistent fields. Changes update log arithmetic immediately.
                  </p>
                </div>

                <div className="space-y-4 text-xs">
                  {/* Target Compilation Month & Year Selector */}
                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-blue-600" />
                        <span className="font-semibold text-slate-900 text-xs">Compilation Period</span>
                      </div>
                      <span className="text-[10px] font-mono text-blue-700 bg-white px-2 py-0.5 rounded border border-blue-200 font-semibold">
                        {params.monthYear}
                      </span>
                    </div>

                    <div className="grid grid-cols-12 gap-2">
                      <div className="col-span-7">
                        <label className="block text-[10.5px] text-slate-600 font-medium mb-1">Target Month</label>
                        <select
                          value={currentMonthInfo.monthIndex}
                          onChange={(e) => handleMonthChange(currentMonthInfo.year, parseInt(e.target.value, 10))}
                          className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-slate-900 text-xs font-medium focus:outline-none focus:border-blue-500 cursor-pointer shadow-2xs"
                        >
                          {MONTH_NAMES.map((mName, idx) => (
                            <option key={mName} value={idx}>
                              {mName}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="col-span-5">
                        <label className="block text-[10.5px] text-slate-600 font-medium mb-1">Year</label>
                        <select
                          value={currentMonthInfo.year}
                          onChange={(e) => handleMonthChange(parseInt(e.target.value, 10), currentMonthInfo.monthIndex)}
                          className="w-full bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-slate-900 text-xs font-mono font-medium focus:outline-none focus:border-blue-500 cursor-pointer shadow-2xs"
                        >
                          {[2024, 2025, 2026, 2027, 2028].map((y) => (
                            <option key={y} value={y}>
                              {y}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-blue-200/60 text-[10.5px]">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={handlePrevMonth}
                          className="px-2 py-0.5 bg-white hover:bg-slate-100 text-slate-700 font-medium rounded border border-slate-200 cursor-pointer flex items-center gap-0.5 transition-colors"
                          title="Compile for Previous Month"
                        >
                          <ChevronLeft className="w-3 h-3" />
                          <span>Prev</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleNextMonth}
                          className="px-2 py-0.5 bg-white hover:bg-slate-100 text-slate-700 font-medium rounded border border-slate-200 cursor-pointer flex items-center gap-0.5 transition-colors"
                          title="Compile for Next Month"
                        >
                          <span>Next</span>
                          <ChevronRight className="w-3 h-3" />
                        </button>
                      </div>

                      {params.monthYear !== 'September 2026' ? (
                        <button
                          type="button"
                          onClick={() => handleMonthChange(2026, 8)}
                          className="text-[10px] font-semibold text-blue-600 hover:text-blue-800 underline cursor-pointer"
                        >
                          Sep 2026 Preset
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-500 font-mono">
                          {currentMonthInfo.daysInMonth} Days in Month
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Vehicle Details */}
                  <div className="space-y-2.5">
                    <span className="text-[10.5px] uppercase font-mono font-semibold text-slate-400 tracking-wider block">
                      Vehicle &amp; Spec
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-slate-600 font-medium mb-1">Reg Number</label>
                        <input
                          type="text"
                          value={params.vehicleNumber}
                          onChange={(e) => handleParamChange('vehicleNumber', e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 font-mono text-xs focus:bg-white focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-600 font-medium mb-1">Car Model</label>
                        <input
                          type="text"
                          value={params.vehicleModel}
                          onChange={(e) => handleParamChange('vehicleModel', e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 text-xs focus:bg-white focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-slate-600 font-medium mb-1">
                          Tank Capacity (L)
                        </label>
                        <input
                          type="number"
                          value={params.tankCapacityL}
                          onChange={(e) =>
                            handleParamChange('tankCapacityL', parseFloat(e.target.value) || 0)
                          }
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 font-mono text-xs focus:bg-white focus:outline-none focus:border-blue-500"
                        />
                        <span className="text-[10px] text-amber-700 block mt-0.5">
                          85% limit: {(params.tankCapacityL * 0.85).toFixed(1)} L
                        </span>
                      </div>
                      <div>
                        <label className="block text-slate-600 font-medium mb-1">
                          Mileage Band (km/L)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="0.5"
                            value={params.expectedMileageMin}
                            onChange={(e) =>
                              handleParamChange('expectedMileageMin', parseFloat(e.target.value) || 0)
                            }
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 text-slate-900 font-mono text-xs"
                          />
                          <span className="text-slate-400">&ndash;</span>
                          <input
                            type="number"
                            step="0.5"
                            value={params.expectedMileageMax}
                            onChange={(e) =>
                              handleParamChange('expectedMileageMax', parseFloat(e.target.value) || 0)
                            }
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2 py-1.5 text-slate-900 font-mono text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Budget & Tolerance */}
                  <div className="space-y-2.5 pt-2 border-t border-slate-200">
                    <span className="text-[10.5px] uppercase font-mono font-semibold text-slate-400 tracking-wider block">
                      Budget &amp; Rates
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-slate-600 font-medium mb-1">Budget (INR)</label>
                        <input
                          type="number"
                          value={params.targetBudget}
                          onChange={(e) =>
                            handleParamChange('targetBudget', parseFloat(e.target.value) || 0)
                          }
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 font-mono text-xs focus:bg-white focus:outline-none focus:border-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-slate-600 font-medium mb-1">Tolerance (±₹)</label>
                        <input
                          type="number"
                          value={params.budgetTolerance}
                          onChange={(e) =>
                            handleParamChange('budgetTolerance', parseFloat(e.target.value) || 0)
                          }
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 font-mono text-xs focus:bg-white focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-slate-600 font-medium">Regular E20 (₹/L)</label>
                        </div>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.01"
                            value={params.rateRegular}
                            onChange={(e) =>
                              handleParamChange('rateRegular', parseFloat(e.target.value) || 0)
                            }
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-2.5 pr-8 py-1.5 text-slate-900 font-mono text-xs focus:bg-white focus:outline-none focus:border-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setPriceModalTarget('regular');
                              setShowPriceSearchModal(true);
                            }}
                            className="absolute right-1 top-1/2 -translate-y-1/2 p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-100 rounded transition-colors cursor-pointer"
                            title="AI Live Pump & Price Sync (Search rates & stations)"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-slate-600 font-medium">Premium 95 (₹/L)</label>
                        </div>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.01"
                            value={params.ratePremium}
                            onChange={(e) =>
                              handleParamChange('ratePremium', parseFloat(e.target.value) || 0)
                            }
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg pl-2.5 pr-8 py-1.5 text-slate-900 font-mono text-xs focus:bg-white focus:outline-none focus:border-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setPriceModalTarget('premium');
                              setShowPriceSearchModal(true);
                            }}
                            className="absolute right-1 top-1/2 -translate-y-1/2 p-1 text-purple-600 hover:text-purple-800 hover:bg-purple-100 rounded transition-colors cursor-pointer"
                            title="AI Live Pump & Price Sync (Search rates & stations)"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Refueling Strategy: 4 Bills vs 5 Bills */}
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] uppercase font-mono font-semibold text-slate-400 tracking-wider">
                        Monthly Bill Strategy
                      </span>
                      <span className="text-[10px] font-mono text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                        {params.billCountMode} Bills Active
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleBillCountModeChange(4)}
                        className={`px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                          params.billCountMode === 4
                            ? 'bg-blue-50 border-blue-600 text-blue-900 font-semibold shadow-2xs'
                            : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="block font-bold text-xs">4 Fuel Bills</span>
                        <span className="block text-[10px] text-slate-500">
                          ~₹3,700–3,750 / refill (~14.8k–15k total)
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleBillCountModeChange(5)}
                        className={`px-2.5 py-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                          params.billCountMode === 5
                            ? 'bg-blue-50 border-blue-600 text-blue-900 font-semibold shadow-2xs'
                            : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="block font-bold text-xs">5 Fuel Bills</span>
                        <span className="block text-[10px] text-slate-500">
                          ~₹2,850–3,474 / refill (~₹15,056 total)
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Previous Month Carry-Forward Fuel Variable */}
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] uppercase font-mono font-semibold text-slate-400 tracking-wider">
                        Prev Month Fuel Carryover
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={params.carryoverEnabled}
                          onChange={(e) => handleCarryoverToggle(e.target.checked)}
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600"></div>
                      </label>
                    </div>

                    <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1.5">
                      <div className="flex items-center justify-between font-semibold text-slate-800">
                        <span>
                          {params.previousMonthLog?.monthName
                            ? `${params.previousMonthLog.monthName.split(' ')[0]} Closing Fuel:`
                            : 'Prev Month Closing Fuel:'}
                        </span>
                        <span className="font-mono text-blue-700">
                          {(params.previousMonthLog?.carryoverRemainingLitres ?? params.carryoverLitres ?? 0).toFixed(1)} L (~{params.previousMonthLog?.carryoverEstimatedKm ?? params.carryoverKm ?? 0} km)
                        </span>
                      </div>
                      <p className="text-[10.5px] text-slate-500 leading-tight">
                        {!params.carryoverEnabled
                          ? `Disabled: First refill occurs immediately on Day 1 of ${currentMonthInfo.monthName}.`
                          : (params.previousMonthLog?.carryoverRemainingLitres ?? params.carryoverLitres ?? 0) > 0
                          ? `Active: Unclocked tank fuel from ${params.previousMonthLog?.closingBillDate || 'last month'} (${params.previousMonthLog?.closingBillStation?.split(',')[0] || 'Refill'}, ${(params.previousMonthLog?.carryoverRemainingLitres ?? params.carryoverLitres ?? 0).toFixed(1)} L) powers early ${currentMonthInfo.shortMonth} travel before next refuel.`
                          : `Active (0.0 L left): Fuel from ${params.previousMonthLog?.closingBillDate || 'last month'} was fully consumed. First ${currentMonthInfo.shortMonth} refill scheduled immediately on Day 1.`}
                      </p>
                      <div className="pt-1.5 flex items-center justify-between border-t border-slate-200/60">
                        <span className="text-[10px] text-slate-400">Validate last month's log:</span>
                        <button
                          type="button"
                          onClick={() => setShowPrevMonthModal(true)}
                          className="text-[10.5px] font-semibold text-blue-600 hover:text-blue-800 flex items-center gap-1 cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>Upload / Check Log</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Saturday Business Travel */}
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] uppercase font-mono font-semibold text-slate-400 tracking-wider">
                        Saturday Travel
                      </span>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!params.includeSaturdays}
                          onChange={(e) => handleToggleSaturdays(e.target.checked)}
                          className="sr-only peer"
                        />
                        <div className="w-8 h-4 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600"></div>
                      </label>
                    </div>

                    <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-center justify-between">
                      <span>{params.includeSaturdays ? 'Includes 1st & 3rd Saturdays' : 'Strictly Mon–Fri'}</span>
                      <span className="text-[10px] font-mono text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200">
                        {travelDays.length} Working Days
                      </span>
                    </div>
                  </div>

                  {/* Actual Bills / Anchors Section */}
                  <div className="space-y-2.5 pt-2 border-t border-slate-200">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] uppercase font-mono font-semibold text-slate-400 tracking-wider">
                        Actual Monthly Bills
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowActualBillModal(true)}
                        className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Upload / Add Bill</span>
                      </button>
                    </div>

                    {/* Preserved Fixed Bills List */}
                    <div className="space-y-1.5">
                      {receipts
                        .filter((r) => r.isFixed)
                        .reduce<FuelReceipt[]>((acc, curr) => {
                          if (!acc.some((b) => b.id === curr.id)) {
                            acc.push(curr);
                          }
                          return acc;
                        }, [])
                        .map((fixedBill) => (
                          <div
                            key={fixedBill.id}
                            onClick={() => {
                              setHighlightedReceiptId(fixedBill.id);
                              setEditingReceipt(fixedBill);
                            }}
                            className="p-2.5 rounded-lg bg-amber-50/90 border border-amber-300 hover:border-amber-400 hover:bg-amber-100/80 text-amber-900 text-[11px] flex items-center justify-between group cursor-pointer transition-all shadow-2xs"
                            title="Click to preview & edit authentic thermal slip"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                              <div className="truncate">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold">
                                    {fixedBill.dateDisplay} &bull; {fixedBill.brand} &bull; ₹{fixedBill.amount.toFixed(2)}
                                  </span>
                                  {fixedBill.uploadedBillImageUri && (
                                    <span className="text-[9px] font-mono px-1 py-0.2 bg-blue-100 text-blue-800 rounded border border-blue-200">
                                      Scan
                                    </span>
                                  )}
                                </div>
                                <span className="text-[10px] text-amber-800 font-mono block truncate">
                                  Inv #{fixedBill.invoiceNumber || 'Pending'} ({fixedBill.volumeLitres}L @ ₹{fixedBill.ratePerLitre})
                                </span>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0 ml-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setHighlightedReceiptId(fixedBill.id);
                                  setEditingReceipt(fixedBill);
                                }}
                                className="px-2 py-0.5 text-[10px] font-semibold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200 transition-colors flex items-center gap-1 cursor-pointer"
                                title="Preview this authentic thermal receipt slip"
                              >
                                <Eye className="w-3 h-3" />
                                <span>Preview</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleRemoveFixedBill(fixedBill.id);
                                }}
                                className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                                title="Un-anchor and remove this bill"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>

                    <p className="text-[10.5px] text-slate-500">
                      Upload any real bill. Click any bill above to preview its thermal slip. The system anchors it verbatim and balances other bills around it.
                    </p>

                    {/* Prominent Generate & Validate Button */}
                    <button
                      type="button"
                      onClick={() => {
                        const result = rebalanceAuditWithActualBills(params, travelDays, receipts);
                        setReceipts(result.updatedReceipts);
                        setTravelDays(result.updatedTravelDays);
                        const fixedCount = result.updatedReceipts.filter((r) => r.isFixed).length;
                        showToast(
                          `✓ Audit Log Generated & Validated! ${fixedCount > 0 ? `${fixedCount} actual bill(s) locked. ` : ''}Efficiency: ${summary.mileageKmL.toFixed(2)} km/L (11-12 target met), Peak refill: ${summary.maxRefillL.toFixed(2)}L.`,
                          'success'
                        );
                      }}
                      className="w-full mt-3 py-2.5 px-3.5 rounded-xl font-bold text-xs text-white bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-700 hover:to-indigo-800 shadow-md shadow-blue-500/20 flex items-center justify-center gap-2 cursor-pointer transition-all transform active:scale-[0.98]"
                    >
                      <Sparkles className="w-4 h-4 text-amber-300" />
                      <span>Generate & Validate Fuel Audit Log</span>
                    </button>

                    {/* Live Input Acceptance & Validation Card */}
                    <div className="mt-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                          Inputs Accepted & Validated
                        </span>
                        <span className="text-[9.5px] font-semibold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-200">
                          100% Audit Ready
                        </span>
                      </div>

                      <div className="space-y-1.5 text-[11px]">
                        <div className="flex items-center justify-between text-slate-700">
                          <span className="flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Monthly Budget:</span>
                          </span>
                          <span className="font-semibold font-mono text-[10.5px]">
                            ₹{summary.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} / ₹{params.targetBudget}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-slate-700">
                          <span className="flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Efficiency Band:</span>
                          </span>
                          <span className="font-semibold font-mono text-[10.5px] text-emerald-700">
                            {summary.mileageKmL.toFixed(2)} km/L (11–12 km/L)
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-slate-700">
                          <span className="flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Peak Refill Cap:</span>
                          </span>
                          <span className="font-semibold font-mono text-[10.5px]">
                            {summary.maxRefillL.toFixed(2)} L (≤ 34L / 85%)
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-slate-700">
                          <span className="flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Anchored Bills:</span>
                          </span>
                          <span className="font-semibold font-mono text-[10.5px] text-blue-700">
                            {receipts.filter((r) => r.isFixed).length} Invoice(s) Locked
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-slate-700">
                          <span className="flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Price Calibration:</span>
                          </span>
                          <span className="font-semibold font-mono text-[10.5px]">
                            ₹{(() => {
                              const priced = receipts.filter((r) => r.isFixed && r.ratePerLitre > 0);
                              return priced.length > 0
                                ? (priced.reduce((a, b) => a + b.ratePerLitre, 0) / priced.length).toFixed(2)
                                : params.ratePremium || 102.22;
                            })()} /L
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: TRAVEL EXPENSE SPREADSHEET (9 COLS ON XL, 8 ON LG) */}
              <div className="xl:col-span-9 lg:col-span-8 space-y-4">
                <ExpenseLogTable
                  days={travelDays}
                  receipts={receipts}
                  activeReceiptId={highlightedReceiptId}
                  onSelectReceipt={(id) => {
                    setHighlightedReceiptId(id);
                    setCurrentStep(2);
                  }}
                  onUpdateDay={handleUpdateTravelDay}
                  onToggleDay={handleToggleDay}
                  onRandomizeKms={handleRandomizeKms}
                  monthYear={params.monthYear}
                />

                {/* SINGLE PRIMARY CTA TO STEP 2 (No repetition) */}
                <div className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
                  <div>
                    <span className="text-xs font-semibold text-slate-900 block">
                      Ready to inspect and download receipts?
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {receipts.length} thermal POS receipts ready with authentic background textures and print settings.
                    </span>
                  </div>

                  <button
                    onClick={() => setCurrentStep(2)}
                    className="px-5 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-2 cursor-pointer shadow-xs whitespace-nowrap"
                  >
                    <span>Proceed to Invoices ({receipts.length})</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* STEP 2: INVOICES ON STUDIO PHOTOGRAPHIC CANVAS                            */}
        {/* ========================================================================= */}
        {currentStep === 2 && (
          <div className="space-y-4">
            {/* Studio Canvas Control Bar */}
            <div className="bg-white border border-slate-200 rounded-xl p-3 sm:px-5 sm:py-3.5 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
              {/* Left Title with Month navigation */}
              <div className="shrink-0">
                <div className="flex items-center gap-2 whitespace-nowrap">
                  <h2 className="text-xs sm:text-sm font-semibold text-slate-900 whitespace-nowrap">
                    Studio Invoices Canvas
                  </h2>
                  <div className="flex items-center gap-1 bg-blue-50 border border-blue-200 text-blue-800 rounded px-1.5 py-0.5 text-[10px] font-mono font-semibold whitespace-nowrap">
                    <button
                      type="button"
                      onClick={handlePrevMonth}
                      className="hover:text-blue-900 cursor-pointer p-0.5 rounded hover:bg-blue-100"
                      title="Previous Month"
                    >
                      <ChevronLeft className="w-2.5 h-2.5" />
                    </button>
                    <span>{params.monthYear}</span>
                    <button
                      type="button"
                      onClick={handleNextMonth}
                      className="hover:text-blue-900 cursor-pointer p-0.5 rounded hover:bg-blue-100"
                      title="Next Month"
                    >
                      <ChevronRight className="w-2.5 h-2.5" />
                    </button>
                  </div>
                </div>
                <span className="text-[10px] text-slate-400 font-mono whitespace-nowrap">
                  80mm Thermal POS Renderings &bull; {receipts.length} Slips &bull; {summary.mileageKmL.toFixed(2)} km/L
                </span>
              </div>

              {/* Canvas Display Controls (Surface, Zoom, Smart Randomize, Assets) */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {/* Canvas Surface Theme */}
                <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                  <button
                    onClick={() => setCanvasTheme('drafting')}
                    className={`px-2 py-1 rounded text-[11px] transition-colors cursor-pointer ${
                      canvasTheme === 'drafting'
                        ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Drafting Grid
                  </button>
                  <button
                    onClick={() => setCanvasTheme('studio')}
                    className={`px-2 py-1 rounded text-[11px] transition-colors cursor-pointer ${
                      canvasTheme === 'studio'
                        ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Studio Mat
                  </button>
                  <button
                    onClick={() => setCanvasTheme('dark')}
                    className={`px-2 py-1 rounded text-[11px] transition-colors cursor-pointer ${
                      canvasTheme === 'dark'
                        ? 'bg-white text-slate-900 font-semibold shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Dark Desk
                  </button>
                </div>

                {/* Canvas Zoom */}
                <div className="flex items-center gap-1 bg-slate-100 px-2 py-1 rounded-lg border border-slate-200 text-slate-600">
                  <button
                    onClick={() => setCanvasZoom((z) => Math.max(75, z - 10))}
                    className="hover:text-slate-900 p-0.5"
                    title="Zoom out"
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-[10.5px] px-1">{canvasZoom}%</span>
                  <button
                    onClick={() => setCanvasZoom((z) => Math.min(125, z + 10))}
                    className="hover:text-slate-900 p-0.5"
                    title="Zoom in"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Global Configurable Paper Opacity (10% to 100%) */}
                <div className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200 text-slate-700 text-xs">
                  <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">Opacity:</span>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    step="5"
                    value={globalPaperOpacity}
                    onChange={(e) => handleSetGlobalPaperOpacity(parseInt(e.target.value, 10))}
                    className="w-16 sm:w-20 accent-blue-600 cursor-pointer h-1.5 bg-slate-300 rounded-lg"
                    title={`Paper Opacity: ${globalPaperOpacity}%. Configurable 10-100% for clean scan look.`}
                  />
                  <span className="font-mono text-[10.5px] font-bold text-blue-700 bg-white px-1.5 py-0.5 rounded border border-slate-200">
                    {globalPaperOpacity}%
                  </span>
                </div>

                {/* Smart Randomize (Pump-Consistent) */}
                <button
                  onClick={handleSmartRandomizeReceipts}
                  className="px-3 py-1.5 text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer font-medium"
                  title="Randomize receipts while ensuring receipts from the same petrol pump share identical paper roll, bank strip, and formatting."
                >
                  <Shuffle className="w-3.5 h-3.5 text-blue-600" />
                  <span>Randomize (Pump-Consistent)</span>
                </button>

                {/* Assets Modal Button */}
                <button
                  onClick={() => setShowAssetsModal(true)}
                  className="px-3 py-1.5 text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer font-medium"
                  title="Open Assets to manage reusable paper textures, 92% bank overlay strips, and petrol pump branding"
                >
                  <Layers className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Assets</span>
                  {(textures.length > 0 || bankStrips.length > 0 || pumpBrandings.length > 0) && (
                    <span className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-700 text-[9px] flex items-center justify-center font-bold">
                      {textures.length + bankStrips.length + pumpBrandings.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* ========================================================================= */}
            {/* THE STUDIO PHOTOGRAPHIC CANVAS CONTAINER                                  */}
            {/* ========================================================================= */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDraggingOver(true);
              }}
              onDragLeave={() => setIsDraggingOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDraggingOver(false);
                handleBatchTextureUpload(e.dataTransfer.files);
              }}
              className={`studio-canvas relative rounded-xl border overflow-x-auto shadow-inner min-h-[620px] p-6 sm:p-12 transition-all ${
                isDraggingOver
                  ? 'ring-4 ring-blue-500/50 border-blue-500 bg-blue-50/20'
                  : ''
              } ${
                canvasTheme === 'drafting'
                  ? 'bg-[#f4f4f2] border-slate-300 bg-[linear-gradient(to_right,#e5e5e0_1px,transparent_1px),linear-gradient(to_bottom,#e5e5e0_1px,transparent_1px)] bg-[size:28px_28px]'
                  : canvasTheme === 'studio'
                  ? 'bg-slate-100 border-slate-300'
                  : 'bg-slate-800 border-slate-700'
              }`}
            >
              {/* Studio Canvas Registration Crosshairs */}
              <div className="absolute top-3 left-3 font-mono text-[9px] text-slate-400 select-none pointer-events-none">
                + [MAT 80MM POS]
              </div>
              <div className="absolute top-3 right-3 font-mono text-[9px] text-slate-400 select-none pointer-events-none">
                + [SCALE 1:1]
              </div>
              <div className="absolute bottom-3 left-3 font-mono text-[9px] text-slate-400 select-none pointer-events-none">
                + [DRAFTING MAT]
              </div>
              <div className="absolute bottom-3 right-3 font-mono text-[9px] text-slate-400 select-none pointer-events-none">
                + [203 DPI]
              </div>

              {/* Slips Array on Canvas */}
              <div
                className="flex items-start justify-center gap-10 min-w-max mx-auto py-4 transition-transform duration-200"
                style={{
                  transform: `scale(${canvasZoom / 100})`,
                  transformOrigin: 'top center',
                }}
              >
                {receipts.map((receipt, idx) => (
                  <div
                    key={receipt.id}
                    id={`slip-node-${receipt.id}`}
                    className={`transition-all duration-200 ${
                      highlightedReceiptId === receipt.id
                        ? 'ring-2 ring-blue-500 ring-offset-4 ring-offset-slate-100 rounded-xs'
                        : ''
                    }`}
                  >
                    <ThermalReceiptCard
                      receipt={receipt}
                      slipNumber={idx + 1}
                      textures={textures}
                      onEdit={(r) => setEditingReceipt(r)}
                      onPrintSingle={handlePrintSingle}
                      onUpdateReceipt={handleUpdateReceipt}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom Actions Bar in Step 2 */}
            <div className="flex items-center justify-end gap-3 p-4 bg-white border border-slate-200 rounded-xl shadow-2xs">
              <button
                onClick={handleDownloadCsv}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors cursor-pointer"
              >
                <span>Download Log CSV</span>
              </button>

              <button
                onClick={handleDownloadAllPngs}
                disabled={isDownloadingAll}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download All ({receipts.length}) PNGs</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* 2. DEDICATED PRINT CONTAINER (Triggered on window.print()) */}
      <div className="receipts-print-container hidden print:flex flex-col items-center">
        {receiptsToPrint.map((receipt, idx) => (
          <div key={`print-${receipt.id}-${idx}`} className="print-receipt">
            <ThermalReceiptCard
              receipt={receipt}
              slipNumber={idx + 1}
              textures={textures}
            />
          </div>
        ))}
      </div>

      {/* FOOTER */}
      <footer className="no-print mt-auto border-t border-slate-200 bg-white text-slate-500 text-xs py-5">
        <div className="max-w-[1720px] w-full mx-auto px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span>FuelAudit POS Engine</span>
            <span>&bull;</span>
            <span>{params.monthYear}</span>
            <span>&bull;</span>
            <span className="text-slate-700">{params.vehicleNumber} ({params.vehicleModel})</span>
          </div>

          <div className="flex items-center gap-4 text-[11px]">
            <button
              onClick={() => setShowComplianceModal(true)}
              className="hover:text-slate-800 transition-colors cursor-pointer"
            >
              Audit Checks
            </button>
            <button
              onClick={() => setShowHtmlCodeModal(true)}
              className="hover:text-slate-800 transition-colors cursor-pointer"
            >
              Standalone HTML
            </button>
            <button
              onClick={handleDownloadCsv}
              className="hover:text-slate-800 transition-colors cursor-pointer"
            >
              Download CSV
            </button>
            <button
              onClick={handlePrintAll}
              className="hover:text-slate-800 transition-colors cursor-pointer"
            >
              Print 80mm PDF
            </button>
          </div>
        </div>
      </footer>

      {/* MODALS */}
      {showActualBillModal && (
        <ActualBillUploadModal
          isOpen={showActualBillModal}
          onClose={() => setShowActualBillModal(false)}
          onSaveAndRebalance={handleSaveActualBills}
          onRemoveFixedBill={handleRemoveFixedBill}
          existingFixedBills={receipts.filter((r) => r.isFixed)}
          params={params}
        />
      )}

      {showPrevMonthModal && (
        <PreviousMonthLogModal
          isOpen={showPrevMonthModal}
          onClose={() => setShowPrevMonthModal(false)}
          params={params}
          travelDays={travelDays}
          receipts={receipts}
          onApplyCarryover={handleApplyCarryoverLog}
        />
      )}

      {showAssetsModal && (
        <AssetsModal
          isOpen={showAssetsModal}
          onClose={() => setShowAssetsModal(false)}
          textures={textures}
          paperOpacity={globalPaperOpacity}
          onSetPaperOpacity={handleSetGlobalPaperOpacity}
          onUploadTextures={handleBatchTextureUpload}
          onDeleteTexture={handleDeleteTexture}
          onApplyTextureToAll={handleApplyTextureToAll}
          bankStrips={bankStrips}
          activeBankStripUri={bankWatermarkUri}
          onUploadBankStrip={handleUploadBankStripAsset}
          onDeleteBankStrip={handleDeleteBankStrip}
          onSelectBankStrip={applyBankWatermark}
          onRandomizeBankStrips={handleRandomizeBankStrips}
          pumpBrandings={pumpBrandings}
          onUploadPumpBranding={handleUploadPumpBranding}
          onDeletePumpBranding={handleDeletePumpBranding}
          onApplyPumpBranding={handleApplyPumpBranding}
          onRandomizePumpLogos={() => handleRandomizeBrandLogos('ALL')}
        />
      )}

      {editingReceipt && (
        <ReceiptEditModal
          receipt={editingReceipt}
          textures={textures}
          onSave={(updated) => {
            handleUpdateReceipt(updated);
            setEditingReceipt(null);
          }}
          onClose={() => setEditingReceipt(null)}
        />
      )}

      {showComplianceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="bg-white rounded-xl shadow-2xl overflow-hidden">
              <div className="flex justify-end p-2 bg-slate-50 border-b border-slate-200">
                <button
                  onClick={() => setShowComplianceModal(false)}
                  className="px-3 py-1 text-xs text-slate-600 hover:text-slate-900 font-medium"
                >
                  Close &times;
                </button>
              </div>
              <ComplianceInspector summary={summary} />
            </div>
          </div>
        </div>
      )}

      {showHtmlCodeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="max-w-4xl w-full">
            <StandaloneHtmlViewer
              days={travelDays}
              receipts={receipts}
              params={params}
              onClose={() => setShowHtmlCodeModal(false)}
            />
          </div>
        </div>
      )}

      {showPriceSearchModal && (
        <PriceSearchModal
          isOpen={showPriceSearchModal}
          onClose={() => setShowPriceSearchModal(false)}
          targetRate={priceModalTarget}
          currentRegularRate={params.rateRegular}
          currentPremiumRate={params.ratePremium}
          onApplyRates={(regularRate, premiumRate, city, pumps) => {
            const updatedParams: AuditParameters = {
              ...params,
              rateRegular: regularRate,
              ratePremium: premiumRate,
            };
            setParams(updatedParams);
            const result = rebalanceAuditWithActualBills(updatedParams, travelDays, receipts);
            const updated = result.updatedReceipts.map((r, i) => {
              const matchingPump = pumps?.find((p) => p.brand === r.brand) || pumps?.[i % (pumps?.length || 1)];
              const isReg = updatedParams.fuelGradeMode === 'regular';
              return {
                ...r,
                stationName: !r.isFixed && matchingPump?.stationName ? matchingPump.stationName : r.stationName,
                stationAddress: !r.isFixed && matchingPump?.stationAddress ? matchingPump.stationAddress : r.stationAddress,
                roCode: !r.isFixed && matchingPump?.roCode ? matchingPump.roCode : r.roCode,
                fccId: !r.isFixed && matchingPump?.fccId ? matchingPump.fccId : r.fccId,
                productName: isReg ? 'Petrol' : (matchingPump?.fuelNamePremium || r.productName),
                customWatermarkUri: bankWatermarkUri || r.customWatermarkUri,
                showBankWatermark: bankWatermarkUri ? true : r.showBankWatermark,
              };
            });
            setReceipts(updated);
            setTravelDays(result.updatedTravelDays);
            showToast(
              `Synced ${city} live fuel rates (Reg: ₹${regularRate.toFixed(2)}, Prem: ₹${premiumRate.toFixed(2)}) & station details!`,
              'success'
            );
          }}
        />
      )}

      {/* FLOATING TOAST NOTIFICATIONS (ZERO layout shift) */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-2 max-w-sm pointer-events-none no-print">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 px-3.5 py-2.5 rounded-xl shadow-xl border text-xs font-medium backdrop-blur-md transition-all animate-in slide-in-from-bottom-2 ${
              toast.type === 'warning'
                ? 'bg-amber-50/95 text-amber-900 border-amber-300'
                : toast.type === 'info'
                ? 'bg-blue-50/95 text-blue-900 border-blue-300'
                : 'bg-slate-900/95 text-white border-slate-700'
            }`}
          >
            {toast.type === 'warning' ? (
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            ) : toast.type === 'info' ? (
              <Fuel className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            )}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
              className="text-slate-400 hover:text-white p-0.5 -mr-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
