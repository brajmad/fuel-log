import React, { useState, useRef, useEffect } from 'react';
import { FuelReceipt, BrandType, AuditParameters } from '../types/audit';
import { parseMonthYear } from '../utils/calendarEngine';
import { extractPdfTextFromBuffer, parseIndianFuelBillText } from '../utils/billParser';
import {
  X,
  Upload,
  Lock,
  Check,
  AlertCircle,
  Sparkles,
  Trash2,
  Plus,
  FileCheck,
  Eye,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react';

export interface StagedBill {
  id: string;
  fileName: string;
  isPdf: boolean;
  previewUri: string;
  pdfObjectUrl?: string;
  renderedPngUri?: string;
  pagePngUris?: string[];
  hasRealServerPng?: boolean;
  extractedText?: string;
  isExtracting: boolean;
  isVerified?: boolean;
  successMsg?: string;
  errorMsg?: string;
  brand: BrandType | '';
  date: string;
  time: string;
  warnings?: string[];
  missingFields?: string[];
  paymentMode?: string;
  presetType?: string;
  presetValue?: string;
  stationName: string;
  stationAddress: string;
  invoiceNumber: string;
  localId?: string;
  fipNo?: string;
  nozzleNo?: string;
  productName: string;
  density: string;
  ratePerLitre: number;
  volumeLitres: number;
  amount: number;
  vehicleNumber: string;
  pumpAtot?: string;
  pumpVtot?: string;
  isExpanded?: boolean;
  isDateExactMatch?: boolean;
}

interface ActualBillUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveAndRebalance: (actualBills: FuelReceipt[]) => void;
  onRemoveFixedBill?: (billId: string) => void;
  existingFixedBills: FuelReceipt[];
  params: AuditParameters;
}

// Date string conversions for HTML date picker sync
const toIsoDate = (dStr: string) => {
  if (!dStr) return '';
  const parts = dStr.split('/');
  if (parts.length === 3) {
    const [d, m, y] = parts;
    const fullYear = y.length === 2 ? `20${y}` : y;
    return `${fullYear}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  return '';
};

const fromIsoDate = (iso: string) => {
  if (!iso) return '';
  const parts = iso.split('-');
  if (parts.length === 3) {
    const [y, m, d] = parts;
    return `${d.padStart(2, '0')}/${m.padStart(2, '0')}/${y}`;
  }
  return '';
};

export const ActualBillUploadModal: React.FC<ActualBillUploadModalProps> = ({
  isOpen,
  onClose,
  onSaveAndRebalance,
  onRemoveFixedBill,
  existingFixedBills,
  params,
}) => {
  if (!isOpen) return null;

  const monthInfo = parseMonthYear(params.monthYear || 'October 2026');
  const defaultMonthStr = String(monthInfo.monthIndex + 1).padStart(2, '0');
  const defaultYearStr = String(monthInfo.year);
  const preferredPump = params.preferredPumps?.[0];

  // Staged bills collection supporting single or bulk selection
  const [stagedBills, setStagedBills] = useState<StagedBill[]>([]);
  const [autoOcr, setAutoOcr] = useState<boolean>(false);

  // Active tab index for the Tabbed PDF/PNG Preview & Tally Verification view
  const [activeTabIndex, setActiveTabIndex] = useState<number>(0);
  const [activePageIndex, setActivePageIndex] = useState<number>(0);
  const [previewZoom, setPreviewZoom] = useState<number>(100);
  const [previewMode, setPreviewMode] = useState<'png' | 'text'>('png');
  const previewScrollRef = useRef<HTMLDivElement | null>(null);
  const ocrControllersRef = useRef<Map<string, AbortController>>(new Map());
  const objectUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      ocrControllersRef.current.forEach((ctrl) => ctrl.abort());
      ocrControllersRef.current.clear();
      objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      objectUrlsRef.current.clear();
    };
  }, []);

  // Fallback single manual bill if user wants to type without file
  const [manualBrand, setManualBrand] = useState<BrandType>((preferredPump?.brand as BrandType) || 'IOCL');
  const [manualDate, setManualDate] = useState('');
  const [manualInvoice, setManualInvoice] = useState('');
  const [manualStation, setManualStation] = useState(preferredPump?.name || '');
  const [manualRate, setManualRate] = useState<number>(0);
  const [manualVol, setManualVol] = useState<number>(0);
  const [manualAmount, setManualAmount] = useState<number>(0);
  const [saveError, setSaveError] = useState<string>('');

  const runServerOcrForBill = async (bill: {
    id: string;
    fileName: string;
    isPdf: boolean;
    mimeType: string;
    dataUri: string;
    fileIdx?: number;
    totalFiles?: number;
  }) => {
    if (!bill.dataUri) return;
    ocrControllersRef.current.get(bill.id)?.abort();
    const controller = new AbortController();
    ocrControllersRef.current.set(bill.id, controller);

    setStagedBills((prev) =>
      prev.map((b) => (b.id === bill.id ? { ...b, isExtracting: true, errorMsg: undefined } : b))
    );

    try {
      const res = await fetch('/api/ai/extract-bill-info', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          imageBase64: bill.dataUri,
          mimeType: bill.mimeType,
          fileName: bill.fileName,
          activeMonthYear: params.monthYear || 'October 2026',
          fileIndex: bill.fileIdx ?? 0,
          totalFiles: bill.totalFiles ?? 1,
        }),
      });
      const resJson = await res.json();
      if (res.ok && resJson.success && resJson.data) {
        const d = resJson.data;
        setStagedBills((prev) =>
          prev.map((b) => {
            if (b.id !== bill.id) return b;
            const serverPng = resJson.renderedPngUri || b.renderedPngUri || '';
            const serverPages =
              Array.isArray(resJson.pagePngUris) && resJson.pagePngUris.length > 0
                ? resJson.pagePngUris
                : b.pagePngUris || (serverPng ? [serverPng] : []);
            const missing: string[] = Array.isArray(resJson.missingFields) ? resJson.missingFields : [];
            return {
              ...b,
              isExtracting: false,
              isDateExactMatch: b.isDateExactMatch || Boolean(resJson.isDateExactMatch),
              hasRealServerPng: Boolean(resJson.renderedPngUri || !bill.isPdf),
              renderedPngUri: serverPng,
              pagePngUris: serverPages,
              extractedText: resJson.extractedText || b.extractedText,
              successMsg: resJson.isComplete ? resJson.message : undefined,
              errorMsg: resJson.isComplete ? undefined : resJson.message,
              warnings: Array.isArray(resJson.warnings) ? resJson.warnings : [],
              missingFields: missing,
              // Fill only fields still empty so manual edits are never overwritten by delayed OCR.
              brand: b.brand || (d.brand as BrandType),
              date: b.date || d.date,
              time: b.time || d.time,
              stationName: b.stationName || d.stationName,
              stationAddress: b.stationAddress || d.stationAddress,
              invoiceNumber: b.invoiceNumber || d.invoiceNumber,
              fipNo: b.fipNo || d.fipNo,
              nozzleNo: b.nozzleNo || d.nozzleNo,
              productName: b.productName || d.productName,
              density: b.density || d.density,
              paymentMode: b.paymentMode || d.paymentMode,
              presetType: b.presetType || d.presetType,
              presetValue: b.presetValue || d.presetValue,
              ratePerLitre: b.ratePerLitre || Number(d.ratePerLitre) || 0,
              volumeLitres: b.volumeLitres || Number(d.volumeLitres) || 0,
              amount: b.amount || Number(d.amount) || 0,
              vehicleNumber: b.vehicleNumber || d.vehicleNumber,
              pumpAtot: b.pumpAtot || d.pumpAtot,
              pumpVtot: b.pumpVtot || d.pumpVtot,
            };
          })
        );
      } else {
        const msg = resJson?.error || 'Could not read this slip. Enter the details from the slip.';
        setStagedBills((prev) =>
          prev.map((b) => (b.id === bill.id ? { ...b, isExtracting: false, errorMsg: msg } : b))
        );
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') {
        setStagedBills((prev) => prev.map((b) => (b.id === bill.id ? { ...b, isExtracting: false } : b)));
        return;
      }
      console.warn('AI extraction error for bill:', err);
      setStagedBills((prev) =>
        prev.map((b) =>
          b.id === bill.id
            ? { ...b, isExtracting: false, errorMsg: 'OCR failed. Enter the details manually from the slip.' }
            : b
        )
      );
    } finally {
      if (ocrControllersRef.current.get(bill.id) === controller) {
        ocrControllersRef.current.delete(bill.id);
      }
    }
  };

  const cancelServerOcrForBill = (billId: string) => {
    ocrControllersRef.current.get(billId)?.abort();
    ocrControllersRef.current.delete(billId);
    setStagedBills((prev) => prev.map((b) => (b.id === billId ? { ...b, isExtracting: false } : b)));
  };

  // Process a single file: instant local preview + fast in-browser PDF text check; optional server OCR
  const processSingleFile = (
    file: File,
    billId: string,
    fileIdx: number = 0,
    totalFiles: number = 1,
    runServerOcr: boolean = false
  ) => {
    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const mimeType = isPdf ? 'application/pdf' : (file.type || 'image/jpeg');

    // 1. Instant client-side digital PDF text extraction (no server wait)
    if (isPdf) {
      file.arrayBuffer().then(async (ab) => {
        try {
          const rawPdfText = await extractPdfTextFromBuffer(ab);
          if (rawPdfText && rawPdfText.length > 15) {
            const clientParsed = parseIndianFuelBillText(rawPdfText, {
              fileName: file.name,
              defaultMonthYear: params.monthYear || 'October 2026',
              fileIndex: fileIdx,
              totalFiles,
            });

            setStagedBills((prev) =>
              prev.map((b) => {
                if (b.id !== billId) return b;
                return {
                  ...b,
                  brand: b.brand || clientParsed.brand,
                  date: b.date || clientParsed.date,
                  time: b.time || clientParsed.time,
                  stationName: b.stationName || clientParsed.stationName,
                  stationAddress: b.stationAddress || clientParsed.stationAddress,
                  invoiceNumber: b.invoiceNumber || clientParsed.invoiceNumber,
                  ratePerLitre: b.ratePerLitre || clientParsed.ratePerLitre,
                  volumeLitres: b.volumeLitres || clientParsed.volumeLitres,
                  amount: b.amount || clientParsed.amount,
                  extractedText: b.extractedText || rawPdfText,
                  isDateExactMatch: b.isDateExactMatch || clientParsed.isDateExactMatch,
                };
              })
            );
          }
        } catch (e) {
          console.warn('Client-side PDF text extraction:', e);
        }
      });
    }

    const reader = new FileReader();
    reader.onload = async (ev) => {
      const dataUri = ev.target?.result as string;

      setStagedBills((prev) =>
        prev.map((b) =>
          b.id === billId
            ? {
                ...b,
                previewUri: dataUri,
                renderedPngUri: !isPdf ? dataUri : b.renderedPngUri,
                pagePngUris: !isPdf ? [dataUri] : b.pagePngUris,
                hasRealServerPng: !isPdf ? true : b.hasRealServerPng,
                isExtracting: runServerOcr,
              }
            : b
        )
      );

      if (runServerOcr) {
        await runServerOcrForBill({
          id: billId,
          fileName: file.name,
          isPdf,
          mimeType,
          dataUri,
          fileIdx,
          totalFiles,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  // Bulk / Multiple files intake handler
  const handleIncomingFiles = (files: FileList | File[]) => {
    const validFiles = Array.from(files).filter(
      (f) =>
        f.type.startsWith('image/') ||
        f.type === 'application/pdf' ||
        f.name.toLowerCase().endsWith('.pdf')
    );
    if (validFiles.length === 0) return;

    const newStagedList: StagedBill[] = validFiles.map((file, idx) => {
      const billId = `staged-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`;
      const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
      const localObjectUrl = URL.createObjectURL(file);
      objectUrlsRef.current.add(localObjectUrl);

      // Every field starts empty and is filled only from the slip (manual view, fast PDF text, or optional OCR).
      return {
        id: billId,
        fileName: file.name,
        isPdf,
        previewUri: !isPdf ? localObjectUrl : '',
        pdfObjectUrl: isPdf ? localObjectUrl : undefined,
        renderedPngUri: '',
        pagePngUris: [],
        hasRealServerPng: false,
        isExtracting: autoOcr,
        isVerified: false,
        brand: '',
        date: '',
        time: '',
        stationName: '',
        stationAddress: '',
        invoiceNumber: '',
        productName: '',
        density: '',
        ratePerLitre: 0,
        volumeLitres: 0,
        amount: 0,
        vehicleNumber: '',
        isExpanded: true,
        isDateExactMatch: false,
      };
    });

    setStagedBills((prev) => {
      const next = [...prev, ...newStagedList];
      if (prev.length === 0) {
        setActiveTabIndex(0);
        setActivePageIndex(0);
      }
      return next;
    });

    // Kick off instant local preview + optional server OCR
    validFiles.forEach((file, idx) => {
      processSingleFile(file, newStagedList[idx].id, idx, validFiles.length, autoOcr);
    });
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleIncomingFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDropFiles = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleIncomingFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveStagedBill = (id: string) => {
    ocrControllersRef.current.get(id)?.abort();
    ocrControllersRef.current.delete(id);
    setStagedBills((prev) => {
      const target = prev.find((b) => b.id === id);
      if (target?.pdfObjectUrl) {
        URL.revokeObjectURL(target.pdfObjectUrl);
        objectUrlsRef.current.delete(target.pdfObjectUrl);
      }
      const updated = prev.filter((b) => b.id !== id);
      if (activeTabIndex >= updated.length) {
        setActiveTabIndex(Math.max(0, updated.length - 1));
      }
      return updated;
    });
  };

  const updateStagedBillField = (id: string, field: keyof StagedBill, val: any) => {
    setStagedBills((prev) =>
      prev.map((b) => (b.id === id ? { ...b, [field]: val } : b))
    );
  };

  const handleToggleVerifyBill = (id: string) => {
    setStagedBills((prev) =>
      prev.map((b) => (b.id === id ? { ...b, isVerified: !b.isVerified } : b))
    );
  };

  const handleVerifyAllBills = () => {
    setStagedBills((prev) => prev.map((b) => ({ ...b, isVerified: true })));
  };

  const toDateDisplay = (ddmmyyyy: string) => {
    const parts = ddmmyyyy.split('/');
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    if (parts.length !== 3) return '';
    const mIdx = parseInt(parts[1], 10) - 1;
    return monthNames[mIdx] ? `${parts[0].padStart(2, '0')}-${monthNames[mIdx]}` : '';
  };
  const isValidDate = (d: string) => /^(0?[1-9]|[12]\d|3[01])\/(0?[1-9]|1[0-2])\/20\d\d$/.test(d.trim());
  const normInv = (inv: string) => inv.replace(/\s+/g, '').toUpperCase();

  /** Problems that block saving, per staged bill (empty array = ok). */
  const billProblems = (sb: StagedBill): string[] => {
    const p: string[] = [];
    if (!sb.brand) p.push('brand');
    if (!isValidDate(sb.date || '')) p.push('date (DD/MM/YYYY)');
    if (!sb.invoiceNumber?.trim()) p.push('invoice / Txn Id');
    if (!(sb.amount > 0)) p.push('amount');
    return p;
  };

  const findDuplicates = (): string[] => {
    const seen = new Map<string, string>();
    existingFixedBills.forEach((r) => r.invoiceNumber && seen.set(normInv(r.invoiceNumber), 'already saved'));
    const dups: string[] = [];
    stagedBills.forEach((sb) => {
      const key = normInv(sb.invoiceNumber || '');
      if (!key) return;
      if (seen.has(key)) dups.push(`${sb.invoiceNumber} (${seen.get(key)})`);
      else seen.set(key, sb.fileName);
    });
    return dups;
  };

  const stagedProblems = stagedBills
    .map((sb, i) => ({ i, name: sb.fileName, problems: billProblems(sb) }))
    .filter((x) => x.problems.length > 0);
  const duplicateInvoices = findDuplicates();
  const manualProblems = [
    !isValidDate(manualDate) && 'date (DD/MM/YYYY)',
    !manualInvoice.trim() && 'invoice / Txn Id',
    !(manualAmount > 0) && 'amount',
    !manualStation.trim() && 'station',
  ].filter(Boolean) as string[];
  const saveBlockedReason =
    stagedBills.length > 0
      ? stagedProblems.length > 0
        ? `Fill from the slip: ${stagedProblems.map((x) => `#${x.i + 1} ${x.problems.join(', ')}`).join('; ')}`
        : duplicateInvoices.length > 0
        ? `Duplicate bill: ${duplicateInvoices.join(', ')}`
        : ''
      : manualProblems.length > 0
      ? `Fill from the slip: ${manualProblems.join(', ')}`
      : manualInvoice.trim() && existingFixedBills.some((r) => normInv(r.invoiceNumber) === normInv(manualInvoice))
      ? `Duplicate bill: ${manualInvoice} is already saved`
      : '';

  const handleSaveAll = (e: React.FormEvent) => {
    e.preventDefault();
    if (saveBlockedReason) {
      setSaveError(saveBlockedReason);
      return;
    }
    setSaveError('');
    ocrControllersRef.current.forEach((ctrl) => ctrl.abort());
    ocrControllersRef.current.clear();

    const billsToAnchor: FuelReceipt[] = [];
    const stamp = Date.now();

    if (stagedBills.length > 0) {
      stagedBills.forEach((sb, idx) => {
        // Real slip: every field is what was read or typed from the slip. No defaults.
        const rec: FuelReceipt = {
          id: `actual-${stamp}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          brand: sb.brand as BrandType,
          stationName: sb.stationName,
          stationAddress: sb.stationAddress,
          invoiceNumber: sb.invoiceNumber.trim(),
          localId: sb.localId,
          fipNo: sb.fipNo || '',
          nozzleNo: sb.nozzleNo || '',
          date: sb.date.trim(),
          dateDisplay: toDateDisplay(sb.date.trim()),
          time: sb.time,
          productName: sb.productName,
          density: sb.density,
          presetType: sb.presetType || '',
          presetVolume: sb.presetValue || '',
          ratePerLitre: sb.ratePerLitre,
          volumeLitres: sb.volumeLitres,
          amount: sb.amount,
          vehicleNumber: sb.vehicleNumber || '',
          paymentMode: sb.paymentMode || '',
          pumpAtot: sb.pumpAtot || '',
          pumpVtot: sb.pumpVtot || '',
          isFixed: true,
          uploadedBillImageUri: sb.renderedPngUri || sb.previewUri || undefined,
        };
        billsToAnchor.push(rec);
      });
    } else {
      billsToAnchor.push({
        id: `actual-${stamp}-${Math.random().toString(36).slice(2, 6)}`,
        brand: manualBrand,
        stationName: manualStation.trim(),
        stationAddress: '',
        invoiceNumber: manualInvoice.trim(),
        date: manualDate.trim(),
        dateDisplay: toDateDisplay(manualDate.trim()),
        time: '',
        nozzleNo: '',
        productName: '',
        density: '',
        presetType: '',
        presetVolume: '',
        ratePerLitre: manualRate,
        volumeLitres: manualVol,
        amount: manualAmount,
        vehicleNumber: params.vehicleNumber || '',
        paymentMode: '',
        pumpAtot: '',
        pumpVtot: '',
        isFixed: true,
      });
    }

    onSaveAndRebalance(billsToAnchor);
    onClose();
  };

  const activeBill = stagedBills[activeTabIndex] || stagedBills[0];
  const verifiedCount = stagedBills.filter((b) => b.isVerified).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs overflow-y-auto">
      <div
        className={`bg-white rounded-2xl w-full border border-slate-200 shadow-2xl overflow-hidden my-4 transition-all ${
          stagedBills.length > 0 ? 'max-w-5xl' : 'max-w-2xl'
        }`}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Bulk Upload &amp; Tally Actual Fuel Bills ({monthInfo.monthYear})
              </h3>
              <p className="text-[11px] text-slate-500">
                Select one or multiple PDF/image bills. Inspect each PDF&apos;s rendered PNG preview in tabs to tally &amp; confirm values.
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

        {/* Existing Anchored Bills in This Month */}
        {existingFixedBills.length > 0 && (
          <div className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 text-amber-900 text-xs">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-amber-950">
                <Lock className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                <span>{existingFixedBills.length} Active Anchor Bill(s) Locked in {monthInfo.monthYear}:</span>
              </div>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {existingFixedBills.map((b) => (
                <span
                  key={b.id}
                  className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-amber-100/90 border border-amber-300 text-[11px] font-mono text-amber-900"
                >
                  <span>
                    {b.dateDisplay || b.date} • {b.brand} (₹{b.amount.toFixed(2)})
                  </span>
                  {onRemoveFixedBill && (
                    <button
                      type="button"
                      onClick={() => onRemoveFixedBill(b.id)}
                      title="Remove anchor lock"
                      className="text-amber-700 hover:text-red-700 font-bold ml-1 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSaveAll} className="p-5 sm:p-6 space-y-4 max-h-[85vh] overflow-y-auto text-xs">
          {/* Multi-File Upload Dropzone with Bulk Selection */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDropFiles}
            className="p-3.5 rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/40 hover:bg-blue-50/70 transition-all"
          >
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 justify-center sm:justify-start">
                    <span className="font-bold text-slate-800 text-[13px]">
                      Select or Drop Multiple Bills (Bulk PDFs / PNGs)
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-semibold flex items-center gap-1">
                      <Sparkles className="w-2.5 h-2.5" />
                      PDF-to-PNG Tabbed Tally
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-600 block mt-0.5">
                    Select 2 or more fuel bills at once. Slips open <strong>instantly</strong> side-by-side so you can read &amp; enter fields manually (or run optional OCR).
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <label
                  className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-slate-300"
                  title="Off by default for instant PDF/image preview without waiting on server OCR"
                >
                  <input
                    type="checkbox"
                    checked={autoOcr}
                    onChange={(e) => setAutoOcr(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <span>Auto-OCR on upload</span>
                </label>

                <label className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer font-semibold shadow-xs transition-colors shrink-0 text-xs">
                  <Plus className="w-3.5 h-3.5" />
                  <span>{stagedBills.length > 0 ? 'Add More Bills' : 'Select Bills (PDFs / Images)'}</span>
                  <input
                    type="file"
                    multiple
                    accept="image/*,application/pdf,.pdf"
                    onChange={handleFileInputChange}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* TABBED PDF PNG PREVIEW & TALLY WORKSPACE */}
          {stagedBills.length > 0 && activeBill ? (
            <div className="space-y-4">
              {/* Top Header & Tab Bar */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileCheck className="w-4 h-4 text-blue-600" />
                    <span className="font-bold text-slate-800 text-xs">
                      Tabbed PDF PNG Previews &amp; Value Tally ({stagedBills.length} Uploaded)
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-mono text-[10.5px] font-semibold">
                      {verifiedCount}/{stagedBills.length} Verified
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    {verifiedCount < stagedBills.length && (
                      <button
                        type="button"
                        onClick={handleVerifyAllBills}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-semibold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Verify &amp; Confirm All ({stagedBills.length})</span>
                      </button>
                    )}
                    <span className="text-[11px] text-slate-500">
                      Total Claimed:{' '}
                      <strong className="text-emerald-700 font-mono">
                        ₹{stagedBills.reduce((acc, b) => acc + (b.amount || 0), 0).toFixed(2)}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Interactive Tabs for Each Uploaded PDF / PNG */}
                <div
                  role="tablist"
                  aria-label="Uploaded PDF PNG Preview Tabs"
                  className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200"
                >
                  {stagedBills.map((tabBill, idx) => {
                    const isActive = idx === activeTabIndex;
                    return (
                      <button
                        key={tabBill.id}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        data-testid={`pdf-preview-tab-${idx}`}
                        onClick={() => {
                          setActiveTabIndex(idx);
                          setActivePageIndex(0);
                          if (previewScrollRef.current) {
                            previewScrollRef.current.scrollTop = 0;
                          }
                        }}
                        className={`group flex items-center gap-2 px-3.5 py-2 rounded-t-xl border-t border-x text-xs font-semibold transition-all cursor-pointer shrink-0 ${
                          isActive
                            ? 'bg-white border-slate-300 text-blue-700 shadow-2xs -mb-px z-10'
                            : 'bg-slate-100/80 border-transparent text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                        }`}
                      >
                        <span
                          className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
                            isActive ? 'bg-blue-600 text-white' : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          PDF #{idx + 1}
                        </span>
                        <span className="font-mono truncate max-w-[110px]">
                          {tabBill.date || tabBill.fileName}
                        </span>
                        {tabBill.brand && (
                          <>
                            <span>•</span>
                            <span>{tabBill.brand}</span>
                          </>
                        )}
                        <span className="font-mono text-emerald-700">₹{tabBill.amount.toFixed(2)}</span>
                        {tabBill.isVerified ? (
                          <span
                            className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center"
                            title="Values Tallied & Confirmed"
                          >
                            <Check className="w-3 h-3" />
                          </span>
                        ) : (
                          <span
                            className="w-2 h-2 rounded-full bg-amber-400"
                            title="Click tab to tally & confirm values"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Tab Split-Pane Content: Left = Scrollable PDF PNG Preview | Right = Value Tally Form */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 bg-slate-50/90 p-4 rounded-xl border border-slate-200">
                {/* LEFT PANE (5 COLS): FULL SCROLLABLE PDF/IMAGE VISUAL PREVIEW */}
                <div className="lg:col-span-5 flex flex-col bg-slate-900 rounded-xl overflow-hidden border border-slate-800 shadow-inner">
                  {/* Preview Toolbar */}
                  <div className="px-3 py-2 bg-slate-800 border-b border-slate-700 flex flex-wrap items-center justify-between gap-1.5 text-slate-200 text-[11px]">
                    <div className="flex items-center gap-1.5 truncate max-w-[170px]">
                      <Eye className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span className="font-semibold truncate" title={activeBill.fileName}>
                        {activeBill.fileName}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewMode('png')}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                          previewMode === 'png'
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                        }`}
                      >
                        {activeBill.isPdf && !activeBill.renderedPngUri ? 'PDF Slip' : 'PNG Image'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewMode('text')}
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                          previewMode === 'text'
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                        }`}
                      >
                        OCR Text
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewZoom((z) => Math.max(60, z - 20))}
                        className="p-1 rounded hover:bg-slate-700 text-slate-300 cursor-pointer"
                        title="Zoom Out"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewZoom(100)}
                        className="px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] font-mono text-slate-200 cursor-pointer"
                        title="Reset Zoom to Fit Width"
                      >
                        {previewZoom}%
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewZoom((z) => Math.min(200, z + 20))}
                        className="p-1 rounded hover:bg-slate-700 text-slate-300 cursor-pointer"
                        title="Zoom In"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Full Vertical & Horizontal Scrollable PNG Image Viewport (No items-center clipping!) */}
                  <div
                    ref={previewScrollRef}
                    data-testid="pdf-preview-scroll-container"
                    className="relative w-full h-[520px] max-h-[65vh] overflow-y-auto overflow-x-auto p-3 bg-slate-950/90 scroll-smooth"
                  >
                    {previewMode === 'text' ? (
                      <div className="w-full min-h-full p-3 font-mono text-[11px] text-emerald-300 bg-slate-950 whitespace-pre-wrap leading-relaxed">
                        {activeBill.extractedText ||
                          `[Slip: ${activeBill.fileName}]\nBrand: ${activeBill.brand}\nDate: ${activeBill.date} ${activeBill.time}\nInvoice/Txn Id: ${activeBill.invoiceNumber}\nRate: ₹${activeBill.ratePerLitre}/L\nVolume: ${activeBill.volumeLitres} L\nTotal Amount: ₹${activeBill.amount.toFixed(2)}`}
                      </div>
                    ) : activeBill.pagePngUris?.length || activeBill.renderedPngUri ? (
                      <div className="flex flex-col items-center gap-4 min-h-full pb-4">
                        {(activeBill.pagePngUris && activeBill.pagePngUris.length > 0
                          ? activeBill.pagePngUris
                          : [activeBill.renderedPngUri || activeBill.previewUri]
                        ).map((pageUri, pgIdx) => (
                          <div
                            key={`page-render-${pgIdx}`}
                            className="w-full flex flex-col items-center"
                          >
                            {activeBill.pagePngUris && activeBill.pagePngUris.length > 1 && (
                              <span className="mb-1 px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono text-[10px]">
                                Page {pgIdx + 1} of {activeBill.pagePngUris.length}
                              </span>
                            )}
                            <img
                              data-testid={pgIdx === 0 ? 'active-pdf-png-preview' : `pdf-png-page-${pgIdx}`}
                              src={pageUri}
                              alt={`Slip Preview Page ${pgIdx + 1} for ${activeBill.fileName}`}
                              style={{ width: `${previewZoom}%` }}
                              className="max-w-none h-auto block rounded shadow-lg border border-slate-700 bg-white"
                            />
                          </div>
                        ))}
                      </div>
                    ) : activeBill.isPdf && (activeBill.pdfObjectUrl || activeBill.previewUri) ? (
                      <iframe
                        data-testid="active-pdf-native-preview"
                        src={activeBill.pdfObjectUrl || activeBill.previewUri}
                        title={`PDF Preview for ${activeBill.fileName}`}
                        className="w-full h-full min-h-[480px] rounded bg-white border border-slate-700"
                      />
                    ) : activeBill.previewUri ? (
                      <img
                        src={activeBill.previewUri}
                        alt={`Preview for ${activeBill.fileName}`}
                        style={{ width: `${previewZoom}%` }}
                        className="max-w-none h-auto block rounded shadow-lg border border-slate-700 bg-white"
                      />
                    ) : (
                      <div className="h-full flex flex-col items-center justify-center gap-2 text-slate-300">
                        <div className="w-6 h-6 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                        <span className="text-[11px]">Loading slip preview...</span>
                      </div>
                    )}
                  </div>

                  {/* Scroll Controls & PDF Tab Switcher Footer */}
                  <div className="px-3 py-2 bg-slate-800 border-t border-slate-700 flex items-center justify-between text-[10.5px] text-slate-300">
                    <div className="flex items-center gap-2">
                      <span>
                        {activeBill.pagePngUris && activeBill.pagePngUris.length > 1
                          ? `${activeBill.pagePngUris.length} Pages (Scroll ↕)`
                          : 'Scroll ↕ to view full bill'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (previewScrollRef.current) {
                            previewScrollRef.current.scrollTo({
                              top: previewScrollRef.current.scrollHeight,
                              behavior: 'smooth',
                            });
                          }
                        }}
                        className="px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] text-blue-300 cursor-pointer"
                        title="Scroll to bottom of receipt to see Rate, Volume & Amount"
                      >
                        ↓ Bottom
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (previewScrollRef.current) {
                            previewScrollRef.current.scrollTo({
                              top: 0,
                              behavior: 'smooth',
                            });
                          }
                        }}
                        className="px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] text-blue-300 cursor-pointer"
                        title="Scroll to top of receipt to see Date & Time"
                      >
                        ↑ Top
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={activeTabIndex === 0}
                        onClick={() => {
                          setActiveTabIndex((i) => Math.max(0, i - 1));
                          setActivePageIndex(0);
                          if (previewScrollRef.current) previewScrollRef.current.scrollTop = 0;
                        }}
                        className="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 disabled:opacity-40 cursor-pointer flex items-center gap-0.5"
                      >
                        <ChevronLeft className="w-3 h-3" />
                        <span>Prev PDF</span>
                      </button>
                      <button
                        type="button"
                        disabled={activeTabIndex >= stagedBills.length - 1}
                        onClick={() => {
                          setActiveTabIndex((i) => Math.min(stagedBills.length - 1, i + 1));
                          setActivePageIndex(0);
                          if (previewScrollRef.current) previewScrollRef.current.scrollTop = 0;
                        }}
                        className="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 disabled:opacity-40 cursor-pointer flex items-center gap-0.5"
                      >
                        <span>Next PDF</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* RIGHT PANE (7 COLS): SIDE-BY-SIDE VALUE TALLY & CONFIRMATION */}
                <div className="lg:col-span-7 flex flex-col justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                  <div className="space-y-3">
                    {/* Bill Header & Verify Action */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-blue-600 text-white font-mono font-bold text-[11px]">
                            Tab #{activeTabIndex + 1} of {stagedBills.length}
                          </span>
                          <h4 className="font-bold text-slate-900 text-xs">
                            Enter or Tally Values From Slip
                          </h4>
                          {activeBill.isExtracting ? (
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-mono text-[10px]">
                              <span className="animate-pulse">Running OCR...</span>
                              <button
                                type="button"
                                onClick={() => cancelServerOcrForBill(activeBill.id)}
                                className="underline text-red-600 hover:text-red-800 cursor-pointer font-sans font-semibold"
                              >
                                Stop
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!activeBill.previewUri}
                              onClick={() =>
                                runServerOcrForBill({
                                  id: activeBill.id,
                                  fileName: activeBill.fileName,
                                  isPdf: activeBill.isPdf,
                                  mimeType: activeBill.isPdf ? 'application/pdf' : 'image/jpeg',
                                  dataUri: activeBill.previewUri,
                                  fileIdx: activeTabIndex,
                                  totalFiles: stagedBills.length,
                                })
                              }
                              className="px-2 py-0.5 rounded bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 text-[10px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-40"
                              title="Optional: try server OCR on this slip"
                            >
                              <Sparkles className="w-2.5 h-2.5" />
                              <span>Run OCR</span>
                            </button>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Compare each field below with the scrollable PNG preview on the left. Edit any value if needed, then click Confirm.
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          data-testid="verify-confirm-tab-btn"
                          onClick={() => handleToggleVerifyBill(activeBill.id)}
                          className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-all shadow-2xs ${
                            activeBill.isVerified
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {activeBill.isVerified
                              ? '✓ Values Tallied & Confirmed'
                              : 'Confirm & Verify This Bill'}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveStagedBill(activeBill.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Remove this bill"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {(activeBill.errorMsg || (activeBill.warnings && activeBill.warnings.length > 0)) && (
                      <div className="p-2.5 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 text-[11px] space-y-1">
                        {activeBill.errorMsg && <div className="font-semibold">{activeBill.errorMsg}</div>}
                        {activeBill.warnings?.map((w, wi) => (
                          <div key={wi} className="flex gap-1.5">
                            <AlertCircle className="w-3 h-3 mt-0.5 shrink-0 text-amber-600" />
                            <span>{w}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Core Tally Grid: Brand, Date, Time, Invoice No */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                          1. Petrol Pump Brand (OMC)
                        </label>
                        <select
                          value={activeBill.brand}
                          onChange={(e) =>
                            updateStagedBillField(activeBill.id, 'brand', e.target.value as BrandType)
                          }
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 font-semibold focus:bg-white focus:border-blue-500 outline-none"
                        >
                          <option value="">Select brand on slip</option>
                          <option value="IOCL">IOCL (Indian Oil)</option>
                          <option value="BPCL">BPCL (Bharat Petroleum)</option>
                          <option value="HPCL">HPCL (Hindustan Petroleum)</option>
                          <option value="Shell">Shell</option>
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[10.5px] font-semibold text-slate-600">
                            2. Exact Bill Date (DD/MM/YYYY)
                          </label>
                          {activeBill.isDateExactMatch ? (
                            <span className="text-[9.5px] text-emerald-700 bg-emerald-100 font-semibold px-1.5 py-0.2 rounded flex items-center gap-0.5">
                              <Check className="w-2.5 h-2.5 text-emerald-600" />
                              Date read from slip
                            </span>
                          ) : (
                            <span className="text-[9.5px] text-amber-800 bg-amber-100 font-semibold px-1.5 py-0.2 rounded flex items-center gap-0.5">
                              <AlertCircle className="w-2.5 h-2.5 text-amber-600" />
                              Confirm date with slip
                            </span>
                          )}
                        </div>
                        <div className="relative flex items-center">
                          <input
                            type="text"
                            value={activeBill.date}
                            onChange={(e) => {
                              updateStagedBillField(activeBill.id, 'date', e.target.value);
                              updateStagedBillField(activeBill.id, 'isDateExactMatch', true);
                            }}
                            className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-slate-900 pr-8 focus:bg-white focus:border-blue-500 outline-none"
                            placeholder="DD/MM/YYYY"
                          />
                          <input
                            type="date"
                            value={toIsoDate(activeBill.date)}
                            onChange={(e) => {
                              if (e.target.value) {
                                updateStagedBillField(
                                  activeBill.id,
                                  'date',
                                  fromIsoDate(e.target.value)
                                );
                                updateStagedBillField(activeBill.id, 'isDateExactMatch', true);
                              }
                            }}
                            className="absolute right-1.5 w-5 h-5 opacity-50 hover:opacity-100 cursor-pointer p-0"
                            title="Pick date from calendar"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                          3. Invoice / Txn Id Number
                        </label>
                        <input
                          type="text"
                          value={activeBill.invoiceNumber}
                          onChange={(e) =>
                            updateStagedBillField(activeBill.id, 'invoiceNumber', e.target.value)
                          }
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
                          placeholder="e.g. 6101608900"
                        />
                      </div>

                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                          4. Receipt Time (24-Hr HH:MM)
                        </label>
                        <input
                          type="text"
                          value={activeBill.time}
                          onChange={(e) =>
                            updateStagedBillField(activeBill.id, 'time', e.target.value)
                          }
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
                          placeholder="HH:MM"
                        />
                      </div>
                    </div>

                    {/* Arithmetic Tally Box: Rate x Volume = Total Amount */}
                    {(() => {
                      const rate = Number(activeBill.ratePerLitre) || 0;
                      const vol = Number(activeBill.volumeLitres) || 0;
                      const amt = Number(activeBill.amount) || 0;
                      const calcAmt = Number((rate * vol).toFixed(2));
                      const calcVol = rate > 0 && amt > 0 ? Number((amt / rate).toFixed(2)) : 0;
                      const hasProduct = rate > 0 && vol > 0;
                      const isMatch = hasProduct && amt > 0 && Math.abs(calcAmt - amt) <= 0.1;
                      const isMismatch = hasProduct && amt > 0 && !isMatch;

                      return (
                        <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[10.5px] font-bold text-blue-900 uppercase tracking-wider">
                              5. Financial &amp; Volume Tally (Rate × Litres = Total)
                            </span>
                            <div className="flex items-center gap-1.5">
                              {hasProduct ? (
                                <span
                                  className={`text-[10.5px] font-mono font-semibold px-2 py-0.5 rounded border ${
                                    isMismatch
                                      ? 'text-amber-800 bg-amber-100 border-amber-300'
                                      : 'text-emerald-700 bg-emerald-100/80 border-emerald-200'
                                  }`}
                                >
                                  {vol.toFixed(2)}L × ₹{rate.toFixed(2)} = ₹{calcAmt.toFixed(2)}
                                  {isMatch ? ' ✓' : isMismatch ? ` (entered: ₹${amt.toFixed(2)})` : ''}
                                </span>
                              ) : (
                                <span className="text-[10.5px] font-mono text-slate-500">
                                  Enter rate, litres &amp; total from slip
                                </span>
                              )}

                              {hasProduct && (amt === 0 || isMismatch) && (
                                <button
                                  type="button"
                                  onClick={() => updateStagedBillField(activeBill.id, 'amount', calcAmt)}
                                  className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold cursor-pointer"
                                >
                                  Use ₹{calcAmt.toFixed(2)}
                                </button>
                              )}

                              {!hasProduct && calcVol > 0 && vol === 0 && (
                                <button
                                  type="button"
                                  onClick={() => updateStagedBillField(activeBill.id, 'volumeLitres', calcVol)}
                                  className="px-2 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-semibold cursor-pointer"
                                >
                                  Fill {calcVol.toFixed(2)}L
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                Fuel Rate (₹ / Litre)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                value={activeBill.ratePerLitre || ''}
                                onChange={(e) =>
                                  updateStagedBillField(
                                    activeBill.id,
                                    'ratePerLitre',
                                    parseFloat(e.target.value) || 0
                                  )
                                }
                                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-semibold text-slate-900"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                                Volume Dispensed (L)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                value={activeBill.volumeLitres || ''}
                                onChange={(e) =>
                                  updateStagedBillField(
                                    activeBill.id,
                                    'volumeLitres',
                                    parseFloat(e.target.value) || 0
                                  )
                                }
                                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono font-semibold text-slate-900"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-semibold text-emerald-800 mb-0.5">
                                Total Amount Claimed (₹)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                value={activeBill.amount || ''}
                                onChange={(e) => {
                                  const nextAmt = parseFloat(e.target.value) || 0;
                                  updateStagedBillField(activeBill.id, 'amount', nextAmt);
                                }}
                                className="w-full bg-white border-2 border-emerald-400 rounded-lg px-2.5 py-1.5 font-mono font-bold text-emerald-800"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Station Name & Vehicle Number */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                          6. Petrol Station Name
                        </label>
                        <input
                          type="text"
                          value={activeBill.stationName}
                          onChange={(e) =>
                            updateStagedBillField(activeBill.id, 'stationName', e.target.value)
                          }
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 mb-1">
                          7. Vehicle Registration No.
                        </label>
                        <input
                          type="text"
                          value={activeBill.vehicleNumber}
                          onChange={(e) =>
                            updateStagedBillField(activeBill.id, 'vehicleNumber', e.target.value)
                          }
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Quick Hidden Date Inputs for Automated E2E Test Compatibility & Direct Sync */}
                  <div className="hidden">
                    {stagedBills.map((sb) => (
                      <input
                        key={`iso-sync-${sb.id}`}
                        type="date"
                        value={toIsoDate(sb.date)}
                        onChange={(e) => {
                          if (e.target.value) {
                            updateStagedBillField(sb.id, 'date', fromIsoDate(e.target.value));
                          }
                        }}
                      />
                    ))}
                  </div>

                  {/* Summary Tally Strip of All Uploaded PDFs */}
                  <div className="pt-2.5 border-t border-slate-200">
                    <div className="text-[10.5px] font-bold text-slate-600 mb-1.5 flex items-center justify-between">
                      <span>All Uploaded Bills Tally Summary (Click any row to switch tab):</span>
                      <span className="text-slate-400 font-normal">
                        Price Sync Target: ₹
                        {(() => {
                          const priced = stagedBills.filter((b) => b.ratePerLitre > 0);
                          return priced.length > 0
                            ? (priced.reduce((a, b) => a + b.ratePerLitre, 0) / priced.length).toFixed(2)
                            : '0.00';
                        })()}
                        /L
                      </span>
                    </div>
                    <div className="space-y-1 max-h-28 overflow-y-auto">
                      {stagedBills.map((sb, i) => (
                        <div
                          key={`summary-row-${sb.id}`}
                          onClick={() => {
                            setActiveTabIndex(i);
                            setActivePageIndex(0);
                            if (previewScrollRef.current) previewScrollRef.current.scrollTop = 0;
                          }}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex items-center justify-between cursor-pointer transition-colors ${
                            i === activeTabIndex
                              ? 'bg-blue-50 border-blue-300 text-blue-950 font-semibold'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <div className="flex items-center gap-2 truncate">
                            <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-slate-200 text-slate-800 font-bold">
                              #{i + 1}
                            </span>
                            <span className="font-mono font-bold">{sb.date}</span>
                            <span>•</span>
                            <span>{sb.brand}</span>
                            <span className="text-slate-400 font-mono truncate max-w-[140px]">
                              ({sb.fileName})
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono">
                            <span className="text-slate-500">
                              {sb.volumeLitres.toFixed(2)}L @ ₹{sb.ratePerLitre.toFixed(2)}
                            </span>
                            <span className="font-bold text-emerald-700">
                              ₹{sb.amount.toFixed(2)}
                            </span>
                            {sb.isVerified ? (
                              <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 font-sans font-semibold">
                                ✓ Verified
                              </span>
                            ) : (
                              <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-sans">
                                Tally
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Single Manual Entry Form when no files are dropped yet */
            <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <span className="font-semibold text-slate-800 text-[11px] block">
                Or Type a Bill Manually (Optional)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Brand</label>
                  <select
                    value={manualBrand}
                    onChange={(e) => setManualBrand(e.target.value as BrandType)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 font-medium"
                  >
                    <option value="IOCL">IOCL</option>
                    <option value="BPCL">BPCL</option>
                    <option value="HPCL">HPCL</option>
                    <option value="Shell">Shell</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="text"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Fuel Rate (₹/L)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={manualRate || ''}
                    onChange={(e) => setManualRate(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Volume (L)</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={manualVol || ''}
                    onChange={(e) => setManualVol(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-medium text-slate-700">Amount (₹)</label>
                    {manualRate > 0 && manualVol > 0 && (
                      <button
                        type="button"
                        onClick={() => setManualAmount(Number((manualRate * manualVol).toFixed(2)))}
                        className="text-[10px] font-mono font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                      >
                        Use ₹{(manualRate * manualVol).toFixed(2)}
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={manualAmount || ''}
                    onChange={(e) => setManualAmount(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-emerald-700 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Invoice / Txn Id</label>
                  <input
                    type="text"
                    value={manualInvoice}
                    onChange={(e) => setManualInvoice(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">Station (as printed)</label>
                  <input
                    type="text"
                    value={manualStation}
                    onChange={(e) => setManualStation(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Modal Actions */}
          <div className="flex items-center justify-between pt-4 border-t border-slate-200">
            <span className="text-[11px] text-slate-500">
              {stagedBills.length > 0
                ? `${stagedBills.length} bill(s) ready to lock as permanent anchors (${verifiedCount}/${stagedBills.length} verified)`
                : 'Drop or select your PDF vouchers above to view tabbed PNG previews'}
            </span>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer font-medium"
              >
                Cancel
              </button>

              {(saveBlockedReason || saveError) && (
                <span className="text-[11px] text-red-700 max-w-md text-right">{saveBlockedReason || saveError}</span>
              )}
              <button
                type="submit"
                disabled={Boolean(saveBlockedReason)}
                title={saveBlockedReason || undefined}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>
                  {stagedBills.length > 1
                    ? `Save ${stagedBills.length} Real Bills`
                    : stagedBills.length === 1
                    ? `Save Real Bill`
                    : `Save Manual Bill`}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
