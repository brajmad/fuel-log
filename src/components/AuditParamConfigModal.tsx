import React, { useState } from 'react';
import { AuditParameters } from '../types/audit';
import { X, RefreshCw, Sliders, Check } from 'lucide-react';
import { MONTH_NAMES, parseMonthYear, formatMonthYear } from '../utils/calendarEngine';

interface AuditParamConfigModalProps {
  params: AuditParameters;
  onApply: (params: AuditParameters) => void;
  onResetToDefault: () => void;
  onClose: () => void;
}

export const AuditParamConfigModal: React.FC<AuditParamConfigModalProps> = ({
  params,
  onApply,
  onResetToDefault,
  onClose,
}) => {
  const [formData, setFormData] = useState<AuditParameters>({ ...params });

  const monthInfo = parseMonthYear(formData.monthYear || 'September 2026');

  const handleMonthChange = (monthIdx: number) => {
    const newMonthYear = formatMonthYear(monthInfo.year, monthIdx);
    setFormData({ ...formData, monthYear: newMonthYear });
  };

  const handleYearChange = (year: number) => {
    const newMonthYear = formatMonthYear(year, monthInfo.monthIndex);
    setFormData({ ...formData, monthYear: newMonthYear });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onApply(formData);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
      <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full overflow-hidden shadow-2xl">
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-blue-600" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Audit & Vehicle Parameters
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Adjust travel, vehicle, and budget parameters to recalculate the audit engine
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 text-xs max-h-[80vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-medium mb-1">Month & Year</label>
              <input
                type="text"
                value={formData.monthYear}
                onChange={(e) => setFormData({ ...formData, monthYear: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Vehicle Registration Number</label>
              <input
                type="text"
                value={formData.vehicleNumber}
                onChange={(e) => setFormData({ ...formData, vehicleNumber: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-medium mb-1">Vehicle Model & Spec</label>
              <input
                type="text"
                value={formData.vehicleModel}
                onChange={(e) => setFormData({ ...formData, vehicleModel: e.target.value })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Tank Capacity (Litres)</label>
              <input
                type="number"
                value={formData.tankCapacityL}
                onChange={(e) => setFormData({ ...formData, tankCapacityL: parseFloat(e.target.value) || 0 })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
              <span className="text-[10px] text-slate-500 mt-1 block">
                85% ceiling limit: {(formData.tankCapacityL * 0.85).toFixed(1)} L max refill
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-medium mb-1">Target Claim Budget (INR)</label>
              <input
                type="number"
                value={formData.targetBudget}
                onChange={(e) => setFormData({ ...formData, targetBudget: parseFloat(e.target.value) || 0 })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Allowed Budget Tolerance (&plusmn; INR)</label>
              <input
                type="number"
                value={formData.budgetTolerance}
                onChange={(e) => setFormData({ ...formData, budgetTolerance: parseFloat(e.target.value) || 0 })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-medium mb-1">Expected Mileage Min (km/L)</label>
              <input
                type="number"
                step="0.5"
                value={formData.expectedMileageMin}
                onChange={(e) => setFormData({ ...formData, expectedMileageMin: parseFloat(e.target.value) || 0 })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Expected Mileage Max (km/L)</label>
              <input
                type="number"
                step="0.5"
                value={formData.expectedMileageMax}
                onChange={(e) => setFormData({ ...formData, expectedMileageMax: parseFloat(e.target.value) || 0 })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-700 font-medium mb-1">Regular E20 Rate (₹/L)</label>
              <input
                type="number"
                step="0.01"
                value={formData.rateRegular}
                onChange={(e) => setFormData({ ...formData, rateRegular: parseFloat(e.target.value) || 0 })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-slate-700 font-medium mb-1">Premium 95 Rate (₹/L)</label>
              <input
                type="number"
                step="0.01"
                value={formData.ratePremium}
                onChange={(e) => setFormData({ ...formData, ratePremium: parseFloat(e.target.value) || 0 })}
                className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onResetToDefault}
              className="text-slate-500 hover:text-slate-800 flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reset to Defaults</span>
            </button>

            <div className="flex items-center gap-2">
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
                <Check className="w-3.5 h-3.5" />
                <span>Save Parameters</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
