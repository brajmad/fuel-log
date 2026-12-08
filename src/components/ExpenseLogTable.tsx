import React, { useState } from 'react';
import { FuelReceipt, TravelDayRow } from '../types/audit';
import {
  claimableReceipts,
  generateCsvData,
  generateMarkdownTable,
  generateTsvForClipboard,
} from '../utils/auditEngine';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  Receipt,
  Search,
  Lock,
  Power,
  Edit3,
  Shuffle,
} from 'lucide-react';

interface ExpenseLogTableProps {
  days: TravelDayRow[];
  receipts: FuelReceipt[];
  onSelectReceipt?: (receiptId: string) => void;
  activeReceiptId?: string | null;
  onUpdateDay?: (index: number, updatedDay: TravelDayRow) => void;
  onToggleDay?: (index: number) => void;
  onRandomizeKms?: () => void;
  monthYear?: string;
}

export const ExpenseLogTable: React.FC<ExpenseLogTableProps> = ({
  days,
  receipts,
  onSelectReceipt,
  activeReceiptId,
  onUpdateDay,
  onToggleDay,
  onRandomizeKms,
  monthYear = 'September 2026',
}) => {
  const [copiedType, setCopiedType] = useState<'tsv' | 'markdown' | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const activeDays = days.filter((d) => !d.disabled);
  const totalKms = activeDays.reduce((acc, d) => acc + (d.kms || 0), 0);
  const realReceipts = claimableReceipts(receipts);
  const totalAmount = Number(realReceipts.reduce((acc, r) => acc + r.amount, 0).toFixed(2));
  const totalFuelLitres = Number(realReceipts.reduce((acc, r) => acc + r.volumeLitres, 0).toFixed(2));
  const mileageKmL = totalFuelLitres > 0 ? (totalKms / totalFuelLitres).toFixed(2) : '0.00';
  const disabledCount = days.length - activeDays.length;

  const handleCopyTsv = async () => {
    const tsv = generateTsvForClipboard(days, receipts);
    await navigator.clipboard.writeText(tsv);
    setCopiedType('tsv');
    setTimeout(() => setCopiedType(null), 2500);
  };

  const handleCopyMarkdown = async () => {
    const md = generateMarkdownTable(days, receipts);
    await navigator.clipboard.writeText(md);
    setCopiedType('markdown');
    setTimeout(() => setCopiedType(null), 2500);
  };

  const handleDownloadCsv = () => {
    const csv = generateCsvData(days, receipts);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Fuel_Log_${monthYear.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Keep track of the original index in `days` so inline edits and toggles update the correct row
  const indexedDays = days.map((row, index) => ({ row, index }));
  const filteredDays = indexedDays.filter(
    ({ row }) =>
      row.date.toLowerCase().includes(searchQuery.toLowerCase()) ||
      row.purpose.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (row.billNumber && row.billNumber.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <div className="flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
      {/* Header Bar */}
      <div className="px-4 py-3.5 sm:px-5 sm:py-4 border-b border-slate-200 flex flex-col gap-3 bg-slate-50/70">
        {/* Row 1: Headline + Inline Status Badges + Subtitle */}
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-blue-600 shrink-0" />
            <h2 className="text-sm sm:text-base font-semibold text-slate-900 tracking-tight whitespace-nowrap">
              Monthly Travel Expense &amp; Fuel Claim Log
            </h2>
            <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap shrink-0">
              {activeDays.length} Active Days
            </span>
            {disabledCount > 0 && (
              <span className="text-[11px] font-mono font-medium px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap shrink-0">
                {disabledCount} Toggled Off
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Deliverable 1 &bull; Click any purpose, km, or bill # to edit inline. Toggle dates on/off to manage non-travel days.
          </p>
        </div>

        {/* Row 2: Search & Action Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search purpose or bill..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="bg-white border border-slate-300 text-xs rounded-lg pl-8 pr-3 py-1.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 w-52 sm:w-60"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onRandomizeKms && (
              <button
                type="button"
                data-testid="randomize-kms-btn"
                onClick={onRandomizeKms}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold rounded-lg border border-blue-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Randomize daily travel kilometers across active working days while maintaining 11-12 km/L efficiency"
              >
                <Shuffle className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                <span>Randomize KMs</span>
              </button>
            )}

            <button
              onClick={handleCopyTsv}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg border border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Copy as Tab-Separated Values for pasting directly into Excel or Google Sheets"
            >
              {copiedType === 'tsv' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="text-emerald-700 font-semibold">Copied TSV!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Copy for Excel / Sheets</span>
                </>
              )}
            </button>

            <button
              onClick={handleCopyMarkdown}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg border border-slate-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Copy Markdown table formatted for documentation or Jira"
            >
              {copiedType === 'markdown' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="text-emerald-700 font-semibold">Copied Markdown!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>Copy Markdown</span>
                </>
              )}
            </button>

            <button
              onClick={handleDownloadCsv}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              title="Download CSV file"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span>Download CSV</span>
            </button>
          </div>
        </div>
      </div>

      {/* Spreadsheet Table View */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-200 text-slate-700 font-medium font-mono uppercase text-[10.5px] tracking-wider whitespace-nowrap">
              <th className="py-2.5 px-3 w-28">Date &amp; Status</th>
              <th className="py-2.5 px-3 min-w-[170px]">Purpose of Travel</th>
              <th className="py-2.5 px-3 text-right w-24">Total KMs</th>
              <th className="py-2.5 px-3 w-24">Bill Date</th>
              <th className="py-2.5 px-3 min-w-[155px]">Fuel Bill #</th>
              <th className="py-2.5 px-3 text-right w-32">Amount (INR)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-sans">
            {filteredDays.map(({ row, index }) => {
              const isLinked = row.receiptId && row.receiptId === activeReceiptId;
              const hasBill = !!row.billNumber;
              const isOff = !!row.disabled;

              return (
                <tr
                  key={`${row.date}-${index}`}
                  className={`transition-colors ${
                    isOff
                      ? 'bg-slate-50/80 text-slate-400'
                      : isLinked
                      ? 'bg-blue-50/90 font-medium'
                      : hasBill
                      ? 'bg-amber-50/30 hover:bg-amber-50/60'
                      : 'hover:bg-slate-50/80'
                  }`}
                >
                  {/* DATE & TOGGLE STATUS */}
                  <td className="py-2 px-3 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleDay?.(index)}
                        className={`p-1 rounded transition-colors cursor-pointer ${
                          isOff
                            ? 'text-slate-400 hover:text-slate-600 hover:bg-slate-200'
                            : 'text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50'
                        }`}
                        title={
                          isOff
                            ? `Click to toggle ${row.date} ON (Active Travel Day)`
                            : `Click to toggle ${row.date} OFF (Non-Travel / Leave Day)`
                        }
                      >
                        <Power className={`w-3.5 h-3.5 ${isOff ? 'opacity-40' : 'opacity-100'}`} />
                      </button>

                      <span
                        className={`font-mono font-medium text-xs ${
                          isOff ? 'line-through text-slate-400' : 'text-slate-800'
                        }`}
                      >
                        {row.date}
                      </span>

                      <button
                        type="button"
                        onClick={() => onToggleDay?.(index)}
                        className={`text-[9.5px] font-mono px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                          isOff
                            ? 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                            : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        }`}
                        title={isOff ? 'Click to re-activate this date' : 'Click to toggle date off'}
                      >
                        {isOff ? 'OFF' : 'ON'}
                      </button>
                    </div>
                  </td>

                  {/* PURPOSE OF TRAVEL (INLINE EDITABLE) */}
                  <td className="py-2 px-3">
                    <div className="relative group flex items-center">
                      <input
                        type="text"
                        value={row.purpose}
                        disabled={isOff}
                        onChange={(e) =>
                          onUpdateDay?.(index, { ...row, purpose: e.target.value })
                        }
                        className={`w-full px-2 py-1 text-xs rounded transition-all focus:outline-none ${
                          isOff
                            ? 'bg-transparent text-slate-400 line-through cursor-not-allowed'
                            : 'bg-transparent hover:bg-slate-100/70 focus:bg-white text-slate-800 border border-transparent hover:border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                        }`}
                        placeholder={isOff ? 'Non-travel day (Leave / Off)' : 'Enter travel purpose...'}
                      />
                      {!isOff && (
                        <Edit3 className="w-3 h-3 text-slate-400 opacity-0 group-hover:opacity-60 transition-opacity absolute right-2 pointer-events-none" />
                      )}
                    </div>
                  </td>

                  {/* TOTAL KMS TRAVELLED (INLINE EDITABLE) */}
                  <td className="py-2 px-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1 group">
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={row.kms}
                        disabled={isOff}
                        onChange={(e) =>
                          onUpdateDay?.(index, {
                            ...row,
                            kms: Math.max(0, parseFloat(e.target.value) || 0),
                          })
                        }
                        className={`w-18 px-1.5 py-1 text-xs font-mono font-medium text-right rounded transition-all tabular-nums focus:outline-none ${
                          isOff
                            ? 'bg-transparent text-slate-400 line-through cursor-not-allowed'
                            : 'bg-transparent hover:bg-slate-100/70 focus:bg-white text-slate-900 border border-transparent hover:border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500'
                        }`}
                      />
                      <span className="text-[10px] text-slate-400 font-mono">
                        {isOff ? '(0 km)' : 'km'}
                      </span>
                    </div>
                  </td>

                  {/* FUEL BILL DATE */}
                  <td className="py-2 px-3 font-mono text-slate-600">
                    {row.billDate || <span className="text-slate-300">&mdash;</span>}
                  </td>

                  {/* FUEL BILL NUMBER (INLINE EDITABLE WITH SYNC) */}
                  <td className="py-2 px-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <input
                        type="text"
                        value={row.billNumber || ''}
                        disabled={isOff}
                        placeholder={isOff ? '—' : 'Bill #'}
                        onChange={(e) => {
                          const val = e.target.value;
                          const trimmed = val.trim();
                          // Match against claimable real receipts first, falling back to all receipts
                          const matchedReceipt =
                            realReceipts.find((r) => r.invoiceNumber.toLowerCase() === trimmed.toLowerCase()) ||
                            receipts.find((r) => r.invoiceNumber.toLowerCase() === trimmed.toLowerCase());
                          if (matchedReceipt) {
                            onUpdateDay?.(index, {
                              ...row,
                              billNumber: val,
                              billDate: matchedReceipt.dateDisplay,
                              billAmount: matchedReceipt.amount,
                              receiptId: matchedReceipt.id,
                            });
                          } else if (trimmed === '') {
                            onUpdateDay?.(index, {
                              ...row,
                              billNumber: undefined,
                              billDate: undefined,
                              billAmount: undefined,
                              receiptId: undefined,
                            });
                          } else {
                            onUpdateDay?.(index, {
                              ...row,
                              billNumber: val,
                            });
                          }
                        }}
                        className={`w-24 px-1.5 py-1 text-xs font-mono font-medium rounded transition-all focus:outline-none ${
                          isOff
                            ? 'bg-transparent text-slate-400 cursor-not-allowed'
                            : 'bg-transparent hover:bg-slate-100/70 focus:bg-white text-blue-700 border border-transparent hover:border-slate-300 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 placeholder:text-slate-300 placeholder:font-sans'
                        }`}
                      />

                      {row.receiptId && (
                        <button
                          type="button"
                          onClick={() => row.receiptId && onSelectReceipt?.(row.receiptId)}
                          className="p-1 text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded transition-colors cursor-pointer"
                          title="Click to highlight linked receipt slip"
                        >
                          <Receipt className="w-3.5 h-3.5" />
                        </button>
                      )}

                      {receipts.find((r) => r.id === row.receiptId)?.isFixed && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[9.5px] font-mono px-1 py-0.2 bg-amber-100 text-amber-800 rounded border border-amber-200"
                          title="Anchored Actual Bill"
                        >
                          <Lock className="w-2.5 h-2.5 text-amber-700" />
                          <span>Fixed</span>
                        </span>
                      )}
                    </div>
                  </td>

                  {/* AMOUNT CLAIMED */}
                  <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold">
                    {row.billAmount !== undefined ? (
                      <span className="text-emerald-700 font-bold">
                        ₹
                        {row.billAmount.toLocaleString('en-IN', {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    ) : (
                      <span className="text-slate-300 font-mono font-normal">&mdash;</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-mono text-xs font-bold border-t-2 border-slate-300 text-slate-900">
              <td className="py-3 px-3 text-slate-900" colSpan={2}>
                Total of Month ({activeDays.length} Active Days
                {disabledCount > 0 ? `, ${disabledCount} Off` : ''})
              </td>
              <td className="py-3 px-3 text-right tabular-nums text-slate-900 text-sm">
                {totalKms.toLocaleString('en-IN')} km
              </td>
              <td className="py-3 px-3" colSpan={2} />
              <td className="py-3 px-3 text-right tabular-nums text-emerald-800 text-sm">
                ₹
                {totalAmount.toLocaleString('en-IN', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Spreadsheet Quick Instructions */}
      <div className="p-3 border-t border-slate-200 bg-slate-50 text-[11px] text-slate-500 flex flex-wrap items-center justify-between gap-2">
        <span>
          Tip: Click <strong>"Copy for Excel / Sheets"</strong> and paste with <code>Ctrl+V</code> or <code>Cmd+V</code> directly into your spreadsheet.
        </span>
        <span className="font-mono font-medium text-slate-600">
          Mileage Check: {totalKms.toLocaleString('en-IN')} km &divide; {totalFuelLitres.toFixed(2)} L = {mileageKmL} km/L
        </span>
      </div>
    </div>
  );
};
