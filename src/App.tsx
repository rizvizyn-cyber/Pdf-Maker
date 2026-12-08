import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import { Unsubscribe } from 'firebase/firestore';
import {
  AlertCircle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  Eye,
  FileEdit,
  Loader2,
  MessageCircle,
  Moon,
  Printer,
  RefreshCw,
  Share2,
  Sun,
  UserCheck,
  WifiOff,
} from 'lucide-react';
import { AccountModal } from './components/AccountModal';
import { InvoiceEditor, WizardStep } from './components/InvoiceEditor';
import { InvoiceSheet } from './components/InvoiceSheet';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { DrawerSection, SavedDrawer } from './components/SavedDrawer';
import { WhatsAppModal } from './components/WhatsAppModal';
import { auth } from './firebase';
import {
  ClientDetails,
  CloudSyncState,
  QuotationDocument,
  SavedClientPreset,
  SellerProfile,
  UserAccount,
} from './types/invoice';
import {
  authenticateAccount,
  createAccount,
  deleteAccount,
  deriveCloudAuthCredentials,
  getActiveUser,
  hashPin,
  importLegacyWorkspaceToUser,
  isUserAdmin,
  loadAccounts,
  normalizeAccountName,
  setActiveUserId,
  upsertLocalAccount,
} from './utils/accountStorage';
import {
  atomicClaimAndSaveQuotation,
  clearAllGlobalQuotationsAndResetCounter,
  CloudQuotationSummary,
  CloudStaffBundle,
  createStaffProfileInCloud,
  deleteClientFromCloud,
  deleteGlobalQuotation,
  deleteStaffProfileInCloud,
  ensureWorkspaceDoc,
  fetchGlobalQuotationWithItems,
  fetchStaffProfiles,
  migrateSingleLocalAccountToCloudIfEmpty,
  saveClientToCloud,
  saveQuotationWithItemsToCloud,
  setGlobalQuotationCounter,
  subscribeGlobalQuotationCounter,
  subscribeGlobalQuotations,
  subscribeStaffClients,
  subscribeStaffProfiles,
  toSafeFirestoreId,
  updateStaffProfileSettingsInCloud,
} from './utils/cloudSync';
import {
  calculateQuotation,
  createBlankQuotation,
  DEFAULT_CLIENTS,
  DEFAULT_SELLER_PROFILE,
  formatSlashDate,
  incrementQuotationNumber,
  loadActiveDraft,
  loadNextQuotationNumber,
  loadPendingSyncIds,
  loadSavedClients,
  loadSavedQuotations,
  loadSellerProfile,
  saveActiveDraft,
  saveClientsList,
  saveNextQuotationNumber,
  savePendingSyncIds,
  saveQuotationsList,
  saveSellerProfile,
} from './utils/invoiceStorage';
import {
  buildQuotationPdf,
  buildQuotationPrintSignature,
  BuiltPdfResult,
  canSharePdfFile,
  downloadInvoicePdf,
  formatWhatsAppSummary,
  shareQuotationOnWhatsApp,
} from './utils/pdfExport';

type ZoomMode = 'fit' | '0.75' | '1';
type MobilePane = 'edit' | 'preview';
type ThemeMode = 'dark' | 'light';

const THEME_STORAGE_KEY = 'zahrat_quotation_theme_v2';

function buildSellerSyncSignature(seller: SellerProfile): string {
  const { customLogoDataUrl: _ignoredLogo, ...rest } = seller;
  return JSON.stringify(rest);
}

function hasMeaningfulQuotationContent(doc: QuotationDocument): boolean {
  return (
    Boolean(doc.client.name.trim()) ||
    Boolean(doc.client.address.trim()) ||
    Boolean(doc.client.trn?.trim()) ||
    doc.items.some(
      (it) =>
        Boolean(it.description.trim()) ||
        Boolean(it.specification.trim()) ||
        it.rate > 0 ||
        it.quantity > 0
    ) ||
    doc.meta.discount > 0 ||
    doc.meta.deliveryCharges > 0
  );
}

function loadLocalBundleForUser(user: UserAccount): CloudStaffBundle {
  return {
    account: user,
    nextQuotationNo: loadNextQuotationNumber(user.id, user.startingQuotationNo || '1'),
    autoDailyDate: true,
    autoIncrement: true,
    activeQuotationId: '',
    lastWhatsappPhone: '',
    seller: loadSellerProfile(user.id),
    updatedAtIso: new Date().toISOString(),
  };
}

function isProviderUnavailableError(code: string): boolean {
  return (
    code === 'auth/operation-not-allowed' ||
    code === 'auth/admin-restricted-operation' ||
    code === 'auth/network-request-failed'
  );
}

function extractReadableSyncError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed?.error) return parsed.error;
  } catch {
    // Plain message
  }
  return raw || 'Database sync failed';
}

interface ToastState {
  type: 'success' | 'error';
  message: string;
  actionLabel?: string;
  shareFile?: File;
  shareTitle?: string;
  shareText?: string;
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

  // Auth & Workspace State
  const [authReady, setAuthReady] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [isBootstrappingCloud, setIsBootstrappingCloud] = useState(false);
  const [cloudStaffBundles, setCloudStaffBundles] = useState<CloudStaffBundle[]>([]);
  const [localAccounts, setLocalAccounts] = useState<UserAccount[]>(() => loadAccounts());

  // Active Staff Workspace State
  const [activeUser, setActiveUser] = useState<UserAccount | null>(null);
  const [workspaceUserId, setWorkspaceUserId] = useState<string | null>(null);
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  const [sellerDefaults, setSellerDefaults] = useState<SellerProfile>(DEFAULT_SELLER_PROFILE);
  const [nextQuotationNo, setNextQuotationNo] = useState<string>('1');
  const [quotation, setQuotation] = useState<QuotationDocument>(() =>
    createBlankQuotation(DEFAULT_SELLER_PROFILE, '1')
  );
  const [savedQuotations, setSavedQuotations] = useState<QuotationDocument[]>([]);
  const [savedClients, setSavedClients] = useState<SavedClientPreset[]>(DEFAULT_CLIENTS);

  const [step, setStep] = useState<WizardStep>(1);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerSection, setDrawerSection] = useState<DrawerSection>('quotations');
  const [mobilePane, setMobilePane] = useState<MobilePane>('edit');
  const [zoomMode, setZoomMode] = useState<ZoomMode>('fit');
  const [fitScale, setFitScale] = useState<number>(0.62);
  const [isExporting, setIsExporting] = useState(false);
  const [isExportingSavedPdf, setIsExportingSavedPdf] = useState(false);
  const [savedExportDoc, setSavedExportDoc] = useState<QuotationDocument | null>(null);
  const [isSharingWhatsApp, setIsSharingWhatsApp] = useState(false);
  const [isSharingSavedWhatsApp, setIsSharingSavedWhatsApp] = useState(false);
  const [isUpdatingCounter, setIsUpdatingCounter] = useState(false);
  const [whatsAppModal, setWhatsAppModal] = useState<{
    isOpen: boolean;
    filename: string;
    quotationNo: string;
    message: string;
    pdfFile: File | null;
    pdfBlob: Blob | null;
    previewDataUrl: string | null;
    gestureBlocked: boolean;
  }>({
    isOpen: false,
    filename: '',
    quotationNo: '',
    message: '',
    pdfFile: null,
    pdfBlob: null,
    previewDataUrl: null,
    gestureBlocked: false,
  });
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [pendingCloudWrites, setPendingCloudWrites] = useState<number>(0);
  const [pendingUploadIds, setPendingUploadIds] = useState<string[]>([]);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [serverSnapshotConfirmed, setServerSnapshotConfirmed] = useState<boolean>(false);
  const [snapshotHasPendingWrites, setSnapshotHasPendingWrites] = useState<boolean>(false);
  const [syncPopoverOpen, setSyncPopoverOpen] = useState<boolean>(false);

  const previewViewportRef = useRef<HTMLDivElement | null>(null);
  const exportSheetRef = useRef<HTMLDivElement | null>(null);
  const savedExportSheetRef = useRef<HTMLDivElement | null>(null);
  const prewarmedPdfRef = useRef<{
    signature: string;
    promise: Promise<BuiltPdfResult>;
    result?: BuiltPdfResult;
  } | null>(null);
  const prewarmTimerRef = useRef<number | null>(null);
  const hasEditedCurrentDocRef = useRef<boolean>(false);
  const manualAuthInProgressRef = useRef<boolean>(false);
  const lastSyncedSellerSigRef = useRef<string>('');
  const sellerSyncTimerRef = useRef<number | null>(null);
  const phoneSyncTimerRef = useRef<number | null>(null);
  const pendingUploadIdsRef = useRef<string[]>(pendingUploadIds);
  pendingUploadIdsRef.current = pendingUploadIds;

  const cloudUserRef = useRef<User | null>(cloudUser);
  cloudUserRef.current = cloudUser;

  const activeUserRef = useRef<UserAccount | null>(activeUser);
  activeUserRef.current = activeUser;

  const workspaceUserIdRef = useRef<string | null>(workspaceUserId);
  workspaceUserIdRef.current = workspaceUserId;

  const quotationRef = useRef<QuotationDocument>(quotation);
  quotationRef.current = quotation;

  const savedQuotationsRef = useRef<QuotationDocument[]>(savedQuotations);
  savedQuotationsRef.current = savedQuotations;

  const savedClientsRef = useRef<SavedClientPreset[]>(savedClients);
  savedClientsRef.current = savedClients;

  const cloudStaffBundlesRef = useRef<CloudStaffBundle[]>(cloudStaffBundles);
  cloudStaffBundlesRef.current = cloudStaffBundles;

  const lastKnownTodayRef = useRef<string>(formatSlashDate(new Date()));
  const globalCounterRef = useRef<string | null>(null);

  const cloudQuotationSummariesRef = useRef<CloudQuotationSummary[]>([]);

  const showToast = (
    message: string,
    type: 'success' | 'error' = 'success',
    action?: Pick<ToastState, 'actionLabel' | 'shareFile' | 'shareTitle' | 'shareText'>
  ) => {
    setToast({ message, type, ...action });
  };

  useEffect(() => {
    if (!toast) return;
    const durationMs = toast.shareFile ? 5500 : 3500;
    const timer = window.setTimeout(() => setToast(null), durationMs);
    return () => window.clearTimeout(timer);
  }, [toast]);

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

  const handleListenerMetadata = (meta: { fromCache: boolean; hasPendingWrites: boolean }) => {
    setSnapshotHasPendingWrites(meta.hasPendingWrites);
    if (!meta.fromCache && !meta.hasPendingWrites) {
      setServerSnapshotConfirmed(true);
      setLastSyncedAt((prev) => prev || new Date().toISOString());
      setSyncError(null);
    }
  };

  const handleListenerError = (error: unknown) => {
    setSyncError(extractReadableSyncError(error));
  };

  const runTrackedCloudWrite = async (
    task: () => Promise<void>,
    options?: { toastOnError?: boolean }
  ): Promise<boolean> => {
    setPendingCloudWrites((count) => count + 1);
    setSyncError(null);
    try {
      await task();
      setLastSyncedAt(new Date().toISOString());
      setServerSnapshotConfirmed(true);
      setSyncError(null);
      return true;
    } catch (err) {
      setSyncError(extractReadableSyncError(err));
      if (options?.toastOnError) {
        showToast('Saved locally — database sync failed. Tap Sync to retry.', 'error');
      }
      return false;
    } finally {
      setPendingCloudWrites((count) => Math.max(0, count - 1));
    }
  };

  const addPendingUploadId = (staffId: string, safeQuotationId: string) => {
    const next = Array.from(new Set([...pendingUploadIdsRef.current, safeQuotationId]));
    pendingUploadIdsRef.current = next;
    setPendingUploadIds(next);
    savePendingSyncIds(staffId, next);
  };

  const removePendingUploadId = (staffId: string, safeQuotationId: string) => {
    const next = pendingUploadIdsRef.current.filter((id) => id !== safeQuotationId);
    pendingUploadIdsRef.current = next;
    setPendingUploadIds(next);
    savePendingSyncIds(staffId, next);
  };

  const syncQuotationRecordToCloud = async (
    ownerUid: string,
    staffId: string,
    docToSync: QuotationDocument,
    options?: { toastOnError?: boolean }
  ): Promise<boolean> => {
    const safeId = toSafeFirestoreId(docToSync.id, 'qt');
    addPendingUploadId(staffId, safeId);
    const ok = await runTrackedCloudWrite(
      () => saveQuotationWithItemsToCloud(ownerUid, staffId, docToSync),
      options
    );
    if (ok && activeUserRef.current?.id === staffId) {
      removePendingUploadId(staffId, safeId);
    }
    return ok;
  };

  const retryPendingCloudSync = async (showFeedback = false) => {
    const fbUser = cloudUserRef.current;
    const staff = activeUserRef.current;
    if (!fbUser || !staff) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      if (showFeedback) {
        showToast('You are offline. Sync will run when connected.', 'error');
      }
      return;
    }

    const okWorkspace = await runTrackedCloudWrite(() => ensureWorkspaceDoc(fbUser));
    if (!okWorkspace) {
      if (showFeedback) {
        showToast('Could not reach database. Please check connection.', 'error');
      }
      return;
    }

    const pendingIds = [...pendingUploadIdsRef.current];
    if (pendingIds.length > 0) {
      const savedMap = new Map(
        savedQuotationsRef.current.map((q) => [toSafeFirestoreId(q.id, 'qt'), q])
      );
      for (const safeId of pendingIds) {
        const docToUpload = savedMap.get(safeId);
        if (!docToUpload) {
          removePendingUploadId(staff.id, safeId);
          continue;
        }
        await syncQuotationRecordToCloud(fbUser.uid, staff.id, docToUpload);
      }
    }

    if (showFeedback) {
      if (pendingUploadIdsRef.current.length === 0) {
        showToast('All data is synced with database');
      } else {
        showToast('Some items are still waiting to sync.', 'error');
      }
    }
  };

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void retryPendingCloudSync(false);
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (!cloudUser || !activeUser || workspaceUserId !== activeUser.id) return;
    if (pendingUploadIdsRef.current.length > 0 && (typeof navigator === 'undefined' || navigator.onLine)) {
      void retryPendingCloudSync(false);
    }
  }, [cloudUser, activeUser, workspaceUserId]);

  useEffect(() => {
    if (!syncPopoverOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSyncPopoverOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [syncPopoverOpen]);

  const hydrateStaffWorkspace = (
    bundle: CloudStaffBundle,
    options?: {
      initialQuotation?: QuotationDocument;
      silent?: boolean;
      isNewAccount?: boolean;
    }
  ) => {
    const user = bundle.account;
    const localLogo = loadSellerProfile(user.id).customLogoDataUrl ?? null;
    const mergedSeller: SellerProfile = {
      ...bundle.seller,
      customLogoDataUrl: localLogo,
    };

    const localSavedQuotations = loadSavedQuotations(user.id);
    const localSavedClients = loadSavedClients(user.id);

    const liveCounterNo =
      cloudUserRef.current && globalCounterRef.current
        ? globalCounterRef.current
        : bundle.nextQuotationNo;

    const todayStr = formatSlashDate(new Date());
    const initialDoc: QuotationDocument = options?.initialQuotation
      ? {
          ...options.initialQuotation,
          meta: {
            ...options.initialQuotation.meta,
            quotationNo:
              cloudUserRef.current && globalCounterRef.current
                ? globalCounterRef.current
                : options.initialQuotation.meta.quotationNo,
          },
        }
      : createBlankQuotation(mergedSeller, liveCounterNo);

    hasEditedCurrentDocRef.current = false;
    lastKnownTodayRef.current = todayStr;
    lastSyncedSellerSigRef.current = buildSellerSyncSignature(mergedSeller);

    upsertLocalAccount(user);
    setLocalAccounts(loadAccounts());
    setActiveUserId(user.id);

    saveSellerProfile(user.id, mergedSeller);
    saveNextQuotationNumber(user.id, liveCounterNo);
    saveActiveDraft(user.id, initialDoc);

    setActiveUser(user);
    setWorkspaceUserId(user.id);
    setSellerDefaults(mergedSeller);
    setNextQuotationNo(liveCounterNo);
    setSavedQuotations(localSavedQuotations);
    setSavedClients(localSavedClients);
    const loadedPending = loadPendingSyncIds(user.id);
    pendingUploadIdsRef.current = loadedPending;
    setPendingUploadIds(loadedPending);
    setSyncError(null);
    setServerSnapshotConfirmed(false);
    setSnapshotHasPendingWrites(false);
    setQuotation(initialDoc);
    setStep(1);
    setDrawerOpen(false);
    setAccountModalOpen(false);
    setSyncPopoverOpen(false);

    if (!options?.silent) {
      showToast(
        options?.isNewAccount
          ? `Account created for ${user.name} · Starting at #${liveCounterNo}`
          : `Welcome back, ${user.name}`
      );
    }
  };

  // Restore Firebase Cloud session OR local Name+PIN session seamlessly on load
  useEffect(() => {
    let isMounted = true;
    let unsubscribeProfiles: Unsubscribe | null = null;
    let unsubscribeCounter: Unsubscribe | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubscribeProfiles) {
        unsubscribeProfiles();
        unsubscribeProfiles = null;
      }
      if (unsubscribeCounter) {
        unsubscribeCounter();
        unsubscribeCounter = null;
      }

      if (!isMounted) return;

      if (!user) {
        globalCounterRef.current = null;
        setCloudUser(null);
        setCloudStaffBundles([]);
        setIsBootstrappingCloud(false);

        if (!manualAuthInProgressRef.current && !activeUserRef.current) {
          const localActive = getActiveUser();
          if (localActive) {
            hydrateStaffWorkspace(loadLocalBundleForUser(localActive), { silent: true });
          }
        }
        setAuthReady(true);
        return;
      }

      setCloudUser(user);
      setAuthReady(true);

      if (!unsubscribeCounter) {
        try {
          unsubscribeCounter = subscribeGlobalQuotationCounter(
            (num) => {
              if (!isMounted) return;
              const numStr = String(num);
              globalCounterRef.current = numStr;
              setNextQuotationNo(numStr);
              if (
                !hasEditedCurrentDocRef.current &&
                !hasMeaningfulQuotationContent(quotationRef.current)
              ) {
                setQuotation((prev) => {
                  if (prev.meta.quotationNo === numStr) return prev;
                  const updated = {
                    ...prev,
                    meta: {
                      ...prev.meta,
                      quotationNo: numStr,
                    },
                  };
                  quotationRef.current = updated;
                  return updated;
                });
              }
            },
            {
              onError: (err) => console.warn('Global counter subscription error:', err),
            }
          );
        } catch (counterErr) {
          console.warn('Global counter subscription init error:', counterErr);
        }
      }

      if (manualAuthInProgressRef.current) {
        unsubscribeProfiles = subscribeStaffProfiles(
          user.uid,
          (staffId) => loadSellerProfile(staffId).customLogoDataUrl ?? null,
          (bundles) => {
            if (!isMounted) return;
            setCloudStaffBundles(bundles);
            setIsBootstrappingCloud(false);
          },
          {
            onMetadata: handleListenerMetadata,
            onError: handleListenerError,
          }
        );
        return;
      }

      setIsBootstrappingCloud(true);
      try {
        await ensureWorkspaceDoc(user);
        if (!isMounted || auth.currentUser?.uid !== user.uid) return;

        unsubscribeProfiles = subscribeStaffProfiles(
          user.uid,
          (staffId) => loadSellerProfile(staffId).customLogoDataUrl ?? null,
          (bundles) => {
            if (!isMounted) return;
            setCloudStaffBundles(bundles);
            setIsBootstrappingCloud(false);

            const currentActive = activeUserRef.current;
            if (!currentActive && bundles.length > 0) {
              const localMatch = getActiveUser();
              const matched =
                (localMatch && bundles.find((b) => b.account.id === localMatch.id)) ||
                bundles[0];
              hydrateStaffWorkspace(matched, { silent: true });
            } else if (currentActive) {
              const matched = bundles.find((b) => b.account.id === currentActive.id);
              if (!matched) {
                return;
              }

              const remoteSellerSig = buildSellerSyncSignature(matched.seller);
              if (remoteSellerSig !== lastSyncedSellerSigRef.current) {
                lastSyncedSellerSigRef.current = remoteSellerSig;
                const localLogo = loadSellerProfile(matched.account.id).customLogoDataUrl ?? null;
                const mergedSeller: SellerProfile = {
                  ...matched.seller,
                  customLogoDataUrl: localLogo,
                };
                setSellerDefaults(mergedSeller);
                saveSellerProfile(matched.account.id, mergedSeller);
              }
            }
          },
          {
            onMetadata: handleListenerMetadata,
            onError: handleListenerError,
          }
        );
      } catch (err) {
        if (!isMounted) return;
        setSyncError(extractReadableSyncError(err));
        setIsBootstrappingCloud(false);
        const localActive = getActiveUser();
        if (localActive && !activeUserRef.current) {
          hydrateStaffWorkspace(loadLocalBundleForUser(localActive), { silent: true });
        }
      }
    });

    return () => {
      isMounted = false;
      unsubscribeAuth();
      if (unsubscribeProfiles) {
        unsubscribeProfiles();
      }
      if (unsubscribeCounter) {
        unsubscribeCounter();
      }
    };
  }, []);

  // Subscribe to Active Staff's Cloud Clients & Cloud Quotations when Firebase Auth is active
  useEffect(() => {
    if (!cloudUser || !activeUser || workspaceUserId !== activeUser.id) return;

    const ownerUid = cloudUser.uid;
    const staffId = activeUser.id;
    let isCancelled = false;

    const unsubClients = subscribeStaffClients(
      ownerUid,
      staffId,
      (clients) => {
        if (isCancelled) return;
        setSavedClients(clients);
        saveClientsList(staffId, clients);
      },
      {
        onMetadata: handleListenerMetadata,
        onError: handleListenerError,
      }
    );

    const localLogo = loadSellerProfile(staffId).customLogoDataUrl ?? null;
    const unsubQuotations = subscribeGlobalQuotations(
      localLogo,
      async (summaries) => {
        if (isCancelled) return;
        cloudQuotationSummariesRef.current = summaries;

        const prevDocs = savedQuotationsRef.current;
        const prevMap = new Map<string, QuotationDocument>();
        for (const prevDoc of prevDocs) {
          prevMap.set(toSafeFirestoreId(prevDoc.id, 'qt'), prevDoc);
        }

        const currentLiveDoc = quotationRef.current;
        const currentLiveSafeId = toSafeFirestoreId(currentLiveDoc.id, 'qt');

        const mergedDocs: QuotationDocument[] = summaries.map((sum) => {
          const cachedDoc = prevMap.get(sum.id);
          const sameAsLive =
            currentLiveSafeId === sum.id && currentLiveDoc.items.length > 0;
          const cachedIsFresh =
            cachedDoc &&
            cachedDoc.items.length > 0 &&
            cachedDoc.updatedAt === sum.updatedAt;
          const preservedItems = sameAsLive
            ? currentLiveDoc.items
            : cachedIsFresh
              ? cachedDoc.items
              : [];

          return {
            id: sum.id,
            updatedAt: sum.updatedAt,
            seller: sum.seller,
            client: sum.client,
            meta: sum.meta,
            items: preservedItems,
            staffId: sum.staffId,
            staffName: sum.staffName,
            summaryTotals: {
              grandTotal: sum.grandTotal,
              itemCount: sum.itemCount,
            },
          };
        });

        setSavedQuotations(mergedDocs);
        saveQuotationsList(staffId, mergedDocs);
      },
      {
        onMetadata: handleListenerMetadata,
        onError: handleListenerError,
      }
    );

    return () => {
      isCancelled = true;
      unsubClients();
      unsubQuotations();
    };
  }, [cloudUser, activeUser, workspaceUserId]);

  const handleQuotationChange = (
    updater: (prev: QuotationDocument) => QuotationDocument
  ) => {
    hasEditedCurrentDocRef.current = true;
    setQuotation((prev) => {
      const next = updater(prev);
      return {
        ...next,
        updatedAt: new Date().toISOString(),
      };
    });
  };

  // Persist active draft to localStorage immediately on change
  useEffect(() => {
    if (!activeUser || workspaceUserId !== activeUser.id) return;
    saveActiveDraft(activeUser.id, quotation);
  }, [activeUser, workspaceUserId, quotation]);

  // Flush local draft on tab hide / close
  useEffect(() => {
    if (!activeUser || workspaceUserId !== activeUser.id) return;
    const flushNow = () => {
      saveActiveDraft(activeUser.id, quotation);
    };
    window.addEventListener('beforeunload', flushNow);
    window.addEventListener('pagehide', flushNow);
    return () => {
      window.removeEventListener('beforeunload', flushNow);
      window.removeEventListener('pagehide', flushNow);
    };
  }, [activeUser, workspaceUserId, quotation]);

  // Automatically keep Quotation Date synced to today's local date daily (30s check + focus + visibilitychange)
  useEffect(() => {
    if (!activeUser) return;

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
  }, [activeUser]);

  // Compute responsive Fit-to-width scale for the 794px A4 sheet cleanly across desktop & mobile
  useEffect(() => {
    const el = previewViewportRef.current;
    if (!el || !activeUser) return;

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
  }, [activeUser, mobilePane, step]);

  const flushPendingWorkspaceSync = () => {
    const staff = activeUserRef.current;
    const currentQuotation = quotationRef.current;
    if (!staff || workspaceUserIdRef.current !== staff.id) return;

    saveActiveDraft(staff.id, currentQuotation);

    if (sellerSyncTimerRef.current !== null) {
      window.clearTimeout(sellerSyncTimerRef.current);
      sellerSyncTimerRef.current = null;
    }
    if (phoneSyncTimerRef.current !== null) {
      window.clearTimeout(phoneSyncTimerRef.current);
      phoneSyncTimerRef.current = null;
    }
  };

  const bootstrapCloudAccountWorkspace = async (
    fbUser: User,
    account: UserAccount,
    isNewAccount: boolean,
    initialQuotation?: QuotationDocument
  ) => {
    await ensureWorkspaceDoc(fbUser);
    const existingProfiles = await fetchStaffProfiles(
      fbUser.uid,
      (staffId) => loadSellerProfile(staffId).customLogoDataUrl ?? null
    );

    if (existingProfiles.length > 0) {
      const targetBundle = existingProfiles[0];
      setCloudStaffBundles(existingProfiles);
      hydrateStaffWorkspace(targetBundle, { isNewAccount });
      return;
    }

    const hasExistingLocalWork =
      !isNewAccount ||
      loadActiveDraft(account.id) !== null ||
      loadSavedQuotations(account.id).length > 0;

    if (hasExistingLocalWork) {
      const migrated = await migrateSingleLocalAccountToCloudIfEmpty(fbUser.uid, account);
      if (migrated) {
        setCloudStaffBundles([migrated]);
        hydrateStaffWorkspace(migrated, { isNewAccount });
        return;
      }
    }

    const initialBlank =
      initialQuotation ||
      createBlankQuotation(DEFAULT_SELLER_PROFILE, account.startingQuotationNo || '1');

    await createStaffProfileInCloud(fbUser.uid, account, {
      nextQuotationNo: account.startingQuotationNo || '1',
      autoDailyDate: true,
      autoIncrement: true,
      activeQuotationId: '',
      seller: DEFAULT_SELLER_PROFILE,
    });
    await Promise.all(
      DEFAULT_CLIENTS.map((preset) => saveClientToCloud(fbUser.uid, account.id, preset))
    );

    saveClientsList(account.id, DEFAULT_CLIENTS);
    saveQuotationsList(account.id, []);
    saveActiveDraft(account.id, initialBlank);

    const createdBundle: CloudStaffBundle = {
      account,
      nextQuotationNo: account.startingQuotationNo || '1',
      autoDailyDate: true,
      autoIncrement: true,
      activeQuotationId: '',
      lastWhatsappPhone: '',
      seller: DEFAULT_SELLER_PROFILE,
      updatedAtIso: new Date().toISOString(),
    };
    setCloudStaffBundles([createdBundle]);
    hydrateStaffWorkspace(createdBundle, {
      initialQuotation: initialBlank,
      isNewAccount,
    });
  };

  const handleCreateAccountWithPin = async (params: {
    name: string;
    pin: string;
    startingQuotationNo: string;
    importExistingData: boolean;
  }): Promise<{ ok: true } | { ok: false; error: string }> => {
    flushPendingWorkspaceSync();
    manualAuthInProgressRef.current = true;

    try {
      const { email, password } = await deriveCloudAuthCredentials(params.name, params.pin);

      try {
        if (auth.currentUser) {
          await signOut(auth);
        }
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        const staffId = toSafeFirestoreId(`usr_${cred.user.uid.slice(0, 20)}`, 'usr');
        const pinHash = await hashPin(params.pin, staffId);

        if (params.importExistingData) {
          importLegacyWorkspaceToUser(staffId);
        } else {
          saveNextQuotationNumber(staffId, params.startingQuotationNo);
        }

        const isAdminFlag = normalizeAccountName(params.name) === 'zynrizvi7';
        const newAccount: UserAccount = {
          id: staffId,
          name: params.name.trim(),
          pinHash,
          startingQuotationNo: params.startingQuotationNo,
          createdAt: new Date().toISOString(),
          role: isAdminFlag ? 'admin' : 'staff',
          isAdmin: isAdminFlag,
        };

        const initialDoc = createBlankQuotation(
          params.importExistingData ? loadSellerProfile(staffId) : DEFAULT_SELLER_PROFILE,
          params.startingQuotationNo
        );

        await bootstrapCloudAccountWorkspace(cred.user, newAccount, true, initialDoc);
        return { ok: true };
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/email-already-in-use') {
          return {
            ok: false,
            error: `An account named "${params.name}" already exists. Switch to Sign In and enter your PIN.`,
          };
        }

        if (!isProviderUnavailableError(code)) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : 'Could not create account.',
          };
        }

        // Seamless local fallback when Email/Password provider isn't enabled or offline
        const localRes = await createAccount({
          name: params.name,
          pin: params.pin,
          startingQuotationNo: params.startingQuotationNo,
          importExistingData: params.importExistingData,
        });
        if (!localRes.ok) {
          return localRes;
        }
        setLocalAccounts(loadAccounts());
        hydrateStaffWorkspace(loadLocalBundleForUser(localRes.user), { isNewAccount: true });
        return { ok: true };
      }
    } finally {
      manualAuthInProgressRef.current = false;
    }
  };

  const handleSignInWithPin = async (params: {
    name: string;
    pin: string;
  }): Promise<{ ok: true } | { ok: false; error: string }> => {
    flushPendingWorkspaceSync();
    manualAuthInProgressRef.current = true;

    try {
      const normalizedTarget = normalizeAccountName(params.name);
      const localMatch = loadAccounts().find(
        (acc) => normalizeAccountName(acc.name) === normalizedTarget
      );

      const { email, password } = await deriveCloudAuthCredentials(params.name, params.pin);

      try {
        if (auth.currentUser) {
          await signOut(auth);
        }
        const cred = await signInWithEmailAndPassword(auth, email, password);
        const fallbackId =
          localMatch?.id || toSafeFirestoreId(`usr_${cred.user.uid.slice(0, 20)}`, 'usr');
        const pinHash = await hashPin(params.pin, fallbackId);

        const isAdminFlag = normalizedTarget === 'zynrizvi7';
        const account: UserAccount = localMatch || {
          id: fallbackId,
          name: params.name.trim(),
          pinHash,
          startingQuotationNo: '1',
          createdAt: new Date().toISOString(),
          role: isAdminFlag ? 'admin' : 'staff',
          isAdmin: isAdminFlag,
        };

        await bootstrapCloudAccountWorkspace(cred.user, account, false);
        return { ok: true };
      } catch (err) {
        const code = (err as { code?: string })?.code || '';

        if (isProviderUnavailableError(code)) {
          const localRes = await authenticateAccount(params.name, params.pin);
          if (!localRes.ok) {
            return localRes;
          }
          setLocalAccounts(loadAccounts());
          hydrateStaffWorkspace(loadLocalBundleForUser(localRes.user), { isNewAccount: false });
          return { ok: true };
        }

        // If user created this account locally first, transparently upgrade it to cloud if local PIN matches
        if (
          localMatch &&
          (code === 'auth/invalid-credential' ||
            code === 'auth/user-not-found' ||
            code === 'auth/wrong-password')
        ) {
          const candidateHash = await hashPin(params.pin, localMatch.id);
          if (candidateHash === localMatch.pinHash) {
            try {
              const created = await createUserWithEmailAndPassword(auth, email, password);
              await bootstrapCloudAccountWorkspace(created.user, localMatch, false);
              return { ok: true };
            } catch (upgradeErr) {
              const upgradeCode = (upgradeErr as { code?: string })?.code || '';
              if (isProviderUnavailableError(upgradeCode)) {
                setActiveUserId(localMatch.id);
                hydrateStaffWorkspace(loadLocalBundleForUser(localMatch), { isNewAccount: false });
                return { ok: true };
              }
              return { ok: false, error: 'Incorrect PIN. Please try again.' };
            }
          }
          return { ok: false, error: 'Incorrect PIN. Please try again.' };
        }

        if (
          code === 'auth/invalid-credential' ||
          code === 'auth/user-not-found' ||
          code === 'auth/wrong-password'
        ) {
          return {
            ok: false,
            error: localMatch
              ? 'Incorrect PIN. Please try again.'
              : 'Incorrect name or PIN. Please check or create a new account.',
          };
        }

        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Sign-in failed. Please try again.',
        };
      }
    } finally {
      manualAuthInProgressRef.current = false;
    }
  };

  const handleDeleteAccount = async (userId: string) => {
    const isDeletingActive = activeUserRef.current?.id === userId;
    const currentCloudUser = cloudUserRef.current;

    deleteAccount(userId);
    setLocalAccounts(loadAccounts());

    if (isDeletingActive) {
      if (currentCloudUser) {
        try {
          await deleteStaffProfileInCloud(currentCloudUser.uid, userId);
        } catch {
          // Best-effort cloud profile removal
        }
      }
      handleSignOutStaff();
    }
    showToast('Removed account');
  };

  const handleSignOutStaff = () => {
    flushPendingWorkspaceSync();
    if (prewarmTimerRef.current) {
      window.clearTimeout(prewarmTimerRef.current);
      prewarmTimerRef.current = null;
    }
    prewarmedPdfRef.current = null;
    setActiveUserId(null);
    hasEditedCurrentDocRef.current = false;
    setActiveUser(null);
    setWorkspaceUserId(null);
    setAccountModalOpen(false);
    setDrawerOpen(false);
    if (auth.currentUser) {
      void signOut(auth).catch(() => {
        // Ignore signOut error
      });
    }
  };

  // Pre-warm PDF strictly in browser RAM so clicking WhatsApp/Download executes near-instantly
  // without storing any PDF files on any website, server, or database.
  useEffect(() => {
    if (prewarmTimerRef.current) {
      window.clearTimeout(prewarmTimerRef.current);
      prewarmTimerRef.current = null;
    }
    if (!activeUser || isExporting || isSharingWhatsApp) return;

    const snapshot = quotation;
    const signature = buildQuotationPrintSignature(snapshot);
    if (prewarmedPdfRef.current?.signature === signature) return;

    prewarmTimerRef.current = window.setTimeout(() => {
      prewarmTimerRef.current = null;
      const sheetEl = exportSheetRef.current;
      if (!sheetEl) return;
      if (buildQuotationPrintSignature(quotationRef.current) !== signature) return;

      const promise = buildQuotationPdf(
        sheetEl,
        snapshot.client.name,
        snapshot.meta.quotationNo
      );
      const entry: {
        signature: string;
        promise: Promise<BuiltPdfResult>;
        result?: BuiltPdfResult;
      } = { signature, promise };
      prewarmedPdfRef.current = entry;

      void promise
        .then((built) => {
          if (prewarmedPdfRef.current === entry) {
            entry.result = built;
          }
        })
        .catch(() => {
          if (prewarmedPdfRef.current === entry) {
            prewarmedPdfRef.current = null;
          }
        });
    }, 450);

    return () => {
      if (prewarmTimerRef.current) {
        window.clearTimeout(prewarmTimerRef.current);
        prewarmTimerRef.current = null;
      }
    };
  }, [quotation, activeUser?.id, isExporting, isSharingWhatsApp]);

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

  const upsertSavedQuotation = (
    docToSave: QuotationDocument,
    options?: { skipActivePointerUpdate?: boolean }
  ): QuotationDocument => {
    const { totals } = calculateQuotation(
      docToSave.items,
      docToSave.meta.discount,
      docToSave.meta.vatPercent,
      docToSave.meta.deliveryCharges
    );
    const stampedDoc: QuotationDocument = {
      ...docToSave,
      updatedAt: new Date().toISOString(),
      summaryTotals: {
        grandTotal: totals.grandTotal,
        itemCount: docToSave.items.length,
      },
    };
    if (!activeUser) return stampedDoc;

    const targetSafeId = toSafeFirestoreId(stampedDoc.id, 'qt');
    setSavedQuotations((prev) => {
      const existingIdx = prev.findIndex(
        (item) => toSafeFirestoreId(item.id, 'qt') === targetSafeId
      );
      const next =
        existingIdx >= 0
          ? prev.map((item, idx) => (idx === existingIdx ? stampedDoc : item))
          : [stampedDoc, ...prev];
      saveQuotationsList(activeUser.id, next);
      return next;
    });

    if (cloudUser) {
      void syncQuotationRecordToCloud(cloudUser.uid, activeUser.id, stampedDoc, {
        toastOnError: true,
      });
      if (!options?.skipActivePointerUpdate) {
        void runTrackedCloudWrite(() =>
          updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, {
            activeQuotationId: targetSafeId,
          })
        );
      }
    }

    return stampedDoc;
  };

  const resetEditorAfterPdfExport = (
    exportedDoc: QuotationDocument,
    nextNo: string
  ) => {
    if (!activeUser) return;
    const todayStr = formatSlashDate(new Date());
    lastKnownTodayRef.current = todayStr;
    globalCounterRef.current = nextNo;

    const blankBase = createBlankQuotation(sellerDefaults, nextNo);
    const freshDoc: QuotationDocument = {
      ...blankBase,
      client: {
        name: '',
        address: '',
        trn: '',
      },
      items: blankBase.items,
      meta: {
        ...blankBase.meta,
        date: todayStr,
        vatPercent: exportedDoc.meta.vatPercent,
        quotationNo: nextNo,
      },
    };

    prewarmedPdfRef.current = null;
    hasEditedCurrentDocRef.current = false;
    quotationRef.current = freshDoc;
    setNextQuotationNo(nextNo);
    saveNextQuotationNumber(activeUser.id, nextNo);
    setQuotation(freshDoc);
    saveActiveDraft(activeUser.id, freshDoc);
    goToStep(1);
  };

  const handleResetDraft = () => {
    if (!activeUser) return;
    const todayStr = formatSlashDate(new Date());
    lastKnownTodayRef.current = todayStr;
    const currentNo = globalCounterRef.current || nextQuotationNo || '1';
    const blankBase = createBlankQuotation(sellerDefaults, currentNo);
    const freshDoc: QuotationDocument = {
      ...blankBase,
      meta: {
        ...blankBase.meta,
        date: todayStr,
        quotationNo: currentNo,
      },
    };
    prewarmedPdfRef.current = null;
    hasEditedCurrentDocRef.current = false;
    quotationRef.current = freshDoc;
    setQuotation(freshDoc);
    saveActiveDraft(activeUser.id, freshDoc);
    goToStep(1);
    showToast(`Started clean draft for Quotation #${currentNo}`);
  };

  const handleAdminSetGlobalCounter = async (requestedNum: number) => {
    if (!activeUser || !isUserAdmin(activeUser)) return;
    const safeNum = Math.min(9999999, Math.max(1, Math.floor(Number(requestedNum) || 1)));
    const numStr = String(safeNum);
    setIsUpdatingCounter(true);
    try {
      globalCounterRef.current = numStr;
      setNextQuotationNo(numStr);
      saveNextQuotationNumber(activeUser.id, numStr);
      setQuotation((prev) => {
        const updated = {
          ...prev,
          updatedAt: new Date().toISOString(),
          meta: {
            ...prev.meta,
            quotationNo: numStr,
          },
        };
        quotationRef.current = updated;
        return updated;
      });

      if (cloudUser) {
        const ok = await runTrackedCloudWrite(
          () => setGlobalQuotationCounter(safeNum, activeUser.id, activeUser.name).then(() => undefined),
          { toastOnError: true }
        );
        if (!ok) return;
      }

      const existsInHistory = savedQuotationsRef.current.some(
        (q) => q.meta.quotationNo === numStr || toSafeFirestoreId(q.id, 'qt') === numStr
      );
      if (existsInHistory) {
        showToast(
          `Counter set to #${numStr}. Delete #${numStr} from History if you want to reuse #${numStr}.`
        );
      } else {
        showToast(`Quotation Number set to #${numStr}`);
      }
    } finally {
      setIsUpdatingCounter(false);
    }
  };

  const resolvePrewarmedPdf = async (
    targetDoc: QuotationDocument
  ): Promise<BuiltPdfResult | null> => {
    const entry = prewarmedPdfRef.current;
    if (!entry) return null;
    if (entry.signature !== buildQuotationPrintSignature(targetDoc)) return null;
    if (entry.result) return entry.result;
    try {
      return await entry.promise;
    } catch {
      return null;
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeUser || !exportSheetRef.current || isExporting) return;
    if (!navigator.onLine || !cloudUser) {
      showToast('Live database connection required to claim quotation and generate PDF.', 'error');
      return;
    }

    setIsExporting(true);
    try {
      const currentDoc = quotationRef.current;
      const todayStr = formatSlashDate(new Date());
      const adminUser = isUserAdmin(activeUser);
      const parsedPreferred = parseInt(currentDoc.meta.quotationNo, 10);
      const preferredNumber =
        adminUser && Number.isFinite(parsedPreferred) && parsedPreferred >= 1
          ? parsedPreferred
          : undefined;

      setPendingCloudWrites((count) => count + 1);
      setSyncError(null);
      let claimOutcome: { claimedQuotationNo: string; nextQuotationNo: string };
      try {
        claimOutcome = await atomicClaimAndSaveQuotation({
          quotationDoc: {
            ...currentDoc,
            meta: {
              ...currentDoc.meta,
              date: todayStr,
            },
          },
          staffId: activeUser.id,
          staffName: activeUser.name,
          preferredNumber,
        });
        setLastSyncedAt(new Date().toISOString());
        setServerSnapshotConfirmed(true);
      } finally {
        setPendingCloudWrites((count) => Math.max(0, count - 1));
      }

      const { claimedQuotationNo, nextQuotationNo: followingNo } = claimOutcome;

      const claimedDoc: QuotationDocument = {
        ...currentDoc,
        meta: {
          ...currentDoc.meta,
          date: todayStr,
          quotationNo: claimedQuotationNo,
        },
        staffId: activeUser.id,
        staffName: activeUser.name,
      };

      const prebuilt = await resolvePrewarmedPdf(claimedDoc);
      if (!prebuilt) {
        // Update current sheet DOM so PDF export renders claimed quotation number and today's local date
        quotationRef.current = claimedDoc;
        setQuotation(claimedDoc);
        await new Promise((resolve) => setTimeout(resolve, 80));
      }

      const built = await downloadInvoicePdf(
        exportSheetRef.current,
        claimedDoc.client.name,
        claimedQuotationNo,
        prebuilt
      );

      resetEditorAfterPdfExport(claimedDoc, followingNo);

      showToast(
        `Downloaded ${built.filename} · Quotation #${claimedQuotationNo} saved`,
        'success',
        canSharePdfFile(built.file)
          ? {
              actionLabel: 'Share / Open',
              shareFile: built.file,
              shareTitle: `${claimedDoc.seller.documentTitle || 'Quotation'} #${claimedQuotationNo}`,
              shareText: formatWhatsAppSummary(claimedDoc),
            }
          : undefined
      );
    } catch (err) {
      console.error('PDF export failed:', err);
      showToast('PDF export failed. Please check database connection.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (!activeUser || !exportSheetRef.current || isExporting || isSharingWhatsApp) return;
    if (!navigator.onLine || !cloudUser) {
      showToast('Live database connection required to claim quotation and share on WhatsApp.', 'error');
      return;
    }

    setIsSharingWhatsApp(true);
    try {
      const currentDoc = quotationRef.current;
      const todayStr = formatSlashDate(new Date());
      const adminUser = isUserAdmin(activeUser);
      const parsedPreferred = parseInt(currentDoc.meta.quotationNo, 10);
      const preferredNumber =
        adminUser && Number.isFinite(parsedPreferred) && parsedPreferred >= 1
          ? parsedPreferred
          : undefined;

      setPendingCloudWrites((count) => count + 1);
      setSyncError(null);
      let claimOutcome: { claimedQuotationNo: string; nextQuotationNo: string };
      try {
        claimOutcome = await atomicClaimAndSaveQuotation({
          quotationDoc: {
            ...currentDoc,
            meta: {
              ...currentDoc.meta,
              date: todayStr,
            },
          },
          staffId: activeUser.id,
          staffName: activeUser.name,
          preferredNumber,
        });
        setLastSyncedAt(new Date().toISOString());
        setServerSnapshotConfirmed(true);
      } finally {
        setPendingCloudWrites((count) => Math.max(0, count - 1));
      }

      const { claimedQuotationNo, nextQuotationNo: followingNo } = claimOutcome;

      const claimedDoc: QuotationDocument = {
        ...currentDoc,
        meta: {
          ...currentDoc.meta,
          date: todayStr,
          quotationNo: claimedQuotationNo,
        },
        staffId: activeUser.id,
        staffName: activeUser.name,
      };

      const prebuilt = await resolvePrewarmedPdf(claimedDoc);
      if (!prebuilt) {
        quotationRef.current = claimedDoc;
        setQuotation(claimedDoc);
        await new Promise((resolve) => setTimeout(resolve, 80));
      }

      const summary = formatWhatsAppSummary(claimedDoc);
      const outcome = await shareQuotationOnWhatsApp(
        exportSheetRef.current,
        claimedDoc,
        prebuilt
      );

      resetEditorAfterPdfExport(claimedDoc, followingNo);

      if (outcome.status === 'native-shared') {
        showToast(`Sent ${outcome.filename} to WhatsApp · Quotation #${claimedQuotationNo}`);
      } else if (outcome.status === 'cancelled') {
        showToast(`Saved Quotation #${claimedQuotationNo} to History`);
      } else {
        setWhatsAppModal({
          isOpen: true,
          filename: outcome.filename,
          quotationNo: claimedQuotationNo,
          message: summary,
          pdfFile: outcome.file,
          pdfBlob: outcome.blob,
          previewDataUrl: outcome.previewDataUrl,
          gestureBlocked: outcome.status === 'gesture-blocked',
        });
        showToast(`PDF ready (${outcome.filename}) · Quotation #${claimedQuotationNo}`);
      }
    } catch (err) {
      console.error('WhatsApp PDF share failed:', err);
      showToast('Could not complete WhatsApp share. Please check connection.', 'error');
    } finally {
      setIsSharingWhatsApp(false);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const resolveFullQuotationDoc = async (doc: QuotationDocument): Promise<QuotationDocument> => {
    if (doc.items.length > 0) {
      return doc;
    }
    const safeId = toSafeFirestoreId(doc.id, 'qt');
    const summaryFromRef = cloudQuotationSummariesRef.current.find((s) => s.id === safeId);
    const fallbackSummary: CloudQuotationSummary = summaryFromRef || {
      id: safeId,
      updatedAt: doc.updatedAt,
      seller: doc.seller,
      client: doc.client,
      meta: doc.meta,
      subtotal: doc.summaryTotals?.grandTotal ?? 0,
      grandTotal: doc.summaryTotals?.grandTotal ?? 0,
      itemCount: doc.summaryTotals?.itemCount ?? 0,
      staffId: doc.staffId,
      staffName: doc.staffName,
    };
    if (cloudUser) {
      return fetchGlobalQuotationWithItems(fallbackSummary);
    }
    return doc;
  };

  const handleInspectSavedQuotation = async (
    docToInspect: QuotationDocument
  ): Promise<QuotationDocument> => {
    const fullDoc = await resolveFullQuotationDoc(docToInspect);
    if (activeUser && fullDoc.items.length > 0 && docToInspect.items.length === 0) {
      const safeTargetId = toSafeFirestoreId(fullDoc.id, 'qt');
      setSavedQuotations((prev) => {
        const next = prev.map((q) =>
          toSafeFirestoreId(q.id, 'qt') === safeTargetId ? fullDoc : q
        );
        saveQuotationsList(activeUser.id, next);
        return next;
      });
    }
    return fullDoc;
  };

  const handleDuplicateSavedQuotation = async (docToReuse: QuotationDocument) => {
    if (!activeUser) return;
    const fullDoc = await resolveFullQuotationDoc(docToReuse);
    const liveNo = globalCounterRef.current || nextQuotationNo || '1';
    const todayStr = formatSlashDate(new Date());
    const blankBase = createBlankQuotation(sellerDefaults, liveNo);
    const clonedItems =
      fullDoc.items.length > 0
        ? fullDoc.items.map((item, idx) => ({
            ...item,
            id: `item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          }))
        : blankBase.items;

    const duplicatedDoc: QuotationDocument = {
      ...blankBase,
      client: {
        name: fullDoc.client.name || '',
        address: fullDoc.client.address || '',
        trn: fullDoc.client.trn || '',
      },
      items: clonedItems,
      meta: {
        ...blankBase.meta,
        quotationNo: liveNo,
        date: todayStr,
        discount: fullDoc.meta.discount || 0,
        vatPercent: Number.isFinite(fullDoc.meta.vatPercent) ? fullDoc.meta.vatPercent : 5,
        deliveryCharges: fullDoc.meta.deliveryCharges || 0,
      },
    };

    hasEditedCurrentDocRef.current = true;
    quotationRef.current = duplicatedDoc;
    setQuotation(duplicatedDoc);
    saveActiveDraft(activeUser.id, duplicatedDoc);
    setDrawerOpen(false);
    goToStep(3);
    showToast(`Copied items & client from #${fullDoc.meta.quotationNo} into Quotation #${liveNo}`);
  };

  const handleExportSavedPdf = async (docToExport: QuotationDocument) => {
    if (isExportingSavedPdf || isSharingSavedWhatsApp) return;
    setIsExportingSavedPdf(true);
    try {
      const fullDoc = await resolveFullQuotationDoc(docToExport);
      setSavedExportDoc(fullDoc);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => {
          window.setTimeout(resolve, 90);
        })
      );
      if (!savedExportSheetRef.current) {
        showToast('Could not prepare historical PDF sheet.', 'error');
        return;
      }
      const built = await downloadInvoicePdf(
        savedExportSheetRef.current,
        fullDoc.client.name,
        fullDoc.meta.quotationNo
      );
      showToast(
        `Downloaded ${built.filename}`,
        'success',
        canSharePdfFile(built.file)
          ? {
              actionLabel: 'Share / Open',
              shareFile: built.file,
              shareTitle: `${fullDoc.seller.documentTitle || 'Quotation'} #${fullDoc.meta.quotationNo}`,
              shareText: formatWhatsAppSummary(fullDoc),
            }
          : undefined
      );
    } catch (err) {
      console.error('Saved PDF export failed:', err);
      showToast('Failed to export saved quotation PDF.', 'error');
    } finally {
      setIsExportingSavedPdf(false);
      setSavedExportDoc(null);
    }
  };

  const handleShareSavedWhatsApp = async (docToShare: QuotationDocument) => {
    if (isExportingSavedPdf || isSharingSavedWhatsApp) return;
    setIsSharingSavedWhatsApp(true);
    try {
      const fullDoc = await resolveFullQuotationDoc(docToShare);
      setSavedExportDoc(fullDoc);
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => {
          window.setTimeout(resolve, 90);
        })
      );
      if (!savedExportSheetRef.current) {
        showToast('Could not prepare quotation sheet for WhatsApp.', 'error');
        return;
      }
      const summary = formatWhatsAppSummary(fullDoc);
      const outcome = await shareQuotationOnWhatsApp(savedExportSheetRef.current, fullDoc);
      if (outcome.status === 'native-shared') {
        showToast(`Sent ${outcome.filename} to WhatsApp`);
      } else if (outcome.status !== 'cancelled') {
        setDrawerOpen(false);
        setWhatsAppModal({
          isOpen: true,
          filename: outcome.filename,
          quotationNo: fullDoc.meta.quotationNo,
          message: summary,
          pdfFile: outcome.file,
          pdfBlob: outcome.blob,
          previewDataUrl: outcome.previewDataUrl,
          gestureBlocked: outcome.status === 'gesture-blocked',
        });
      }
    } catch (err) {
      console.error('Saved WhatsApp PDF share failed:', err);
      showToast('Could not prepare WhatsApp PDF share.', 'error');
    } finally {
      setIsSharingSavedWhatsApp(false);
      setSavedExportDoc(null);
    }
  };

  const handleDeleteSavedQuotation = async (id: string) => {
    if (!activeUser || !isUserAdmin(activeUser)) {
      showToast('Only Admin (Zynrizvi7) can delete history.', 'error');
      return;
    }
    const safeId = toSafeFirestoreId(id, 'qt');
    const previousList = savedQuotationsRef.current;
    removePendingUploadId(activeUser.id, safeId);
    const nextList = previousList.filter((item) => toSafeFirestoreId(item.id, 'qt') !== safeId);
    setSavedQuotations(nextList);
    saveQuotationsList(activeUser.id, nextList);

    if (cloudUser) {
      const ok = await runTrackedCloudWrite(() => deleteGlobalQuotation(id));
      if (!ok) {
        setSavedQuotations(previousList);
        saveQuotationsList(activeUser.id, previousList);
        showToast('Failed to delete quotation from database. Please check connection.', 'error');
        return;
      }
    }
    showToast(`Deleted Quotation #${id}`);
  };

  const handleAdminClearAllHistory = async () => {
    if (!activeUser || !isUserAdmin(activeUser)) return;
    if (cloudUser) {
      const ok = await runTrackedCloudWrite(() =>
        clearAllGlobalQuotationsAndResetCounter(activeUser.id, activeUser.name)
      );
      if (!ok) {
        showToast('Could not clear history in database. Please check connection.', 'error');
        return;
      }
    }
    globalCounterRef.current = '1';
    setSavedQuotations([]);
    saveQuotationsList(activeUser.id, []);
    setNextQuotationNo('1');
    saveNextQuotationNumber(activeUser.id, '1');
    setQuotation((prev) => {
      const updated = {
        ...prev,
        updatedAt: new Date().toISOString(),
        meta: {
          ...prev.meta,
          quotationNo: '1',
        },
      };
      quotationRef.current = updated;
      return updated;
    });
    showToast('History cleared & Quotation Number reset to #1');
  };

  const handleSaveClientPreset = (client: ClientDetails) => {
    if (!activeUser || !client.name.trim()) return;
    const currentList = savedClientsRef.current;
    const existingIdx = currentList.findIndex(
      (c) => c.client.name.trim().toLowerCase() === client.name.trim().toLowerCase()
    );
    const savedEntry: SavedClientPreset = {
      id: existingIdx >= 0 ? currentList[existingIdx].id : `client-${Date.now()}`,
      client: { ...client },
    };
    const nextList =
      existingIdx >= 0
        ? currentList.map((c, idx) => (idx === existingIdx ? savedEntry : c))
        : [savedEntry, ...currentList];

    savedClientsRef.current = nextList;
    setSavedClients(nextList);
    saveClientsList(activeUser.id, nextList);

    if (cloudUser) {
      void runTrackedCloudWrite(() => saveClientToCloud(cloudUser.uid, activeUser.id, savedEntry));
    }
    showToast(`Saved client "${client.name}"`);
  };

  const handleApplyClientPreset = (client: ClientDetails) => {
    hasEditedCurrentDocRef.current = true;
    setQuotation((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      client: { ...client },
    }));
    goToStep(2);
    showToast(`Applied client "${client.name}"`);
  };

  const handleDeleteClientPreset = (id: string) => {
    if (!activeUser) return;
    setSavedClients((prev) => {
      const next = prev.filter((c) => c.id !== id);
      saveClientsList(activeUser.id, next);
      return next;
    });
    if (cloudUser) {
      void runTrackedCloudWrite(() => deleteClientFromCloud(cloudUser.uid, activeUser.id, id));
    }
    showToast('Removed saved client');
  };

  const handleAutoSaveCompanyDefaults = (seller: SellerProfile) => {
    if (!activeUser) return;
    setSellerDefaults(seller);
    saveSellerProfile(activeUser.id, seller);

    if (!cloudUser) return;
    const sig = buildSellerSyncSignature(seller);
    if (sig === lastSyncedSellerSigRef.current) return;

    if (sellerSyncTimerRef.current !== null) {
      window.clearTimeout(sellerSyncTimerRef.current);
    }
    const ownerUid = cloudUser.uid;
    const staffId = activeUser.id;
    sellerSyncTimerRef.current = window.setTimeout(() => {
      sellerSyncTimerRef.current = null;
      lastSyncedSellerSigRef.current = sig;
      void runTrackedCloudWrite(() =>
        updateStaffProfileSettingsInCloud(ownerUid, staffId, { seller })
      ).then((ok) => {
        if (!ok) lastSyncedSellerSigRef.current = '';
      });
    }, 1200);
  };

  const handleSaveCompanyDefaults = (seller: SellerProfile) => {
    if (!activeUser) return;
    if (sellerSyncTimerRef.current !== null) {
      window.clearTimeout(sellerSyncTimerRef.current);
      sellerSyncTimerRef.current = null;
    }
    setSellerDefaults(seller);
    saveSellerProfile(activeUser.id, seller);

    if (cloudUser) {
      const sig = buildSellerSyncSignature(seller);
      lastSyncedSellerSigRef.current = sig;
      void runTrackedCloudWrite(() =>
        updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, { seller })
      ).then((ok) => {
        if (!ok) lastSyncedSellerSigRef.current = '';
      });
    }
    showToast('Saved company branding defaults');
  };

  const handleResetCompanyDefaults = () => {
    if (!activeUser) return;
    if (sellerSyncTimerRef.current !== null) {
      window.clearTimeout(sellerSyncTimerRef.current);
      sellerSyncTimerRef.current = null;
    }
    setSellerDefaults(DEFAULT_SELLER_PROFILE);
    saveSellerProfile(activeUser.id, DEFAULT_SELLER_PROFILE);
    hasEditedCurrentDocRef.current = true;
    setQuotation((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      seller: { ...DEFAULT_SELLER_PROFILE },
    }));
    if (cloudUser) {
      lastSyncedSellerSigRef.current = buildSellerSyncSignature(DEFAULT_SELLER_PROFILE);
      void runTrackedCloudWrite(() =>
        updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, {
          seller: DEFAULT_SELLER_PROFILE,
        })
      ).then((ok) => {
        if (!ok) lastSyncedSellerSigRef.current = '';
      });
    }
    showToast('Restored default Zahrat Al Nouf profile');
  };

  const handleCloudPhoneSave = (phone: string) => {
    if (!cloudUser || !activeUser) return;
    if (phoneSyncTimerRef.current !== null) {
      window.clearTimeout(phoneSyncTimerRef.current);
    }
    const ownerUid = cloudUser.uid;
    const staffId = activeUser.id;
    phoneSyncTimerRef.current = window.setTimeout(() => {
      phoneSyncTimerRef.current = null;
      void runTrackedCloudWrite(() =>
        updateStaffProfileSettingsInCloud(ownerUid, staffId, {
          lastWhatsappPhone: phone.slice(0, 32),
        })
      );
    }, 800);
  };

  const syncStatus: CloudSyncState = !cloudUser
    ? 'local-only'
    : pendingCloudWrites > 0 || snapshotHasPendingWrites
      ? 'syncing'
      : !isOnline
        ? 'offline'
        : syncError || pendingUploadIds.length > 0
          ? 'error'
          : serverSnapshotConfirmed || lastSyncedAt
            ? 'synced'
            : 'syncing';

  const activeBundle = activeUser
    ? cloudStaffBundles.find((b) => b.account.id === activeUser.id)
    : undefined;
  const isAdmin = isUserAdmin(activeUser);
  const trimmedQuotationNo = quotation.meta.quotationNo.trim();
  const quotationNumberCollision =
    isAdmin &&
    Boolean(trimmedQuotationNo) &&
    savedQuotations.some(
      (q) =>
        q.meta.quotationNo === trimmedQuotationNo ||
        toSafeFirestoreId(q.id, 'qt') === trimmedQuotationNo
    );

  if (!authReady || (cloudUser && isBootstrappingCloud && !activeUser)) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="no-print min-h-screen w-full flex items-center justify-center p-4 studio-desk-bg text-slate-900 dark:text-slate-100">
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden min-w-[270px]"
          >
            <div className="h-1 bg-gradient-to-r from-[#0A1238] via-[#FF5E00] to-[#0A1238]" />
            <div className="px-6 py-5 flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-[#0A1238]/10 dark:bg-[#FF5E00]/15 text-[#0A1238] dark:text-[#FF5E00] flex items-center justify-center shrink-0">
                <Cloud className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <div className="text-sm font-bold font-display">Loading Studio Workspace</div>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF5E00]" />
                  <span>Restoring your quotations...</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </MotionConfig>
    );
  }

  if (!activeUser) {
    return (
      <MotionConfig reducedMotion="user">
        <AccountModal
          mode="gate"
          isOpen
          localAccounts={localAccounts}
          activeUser={null}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onSignInWithPin={handleSignInWithPin}
          onCreateAccountWithPin={handleCreateAccountWithPin}
          onDeleteAccount={handleDeleteAccount}
          onSignOutStaff={handleSignOutStaff}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen w-full max-w-full overflow-x-hidden flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
        {/* Top Bar (Clean 3-zone contract, hidden on print) */}
        <header className="no-print relative h-14 w-full max-w-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 xl:px-6 flex items-center justify-between gap-2 sm:gap-4 shrink-0 overflow-hidden">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] bg-[#FF5E00]"
          />
          {/* Zone 1: Clean Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              goToStep(1);
            }}
            className="inline-flex items-baseline gap-2 text-sm sm:text-base font-bold tracking-tight text-[#0A1238] dark:text-slate-100 hover:text-[#FF5E00] dark:hover:text-[#FF5E00] transition-colors truncate min-w-0 font-display"
          >
            <span className="truncate">Zahrat Al Nouf</span>
            <span className="hidden xl:inline text-xs font-medium text-slate-400 dark:text-slate-500">
              Quotation Studio
            </span>
          </a>

          {/* Zone 2: Focused 5-Item Navigation Links */}
          <nav className="hidden lg:flex items-center gap-4 xl:gap-5 text-xs xl:text-sm font-medium text-slate-600 dark:text-slate-400 h-full min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => goToStep(1)}
              className={`relative h-full inline-flex items-center whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                step === 1 || step === 2
                  ? 'text-[#0A1238] dark:text-white font-semibold'
                  : 'hover:text-[#0A1238] dark:hover:text-slate-100'
              }`}
            >
              Wizard
              {(step === 1 || step === 2) && (
                <motion.span
                  layoutId="nav-active-underline"
                  transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                  className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-t-full bg-[#FF5E00]"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => goToStep(3)}
              className={`relative h-full inline-flex items-center whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                step === 3
                  ? 'text-[#0A1238] dark:text-white font-semibold'
                  : 'hover:text-[#0A1238] dark:hover:text-slate-100'
              }`}
            >
              Items ({quotation.items.length})
              {step === 3 && (
                <motion.span
                  layoutId="nav-active-underline"
                  transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                  className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-t-full bg-[#FF5E00]"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => goToStep(4)}
              className={`relative h-full inline-flex items-center whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                step === 4
                  ? 'text-[#0A1238] dark:text-white font-semibold'
                  : 'hover:text-[#0A1238] dark:hover:text-slate-100'
              }`}
            >
              Company
              {step === 4 && (
                <motion.span
                  layoutId="nav-active-underline"
                  transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                  className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-t-full bg-[#FF5E00]"
                />
              )}
            </button>
            <button
              type="button"
              onClick={() => openDrawer('quotations')}
              className="h-full inline-flex items-center whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              History ({savedQuotations.length})
            </button>
            <button
              type="button"
              onClick={() => openDrawer('clients')}
              className="h-full inline-flex items-center whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
            >
              Clients ({savedClients.length})
            </button>
          </nav>

          {/* Zone 3: Workspace Utilities & Primary Export CTAs */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              title={`Active Account: ${activeUser.name}${isAdmin ? ' (Admin)' : ''}`}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer max-w-[160px]"
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="truncate">{activeUser.name}</span>
              {isAdmin && (
                <span className="text-[10px] font-bold uppercase tracking-wide text-[#FF5E00] shrink-0">
                  Admin
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setSyncPopoverOpen((prev) => !prev)}
              aria-expanded={syncPopoverOpen}
              aria-label="Database sync status"
              title="Click to check database sync details"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 sm:px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                syncStatus === 'synced'
                  ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60'
                  : syncStatus === 'syncing'
                    ? 'border-blue-200 dark:border-blue-900/70 bg-blue-50/70 dark:bg-blue-950/35 text-blue-700 dark:text-blue-300 hover:bg-blue-100/80 dark:hover:bg-blue-950/60'
                    : syncStatus === 'error'
                      ? 'border-red-200 dark:border-red-900/70 bg-red-50/70 dark:bg-red-950/35 text-red-700 dark:text-red-300 hover:bg-red-100/80 dark:hover:bg-red-950/60'
                      : 'border-amber-200 dark:border-amber-900/70 bg-amber-50/70 dark:bg-amber-950/35 text-amber-700 dark:text-amber-300 hover:bg-amber-100/80 dark:hover:bg-amber-950/60'
              }`}
            >
              {syncStatus === 'synced' && (
                <>
                  <Cloud className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden min-[460px]:inline">Synced</span>
                </>
              )}
              {syncStatus === 'syncing' && (
                <>
                  <RefreshCw className="w-3 h-3 shrink-0 animate-spin" />
                  <span className="hidden min-[460px]:inline">Syncing</span>
                </>
              )}
              {syncStatus === 'offline' && (
                <>
                  <WifiOff className="w-3 h-3 shrink-0" />
                  <span className="hidden min-[460px]:inline">Offline</span>
                </>
              )}
              {syncStatus === 'error' && (
                <>
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{pendingUploadIds.length > 0 ? `Unsynced (${pendingUploadIds.length})` : 'Sync Error'}</span>
                </>
              )}
              {syncStatus === 'local-only' && (
                <>
                  <CloudOff className="w-3 h-3 shrink-0" />
                  <span>Local</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>
            <PWAInstallButton />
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1238] hover:bg-[#13205a] dark:bg-[#FF5E00] dark:hover:bg-[#e55400] px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-xs font-semibold text-white disabled:opacity-60 transition-colors shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">{isExporting ? '...' : 'PDF'}</span>
              <span className="hidden sm:inline">
                {isExporting ? 'Generating...' : 'Download PDF'}
              </span>
            </motion.button>
          </div>
        </header>

        {/* Database Sync Status Details Popover */}
        <AnimatePresence>
          {syncPopoverOpen && (
            <>
              <div
                className="no-print fixed inset-0 z-40"
                onClick={() => setSyncPopoverOpen(false)}
                aria-hidden="true"
              />
              <motion.div
                role="dialog"
                aria-label="Database sync status details"
                initial={{ opacity: 0, y: -8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                className="no-print fixed top-16 right-3 sm:right-6 z-50 w-[min(320px,calc(100vw-1.5rem))] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
              >
                <div className="h-1 bg-gradient-to-r from-[#0A1238] via-[#FF5E00] to-[#0A1238]" />
                <div className="p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                      syncStatus === 'synced'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : syncStatus === 'syncing'
                          ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                          : syncStatus === 'error'
                            ? 'bg-red-500/15 text-red-600 dark:text-red-400'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {syncStatus === 'synced' && <CheckCircle2 className="w-4 h-4" />}
                    {syncStatus === 'syncing' && <RefreshCw className="w-4 h-4 animate-spin" />}
                    {syncStatus === 'offline' && <WifiOff className="w-4 h-4" />}
                    {syncStatus === 'error' && <AlertCircle className="w-4 h-4" />}
                    {syncStatus === 'local-only' && <CloudOff className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {syncStatus === 'synced' && 'Synced with Database'}
                      {syncStatus === 'syncing' && 'Syncing with Database...'}
                      {syncStatus === 'offline' && 'Offline — Saved on Device'}
                      {syncStatus === 'error' && 'Database Sync Attention Needed'}
                      {syncStatus === 'local-only' && 'Local Storage Only'}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      {syncStatus === 'synced' &&
                        'Saved PDFs, WhatsApp quotations, clients, and company defaults are synced across devices.'}
                      {syncStatus === 'syncing' &&
                        'Updating your cloud database. Please keep this tab open a moment.'}
                      {syncStatus === 'offline' &&
                        'Internet connection is unavailable. Exported quotations will sync automatically once back online.'}
                      {syncStatus === 'error' &&
                        (syncError ||
                          `${pendingUploadIds.length} exported quotation(s) could not reach the database yet.`)}
                      {syncStatus === 'local-only' &&
                        'This account is stored on this device only. Create or sign in with your PIN while online to sync across devices.'}
                    </p>
                  </div>
                </div>

                {(lastSyncedAt || pendingUploadIds.length > 0) && (
                  <div className="rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 px-3 py-2 text-[11px] space-y-1">
                    {lastSyncedAt && (
                      <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                        <span>Last Synced</span>
                        <span className="font-mono-tabular font-semibold">
                          {new Date(lastSyncedAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </div>
                    )}
                    {pendingUploadIds.length > 0 && (
                      <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
                        <span>Waiting to Sync</span>
                        <span className="font-mono-tabular font-semibold">
                          {pendingUploadIds.length} quotation{pendingUploadIds.length === 1 ? '' : 's'}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2">
                  {syncStatus === 'local-only' ? (
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      onClick={() => {
                        setSyncPopoverOpen(false);
                        setAccountModalOpen(true);
                      }}
                      className="rounded-lg bg-[#0A1238] hover:bg-[#13205a] dark:bg-[#FF5E00] dark:hover:bg-[#e55400] px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer"
                    >
                      Manage Account
                    </motion.button>
                  ) : (
                    <motion.button
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      disabled={syncStatus === 'syncing'}
                      onClick={() => void retryPendingCloudSync(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1238] hover:bg-[#13205a] dark:bg-[#FF5E00] dark:hover:bg-[#e55400] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                      />
                      {syncStatus === 'syncing' ? 'Syncing...' : 'Sync Now'}
                    </motion.button>
                  )}
                </div>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>

        {/* Mobile Edit/Preview Switcher */}
        <div className="no-print lg:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 py-2 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70">
            <button
              type="button"
              onClick={() => setMobilePane('edit')}
              className={`relative flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mobilePane === 'edit'
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {mobilePane === 'edit' && (
                <motion.span
                  layoutId="mobile-pane-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                  className="absolute inset-0 rounded-lg bg-[#0A1238] dark:bg-[#FF5E00] shadow-sm"
                />
              )}
              <FileEdit className="relative z-10 w-3.5 h-3.5" />
              <span className="relative z-10">Step {step} of 4</span>
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('preview')}
              className={`relative flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mobilePane === 'preview'
                  ? 'text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {mobilePane === 'preview' && (
                <motion.span
                  layoutId="mobile-pane-pill"
                  transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                  className="absolute inset-0 rounded-lg bg-[#0A1238] dark:bg-[#FF5E00] shadow-sm"
                />
              )}
              <Eye className="relative z-10 w-3.5 h-3.5" />
              <span className="relative z-10">Preview A4 PDF</span>
            </button>
          </div>
        </div>

        {/* Main Split Workspace (Strict Viewport Containment) */}
        <main className="no-print flex-1 w-full max-w-full flex flex-col lg:flex-row min-h-0 min-w-0 overflow-hidden lg:h-[calc(100vh-3.5rem)]">
          {/* Left: 4-Step Wizard Workbench */}
          <div
            className={`w-full min-w-0 shrink-0 lg:h-full overflow-hidden transition-[width] duration-200 ease-out ${
              isWideEditorStep ? 'lg:w-[57%] xl:w-[660px]' : 'lg:w-[49%] xl:w-[540px]'
            } ${mobilePane === 'edit' ? 'block flex-1 lg:flex-none' : 'hidden lg:block'}`}
          >
            <InvoiceEditor
              step={step}
              direction={direction}
              onGoToStep={goToStep}
              invoice={quotation}
              onChangeInvoice={handleQuotationChange}
              savedClients={savedClients}
              onSaveClientPreset={handleSaveClientPreset}
              onOpenDrawer={openDrawer}
              onAutoSaveCompanyDefaults={handleAutoSaveCompanyDefaults}
              onSaveCompanyDefaults={handleSaveCompanyDefaults}
              onResetCompanyDefaults={handleResetCompanyDefaults}
              onDownloadPdf={handleDownloadPdf}
              onShareWhatsApp={handleShareWhatsApp}
              onPrintPdf={handlePrintPdf}
              isExporting={isExporting}
              isSharingWhatsApp={isSharingWhatsApp}
              activeUserName={activeUser.name}
              isAdmin={isAdmin}
              isUpdatingCounter={isUpdatingCounter}
              quotationNumberCollision={quotationNumberCollision}
              onAdminSetGlobalCounter={handleAdminSetGlobalCounter}
              onResetDraft={handleResetDraft}
              onOpenAccountModal={() => setAccountModalOpen(true)}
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
                <span className="font-semibold text-[#0A1238] dark:text-slate-100 whitespace-nowrap">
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
                      className={`relative px-2 sm:px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        zoomMode === opt.value
                          ? 'text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:text-[#0A1238] dark:hover:text-slate-200'
                      }`}
                    >
                      {zoomMode === opt.value && (
                        <motion.span
                          layoutId="zoom-active-pill"
                          transition={{ type: 'spring', stiffness: 480, damping: 34 }}
                          className="absolute inset-0 rounded-md bg-[#0A1238] dark:bg-[#FF5E00] shadow-sm"
                        />
                      )}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  ))}
                </div>

                <motion.button
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 sm:px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-[#0A1238]/40 dark:hover:border-[#FF5E00]/50 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                  className="shadow-[0_22px_54px_rgba(10,18,56,0.28)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.8)] ring-1 ring-[#0A1238]/10 dark:ring-white/10 origin-top-left bg-white transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]"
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
          onInspectSavedQuotation={handleInspectSavedQuotation}
          onDuplicateSavedQuotation={handleDuplicateSavedQuotation}
          onExportSavedPdf={handleExportSavedPdf}
          isExportingSavedPdf={isExportingSavedPdf}
          onShareSavedWhatsApp={handleShareSavedWhatsApp}
          isSharingSavedWhatsApp={isSharingSavedWhatsApp}
          onDeleteSavedQuotation={(id) => void handleDeleteSavedQuotation(id)}
          isAdmin={isAdmin}
          onAdminClearAllHistory={handleAdminClearAllHistory}
          savedClients={savedClients}
          currentClient={quotation.client}
          onSaveClientPreset={handleSaveClientPreset}
          onApplyClientPreset={handleApplyClientPreset}
          onDeleteClientPreset={handleDeleteClientPreset}
          syncStatus={syncStatus}
          pendingSyncIds={pendingUploadIds}
          lastSyncedAt={lastSyncedAt}
          syncError={syncError}
          onRetrySync={() => void retryPendingCloudSync(true)}
        />

        {/* Account Switcher Modal */}
        <AccountModal
          mode="modal"
          isOpen={accountModalOpen}
          localAccounts={localAccounts}
          activeUser={activeUser}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onSignInWithPin={handleSignInWithPin}
          onCreateAccountWithPin={handleCreateAccountWithPin}
          onDeleteAccount={handleDeleteAccount}
          onSignOutStaff={handleSignOutStaff}
          onClose={() => setAccountModalOpen(false)}
        />

        {/* WhatsApp PDF Send Modal */}
        <WhatsAppModal
          isOpen={whatsAppModal.isOpen}
          userId={activeUser.id}
          filename={whatsAppModal.filename}
          quotationNo={whatsAppModal.quotationNo}
          initialMessage={whatsAppModal.message}
          pdfFile={whatsAppModal.pdfFile}
          pdfBlob={whatsAppModal.pdfBlob}
          previewDataUrl={whatsAppModal.previewDataUrl}
          gestureBlocked={whatsAppModal.gestureBlocked}
          cloudPhone={activeBundle?.lastWhatsappPhone || ''}
          onCloudPhoneSave={handleCloudPhoneSave}
          onClose={() =>
            setWhatsAppModal((prev) => ({
              ...prev,
              isOpen: false,
              pdfFile: null,
              pdfBlob: null,
              previewDataUrl: null,
              gestureBlocked: false,
            }))
          }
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

        {/* Off-screen unscaled A4 Sheet for re-exporting saved History PDFs */}
        {savedExportDoc && (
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
            <InvoiceSheet ref={savedExportSheetRef} invoice={savedExportDoc} />
          </div>
        )}

        {/* Native Print-only A4 Sheet */}
        <div className="hidden print-only-container">
          <InvoiceSheet invoice={quotation} />
        </div>

        {/* Animated Status Toast */}
        <AnimatePresence>
          {toast && (
            <motion.div
              role="status"
              initial={{ opacity: 0, y: 16, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 440, damping: 32 }}
              className={`no-print fixed bottom-5 right-5 z-50 max-w-[calc(100vw-2.5rem)] flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-medium shadow-xl border ${
                toast.type === 'error'
                  ? 'bg-red-50 dark:bg-red-950 text-red-900 dark:text-red-100 border-red-200 dark:border-red-800'
                  : 'bg-[#0A1238] dark:bg-slate-100 text-white dark:text-[#0A1238] border-[#1b2b6b] dark:border-slate-200'
              }`}
            >
              {toast.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#FF5E00] shrink-0" />
              )}
              <span className="truncate">{toast.message}</span>
              {toast.shareFile && toast.actionLabel && (
                <button
                  type="button"
                  onClick={() => {
                    const fileToShare = toast.shareFile;
                    if (!fileToShare || typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
                      return;
                    }
                    void navigator
                      .share({
                        files: [fileToShare],
                        title: toast.shareTitle || 'Quotation PDF',
                        text: toast.shareText || '',
                      })
                      .catch(() => {
                        // Ignore user cancel
                      })
                      .finally(() => {
                        setToast(null);
                      });
                  }}
                  className="ml-1 inline-flex items-center gap-1 rounded-lg bg-[#FF5E00] hover:bg-[#e55400] px-2.5 py-1 text-[11px] font-semibold text-white shrink-0 transition-colors cursor-pointer"
                >
                  <Share2 className="w-3 h-3" />
                  {toast.actionLabel}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        <OfflineIndicator />
      </div>
    </MotionConfig>
  );
}
