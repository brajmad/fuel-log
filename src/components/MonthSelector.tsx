import React, { useState, useRef, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  MONTH_NAMES,
  SHORT_MONTH_NAMES,
  parseMonthYear,
  formatMonthYear,
  getPreviousMonthInfo,
  getNextMonthInfo,
} from '../utils/calendarEngine';

interface MonthSelectorProps {
  currentMonthYear: string;
  onMonthChange: (newMonthYear: string) => void;
  variant?: 'compact' | 'card' | 'bar';
  className?: string;
}

export const MonthSelector: React.FC<MonthSelectorProps> = ({
  currentMonthYear,
  onMonthChange,
  variant = 'compact',
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const monthInfo = parseMonthYear(currentMonthYear || 'September 2026');
  const [browsingYear, setBrowsingYear] = useState(monthInfo.year);

  // Sync browsing year when prop changes
  useEffect(() => {
    setBrowsingYear(monthInfo.year);
  }, [monthInfo.year]);

  // Click outside listener to close popover
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handlePrevMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    const prev = getPreviousMonthInfo(monthInfo);
    onMonthChange(prev.monthYear);
  };

  const handleNextMonth = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = getNextMonthInfo(monthInfo);
    onMonthChange(next.monthYear);
  };

  const handleSelectMonth = (monthIdx: number) => {
    const newMonthYear = formatMonthYear(browsingYear, monthIdx);
    onMonthChange(newMonthYear);
    setIsOpen(false);
  };

  const handleSelectQuick = (label: string) => {
    const now = new Date();
    if (label === 'current') {
      onMonthChange(formatMonthYear(now.getFullYear(), now.getMonth()));
    } else if (label === 'last') {
      const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      onMonthChange(formatMonthYear(prev.getFullYear(), prev.getMonth()));
    } else if (label === 'sep2026') {
      onMonthChange('September 2026');
    } else if (label === 'oct2026') {
      onMonthChange('October 2026');
    }
    setIsOpen(false);
  };

  // Card Variant for Left Parameters Sidebar
  if (variant === 'card') {
    return (
      <div className={`p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2.5 ${className}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-slate-700">
            <CalendarIcon className="w-3.5 h-3.5 text-blue-600" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 font-mono">
              Audit Month
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-200 transition-colors cursor-pointer"
              title="Previous Month"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleNextMonth}
              className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-200 transition-colors cursor-pointer"
              title="Next Month"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative" ref={containerRef}>
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="w-full flex items-center justify-between px-3 py-2 bg-white border border-slate-300 rounded-lg text-slate-900 font-semibold text-xs hover:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all cursor-pointer shadow-2xs"
          >
            <div className="flex items-center gap-2">
              <span className="font-mono text-blue-700 text-sm font-bold">
                {monthInfo.monthName}
              </span>
              <span className="font-mono text-slate-500 font-normal">
                {monthInfo.year}
              </span>
            </div>
            <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
              {monthInfo.daysInMonth} Days
            </span>
          </button>

          {isOpen && renderPopover()}
        </div>

        {/* Quick Month Pills */}
        <div className="flex items-center gap-1 pt-1 overflow-x-auto text-[10px]">
          <button
            type="button"
            onClick={() => handleSelectQuick('sep2026')}
            className={`px-2 py-0.5 rounded border transition-colors whitespace-nowrap cursor-pointer ${
              monthInfo.monthYear === 'September 2026'
                ? 'bg-blue-600 text-white border-blue-600 font-medium'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Sep 2026
          </button>
          <button
            type="button"
            onClick={() => handleSelectQuick('oct2026')}
            className={`px-2 py-0.5 rounded border transition-colors whitespace-nowrap cursor-pointer ${
              monthInfo.monthYear === 'October 2026'
                ? 'bg-blue-600 text-white border-blue-600 font-medium'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
            }`}
          >
            Oct 2026
          </button>
          <button
            type="button"
            onClick={() => handleSelectQuick('current')}
            className="px-2 py-0.5 rounded border bg-white text-slate-600 border-slate-200 hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
          >
            Current Month
          </button>
        </div>
      </div>
    );
  }

  // Compact / Bar Variant for Header & Top KPI Bar
  return (
    <div className={`relative inline-flex items-center ${className}`} ref={containerRef}>
      <div className="inline-flex items-center bg-white border border-slate-300 rounded-lg shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={handlePrevMonth}
          className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors border-r border-slate-200 cursor-pointer"
          title="Switch to Previous Month"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer select-none"
          title="Click to select compilation month and year"
        >
          <CalendarIcon className="w-3.5 h-3.5 text-blue-600" />
          <span className="font-mono text-slate-900 font-bold">{monthInfo.monthName}</span>
          <span className="font-mono text-slate-600 font-medium">{monthInfo.year}</span>
        </button>

        <button
          type="button"
          onClick={handleNextMonth}
          className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors border-l border-slate-200 cursor-pointer"
          title="Switch to Next Month"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {isOpen && renderPopover()}
    </div>
  );

  function renderPopover() {
    return (
      <div className="absolute top-full left-0 mt-1.5 z-50 w-72 bg-white rounded-xl border border-slate-300 shadow-xl p-3 text-xs animate-in fade-in zoom-in-95 duration-100">
        {/* Year Navigation Bar */}
        <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
          <button
            type="button"
            onClick={() => setBrowsingYear((y) => y - 1)}
            className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
            title="Previous Year"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>

          <span className="font-mono font-bold text-slate-900 text-sm">
            {browsingYear}
          </span>

          <button
            type="button"
            onClick={() => setBrowsingYear((y) => y + 1)}
            className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
            title="Next Year"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 12 Months Grid */}
        <div className="grid grid-cols-3 gap-1.5">
          {SHORT_MONTH_NAMES.map((sMonth, idx) => {
            const isSelected =
              monthInfo.year === browsingYear && monthInfo.monthIndex === idx;
            return (
              <button
                key={sMonth}
                type="button"
                onClick={() => handleSelectMonth(idx)}
                className={`py-1.5 px-2 rounded-lg text-center font-mono text-xs transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white font-bold shadow-xs'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100 font-medium'
                }`}
              >
                {sMonth}
              </button>
            );
          })}
        </div>

        {/* Quick Shortcuts */}
        <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
          <button
            type="button"
            onClick={() => handleSelectQuick('current')}
            className="text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
          >
            Current Month
          </button>
          <button
            type="button"
            onClick={() => handleSelectQuick('sep2026')}
            className="text-slate-600 hover:text-slate-900 font-medium cursor-pointer"
          >
            Sep 2026 (Preset)
          </button>
        </div>
      </div>
    );
  }
};
