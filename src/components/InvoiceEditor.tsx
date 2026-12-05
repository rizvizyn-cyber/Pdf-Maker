import React, { useMemo, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  MessageCircle,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  ClientDetails,
  QuotationDocument,
  QuotationLineItem,
  QuotationMeta,
  SavedClientPreset,
  SellerProfile,
} from '../types/invoice';
import {
  calculateQuotation,
  formatSlashDate,
  incrementQuotationNumber,
} from '../utils/invoiceStorage';
import { formatAmountInWordsAed, formatCurrency } from '../utils/numberToWords';
import { DatePickerDropdown, DropdownOption, DropdownSelect } from './DropdownControls';
import { DrawerSection } from './SavedDrawer';

export type WizardStep = 1 | 2 | 3 | 4;

interface InvoiceEditorProps {
  step: WizardStep;
  direction: 1 | -1;
  onGoToStep: (nextStep: WizardStep) => void;
  invoice: QuotationDocument;
  onChangeInvoice: (updater: (prev: QuotationDocument) => QuotationDocument) => void;
  autoDailyDate: boolean;
  onToggleAutoDailyDate: (enabled: boolean) => void;
  autoIncrement: boolean;
  onToggleAutoIncrement: (enabled: boolean) => void;
  savedClients: SavedClientPreset[];
  onSaveClientPreset: (client: ClientDetails) => void;
  onOpenDrawer: (section: DrawerSection) => void;
  onSaveCurrentQuotation: () => void;
  onCreateNewQuotation: () => void;
  onLoadSampleQuotation: () => void;
  onAutoSaveCompanyDefaults: (seller: SellerProfile) => void;
  onSaveCompanyDefaults: (seller: SellerProfile) => void;
  onResetCompanyDefaults: () => void;
  onDownloadPdf: () => void;
  onShareWhatsApp: () => void;
  onPrintPdf: () => void;
  isExporting: boolean;
  isSharingWhatsApp: boolean;
  activeUserName: string;
  onOpenAccountModal: () => void;
}

const STEP_META: { step: WizardStep; num: string; label: string }[] = [
  { step: 1, num: '01', label: 'Quotation' },
  { step: 2, num: '02', label: 'Client' },
  { step: 3, num: '03', label: 'Items' },
  { step: 4, num: '04', label: 'Company' },
];

const DOCUMENT_TITLE_OPTIONS: DropdownOption[] = [
  { value: 'QUOTATION', label: 'QUOTATION' },
  { value: 'PROFORMA INVOICE', label: 'PROFORMA INVOICE' },
  { value: 'PRICE ESTIMATE', label: 'PRICE ESTIMATE' },
  { value: 'TAX QUOTATION', label: 'TAX QUOTATION' },
];

const UNIT_OPTIONS: DropdownOption[] = [
  { value: 'PCS', label: 'PCS' },
  { value: 'NOS', label: 'NOS' },
  { value: 'MTR', label: 'MTR' },
  { value: 'FT', label: 'FT' },
  { value: 'SQM', label: 'SQM' },
  { value: 'KG', label: 'KG' },
  { value: 'TON', label: 'TON' },
  { value: 'BOX', label: 'BOX' },
  { value: 'SET', label: 'SET' },
  { value: 'ROLL', label: 'ROLL' },
  { value: 'LOT', label: 'LOT' },
];

const VAT_OPTIONS: DropdownOption[] = [
  { value: '5', label: '5.00 %' },
  { value: '0', label: '0.00 %' },
];

const inputClass =
  'w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors min-w-0';

const labelClass =
  'block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5 truncate';

const cellInputClass =
  'w-full h-[46px] bg-transparent px-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none min-w-0';

const cellTextareaClass =
  'w-full bg-transparent px-2 py-1.5 text-xs leading-snug text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none resize-none min-w-0 block';

export function InvoiceEditor({
  step,
  direction,
  onGoToStep,
  invoice,
  onChangeInvoice,
  autoDailyDate,
  onToggleAutoDailyDate,
  autoIncrement,
  onToggleAutoIncrement,
  savedClients,
  onSaveClientPreset,
  onOpenDrawer,
  onSaveCurrentQuotation,
  onCreateNewQuotation,
  onLoadSampleQuotation,
  onAutoSaveCompanyDefaults,
  onSaveCompanyDefaults,
  onResetCompanyDefaults,
  onDownloadPdf,
  onShareWhatsApp,
  onPrintPdf,
  isExporting,
  isSharingWhatsApp,
  activeUserName,
  onOpenAccountModal,
}: InvoiceEditorProps) {
  const descriptionInputRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});

  const { lines, totals } = useMemo(
    () =>
      calculateQuotation(
        invoice.items,
        invoice.meta.discount,
        invoice.meta.vatPercent,
        invoice.meta.deliveryCharges
      ),
    [invoice.items, invoice.meta.discount, invoice.meta.vatPercent, invoice.meta.deliveryCharges]
  );

  const clientPresetOptions: DropdownOption[] = useMemo(
    () =>
      savedClients.map((preset) => ({
        value: preset.id,
        label: preset.client.name,
        description: preset.client.address || 'Saved client',
      })),
    [savedClients]
  );

  const selectedClientPresetId = useMemo(() => {
    const match = savedClients.find(
      (c) => c.client.name.trim().toLowerCase() === invoice.client.name.trim().toLowerCase()
    );
    return match ? match.id : '';
  }, [savedClients, invoice.client.name]);

  const updateClient = (field: keyof ClientDetails, value: string) => {
    onChangeInvoice((prev) => ({
      ...prev,
      client: { ...prev.client, [field]: value },
    }));
  };

  const updateMeta = <K extends keyof QuotationMeta>(field: K, value: QuotationMeta[K]) => {
    onChangeInvoice((prev) => ({
      ...prev,
      meta: { ...prev.meta, [field]: value },
    }));
  };

  const updateSeller = <K extends keyof SellerProfile>(field: K, value: SellerProfile[K]) => {
    onChangeInvoice((prev) => {
      const nextSeller = { ...prev.seller, [field]: value };
      onAutoSaveCompanyDefaults(nextSeller);
      return {
        ...prev,
        seller: nextSeller,
      };
    });
  };

  const updateItem = (id: string, patch: Partial<QuotationLineItem>) => {
    onChangeInvoice((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const addItem = (focusNew = false) => {
    const newId = `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem: QuotationLineItem = {
      id: newId,
      description: '',
      specification: '',
      unit: invoice.items[invoice.items.length - 1]?.unit || 'PCS',
      quantity: 1,
      rate: 0,
    };
    onChangeInvoice((prev) => ({
      ...prev,
      items: [...prev.items, newItem],
    }));

    if (focusNew) {
      window.setTimeout(() => {
        descriptionInputRefs.current[newId]?.focus();
      }, 45);
    }
  };

  const duplicateItem = (item: QuotationLineItem) => {
    const copy: QuotationLineItem = {
      ...item,
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    onChangeInvoice((prev) => {
      const idx = prev.items.findIndex((i) => i.id === item.id);
      const next = [...prev.items];
      next.splice(idx + 1, 0, copy);
      return { ...prev, items: next };
    });
  };

  const removeItem = (id: string) => {
    onChangeInvoice((prev) => {
      if (prev.items.length <= 1) return prev;
      return {
        ...prev,
        items: prev.items.filter((i) => i.id !== id),
      };
    });
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        const maxDim = 380;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          updateSeller('customLogoDataUrl', rawDataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        try {
          updateSeller('customLogoDataUrl', canvas.toDataURL('image/png'));
        } catch {
          updateSeller('customLogoDataUrl', rawDataUrl);
        }
      };
      img.onerror = () => updateSeller('customLogoDataUrl', rawDataUrl);
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleApplyClientId = (presetId: string) => {
    const found = savedClients.find((c) => c.id === presetId);
    if (found) {
      onChangeInvoice((prev) => ({
        ...prev,
        client: { ...found.client },
      }));
    }
  };

  const nextPreviewNumber = incrementQuotationNumber(invoice.meta.quotationNo || '25');

  return (
    <div className="flex flex-col h-full w-full min-w-0 overflow-hidden bg-white dark:bg-slate-900 lg:border-r border-slate-200 dark:border-slate-800">
      {/* Workbench Quick Actions & Symmetrical 4-Step Progress Bar */}
      <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 space-y-2.5 shrink-0 min-w-0">
        {/* Top Quick Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={onCreateNewQuotation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              New
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={onSaveCurrentQuotation}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Save
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => onOpenDrawer('quotations')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderOpen className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              History
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={() => onGoToStep(4)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                step === 4
                  ? 'border-blue-600/50 bg-blue-600/10 text-blue-600 dark:text-blue-400'
                  : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
              Company
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={onOpenAccountModal}
              title={`Active Account: ${activeUserName} (Switch / Manage)`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[130px]"
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">{activeUserName}</span>
            </motion.button>
            <button
              type="button"
              onClick={onLoadSampleQuotation}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Sample
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-xs font-mono-tabular text-slate-500 dark:text-slate-400 min-w-0">
            <span className="truncate max-w-[90px]">#{invoice.meta.quotationNo || 'Draft'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-slate-900 dark:text-slate-100 shrink-0">
              AED {formatCurrency(totals.grandTotal)}
            </span>
          </div>
        </div>

        {/* Equal-Width 4-Step Guided Progress Bar */}
        <div
          className="grid grid-cols-4 gap-1.5 w-full min-w-0"
          role="tablist"
          aria-label="Quotation Wizard Steps"
        >
          {STEP_META.map((item) => {
            const isActive = step === item.step;
            const isCompleted = step > item.step;
            return (
              <button
                key={item.step}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onGoToStep(item.step)}
                className={`w-full min-w-0 px-1.5 sm:px-2 py-2 rounded-lg border text-left flex items-center justify-center sm:justify-start gap-1.5 transition-colors cursor-pointer overflow-hidden ${
                  isActive
                    ? 'border-blue-600 dark:border-blue-500 bg-blue-600 text-white shadow-xs'
                    : isCompleted
                      ? 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-slate-400 dark:hover:border-slate-600'
                      : 'border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                }`}
              >
                <span
                  className={`hidden sm:flex w-5 h-5 rounded-md text-[10px] font-bold font-mono-tabular items-center justify-center shrink-0 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : isCompleted
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {isCompleted ? <Check className="w-3 h-3" /> : item.num}
                </span>
                <span className="text-[11px] sm:text-xs font-semibold truncate min-w-0">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Step Content with Directional Slide Animation */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden studio-scroll p-4 sm:p-6 min-w-0">
        <AnimatePresence mode="wait" custom={direction}>
          {step === 1 && (
            <motion.div
              key="wizard-step-1"
              custom={direction}
              initial={{ opacity: 0, x: direction * 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -16 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-5 min-w-0"
            >
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                  Step 1 · Quotation Details &amp; Pricing Rules
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Quotation numbers advance automatically after each PDF download or new quotation.
                </p>
              </div>

              {/* Symmetrical 2-Column Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                <div className="min-w-0">
                  <label className={labelClass} htmlFor="qt-no">
                    Quotation No.
                  </label>
                  <div className="flex gap-1.5 min-w-0">
                    <input
                      id="qt-no"
                      type="text"
                      value={invoice.meta.quotationNo}
                      onChange={(e) => updateMeta('quotationNo', e.target.value)}
                      placeholder="25"
                      className={`${inputClass} font-mono-tabular flex-1`}
                    />
                    <motion.button
                      whileTap={{ scale: 0.95 }}
                      type="button"
                      title="Increment quotation number"
                      onClick={() =>
                        updateMeta(
                          'quotationNo',
                          incrementQuotationNumber(invoice.meta.quotationNo)
                        )
                      }
                      className="min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      +1
                    </motion.button>
                  </div>
                </div>

                <div className="min-w-0">
                  <label className={labelClass} htmlFor="qt-date-picker">
                    Date {autoDailyDate ? '(Auto Daily)' : '(Custom)'}
                  </label>
                  <DatePickerDropdown
                    id="qt-date-picker"
                    value={invoice.meta.date}
                    onChange={(val) => {
                      updateMeta('date', val);
                      const todayStr = formatSlashDate(new Date());
                      if (val === todayStr) {
                        if (!autoDailyDate) onToggleAutoDailyDate(true);
                      } else if (autoDailyDate) {
                        onToggleAutoDailyDate(false);
                      }
                    }}
                    placeholder="DD/MM/YYYY"
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass} htmlFor="qt-doc-title">
                    Document Banner Title
                  </label>
                  <DropdownSelect
                    id="qt-doc-title"
                    value={invoice.seller.documentTitle}
                    options={DOCUMENT_TITLE_OPTIONS}
                    onChange={(val) => updateSeller('documentTitle', val.toUpperCase())}
                    placeholder="QUOTATION"
                    allowCustom
                    customPlaceholder="Type custom title..."
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass} htmlFor="qt-vat-select">
                    VAT Percentage
                  </label>
                  <DropdownSelect
                    id="qt-vat-select"
                    value={String(invoice.meta.vatPercent)}
                    options={VAT_OPTIONS}
                    onChange={(val) => updateMeta('vatPercent', parseFloat(val) || 0)}
                    placeholder="5.00 %"
                    allowCustom
                    customPlaceholder="Type VAT %..."
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass} htmlFor="qt-discount">
                    Discount (AED)
                  </label>
                  <input
                    id="qt-discount"
                    type="number"
                    min="0"
                    step="any"
                    value={invoice.meta.discount === 0 ? '' : invoice.meta.discount}
                    onChange={(e) => {
                      const parsed = parseFloat(e.target.value);
                      updateMeta('discount', Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
                    }}
                    placeholder="0.00"
                    className={`${inputClass} font-mono-tabular`}
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass} htmlFor="qt-delivery">
                    Delivery Charges (AED)
                  </label>
                  <input
                    id="qt-delivery"
                    type="number"
                    min="0"
                    step="any"
                    value={invoice.meta.deliveryCharges === 0 ? '' : invoice.meta.deliveryCharges}
                    onChange={(e) => {
                      const parsed = parseFloat(e.target.value);
                      updateMeta(
                        'deliveryCharges',
                        Number.isFinite(parsed) ? Math.max(0, parsed) : 0
                      );
                    }}
                    placeholder="0.00"
                    className={`${inputClass} font-mono-tabular`}
                  />
                </div>
              </div>

              {/* Daily Date & Number Automation Rules */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 divide-y divide-slate-200 dark:divide-slate-800 min-w-0">
                <div className="p-4 flex items-center justify-between gap-4 min-w-0">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Auto-Update Daily Date ({formatSlashDate(new Date())})
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {autoDailyDate
                        ? 'Always stays synced to today’s date automatically each day.'
                        : 'Manual date active — select Today or turn on to auto-sync daily.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Auto-update daily date"
                    aria-checked={autoDailyDate}
                    onClick={() => onToggleAutoDailyDate(!autoDailyDate)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      autoDailyDate ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        autoDailyDate ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div className="p-4 flex items-center justify-between gap-4 min-w-0">
                  <div className="min-w-0 space-y-0.5">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Auto-Increment Quotation No. on PDF Export
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {autoIncrement
                        ? `Saves #${invoice.meta.quotationNo || '25'} to History and advances to #${nextPreviewNumber} after download.`
                        : 'Off — keeps the current quotation number unchanged after downloading.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-label="Auto-increment quotation number"
                    aria-checked={autoIncrement}
                    onClick={() => onToggleAutoIncrement(!autoIncrement)}
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      autoIncrement ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        autoIncrement ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="wizard-step-2"
              custom={direction}
              initial={{ opacity: 0, x: direction * 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -16 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-5 min-w-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                    Step 2 · Client Information
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Pick a saved client from the dropdown or enter client details manually.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={() => onOpenDrawer('clients')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Users className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                    Clients ({savedClients.length})
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={() => onSaveClientPreset(invoice.client)}
                    disabled={!invoice.client.name.trim()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-600/40 dark:border-blue-500/40 bg-blue-600/10 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-400 hover:bg-blue-600/20 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Save Preset
                  </motion.button>
                </div>
              </div>

              {/* Searchable Saved Client Dropdown */}
              <div className="min-w-0">
                <label className={labelClass} htmlFor="saved-client-dropdown">
                  Quick-Fill Saved Client
                </label>
                <DropdownSelect
                  id="saved-client-dropdown"
                  value={selectedClientPresetId}
                  options={clientPresetOptions}
                  onChange={handleApplyClientId}
                  placeholder="Search and select a saved client..."
                  searchable
                />
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800" />

              {/* Symmetrical Client Form */}
              <div className="space-y-4 min-w-0">
                <div className="min-w-0">
                  <label className={labelClass} htmlFor="client-name">
                    Client Name (leave blank to show &ldquo;-&rdquo;)
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    value={invoice.client.name}
                    onChange={(e) => updateClient('name', e.target.value)}
                    placeholder="-"
                    className={inputClass}
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass} htmlFor="client-address">
                    Client Address (leave blank to show &ldquo;-&rdquo;)
                  </label>
                  <textarea
                    id="client-address"
                    rows={3}
                    value={invoice.client.address}
                    onChange={(e) => updateClient('address', e.target.value)}
                    placeholder="-"
                    className={`${inputClass} py-2`}
                  />
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="wizard-step-3"
              custom={direction}
              initial={{ opacity: 0, x: direction * 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -16 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-5 min-w-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 min-w-0">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                    Step 3 · Quotation Line Items
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Enter multiline description &amp; size specs, pick Unit from dropdown, and set Qty/Rate.
                  </p>
                </div>
                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => addItem(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Row
                </motion.button>
              </div>

              {/* Desktop/Tablet Inline Spreadsheet Table (100% Container-Fitted, Zero Horizontal Overflow) */}
              <div className="hidden sm:block rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden w-full min-w-0">
                <table className="w-full border-collapse text-left table-fixed">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      <th className="w-[26px] py-2.5 px-1 text-center border-r border-slate-200 dark:border-slate-800">
                        #
                      </th>
                      <th className="py-2.5 px-2 border-r border-slate-200 dark:border-slate-800">
                        Description
                      </th>
                      <th className="w-[20%] py-2.5 px-2 border-r border-slate-200 dark:border-slate-800">
                        Size / Spec
                      </th>
                      <th className="w-[60px] py-2.5 px-1 text-center border-r border-slate-200 dark:border-slate-800">
                        Unit
                      </th>
                      <th className="w-[52px] py-2.5 px-1 text-right border-r border-slate-200 dark:border-slate-800">
                        Qty
                      </th>
                      <th className="w-[54px] py-2.5 px-1 text-right border-r border-slate-200 dark:border-slate-800">
                        Rate
                      </th>
                      <th className="w-[68px] py-2.5 px-1.5 text-right border-r border-slate-200 dark:border-slate-800">
                        Total
                      </th>
                      <th className="w-[44px] py-2.5 px-1 text-center">Act</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    <AnimatePresence initial={false}>
                      {lines.map((item, idx) => (
                        <motion.tr
                          key={item.id}
                          initial={{ opacity: 0, y: -6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -12 }}
                          transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                          className="group hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors align-middle"
                        >
                          <td className="px-1 py-1 text-center text-xs font-medium text-slate-400 dark:text-slate-500 font-mono-tabular border-r border-slate-200 dark:border-slate-800">
                            {idx + 1}
                          </td>

                          <td className="p-0 border-r border-slate-200 dark:border-slate-800 focus-within:bg-blue-50/40 dark:focus-within:bg-blue-950/30 focus-within:ring-1 focus-within:ring-inset focus-within:ring-blue-500">
                            <textarea
                              ref={(el) => {
                                descriptionInputRefs.current[item.id] = el;
                              }}
                              rows={2}
                              value={item.description}
                              onChange={(e) => updateItem(item.id, { description: e.target.value })}
                              placeholder="WOOD 40mm x 80mm"
                              aria-label={`Item ${idx + 1} description`}
                              className={`${cellTextareaClass} font-medium`}
                            />
                          </td>

                          <td className="p-0 border-r border-slate-200 dark:border-slate-800 focus-within:bg-blue-50/40 dark:focus-within:bg-blue-950/30 focus-within:ring-1 focus-within:ring-inset focus-within:ring-blue-500">
                            <textarea
                              rows={2}
                              value={item.specification}
                              onChange={(e) =>
                                updateItem(item.id, { specification: e.target.value })
                              }
                              placeholder="40mm x 80mm"
                              aria-label={`Item ${idx + 1} specification`}
                              className={cellTextareaClass}
                            />
                          </td>

                          <td className="p-0 border-r border-slate-200 dark:border-slate-800 focus-within:bg-blue-50/40 dark:focus-within:bg-blue-950/30">
                            <DropdownSelect
                              ariaLabel={`Item ${idx + 1} unit`}
                              value={item.unit}
                              options={UNIT_OPTIONS}
                              onChange={(val) => updateItem(item.id, { unit: val.toUpperCase() })}
                              compact
                              align="center"
                              allowCustom
                              customPlaceholder="Unit..."
                            />
                          </td>

                          <td className="p-0 border-r border-slate-200 dark:border-slate-800 focus-within:bg-blue-50/40 dark:focus-within:bg-blue-950/30 focus-within:ring-1 focus-within:ring-inset focus-within:ring-blue-500">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={item.quantity === 0 ? '' : item.quantity}
                              onChange={(e) => {
                                const parsed = parseFloat(e.target.value);
                                updateItem(item.id, {
                                  quantity: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
                                });
                              }}
                              placeholder="0"
                              aria-label={`Item ${idx + 1} quantity`}
                              className={`${cellInputClass} px-1.5 text-right font-mono-tabular`}
                            />
                          </td>

                          <td className="p-0 border-r border-slate-200 dark:border-slate-800 focus-within:bg-blue-50/40 dark:focus-within:bg-blue-950/30 focus-within:ring-1 focus-within:ring-inset focus-within:ring-blue-500">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={item.rate === 0 ? '' : item.rate}
                              onChange={(e) => {
                                const parsed = parseFloat(e.target.value);
                                updateItem(item.id, {
                                  rate: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
                                });
                              }}
                              placeholder="0.00"
                              aria-label={`Item ${idx + 1} rate`}
                              className={`${cellInputClass} px-1.5 text-right font-mono-tabular`}
                            />
                          </td>

                          <td className="px-1.5 py-1 text-right text-xs font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 truncate">
                            {formatCurrency(item.total)}
                          </td>

                          <td className="px-0.5 py-1">
                            <div className="flex items-center justify-center">
                              <button
                                type="button"
                                onClick={() => duplicateItem(item)}
                                title="Duplicate row"
                                className="p-1 rounded text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
                              >
                                <Copy className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeItem(item.id)}
                                disabled={invoice.items.length <= 1}
                                title="Delete row"
                                className="p-1 rounded text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/50 hover:text-red-600 dark:hover:text-red-400 disabled:opacity-25 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </td>
                        </motion.tr>
                      ))}
                    </AnimatePresence>
                  </tbody>
                </table>

                <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-3 py-2 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => addItem(true)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Insert another line item
                  </button>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                    {lines.length} {lines.length === 1 ? 'row' : 'rows'}
                  </span>
                </div>
              </div>

              {/* Mobile Symmetrical Line-Item Cards */}
              <div className="sm:hidden space-y-3">
                {lines.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-3.5 space-y-3 min-w-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 font-mono-tabular">
                        S.No #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => duplicateItem(item)}
                          className="p-1.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          disabled={invoice.items.length <= 1}
                          className="p-1.5 rounded text-slate-400 hover:text-red-500 disabled:opacity-30"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="min-w-0">
                      <label className={labelClass}>Description</label>
                      <textarea
                        rows={2}
                        value={item.description}
                        onChange={(e) => updateItem(item.id, { description: e.target.value })}
                        placeholder="WOOD 40mm x 80mm"
                        className={`${inputClass} py-2`}
                      />
                    </div>

                    <div className="min-w-0">
                      <label className={labelClass}>Size / Specification</label>
                      <textarea
                        rows={2}
                        value={item.specification}
                        onChange={(e) => updateItem(item.id, { specification: e.target.value })}
                        placeholder="40mm x 80mm / Length: 4 Meter"
                        className={`${inputClass} py-2`}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="min-w-0">
                        <label className={labelClass}>Unit</label>
                        <DropdownSelect
                          value={item.unit}
                          options={UNIT_OPTIONS}
                          onChange={(val) => updateItem(item.id, { unit: val.toUpperCase() })}
                          allowCustom
                        />
                      </div>
                      <div className="min-w-0">
                        <label className={labelClass}>Qty</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={item.quantity === 0 ? '' : item.quantity}
                          onChange={(e) => {
                            const parsed = parseFloat(e.target.value);
                            updateItem(item.id, {
                              quantity: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
                            });
                          }}
                          placeholder="0"
                          className={`${inputClass} font-mono-tabular`}
                        />
                      </div>
                      <div className="min-w-0 col-span-2">
                        <label className={labelClass}>Rate (AED)</label>
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={item.rate === 0 ? '' : item.rate}
                          onChange={(e) => {
                            const parsed = parseFloat(e.target.value);
                            updateItem(item.id, {
                              rate: Number.isFinite(parsed) ? Math.max(0, parsed) : 0,
                            });
                          }}
                          placeholder="0.00"
                          className={`${inputClass} font-mono-tabular`}
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Line Total</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular">
                        AED {formatCurrency(item.total)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Symmetrical Financial Summary Card with Quick Discount & Delivery Inputs */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-3 min-w-0">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="min-w-0">
                    <label className={labelClass} htmlFor="step3-discount">
                      Discount (AED)
                    </label>
                    <input
                      id="step3-discount"
                      type="number"
                      min="0"
                      step="any"
                      value={invoice.meta.discount === 0 ? '' : invoice.meta.discount}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        updateMeta('discount', Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
                      }}
                      placeholder="0.00"
                      className={`${inputClass} font-mono-tabular`}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className={labelClass} htmlFor="step3-delivery">
                      Delivery Charges (AED)
                    </label>
                    <input
                      id="step3-delivery"
                      type="number"
                      min="0"
                      step="any"
                      value={invoice.meta.deliveryCharges === 0 ? '' : invoice.meta.deliveryCharges}
                      onChange={(e) => {
                        const parsed = parseFloat(e.target.value);
                        updateMeta(
                          'deliveryCharges',
                          Number.isFinite(parsed) ? Math.max(0, parsed) : 0
                        );
                      }}
                      placeholder="0.00"
                      className={`${inputClass} font-mono-tabular`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Total (AED)
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular mt-0.5 truncate">
                      {formatCurrency(totals.subtotal)}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Discount
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular mt-0.5 truncate">
                      {totals.discount > 0 ? formatCurrency(totals.discount) : '-'}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Delivery
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular mt-0.5 truncate">
                      {totals.deliveryCharges > 0 ? formatCurrency(totals.deliveryCharges) : '-'}
                    </div>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      VAT {(Number.isFinite(invoice.meta.vatPercent) ? invoice.meta.vatPercent : 0).toFixed(2)}%
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 font-mono-tabular mt-0.5 truncate">
                      {formatCurrency(totals.vatAmount)}
                    </div>
                  </div>
                  <div className="min-w-0 col-span-2 sm:col-span-1 sm:text-right">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Grand Total (AED)
                    </div>
                    <div className="text-sm font-bold text-orange-500 font-mono-tabular mt-0.5 truncate">
                      {formatCurrency(totals.grandTotal)}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed break-words">
                  <span className="text-slate-500 dark:text-slate-400">Amount In Words: </span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {formatAmountInWordsAed(totals.grandTotal)}
                  </span>
                </div>
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="wizard-step-4"
              custom={direction}
              initial={{ opacity: 0, x: direction * 16 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: direction * -16 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-6 min-w-0"
            >
              {/* Export & Finalize Action Box */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-3 min-w-0">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                    Step 4 · Company Header &amp; PDF Export
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Review bilingual company details below and export Quotation #{invoice.meta.quotationNo || '25'}.
                  </p>
                </div>

                <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2.5 pt-1 min-w-0">
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={onSaveCurrentQuotation}
                    className="w-full min-w-0 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors overflow-hidden cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="truncate">Save History</span>
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={onPrintPdf}
                    className="w-full min-w-0 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors overflow-hidden cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Print PDF</span>
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={onDownloadPdf}
                    disabled={isExporting || isSharingWhatsApp}
                    className="w-full min-w-0 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors overflow-hidden cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {isExporting ? 'Generating...' : 'Download PDF'}
                    </span>
                  </motion.button>
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={onShareWhatsApp}
                    disabled={isExporting || isSharingWhatsApp}
                    className="w-full min-w-0 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors overflow-hidden cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {isSharingWhatsApp ? 'Preparing...' : 'Send WhatsApp'}
                    </span>
                  </motion.button>
                </div>
              </div>

              {/* Defaults Header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Company Name &amp; Branding (Auto-Saved)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Any changes here update your live PDF and save automatically for future quotations.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onResetCompanyDefaults}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Reset
                  </button>
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    type="button"
                    onClick={() => onSaveCompanyDefaults(invoice.seller)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-xs font-semibold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition-colors cursor-pointer"
                  >
                    <Building2 className="w-3.5 h-3.5" />
                    Save Defaults
                  </motion.button>
                </div>
              </div>

              {/* Company Details Grid */}
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 min-w-0">
                <div className="min-w-0">
                  <label className={labelClass}>Company Name (Line 1)</label>
                  <input
                    type="text"
                    value={invoice.seller.companyNamePrimary}
                    onChange={(e) => updateSeller('companyNamePrimary', e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass}>Company Subtitle (Line 2)</label>
                  <input
                    type="text"
                    value={invoice.seller.companyNameSecondary}
                    onChange={(e) => updateSeller('companyNameSecondary', e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass}>Arabic Name (Line 1)</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={invoice.seller.companyArabicPrimary}
                    onChange={(e) => updateSeller('companyArabicPrimary', e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass}>Arabic Subtitle (Line 2)</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={invoice.seller.companyArabicSecondary}
                    onChange={(e) => updateSeller('companyArabicSecondary', e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass}>Phone Number</label>
                  <input
                    type="text"
                    value={invoice.seller.phone}
                    onChange={(e) => updateSeller('phone', e.target.value)}
                    className={`${inputClass} font-mono-tabular`}
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass}>English Address (Line 1)</label>
                  <input
                    type="text"
                    value={invoice.seller.addressLine1}
                    onChange={(e) => updateSeller('addressLine1', e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass}>English Address (Line 2)</label>
                  <input
                    type="text"
                    value={invoice.seller.addressLine2}
                    onChange={(e) => updateSeller('addressLine2', e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass}>Arabic Address (Line 1)</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={invoice.seller.addressArabicLine1}
                    onChange={(e) => updateSeller('addressArabicLine1', e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2 min-w-0">
                  <label className={labelClass}>Arabic Address (Line 2)</label>
                  <input
                    type="text"
                    dir="rtl"
                    value={invoice.seller.addressArabicLine2}
                    onChange={(e) => updateSeller('addressArabicLine2', e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="min-w-0">
                  <label className={labelClass}>Navy Brand Color</label>
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="color"
                      value={invoice.seller.navyColor}
                      onChange={(e) => updateSeller('navyColor', e.target.value)}
                      className="h-10 w-12 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer p-0.5 bg-white dark:bg-slate-900 shrink-0"
                    />
                    <input
                      type="text"
                      value={invoice.seller.navyColor}
                      onChange={(e) => updateSeller('navyColor', e.target.value)}
                      className={`${inputClass} font-mono-tabular`}
                    />
                  </div>
                </div>

                <div className="min-w-0">
                  <label className={labelClass}>Orange Accent Color</label>
                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="color"
                      value={invoice.seller.orangeColor}
                      onChange={(e) => updateSeller('orangeColor', e.target.value)}
                      className="h-10 w-12 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer p-0.5 bg-white dark:bg-slate-900 shrink-0"
                    />
                    <input
                      type="text"
                      value={invoice.seller.orangeColor}
                      onChange={(e) => updateSeller('orangeColor', e.target.value)}
                      className={`${inputClass} font-mono-tabular`}
                    />
                  </div>
                </div>

                <div className="sm:col-span-2 min-w-0">
                  <label className={labelClass}>Thank You Script Heading</label>
                  <input
                    type="text"
                    value={invoice.seller.thankYouScript}
                    onChange={(e) => updateSeller('thankYouScript', e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2 min-w-0">
                  <label className={labelClass}>Thank You Note</label>
                  <textarea
                    rows={2}
                    value={invoice.seller.thankYouSubtext}
                    onChange={(e) => updateSeller('thankYouSubtext', e.target.value)}
                    className={`${inputClass} py-2`}
                  />
                </div>

                <div className="sm:col-span-2 min-w-0">
                  <label className={labelClass}>Custom Emblem Logo (Optional)</label>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" />
                      Upload Logo PNG/JPG
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleImageUpload}
                      />
                    </label>
                    {invoice.seller.customLogoDataUrl && (
                      <button
                        type="button"
                        onClick={() => updateSeller('customLogoDataUrl', null)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        Restore Built-in Emblem
                      </button>
                    )}
                  </div>
                </div>
              </section>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Symmetrical Pinned Wizard Footer (Back · Step X of 4 · Next/Download) */}
      <div className="px-3 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 flex items-center justify-between gap-2 sm:gap-3 shrink-0 min-w-0">
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          disabled={step === 1}
          onClick={() => onGoToStep((step - 1) as WizardStep)}
          className="min-h-[40px] px-3 sm:px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back
        </motion.button>

        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 font-mono-tabular whitespace-nowrap">
          Step {step} of 4
        </span>

        {step < 4 ? (
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={() => onGoToStep((step + 1) as WizardStep)}
            className="min-h-[40px] px-3.5 sm:px-5 py-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Next Step
            <ArrowRight className="w-3.5 h-3.5" />
          </motion.button>
        ) : (
          <motion.button
            whileTap={{ scale: 0.97 }}
            type="button"
            onClick={onDownloadPdf}
            disabled={isExporting || isSharingWhatsApp}
            className="min-h-[40px] px-3.5 sm:px-5 py-2 rounded-lg bg-blue-600 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="min-[380px]:hidden">{isExporting ? '...' : 'Save PDF'}</span>
            <span className="hidden min-[380px]:inline">
              {isExporting ? 'Generating...' : 'Download PDF'}
            </span>
          </motion.button>
        )}
      </div>
    </div>
  );
}
