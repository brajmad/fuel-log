import React from 'react';
import { AuditSummary } from '../utils/auditEngine';
import { CheckCircle2, AlertTriangle, XCircle, ShieldCheck, Gauge, Fuel, IndianRupee } from 'lucide-react';

interface ComplianceInspectorProps {
  summary: AuditSummary;
}

export const ComplianceInspector: React.FC<ComplianceInspectorProps> = ({ summary }) => {
  const passedCount = summary.complianceChecks.filter((c) => c.status === 'passed').length;
  const totalChecks = summary.complianceChecks.length;
  const hasFailures = summary.complianceChecks.some((c) => c.status === 'failed');
  const hasWarnings = summary.complianceChecks.some((c) => c.status === 'warning');

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className={`w-5 h-5 ${hasFailures ? 'text-rose-600' : hasWarnings ? 'text-amber-600' : 'text-emerald-600'}`} />
          <h2 className="text-base font-semibold text-slate-900 tracking-tight">
            Enterprise Audit &amp; Invariants Engine
          </h2>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className={`font-semibold flex items-center gap-1 font-mono ${hasFailures ? 'text-rose-700' : hasWarnings ? 'text-amber-700' : 'text-emerald-700'}`}>
            {hasFailures ? (
              <XCircle className="w-3.5 h-3.5 text-rose-600" />
            ) : hasWarnings ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            )}
            {passedCount} of {totalChecks} Invariants Passing
          </span>
          <span className="text-slate-300">&bull;</span>
          <span className="text-slate-600 font-mono">
            {hasFailures
              ? 'Attention Required'
              : hasWarnings
              ? 'Minor Variance Flagged'
              : 'Zero Audit Discrepancies'}
          </span>
        </div>
      </div>

      {/* KPI Stats Bar (Light Mode) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-slate-200 border-b border-slate-200">
        <div className="bg-white p-4">
          <div className="text-[11px] font-mono uppercase text-slate-500 flex items-center justify-between">
            <span>Total Claim Amount</span>
            <IndianRupee className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-lg font-bold font-mono text-emerald-700 mt-1 tabular-nums">
            ₹{summary.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Budget: ₹{summary.targetBudget.toLocaleString('en-IN')} (Var: {summary.varianceAmount > 0 ? '+' : ''}₹{summary.varianceAmount.toFixed(2)})
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="text-[11px] font-mono uppercase text-slate-500 flex items-center justify-between">
            <span>Audited Mileage</span>
            <Gauge className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-lg font-bold font-mono text-blue-700 mt-1 tabular-nums">
            {summary.mileageKmL.toFixed(2)} km/L
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Target Band: 11.00 &ndash; 12.00 km/L
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="text-[11px] font-mono uppercase text-slate-500 flex items-center justify-between">
            <span>Peak Fuel Refill</span>
            <Fuel className="w-3.5 h-3.5 text-slate-400" />
          </div>
          <div className="text-lg font-bold font-mono text-slate-900 mt-1 tabular-nums">
            {summary.maxRefillL.toFixed(2)} L
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            85% Ceiling: {summary.tankThreshold85Percent.toFixed(2)} L ({summary.tankCapacityL}L tank)
          </div>
        </div>

        <div className="bg-white p-4">
          <div className="text-[11px] font-mono uppercase text-slate-500 flex items-center justify-between">
            <span>Distance &amp; Fuel</span>
            <span className="text-[10px] text-slate-400 font-mono">{summary.totalDays} Days</span>
          </div>
          <div className="text-lg font-bold font-mono text-slate-900 mt-1 tabular-nums">
            {summary.totalKms} km / {summary.totalFuelLitres.toFixed(2)} L
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {summary.billCount} Spaced Bills (3&ndash;6 day gap)
          </div>
        </div>
      </div>

      {/* Compliance Checklist Grid (Light Mode) */}
      <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50/50">
        {summary.complianceChecks.map((check, idx) => {
          const isPassed = check.status === 'passed';
          const isWarning = check.status === 'warning';

          return (
            <div
              key={idx}
              className="p-3.5 rounded-lg border border-slate-200 bg-white shadow-2xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isPassed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : isWarning ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    )}
                    <h3 className="text-xs font-semibold text-slate-900">
                      {check.title}
                    </h3>
                  </div>
                  <span
                    className={`text-[10px] font-mono font-semibold uppercase px-2 py-0.5 rounded ${
                      isPassed
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : isWarning
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {check.status}
                  </span>
                </div>

                <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                  {check.detail}
                </p>
              </div>

              <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[10px] font-mono">
                <span className="text-slate-500">Actual: <strong className="text-slate-800">{check.actualValue}</strong></span>
                <span className="text-slate-500">Benchmark: <span className="text-slate-700">{check.benchmarkValue}</span></span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
