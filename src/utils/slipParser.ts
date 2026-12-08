/**
 * Parser for REAL fuel slips (OCR text or PDF text layer).
 *
 * Rule: a field is only ever filled from the slip itself. Anything that could not be
 * read is returned empty ('' or 0) and listed in `missingFields`; anything that looks
 * inconsistent is listed in `warnings`. Nothing is defaulted, guessed or "reconciled"
 * into a different value. The user confirms or fills the gaps in the upload modal.
 */

export type SlipBrand = 'BPCL' | 'IOCL' | 'HPCL' | 'Shell' | '';

export interface ParsedSlip {
  brand: SlipBrand;
  stationName: string;
  stationAddress: string;
  invoiceNumber: string;
  date: string; // DD/MM/YYYY or ''
  dateSource: 'slip' | 'filename' | '';
  time: string; // HH:MM or ''
  txStart: string; // 'DD/MM/YYYY HH:MM:SS' or ''
  txEnd: string;
  nozzleNo: string;
  fipNo: string;
  productName: string;
  paymentMode: string;
  presetType: string;
  presetValue: string;
  vehicleNumber: string;
  density: string;
  pumpAtot: string;
  pumpVtot: string;
  ratePerLitre: number; // 0 = not read
  volumeLitres: number;
  amount: number;
  amountSource: 'slip' | 'computed' | '';
  volumeSource: 'slip' | 'computed' | '';
  missingFields: string[];
  warnings: string[];
}

/** Fields without which a slip cannot go into a claim. */
export const REQUIRED_SLIP_FIELDS = ['date', 'invoiceNumber', 'amount'] as const;

const MONTH_SHORTS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

const pad2 = (n: number | string) => String(n).padStart(2, '0');
const fullYear = (y: string) => (y.length === 2 ? `20${y}` : y);

function validDate(d: number, m: number): boolean {
  return d >= 1 && d <= 31 && m >= 1 && m <= 12;
}

function validTime(h: number, m: number, s = 0): boolean {
  return h >= 0 && h <= 23 && m >= 0 && m <= 59 && s >= 0 && s <= 59;
}

/** "3,643.38" / "3.643.38" (OCR read the comma as a dot) / "03450.00" / "3584 .12" -> number */
export function parseMoney(raw: string): number {
  const s = raw.replace(/\s+/g, '');
  const m = s.match(/^(.*?)[.,](\d{2})$/);
  if (!m) return NaN;
  const intPart = m[1].replace(/[.,]/g, '');
  if (!/^\d+$/.test(intPart)) return NaN;
  return Number(`${intPart}.${m[2]}`);
}

/** Lines of the slip, with leading OCR margin noise (e.g. "£ ", "8 ", "S ") stripped. */
function cleanLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .filter((l) => !/--\s*\d+\s*of\s*\d+\s*--/i.test(l))
    .map((l) =>
      l
        .replace(/^[^A-Za-z0-9]+/, '')
        // single stray char from the rotated margin imprint, followed by a real word
        .replace(/^[A-Za-z0-9£$§]\s+(?=[A-Za-z]{2})/, '')
        .trim()
    )
    .filter((l) => l.length > 0);
}

function parseTxStamp(text: string, kind: 'start' | 'end'): string {
  // TxSt / TxEnd, tolerant of OCR variants (TuSt, TxSt, TxEnd, TxEnd.)
  const label = kind === 'start' ? 'T[xXuU]\\s*S[tT1]' : 'T[xXuU]\\s*E[nN]\\s*[dD]';
  const re = new RegExp(
    `${label}[\\s:.\\-]*([0-3]?\\d)[\\-\\/.]([01]?\\d)[\\-\\/.](\\d{2,4})\\s+(\\d{1,2}):(\\d{2})(?::(\\d{2}))?`,
    'i'
  );
  const m = text.match(re);
  if (!m) return '';
  const [d, mo, h, mi, se] = [m[1], m[2], m[4], m[5], m[6] || '0'].map((x) => parseInt(x, 10));
  if (!validDate(d, mo) || !validTime(h, mi, se)) return '';
  return `${pad2(d)}/${pad2(mo)}/${fullYear(m[3])} ${pad2(h)}:${pad2(mi)}:${pad2(se)}`;
}

function minutesOf(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((x) => parseInt(x, 10));
  return h * 60 + m;
}

function parseDate(text: string, fileName: string): { date: string; source: ParsedSlip['dateSource'] } {
  // 1. Labelled date on the slip
  const labelled = /(?:\bDATE|TXN\s*DATE|\bDT)\b[\s:.\-]*([0-3]?\d)\s*[\/\-.]\s*([01]?\d)\s*[\/\-.]\s*(20\d\d|\d\d)\b/gi;
  let m: RegExpExecArray | null;
  while ((m = labelled.exec(text)) !== null) {
    const d = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    if (validDate(d, mo)) return { date: `${pad2(d)}/${pad2(mo)}/${fullYear(m[3])}`, source: 'slip' };
  }

  // 2. Any full date on the slip (skipping Pine Labs "V/09/2026" version imprints)
  const iso = text.match(/\b(20\d\d)[\/\-.]([01]?\d)[\/\-.]([0-3]?\d)\b/);
  if (iso && validDate(parseInt(iso[3], 10), parseInt(iso[2], 10))) {
    return { date: `${pad2(iso[3])}/${pad2(iso[2])}/${iso[1]}`, source: 'slip' };
  }
  const numeric = /\b([0-3]?\d)\s*[\/\-.]\s*([01]?\d)\s*[\/\-.]\s*(20\d\d|\d\d)\b/g;
  while ((m = numeric.exec(text)) !== null) {
    const prefix = text.slice(Math.max(0, m.index - 4), m.index);
    if (/V\/?\s*$/i.test(prefix)) continue;
    const d = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    if (validDate(d, mo)) return { date: `${pad2(d)}/${pad2(mo)}/${fullYear(m[3])}`, source: 'slip' };
  }
  const named = text.match(
    /\b([0-3]?\d)(?:st|nd|rd|th)?[\s\-\/.](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-\/.,]+(20\d\d|\d\d)\b/i
  );
  if (named) {
    const d = parseInt(named[1], 10);
    const mo = MONTH_SHORTS.indexOf(named[2].toLowerCase().slice(0, 3)) + 1;
    if (validDate(d, mo)) return { date: `${pad2(d)}/${pad2(mo)}/${fullYear(named[3])}`, source: 'slip' };
  }

  // 3. Full date in the file name: only a suggestion, the user must confirm it
  const fn = fileName.match(/\b([0-3]?\d)[\s\-_.\/]([01]?\d)[\s\-_.\/](20\d\d|\d\d)\b/);
  if (fn && validDate(parseInt(fn[1], 10), parseInt(fn[2], 10))) {
    return { date: `${pad2(fn[1])}/${pad2(fn[2])}/${fullYear(fn[3])}`, source: 'filename' };
  }
  return { date: '', source: '' };
}

export function parseSlipText(rawText: string, fileName = ''): ParsedSlip {
  const text = rawText || '';
  const lines = cleanLines(text);
  const warnings: string[] = [];

  // ---------- Date ----------
  const { date, source: dateSource } = parseDate(text, fileName);
  if (dateSource === 'filename') {
    warnings.push(`Date ${date} was taken from the file name, not the slip. Confirm it against the slip.`);
  }

  // ---------- Transaction start / end ----------
  const txStart = parseTxStamp(text, 'start');
  const txEnd = parseTxStamp(text, 'end');

  // ---------- Time: printed Time, else TxEnd, else TxSt. Never invented ----------
  let time = '';
  const tm = text.match(/\bTI[MN]E\b[\s:.\-]*(\d{1,2}):(\d{2})(?::(\d{2}))?/i);
  if (tm && validTime(parseInt(tm[1], 10), parseInt(tm[2], 10), parseInt(tm[3] || '0', 10))) {
    time = `${pad2(tm[1])}:${tm[2]}`;
  } else if (txEnd) {
    time = txEnd.slice(11, 16);
    warnings.push(`Time not readable on the slip; used the transaction end time ${time}.`);
  } else if (txStart) {
    time = txStart.slice(11, 16);
    warnings.push(`Time not readable on the slip; used the transaction start time ${time}.`);
  }
  // Cross-check the printed time against the transaction window
  if (time && txStart && txEnd) {
    const t = minutesOf(time);
    const s = minutesOf(txStart.slice(11, 16));
    const e = minutesOf(txEnd.slice(11, 16));
    if (t < s - 2 || t > e + 15) {
      warnings.push(
        `Time ${time} is outside the transaction window ${txStart.slice(11, 16)}–${txEnd.slice(11, 16)}. One of them was probably misread.`
      );
    }
  }
  if (date && txStart && txStart.slice(0, 10) !== date) {
    warnings.push(`Slip date ${date} does not match the transaction start date ${txStart.slice(0, 10)}.`);
  }

  // ---------- Brand (from the slip text; file name only as a weak hint) ----------
  let brand: SlipBrand = '';
  if (/BHARAT\s*PETR|\bBPCL\b|WELCOME\s+TO\s+BP\b/i.test(text)) brand = 'BPCL';
  else if (/HINDUSTAN\s*PETR|\bHPCL\b|\bHP\s*PAY\b/i.test(text)) brand = 'HPCL';
  else if (/INDIAN\s*OIL|\bIOCL?\b|INDANOIL/i.test(text)) brand = 'IOCL';
  else if (/\bSHELL\b/i.test(text)) brand = 'Shell';
  else if (/bpcl/i.test(fileName)) brand = 'BPCL';
  else if (/hpcl/i.test(fileName)) brand = 'HPCL';
  else if (/iocl|indian\s*oil/i.test(fileName)) brand = 'IOCL';

  // ---------- Station: header lines above the first "Date" line ----------
  let stationName = '';
  let stationAddress = '';
  const dateLineIdx = lines.findIndex((l) => /^(?:DATE|TXN\s*DATE)\b/i.test(l));
  if (dateLineIdx > 0) {
    const header = lines
      .slice(0, dateLineIdx)
      .filter((l) => !/^WELCOME\b/i.test(l))
      .filter((l) => !/^(BHARAT\s*)?PETROLEUM$/i.test(l))
      .filter((l) => /[A-Za-z]{2,}/.test(l));
    if (header.length > 0) {
      stationName = header[0];
      stationAddress = header.slice(1).join(', ');
    }
  }

  // ---------- Rate / Volume / Amount ----------
  let ratePerLitre = 0;
  const rateM = text.match(/(?:RATE|PRICE|UNIT\s*PRICE|RSP)[^0-9\n]{0,15}?([0-9]{2,3}\s*\.\s*[0-9]{1,2})/i);
  if (rateM) {
    const v = parseFloat(rateM[1].replace(/\s+/g, ''));
    if (v >= 50 && v <= 250) ratePerLitre = v;
  }

  let volumeLitres = 0;
  let volumeSource: ParsedSlip['volumeSource'] = '';
  const volM = text.match(/(?:VOLUME|\bVOL\b|\bQTY\b|QUANTITY)[^0-9\n]{0,15}?0*([0-9]{1,3}\s*\.\s*[0-9]{1,3})/i);
  if (volM) {
    const v = parseFloat(volM[1].replace(/\s+/g, ''));
    if (v > 0.1 && v < 200) {
      volumeLitres = Number(v.toFixed(2));
      volumeSource = 'slip';
    }
  }

  let amount = 0;
  let amountSource: ParsedSlip['amountSource'] = '';
  const amtM = text.match(
    /(?:FUEL+ING\s*AMOUNT|SALE\s*AMT|NET\s*AMT|NET\s*PAYABLE|AMOUNT|\bAMT\b|TOTAL)[^0-9\n]{0,15}?([0-9][0-9.,\s]{0,12}?[.,]\s?[0-9]{2})(?![0-9])/i
  );
  if (amtM) {
    const v = parseMoney(amtM[1]);
    if (Number.isFinite(v) && v > 0 && v < 100000) {
      amount = Number(v.toFixed(2));
      amountSource = 'slip';
    }
  }

  if (ratePerLitre && volumeLitres && amount) {
    const computed = ratePerLitre * volumeLitres;
    if (Math.abs(computed - amount) > 1) {
      warnings.push(
        `Rate × volume = ₹${computed.toFixed(2)} but the slip amount reads ₹${amount.toFixed(2)}. Check which figure was misread; the printed amount is kept.`
      );
    }
  } else if (!amount && ratePerLitre && volumeLitres) {
    amount = Number((ratePerLitre * volumeLitres).toFixed(2));
    amountSource = 'computed';
    warnings.push(`Amount not readable on the slip; computed ₹${amount.toFixed(2)} from rate × volume. Confirm it.`);
  } else if (!volumeLitres && ratePerLitre && amount) {
    volumeLitres = Number((amount / ratePerLitre).toFixed(2));
    volumeSource = 'computed';
    warnings.push(`Volume not readable on the slip; computed ${volumeLitres} L from amount ÷ rate. Confirm it.`);
  }

  // ---------- Invoice / Txn Id ----------
  let invoiceNumber = '';
  const invM = text.match(
    /(?:INV(?:OICE)?\s*(?:NO\.?)?|BILL\s*NO\.?|RECEIPT\s*NO\.?|TXN\s*ID|T[A-Za-z]{1,2}\s*[I1lL][dD]|TRANS(?:ACTION)?\s*(?:ID|NO\.?)|SLIP\s*NO\.?)[\s#:.\-]*([A-Za-z0-9\-_\/]{4,22})/i
  );
  if (invM) invoiceNumber = invM[1].trim();

  // Pine Labs-style 10-digit Txn Ids observed so far carry the slip's MMDD in digits 2–5.
  // Used only to flag a likely OCR digit error; never to change either value.
  if (/^\d{10}$/.test(invoiceNumber) && date && /T[xXuU]\s*S[tT1]|T[xXuU]\s*E[nN]\s*[dD]/.test(text)) {
    const mmdd = date.slice(3, 5) + date.slice(0, 2);
    if (invoiceNumber.slice(1, 5) !== mmdd) {
      warnings.push(
        `Txn Id ${invoiceNumber} does not line up with the slip date ${date} (expected …${mmdd}… in digits 2–5). One of them may be misread.`
      );
    }
  }

  // ---------- Other labelled fields (empty if not printed) ----------
  const grab = (re: RegExp) => {
    const r = text.match(re);
    return r ? r[1].trim() : '';
  };
  const nozzleNo = grab(/NOZZLE\s*[A-Za-z|]{0,2}\.?[\s#:.\-]*(\d{1,2})\b/i);
  const fipNo = grab(/(?:\bBA[YV]\s*[A-Za-z|]{0,2}|\bFIP\s*(?:NO\.?)?|\bPUMP\s*NO\.?)[\s#:.\-]*(\d{1,2})\b/i);
  const productName = grab(/PRODUCT\s*(?:NAME)?[\s:.\-]*([^\n]{2,40})/i);
  const paymentMode = grab(/\bPA[A-Za-z]{0,2}\s*[MH]ODE[\s:.\-]*([^\n]{3,24})/i);
  const presetType = grab(/PRESET\s*T[A-Za-z]{2,3}[\s:.\-]*([A-Za-z][A-Za-z ]{2,20})/i);
  const presetValue = grab(/PRESET\s*VALUE[\s:.\-]*([0-9]+(?:\.[0-9]+)?)/i);
  const vehicleRaw = grab(
    /(?:VEHICLE\s*(?:NO\.?)?|\bVE[CH]{1,2}[A-Za-z]{0,2}\s*[NnLl][Oo0])[\s:.\-]*([A-Z]{2}\s?\d{1,2}\s?[A-Z]{0,3}\s?\d{3,4})/i
  );
  const vehicleNumber = vehicleRaw.replace(/\s+/g, '').toUpperCase();
  const density = grab(/DENSITY[\s:.\-]*([0-9]{3}(?:\.[0-9]+)?\s*(?:K?g\/?\s*(?:m3|Cu\.?\s*mtr))?)/i);
  const pumpAtot = grab(/\bATOT[\s:.\-]*([0-9.]+)/i);
  const pumpVtot = grab(/\bVTOT[\s:.\-]*([0-9.]+)/i);

  const missingFields: string[] = [];
  if (!date) missingFields.push('date');
  if (!invoiceNumber) missingFields.push('invoiceNumber');
  if (!amount) missingFields.push('amount');
  if (!ratePerLitre) missingFields.push('ratePerLitre');
  if (!volumeLitres) missingFields.push('volumeLitres');
  if (!time) missingFields.push('time');
  if (!brand) missingFields.push('brand');
  if (!stationName) missingFields.push('stationName');

  return {
    brand,
    stationName,
    stationAddress,
    invoiceNumber,
    date,
    dateSource,
    time,
    txStart,
    txEnd,
    nozzleNo,
    fipNo,
    productName,
    paymentMode,
    presetType,
    presetValue,
    vehicleNumber,
    density,
    pumpAtot,
    pumpVtot,
    ratePerLitre,
    volumeLitres,
    amount,
    amountSource,
    volumeSource,
    missingFields,
    warnings,
  };
}

/** True when the slip has everything a claim line needs. */
export function slipIsComplete(s: { date?: string; invoiceNumber?: string; amount?: number }): boolean {
  return Boolean(s.date && s.invoiceNumber && s.amount && s.amount > 0);
}
