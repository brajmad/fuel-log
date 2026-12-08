import React, { useState } from 'react';
import { FuelReceipt, TravelDayRow, AuditParameters } from '../types/audit';
import { generateStandaloneHtml } from '../utils/auditEngine';
import { Copy, Check, Download, ExternalLink, X, FileCode } from 'lucide-react';

interface StandaloneHtmlViewerProps {
  days: TravelDayRow[];
  receipts: FuelReceipt[];
  params: AuditParameters;
  onClose?: () => void;
}

export const StandaloneHtmlViewer: React.FC<StandaloneHtmlViewerProps> = ({
  days,
  receipts,
  params,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const standaloneHtmlCode = generateStandaloneHtml(days, receipts, params);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(standaloneHtmlCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadFile = () => {
    const blob = new Blob([standaloneHtmlCode], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fuel_expense_receipts_${params.monthYear.replace(/\s+/g, '_')}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm flex flex-col">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileCode className="w-5 h-5 text-blue-600" />
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 tracking-tight">
              Deliverable 2: Single-File HTML/CSS POS Code
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Self-contained standalone HTML file with embedded 80mm print pagination, CSV export, and POS styling
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg border border-slate-300 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-emerald-700 font-semibold">Copied HTML Code!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                <span>Copy Raw Code</span>
              </>
            )}
          </button>

          <button
            onClick={handleDownloadFile}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Standalone .html</span>
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
              title="Close code viewer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Code Display Area */}
      <div className="relative">
        <div className="bg-slate-900 p-4 font-mono text-xs text-slate-200 overflow-x-auto max-h-[480px] border-b border-slate-200 select-all leading-relaxed whitespace-pre">
          {standaloneHtmlCode}
        </div>
      </div>

      {/* Footer Info */}
      <div className="p-3 bg-slate-50 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200">
        <span>
          Includes embedded CSS <code>@page &#123; size: 80mm auto; margin: 0; &#125;</code> and <code>page-break-after: always;</code>.
        </span>
        <button
          onClick={handleDownloadFile}
          className="text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1 transition-colors cursor-pointer"
        >
          <span>Save as index.html</span>
          <Download className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
