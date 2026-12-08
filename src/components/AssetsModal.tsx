import React, { useState } from 'react';
import { PaperTexture } from '../utils/textureLibrary';
import { BrandType } from '../types/audit';
import {
  X,
  Upload,
  Trash2,
  Check,
  Layers,
  Shield,
  FileImage,
  Fuel,
} from 'lucide-react';

export interface BankStripAsset {
  id: string;
  name: string;
  dataUri: string;
  isCustom?: boolean;
}

export interface PumpBrandingAsset {
  id: string;
  name: string;
  brand: BrandType | 'ALL';
  dataUri: string;
  isCustom?: boolean;
}

interface AssetsModalProps {
  isOpen: boolean;
  onClose: () => void;
  // 1. Paper Textures
  textures: PaperTexture[];
  paperOpacity?: number;
  onSetPaperOpacity?: (opacity: number) => void;
  onUploadTextures: (files: FileList | null) => void;
  onDeleteTexture: (textureId: string) => void;
  onApplyTextureToAll: (textureId: string) => void;
  // 2. Bank Overlay Strips
  bankStrips: BankStripAsset[];
  activeBankStripUri: string | null;
  onUploadBankStrip: (file: File) => void;
  onDeleteBankStrip: (stripId: string) => void;
  onSelectBankStrip: (dataUri: string | null) => void;
  onRandomizeBankStrips?: () => void;
  // 3. Petrol Pump Branding (Top Center)
  pumpBrandings: PumpBrandingAsset[];
  onUploadPumpBranding: (file: File, brand: BrandType | 'ALL') => void;
  onDeletePumpBranding: (brandingId: string) => void;
  onApplyPumpBranding: (dataUri: string | null, brand: BrandType | 'ALL') => void;
  onRandomizePumpLogos?: () => void;
}

export const AssetsModal: React.FC<AssetsModalProps> = ({
  isOpen,
  onClose,
  textures,
  paperOpacity = 85,
  onSetPaperOpacity,
  onUploadTextures,
  onDeleteTexture,
  onApplyTextureToAll,
  bankStrips,
  activeBankStripUri,
  onUploadBankStrip,
  onDeleteBankStrip,
  onSelectBankStrip,
  onRandomizeBankStrips,
  pumpBrandings,
  onUploadPumpBranding,
  onDeletePumpBranding,
  onApplyPumpBranding,
  onRandomizePumpLogos,
}) => {
  const [activeTab, setActiveTab] = useState<'textures' | 'bankStrips' | 'pumpBranding'>('textures');
  const [selectedBrandForUpload, setSelectedBrandForUpload] = useState<BrandType | 'ALL'>('BPCL');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 tracking-tight">
                Assets
              </h2>
              <p className="text-[11px] text-slate-500">
                Manage reusable paper textures, margin bank overlay strips, and top-center petrol pump branding
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Tabs */}
        <div className="flex border-b border-slate-200 px-5 bg-white">
          <button
            onClick={() => setActiveTab('textures')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'textures'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <FileImage className="w-3.5 h-3.5" />
            <span>Paper Textures ({textures.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('bankStrips')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'bankStrips'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Bank Overlay Strips ({bankStrips.length})</span>
            {activeBankStripUri && (
              <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 rounded-full font-mono">
                Active
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('pumpBranding')}
            className={`py-3 px-3 text-xs font-semibold border-b-2 flex items-center gap-2 transition-colors cursor-pointer ${
              activeTab === 'pumpBranding'
                ? 'border-blue-600 text-blue-700'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Fuel className="w-3.5 h-3.5" />
            <span>Pump Branding ({pumpBrandings.length})</span>
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-5 max-h-[65vh] overflow-y-auto space-y-5">
          {/* TAB 1: PAPER TEXTURES (NO SYNTHETIC SUITE - ONLY UPLOADED AND SAVED) */}
          {activeTab === 'textures' && (
            <div className="space-y-4">
              {/* Upload Box */}
              <div className="p-3.5 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-slate-800 block">Upload Paper Textures</span>
                  <span className="text-[11px] text-slate-500">
                    Upload your actual paper texture photos. Saved in your browser assets.
                  </span>
                </div>
                <label className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium cursor-pointer flex items-center gap-1.5 shadow-xs whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Files</span>
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    onChange={(e) => onUploadTextures(e.target.files)}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Configurable Paper Opacity Slider (10% to 100%) */}
              {onSetPaperOpacity && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      Paper Texture Opacity (Clean Scan Appearance)
                    </span>
                    <span className="font-mono text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      {paperOpacity}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    step="5"
                    value={paperOpacity}
                    onChange={(e) => onSetPaperOpacity(parseInt(e.target.value, 10))}
                    className="w-full accent-blue-600 cursor-pointer h-1.5 bg-slate-200 rounded-lg"
                  />
                  <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                    <span>10% (Ultra Clean Scan)</span>
                    <span>50% (Subtle Grain)</span>
                    <span>85% (Balanced)</span>
                    <span>100% (Full Texture)</span>
                  </div>
                </div>
              )}

              {/* Uploaded Textures List */}
              {textures.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-800">
                      Saved Paper Textures ({textures.length})
                    </span>
                    <span className="text-[11px] text-slate-400">Click check to apply, trash to delete</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {textures.map((tex) => (
                      <div
                        key={tex.id}
                        className="p-2.5 rounded-xl border border-slate-200 bg-white hover:border-blue-400 transition-all flex items-center justify-between shadow-2xs group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-10 h-10 rounded-lg border border-slate-200 bg-cover bg-center shrink-0 shadow-2xs"
                            style={{ backgroundImage: `url("${tex.dataUri}")` }}
                          />
                          <div className="min-w-0">
                            <span className="font-semibold text-slate-800 text-xs block truncate">
                              {tex.name}
                            </span>
                            <span className="text-[10px] text-slate-400 block truncate">
                              Saved texture photo
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => onApplyTextureToAll(tex.id)}
                            className="p-1.5 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors"
                            title="Apply across all receipts"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          {tex.isCustom && (
                            <button
                              onClick={() => onDeleteTexture(tex.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              title="Delete this texture from assets"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <FileImage className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-medium text-slate-700">No custom paper textures uploaded yet.</p>
                  <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                    Receipts currently render on authentic clean thermal paper roll tone (#FAF8F5).
                    Upload your paper photo files above to populate your assets bank.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: BANK OVERLAY STRIPS */}
          {activeTab === 'bankStrips' && (
            <div className="space-y-4">
              {/* Upload Box */}
              <div className="p-3.5 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-slate-800 block">Upload Bank Overlay Strip</span>
                  <span className="text-[11px] text-slate-500">
                    Horizontal or vertical PNG. Automatically scaled to 1/3rd compact size, pinned to the right edge in blue or grayscale only with zero overlapping.
                  </span>
                </div>
                <label className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium cursor-pointer flex items-center gap-1.5 shadow-xs whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload Strip</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onUploadBankStrip(file);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Bank Strips Actions & List */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800">
                    Available Bank Overlay Strips (10x Size Along Right Edge)
                  </span>
                  {onRandomizeBankStrips && (
                    <button
                      type="button"
                      onClick={onRandomizeBankStrips}
                      className="px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200 cursor-pointer transition-colors"
                    >
                      🎲 Randomize Bank Strips Across Receipts
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {/* Default None / Natural option */}
                  <div
                    onClick={() => onSelectBankStrip(null)}
                    className={`p-3 rounded-xl border transition-all flex items-center justify-between cursor-pointer ${
                      activeBankStripUri === null
                        ? 'border-blue-500 bg-blue-50/70'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <span className="text-xs font-semibold text-slate-800 block">
                        Default Station Branding
                      </span>
                      <span className="text-[11px] text-slate-500">
                        BPCL receipts show authentic [+] HDFC BANK margin strip; other brands render with clean margins.
                      </span>
                    </div>
                    {activeBankStripUri === null && (
                      <span className="text-xs font-semibold text-blue-700 flex items-center gap-1">
                        <Check className="w-3.5 h-3.5" />
                        <span>Active</span>
                      </span>
                    )}
                  </div>

                  {/* Bank Strips */}
                  {bankStrips.map((strip) => {
                    const isActive = activeBankStripUri === strip.dataUri;
                    return (
                      <div
                        key={strip.id}
                        className={`p-3 rounded-xl border transition-all flex items-center justify-between ${
                          isActive
                            ? 'border-blue-500 bg-blue-50/70 shadow-2xs'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div
                          className="flex items-center gap-3 cursor-pointer flex-1 min-w-0"
                          onClick={() => onSelectBankStrip(strip.dataUri)}
                        >
                          <div
                            className="w-6 h-12 rounded border border-slate-300 bg-cover bg-center shrink-0 shadow-2xs"
                            style={{ backgroundImage: `url("${strip.dataUri}")` }}
                          />
                          <div className="min-w-0">
                            <span className="text-xs font-semibold text-slate-800 block truncate">
                              {strip.name}
                            </span>
                            <span className="text-[10px] text-slate-500 block">
                              Overlays with 92% opacity on right margin (zero content shift)
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          {isActive ? (
                            <span className="text-xs font-semibold text-blue-700 flex items-center gap-1 px-2 py-1 bg-blue-100 rounded">
                              <Check className="w-3.5 h-3.5" />
                              <span>Active</span>
                            </span>
                          ) : (
                            <button
                              onClick={() => onSelectBankStrip(strip.dataUri)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded border border-slate-300 cursor-pointer"
                            >
                              Use This
                            </button>
                          )}

                          {strip.isCustom && (
                            <button
                              onClick={() => onDeleteBankStrip(strip.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              title="Delete this custom bank strip"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PETROL PUMP BRANDING (TOP CENTER) */}
          {activeTab === 'pumpBranding' && (
            <div className="space-y-4">
              {/* Upload Box with Brand Selector */}
              <div className="p-3.5 border-2 border-dashed border-slate-300 rounded-xl bg-slate-50 space-y-3 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="font-semibold text-slate-800 block">Upload Petrol Pump Logo / Brand Header</span>
                    <span className="text-[11px] text-slate-500">
                      Renders prominent and crisp at top center (replacing text name). Auto-renamed as a permanent code asset.
                      If multiple logos are uploaded for a brand, they are randomly distributed across receipts!
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={selectedBrandForUpload}
                      onChange={(e) => setSelectedBrandForUpload(e.target.value as any)}
                      className="bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-xs text-slate-800 font-medium"
                    >
                      <option value="BPCL">BPCL</option>
                      <option value="IOCL">IOCL</option>
                      <option value="HPCL">HPCL</option>
                      <option value="ALL">All Stations</option>
                    </select>

                    <label className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium cursor-pointer flex items-center gap-1.5 shadow-xs whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) onUploadPumpBranding(file, selectedBrandForUpload);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Pump Branding List Header & Quick Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200">
                <span className="text-xs font-semibold text-slate-800">
                  Saved Pump Branding Headers ({pumpBrandings.length})
                </span>
                <div className="flex items-center gap-1.5">
                  {onRandomizePumpLogos && pumpBrandings.length > 1 && (
                    <button
                      type="button"
                      onClick={onRandomizePumpLogos}
                      className="px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200 cursor-pointer flex items-center gap-1"
                    >
                      <span>🎲 Randomize Brand Logos</span>
                    </button>
                  )}
                  <span className="text-[10.5px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Mandatory Logo Active
                  </span>
                </div>
              </div>

              {pumpBrandings.length > 0 ? (
                <div className="space-y-2">

                  <div className="space-y-2">
                    {pumpBrandings.map((pb) => (
                      <div
                        key={pb.id}
                        className="p-3 rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-all flex items-center justify-between shadow-2xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img
                            src={pb.dataUri}
                            alt={pb.name}
                            className="w-16 h-10 object-contain filter grayscale border border-slate-200 rounded p-1 bg-slate-50 shrink-0"
                          />
                          <div className="min-w-0">
                            <span className="text-xs font-semibold font-mono text-slate-800 block truncate">
                              {pb.name}
                            </span>
                            <span className="text-[10px] text-blue-700 font-mono block">
                              Assigned: {pb.brand === 'ALL' ? 'All Stations' : `${pb.brand} Receipts`}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => onApplyPumpBranding(pb.dataUri, pb.brand)}
                            className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded border border-blue-200 cursor-pointer"
                          >
                            Apply to {pb.brand}
                          </button>
                          {pb.isCustom && (
                            <button
                              onClick={() => onDeletePumpBranding(pb.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                              title="Delete this custom pump logo"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-6 text-center rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <Fuel className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-medium text-slate-700">Authentic Brand Typography Active</p>
                  <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                    Receipts render clean, official thermal typographic headers for BPCL, IOCL, HPCL, and Shell with zero made-up clipart.
                    Upload real brand logo files above to store them directly in the project and print them on receipts.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
          <span className="text-[11px] text-slate-500">
            Assets are saved directly to project disk files on the server (<code className="text-slate-700">/public/assets/...</code>).
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-lg transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
