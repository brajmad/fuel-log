import React, { useState } from 'react';
import { FuelReceipt } from '../types/audit';
import { DEFAULT_PAPER_TEXTURES, PaperTexture, ROTATION_ANGLES, RotationAngle } from '../utils/textureLibrary';
import { generateBrandInvoiceNumber, BRAND_FUEL_MAPPINGS, getFuelPriceForCityDateType, FuelCategory } from '../utils/auditEngine';
import { ThermalReceiptCard } from './ThermalReceiptCard';
import { X, Save, AlertCircle, RotateCw, Image as ImageIcon, Shield, Upload, Sparkles, FileText } from 'lucide-react';

interface ReceiptEditModalProps {
  receipt: FuelReceipt;
  textures?: PaperTexture[];
  onSave: (updated: FuelReceipt) => void;
  onClose: () => void;
  onUploadCustomTexture?: (file: File) => Promise<string>;
}

export const ReceiptEditModal: React.FC<ReceiptEditModalProps> = ({
  receipt,
  textures = DEFAULT_PAPER_TEXTURES,
  onSave,
  onClose,
  onUploadCustomTexture,
}) => {
  const [formData, setFormData] = useState<FuelReceipt>({ ...receipt });
  const [uploadingTexture, setUploadingTexture] = useState(false);

  const detectCityFromReceipt = (address?: string, name?: string): 'Noida' | 'Greater Noida' | 'Delhi' | 'Gurugram' => {
    const combined = `${address || ''} ${name || ''}`.toLowerCase();
    if (combined.includes('delhi')) return 'Delhi';
    if (combined.includes('guru')) return 'Gurugram';
    if (combined.includes('greater noida') || combined.includes('g.noida') || combined.includes('ecotech') || combined.includes('chi-')) return 'Greater Noida';
    return 'Noida';
  };

  const [editCity, setEditCity] = useState<'Noida' | 'Greater Noida' | 'Delhi' | 'Gurugram'>(() =>
    detectCityFromReceipt(receipt.stationAddress, receipt.stationName)
  );

  const handleBrandChange = (newBrand: 'BPCL' | 'IOCL' | 'HPCL') => {
    // Brand-specific premium fuel naming mapping
    const isReg = formData.productName === 'Petrol';
    const isUltra = formData.productName.includes('100');
    let newProduct = 'Petrol';

    if (!isReg) {
      if (isUltra && (newBrand === 'IOCL' || newBrand === 'BPCL')) {
        newProduct = newBrand === 'IOCL' ? 'XP100 (100 Octane Ultra-Premium)' : 'Speed 100 (100 Octane Ultra-Premium)';
      } else if (newBrand === 'IOCL') {
        newProduct = 'XP95 (95 Octane)';
      } else if (newBrand === 'BPCL') {
        newProduct = 'Speed (91 Octane with multi-functional additives)';
      } else {
        newProduct = 'poWer / poWer95 (95 Octane)';
      }
    }

    const grade: FuelCategory = newProduct === 'Petrol' ? 'regular' : newProduct.includes('100') ? 'ultra_premium' : 'premium';
    const newRate = getFuelPriceForCityDateType(editCity, formData.date, grade, newBrand);
    const newAmount = Number((newRate * formData.volumeLitres).toFixed(2));
    const newInvoice = generateBrandInvoiceNumber(newBrand, Math.floor(Math.random() * 5), Date.now());

    setFormData((prev) => ({
      ...prev,
      brand: newBrand,
      productName: newProduct,
      invoiceNumber: newInvoice,
      ratePerLitre: newRate,
      amount: newAmount,
    }));
  };

  const handleApplyCityAndFuel = (cityName: 'Noida' | 'Greater Noida' | 'Delhi' | 'Gurugram', fuelName: string, grade: FuelCategory) => {
    setEditCity(cityName);
    const newRate = getFuelPriceForCityDateType(cityName, formData.date, grade, formData.brand);
    const newAmount = Number((newRate * formData.volumeLitres).toFixed(2));
    setFormData((prev) => ({
      ...prev,
      productName: fuelName,
      ratePerLitre: newRate,
      amount: newAmount,
    }));
  };

  const handleRateChange = (rate: number) => {
    setFormData((prev) => ({
      ...prev,
      ratePerLitre: rate,
      amount: prev.isFixed ? prev.amount : Number((rate * prev.volumeLitres).toFixed(2)),
    }));
  };

  const handleVolumeChange = (vol: number) => {
    setFormData((prev) => ({
      ...prev,
      volumeLitres: vol,
      amount: prev.isFixed ? prev.amount : Number((prev.ratePerLitre * vol).toFixed(2)),
      presetVolume: `${vol.toFixed(2)} L`,
    }));
  };

  const handleTextureFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setFormData((prev) => ({
        ...prev,
        customTextureUri: result,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleWatermarkFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setFormData((prev) => ({
        ...prev,
        customWatermarkUri: result,
        showBankWatermark: true,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      setFormData((prev) => ({
        ...prev,
        customLogoUri: result,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white border border-slate-200 rounded-xl max-w-5xl w-full overflow-hidden shadow-2xl animate-in fade-in duration-150">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Preview &amp; Configure Slip &bull; {formData.brand} ({formData.invoiceNumber})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Live Pine Labs POS thermal preview (17.5px tall-condensed font) updates in real time as you edit
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 max-h-[82vh] overflow-hidden">
          {/* LEFT PANE: LIVE IDENTICAL THERMAL RECEIPT PREVIEW */}
          <div className="lg:col-span-5 bg-slate-900/95 border-b lg:border-b-0 lg:border-r border-slate-200 p-4 flex flex-col items-center justify-start overflow-y-auto max-h-[82vh]">
            <div className="w-full flex items-center justify-between mb-3 px-1">
              <span className="text-[11px] font-mono font-semibold text-slate-300 uppercase tracking-wider">
                Live POS Slip Preview
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-400/30">
                17.5px Tall-Condensed
              </span>
            </div>
            <div className="py-2 flex items-center justify-center w-full">
              <ThermalReceiptCard
                receipt={formData}
                slipNumber={1}
                textures={textures}
                onUpdateReceipt={(updated) => setFormData(updated)}
              />
            </div>
          </div>

          {/* RIGHT PANE: CONFIGURATION FORM */}
          <form onSubmit={handleSubmit} className="lg:col-span-7 p-4 sm:p-5 space-y-4 text-xs max-h-[82vh] overflow-y-auto">
          {formData.isFixed && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Note: This is a pre-existing <strong>Fixed Bill</strong> (14-Sep BPCL). Modifications will adjust monthly totals.
              </span>
            </div>
          )}

          {/* Section: Texture & Watermark Customization */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div className="font-semibold text-slate-800 flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-slate-600" />
              <span>Paper Texture & Orientation Settings</span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 font-medium mb-1">Select Paper Texture</label>
                <select
                  value={formData.textureId || ''}
                  onChange={(e) => setFormData({ ...formData, textureId: e.target.value || undefined })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-blue-500 text-xs"
                >
                  <option value="">Clean Thermal Paper (#FAF8F5)</option>
                  {textures.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-slate-600 font-medium mb-1 flex items-center justify-between">
                  <span>Texture Rotation</span>
                  <span className="font-mono text-slate-400">{formData.textureRotation || 0}°</span>
                </label>
                <select
                  value={formData.textureRotation || 0}
                  onChange={(e) =>
                    setFormData({ ...formData, textureRotation: parseInt(e.target.value) || 0 })
                  }
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-blue-500 text-xs"
                >
                  {ROTATION_ANGLES.map((angle) => (
                    <option key={angle} value={angle}>
                      {angle}° Rotation (Auto-fits vertical area)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Configurable Paper Opacity Slider (10% to 100%) */}
            <div className="pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-600 font-medium">Paper Texture Opacity (Clean Scan Appearance)</label>
                <span className="font-mono text-blue-700 font-bold text-xs bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  {formData.paperOpacity !== undefined ? formData.paperOpacity : 85}%
                </span>
              </div>
              <input
                type="range"
                min="10"
                max="100"
                step="5"
                value={formData.paperOpacity !== undefined ? formData.paperOpacity : 85}
                onChange={(e) =>
                  setFormData({ ...formData, paperOpacity: parseInt(e.target.value, 10) })
                }
                className="w-full accent-blue-600 cursor-pointer"
              />
              <div className="flex justify-between text-[9.5px] text-slate-400 font-mono mt-0.5">
                <span>10% (Ultra Clean Scan)</span>
                <span>50% (Subtle Grain)</span>
                <span>85% (Balanced)</span>
                <span>100% (Full Texture)</span>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-200">
              {/* Bank Strip Watermark Settings (1/3rd Size & Blue/Grayscale) */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">
                    Bank Strip Watermark (Right Margin)
                  </label>
                  <div className="flex items-center gap-2 mt-1">
                    <input
                      type="checkbox"
                      id="showWatermarkCheck"
                      checked={formData.showBankWatermark ?? formData.brand === 'BPCL'}
                      onChange={(e) =>
                        setFormData({ ...formData, showBankWatermark: e.target.checked })
                      }
                      className="w-4 h-4 rounded text-blue-600"
                    />
                    <label htmlFor="showWatermarkCheck" className="text-slate-700">
                      Show Bank Strip (1/3rd size, right margin)
                    </label>
                  </div>
                  <span className="text-[9.5px] text-slate-400 block mt-0.5">
                    Rendered in blue/grayscale only with zero overlapping.
                  </span>
                </div>

                <div>
                  <label className="block text-slate-600 font-medium mb-1">
                    Select Bank Brand
                  </label>
                  <select
                    value={formData.bankWatermarkType || 'RANDOM'}
                    onChange={(e) =>
                      setFormData({ ...formData, bankWatermarkType: e.target.value as any })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-blue-500 text-xs"
                  >
                    <option value="RANDOM">🎲 Random Bank Roll (Auto-assigned)</option>
                    <option value="HDFC">HDFC Bank (★ HDFC BANK ★ POS AUDIT ROLL)</option>
                    <option value="ICICI">ICICI Bank (◆ ICICI BANK ◆ ELECTRONIC JOURNAL)</option>
                    <option value="SBI">State Bank of India (● SBI POS TRANSACTION)</option>
                    <option value="AXIS">Axis Bank (▲ AXIS BANK MERCHANT RIBBON)</option>
                  </select>
                </div>
              </div>

              {/* Pump Branding Logo vs Standard Brand Text Header */}
              <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800">
                    Petrol Pump Header Branding ({formData.brand})
                  </span>
                  {formData.customLogoUri ? (
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, customLogoUri: undefined })}
                      className="px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 cursor-pointer"
                      title="Revert to official vector brand emblem"
                    >
                      Use Official Brand Logo
                    </button>
                  ) : (
                    <span className="text-[11px] font-mono text-emerald-700 font-medium">
                      Official Brand Logo Active
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {formData.customLogoUri ? (
                    <div className="flex items-center gap-2">
                      <img
                        src={formData.customLogoUri}
                        alt="Pump logo preview"
                        className="h-10 w-24 object-contain filter grayscale border border-slate-200 rounded p-1 bg-slate-50"
                      />
                      <span className="text-[10px] text-slate-500">
                        Custom logo will replace the pump name on receipt.
                      </span>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Receipt currently prints {formData.brand === 'HPCL' ? 'HINDUSTAN PETROLEUM / CLUB HP' : formData.brand === 'IOCL' ? 'INDIAN OIL CORPORATION LTD.' : 'BHARAT PETROLEUM'} as text.
                    </p>
                  )}

                  <label className="ml-auto shrink-0 flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg text-slate-700 cursor-pointer transition-colors text-[11px] font-medium">
                    <Upload className="w-3 h-3 text-slate-500" />
                    <span>{formData.customLogoUri ? 'Change Logo' : 'Upload Logo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleLogoFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Section: Brand & City Selection */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-3">
            <div className="grid grid-cols-2 gap-3">
              {/* Brand Selector */}
              <div>
                <label className="block text-slate-600 font-medium mb-1">
                  Petrol Pump Brand
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(['BPCL', 'IOCL', 'HPCL'] as const).map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => handleBrandChange(b)}
                      className={`py-1.5 px-2 rounded-lg font-bold text-xs transition-all cursor-pointer border ${
                        formData.brand === b
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {b}
                    </button>
                  ))}
                </div>
                <span className="text-[9.5px] text-slate-500 block mt-0.5">
                  {formData.brand === 'IOCL'
                    ? 'Indian Oil Corporation Ltd'
                    : formData.brand === 'BPCL'
                    ? 'Bharat Petroleum Corp Ltd'
                    : 'Hindustan Petroleum Corp Ltd'}
                </span>
              </div>

              {/* City Selection & Pricing Reference */}
              <div>
                <label className="block text-slate-600 font-medium mb-1">
                  Station City (Fuel Pricing Reference)
                </label>
                <select
                  value={editCity}
                  onChange={(e) => {
                    const newCity = e.target.value as any;
                    setEditCity(newCity);
                    const grade: FuelCategory =
                      formData.productName === 'Petrol'
                        ? 'regular'
                        : formData.productName.includes('100')
                        ? 'ultra_premium'
                        : 'premium';
                    const newRate = getFuelPriceForCityDateType(newCity, formData.date, grade, formData.brand);
                    const newAmount = Number((newRate * formData.volumeLitres).toFixed(2));
                    setFormData({
                      ...formData,
                      ratePerLitre: newRate,
                      amount: newAmount,
                    });
                  }}
                  className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:outline-none focus:border-blue-500 text-xs"
                >
                  <option value="Noida">Noida (₹94.66 / ₹102.22)</option>
                  <option value="Greater Noida">Greater Noida (₹94.66 / ₹102.22)</option>
                  <option value="Delhi">Delhi (₹94.72 / ₹102.15)</option>
                  <option value="Gurugram">Gurugram (₹95.12 / ₹102.48)</option>
                </select>
                <span className="text-[9.5px] text-slate-500 block mt-0.5 font-mono">
                  {editCity} date pricing on {formData.date}
                </span>
              </div>
            </div>
          </div>

          {/* Section: Bill Arithmetic & Details */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-slate-600 font-medium">Invoice Number</label>
                <button
                  type="button"
                  onClick={() => {
                    const formatted = generateBrandInvoiceNumber(formData.brand, Math.floor(Math.random() * 5), Date.now());
                    setFormData({ ...formData, invoiceNumber: formatted });
                  }}
                  className="text-[10px] text-blue-700 hover:text-blue-800 font-medium flex items-center gap-1 cursor-pointer"
                  title={`Generate authentic ${formData.brand} invoice number series`}
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  <span>Series Format ({formData.brand})</span>
                </button>
              </div>
              <input
                type="text"
                value={formData.invoiceNumber}
                onChange={(e) => setFormData({ ...formData, invoiceNumber: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
              <span className="text-[9.5px] text-slate-500 block mt-0.5 font-mono">
                {formData.brand === 'BPCL'
                  ? 'Reference: 193719026I304245 (16 alphanumeric)'
                  : formData.brand === 'IOCL'
                  ? 'Reference: K-3108, T-8241 ([Letter]-[4 digits])'
                  : 'Reference: S-6814, H-4219 ([Letter]-[4 digits])'}
              </span>
            </div>
            <div>
              <label className="block text-slate-600 font-medium mb-1">Date (DD/MM/YYYY)</label>
              <input
                type="text"
                value={formData.date}
                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
              <span className="text-[9.5px] text-slate-500 block mt-0.5">
                Displays on slip as {formData.date}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-600 font-medium mb-1">Fuel Rate (₹/L)</label>
              <input
                type="number"
                step="0.01"
                value={formData.ratePerLitre}
                onChange={(e) => handleRateChange(parseFloat(e.target.value) || 0)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-medium mb-1">Volume (Litres)</label>
              <input
                type="number"
                step="0.01"
                value={formData.volumeLitres}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value) || 0)}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-slate-600 font-medium">Total Amount (₹)</label>
                {formData.ratePerLitre > 0 &&
                  formData.volumeLitres > 0 &&
                  Math.abs(formData.ratePerLitre * formData.volumeLitres - formData.amount) > 0.05 && (
                    <button
                      type="button"
                      onClick={() =>
                        setFormData({
                          ...formData,
                          amount: Number((formData.ratePerLitre * formData.volumeLitres).toFixed(2)),
                        })
                      }
                      className="text-[10px] font-mono font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                    >
                      Use ₹{(formData.ratePerLitre * formData.volumeLitres).toFixed(2)}
                    </button>
                  )}
              </div>
              <input
                type="number"
                step="0.01"
                value={formData.amount || ''}
                onChange={(e) =>
                  setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })
                }
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-emerald-700 font-mono font-bold focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 font-medium mb-1">Vehicle Registration</label>
              <input
                type="text"
                value={formData.vehicleNumber}
                onChange={(e) => setFormData({ ...formData, vehicleNumber: e.target.value })}
                placeholder="e.g. UP16ES9148"
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-900 font-mono focus:outline-none focus:border-blue-500 uppercase"
              />
              <span className="text-[10px] text-slate-500 block mt-0.5">
                Standardized vehicle registration for reimbursement audits (UP16ES9148)
              </span>
            </div>
            <div>
              <label className="block text-slate-600 font-medium mb-1">Product Grade</label>
              <input
                type="text"
                value={formData.productName}
                onChange={(e) => setFormData({ ...formData, productName: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
              {/* Brand-Specific Fuel Grade Presets & City/Date Auto-Pricing */}
              <div className="space-y-1 mt-1.5">
                <span className="text-[10px] text-slate-500 font-medium block">
                  Available for {formData.brand} (Click to set fuel & sync date rate):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {/* Normal Petrol (Available across all brands) */}
                  {(() => {
                    const rate = getFuelPriceForCityDateType(editCity, formData.date, 'regular', formData.brand);
                    return (
                      <button
                        type="button"
                        onClick={() => handleApplyCityAndFuel(editCity, 'Petrol', 'regular')}
                        className={`px-2.5 py-1 rounded text-[10.5px] font-medium transition-colors cursor-pointer border ${
                          formData.productName === 'Petrol'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-2xs font-semibold'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                        }`}
                        title={`Standard Regular Petrol for ${editCity} on ${formData.date}`}
                      >
                        Petrol (Normal) &bull; ₹{rate.toFixed(2)}/L
                      </button>
                    );
                  })()}

                  {/* IOCL Premium Fuels */}
                  {formData.brand === 'IOCL' && (
                    <>
                      {(() => {
                        const rateXP95 = getFuelPriceForCityDateType(editCity, formData.date, 'premium', 'IOCL');
                        const isSelected = formData.productName.includes('XP95');
                        return (
                          <button
                            type="button"
                            onClick={() => handleApplyCityAndFuel(editCity, 'XP95 (95 Octane)', 'premium')}
                            className={`px-2.5 py-1 rounded text-[10.5px] font-medium transition-colors cursor-pointer border ${
                              isSelected
                                ? 'bg-blue-600 text-white border-blue-600 shadow-2xs font-semibold'
                                : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200'
                            }`}
                            title={`XP95 (95 Octane) IOCL fuel for ${editCity} on ${formData.date}`}
                          >
                            XP95 (95 Octane) &bull; ₹{rateXP95.toFixed(2)}/L
                          </button>
                        );
                      })()}
                      {(() => {
                        const rateXP100 = getFuelPriceForCityDateType(editCity, formData.date, 'ultra_premium', 'IOCL');
                        const isSelected = formData.productName.includes('XP100');
                        return (
                          <button
                            type="button"
                            onClick={() => handleApplyCityAndFuel(editCity, 'XP100 (100 Octane Ultra-Premium)', 'ultra_premium')}
                            className={`px-2.5 py-1 rounded text-[10.5px] font-medium transition-colors cursor-pointer border ${
                              isSelected
                                ? 'bg-blue-600 text-white border-blue-600 shadow-2xs font-semibold'
                                : 'bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200'
                            }`}
                            title={`XP100 (100 Octane Ultra-Premium) IOCL fuel for ${editCity} on ${formData.date}`}
                          >
                            XP100 (100 Octane) &bull; ₹{rateXP100.toFixed(2)}/L
                          </button>
                        );
                      })()}
                    </>
                  )}

                  {/* BPCL Premium Fuels */}
                  {formData.brand === 'BPCL' && (
                    <>
                      {(() => {
                        const rateSpeed = getFuelPriceForCityDateType(editCity, formData.date, 'premium', 'BPCL');
                        const isSelected = formData.productName.includes('Speed') && !formData.productName.includes('100');
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              handleApplyCityAndFuel(
                                editCity,
                                'Speed (91 Octane with multi-functional additives)',
                                'premium'
                              )
                            }
                            className={`px-2.5 py-1 rounded text-[10.5px] font-medium transition-colors cursor-pointer border ${
                              isSelected
                                ? 'bg-blue-600 text-white border-blue-600 shadow-2xs font-semibold'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                            }`}
                            title={`Speed (91 Octane) BPCL fuel for ${editCity} on ${formData.date}`}
                          >
                            Speed (91 Octane) &bull; ₹{rateSpeed.toFixed(2)}/L
                          </button>
                        );
                      })()}
                      {(() => {
                        const rateSpeed100 = getFuelPriceForCityDateType(editCity, formData.date, 'ultra_premium', 'BPCL');
                        const isSelected = formData.productName.includes('Speed 100');
                        return (
                          <button
                            type="button"
                            onClick={() =>
                              handleApplyCityAndFuel(
                                editCity,
                                'Speed 100 (100 Octane Ultra-Premium)',
                                'ultra_premium'
                              )
                            }
                            className={`px-2.5 py-1 rounded text-[10.5px] font-medium transition-colors cursor-pointer border ${
                              isSelected
                                ? 'bg-blue-600 text-white border-blue-600 shadow-2xs font-semibold'
                                : 'bg-purple-50 hover:bg-purple-100 text-purple-700 border-purple-200'
                            }`}
                            title={`Speed 100 (100 Octane Ultra-Premium) BPCL fuel for ${editCity} on ${formData.date}`}
                          >
                            Speed 100 (100 Octane) &bull; ₹{rateSpeed100.toFixed(2)}/L
                          </button>
                        );
                      })()}
                    </>
                  )}

                  {/* HPCL Premium Fuel (poWer / poWer95 only) */}
                  {formData.brand === 'HPCL' && (
                    (() => {
                      const ratePower = getFuelPriceForCityDateType(editCity, formData.date, 'premium', 'HPCL');
                      const isSelected =
                        formData.productName.includes('poWer') || formData.productName.includes('POWER');
                      return (
                        <button
                          type="button"
                          onClick={() => handleApplyCityAndFuel(editCity, 'poWer / poWer95 (95 Octane)', 'premium')}
                          className={`px-2.5 py-1 rounded text-[10.5px] font-medium transition-colors cursor-pointer border ${
                            isSelected
                              ? 'bg-blue-600 text-white border-blue-600 shadow-2xs font-semibold'
                              : 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-200'
                          }`}
                          title={`poWer / poWer95 (95 Octane) HPCL fuel for ${editCity} on ${formData.date}`}
                        >
                          poWer / poWer95 (95 Octane) &bull; ₹{ratePower.toFixed(2)}/L
                        </button>
                      );
                    })()
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Brand Reference Specific Fields Group */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <span className="font-semibold text-slate-800 block text-xs">
              {formData.brand} Brand Reference Layout Fields
            </span>

            {formData.brand === 'BPCL' && (
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Local ID</label>
                  <input
                    type="text"
                    value={formData.localId || '00303018'}
                    onChange={(e) => setFormData({ ...formData, localId: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">FIP No.</label>
                  <input
                    type="text"
                    value={formData.fipNo || '01'}
                    onChange={(e) => setFormData({ ...formData, fipNo: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Nozzle No.</label>
                  <input
                    type="text"
                    value={formData.nozzleNo || '03'}
                    onChange={(e) => setFormData({ ...formData, nozzleNo: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Density</label>
                  <input
                    type="text"
                    value={formData.density || '751.8Kg/Cu.mtr'}
                    onChange={(e) => setFormData({ ...formData, density: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Footer Note</label>
                  <input
                    type="text"
                    value={formData.footerNote || '#8.p'}
                    onChange={(e) => setFormData({ ...formData, footerNote: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Payment Mode</label>
                  <input
                    type="text"
                    value={formData.paymentMode || 'POS / HDFC CREDIT'}
                    onChange={(e) => setFormData({ ...formData, paymentMode: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Pump Atot (Amount)</label>
                  <input
                    type="text"
                    value={formData.pumpAtot || ''}
                    onChange={(e) => setFormData({ ...formData, pumpAtot: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Pump Vtot (Volume)</label>
                  <input
                    type="text"
                    value={formData.pumpVtot || ''}
                    onChange={(e) => setFormData({ ...formData, pumpVtot: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
              </div>
            )}

            {formData.brand === 'IOCL' && (
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">RO Code</label>
                  <input
                    type="text"
                    value={formData.roCode || '210842'}
                    onChange={(e) => setFormData({ ...formData, roCode: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Nozzle No.</label>
                  <input
                    type="text"
                    value={formData.nozzleNo || '04'}
                    onChange={(e) => setFormData({ ...formData, nozzleNo: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Density</label>
                  <input
                    type="text"
                    value={formData.density || '750.8 Kg/m3'}
                    onChange={(e) => setFormData({ ...formData, density: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] text-slate-600 mb-0.5">Footer Note</label>
                  <input
                    type="text"
                    value={formData.footerNote || 'SAVE FUEL YAANI SAVE MONEY - INDIAN OIL'}
                    onChange={(e) => setFormData({ ...formData, footerNote: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Payment Mode</label>
                  <input
                    type="text"
                    value={formData.paymentMode || 'UPI / ICICI BANK'}
                    onChange={(e) => setFormData({ ...formData, paymentMode: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Pump Atot (Amount)</label>
                  <input
                    type="text"
                    value={formData.pumpAtot || ''}
                    onChange={(e) => setFormData({ ...formData, pumpAtot: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Pump Vtot (Volume)</label>
                  <input
                    type="text"
                    value={formData.pumpVtot || ''}
                    onChange={(e) => setFormData({ ...formData, pumpVtot: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
              </div>
            )}

            {formData.brand === 'HPCL' && (
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">FCC ID</label>
                  <input
                    type="text"
                    value={formData.fccId || 'HP04918'}
                    onChange={(e) => setFormData({ ...formData, fccId: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Pump/Nozzle (FIP/NZL)</label>
                  <input
                    type="text"
                    value={formData.nozzleNo || '02'}
                    onChange={(e) => setFormData({ ...formData, nozzleNo: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Density</label>
                  <input
                    type="text"
                    value={formData.density || '752.1 Kg/m3'}
                    onChange={(e) => setFormData({ ...formData, density: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] text-slate-600 mb-0.5">Footer Note</label>
                  <input
                    type="text"
                    value={formData.footerNote || '24x7 TOLL FREE: 1800 2333 555'}
                    onChange={(e) => setFormData({ ...formData, footerNote: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Payment Mode</label>
                  <input
                    type="text"
                    value={formData.paymentMode || 'UPI / GPAY'}
                    onChange={(e) => setFormData({ ...formData, paymentMode: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Pump Atot (Amount)</label>
                  <input
                    type="text"
                    value={formData.pumpAtot || ''}
                    onChange={(e) => setFormData({ ...formData, pumpAtot: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Pump Vtot (Volume)</label>
                  <input
                    type="text"
                    value={formData.pumpVtot || ''}
                    onChange={(e) => setFormData({ ...formData, pumpVtot: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-mono"
                  />
                </div>
              </div>
            )}
            {/* Attached Physical Bill Scan */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-semibold text-slate-800 text-xs block">
                    Physical Receipt Scan / Attached Bill Image
                  </span>
                  <span className="text-[10.5px] text-slate-500 block">
                    When attached, downloading this invoice downloads the exact original scanned document without any effect changes.
                  </span>
                </div>
                {formData.uploadedBillImageUri && (
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, uploadedBillImageUri: undefined })}
                    className="text-[10.5px] text-red-600 hover:text-red-800 font-medium cursor-pointer"
                  >
                    Remove Scan
                  </button>
                )}
              </div>

              {formData.uploadedBillImageUri ? (
                <div className="flex items-center gap-3 bg-white p-2 rounded-lg border border-slate-200">
                  {formData.uploadedBillImageUri.includes('application/pdf') ? (
                    <div className="w-14 h-16 rounded border border-red-300 bg-red-50 flex flex-col items-center justify-center text-red-600 shadow-2xs shrink-0">
                      <FileText className="w-6 h-6 mb-0.5" />
                      <span className="text-[8px] font-bold">PDF</span>
                    </div>
                  ) : (
                    <img
                      src={formData.uploadedBillImageUri}
                      alt="Attached receipt slip"
                      className="w-14 h-16 object-cover rounded border border-slate-300 shadow-2xs"
                    />
                  )}
                  <div className="text-xs">
                    <span className="font-semibold text-emerald-700 block">
                      {formData.uploadedBillImageUri.includes('application/pdf')
                        ? 'Authentic PDF Invoice Attached'
                        : 'Authentic Scan Attached'}
                    </span>
                    <span className="text-[10.5px] text-slate-500 block">
                      Exact invoice preserved for download (zero distortions).
                    </span>
                  </div>
                </div>
              ) : (
                <label className="flex items-center justify-center gap-2 p-3 bg-white hover:bg-slate-100 border border-dashed border-slate-300 rounded-lg text-slate-700 cursor-pointer font-medium text-xs transition-colors">
                  <Upload className="w-3.5 h-3.5 text-blue-600" />
                  <span>Attach Physical Receipt Image or PDF</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf,.pdf"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = (ev) => {
                        const dataUri = ev.target?.result as string;
                        setFormData((prev) => ({
                          ...prev,
                          uploadedBillImageUri: dataUri,
                        }));
                      };
                      reader.readAsDataURL(file);
                    }}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Apply Changes</span>
            </button>
          </div>
          </form>
        </div>
      </div>
    </div>
  );
};
