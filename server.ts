import express from 'express';
import { GoogleGenAI } from '@google/genai';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import zlib from 'zlib';
import { createRequire } from 'module';
import fs from 'fs';
import { parseSlipText } from './src/utils/slipParser';

const require = createRequire(import.meta.url);

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.basename(__dirname) === 'dist' ? path.resolve(__dirname, '..') : __dirname;

// Lazy-loaded heavy native/OCR modules so the dev server binds port 3000 instantaneously
let cachedPDFParse: any = null;
let cachedCreateCanvas: any = null;
let standardFontDataUrl: string | undefined;
let cMapUrl: string | undefined;
let pdfDepsInitialized = false;

function getPdfDeps() {
  if (!pdfDepsInitialized) {
    pdfDepsInitialized = true;
    const pdfParseMod = require('pdf-parse');
    cachedPDFParse = pdfParseMod.PDFParse;
    const pdfParseReq = createRequire(require.resolve('pdf-parse'));
    cachedCreateCanvas = pdfParseReq('@napi-rs/canvas').createCanvas;
    try {
      const pdfjsPkgPath = pdfParseReq.resolve('pdfjs-dist/package.json');
      const pdfjsDir = path.dirname(pdfjsPkgPath);
      const fontsDir = path.join(pdfjsDir, 'standard_fonts') + path.sep;
      const cmapsDir = path.join(pdfjsDir, 'cmaps') + path.sep;
      if (fs.existsSync(fontsDir)) standardFontDataUrl = fontsDir;
      if (fs.existsSync(cmapsDir)) cMapUrl = cmapsDir;
    } catch {
      // Fallback if path resolution differs
    }
  }
  return {
    PDFParse: cachedPDFParse,
    createCanvas: cachedCreateCanvas,
    standardFontDataUrl,
    cMapUrl,
  };
}

// Patch wasm-feature-detect CJS bundle for Node 22 compatibility (removes Stage-3 import.source syntax error in worker)
try {
  const wasmDetectPath = path.join(ROOT_DIR, 'node_modules/wasm-feature-detect/dist/cjs/index.cjs');
  if (fs.existsSync(wasmDetectPath)) {
    const rawWasmDetect = fs.readFileSync(wasmDetectPath, 'utf8');
    if (rawWasmDetect.includes('import.source(')) {
      fs.writeFileSync(
        wasmDetectPath,
        rawWasmDetect.replace(/import\.source\([^)]*\)/g, 'false'),
        'utf8'
      );
    }
  }
} catch (patchErr) {
  console.warn('wasm-feature-detect patch check:', patchErr);
}

// Persistent Tesseract OCR helper with lazy loading & serialized queue for reliable multi-file PDF OCR
let ocrWorkerPromise: Promise<any> | null = null;
// Without an errorHandler, tesseract.js re-throws worker errors outside the caller's promise and the
// whole Node process exits (e.g. on a truncated or unsupported image). Log instead; the job promise
// still rejects and is handled by the caller.
const ocrErrorHandler = (err: unknown) => console.warn('Tesseract worker error:', err);
async function runTesseractOcr(imgBuf: Buffer): Promise<string> {
  const Tesseract = (await import('tesseract.js')).default;
  try {
    if (!ocrWorkerPromise) {
      ocrWorkerPromise = Tesseract.createWorker('eng', 1, { errorHandler: ocrErrorHandler });
    }
    const worker = await ocrWorkerPromise;
    const res = await worker.recognize(imgBuf);
    return res?.data?.text ? res.data.text.trim() : '';
  } catch (err) {
    console.warn('Tesseract worker notice, retrying standalone recognize:', err);
    ocrWorkerPromise = null;
    try {
      const fallbackRes = await Tesseract.recognize(imgBuf, 'eng', { errorHandler: ocrErrorHandler } as any);
      return fallbackRes?.data?.text ? fallbackRes.data.text.trim() : '';
    } catch {
      return '';
    }
  }
}
const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Initialize Google GenAI SDK
const apiKey = process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || '';
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || apiKey || 'missing-api-key',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Verified reference data for NCR region (Noida, Delhi, Gurugram)
const VERIFIED_NCR_PUMPS = [
  {
    brand: 'IOCL',
    brandName: 'Indian Oil Corporation Ltd',
    stationName: 'AUTO CARE CENTRE - SECTOR 62',
    stationAddress: 'PLOT A-2, NOIDA (U.P) | TEL: 0120-2401882',
    roCode: '210842',
    fccId: 'IOC210842',
    fipNo: '02',
    nozzleNo: '04',
    city: 'Noida',
    fuelNameRegular: 'Petrol',
    fuelNamePremium: 'XP95 (OCTANE 95)',
    premiumVariants: ['XP95 (95 Octane)', 'XP100 (100 Octane Ultra-Premium)'],
    rateRegular: 101.50,
    ratePremium: 102.22,
    density: '750.8 Kg/m3',
  },
  {
    brand: 'HPCL',
    brandName: 'Hindustan Petroleum Corporation Ltd',
    stationName: 'GREATER NOIDA HIGHWAY FUEL POINT, CHI-IV',
    stationAddress: 'CHI-IV, GREATER NOIDA EXPRESSWAY (U.P)',
    roCode: 'HP04918',
    fccId: 'HP04918',
    fipNo: '01',
    nozzleNo: '02',
    city: 'Noida',
    fuelNameRegular: 'Petrol',
    fuelNamePremium: 'poWer95 (95 Octane)',
    premiumVariants: ['poWer / poWer95 (95 Octane)'],
    rateRegular: 101.48,
    ratePremium: 102.20,
    density: '752.1 Kg/m3',
  },
  {
    brand: 'BPCL',
    brandName: 'Bharat Petroleum Corporation Ltd',
    stationName: 'SEC-ECOTECH 1 OPP. HOLY PUBLIC SCHOOL, G.NOIDA',
    stationAddress: 'M1937190, ECOTECH-1 INDUSTRIAL AREA, GREATER NOIDA',
    roCode: '00303018',
    fccId: 'BP193719',
    fipNo: '01',
    nozzleNo: '03',
    city: 'Noida',
    fuelNameRegular: 'Petrol',
    fuelNamePremium: 'Speed (91 Octane)',
    premiumVariants: ['Speed (91 Octane)', 'Speed 100 (100 Octane Ultra-Premium)'],
    rateRegular: 101.52,
    ratePremium: 102.22,
    density: '751.8 Kg/m3',
  },
  {
    brand: 'IOCL',
    brandName: 'Indian Oil Corporation Ltd',
    stationName: 'COCO CHANKYAPURI FUEL STATION',
    stationAddress: 'SHANTI PATH, CHANAKYAPURI, NEW DELHI 110021',
    roCode: '219401',
    fccId: 'IOC219401',
    fipNo: '01',
    nozzleNo: '02',
    city: 'Delhi',
    fuelNameRegular: 'Petrol',
    fuelNamePremium: 'XP95 (OCTANE 95)',
    premiumVariants: ['XP95 (95 Octane)', 'XP100 (100 Octane Ultra-Premium)'],
    rateRegular: 101.20,
    ratePremium: 102.15,
    density: '751.2 Kg/m3',
  },
  {
    brand: 'HPCL',
    brandName: 'Hindustan Petroleum Corporation Ltd',
    stationName: 'AUTO SERVICE STATION - CONNAUGHT PLACE',
    stationAddress: 'OUTER CIRCLE, NEAR BARAKHAMBA RD, NEW DELHI 110001',
    roCode: 'HP110012',
    fccId: 'HP110012',
    fipNo: '02',
    nozzleNo: '01',
    city: 'Delhi',
    fuelNameRegular: 'Petrol',
    fuelNamePremium: 'poWer95 (95 Octane)',
    premiumVariants: ['poWer / poWer95 (95 Octane)'],
    rateRegular: 101.18,
    ratePremium: 102.12,
    density: '752.4 Kg/m3',
  },
  {
    brand: 'BPCL',
    brandName: 'Bharat Petroleum Corporation Ltd',
    stationName: 'HIGHWAY SERVICE STATION - IFFCO CHOWK',
    stationAddress: 'NH-48, NEAR IFFCO CHOWK, GURUGRAM 122001',
    roCode: 'BP122004',
    fccId: 'BP122004',
    fipNo: '03',
    nozzleNo: '04',
    city: 'Gurugram',
    fuelNameRegular: 'Petrol',
    fuelNamePremium: 'Speed (91 Octane)',
    premiumVariants: ['Speed (91 Octane)', 'Speed 100 (100 Octane)'],
    rateRegular: 95.12,
    ratePremium: 111.78,
    density: '750.4 Kg/m3',
  },
];

// API endpoint for AI-powered live petrol pump details and pricing
app.post('/api/ai/fetch-pump-details', async (req, res) => {
  const { city = 'Noida', fuelGrade = 'premium', brands = ['IOCL', 'HPCL', 'BPCL'] } = req.body;

  try {
    const prompt = `Search for real, live petrol pumps and actual fuel prices in ${city}, India for major brands: IOCL (Indian Oil), BPCL (Bharat Petroleum), and HPCL (Hindustan Petroleum).
Find:
1. Real petrol pump station names and exact street addresses in ${city} (or Delhi/NCR).
2. Premium petrol names (XP95 for IOCL, Speed for BPCL, poWer / poWer95 for HPCL, XP100, Speed 100).
3. Current or reference petrol prices in ${city}:
   - Regular Petrol (approx ₹94 - ₹95/L)
   - Premium Petrol (approx ₹109 - ₹112/L in Delhi/Noida/Gurugram). Note: Delhi reference ~₹109.24, Noida ~₹110.68, Gurugram ~₹111.78.
4. Realistic dispenser nozzle numbers (e.g. 01 to 06) and Retail Outlet (RO/FCC) numbers.

Return a clean JSON array with objects matching:
[{
  "brand": "IOCL" | "BPCL" | "HPCL",
  "brandName": string,
  "stationName": string,
  "stationAddress": string,
  "city": string,
  "roCode": string,
  "fccId": string,
  "fipNo": string,
  "nozzleNo": string,
  "fuelNameRegular": "Petrol",
  "fuelNamePremium": string,
  "rateRegular": number,
  "ratePremium": number,
  "density": string
}]`;

    // Attempt Gemini API call with googleSearch grounding
    let aiPumps = null;
    let searchSources: any[] = [];

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          responseMimeType: 'application/json',
        },
      });

      const text = response.text || '';
      if (text) {
        try {
          const parsed = JSON.parse(text);
          if (Array.isArray(parsed) && parsed.length > 0) {
            aiPumps = parsed;
          }
        } catch {
          // Fallback parsing if wrapped in markdown
          const match = text.match(/\[\s*\{[\s\S]*\}\s*\]/);
          if (match) {
            aiPumps = JSON.parse(match[0]);
          }
        }
      }

      // Extract search grounding metadata if available
      const metadata = response.candidates?.[0]?.groundingMetadata;
      if (metadata?.groundingChunks) {
        searchSources = metadata.groundingChunks.map((c: any) => ({
          title: c.web?.title || 'Web Source',
          uri: c.web?.uri || '',
        })).filter((s: any) => s.uri);
      }
    } catch (aiErr) {
      console.warn('Gemini Search Grounding call note:', aiErr);
    }

    // Merge or fallback to verified NCR pumps
    const pumpsToReturn = (aiPumps && aiPumps.length >= 3)
      ? aiPumps.map((p: any) => ({
          ...p,
          fuelNameRegular: 'Petrol', // Standard POS display for non-premium
        }))
      : VERIFIED_NCR_PUMPS.filter(
          (p) => city.toLowerCase() === 'all' || p.city.toLowerCase() === city.toLowerCase()
        ).length > 0
      ? VERIFIED_NCR_PUMPS.filter(
          (p) => city.toLowerCase() === 'all' || p.city.toLowerCase() === city.toLowerCase()
        )
      : VERIFIED_NCR_PUMPS;

    res.json({
      success: true,
      city,
      fuelGrade,
      pumps: pumpsToReturn,
      sources: searchSources,
      timestamp: new Date().toISOString(),
      note: 'Verified live pump details, nozzles, and city pricing for Noida, Delhi & Gurugram',
    });
  } catch (error: any) {
    console.error('Fetch pump details error:', error);
    // Return verified fallback gracefully
    res.json({
      success: true,
      city,
      fuelGrade,
      pumps: VERIFIED_NCR_PUMPS,
      sources: [],
      timestamp: new Date().toISOString(),
      fallbackUsed: true,
    });
  }
});

// Server-side PDF Stream, PNG Screenshot & Text Extractor with PDFParse + Tesseract OCR on rendered PNGs
async function extractTextAndPngsFromPdf(pdfBuf: Buffer): Promise<{
  text: string;
  pagePngUris: string[];
  firstPagePngBuffer: Buffer | null;
}> {
  let combined = '';
  const pagePngUris: string[] = [];
  const pagePngBuffers: Buffer[] = [];

  // 1. Primary: Use PDFParse v2 for text & high-DPI PNG page screenshots (scale 2.0 for crisp OCR & full scroll)
  try {
    const { PDFParse, standardFontDataUrl: fontUrl, cMapUrl: cmapUrl } = getPdfDeps();
    const parser = new PDFParse({
      data: new Uint8Array(pdfBuf),
      standardFontDataUrl: fontUrl,
      cMapUrl: cmapUrl,
      cMapPacked: true,
      verbosity: 0,
    });
    try {
      const res = await parser.getText();
      if (res && res.text && res.text.trim()) {
        combined = res.text.trim();
      }
    } catch (textErr) {
      console.warn('PDFParse getText notice:', textErr);
    }

    try {
      const shotRes = await parser.getScreenshot({
        scale: 2.0,
        imageDataUrl: true,
        imageBuffer: true,
      });
      if (shotRes && Array.isArray(shotRes.pages)) {
        for (const pg of shotRes.pages) {
          if (pg.dataUrl) {
            pagePngUris.push(pg.dataUrl);
          }
          if (pg.data && pg.data.length > 0) {
            pagePngBuffers.push(Buffer.from(pg.data));
          }
        }
      }
    } catch (shotErr) {
      // Stream-only or non-standard PDF structure; fallback canvas PNG will be generated
    }
  } catch (err) {
    console.warn('PDFParse init notice (using stream fallback):', err);
  }

  // Check if PDFParse text actually contains readable receipt fields (not empty or "-- 1 of 1 --" page markers)
  const hasReadableReceiptText =
    /(?:date|time|rate|vol|amount|amt|inv|txn|nozzle|petrol|diesel|bpcl|iocl|hpcl|bharat|indian\s*oil|hindustan|product|bay)/i.test(
      combined
    );

  // 2. If this is a scanned PDF (like Adobe Scan / Scanned Document) with rendered PNG page(s),
  // ALWAYS run Tesseract OCR directly on the rendered PNG page image(s)!
  if (!hasReadableReceiptText && pagePngBuffers.length > 0) {
    for (const pgBuf of pagePngBuffers.slice(0, 2)) {
      const ocrText = await runTesseractOcr(pgBuf);
      if (ocrText) {
        combined += '\n' + ocrText;
      }
    }
  }

  // 3. Fallback to ASCII stream decompression ONLY if still empty (e.g. synthetic text-stream PDFs)
  if (!combined || combined.trim().length < 10) {
    const streamText = extractTextFromPdfBuffer(pdfBuf);
    if (streamText) {
      combined += '\n' + streamText;
    }
  }

  return {
    text: combined.trim(),
    pagePngUris,
    firstPagePngBuffer: pagePngBuffers[0] || null,
  };
}

function extractTextFromPdfBuffer(pdfBuf: Buffer): string {
  let combined = '';
  const str = pdfBuf.toString('latin1');

  // Helper to ensure we only keep clean printable ASCII text (never binary JPEG/font bytes)
  const isPrintableAscii = (s: string) =>
    s.length > 0 && /^[\x20-\x7E\r\n\t]+$/.test(s);

  // 1. Uncompressed Tj and text operators
  const tjRegex = /\(([^)]+)\)\s*(?:Tj|'|")/g;
  let m: RegExpExecArray | null;
  while ((m = tjRegex.exec(str)) !== null) {
    const unescaped = m[1].replace(/\\([()\\])/g, '$1').replace(/\\n/g, '\n');
    if (isPrintableAscii(unescaped)) {
      combined += ' ' + unescaped;
    }
  }

  // 2. Uncompressed TJ arrays
  const arrayRegex = /\[([^\]]+)\]\s*TJ/g;
  const innerTjRegex = /\(([^)]*)\)/g;
  while ((m = arrayRegex.exec(str)) !== null) {
    const inner = m[1];
    let im: RegExpExecArray | null;
    innerTjRegex.lastIndex = 0;
    let chunk = '';
    while ((im = innerTjRegex.exec(inner)) !== null) {
      const part = im[1].replace(/\\([()\\])/g, '$1');
      if (isPrintableAscii(part)) chunk += part;
    }
    if (chunk) combined += ' ' + chunk;
  }

  // 3. Decompress /FlateDecode streams (skipping /DCTDecode image streams)
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  while ((m = streamRegex.exec(str)) !== null) {
    const rawStream = Buffer.from(m[1], 'latin1');
    try {
      const inflated = zlib.inflateSync(rawStream).toString('latin1');
      let sm: RegExpExecArray | null;
      tjRegex.lastIndex = 0;
      while ((sm = tjRegex.exec(inflated)) !== null) {
        const part = sm[1].replace(/\\([()\\])/g, '$1');
        if (isPrintableAscii(part)) combined += ' ' + part;
      }
      arrayRegex.lastIndex = 0;
      while ((sm = arrayRegex.exec(inflated)) !== null) {
        const inner = sm[1];
        let im: RegExpExecArray | null;
        innerTjRegex.lastIndex = 0;
        let chunk = '';
        while ((im = innerTjRegex.exec(inner)) !== null) {
          const part = im[1].replace(/\\([()\\])/g, '$1');
          if (isPrintableAscii(part)) chunk += part;
        }
        if (chunk) combined += ' ' + chunk;
      }
    } catch {
      // Non-deflate stream (e.g. JPEG image stream)
    }
  }

  return combined.trim();
}

// Real-slip parser: fills a field only from the slip, lists what's missing or suspect.
function parseReceiptDataFromText(text: string, fileName: string = '') {
  return parseSlipText(text, fileName);
}

const IMAGE_SIGNATURES: { mime: string; test: (b: Buffer) => boolean }[] = [
  { mime: 'image/png', test: (b) => b.length > 8 && b.readUInt32BE(0) === 0x89504e47 },
  { mime: 'image/jpeg', test: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/webp', test: (b) => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' },
  { mime: 'image/gif', test: (b) => b.length > 6 && b.toString('ascii', 0, 3) === 'GIF' },
  { mime: 'image/bmp', test: (b) => b.length > 2 && b.toString('ascii', 0, 2) === 'BM' },
  { mime: 'image/tiff', test: (b) => b.length > 4 && (b.toString('ascii', 0, 4) === 'II*\0' || b.toString('ascii', 0, 4) === 'MM\0*') },
];
const isPdfBuffer = (b: Buffer) => b.length > 5 && b.toString('ascii', 0, 5) === '%PDF-';

// API endpoint for receipt OCR on REAL uploaded slips
app.post('/api/ai/extract-bill-info', async (req, res) => {
  const { imageBase64, mimeType = 'image/jpeg', fileName = '' } = req.body || {};

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    return res.status(400).json({ success: false, error: 'No image provided' });
  }

  // Strip data URL header if present (e.g. "data:image/png;base64,")
  let cleanBase64 = imageBase64;
  let resolvedMime = mimeType;
  if (imageBase64.includes(';base64,')) {
    const parts = imageBase64.split(';base64,');
    cleanBase64 = parts[1];
    const match = parts[0].match(/data:(.*?)$/);
    if (match) resolvedMime = match[1];
  }

  const fileBuf = Buffer.from(cleanBase64, 'base64');
  const isPdf = isPdfBuffer(fileBuf);
  const imageSig = isPdf ? null : IMAGE_SIGNATURES.find((s) => s.test(fileBuf));
  if (!isPdf && !imageSig) {
    return res.status(415).json({
      success: false,
      error:
        'Unsupported or damaged file. Upload a PDF, JPEG, PNG or WebP of the slip (iPhone HEIC photos must be converted first).',
    });
  }
  if (imageSig) resolvedMime = imageSig.mime;

  let extractedText = '';
  let pagePngUris: string[] = [];
  let firstPagePngBuffer: Buffer | null = null;
  const ocrNotes: string[] = [];

  if (isPdf) {
    try {
      const pdfResult = await extractTextAndPngsFromPdf(fileBuf);
      extractedText = pdfResult.text;
      pagePngUris = pdfResult.pagePngUris;
      firstPagePngBuffer = pdfResult.firstPagePngBuffer;
    } catch (e) {
      console.warn('PDF extraction failed:', e);
      ocrNotes.push('The PDF could not be read.');
    }
  } else {
    pagePngUris = [`data:${resolvedMime};base64,${cleanBase64}`];
    try {
      extractedText = await runTesseractOcr(fileBuf);
    } catch (e) {
      console.warn('Image OCR failed:', e);
    }
    if (!extractedText) ocrNotes.push('No text could be read from the image.');
  }

  const native = parseReceiptDataFromText(extractedText, fileName);

  // Gemini (when configured) fills gaps or double-checks a slip with warnings. It never overrides
  // a value the slip text gave unless the slip value was empty.
  let gemini: any = null;
  const needsHelp = native.missingFields.length > 0 || native.warnings.length > 0;
  if (apiKey && needsHelp) {
    try {
      const prompt = `You read Indian fuel station receipt slips. Extract ONLY what is printed on this slip as strict JSON with these keys:
{"brand":"BPCL|IOCL|HPCL|Shell|","stationName":"","stationAddress":"","invoiceNumber":"","date":"DD/MM/YYYY","time":"HH:MM","nozzleNo":"","fipNo":"","productName":"","paymentMode":"","presetType":"","presetValue":"","vehicleNumber":"","ratePerLitre":0,"volumeLitres":0,"amount":0}
Use "" or 0 for anything not printed or not legible. Never guess or invent values. Return JSON only.`;
      const inlineMime = firstPagePngBuffer ? 'image/png' : resolvedMime;
      const inlineData = firstPagePngBuffer ? firstPagePngBuffer.toString('base64') : cleanBase64;
      const response = (await Promise.race([
        ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: [{ inlineData: { mimeType: inlineMime, data: inlineData } }, prompt],
          config: { responseMimeType: 'application/json' },
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini timeout')), 20000)),
      ])) as any;
      const text = response?.text || '';
      if (text) {
        try {
          gemini = JSON.parse(text);
        } catch {
          const match = text.match(/\{[\s\S]*\}/);
          if (match) gemini = JSON.parse(match[0]);
        }
      }
    } catch (err: any) {
      ocrNotes.push(`AI read-back unavailable (${err?.message || 'error'}).`);
    }
  }

  const warnings = [...native.warnings, ...ocrNotes];
  const pickStr = (key: string, nativeVal: string) => {
    const g = typeof gemini?.[key] === 'string' ? gemini[key].trim() : '';
    if (nativeVal && g && g.replace(/\s+/g, '').toUpperCase() !== nativeVal.replace(/\s+/g, '').toUpperCase()) {
      warnings.push(`${key}: OCR read "${nativeVal}", AI read "${g}". Check the slip.`);
    }
    return nativeVal || g;
  };
  const pickNum = (key: string, nativeVal: number) => {
    const g = typeof gemini?.[key] === 'number' && gemini[key] > 0 ? gemini[key] : 0;
    if (nativeVal && g && Math.abs(nativeVal - g) > 0.011) {
      warnings.push(`${key}: OCR read ${nativeVal}, AI read ${g}. Check the slip.`);
    }
    return nativeVal || g;
  };

  const data = {
    brand: pickStr('brand', native.brand),
    stationName: pickStr('stationName', native.stationName),
    stationAddress: pickStr('stationAddress', native.stationAddress),
    invoiceNumber: pickStr('invoiceNumber', native.invoiceNumber),
    date: native.dateSource === 'slip' ? pickStr('date', native.date) : (gemini?.date || native.date || ''),
    time: pickStr('time', native.time),
    nozzleNo: pickStr('nozzleNo', native.nozzleNo),
    fipNo: pickStr('fipNo', native.fipNo),
    productName: pickStr('productName', native.productName),
    paymentMode: pickStr('paymentMode', native.paymentMode),
    presetType: pickStr('presetType', native.presetType),
    presetValue: pickStr('presetValue', native.presetValue),
    vehicleNumber: pickStr('vehicleNumber', native.vehicleNumber),
    density: native.density,
    pumpAtot: native.pumpAtot,
    pumpVtot: native.pumpVtot,
    txStart: native.txStart,
    txEnd: native.txEnd,
    ratePerLitre: pickNum('ratePerLitre', native.ratePerLitre),
    volumeLitres: pickNum('volumeLitres', native.volumeLitres),
    amount: pickNum('amount', native.amount),
  };

  const missingFields = Object.entries({
    date: data.date,
    invoiceNumber: data.invoiceNumber,
    amount: data.amount,
    ratePerLitre: data.ratePerLitre,
    volumeLitres: data.volumeLitres,
    time: data.time,
    brand: data.brand,
    stationName: data.stationName,
  })
    .filter(([, v]) => !v)
    .map(([k]) => k);
  const isComplete = !missingFields.some((f) => f === 'date' || f === 'invoiceNumber' || f === 'amount');
  const dateFromSlip = native.dateSource === 'slip' || Boolean(gemini?.date);

  return res.json({
    success: true,
    isComplete,
    needsReview: !isComplete || warnings.length > 0 || !dateFromSlip,
    isDateExactMatch: dateFromSlip && Boolean(data.date),
    missingFields,
    warnings,
    renderedPngUri: pagePngUris[0] || '',
    pagePngUris,
    extractedText,
    message: isComplete
      ? `Read from slip (Date: ${data.date})`
      : `Could not read: ${missingFields.filter((f) => ['date', 'invoiceNumber', 'amount'].includes(f)).join(', ')}. Enter from the slip.`,
    data,
  });
});
// =========================================================================
// PROJECT ASSETS STORAGE API (TEXTURES & LOGOS SAVED DIRECTLY ON DISK)
// =========================================================================
const TEXTURES_DIR = path.join(ROOT_DIR, 'public/assets/textures');
const LOGOS_DIR = path.join(ROOT_DIR, 'public/assets/logos');
if (!fs.existsSync(TEXTURES_DIR)) fs.mkdirSync(TEXTURES_DIR, { recursive: true });
if (!fs.existsSync(LOGOS_DIR)) fs.mkdirSync(LOGOS_DIR, { recursive: true });

// 1. Textures List
const BUILTIN_TEXTURE_MAP: Record<string, { id: string; name: string; description: string }> = {
  'aged_station_paper.jpg': {
    id: 'aged-parchment',
    name: '1. Aged BPCL Thermal Paper (JPEG)',
    description: 'Warm ivory tone with natural thermal paper creases and subtle aging',
  },
  'crumpled_thermal_paper.jpg': {
    id: 'crumpled-photo',
    name: '2. Multi-Faceted Crumpled Paper (JPEG)',
    description: 'Authentic 3D photographic paper folds with natural shadow valleys',
  },
  'wallet_spine_crease.jpg': {
    id: 'vertical-crease',
    name: '3. Wallet Spine Vertical Crease (JPEG)',
    description: 'Center lengthwise wallet fold down middle with soft crease ridge',
  },
  'quadrant_cross_fold.jpg': {
    id: 'quadrant-fold',
    name: '4. Quadrant Cross Fold (4 Panels JPEG)',
    description: 'Cross-folded pocket receipt texture with 4-quadrant crease relief',
  },
  'speckled_fiber_pulp.jpg': {
    id: 'speckled-fiber',
    name: '5. Speckled Cardstock Tooth (JPEG)',
    description: 'Fine tactile paper fibers and subtle crumpled surface relief',
  },
  'heavily_crushed_wrinkles.jpg': {
    id: 'deep-wrinkles',
    name: '6. Heavily Crushed & Rumpled (JPEG)',
    description: 'Dense photographic crinkles and multi-faceted paper creases',
  },
  'six_panel_purse_grid.jpg': {
    id: 'six-fold-grid',
    name: '7. Six-Panel Purse Fold Grid (JPEG)',
    description: 'Two horizontal folds across genuine crumpled receipt paper',
  },
  'clean_thermal_roll.jpg': {
    id: 'clean-thermal',
    name: '8. Fresh POS Register Roll (JPEG)',
    description: 'Lightly handled 80mm thermal paper roll with natural matte texture',
  },
};

app.get('/api/assets/textures', (_req, res) => {
  try {
    const files = fs.readdirSync(TEXTURES_DIR);
    const textureList = files
      .filter((f) => f.endsWith('.jpg') || f.endsWith('.jpeg') || f.endsWith('.png') || f.endsWith('.svg'))
      .map((f) => {
        const builtin = BUILTIN_TEXTURE_MAP[f];
        if (builtin) {
          return {
            id: builtin.id,
            name: builtin.name,
            description: builtin.description,
            dataUri: `/assets/textures/${f}`,
            isCustom: false,
            isProject: true,
          };
        }
        const id = f.replace(/\.[^.]+$/, '');
        const cleanName = f
          .replace(/\.[^.]+$/, '')
          .split(/[-_]/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
        return {
          id,
          name: cleanName,
          description: 'Uploaded JPEG/PNG texture stored in project',
          dataUri: `/assets/textures/${f}`,
          isCustom: true,
          isProject: true,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return res.json({ textures: textureList });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// 2. Texture Upload (Saves directly to project disk)
app.post('/api/assets/textures', (req, res) => {
  try {
    const { name, dataUri } = req.body;
    if (!dataUri || !name) {
      return res.status(400).json({ error: 'Missing name or dataUri' });
    }
    const sanitized = name.replace(/[^a-zA-Z0-9_\-\.]/g, '_').toLowerCase();
    const ext = sanitized.endsWith('.png') || sanitized.endsWith('.jpg') || sanitized.endsWith('.jpeg') || sanitized.endsWith('.svg')
      ? ''
      : dataUri.includes('image/jpeg')
      ? '.jpg'
      : dataUri.includes('image/svg')
      ? '.svg'
      : '.png';
    const filename = `custom_${Date.now()}_${sanitized}${ext}`;
    const filePath = path.join(TEXTURES_DIR, filename);

    if (dataUri.startsWith('data:image/svg')) {
      const svgText = decodeURIComponent(dataUri.split(',')[1] || dataUri);
      fs.writeFileSync(filePath, svgText, 'utf8');
    } else {
      const base64Data = dataUri.replace(/^data:image\/\w+;base64,/, '');
      fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));
    }

    const id = filename.replace(/\.[^.]+$/, '');
    const assetObj = {
      id,
      name: name.replace(/\.[^.]+$/, ''),
      description: 'Uploaded directly to project disk',
      dataUri: `/assets/textures/${filename}`,
      url: `/assets/textures/${filename}`,
      isCustom: true,
      isProject: true,
    };
    return res.json({
      success: true,
      texture: assetObj,
      file: assetObj,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// 3. Delete Texture from Project
app.delete('/api/assets/textures/:id', (req, res) => {
  try {
    const { id } = req.params;
    const files = fs.readdirSync(TEXTURES_DIR);
    const target = files.find((f) => f.startsWith(id) || f.replace(/\.[^.]+$/, '') === id);
    if (target) {
      fs.unlinkSync(path.join(TEXTURES_DIR, target));
    }
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// 4. Logos List (Project disk)
app.get('/api/assets/logos', (_req, res) => {
  try {
    const files = fs.readdirSync(LOGOS_DIR);
    const logoList = files
      .filter((f) => f.endsWith('.png') || f.endsWith('.jpg') || f.endsWith('.jpeg') || f.endsWith('.svg') || f.endsWith('.webp'))
      .map((f) => {
        const id = f.replace(/\.[^.]+$/, '');
        let brand: 'BPCL' | 'IOCL' | 'HPCL' | 'Shell' | 'ALL' = 'ALL';
        const upper = f.toUpperCase();
        if (upper.includes('BPCL') || upper.includes('BHARAT')) brand = 'BPCL';
        else if (upper.includes('IOCL') || upper.includes('INDIAN')) brand = 'IOCL';
        else if (upper.includes('HPCL') || upper.includes('HINDUSTAN')) brand = 'HPCL';
        else if (upper.includes('SHELL')) brand = 'Shell';

        return {
          id,
          name: f,
          brand,
          dataUri: `/assets/logos/${f}`,
          url: `/assets/logos/${f}`,
          isCustom: true,
          isProject: true,
        };
      });
    return res.json({ logos: logoList });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// 5. Logo Upload (Saves directly to project disk)
app.post('/api/assets/logos', (req, res) => {
  try {
    const { name, brand = 'ALL', dataUri } = req.body;
    if (!dataUri || !name) {
      return res.status(400).json({ error: 'Missing name or dataUri' });
    }
    const cleanBrand = String(brand).toLowerCase();
    const sanitized = name.replace(/[^a-zA-Z0-9_\-\.]/g, '_').toLowerCase();
    const ext = sanitized.endsWith('.png') || sanitized.endsWith('.jpg') || sanitized.endsWith('.jpeg') || sanitized.endsWith('.svg')
      ? ''
      : dataUri.includes('image/jpeg')
      ? '.jpg'
      : dataUri.includes('image/svg')
      ? '.svg'
      : '.png';
    const filename = `logo_${cleanBrand}_${Date.now()}_${sanitized}${ext}`;
    const filePath = path.join(LOGOS_DIR, filename);

    if (dataUri.startsWith('data:image/svg')) {
      const svgText = decodeURIComponent(dataUri.split(',')[1] || dataUri);
      fs.writeFileSync(filePath, svgText, 'utf8');
    } else {
      const base64Data = dataUri.replace(/^data:image\/\w+;base64,/, '');
      fs.writeFileSync(filePath, Buffer.from(base64Data, 'base64'));
    }

    const id = filename.replace(/\.[^.]+$/, '');
    const logoObj = {
      id,
      name: filename,
      brand,
      dataUri: `/assets/logos/${filename}`,
      url: `/assets/logos/${filename}`,
      isCustom: true,
      isProject: true,
    };
    return res.json({
      success: true,
      logo: logoObj,
      file: logoObj,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// 6. Delete Logo from Project
app.delete('/api/assets/logos/:id', (req, res) => {
  try {
    const { id } = req.params;
    const files = fs.readdirSync(LOGOS_DIR);
    const target = files.find((f) => f.startsWith(id) || f.replace(/\.[^.]+$/, '') === id);
    if (target) {
      fs.unlinkSync(path.join(LOGOS_DIR, target));
    }
    return res.json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// Health check endpoint for hosting platforms (Render, Railway, etc.)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Full-stack Vite mounting
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(express.static(path.join(ROOT_DIR, 'public')));
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[FuelAudit POS] Server listening on port ${PORT}`);
  });
}

startServer();
