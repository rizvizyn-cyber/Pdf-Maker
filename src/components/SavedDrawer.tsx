import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Cloud,
  CloudOff,
  Copy,
  FolderOpen,
  RefreshCw,
  Search,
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
  onLoadSavedQuotation: (doc: QuotationDocument) => void;
  onDuplicateSavedQuotation: (doc: QuotationDocument) => void;
  onDeleteSavedQuotation: (id: string) => void;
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
  onLoadSavedQuotation,
  onDuplicateSavedQuotation,
  onDeleteSavedQuotation,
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
  const pendingSet = useMemo(() => new Set(pendingSyncIds), [pendingSyncIds]);

  useEffect(() => {
    if (isOpen) {
      setSection(initialSection);
      setQuery('');
    }
  }, [isOpen, initialSection]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredQuotations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return savedQuotations;
    return savedQuotations.filter(
      (doc) =>
        doc.meta.quotationNo.toLowerCase().includes(q) ||
        doc.client.name.toLowerCase().includes(q) ||
        doc.meta.date.toLowerCase().includes(q)
    );
  }, [savedQuotations, query]);

  const filteredClients = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return savedClients;
    return savedClients.filter(
      (preset) =>
        preset.client.name.toLowerCase().includes(q) ||
        preset.client.address.toLowerCase().includes(q)
    );
  }, [savedClients, query]);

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
            aria-label="Saved Quotations and Clients"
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
                  Quotations &amp; Client Directory
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {savedQuotations.length} saved quotation{savedQuotations.length === 1 ? '' : 's'} ·{' '}
                  {savedClients.length} saved client{savedClients.length === 1 ? '' : 's'}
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

            {/* Segmented Section Switcher + Search */}
            <div className="px-6 py-3.5 bg-slate-50 dark:bg-slate-950/50 border-b border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-200/80 dark:bg-slate-800/80 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setSection('quotations')}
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
                    <span className="relative z-10">Quotations ({savedQuotations.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('clients')}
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
                      ? 'Search by quotation no., client, or date...'
                      : 'Search by client name or address...'
                  }
                  className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0A1238] dark:focus:border-[#FF5E00] focus:outline-none focus:ring-2 focus:ring-[#0A1238]/15 dark:focus:ring-[#FF5E00]/20"
                />
              </div>
            </div>

            {/* Scrollable Drawer Content */}
            <div className="flex-1 overflow-y-auto studio-scroll p-6">
              <AnimatePresence mode="wait">
                {section === 'quotations' ? (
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
                            ? 'No saved quotations yet'
                            : 'No matching quotations found'}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                          {savedQuotations.length === 0
                            ? 'Quotations save automatically when you download a PDF or send on WhatsApp.'
                            : 'Try searching with a different quotation number or client name.'}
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
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex items-center gap-2 text-xs">
                                  <span className="font-bold text-blue-600 dark:text-blue-400 font-mono-tabular truncate">
                                    #{doc.meta.quotationNo}
                                  </span>
                                  <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
                                    ·
                                  </span>
                                  <span className="text-slate-500 dark:text-slate-400 shrink-0 font-mono-tabular">
                                    {doc.meta.date}
                                  </span>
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
                                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {doc.client.name || 'Unnamed Client'}
                                </div>
                                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-tabular truncate">
                                  AED {formatCurrency(displayGrandTotal)} · {displayItemCount}{' '}
                                  item{displayItemCount === 1 ? '' : 's'}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onLoadSavedQuotation(doc);
                                    onClose();
                                  }}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                                >
                                  Open
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDuplicateSavedQuotation(doc);
                                    onClose();
                                  }}
                                  title="Duplicate with next quotation number"
                                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <Copy className="w-3 h-3" />
                                  +1
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteSavedQuotation(doc.id)}
                                  title="Delete quotation"
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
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
