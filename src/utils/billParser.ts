import { parseSlipText, SlipBrand } from './slipParser';
/**
 * Enterprise Indian Fuel Bill OCR & Text Parsing Engine
 * Extracts authentic transaction data (Date, Invoice No, Rate, Volume, Amount, Brand, Station, Vehicle)
 * from Indian oil marketing companies (BPCL, IOCL, HPCL, Shell) PDF documents and images.
 */

export interface ParsedBillData {
  brand: SlipBrand;
  stationName: string;
  stationAddress: string;
  invoiceNumber: string;
  date: string; // DD/MM/YYYY
  time: string; // HH:MM
  ratePerLitre: number;
  volumeLitres: number;
  amount: number;
  vehicleNumber: string;
  nozzleNo?: string;
  fipNo?: string;
  productName?: string;
  density?: string;
  pumpAtot?: string;
  pumpVtot?: string;
  localId?: string;
  isDateExactMatch: boolean;
  extractionSource: 'pdf_text' | 'file_name' | 'vision_ai' | 'smart_distribution';
}

/**
 * Extracts raw text from a PDF ArrayBuffer directly in the browser or Node.js.
 * Strictly filters out binary JPEG/image stream bytes so scanned PDFs never produce false matches.
 */
export async function extractPdfTextFromBuffer(arrayBuffer: ArrayBuffer): Promise<string> {
  const uint8 = new Uint8Array(arrayBuffer);
  let combinedText = '';

  // 1. Convert to binary string for pattern scanning
  let latinStr = '';
  const chunkSize = 8192;
  for (let i = 0; i < uint8.length; i += chunkSize) {
    const slice = uint8.subarray(i, Math.min(i + chunkSize, uint8.length));
    latinStr += String.fromCharCode.apply(null, Array.from(slice));
  }

  const isCleanAscii = (s: string) => {
    if (!s || s.length < 2) return false;
    let printable = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      if ((c >= 32 && c <= 126) || c === 9 || c === 10 || c === 13) {
        printable++;
      }
    }
    return printable / s.length >= 0.92;
  };

  // 2. Extract uncompressed text in parentheses: ( ... ) Tj
  const tjRegex = /\(([^()]{2,120})\)\s*Tj\b/g;
  let match: RegExpExecArray | null;
  while ((match = tjRegex.exec(latinStr)) !== null) {
    const unescaped = match[1]
      .replace(/\\([()\\])/g, '$1')
      .replace(/\\n/g, '\n')
      .replace(/\\r/g, '\r')
      .replace(/\\t/g, '\t');
    if (isCleanAscii(unescaped)) {
      combinedText += ' ' + unescaped;
    }
  }

  // 3. Extract text from arrays: [ (...) (...) ] TJ
  const arrayRegex = /\[([^\]]+)\]\s*TJ\b/g;
  const innerTjRegex = /\(([^()]*)\)/g;
  while ((match = arrayRegex.exec(latinStr)) !== null) {
    const inner = match[1];
    let im: RegExpExecArray | null;
    innerTjRegex.lastIndex = 0;
    let chunk = '';
    while ((im = innerTjRegex.exec(inner)) !== null) {
      const unescaped = im[1]
        .replace(/\\([()\\])/g, '$1')
        .replace(/\\n/g, '\n');
      if (isCleanAscii(unescaped)) {
        chunk += unescaped;
      }
    }
    if (chunk.trim()) {
      combinedText += ' ' + chunk;
    }
  }

  // 4. Try browser DecompressionStream for FlateDecode streams if available
  if (typeof DecompressionStream !== 'undefined') {
    const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let sm: RegExpExecArray | null;
    let streamIdx = 0;
    while ((sm = streamRegex.exec(latinStr)) !== null && streamIdx < 15) {
      streamIdx++;
      const rawStream = sm[1];
      // Skip streams that look like DCTDecode JPEG headers (0xFF 0xD8)
      if (rawStream.length > 2 && rawStream.charCodeAt(0) === 0xff && rawStream.charCodeAt(1) === 0xd8) {
        continue;
      }
      const streamBytes = new Uint8Array(rawStream.length);
      for (let i = 0; i < rawStream.length; i++) {
        streamBytes[i] = rawStream.charCodeAt(i);
      }

      try {
        const ds = new DecompressionStream('deflate');
        const writer = ds.writable.getWriter();
        writer.write(streamBytes);
        writer.close();
        const reader = ds.readable.getReader();
        const chunks: Uint8Array[] = [];
        let done = false;
        while (!done) {
          const res = await reader.read();
          if (res.done) {
            done = true;
          } else if (res.value) {
            chunks.push(res.value);
          }
        }
        const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
        const decompressed = new Uint8Array(totalLen);
        let offset = 0;
        for (const c of chunks) {
          decompressed.set(c, offset);
          offset += c.length;
        }
        let streamStr = '';
        for (let i = 0; i < decompressed.length; i += chunkSize) {
          const slice = decompressed.subarray(i, Math.min(i + chunkSize, decompressed.length));
          streamStr += String.fromCharCode.apply(null, Array.from(slice));
        }

        tjRegex.lastIndex = 0;
        while ((match = tjRegex.exec(streamStr)) !== null) {
          if (isCleanAscii(match[1])) {
            combinedText += ' ' + match[1];
          }
        }
        arrayRegex.lastIndex = 0;
        while ((match = arrayRegex.exec(streamStr)) !== null) {
          const inner = match[1];
          let im: RegExpExecArray | null;
          innerTjRegex.lastIndex = 0;
          let chunk = '';
          while ((im = innerTjRegex.exec(inner)) !== null) {
            if (isCleanAscii(im[1])) chunk += im[1];
          }
          if (chunk.trim()) combinedText += ' ' + chunk;
        }
      } catch {
        // Stream may be an image or unsupported compression
      }
    }
  }

  const cleaned = combinedText.replace(/\s+/g, ' ').trim();
  // Ensure extracted text actually contains recognizable words and isn't PDF font/metadata noise
  const hasReceiptWords = /(?:date|time|rate|vol|ltr|amount|total|inv|txn|petrol|diesel|fuel|nozzle|iocl|bpcl|hpcl|indian|bharat|hindustan|paymode|rs\.|inr)/i.test(
    cleaned
  );
  return hasReceiptWords ? cleaned : '';
}

/**
 * Parses Indian Fuel Receipt text (from digital PDF or OCR) into structured fields.
 */
export function parseIndianFuelBillText(
  rawText: string,
  context?: {
    fileName?: string;
    defaultMonthYear?: string;
    fileIndex?: number;
    totalFiles?: number;
  }
): ParsedBillData {
  // Real slips only: values come from the slip text; unread fields stay empty (see slipParser).
  const p = parseSlipText(rawText || '', context?.fileName || '');
  return {
    brand: p.brand,
    stationName: p.stationName,
    stationAddress: p.stationAddress,
    invoiceNumber: p.invoiceNumber,
    date: p.date,
    time: p.time,
    ratePerLitre: p.ratePerLitre,
    volumeLitres: p.volumeLitres,
    amount: p.amount,
    vehicleNumber: p.vehicleNumber,
    nozzleNo: p.nozzleNo,
    fipNo: p.fipNo,
    productName: p.productName,
    density: p.density,
    pumpAtot: p.pumpAtot,
    pumpVtot: p.pumpVtot,
    isDateExactMatch: p.dateSource === 'slip',
    extractionSource: p.dateSource === 'filename' ? 'file_name' : 'pdf_text',
  };
}
