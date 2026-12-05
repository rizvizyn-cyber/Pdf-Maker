import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileEdit,
  MessageCircle,
  Moon,
  Printer,
  Sun,
} from 'lucide-react';
import { InvoiceEditor, WizardStep } from './components/InvoiceEditor';
import { InvoiceSheet } from './components/InvoiceSheet';
import { DrawerSection, SavedDrawer } from './components/SavedDrawer';
import { WhatsAppModal } from './components/WhatsAppModal';
import {
  ClientDetails,
  QuotationDocument,
  SavedClientPreset,
  SellerProfile,
} from './types/invoice';
import {
  createBlankQuotation,
  createSampleQuotation,
  DEFAULT_SELLER_PROFILE,
  formatSlashDate,
  incrementQuotationNumber,
  loadActiveDraft,
  loadAutoDailyDateSetting,
  loadAutoIncrementSetting,
  loadNextQuotationNumber,
  loadSavedClients,
  loadSavedQuotations,
  loadSellerProfile,
  saveActiveDraft,
  saveAutoDailyDateSetting,
  saveAutoIncrementSetting,
  saveClientsList,
  saveNextQuotationNumber,
  saveQuotationsList,
  saveSellerProfile,
} from './utils/invoiceStorage';
import {
  downloadInvoicePdf,
  formatWhatsAppSummary,
  shareQuotationOnWhatsApp,
} from './utils/pdfExport';

type ZoomMode = 'fit' | '0.75' | '1';
type MobilePane = 'edit' | 'preview';
type ThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'zahrat_quotation_theme_v2';

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [sellerDefaults, setSellerDefaults] = useState<SellerProfile>(() => loadSellerProfile());
  const [nextQuotationNo, setNextQuotationNo] = useState<string>(() => loadNextQuotationNumber());
  const [autoDailyDate, setAutoDailyDate] = useState<boolean>(() => loadAutoDailyDateSetting());
  const [autoIncrement, setAutoIncrement] = useState<boolean>(() => loadAutoIncrementSetting());

  const [quotation, setQuotation] = useState<QuotationDocument>(() => {
    const draft = loadActiveDraft();
    if (draft) {
      if (loadAutoDailyDateSetting()) {
        return {
          ...draft,
          meta: {
            ...draft.meta,
            date: formatSlashDate(new Date()),
          },
        };
      }
      return draft;
    }
    return createSampleQuotation(loadSellerProfile(), loadNextQuotationNumber());
  });

  const [savedQuotations, setSavedQuotations] = useState<QuotationDocument[]>(() =>
    loadSavedQuotations()
  );
  const [savedClients, setSavedClients] = useState<SavedClientPreset[]>(() => loadSavedClients());

  const [step, setStep] = useState<WizardStep>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSection, setDrawerSection] = useState<DrawerSection>('quotations');
  const [mobilePane, setMobilePane] = useState<MobilePane>('edit');
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit');
  const [fitScale, setFitScale] = useState<number>(0.62);
  const [isExporting, setIsExporting] = useState(false);
  const [isSharingWhatsApp, setIsSharingWhatsApp] = useState(false);
  const [whatsAppModal, setWhatsAppModal] = useState<{
    isOpen: boolean;
    filename: string;
    quotationNo: string;
    message: string;
  }>({
    isOpen: false,
    filename: '',
    quotationNo: '',
    message: '',
  });
  const [toast, setToast] = useState<ToastState | null>(null);

  const previewViewportRef = useRef<HTMLDivElement | null>(null);
  const exportSheetRef = useRef<HTMLDivElement | null>(null);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage error
    }
  }, [theme]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Persist active draft automatically
  useEffect(() => {
    saveActiveDraft(quotation);
  }, [quotation]);

  // Keep Quotation Date automatically synced to today's daily date when Auto Daily Date is enabled
  useEffect(() => {
    if (!autoDailyDate) return;

    const syncToday = () => {
      const todayStr = formatSlashDate(new Date());
      setQuotation((prev) => {
        if (prev.meta.date === todayStr) return prev;
        return {
          ...prev,
          meta: {
            ...prev.meta,
            date: todayStr,
          },
        };
      });
    };

    syncToday();
    const interval = window.setInterval(syncToday, 30000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncToday();
    };
    window.addEventListener('focus', syncToday);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', syncToday);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [autoDailyDate]);

  // Compute responsive Fit-to-width scale for the 794px A4 sheet cleanly across desktop & mobile
  useEffect(() => {
    const el = previewViewportRef.current;
    if (!el) return;

    const updateScale = () => {
      const horizPad = window.innerWidth < 640 ? 24 : 48;
      const availableWidth = el.clientWidth - horizPad;
      if (availableWidth > 0) {
        const computed = Math.min(1, Math.max(0.25, availableWidth / 794));
        setFitScale(computed);
      }
    };

    updateScale();
    const raf = window.requestAnimationFrame(updateScale);
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => {
      window.cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, [mobilePane, step]);

  const effectiveScale = zoomMode === 'fit' ? fitScale : parseFloat(zoomMode);
  const isWideEditorStep = step === 3;

  const goToStep = (nextStep: WizardStep) => {
    if (nextStep === step) return;
    setDirection(nextStep > step ? 1 : -1);
    setStep(nextStep);
  };

  const openDrawer = (section: DrawerSection) => {
    setDrawerSection(section);
    setDrawerOpen(true);
  };

  const handleToggleAutoDailyDate = (enabled: boolean) => {
    setAutoDailyDate(enabled);
    saveAutoDailyDateSetting(enabled);
    if (enabled) {
      const todayStr = formatSlashDate(new Date());
      setQuotation((prev) => ({
        ...prev,
        meta: {
          ...prev.meta,
          date: todayStr,
        },
      }));
    }
  };

  const handleToggleAutoIncrement = (enabled: boolean) => {
    setAutoIncrement(enabled);
    saveAutoIncrementSetting(enabled);
  };

  const upsertSavedQuotation = (docToSave: QuotationDocument) => {
    const stampedDoc: QuotationDocument = {
      ...docToSave,
      updatedAt: new Date().toISOString(),
    };
    setSavedQuotations((prev) => {
      const existingIdx = prev.findIndex((item) => item.id === stampedDoc.id);
      const next =
        existingIdx >= 0
          ? prev.map((item, idx) => (idx === existingIdx ? stampedDoc : item))
          : [stampedDoc, ...prev];
      saveQuotationsList(next);
      return next;
    });
  };

  const handleDownloadPdf = async () => {
    if (!exportSheetRef.current || isExporting) return;
    setIsExporting(true);
    try {
      const currentNo = quotation.meta.quotationNo || nextQuotationNo;
      const filename = await downloadInvoicePdf(
        exportSheetRef.current,
        quotation.client.name,
        currentNo
      );

      // Save the exported quotation snapshot into history before advancing
      upsertSavedQuotation(quotation);

      if (autoIncrement) {
        const incrementedNo = incrementQuotationNumber(currentNo);
        setNextQuotationNo(incrementedNo);
        saveNextQuotationNumber(incrementedNo);
        setQuotation((prev) => ({
          ...prev,
          id: `qt-${Date.now()}`,
          updatedAt: new Date().toISOString(),
          meta: {
            ...prev.meta,
            quotationNo: incrementedNo,
          },
        }));
        showToast(`Downloaded ${filename} · Ready for Quotation #${incrementedNo}`);
      } else {
        showToast(`Downloaded ${filename}`);
      }
    } catch (err) {
      console.error('PDF export failed:', err);
      showToast('PDF download failed. Try "Print PDF" instead.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (!exportSheetRef.current || isExporting || isSharingWhatsApp) return;
    setIsSharingWhatsApp(true);
    try {
      const snapshot = quotation;
      const currentNo = snapshot.meta.quotationNo || nextQuotationNo;
      const summary = formatWhatsAppSummary(snapshot);

      const outcome = await shareQuotationOnWhatsApp(exportSheetRef.current, snapshot);
      if (outcome.status === 'cancelled') {
        return;
      }

      // Save the exported quotation snapshot before advancing the sequential number
      upsertSavedQuotation(snapshot);

      let nextNoNotice = '';
      if (autoIncrement) {
        const incrementedNo = incrementQuotationNumber(currentNo);
        setNextQuotationNo(incrementedNo);
        saveNextQuotationNumber(incrementedNo);
        setQuotation((prev) => ({
          ...prev,
          id: `qt-${Date.now()}`,
          updatedAt: new Date().toISOString(),
          meta: {
            ...prev.meta,
            quotationNo: incrementedNo,
          },
        }));
        nextNoNotice = ` · Next #${incrementedNo}`;
      }

      if (outcome.status === 'native-shared') {
        showToast(`Sent ${outcome.filename} to WhatsApp${nextNoNotice}`);
      } else {
        setWhatsAppModal({
          isOpen: true,
          filename: outcome.filename,
          quotationNo: currentNo,
          message: summary,
        });
        showToast(`Saved ${outcome.filename} — ready to attach on WhatsApp${nextNoNotice}`);
      }
    } catch (err) {
      console.error('WhatsApp PDF share failed:', err);
      showToast('Could not prepare PDF for WhatsApp. Try Download PDF instead.', 'error');
    } finally {
      setIsSharingWhatsApp(false);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleSaveCurrentQuotation = () => {
    upsertSavedQuotation(quotation);
    showToast(`Saved Quotation #${quotation.meta.quotationNo || 'Draft'} to history`);
  };

  const handleLoadSavedQuotation = (doc: QuotationDocument) => {
    const todayStr = formatSlashDate(new Date());
    if (doc.meta.date && doc.meta.date !== todayStr && autoDailyDate) {
      setAutoDailyDate(false);
      saveAutoDailyDateSetting(false);
    }
    setQuotation(doc);
    goToStep(1);
    showToast(`Loaded Quotation #${doc.meta.quotationNo}`);
  };

  const handleDuplicateSavedQuotation = (doc: QuotationDocument) => {
    const bumpedNo = incrementQuotationNumber(doc.meta.quotationNo);
    const todayStr = formatSlashDate(new Date());
    const duplicated: QuotationDocument = {
      ...doc,
      id: `qt-${Date.now()}`,
      updatedAt: new Date().toISOString(),
      meta: {
        ...doc.meta,
        quotationNo: bumpedNo,
        date: todayStr,
      },
      items: doc.items.map((it, idx) => ({ ...it, id: `item-${Date.now()}-${idx}` })),
    };
    setNextQuotationNo(bumpedNo);
    saveNextQuotationNumber(bumpedNo);
    setAutoDailyDate(true);
    saveAutoDailyDateSetting(true);
    setQuotation(duplicated);
    goToStep(1);
    showToast(`Created Quotation #${bumpedNo}`);
  };

  const handleDeleteSavedQuotation = (id: string) => {
    setSavedQuotations((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveQuotationsList(next);
      return next;
    });
    showToast('Removed saved quotation');
  };

  const handleCreateNewQuotation = () => {
    const nextNo = incrementQuotationNumber(quotation.meta.quotationNo || nextQuotationNo || '25');
    setNextQuotationNo(nextNo);
    saveNextQuotationNumber(nextNo);
    setAutoDailyDate(true);
    saveAutoDailyDateSetting(true);
    setQuotation(createBlankQuotation(sellerDefaults, nextNo));
    goToStep(1);
    showToast(`Started Quotation #${nextNo}`);
  };

  const handleLoadSampleQuotation = () => {
    setAutoDailyDate(true);
    saveAutoDailyDateSetting(true);
    setQuotation(createSampleQuotation(sellerDefaults, '25'));
    goToStep(1);
    showToast('Loaded sample Quotation #25');
  };

  const handleSaveClientPreset = (client: ClientDetails) => {
    if (!client.name.trim()) return;
    setSavedClients((prev) => {
      const existingIdx = prev.findIndex(
        (c) => c.client.name.trim().toLowerCase() === client.name.trim().toLowerCase()
      );
      const entry: SavedClientPreset = {
        id: existingIdx >= 0 ? prev[existingIdx].id : `client-${Date.now()}`,
        client: { ...client },
      };
      const next =
        existingIdx >= 0
          ? prev.map((c, idx) => (idx === existingIdx ? entry : c))
          : [entry, ...prev];
      saveClientsList(next);
      return next;
    });
    showToast(`Saved client "${client.name}"`);
  };

  const handleApplyClientPreset = (client: ClientDetails) => {
    setQuotation((prev) => ({
      ...prev,
      client: { ...client },
    }));
    goToStep(2);
    showToast(`Applied client "${client.name}"`);
  };

  const handleDeleteClientPreset = (id: string) => {
    setSavedClients((prev) => {
      const next = prev.filter((c) => c.id !== id);
      saveClientsList(next);
      return next;
    });
    showToast('Removed saved client');
  };

  const handleAutoSaveCompanyDefaults = (seller: SellerProfile) => {
    setSellerDefaults(seller);
    saveSellerProfile(seller);
  };

  const handleSaveCompanyDefaults = (seller: SellerProfile) => {
    setSellerDefaults(seller);
    saveSellerProfile(seller);
    showToast('Saved company branding defaults');
  };

  const handleResetCompanyDefaults = () => {
    setSellerDefaults(DEFAULT_SELLER_PROFILE);
    saveSellerProfile(DEFAULT_SELLER_PROFILE);
    setQuotation((prev) => ({ ...prev, seller: { ...DEFAULT_SELLER_PROFILE } }));
    showToast('Restored default Zahrat Al Nouf profile');
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full max-w-full overflow-x-hidden flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* Top Bar (Strict 3-zone contract, hidden on print) */}
        <header className="no-print h-14 w-full max-w-full bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 xl:px-6 flex items-center justify-between gap-2 sm:gap-4 xl:gap-6 shrink-0 overflow-hidden">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              goToStep(1);
            }}
            className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate min-w-0 font-display"
          >
            Quotation Studio
          </a>

          {/* Zone 2: Clean single-line navigation links */}
          <nav className="hidden lg:flex items-center gap-3 xl:gap-5 text-xs xl:text-sm font-medium text-slate-600 dark:text-slate-400 h-full min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => goToStep(1)}
              className={`relative h-full inline-flex items-center whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                step === 1 || step === 2
                  ? 'text-slate-900 dark:text-slate-100 font-semibold'
                  : 'hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Wizard
              {(step === 1 || step === 2) && (
                <motion.span
                  layoutId="nav-active-underline"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-blue-600 dark:bg-blue-500"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => goToStep(3)}
              className={`relative h-full inline-flex items-center whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                step === 3
                  ? 'text-slate-900 dark:text-slate-100 font-semibold'
                  : 'hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Items ({quotation.items.length})
              {step === 3 && (
                <motion.span
                  layoutId="nav-active-underline"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-blue-600 dark:bg-blue-500"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => goToStep(4)}
              className={`relative h-full inline-flex items-center whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                step === 4
                  ? 'text-slate-900 dark:text-slate-100 font-semibold'
                  : 'hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Company
              {step === 4 && (
                <motion.span
                  layoutId="nav-active-underline"
                  transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-blue-600 dark:bg-blue-500"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => openDrawer('quotations')}
              className="h-full inline-flex items-center whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              Saved ({savedQuotations.length})
            </button>
            <button
              type="button"
              onClick={() => openDrawer('clients')}
              className="h-full inline-flex items-center whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              Clients ({savedClients.length})
            </button>
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Light</span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-slate-600" />
                  <span>Dark</span>
                </>
              )}
            </button>
          </nav>

          {/* Zone 3: Primary CTA (+ mobile theme toggle) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="lg:hidden p-1.5 sm:p-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={handleShareWhatsApp}
              disabled={isExporting || isSharingWhatsApp}
              aria-label="Generate PDF and Send on WhatsApp"
              title="Generate PDF & Send on WhatsApp"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden min-[420px]:inline">
                {isSharingWhatsApp ? 'Sending...' : 'WhatsApp'}
              </span>
            </motion.button>
            <motion.button
              whileTap={{ scale: 0.97 }}
              type="button"
              onClick={handleDownloadPdf}
              disabled={isExporting || isSharingWhatsApp}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">{isExporting ? '...' : 'PDF'}</span>
              <span className="hidden sm:inline">
                {isExporting ? 'Generating...' : 'Download PDF'}
              </span>
            </motion.button>
          </div>
        </header>

        {/* Mobile Edit/Preview Switcher */}
        <div className="no-print lg:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-2 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMobilePane('edit')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              mobilePane === 'edit'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <FileEdit className="w-3.5 h-3.5" />
            Step {step} of 4
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('preview')}
            className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              mobilePane === 'preview'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Preview A4 PDF
          </button>
        </div>

        {/* Main Split Workspace (Strict Viewport Containment) */}
        <main className="no-print flex-1 w-full max-w-full flex flex-col lg:flex-row min-h-0 min-w-0 overflow-hidden lg:h-[calc(100vh-3.5rem)]">
          {/* Left: 4-Step Wizard Workbench */}
          <div
            className={`w-full min-w-0 shrink-0 lg:h-full overflow-hidden transition-[width] duration-200 ease-out ${
              isWideEditorStep ? 'lg:w-[56%] xl:w-[640px]' : 'lg:w-[49%] xl:w-[540px]'
            } ${mobilePane === 'edit' ? 'block flex-1 lg:flex-none' : 'hidden lg:block'}`}
          >
            <InvoiceEditor
              step={step}
              direction={direction}
              onGoToStep={goToStep}
              invoice={quotation}
              onChangeInvoice={setQuotation}
              autoDailyDate={autoDailyDate}
              onToggleAutoDailyDate={handleToggleAutoDailyDate}
              autoIncrement={autoIncrement}
              onToggleAutoIncrement={handleToggleAutoIncrement}
              savedClients={savedClients}
              onSaveClientPreset={handleSaveClientPreset}
              onOpenDrawer={openDrawer}
              onSaveCurrentQuotation={handleSaveCurrentQuotation}
              onCreateNewQuotation={handleCreateNewQuotation}
              onLoadSampleQuotation={handleLoadSampleQuotation}
              onAutoSaveCompanyDefaults={handleAutoSaveCompanyDefaults}
              onSaveCompanyDefaults={handleSaveCompanyDefaults}
              onResetCompanyDefaults={handleResetCompanyDefaults}
              onDownloadPdf={handleDownloadPdf}
              onShareWhatsApp={handleShareWhatsApp}
              onPrintPdf={handlePrintPdf}
              isExporting={isExporting}
              isSharingWhatsApp={isSharingWhatsApp}
            />
          </div>

          {/* Right: Architectural Paper Desk Viewport */}
          <div
            className={`flex-1 flex flex-col min-w-0 overflow-hidden studio-desk-bg lg:h-full ${
              mobilePane === 'preview' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            {/* Preview Desk Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 shrink-0 min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                <span className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                  A4 Live Sheet
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular truncate max-w-[140px]">
                  Quotation #{quotation.meta.quotationNo || 'Draft'}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg border border-slate-200/70 dark:border-slate-700">
                  {(
                    [
                      { value: 'fit', label: 'Fit' },
                      { value: '0.75', label: '75%' },
                      { value: '1', label: '100%' },
                    ] as { value: ZoomMode; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setZoomMode(opt.value)}
                      className={`px-2 sm:px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        zoomMode === opt.value
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </motion.button>
              </div>
            </div>

            {/* Scaled Crisp White A4 Paper Sheet */}
            <div
              ref={previewViewportRef}
              className="flex-1 overflow-auto studio-scroll p-3 sm:p-6 flex justify-center items-start min-w-0"
            >
              <div
                style={{
                  width: `${794 * effectiveScale}px`,
                  height: `${1123 * effectiveScale}px`,
                  flexShrink: 0,
                }}
              >
                <div
                  className="shadow-[0_18px_48px_rgba(2,6,23,0.45)] dark:shadow-[0_20px_56px_rgba(0,0,0,0.75)] ring-1 ring-slate-900/10 dark:ring-white/10 origin-top-left bg-white transition-transform duration-150 ease-out"
                  style={{
                    width: '794px',
                    height: '1123px',
                    transform: `scale(${effectiveScale})`,
                  }}
                >
                  <InvoiceSheet invoice={quotation} />
                </div>
              </div>
            </div>
          </div>
        </main>

        {/* Slide-Over Drawer for Saved Quotations & Clients */}
        <SavedDrawer
          isOpen={drawerOpen}
          initialSection={drawerSection}
          onClose={() => setDrawerOpen(false)}
          savedQuotations={savedQuotations}
          onSaveCurrentQuotation={handleSaveCurrentQuotation}
          onLoadSavedQuotation={handleLoadSavedQuotation}
          onDuplicateSavedQuotation={handleDuplicateSavedQuotation}
          onDeleteSavedQuotation={handleDeleteSavedQuotation}
          savedClients={savedClients}
          currentClient={quotation.client}
          onSaveClientPreset={handleSaveClientPreset}
          onApplyClientPreset={handleApplyClientPreset}
          onDeleteClientPreset={handleDeleteClientPreset}
        />

        {/* WhatsApp PDF Send Modal */}
        <WhatsAppModal
          isOpen={whatsAppModal.isOpen}
          filename={whatsAppModal.filename}
          quotationNo={whatsAppModal.quotationNo}
          initialMessage={whatsAppModal.message}
          onClose={() => setWhatsAppModal((prev) => ({ ...prev, isOpen: false }))}
        />

        {/* Off-screen unscaled A4 Sheet for crisp 2.5x PNG->PDF export */}
        <div
          aria-hidden="true"
          className="no-print"
          style={{
            position: 'fixed',
            left: '-10000px',
            top: 0,
            width: '794px',
            height: '1123px',
            pointerEvents: 'none',
            overflow: 'hidden',
          }}
        >
          <InvoiceSheet ref={exportSheetRef} invoice={quotation} />
        </div>

        {/* Native Print-only A4 Sheet */}
        <div className="hidden print-only-container">
          <InvoiceSheet invoice={quotation} />
        </div>

        {/* Animated Status Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.97 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className={`no-print fixed bottom-5 right-5 z-50 max-w-[calc(100vw-2.5rem)] flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-medium shadow-xl border ${
                toast.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950 text-red-900 dark:text-red-100 border-red-200 dark:border-red-800'
                  : 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-200'
              }`}
            >
              {toast.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
              )}
              <span className="truncate">{toast.message}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
