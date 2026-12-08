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
  Eye,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react';

interface DecimalInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  value: number;
  onChange: (val: number) => void;
  autoDotAfter?: number;
}

const DecimalInput: React.FC<DecimalInputProps> = ({ value, onChange, autoDotAfter, ...rest }) => {
  const [text, setText] = useState(value ? String(value) : '');
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(value ? String(value) : '');
    }
  }, [value, focused]);

  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      value={focused ? text : value ? String(value) : ''}
      onFocus={(e) => {
        setFocused(true);
        setText(value ? String(value) : '');
        rest.onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocused(false);
        const parsed = parseFloat(text.replace(/,/g, ''));
        onChange(Number.isFinite(parsed) && parsed >= 0 ? parsed : 0);
        rest.onBlur?.(e);
      }}
      onChange={(e) => {
        const isDeleting = e.target.value.length < text.length;
        let raw = e.target.value.replace(/[^0-9.,]/g, '');
        if (autoDotAfter && !isDeleting && !raw.includes('.') && !raw.includes(',')) {
          if (raw.length === autoDotAfter) {
            raw = `${raw}.`;
          } else if (raw.length > autoDotAfter) {
            raw = `${raw.slice(0, autoDotAfter)}.${raw.slice(autoDotAfter)}`;
          }
        }
        // Collapse accidental double dot (e.g. user pressed "." right after auto-inserted ".")
        raw = raw.replace(/\.{2,}/g, '.');
        setText(raw);
        if (raw === '') {
          onChange(0);
          return;
        }
        const parsed = parseFloat(raw.replace(/,/g, ''));
        if (Number.isFinite(parsed) && parsed >= 0) {
          onChange(parsed);
        }
      }}
    />
  );
};

interface SmartTimeInputProps {
  value: string;
  onChange: (val: string) => void;
  className?: string;
}

const SmartTimeInput: React.FC<SmartTimeInputProps> = ({ value, onChange, className }) => {
  const [text, setText] = useState(value || '');
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(value || '');
    }
  }, [value, focused]);

  const formatDigitsForward = (digits: string, trailingColon: boolean) => {
    if (digits.length <= 1) return digits;
    if (digits.length === 2) return `${digits}:`;
    if (digits.length <= 4) {
      const base = `${digits.slice(0, 2)}:${digits.slice(2)}`;
      return digits.length === 4 && trailingColon ? `${base}:` : base;
    }
    return `${digits.slice(0, 2)}:${digits.slice(2, 4)}:${digits.slice(4, 6)}`;
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      maxLength={8}
      placeholder="HH:MM or HH:MM:SS"
      value={focused ? text : value || ''}
      onFocus={() => {
        setFocused(true);
        setText(value || '');
      }}
      onBlur={() => {
        setFocused(false);
        const digits = text.replace(/\D/g, '').slice(0, 6);
        if (!digits) {
          onChange('');
          return;
        }
        const hh = digits.slice(0, 2).padStart(2, '0');
        const mm = (digits.slice(2, 4) || '00').padStart(2, '0');
        const ss = digits.slice(4, 6);
        const normalized = ss ? `${hh}:${mm}:${ss.padStart(2, '0')}` : `${hh}:${mm}`;
        setText(normalized);
        onChange(normalized);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        const isDeleting = raw.length < text.length;
        if (isDeleting) {
          const cleaned = raw.replace(/[^0-9:]/g, '').slice(0, 8);
          setText(cleaned);
          onChange(cleaned);
          return;
        }
        const digits = raw.replace(/\D/g, '').slice(0, 6);
        const formatted = formatDigitsForward(digits, raw.endsWith(':'));
        setText(formatted);
        onChange(formatted);
      }}
      className={className}
    />
  );
};

interface SmartDateInputProps {
  value: string;
  defaultMonth: string;
  defaultYear: string;
  onChange: (ddmmyyyy: string) => void;
  bgClassName?: string;
}

const SmartDateInput: React.FC<SmartDateInputProps> = ({
  value,
  defaultMonth,
  defaultYear,
  onChange,
  bgClassName = 'bg-slate-50',
}) => {
  const parseParts = (val: string) => {
    const m = (val || '').match(/^(\d{0,2})\/(\d{0,2})\/(\d{0,4})$/);
    if (m) return { d: m[1], m: m[2] || defaultMonth, y: m[3] || defaultYear };
    return { d: '', m: defaultMonth, y: defaultYear };
  };

  const [parts, setParts] = useState(() => parseParts(value));
  const monthRef = useRef<HTMLInputElement | null>(null);
  const yearRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setParts(parseParts(value));
  }, [value, defaultMonth, defaultYear]);

  const emit = (d: string, m: string, y: string) => {
    if (!d) {
      onChange('');
      return;
    }
    const fullY = y.length === 2 ? `20${y}` : y;
    onChange(`${d}/${m}/${fullY}`);
  };

  const handleDayChange = (raw: string) => {
    // Support pasting full DD/MM/YYYY, DD-MM-YY, or 6/8-digit DDMMYY/DDMMYYYY
    const sepMatch = raw.match(/^(\d{1,2})[\/.\-\s](\d{1,2})(?:[\/.\-\s](\d{2,4}))?$/);
    if (sepMatch) {
      const d = sepMatch[1].slice(0, 2);
      const m = sepMatch[2].padStart(2, '0').slice(0, 2);
      const y = sepMatch[3] ? (sepMatch[3].length === 2 ? `20${sepMatch[3]}` : sepMatch[3].slice(0, 4)) : parts.y;
      setParts({ d, m, y });
      emit(d, m, y);
      return;
    }
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 6 || digits.length === 8) {
      const d = digits.slice(0, 2);
      const m = digits.slice(2, 4);
      const yRaw = digits.slice(4);
      const y = yRaw.length === 2 ? `20${yRaw}` : yRaw.slice(0, 4);
      setParts({ d, m, y });
      emit(d, m, y);
      return;
    }
    const d = digits.slice(0, 2);
    setParts((prev) => {
      const next = { ...prev, d };
      emit(next.d, next.m, next.y);
      return next;
    });
  };

  return (
    <div
      className={`w-full ${bgClassName} border border-slate-300 rounded-lg px-2.5 py-2 font-mono font-semibold text-slate-900 focus-within:bg-white focus-within:border-blue-500 flex items-center justify-between gap-1`}
    >
      <div className="flex items-center gap-0.5">
        <input
          type="text"
          inputMode="numeric"
          aria-label="Day"
          placeholder="DD"
          value={parts.d}
          onChange={(e) => handleDayChange(e.target.value)}
          onBlur={() => {
            if (parts.d.length === 1) {
              const padded = parts.d.padStart(2, '0');
              setParts((prev) => ({ ...prev, d: padded }));
              emit(padded, parts.m, parts.y);
            }
          }}
          className="w-7 text-center bg-transparent outline-none text-slate-900 placeholder:text-slate-400"
        />
        <span className="text-slate-400 select-none">/</span>
        <input
          ref={monthRef}
          type="text"
          inputMode="numeric"
          aria-label="Month"
          tabIndex={-1}
          maxLength={2}
          value={parts.m}
          onChange={(e) => {
            const m = e.target.value.replace(/\D/g, '').slice(0, 2);
            setParts((prev) => {
              const next = { ...prev, m };
              emit(next.d, next.m, next.y);
              return next;
            });
          }}
          onBlur={() => {
            if (parts.m.length === 1) {
              const padded = parts.m.padStart(2, '0');
              setParts((prev) => ({ ...prev, m: padded }));
              emit(parts.d, padded, parts.y);
            }
          }}
          className="w-7 text-center bg-transparent outline-none text-slate-600 focus:text-slate-900"
          title="Pre-filled from target month (click to change)"
        />
        <span className="text-slate-400 select-none">/</span>
        <input
          ref={yearRef}
          type="text"
          inputMode="numeric"
          aria-label="Year"
          tabIndex={-1}
          maxLength={4}
          value={parts.y}
          onChange={(e) => {
            const y = e.target.value.replace(/\D/g, '').slice(0, 4);
            setParts((prev) => {
              const next = { ...prev, y };
              emit(next.d, next.m, next.y);
              return next;
            });
          }}
          className="w-11 text-center bg-transparent outline-none text-slate-600 focus:text-slate-900"
          title="Pre-filled from target year (click to change)"
        />
      </div>

      <input
        type="date"
        tabIndex={-1}
        value={toIsoDate(value)}
        onChange={(e) => {
          if (e.target.value) {
            onChange(fromIsoDate(e.target.value));
          }
        }}
        className="w-5 h-5 opacity-50 hover:opacity-100 cursor-pointer p-0 shrink-0"
        title="Pick date from calendar"
      />
    </div>
  );
};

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
  const isNativePdfView = Boolean(
    activeBill && activeBill.isPdf && !activeBill.renderedPngUri && !(activeBill.pagePngUris && activeBill.pagePngUris.length > 0)
  );
  const totalStagedAmount = stagedBills.reduce((acc, b) => acc + (b.amount || 0), 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs overflow-y-auto">
      <div
        className={`bg-white rounded-2xl w-full border border-slate-200 shadow-2xl overflow-hidden my-4 transition-all ${
          stagedBills.length > 0 ? 'max-w-5xl' : 'max-w-2xl'
        }`}
      >
        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Add Fuel Bills ({monthInfo.monthYear})
              </h3>
              <p className="text-[11px] text-slate-500">
                Upload PDFs or images to view side-by-side and enter slip details, or add a manual entry.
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
          <div className="px-5 py-2 bg-amber-50/80 border-b border-amber-200 text-amber-900 text-xs flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 font-semibold text-amber-950 shrink-0">
              <Lock className="w-3 h-3 text-amber-700" />
              Saved ({existingFixedBills.length}):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {existingFixedBills.map((b) => (
                <span
                  key={b.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-[11px] font-mono text-amber-900"
                >
                  <span>
                    {b.dateDisplay || b.date} • {b.brand} • ₹{b.amount.toFixed(2)}
                  </span>
                  {onRemoveFixedBill && (
                    <button
                      type="button"
                      onClick={() => onRemoveFixedBill(b.id)}
                      title="Remove bill"
                      className="text-amber-700 hover:text-red-700 font-bold ml-0.5 cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={handleSaveAll} className="p-4 sm:p-5 space-y-3.5 max-h-[85vh] overflow-y-auto text-xs">
          {/* Upload Bar: full dropzone when empty, slim toolbar once bills are loaded */}
          {stagedBills.length === 0 ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDropFiles}
              className="p-4 rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/40 hover:bg-blue-50/70 transition-all"
            >
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <Upload className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-bold text-slate-800 text-[13px] block">
                      Drop fuel slip PDFs or images here
                    </span>
                    <span className="text-[11px] text-slate-600 block">
                      Slips open immediately side-by-side so you can read and enter fields quickly.
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <label
                    className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-slate-300"
                    title="Off by default for instant preview without waiting on server OCR"
                  >
                    <input
                      type="checkbox"
                      checked={autoOcr}
                      onChange={(e) => setAutoOcr(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                    />
                    <span>Auto-OCR</span>
                  </label>

                  <label className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer font-semibold shadow-xs transition-colors shrink-0 text-xs">
                    <Plus className="w-3.5 h-3.5" />
                    <span>Select Files</span>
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
          ) : (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDropFiles}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
            >
              <div className="flex items-center gap-2 text-[11px] text-slate-600">
                <span className="font-semibold text-slate-800">{stagedBills.length} slip(s)</span>
                <span>•</span>
                <span>
                  Total:{' '}
                  <strong className="text-emerald-700 font-mono">₹{totalStagedAmount.toFixed(2)}</strong>
                </span>
              </div>

              <div className="flex items-center gap-2">
                <label
                  className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none px-2 py-1 rounded-md bg-white border border-slate-200 hover:border-slate-300"
                  title="Off by default for instant preview without waiting on server OCR"
                >
                  <input
                    type="checkbox"
                    checked={autoOcr}
                    onChange={(e) => setAutoOcr(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <span>Auto-OCR</span>
                </label>

                <label className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg cursor-pointer font-semibold shadow-2xs transition-colors text-[11px]">
                  <Plus className="w-3 h-3" />
                  <span>Add More</span>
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
          )}

          {/* TABBED SLIP PREVIEW & ENTRY WORKSPACE */}
          {stagedBills.length > 0 && activeBill ? (
            <div className="space-y-3">
              {/* Interactive Tabs for Each Uploaded Slip */}
              <div
                role="tablist"
                aria-label="Uploaded Slip Tabs"
                className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-slate-200"
              >
                {stagedBills.map((tabBill, idx) => {
                  const isActive = idx === activeTabIndex;
                  const isReady = billProblems(tabBill).length === 0;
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
                      className={`group flex items-center gap-2 px-3 py-1.5 rounded-t-xl border-t border-x text-xs font-semibold transition-all cursor-pointer shrink-0 ${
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
                        #{idx + 1}
                      </span>
                      <span className="font-mono truncate max-w-[120px]">
                        {tabBill.date || tabBill.fileName}
                      </span>
                      {tabBill.brand && (
                        <span className="text-slate-500 font-medium">{tabBill.brand}</span>
                      )}
                      <span className="font-mono text-emerald-700">₹{tabBill.amount.toFixed(2)}</span>
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isReady || tabBill.isVerified ? 'bg-emerald-500' : 'bg-amber-400'
                        }`}
                        title={isReady ? 'Required fields filled' : 'Missing required fields'}
                      />
                    </button>
                  );
                })}
              </div>

              {/* Active Tab Split-Pane Content */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* LEFT PANE (5 COLS): SLIP PREVIEW */}
                <div className="lg:col-span-5 flex flex-col bg-slate-900 rounded-xl overflow-hidden border border-slate-800 shadow-inner">
                  {/* Preview Toolbar */}
                  <div className="px-3 py-2 bg-slate-800 border-b border-slate-700 flex items-center justify-between gap-2 text-slate-200 text-[11px]">
                    <div className="flex items-center gap-1.5 truncate min-w-0">
                      <Eye className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                      <span className="font-medium truncate" title={activeBill.fileName}>
                        {activeBill.fileName}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {(activeBill.extractedText || previewMode === 'text') && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPreviewMode('png')}
                            className={`px-2 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
                              previewMode === 'png'
                                ? 'bg-blue-600 text-white'
                                : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                            }`}
                          >
                            Slip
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
                        </>
                      )}
                      {!isNativePdfView && previewMode !== 'text' && (
                        <>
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
                            title="Reset Zoom"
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
                        </>
                      )}
                    </div>
                  </div>

                  {/* Viewport */}
                  <div
                    ref={previewScrollRef}
                    data-testid="pdf-preview-scroll-container"
                    className={`relative w-full h-[540px] max-h-[66vh] overflow-y-auto overflow-x-auto bg-slate-950/90 scroll-smooth ${
                      isNativePdfView && previewMode !== 'text' ? 'p-0' : 'p-3'
                    }`}
                  >
                    {previewMode === 'text' ? (
                      <div className="w-full min-h-full p-3 font-mono text-[11px] text-emerald-300 bg-slate-950 whitespace-pre-wrap leading-relaxed">
                        {activeBill.extractedText}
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
                        className="w-full h-full bg-white border-0"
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

                  {/* Preview Footer */}
                  <div className="px-3 py-1.5 bg-slate-800 border-t border-slate-700 flex items-center justify-between text-[10.5px] text-slate-300">
                    {!isNativePdfView && previewMode !== 'text' ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            previewScrollRef.current?.scrollTo({
                              top: previewScrollRef.current.scrollHeight,
                              behavior: 'smooth',
                            })
                          }
                          className="px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] text-blue-300 cursor-pointer"
                        >
                          ↓ Bottom
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            previewScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
                          }
                          className="px-1.5 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] text-blue-300 cursor-pointer"
                        >
                          ↑ Top
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-400 text-[10px]">
                        Slip {activeTabIndex + 1} of {stagedBills.length}
                      </span>
                    )}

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
                        <span>Prev</span>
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
                        <span>Next</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* RIGHT PANE (7 COLS): CLEAN SLIP ENTRY FORM */}
                <div className="lg:col-span-7 flex flex-col justify-between bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
                  <div className="space-y-4">
                    {/* Bill Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-mono font-bold text-[11px]">
                          Slip #{activeTabIndex + 1} of {stagedBills.length}
                        </span>
                        {activeBill.isExtracting ? (
                          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-mono text-[10px]">
                            <span className="animate-pulse">Reading OCR...</span>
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
                            className="px-2 py-0.5 rounded bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-700 border border-slate-200 text-[10.5px] font-medium flex items-center gap-1 cursor-pointer disabled:opacity-40"
                            title="Optional: try server OCR on this slip"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>Run OCR</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          data-testid="verify-confirm-tab-btn"
                          onClick={() => handleToggleVerifyBill(activeBill.id)}
                          className={`px-2.5 py-1 rounded-lg font-semibold text-[11px] flex items-center gap-1 cursor-pointer transition-colors ${
                            activeBill.isVerified
                              ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                              : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200/70'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{activeBill.isVerified ? 'Verified' : 'Mark Verified'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRemoveStagedBill(activeBill.id)}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                          title="Remove this slip"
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

                    {/* Core Fields */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Brand <span className="text-red-500">*</span>
                        </label>
                        <select
                          value={activeBill.brand}
                          onChange={(e) =>
                            updateStagedBillField(activeBill.id, 'brand', e.target.value as BrandType)
                          }
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 font-medium focus:bg-white focus:border-blue-500 outline-none"
                        >
                          <option value="">Select brand</option>
                          <option value="IOCL">IOCL (Indian Oil)</option>
                          <option value="BPCL">BPCL (Bharat Petroleum)</option>
                          <option value="HPCL">HPCL (Hindustan Petroleum)</option>
                          <option value="Shell">Shell</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Bill Date (DD/MM/YYYY) <span className="text-red-500">*</span>
                        </label>
                        <SmartDateInput
                          value={activeBill.date}
                          defaultMonth={defaultMonthStr}
                          defaultYear={defaultYearStr}
                          onChange={(nextDate) => {
                            updateStagedBillField(activeBill.id, 'date', nextDate);
                            updateStagedBillField(activeBill.id, 'isDateExactMatch', Boolean(nextDate));
                          }}
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Invoice / Txn ID <span className="text-red-500">*</span>
                        </label>
                        <input
                          type="text"
                          value={activeBill.invoiceNumber}
                          onChange={(e) =>
                            updateStagedBillField(activeBill.id, 'invoiceNumber', e.target.value)
                          }
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
                          placeholder="e.g. 6112822106"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Time (HH:MM:SS, optional)
                        </label>
                        <SmartTimeInput
                          key={`${activeBill.id}-time`}
                          value={activeBill.time}
                          onChange={(v) => updateStagedBillField(activeBill.id, 'time', v)}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
                        />
                      </div>
                    </div>

                    {/* Rate, Volume & Total Amount */}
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
                        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                Rate (₹/L)
                              </label>
                              <DecimalInput
                                key={`${activeBill.id}-rate`}
                                placeholder="102.17"
                                value={activeBill.ratePerLitre}
                                onChange={(v) => updateStagedBillField(activeBill.id, 'ratePerLitre', v)}
                                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono font-semibold text-slate-900 focus:border-blue-500 outline-none"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                                Volume (L)
                              </label>
                              <DecimalInput
                                key={`${activeBill.id}-vol`}
                                autoDotAfter={2}
                                placeholder="35.66"
                                value={activeBill.volumeLitres}
                                onChange={(v) => updateStagedBillField(activeBill.id, 'volumeLitres', v)}
                                className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono font-semibold text-slate-900 focus:border-blue-500 outline-none"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-emerald-800 mb-1">
                                Total Amount (₹) <span className="text-red-500">*</span>
                              </label>
                              <DecimalInput
                                key={`${activeBill.id}-amt`}
                                placeholder="3643.38"
                                value={activeBill.amount}
                                onChange={(v) => updateStagedBillField(activeBill.id, 'amount', v)}
                                className="w-full bg-white border-2 border-emerald-400 rounded-lg px-2.5 py-2 font-mono font-bold text-emerald-800 focus:border-emerald-600 outline-none"
                              />
                            </div>
                          </div>

                          {(hasProduct || (calcVol > 0 && vol === 0)) && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                              {hasProduct ? (
                                <span
                                  className={`font-mono font-medium px-2 py-0.5 rounded ${
                                    isMismatch
                                      ? 'text-amber-800 bg-amber-100'
                                      : 'text-emerald-700 bg-emerald-100/80'
                                  }`}
                                >
                                  {vol.toFixed(2)}L × ₹{rate.toFixed(2)} = ₹{calcAmt.toFixed(2)}
                                  {isMatch ? ' ✓' : isMismatch ? ` (entered: ₹${amt.toFixed(2)})` : ''}
                                </span>
                              ) : (
                                <span />
                              )}

                              {hasProduct && (amt === 0 || isMismatch) && (
                                <button
                                  type="button"
                                  onClick={() => updateStagedBillField(activeBill.id, 'amount', calcAmt)}
                                  className="px-2.5 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10.5px] font-semibold cursor-pointer"
                                >
                                  Use ₹{calcAmt.toFixed(2)}
                                </button>
                              )}

                              {!hasProduct && calcVol > 0 && vol === 0 && (
                                <button
                                  type="button"
                                  onClick={() => updateStagedBillField(activeBill.id, 'volumeLitres', calcVol)}
                                  className="px-2.5 py-0.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-[10.5px] font-semibold cursor-pointer"
                                >
                                  Fill {calcVol.toFixed(2)}L
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Optional Details */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Station Name (optional)
                        </label>
                        <input
                          type="text"
                          list="fuel-log-known-stations"
                          value={activeBill.stationName}
                          onChange={(e) =>
                            updateStagedBillField(activeBill.id, 'stationName', e.target.value)
                          }
                          placeholder="e.g. BPCL Sec-Ecotech 1"
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Vehicle No. (optional)
                        </label>
                        <input
                          type="text"
                          value={activeBill.vehicleNumber}
                          onChange={(e) =>
                            updateStagedBillField(activeBill.id, 'vehicleNumber', e.target.value)
                          }
                          placeholder={params.vehicleNumber || 'e.g. UP16ES9148'}
                          className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-slate-900 uppercase focus:bg-white focus:border-blue-500 outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Quick Hidden Date Inputs for Automated E2E Test Compatibility */}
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
                </div>
              </div>
            </div>
          ) : (
            /* Single Manual Entry Form when no files are dropped yet */
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-3">
              <span className="font-semibold text-slate-800 text-xs block">
                Or Enter a Bill Manually
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Brand *</label>
                  <select
                    value={manualBrand}
                    onChange={(e) => setManualBrand(e.target.value as BrandType)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900 font-medium"
                  >
                    <option value="IOCL">IOCL</option>
                    <option value="BPCL">BPCL</option>
                    <option value="HPCL">HPCL</option>
                    <option value="Shell">Shell</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Date (DD/MM/YYYY) *</label>
                  <SmartDateInput
                    value={manualDate}
                    defaultMonth={defaultMonthStr}
                    defaultYear={defaultYearStr}
                    onChange={setManualDate}
                    bgClassName="bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Invoice / Txn ID *</label>
                  <input
                    type="text"
                    placeholder="e.g. 6112822106"
                    value={manualInvoice}
                    onChange={(e) => setManualInvoice(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Rate (₹/L)</label>
                  <DecimalInput
                    placeholder="102.17"
                    value={manualRate}
                    onChange={setManualRate}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Volume (L)</label>
                  <DecimalInput
                    autoDotAfter={2}
                    placeholder="35.66"
                    value={manualVol}
                    onChange={setManualVol}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-slate-900"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-medium text-slate-700">Amount (₹) *</label>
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
                  <DecimalInput
                    placeholder="3643.38"
                    value={manualAmount}
                    onChange={setManualAmount}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 font-mono text-emerald-700 font-bold"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Station Name *</label>
                  <input
                    type="text"
                    list="fuel-log-known-stations"
                    value={manualStation}
                    onChange={(e) => setManualStation(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  />
                </div>
              </div>
            </div>
          )}

          <datalist id="fuel-log-known-stations">
            {Array.from(
              new Set([
                ...(params.preferredPumps?.map((p) => p.name) || []),
                ...existingFixedBills.map((b) => b.stationName).filter(Boolean),
              ])
            ).map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>

          {/* Modal Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200">
            <div className="text-[11px]">
              {saveBlockedReason || saveError ? (
                <span className="text-amber-700 font-medium">{saveBlockedReason || saveError}</span>
              ) : (
                <span className="text-emerald-700 font-medium">
                  Ready to save{stagedBills.length > 0 ? ` • ₹${totalStagedAmount.toFixed(2)}` : ''}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={Boolean(saveBlockedReason)}
                title={saveBlockedReason || undefined}
                className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold rounded-lg shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>
                  {stagedBills.length > 1
                    ? `Save ${stagedBills.length} Bills`
                    : stagedBills.length === 1
                    ? `Save Bill`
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
