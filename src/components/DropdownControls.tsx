import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';

export interface DropdownOption {
  value: string;
  label: string;
  description?: string;
}

interface DropdownSelectProps {
  id?: string;
  ariaLabel?: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  searchable?: boolean;
  allowCustom?: boolean;
  customPlaceholder?: string;
  compact?: boolean;
  align?: 'left' | 'center' | 'right';
  className?: string;
}

interface PopoverRect {
  top: number;
  left: number;
  width: number;
  maxHeight: number;
  openUp: boolean;
}

function usePopoverPosition(
  isOpen: boolean,
  triggerRef: React.RefObject<HTMLElement | null>,
  minMenuWidth = 180,
  estimatedHeight = 260
): PopoverRect | null {
  const [rect, setRect] = useState<PopoverRect | null>(null);

  useLayoutEffect(() => {
    if (!isOpen) {
      setRect(null);
      return;
    }

    const update = () => {
      const el = triggerRef.current;
      if (!el) return;
      const box = el.getBoundingClientRect();
      const spaceBelow = window.innerHeight - box.bottom - 12;
      const spaceAbove = box.top - 12;
      const openUp = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
      const width = Math.min(Math.max(box.width, minMenuWidth), window.innerWidth - 16);
      const maxLeft = Math.max(8, window.innerWidth - width - 8);
      const left = Math.max(8, Math.min(box.left, maxLeft));
      const maxHeight = Math.max(160, openUp ? spaceAbove : spaceBelow);

      setRect({
        top: openUp ? box.top - 6 : box.bottom + 6,
        left,
        width,
        maxHeight,
        openUp,
      });
    };

    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [isOpen, triggerRef, minMenuWidth, estimatedHeight]);

  return rect;
}

export function DropdownSelect({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  placeholder = 'Select...',
  searchable = false,
  allowCustom = false,
  customPlaceholder = 'Type custom value...',
  compact = false,
  align = 'left',
  className = '',
}: DropdownSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [customDraft, setCustomDraft] = useState('');
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const position = usePopoverPosition(isOpen, triggerRef, compact ? 140 : 210, 270);

  useEffect(() => {
    if (!isOpen) return;
    setSearch('');
    setCustomDraft('');

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const selectedOption = options.find((opt) => opt.value === value);
  const displayLabel = selectedOption ? selectedOption.label : value || placeholder;

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.description && opt.description.toLowerCase().includes(q))
    );
  }, [options, search]);

  const handleSelect = (val: string) => {
    onChange(val);
    setIsOpen(false);
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customDraft.trim();
    if (!trimmed) return;
    onChange(trimmed);
    setIsOpen(false);
  };

  return (
    <div className={`relative min-w-0 ${className}`}>
      <button
        id={id}
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((v) => !v)}
        className={
          compact
            ? `w-full h-[38px] px-2 flex items-center justify-between gap-1 bg-transparent text-xs text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer overflow-hidden`
            : `w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm flex items-center justify-between gap-2 focus:border-[#0A1238] dark:focus:border-[#FF5E00] focus:outline-none focus:ring-2 focus:ring-[#0A1238]/15 dark:focus:ring-[#FF5E00]/20 transition-all cursor-pointer overflow-hidden`
        }
      >
        <span
          className={`min-w-0 flex-1 truncate ${
            align === 'center' ? 'text-center' : align === 'right' ? 'text-right' : 'text-left'
          } ${
            value
              ? 'text-slate-900 dark:text-slate-100 font-medium'
              : 'text-slate-400 dark:text-slate-500'
          }`}
        >
          {displayLabel}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[#0A1238] dark:text-[#FF5E00]' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && position && (
              <motion.div
                ref={menuRef}
                role="listbox"
                initial={{ opacity: 0, scale: 0.96, y: position.openUp ? 6 : -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: position.openUp ? 6 : -6 }}
                transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                style={{
                  position: 'fixed',
                  top: position.openUp ? undefined : position.top,
                  bottom: position.openUp ? window.innerHeight - position.top : undefined,
                  left: position.left,
                  width: position.width,
                  maxHeight: position.maxHeight,
                  zIndex: 80,
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col"
              >
                {searchable && (
                  <div className="p-2 border-b border-slate-200 dark:border-slate-800">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        autoFocus
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search..."
                        className="w-full h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0A1238] dark:focus:border-[#FF5E00]"
                      />
                    </div>
                  </div>
                )}

                <div className="max-h-56 overflow-y-auto studio-scroll p-1.5 space-y-0.5">
                  {filteredOptions.length === 0 ? (
                    <div className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400 text-center">
                      No matching options
                    </div>
                  ) : (
                    filteredOptions.map((opt) => {
                      const active = opt.value === value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          role="option"
                          aria-selected={active}
                          onClick={() => handleSelect(opt.value)}
                          className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#0A1238] dark:bg-[#FF5E00] text-white'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium truncate">{opt.label}</div>
                            {opt.description && (
                              <div
                                className={`text-[11px] truncate ${
                                  active ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'
                                }`}
                              >
                                {opt.description}
                              </div>
                            )}
                          </div>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })
                  )}
                </div>

                {allowCustom && (
                  <form
                    onSubmit={handleApplyCustom}
                    className="p-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={customDraft}
                      onChange={(e) => setCustomDraft(e.target.value)}
                      placeholder={customPlaceholder}
                      className="min-w-0 flex-1 h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0A1238] dark:focus:border-[#FF5E00]"
                    />
                    <button
                      type="submit"
                      className="h-8 px-2.5 rounded-lg bg-[#0A1238] dark:bg-[#FF5E00] text-white text-xs font-semibold hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
                    >
                      Set
                    </button>
                  </form>
                )}
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatShortInvoiceDate(date: Date): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function parseInvoiceDateString(val: string): Date | null {
  const trimmed = val.trim();
  if (!trimmed) return null;

  // Support DD/MM/YYYY
  const slashMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slashMatch) {
    const day = parseInt(slashMatch[1], 10);
    const monthIdx = parseInt(slashMatch[2], 10) - 1;
    let year = parseInt(slashMatch[3], 10);
    if (year < 100) year += 2000;
    const d = new Date(year, monthIdx, day);
    if (
      !Number.isNaN(d.getTime()) &&
      d.getFullYear() === year &&
      d.getMonth() === monthIdx &&
      d.getDate() === day
    ) {
      return d;
    }
  }

  // Fallback for D-MMM-YY
  const parts = trimmed.split(/[-\s/]+/);
  if (parts.length === 3) {
    const day = parseInt(parts[0], 10);
    const monthIdx = SHORT_MONTHS.findIndex(
      (m) => m.toLowerCase() === parts[1].slice(0, 3).toLowerCase()
    );
    let year = parseInt(parts[2], 10);
    if (!Number.isNaN(day) && monthIdx >= 0 && !Number.isNaN(year)) {
      if (year < 100) year += 2000;
      const d = new Date(year, monthIdx, day);
      if (
        !Number.isNaN(d.getTime()) &&
        d.getFullYear() === year &&
        d.getMonth() === monthIdx &&
        d.getDate() === day
      ) {
        return d;
      }
    }
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

interface DatePickerDropdownProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function DatePickerDropdown({
  id,
  value,
  onChange,
  placeholder = 'Select date...',
}: DatePickerDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const parsedValue = useMemo(() => parseInvoiceDateString(value), [value]);
  const [viewYear, setViewYear] = useState<number>(() =>
    (parsedValue || new Date()).getFullYear()
  );
  const [viewMonth, setViewMonth] = useState<number>(() =>
    (parsedValue || new Date()).getMonth()
  );

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const position = usePopoverPosition(isOpen, triggerRef, 288, 330);

  useEffect(() => {
    if (!isOpen) return;
    const base = parseInvoiceDateString(value) || new Date();
    setViewYear(base.getFullYear());
    setViewMonth(base.getMonth());

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setIsOpen(false);
    };

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, value]);

  const daysGrid = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (number | null)[] = [];
    for (let i = 0; i < firstDay; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);
    return cells;
  }, [viewYear, viewMonth]);

  const stepMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const today = new Date();
  const isSameDay = (d1: Date | null, dayNum: number) =>
    Boolean(
      d1 &&
        d1.getFullYear() === viewYear &&
        d1.getMonth() === viewMonth &&
        d1.getDate() === dayNum
    );

  return (
    <div className="relative min-w-0">
      <button
        id={id}
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((v) => !v)}
        className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm flex items-center justify-between gap-2 focus:border-[#0A1238] dark:focus:border-[#FF5E00] focus:outline-none focus:ring-2 focus:ring-[#0A1238]/15 dark:focus:ring-[#FF5E00]/20 transition-all cursor-pointer overflow-hidden"
      >
        <span className="flex items-center gap-2 min-w-0 flex-1">
          <Calendar className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" />
          <span
            className={`truncate ${
              value
                ? 'text-slate-900 dark:text-slate-100 font-medium font-mono-tabular'
                : 'text-slate-400 dark:text-slate-500'
            }`}
          >
            {value || placeholder}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-[#0A1238] dark:text-[#FF5E00]' : ''
          }`}
        />
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {isOpen && position && (
              <motion.div
                ref={menuRef}
                role="dialog"
                aria-label="Choose date"
                initial={{ opacity: 0, scale: 0.96, y: position.openUp ? 6 : -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: position.openUp ? 6 : -6 }}
                transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                style={{
                  position: 'fixed',
                  top: position.openUp ? undefined : position.top,
                  bottom: position.openUp ? window.innerHeight - position.top : undefined,
                  left: position.left,
                  width: Math.min(288, window.innerWidth - 16),
                  maxHeight: position.maxHeight,
                  zIndex: 80,
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-2xl p-3 space-y-3 overflow-y-auto"
              >
                {/* Calendar Header */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => stepMonth(-1)}
                    aria-label="Previous month"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {FULL_MONTHS[viewMonth]} {viewYear}
                  </div>
                  <button
                    type="button"
                    onClick={() => stepMonth(1)}
                    aria-label="Next month"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Weekday Headers */}
                <div className="grid grid-cols-7 text-center text-[11px] font-medium text-slate-400 dark:text-slate-500">
                  {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                    <div key={d} className="py-1">
                      {d}
                    </div>
                  ))}
                </div>

                {/* Symmetrical Day Grid */}
                <div className="grid grid-cols-7 gap-1">
                  {daysGrid.map((dayNum, idx) => {
                    if (dayNum === null) {
                      return <div key={`empty-${idx}`} className="h-8" />;
                    }
                    const selected = isSameDay(parsedValue, dayNum);
                    const isToday = isSameDay(today, dayNum);

                    return (
                      <button
                        key={dayNum}
                        type="button"
                        onClick={() => {
                          const chosen = new Date(viewYear, viewMonth, dayNum);
                          onChange(formatShortInvoiceDate(chosen));
                          setIsOpen(false);
                        }}
                        className={`h-8 rounded-lg text-xs font-medium font-mono-tabular transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#0A1238] dark:bg-[#FF5E00] text-white font-semibold'
                            : isToday
                              ? 'border border-[#FF5E00]/70 text-[#FF5E00] hover:bg-[#FF5E00]/10'
                              : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {dayNum}
                      </button>
                    );
                  })}
                </div>

                {/* Footer Quick Controls */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onChange(formatShortInvoiceDate(new Date()));
                      setIsOpen(false);
                    }}
                    className="px-2.5 py-1.5 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                  >
                    Today
                  </button>
                  {value && (
                    <button
                      type="button"
                      onClick={() => {
                        onChange('');
                        setIsOpen(false);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                      Clear
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
