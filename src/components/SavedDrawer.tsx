import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  CopyPlus,
  Download,
  Eye,
  FileText,
  FolderOpen,
  Loader2,
  MapPin,
  MessageCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ClientDetails,
  CloudSyncState,
  QuotationDocument,
  SavedClientPreset,
} from '../types/invoice';
import { toSafeFirestoreId } from '../utils/cloudSync';
import { calculateQuotation } from '../utils/invoiceStorage';
import { formatCurrency } from '../utils/numberToWords';

export type DrawerSection = 'quotations' | 'clients';

interface SavedDrawerProps {
  isOpen: boolean;
  initialSection: DrawerSection;
  onClose: () => void;
  savedQuotations: QuotationDocument[];
  onInspectSavedQuotation: (doc: QuotationDocument) => Promise<QuotationDocument>;
  onDuplicateSavedQuotation?: (doc: QuotationDocument) => Promise<void> | void;
  onExportSavedPdf?: (doc: QuotationDocument) => Promise<void>;
  isExportingSavedPdf?: boolean;
  onShareSavedWhatsApp?: (doc: QuotationDocument) => Promise<void>;
  isSharingSavedWhatsApp?: boolean;
  onDeleteSavedQuotation: (id: string) => void;
  isAdmin: boolean;
  onAdminClearAllHistory?: () => Promise<void>;
  savedClients: SavedClientPreset[];
  currentClient: ClientDetails;
  onSaveClientPreset: (client: ClientDetails) => void;
  onApplyClientPreset: (client: ClientDetails) => void;
  onDeleteClientPreset: (id: string) => void;
  syncStatus: CloudSyncState;
  pendingSyncIds: string[];
  lastSyncedAt: string | null;
  syncError: string | null;
  onRetrySync: () => void;
}

export function SavedDrawer({
  isOpen,
  initialSection,
  onClose,
  savedQuotations,
  onInspectSavedQuotation,
  onDuplicateSavedQuotation,
  onExportSavedPdf,
  isExportingSavedPdf = false,
  onShareSavedWhatsApp,
  isSharingSavedWhatsApp = false,
  onDeleteSavedQuotation,
  isAdmin,
  onAdminClearAllHistory,
  savedClients,
  currentClient,
  onSaveClientPreset,
  onApplyClientPreset,
  onDeleteClientPreset,
  syncStatus,
  pendingSyncIds,
  lastSyncedAt,
  syncError,
  onRetrySync,
}: SavedDrawerProps) {
  const [section, setSection] = useState<DrawerSection>(initialSection);
  const [query, setQuery] = useState('');
  const [inspectedDoc, setInspectedDoc] = useState<QuotationDocument | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);
  const pendingSet = useMemo(() => new Set(pendingSyncIds), [pendingSyncIds]);

  useEffect(() => {
    if (isOpen) {
      setSection(initialSection);
      setQuery('');
      setInspectedDoc(null);
      setIsLoadingDetail(false);
      setDetailError(null);
      setConfirmClearAll(false);
      setIsClearingAll(false);
    }
  }, [isOpen, initialSection]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (inspectedDoc) {
          setInspectedDoc(null);
          setDetailError(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, inspectedDoc]);

  const handleOpenHistoryDetail = async (doc: QuotationDocument) => {
    setInspectedDoc(doc);
    setDetailError(null);
    if (doc.items.length > 0) {
      setIsLoadingDetail(false);
      return;
    }
    setIsLoadingDetail(true);
    try {
      const fullDoc = await onInspectSavedQuotation(doc);
      setInspectedDoc((prev) => (prev && prev.id === doc.id ? fullDoc : prev));
    } catch {
      setDetailError('Could not load saved line items. Please check your connection and try again.');
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const filteredQuotations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return savedQuotations;
    return savedQuotations.filter(
      (doc) =>
        doc.meta.quotationNo.toLowerCase().includes(q) ||
        doc.client.name.toLowerCase().includes(q) ||
        (doc.client.trn || '').toLowerCase().includes(q) ||
        doc.client.address.toLowerCase().includes(q) ||
        doc.meta.date.toLowerCase().includes(q) ||
        (doc.staffName || '').toLowerCase().includes(q)
    );
  }, [savedQuotations, query]);

  const filteredClients = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return savedClients;
    return savedClients.filter(
      (preset) =>
        preset.client.name.toLowerCase().includes(q) ||
        preset.client.address.toLowerCase().includes(q) ||
        (preset.client.trn || '').toLowerCase().includes(q)
    );
  }, [savedClients, query]);

  const inspectedSummary = useMemo(() => {
    if (!inspectedDoc) return null;
    const { lines, totals } = calculateQuotation(
      inspectedDoc.items,
      inspectedDoc.meta.discount,
      inspectedDoc.meta.vatPercent,
      inspectedDoc.meta.deliveryCharges
    );
    const hasLoadedItems = inspectedDoc.items.length > 0;
    const displayGrandTotal = hasLoadedItems
      ? totals.grandTotal
      : (inspectedDoc.summaryTotals?.grandTotal ?? totals.grandTotal);
    return {
      lines,
      totals,
      displayGrandTotal,
    };
  }, [inspectedDoc]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="no-print fixed inset-0 z-50 flex justify-end">
          {/* Backdrop Scrim */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0A1238]/40 dark:bg-slate-950/70 backdrop-blur-[3px]"
            aria-hidden="true"
          />

          {/* Slide-Over Panel */}
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Saved Quotations History and Clients"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 35 }}
            className="relative z-10 w-full max-w-xl bg-white dark:bg-slate-900 h-full shadow-2xl border-l border-slate-200 dark:border-slate-800 flex flex-col"
          >
            <div className="h-1 w-full bg-gradient-to-r from-[#0A1238] via-[#FF5E00] to-[#0A1238] shrink-0" />
            {/* Drawer Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 font-display truncate">
                  {inspectedDoc
                    ? `History · Quotation #${inspectedDoc.meta.quotationNo}`
                    : 'History & Client Directory'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {inspectedDoc
                    ? 'Read-only preview — your active editor fields remain clear'
                    : `${savedQuotations.length} saved quotation${savedQuotations.length === 1 ? '' : 's'} · ${savedClients.length} saved client${savedClients.length === 1 ? '' : 's'}`}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close drawer"
                className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Database Sync Status Bar */}
            <div
              className={`px-6 py-2.5 border-b text-xs flex items-center justify-between gap-3 ${
                syncStatus === 'synced'
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                  : syncStatus === 'syncing'
                    ? 'bg-blue-50/80 dark:bg-blue-950/30 border-blue-200/80 dark:border-blue-900/60 text-blue-800 dark:text-blue-300'
                    : syncStatus === 'error'
                      ? 'bg-red-50/80 dark:bg-red-950/30 border-red-200/80 dark:border-red-900/60 text-red-800 dark:text-red-300'
                      : 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-200/80 dark:border-amber-900/60 text-amber-800 dark:text-amber-300'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {syncStatus === 'synced' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                {syncStatus === 'syncing' && <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />}
                {syncStatus === 'offline' && <WifiOff className="w-3.5 h-3.5 shrink-0" />}
                {syncStatus === 'error' && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                {syncStatus === 'local-only' && <CloudOff className="w-3.5 h-3.5 shrink-0" />}
                <span className="truncate font-medium">
                  {syncStatus === 'synced' &&
                    `Synced with Database${
                      lastSyncedAt
                        ? ` · ${new Date(lastSyncedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}`
                        : ''
                    }`}
                  {syncStatus === 'syncing' && 'Syncing changes to database...'}
                  {syncStatus === 'offline' &&
                    `Offline — saved on device${
                      pendingSyncIds.length > 0 ? ` (${pendingSyncIds.length} waiting)` : ''
                    }`}
                  {syncStatus === 'error' &&
                    (pendingSyncIds.length > 0
                      ? `${pendingSyncIds.length} quotation${pendingSyncIds.length === 1 ? '' : 's'} not synced yet`
                      : syncError || 'Database sync error')}
                  {syncStatus === 'local-only' && 'Local device storage only (not synced to cloud)'}
                </span>
              </div>
              {syncStatus !== 'local-only' && (
                <button
                  type="button"
                  disabled={syncStatus === 'syncing'}
                  onClick={onRetrySync}
                  className="inline-flex items-center gap-1 rounded-md border border-current/25 bg-white/70 dark:bg-slate-900/60 px-2 py-1 text-[11px] font-semibold hover:bg-white dark:hover:bg-slate-900 disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                  {syncStatus === 'syncing' ? 'Syncing' : 'Sync'}
                </button>
              )}
            </div>

            {/* Segmented Section Switcher + Search (hidden while inspecting a record) */}
            {!inspectedDoc && (
              <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1 p-1 bg-slate-200/80 dark:bg-slate-800/80 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setSection('quotations');
                        setInspectedDoc(null);
                      }}
                      className={`relative px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        section === 'quotations'
                          ? 'text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {section === 'quotations' && (
                        <motion.span
                          layoutId="drawer-tab-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-lg bg-[#0A1238] dark:bg-[#FF5E00] shadow-xs"
                        />
                      )}
                      <span className="relative z-10">History ({savedQuotations.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSection('clients');
                        setInspectedDoc(null);
                      }}
                      className={`relative px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        section === 'clients'
                          ? 'text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      {section === 'clients' && (
                        <motion.span
                          layoutId="drawer-tab-pill"
                          transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-lg bg-[#0A1238] dark:bg-[#FF5E00] shadow-xs"
                        />
                      )}
                      <span className="relative z-10">Clients ({savedClients.length})</span>
                    </button>
                  </div>

                  {section === 'quotations' && isAdmin && savedQuotations.length > 0 && onAdminClearAllHistory && (
                    confirmClearAll ? (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isClearingAll}
                          onClick={async () => {
                            setIsClearingAll(true);
                            try {
                              await onAdminClearAllHistory();
                              setConfirmClearAll(false);
                            } finally {
                              setIsClearingAll(false);
                            }
                          }}
                          className="rounded-lg bg-red-600 hover:bg-red-700 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                        >
                          {isClearingAll ? 'Clearing...' : 'Confirm Clear & #1'}
                        </button>
                        <button
                          type="button"
                          disabled={isClearingAll}
                          onClick={() => setConfirmClearAll(false)}
                          className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClearAll(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-2.5 py-1.5 text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Clear History &amp; Reset #1
                      </button>
                    )
                  )}

                  {section === 'clients' && (
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      disabled={!currentClient.name.trim()}
                      onClick={() => onSaveClientPreset(currentClient)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1238] hover:bg-[#13205a] dark:bg-[#FF5E00] dark:hover:bg-[#e55400] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Save Active Client
                    </motion.button>
                  )}
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      section === 'quotations'
                        ? 'Search quotation #, client, TRN, staff, or date...'
                        : 'Search client name, TRN, or address...'
                    }
                    className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0A1238] dark:focus:border-[#FF5E00] focus:outline-none focus:ring-2 focus:ring-[#0A1238]/15 dark:focus:ring-[#FF5E00]/20"
                  />
                </div>
              </div>
            )}

            {/* Scrollable Drawer Content */}
            <div className="flex-1 overflow-y-auto studio-scroll p-6">
              <AnimatePresence mode="wait">
                {inspectedDoc && inspectedSummary ? (
                  <motion.div
                    key={`drawer-detail-${inspectedDoc.id}`}
                    initial={{ opacity: 0, x: 18 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 18 }}
                    transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                    className="space-y-4"
                  >
                    {/* Read-Only Detail Top Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <motion.button
                        whileTap={{ scale: 0.97 }}
                        type="button"
                        onClick={() => {
                          setInspectedDoc(null);
                          setDetailError(null);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        Back to History
                      </motion.button>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {onDuplicateSavedQuotation && !isLoadingDetail && !detailError && (
                          <motion.button
                            whileTap={{ scale: 0.97 }}
                            type="button"
                            onClick={() => void onDuplicateSavedQuotation(inspectedDoc)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                          >
                            <CopyPlus className="w-3.5 h-3.5 text-[#FF5E00]" />
                            Reuse as New
                          </motion.button>
                        )}
                        {onShareSavedWhatsApp && !isLoadingDetail && !detailError && (
                          <motion.button
                            whileTap={{ scale: 0.97 }}
                            type="button"
                            disabled={isExportingSavedPdf || isSharingSavedWhatsApp}
                            onClick={() => void onShareSavedWhatsApp(inspectedDoc)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60 transition-colors cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            {isSharingSavedWhatsApp ? 'Preparing...' : 'WhatsApp'}
                          </motion.button>
                        )}
                        {onExportSavedPdf && !isLoadingDetail && !detailError && (
                          <motion.button
                            whileTap={{ scale: 0.97 }}
                            type="button"
                            disabled={isExportingSavedPdf || isSharingSavedWhatsApp}
                            onClick={() => void onExportSavedPdf(inspectedDoc)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A1238] hover:bg-[#13205a] dark:bg-[#FF5E00] dark:hover:bg-[#e55400] px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-60 transition-colors cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            {isExportingSavedPdf ? 'Exporting...' : 'Download PDF'}
                          </motion.button>
                        )}
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => {
                              const deleteId = inspectedDoc.id;
                              setInspectedDoc(null);
                              onDeleteSavedQuotation(deleteId);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Quotation Header Summary Card */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="inline-flex items-center gap-1 rounded-md bg-[#0A1238] dark:bg-[#FF5E00] px-2 py-0.5 font-bold text-white font-mono-tabular">
                              <FileText className="w-3 h-3" />
                              Quotation #{inspectedDoc.meta.quotationNo}
                            </span>
                            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-mono-tabular">
                              <Calendar className="w-3 h-3" />
                              {inspectedDoc.meta.date}
                            </span>
                            {pendingSet.has(toSafeFirestoreId(inspectedDoc.id, 'qt')) ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-600 dark:text-amber-400">
                                <Clock className="w-3 h-3" />
                                Pending
                              </span>
                            ) : syncStatus !== 'local-only' ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                                <Cloud className="w-3 h-3" />
                                Synced
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-500 dark:text-slate-400">
                            Total Bill
                          </div>
                          <div className="text-base font-bold text-[#FF5E00] font-mono-tabular">
                            AED {formatCurrency(inspectedSummary.displayGrandTotal)}
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-slate-200 dark:border-slate-800 pt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="min-w-0 space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Company / Client
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-start gap-1.5">
                            <Building2 className="w-3.5 h-3.5 text-[#0A1238] dark:text-[#FF5E00] shrink-0 mt-0.5" />
                            <span className="break-words">
                              {inspectedDoc.client.name || 'Unnamed Company / Client'}
                            </span>
                          </div>
                          {inspectedDoc.client.trn && (
                            <div className="text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300 pl-5">
                              TRN: {inspectedDoc.client.trn}
                            </div>
                          )}
                          {inspectedDoc.client.address && (
                            <div className="text-slate-500 dark:text-slate-400 flex items-start gap-1.5">
                              <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-70" />
                              <span className="break-words whitespace-pre-line">
                                {inspectedDoc.client.address}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                            Issued By
                          </div>
                          <div className="font-medium text-slate-800 dark:text-slate-200 break-words">
                            {inspectedDoc.seller.companyNamePrimary}{' '}
                            {inspectedDoc.seller.companyNameSecondary}
                          </div>
                          {inspectedDoc.seller.phone && (
                            <div className="text-slate-500 dark:text-slate-400 font-mono-tabular">
                              {inspectedDoc.seller.phone}
                            </div>
                          )}
                          {inspectedDoc.staffName && (
                            <div className="text-slate-600 dark:text-slate-300 text-[11px] font-medium flex items-center gap-1 pt-0.5">
                              <UserCheck className="w-3 h-3 text-[#FF5E00]" />
                              <span>Created by {inspectedDoc.staffName}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Line Items Breakdown */}
                    {isLoadingDetail ? (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <Loader2 className="w-5 h-5 animate-spin text-[#FF5E00]" />
                        <span>Loading saved quotation items...</span>
                      </div>
                    ) : detailError ? (
                      <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 p-5 text-center space-y-3">
                        <p className="text-xs text-red-700 dark:text-red-300">{detailError}</p>
                        <button
                          type="button"
                          onClick={() => void handleOpenHistoryDetail(inspectedDoc)}
                          className="rounded-lg bg-[#0A1238] dark:bg-[#FF5E00] px-3.5 py-1.5 text-xs font-semibold text-white cursor-pointer"
                        >
                          Retry
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900">
                          <div className="px-4 py-2.5 bg-[#0A1238]/[0.04] dark:bg-[#0A1238]/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-800 dark:text-slate-100">
                              Items &amp; Work Details
                            </span>
                            <span className="font-mono-tabular text-slate-500 dark:text-slate-400">
                              {inspectedSummary.lines.length} item
                              {inspectedSummary.lines.length === 1 ? '' : 's'}
                            </span>
                          </div>

                          <div className="divide-y divide-slate-200 dark:divide-slate-800">
                            {inspectedSummary.lines.map((item, idx) => (
                              <div key={item.id || idx} className="p-3.5 space-y-2">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-pre-line break-words">
                                      <span className="font-mono-tabular text-slate-400 dark:text-slate-500 mr-1.5">
                                        #{idx + 1}
                                      </span>
                                      {item.description || '-'}
                                    </div>
                                    {item.specification && (
                                      <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-pre-line break-words pl-5">
                                        Size / Spec: {item.specification}
                                      </div>
                                    )}
                                  </div>
                                  <div className="text-right shrink-0">
                                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 font-mono-tabular">
                                      AED {formatCurrency(item.total)}
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 font-mono-tabular pl-5">
                                  <span>
                                    Unit:{' '}
                                    <strong className="text-slate-700 dark:text-slate-200">
                                      {item.unit || 'PCS'}
                                    </strong>
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    Qty:{' '}
                                    <strong className="text-slate-700 dark:text-slate-200">
                                      {item.quantity}
                                    </strong>
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>
                                    Rate:{' '}
                                    <strong className="text-slate-700 dark:text-slate-200">
                                      AED {formatCurrency(item.rate)}
                                    </strong>
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Totals Breakdown Card */}
                        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2 text-xs">
                          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                            <span>Subtotal</span>
                            <span className="font-mono-tabular font-semibold">
                              AED {formatCurrency(inspectedSummary.totals.subtotal)}
                            </span>
                          </div>
                          {inspectedSummary.totals.discount > 0 && (
                            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                              <span>Discount</span>
                              <span className="font-mono-tabular font-semibold">
                                - AED {formatCurrency(inspectedSummary.totals.discount)}
                              </span>
                            </div>
                          )}
                          {inspectedSummary.totals.deliveryCharges > 0 && (
                            <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                              <span>Delivery Charges</span>
                              <span className="font-mono-tabular font-semibold">
                                AED {formatCurrency(inspectedSummary.totals.deliveryCharges)}
                              </span>
                            </div>
                          )}
                          <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                            <span>VAT ({inspectedDoc.meta.vatPercent}%)</span>
                            <span className="font-mono-tabular font-semibold">
                              AED {formatCurrency(inspectedSummary.totals.vatAmount)}
                            </span>
                          </div>
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              Total Bill
                            </span>
                            <span className="text-sm font-bold text-[#FF5E00] font-mono-tabular">
                              AED {formatCurrency(inspectedSummary.displayGrandTotal)}
                            </span>
                          </div>
                        </div>
                      </>
                    )}
                  </motion.div>
                ) : section === 'quotations' ? (
                  <motion.div
                    key="drawer-quotations"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.15 }}
                  >
                    {filteredQuotations.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40 p-8 text-center space-y-2.5">
                        <FolderOpen className="w-7 h-7 text-slate-400 mx-auto" />
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                          {savedQuotations.length === 0
                            ? 'No saved history yet'
                            : 'No matching quotations found'}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                          {savedQuotations.length === 0
                            ? 'Quotations save automatically to History when you download a PDF or send on WhatsApp.'
                            : 'Try searching with a different quotation number or company name.'}
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                        {filteredQuotations.map((doc) => {
                          const hasLoadedItems = doc.items.length > 0;
                          const { totals: docTotals } = calculateQuotation(
                            doc.items,
                            doc.meta.discount,
                            doc.meta.vatPercent,
                            doc.meta.deliveryCharges
                          );
                          const displayGrandTotal = hasLoadedItems
                            ? docTotals.grandTotal
                            : (doc.summaryTotals?.grandTotal ?? docTotals.grandTotal);
                          const displayItemCount = hasLoadedItems
                            ? doc.items.length
                            : (doc.summaryTotals?.itemCount ?? 0);
                          return (
                            <div
                              key={doc.id}
                              className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-4"
                            >
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-bold text-[#0A1238] dark:text-[#FF5E00] font-mono-tabular truncate">
                                    Quotation #{doc.meta.quotationNo}
                                  </span>
                                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-slate-500 dark:text-slate-400 shrink-0 font-mono-tabular">
                                    {doc.meta.date}
                                  </span>
                                  {doc.staffName && (
                                    <>
                                      <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                        ·
                                      </span>
                                      <span className="text-slate-600 dark:text-slate-300 font-medium shrink-0 flex items-center gap-1 text-[11px]">
                                        <UserCheck className="w-3 h-3 text-[#FF5E00]" />
                                        {doc.staffName}
                                      </span>
                                    </>
                                  )}
                                  {pendingSet.has(toSafeFirestoreId(doc.id, 'qt')) ? (
                                    <span
                                      title="Waiting to sync to database"
                                      className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-600 dark:text-amber-400 shrink-0"
                                    >
                                      <Clock className="w-3 h-3" />
                                      Pending
                                    </span>
                                  ) : syncStatus !== 'local-only' ? (
                                    <span
                                      title="Synced with database"
                                      className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0"
                                    >
                                      <Cloud className="w-3 h-3" />
                                      Synced
                                    </span>
                                  ) : null}
                                </div>

                                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 min-w-0">
                                  <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span className="truncate">
                                    {doc.client.name || 'Unnamed Company / Client'}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 text-xs font-mono-tabular truncate">
                                  <span className="font-bold text-[#FF5E00]">
                                    Total Bill: AED {formatCurrency(displayGrandTotal)}
                                  </span>
                                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {displayItemCount} item{displayItemCount === 1 ? '' : 's'}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <motion.button
                                  whileTap={{ scale: 0.96 }}
                                  type="button"
                                  onClick={() => void handleOpenHistoryDetail(doc)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0A1238] hover:bg-[#13205a] dark:bg-[#FF5E00] dark:hover:bg-[#e55400] text-xs font-semibold text-white transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Open
                                </motion.button>
                                {isAdmin && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteSavedQuotation(doc.id)}
                                    title="Delete quotation (Admin)"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="drawer-clients"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.15 }}
                  >
                    {filteredClients.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40 p-8 text-center space-y-2.5">
                        <Users className="w-7 h-7 text-slate-400 mx-auto" />
                        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                          No matching clients
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                          Save repeat clients so you can fill their name and address in one click.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden bg-white dark:bg-slate-900">
                        {filteredClients.map((preset) => (
                          <div
                            key={preset.id}
                            className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors flex items-center justify-between gap-4"
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-2 min-w-0">
                                <Building2 className="w-3.5 h-3.5 text-[#0A1238] dark:text-[#FF5E00] shrink-0" />
                                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {preset.client.name}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                {preset.client.address || 'No address saved'}
                              </div>
                              {preset.client.trn && (
                                <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 truncate">
                                  TRN: {preset.client.trn}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  onApplyClientPreset(preset.client);
                                  onClose();
                                }}
                                className="px-3 py-1.5 rounded-lg bg-[#0A1238] hover:bg-[#13205a] dark:bg-[#FF5E00] dark:hover:bg-[#e55400] text-xs font-semibold text-white transition-colors cursor-pointer"
                              >
                                Apply
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteClientPreset(preset.id)}
                                title="Delete saved client"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
