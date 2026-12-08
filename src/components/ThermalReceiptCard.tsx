import React, { useRef, useState } from 'react';
import { FuelReceipt } from '../types/audit';
import { DEFAULT_PAPER_TEXTURES, PaperTexture, RotationAngle } from '../utils/textureLibrary';
import { formatPineLabsReceiptFields, formatBrandReceipt } from '../utils/auditEngine';
import { BankWatermarkStrip } from './BankWatermarkStrip';
import { getMandatoryBrandLogo } from '../utils/brandLogos';
import {
  Download,
  RotateCw,
  Edit2,
  Printer,
  Check,
  Shield,
  Eye,
  FileText,
} from 'lucide-react';

interface ThermalReceiptCardProps {
  receipt: FuelReceipt;
  slipNumber: number;
  textures?: PaperTexture[];
  onEdit?: (receipt: FuelReceipt) => void;
  onPrintSingle?: (receipt: FuelReceipt) => void;
  onUpdateReceipt?: (receipt: FuelReceipt) => void;
}

export const ThermalReceiptCard: React.FC<ThermalReceiptCardProps> = ({
  receipt,
  slipNumber,
  textures = DEFAULT_PAPER_TEXTURES,
  onEdit,
  onPrintSingle,
  onUpdateReceipt,
}) => {
  const slipRef = useRef<HTMLDivElement>(null);
  const exportStageRef = useRef<HTMLDivElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const [isPhotoInkMode, setIsPhotoInkMode] = useState(true);
  const [showOriginalSlip, setShowOriginalSlip] = useState(Boolean(receipt.uploadedBillImageUri));

  // Rotation kept between -2° to +1°, mostly 0°
  const DEFAULT_SLIP_TILTS = ['0.0deg', '0.0deg', '-0.6deg', '0.0deg', '0.5deg', '0.0deg'];
  const SCAN_TILTS = ['0.0deg', '-0.5deg', '0.0deg', '0.5deg', '-1.0deg', '0.0deg', '1.0deg', '-1.5deg', '0.0deg', '-2.0deg'];
  const defaultTilt = DEFAULT_SLIP_TILTS[(slipNumber - 1) % DEFAULT_SLIP_TILTS.length] || '0.0deg';
  const [scanTilt, setScanTilt] = useState<string>(defaultTilt);

  const handleCycleTilt = () => {
    const currIdx = SCAN_TILTS.indexOf(scanTilt);
    const nextIdx = currIdx >= 0 ? (currIdx + 1) % SCAN_TILTS.length : 0;
    setScanTilt(SCAN_TILTS[nextIdx]);
  };

  // Paper texture opacity (10% to 100% for clean scan look)
  const currentOpacity = receipt.paperOpacity !== undefined ? receipt.paperOpacity : 85;
  const OPACITY_STEPS = [100, 75, 50, 25, 10];

  const handleCyclePaperOpacity = () => {
    if (!onUpdateReceipt) return;
    const currIdx = OPACITY_STEPS.indexOf(currentOpacity);
    const nextIdx = currIdx >= 0 ? (currIdx + 1) % OPACITY_STEPS.length : 1;
    onUpdateReceipt({
      ...receipt,
      paperOpacity: OPACITY_STEPS[nextIdx],
    });
  };

  // Find active texture (check textures list by textureId first, then customTextureUri, then fallback)
  const matchedFromAssets = receipt.textureId ? textures.find((t) => t.id === receipt.textureId) : undefined;
  const activeTexture =
    matchedFromAssets ||
    (receipt.customTextureUri
      ? { id: 'custom', name: 'Custom Upload', dataUri: receipt.customTextureUri }
      : textures[0] || DEFAULT_PAPER_TEXTURES[0]);

  const rotation = (receipt.textureRotation || 0) as RotationAngle;

  const brand = (receipt.brand || 'BPCL').toUpperCase();
  const isIOCL = brand === 'IOCL';
  const isBPCL = brand === 'BPCL';
  const isHPCL = brand === 'HPCL';
  const isShell = brand === 'SHELL';

  // For IOCL, Pine Labs font & layout is the brand signature. For other brands, brand layout is default.
  // Can be toggled on demand via the toolbar button.
  const isPineLabsMode =
    receipt.usePineLabsFont !== undefined
      ? receipt.usePineLabsFont
      : isIOCL;

  const handleTogglePineLabsFont = () => {
    if (!onUpdateReceipt) return;
    onUpdateReceipt({
      ...receipt,
      usePineLabsFont: !isPineLabsMode,
    });
  };

  const handleRotateTexture = () => {
    if (!onUpdateReceipt) return;
    const nextRotationMap: Record<number, RotationAngle> = {
      0: 90,
      90: 180,
      180: 270,
      270: 0,
    };
    const nextRot = nextRotationMap[rotation] ?? 0;
    onUpdateReceipt({
      ...receipt,
      textureRotation: nextRot,
    });
  };

  const showWatermark = receipt.showBankWatermark !== undefined ? receipt.showBankWatermark : isBPCL;

  const handleToggleWatermark = () => {
    if (!onUpdateReceipt) return;
    onUpdateReceipt({
      ...receipt,
      showBankWatermark: !showWatermark,
    });
  };

  const brandLogoUri = getMandatoryBrandLogo(receipt.brand, receipt.customLogoUri);

  // Download invoice image (downloads exact uploaded invoice if attached, or 3x rendered slip)
  const handleDownloadPng = async () => {
    if (showOriginalSlip && receipt.uploadedBillImageUri) {
      const isPdf = receipt.uploadedBillImageUri.includes('application/pdf') || receipt.uploadedBillImageUri.endsWith('.pdf');
      const ext = isPdf ? 'pdf' : 'png';
      const link = document.createElement('a');
      link.href = receipt.uploadedBillImageUri;
      link.download = `actual_original_invoice_${receipt.dateDisplay || 'slip'}_${receipt.invoiceNumber || 'bill'}.${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return;
    }

    if (!slipRef.current) return;
    setIsDownloading(true);
    try {
      const { toPng } = await import('html-to-image');
      const dataUrl = await toPng(slipRef.current, {
        quality: 0.98,
        pixelRatio: 3,
        cacheBust: true,
        backgroundColor: '#faf8f5',
      });
      const link = document.createElement('a');
      link.download = `fuel_slip_${slipNumber}_${receipt.brand}_${receipt.dateDisplay || 'date'}.png`;
      link.href = dataUrl;
      link.click();
      setDownloadSuccess(true);
      setTimeout(() => setDownloadSuccess(false), 2000);
    } catch (err) {
      console.error('Error generating receipt PNG:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  // Format brand-specific fields and Pine Labs fields
  const brandFields = formatBrandReceipt(receipt, slipNumber);
  const posFields = formatPineLabsReceiptFields(receipt, slipNumber);

  // 13 rows for IOCL / Pine Labs format
  const posRows: Array<{ label: string; value: string }> = [
    { label: 'Date:', value: posFields.dateHyphen },
    { label: 'Time:', value: posFields.timeWithSec },
    { label: 'BayNo:', value: posFields.bayNo },
    { label: 'NozzleNo:', value: posFields.nozzleNo },
    { label: 'Product:', value: posFields.productCode },
    { label: 'PayMode:', value: posFields.payMode },
    { label: 'Txn Id:', value: posFields.txnId },
    { label: 'Attendant:', value: posFields.attendantId },
    { label: 'TxSt:', value: posFields.txSt },
    { label: 'TxEnd:', value: posFields.txEnd },
    { label: 'Rate/Ltr.:', value: posFields.rateStr },
    { label: 'Volume(Ltr.):', value: posFields.volStr },
    { label: 'Amount(Rs.):', value: posFields.amtStr },
  ];

  // Deterministic row-level thermal head pressure variation ("uneven, faded black dot-matrix ink, nothing too heavy")
  const rowInkOpacities = [0.94, 0.88, 0.95, 0.85, 0.91, 0.86, 0.94, 0.82, 0.90, 0.87, 0.95, 0.92, 0.96];

  return (
    <div className="flex flex-col items-center group">
      {/* Top Slip Action Controls (Light Mode UI, hidden in print) */}
      <div className="no-print flex items-center justify-between w-[320px] mb-2 px-1 text-xs text-slate-600">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-xs font-bold text-slate-800">#{slipNumber}</span>
          <span className="text-[11px] font-semibold text-slate-500 uppercase">{receipt.brand}</span>
          {receipt.isFixed && (
            <span className="text-[10px] bg-amber-100 text-amber-800 font-medium px-1 rounded">
              Fixed
            </span>
          )}
          {receipt.uploadedBillImageUri && (
            <button
              type="button"
              onClick={() => setShowOriginalSlip(!showOriginalSlip)}
              className={`text-[10px] font-mono px-1.5 py-0.2 rounded border transition-colors cursor-pointer ${
                showOriginalSlip
                  ? 'bg-blue-600 text-white border-blue-700 shadow-2xs font-semibold'
                  : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
              }`}
              title="Toggle between exact original uploaded bill and simulated thermal slip"
            >
              {showOriginalSlip ? 'Original Scan' : 'Thermal Slip'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1">
          {/* Brand Layout vs Pine Labs Format toggle button */}
          <button
            onClick={handleTogglePineLabsFont}
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-medium border transition-colors cursor-pointer ${
              isPineLabsMode
                ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
            }`}
            title={`Current layout: ${isPineLabsMode ? 'Pine Labs Tall-Condensed POS' : `${receipt.brand} Brand Layout`}. Click to toggle format.`}
          >
            {isPineLabsMode ? 'Pine Labs' : `${receipt.brand} Layout`}
          </button>

          <button
            onClick={handleCycleTilt}
            className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
            title={`Scan tilt angle: ${scanTilt}. Click to cycle rotation`}
          >
            {scanTilt}
          </button>

          <button
            onClick={() => setIsPhotoInkMode(!isPhotoInkMode)}
            className={`p-1 rounded transition-colors ${
              isPhotoInkMode
                ? 'text-blue-700 bg-blue-50 hover:bg-blue-100'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
            }`}
            title={isPhotoInkMode ? 'Photographic faded dot-matrix ink realism ON' : 'Digital crisp text mode'}
          >
            <Eye className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleRotateTexture}
            className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
            title={`Rotate background texture (Current: ${rotation}°)`}
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={handleCyclePaperOpacity}
            className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium text-slate-600 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer border border-slate-200"
            title={`Paper texture opacity: ${currentOpacity}%`}
          >
            {currentOpacity}%
          </button>

          <button
            onClick={handleToggleWatermark}
            className={`p-1 rounded transition-colors ${
              showWatermark
                ? 'text-blue-700 bg-blue-50 hover:bg-blue-100'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
            }`}
            title={showWatermark ? 'Bank watermark strip enabled' : 'Click to enable bank watermark strip'}
          >
            <Shield className="w-3.5 h-3.5" />
          </button>

          {onEdit && (
            <button
              onClick={() => onEdit(receipt)}
              className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
              title="Edit slip details"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          )}

          {onPrintSingle && (
            <button
              onClick={() => onPrintSingle(receipt)}
              className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors"
              title="Print this slip only"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={handleDownloadPng}
            disabled={isDownloading}
            className="p-1 rounded text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            title={`Download single slip #${slipNumber} PNG`}
          >
            {downloadSuccess ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Export stage */}
      <div
        ref={exportStageRef}
        id={`slip-export-stage-${receipt.id}`}
        className="p-3 bg-transparent print:p-0 flex items-center justify-center overflow-visible"
      >
        {showOriginalSlip && receipt.uploadedBillImageUri ? (
          receipt.uploadedBillImageUri.includes('application/pdf') ? (
            <div
              ref={slipRef}
              className="receipt print-receipt relative w-[320px] min-h-[620px] p-5 box-border bg-white rounded-xs overflow-hidden shadow-md border border-slate-300 flex flex-col items-center justify-between text-center"
            >
              <div className="w-full flex items-center justify-between border-b border-slate-200 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-md bg-red-100 text-red-600 flex items-center justify-center font-bold text-[10px]">
                    PDF
                  </div>
                  <div className="text-left">
                    <span className="font-bold text-slate-800 text-xs block leading-tight">Official Fuel Invoice</span>
                    <span className="text-[10px] text-slate-500 block">Verified Scan Asset</span>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold text-slate-900">₹{receipt.amount.toFixed(2)}</span>
              </div>

              <div className="my-6 p-4 bg-slate-50 rounded-lg border border-slate-200 text-left w-full space-y-2 text-xs font-mono">
                <div className="flex justify-between border-b border-slate-200 pb-1">
                  <span className="text-slate-500">Date:</span>
                  <span className="font-bold text-slate-800">{receipt.date}</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-1">
                  <span className="text-slate-500">Invoice No:</span>
                  <span className="font-bold text-slate-800">{receipt.invoiceNumber}</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-1">
                  <span className="text-slate-500">Fuel Station:</span>
                  <span className="font-bold text-slate-800 truncate max-w-[150px]">{receipt.stationName}</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-1">
                  <span className="text-slate-500">Rate / Litre:</span>
                  <span className="font-bold text-slate-800">₹{receipt.ratePerLitre.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Volume:</span>
                  <span className="font-bold text-slate-800">{receipt.volumeLitres.toFixed(2)} L</span>
                </div>
              </div>

              <div className="w-full pt-3 border-t border-slate-200 flex items-center justify-between">
                <span className="text-[10px] text-slate-400">Verbatim Original File</span>
                <button
                  type="button"
                  onClick={handleDownloadPng}
                  className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white rounded text-[10.5px] font-semibold flex items-center gap-1 shadow-xs cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Download PDF</span>
                </button>
              </div>
            </div>
          ) : (
            <div
              ref={slipRef}
              className="receipt print-receipt relative w-[320px] min-h-[620px] p-0 box-border bg-white rounded-xs overflow-hidden shadow-md border border-slate-300 flex flex-col items-center justify-start"
            >
              <img
                src={receipt.uploadedBillImageUri}
                alt={`Exact Original Invoice #${slipNumber}`}
                className="w-full h-auto object-contain block select-all"
              />
            </div>
          )
        ) : (
          /* Authentic Matte 80mm Thermal Receipt (No dark plastic overlays) */
          <div
            ref={slipRef}
            data-testid={`thermal-receipt-card-${slipNumber}`}
            className="receipt print-receipt relative w-[320px] min-h-[620px] pt-[20px] pb-[26px] pl-[32px] pr-[18px] box-border font-mono select-all rounded-[2px] overflow-hidden transition-all duration-200"
            style={{
              backgroundColor: '#faf8f5',
              transform: `rotate(${scanTilt})`,
              transformOrigin: 'center center',
              boxShadow:
                '0 4px 10px rgba(0, 0, 0, 0.08), 0 16px 36px -4px rgba(0, 0, 0, 0.12), inset 0 0 14px rgba(40, 32, 20, 0.05)',
              border: '1px solid rgba(60, 50, 35, 0.14)',
            }}
          >
            {/* Layer 1: Base Paper Texture from Assets (Bright, warm matte paper) */}
            <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
              {activeTexture?.dataUri ? (
                <img
                  data-testid="active-paper-texture-img"
                  src={activeTexture.dataUri}
                  alt="Paper texture background"
                  className="absolute inset-0 w-full h-full object-cover transition-opacity duration-200"
                  style={{
                    transform: `rotate(${rotation}deg) scale(${
                      rotation === 90 || rotation === 270 ? 2.15 : 1.04
                    })`,
                    transformOrigin: 'center center',
                    opacity: Math.max(0.15, Math.min(1, currentOpacity / 100)),
                    filter: 'contrast(1.02) brightness(1.0)',
                  }}
                />
              ) : (
                <div className="w-full h-full bg-[#faf8f5]" />
              )}
            </div>

            {/* Bank Strip Watermark Overlay on Right Side */}
            {showWatermark && (
              <BankWatermarkStrip
                customWatermarkUri={receipt.customWatermarkUri}
                bankType={receipt.bankWatermarkType || 'RANDOM'}
                seed={slipNumber}
                isPhotoInkMode={isPhotoInkMode}
              />
            )}

            {/* Left Margin Vertical Imprint: "pine labs  V/09/2026" (Rendered for IOCL / Pine Labs format) */}
            {isPineLabsMode && (
              <div
                data-testid="pine-labs-margin-imprint"
                className="absolute left-[7px] top-[54%] pointer-events-none select-none z-10 font-mono font-bold text-[#222326]"
                style={{
                  writingMode: 'vertical-rl',
                  transform: 'rotate(180deg) translateY(50%) scaleX(0.92)',
                  fontSize: '11.5px',
                  letterSpacing: '0.03em',
                  opacity: isPhotoInkMode ? 0.82 : 0.94,
                  filter: isPhotoInkMode ? 'blur(0.25px) contrast(1.10)' : 'none',
                }}
              >
                {posFields.versionTag}
              </div>
            )}

            {/* Layer 2: THERMAL PRINTED TEXT IN AUTHENTIC DOT-MATRIX INK */}
            <div
              className="relative z-10 transition-all duration-200"
              style={{
                color: isPhotoInkMode ? '#1e2022' : '#141517',
                filter: isPhotoInkMode
                  ? 'blur(0.22px) contrast(1.15) brightness(0.98)'
                  : 'none',
                textShadow: isPhotoInkMode
                  ? '0.3px 0.15px 0.35px rgba(24, 24, 28, 0.28)'
                  : 'none',
                fontFamily: isPineLabsMode
                  ? "'JetBrains Mono', 'Share Tech Mono', 'Courier Prime', 'Courier New', monospace"
                  : brandFields.fontFamily,
              }}
            >
              {/* TOP OMC BRAND HEADER (Real Logo or Authentic Clean Thermal Typography) */}
              <div className="mb-2 flex flex-col items-center border-b border-dashed border-[#2b2d30]/35 pb-2">
                {brandLogoUri ? (
                  <img
                    src={brandLogoUri}
                    alt={`${receipt.brand} Branding Logo`}
                    className="max-h-12 max-w-[180px] w-auto object-contain filter grayscale contrast-150 mb-1"
                    style={{
                      mixBlendMode: 'multiply',
                      opacity: isPhotoInkMode ? 0.88 : 0.96,
                    }}
                  />
                ) : (
                  <div
                    className="text-center font-black text-[#181a1d] tracking-wider uppercase leading-snug mb-0.5"
                    style={{
                      fontSize: isPineLabsMode ? '13px' : '12px',
                      transform: isPineLabsMode ? 'scaleX(0.92)' : 'scaleX(0.98)',
                      letterSpacing: '0.08em',
                      opacity: isPhotoInkMode ? 0.9 : 1,
                    }}
                  >
                    {receipt.brand === 'BPCL'
                      ? 'BHARAT PETROLEUM CORPORATION LTD.'
                      : receipt.brand === 'IOCL'
                      ? 'INDIAN OIL CORPORATION LTD.'
                      : receipt.brand === 'HPCL'
                      ? 'HINDUSTAN PETROLEUM CORP. LTD.'
                      : 'SHELL INDIA MARKETS PVT. LTD.'}
                  </div>
                )}
                <div
                  className="text-center font-bold text-[#1c1d20] mt-1 leading-tight uppercase"
                  style={{
                    fontSize: isPineLabsMode ? '12.5px' : '11.5px',
                    transform: isPineLabsMode ? 'scaleX(0.88)' : 'scaleX(0.96)',
                    opacity: isPhotoInkMode ? 0.88 : 1,
                  }}
                >
                  {isPineLabsMode ? receipt.stationName : brandFields.outletName}
                </div>
                <div
                  className="text-center font-semibold text-[#32343a] leading-tight uppercase"
                  style={{
                    fontSize: '10.5px',
                    transform: isPineLabsMode ? 'scaleX(0.88)' : 'scaleX(0.96)',
                    opacity: isPhotoInkMode ? 0.82 : 1,
                  }}
                >
                  {isPineLabsMode ? receipt.stationAddress.split('|')[0].trim() : brandFields.outletAddress}
                </div>
                {!isPineLabsMode && brandFields.phoneOrContact && (
                  <div
                    className="text-center font-bold text-[#44464c] text-[9.5px] mt-0.5 tracking-wider"
                    style={{ opacity: isPhotoInkMode ? 0.78 : 0.9 }}
                  >
                    {brandFields.phoneOrContact}
                  </div>
                )}
              </div>

              {/* BRAND SPECIFIC LAYOUT & ORDER OF INFORMATION */}
              {isPineLabsMode ? (
                /* 1. IOCL / Pine Labs 13-Row POS Thermal Slip Format */
                <div className="space-y-[3px] pt-0.5">
                  {posRows.map((row, rIdx) => {
                    const rowOpacity = isPhotoInkMode
                      ? rowInkOpacities[(rIdx + slipNumber) % rowInkOpacities.length]
                      : 1;
                    return (
                      <div
                        key={row.label}
                        data-testid="pos-receipt-row"
                        className="flex items-baseline justify-between font-bold text-[#191a1d]"
                        style={{
                          fontSize: '17.5px',
                          lineHeight: 1.44,
                          letterSpacing: '-0.03em',
                          opacity: rowOpacity,
                        }}
                      >
                        <span
                          style={{
                            display: 'inline-block',
                            transform: 'scaleX(0.82) scaleY(1.16)',
                            transformOrigin: 'left center',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {row.label}
                        </span>
                        <span
                          style={{
                            display: 'inline-block',
                            transform: 'scaleX(0.82) scaleY(1.16)',
                            transformOrigin: 'right center',
                            textAlign: 'right',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {row.value}
                        </span>
                      </div>
                    );
                  })}

                  {/* Vehicle footer line if present */}
                  {receipt.vehicleNumber && receipt.vehicleNumber.toUpperCase() !== 'NOT ENTERED' && (
                    <div
                      className="mt-2.5 pt-1.5 border-t border-dashed border-[#2b2d30]/35 flex items-baseline justify-between font-bold text-[#222327]"
                      style={{
                        fontSize: '15px',
                        lineHeight: 1.35,
                        opacity: isPhotoInkMode ? 0.86 : 1,
                      }}
                    >
                      <span
                        style={{
                          display: 'inline-block',
                          transform: 'scaleX(0.82) scaleY(1.12)',
                          transformOrigin: 'left center',
                        }}
                      >
                        VehicleNo:
                      </span>
                      <span
                        style={{
                          display: 'inline-block',
                          transform: 'scaleX(0.82) scaleY(1.12)',
                          transformOrigin: 'right center',
                        }}
                      >
                        {receipt.vehicleNumber}
                      </span>
                    </div>
                  )}
                </div>
              ) : isBPCL ? (
                /* 2. BPCL Authentic Automation Layout & Order of Information */
                <div className="space-y-2 pt-0.5 text-xs text-[#191a1d]">
                  {/* Meta Section */}
                  <div className="space-y-0.5 border-b border-dashed border-[#2b2d30]/35 pb-1.5 font-bold">
                    {brandFields.metaRows.map((r) => (
                      <div key={r.label} className="flex items-baseline justify-between">
                        <span className="text-[12px]">{r.label}</span>
                        <span className="text-[12.5px] font-extrabold">{r.value}</span>
                      </div>
                    ))}
                    {brandFields.pumpRows.map((r) => (
                      <div key={r.label} className="flex items-baseline justify-between">
                        <span className="text-[12px]">{r.label}</span>
                        <span className="text-[12px]">{r.value}</span>
                      </div>
                    ))}
                  </div>

                  {/* Pricing Financial Section */}
                  <div className="space-y-1 border-b border-dashed border-[#2b2d30]/35 pb-1.5 font-extrabold">
                    {brandFields.financialRows.map((r, idx) => (
                      <div
                        key={r.label}
                        className={`flex items-baseline justify-between ${
                          idx === 2 ? 'text-[15px] text-[#111214] pt-0.5' : 'text-[12.5px]'
                        }`}
                      >
                        <span>{r.label}</span>
                        <span>{r.value}</span>
                      </div>
                    ))}
                  </div>

                  {/* Payment & Audit Totalizer Section */}
                  <div className="space-y-0.5 border-b border-dashed border-[#2b2d30]/35 pb-1.5 font-bold text-[11px]">
                    {brandFields.paymentRows.map((r) => (
                      <div key={r.label} className="flex items-baseline justify-between">
                        <span className="text-[#3a3c42]">{r.label}</span>
                        <span>{r.value}</span>
                      </div>
                    ))}
                  </div>

                  {/* BPCL Station Footer */}
                  <div className="text-center pt-1 space-y-0.5 text-[10px] font-bold text-[#44464c] tracking-wider">
                    {brandFields.footerLines.map((line, idx) => (
                      <div key={idx}>{line}</div>
                    ))}
                  </div>
                </div>
              ) : isHPCL ? (
                /* 3. HPCL Authentic Club HP Layout & Order of Information */
                <div className="space-y-2 pt-0.5 text-xs text-[#191a1d]">
                  {/* Meta Section */}
                  <div className="space-y-0.5 border-b-2 border-double border-[#2b2d30]/40 pb-1.5 font-bold">
                    {brandFields.metaRows.map((r) => (
                      <div key={r.label} className="flex items-baseline justify-between">
                        <span className="text-[12px]">{r.label}</span>
                        <span className="text-[12.5px] font-extrabold">{r.value}</span>
                      </div>
                    ))}
                    {brandFields.pumpRows.map((r) => (
                      <div key={r.label} className="flex items-baseline justify-between">
                        <span className="text-[12px]">{r.label}</span>
                        <span className="text-[12px]">{r.value}</span>
                      </div>
                    ))}
                  </div>

                  {/* Pricing Financial Section */}
                  <div className="space-y-1 border-b border-dashed border-[#2b2d30]/35 pb-1.5 font-extrabold">
                    {brandFields.financialRows.map((r, idx) => (
                      <div
                        key={r.label}
                        className={`flex items-baseline justify-between ${
                          idx === 2 ? 'text-[15.5px] text-[#111214] pt-0.5 font-black' : 'text-[12.5px]'
                        }`}
                      >
                        <span>{r.label}</span>
                        <span>{r.value}</span>
                      </div>
                    ))}
                  </div>

                  {/* In Words */}
                  {brandFields.inWords && (
                    <div className="text-[10px] font-bold text-[#2b2d32] border-b border-dashed border-[#2b2d30]/35 pb-1 leading-tight">
                      IN WORDS: {brandFields.inWords}
                    </div>
                  )}

                  {/* Payment & Totalizer */}
                  <div className="space-y-0.5 border-b-2 border-double border-[#2b2d30]/40 pb-1.5 font-bold text-[11px]">
                    {brandFields.paymentRows.map((r) => (
                      <div key={r.label} className="flex items-baseline justify-between">
                        <span className="text-[#3a3c42]">{r.label}</span>
                        <span>{r.value}</span>
                      </div>
                    ))}
                  </div>

                  {/* HPCL Club HP Footer */}
                  <div className="text-center pt-1 space-y-0.5 text-[10px] font-bold text-[#44464c] tracking-wider">
                    {brandFields.footerLines.map((line, idx) => (
                      <div key={idx}>{line}</div>
                    ))}
                  </div>
                </div>
              ) : (
                /* 4. Shell & Other Brands Layout */
                <div className="space-y-2 pt-0.5 text-xs text-[#191a1d]">
                  <div className="space-y-0.5 border-b border-dashed border-[#2b2d30]/35 pb-1.5 font-bold">
                    {brandFields.metaRows.map((r) => (
                      <div key={r.label} className="flex items-baseline justify-between">
                        <span className="text-[12px]">{r.label}</span>
                        <span className="text-[12.5px] font-extrabold">{r.value}</span>
                      </div>
                    ))}
                    {brandFields.pumpRows.map((r) => (
                      <div key={r.label} className="flex items-baseline justify-between">
                        <span className="text-[12px]">{r.label}</span>
                        <span className="text-[12px]">{r.value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1 border-b border-dashed border-[#2b2d30]/35 pb-1.5 font-extrabold">
                    {brandFields.financialRows.map((r, idx) => (
                      <div
                        key={r.label}
                        className={`flex items-baseline justify-between ${
                          idx === 2 ? 'text-[15px] text-[#111214] pt-0.5' : 'text-[12.5px]'
                        }`}
                      >
                        <span>{r.label}</span>
                        <span>{r.value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-0.5 border-b border-dashed border-[#2b2d30]/35 pb-1.5 font-bold text-[11px]">
                    {brandFields.paymentRows.map((r) => (
                      <div key={r.label} className="flex items-baseline justify-between">
                        <span className="text-[#3a3c42]">{r.label}</span>
                        <span>{r.value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="text-center pt-1 space-y-0.5 text-[10px] font-bold text-[#44464c] tracking-wider">
                    {brandFields.footerLines.map((line, idx) => (
                      <div key={idx}>{line}</div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Slip Footer Action Bar */}
      <div className="no-print w-[320px] mt-2 flex items-center justify-between text-[11px] text-slate-500">
        <span className="font-mono text-[10px] text-slate-500 truncate max-w-[190px]">
          {activeTexture?.name || 'Texture'} ({rotation}°)
        </span>

        <button
          onClick={handleDownloadPng}
          disabled={isDownloading}
          className="flex items-center gap-1 text-blue-700 hover:text-blue-900 font-semibold cursor-pointer"
        >
          <Download className="w-3 h-3" />
          <span>{isDownloading ? 'Rendering...' : 'Download PNG'}</span>
        </button>
      </div>
    </div>
  );
};
