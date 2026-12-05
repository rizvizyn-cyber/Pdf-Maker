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
  Download,
  Eye,
  FileEdit,
  Loader2,
  MessageCircle,
  Moon,
  Printer,
  Sun,
  UserCheck,
} from 'lucide-react';
import { AccountModal } from './components/AccountModal';
import { InvoiceEditor, WizardStep } from './components/InvoiceEditor';
import { InvoiceSheet } from './components/InvoiceSheet';
import { DrawerSection, SavedDrawer } from './components/SavedDrawer';
import { WhatsAppModal } from './components/WhatsAppModal';
import { auth } from './firebase';
import {
  ClientDetails,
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
  loadAccounts,
  normalizeAccountName,
  setActiveUserId,
  upsertLocalAccount,
} from './utils/accountStorage';
import {
  CloudQuotationSummary,
  CloudStaffBundle,
  createStaffProfileInCloud,
  deleteClientFromCloud,
  deleteQuotationWithItemsFromCloud,
  deleteStaffProfileInCloud,
  ensureWorkspaceDoc,
  fetchQuotationWithItemsFromCloud,
  fetchStaffProfiles,
  migrateSingleLocalAccountToCloudIfEmpty,
  saveClientToCloud,
  saveQuotationWithItemsToCloud,
  subscribeStaffClients,
  subscribeStaffProfiles,
  subscribeStaffQuotations,
  toSafeFirestoreId,
  updateStaffProfileSettingsInCloud,
} from './utils/cloudSync';
import {
  calculateQuotation,
  createBlankQuotation,
  createSampleQuotation,
  DEFAULT_CLIENTS,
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

function buildSellerSyncSignature(seller: SellerProfile): string {
  const { customLogoDataUrl: _ignoredLogo, ...rest } = seller;
  return JSON.stringify(rest);
}

function buildQuotationSyncSignature(doc: QuotationDocument): string {
  const { customLogoDataUrl: _ignoredLogo, ...sellerWithoutLogo } = doc.seller;
  return JSON.stringify({
    id: toSafeFirestoreId(doc.id, 'qt'),
    seller: sellerWithoutLogo,
    client: doc.client,
    meta: doc.meta,
    items: doc.items,
  });
}

function hasMeaningfulQuotationContent(doc: QuotationDocument): boolean {
  return (
    Boolean(doc.client.name.trim()) ||
    Boolean(doc.client.address.trim()) ||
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
    autoDailyDate: loadAutoDailyDateSetting(user.id),
    autoIncrement: loadAutoIncrementSetting(user.id),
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
  const [autoDailyDate, setAutoDailyDate] = useState<boolean>(true);
  const [autoIncrement, setAutoIncrement] = useState<boolean>(true);
  const [quotation, setQuotation] = useState<QuotationDocument>(() =>
    createSampleQuotation(DEFAULT_SELLER_PROFILE, '1')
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
  const hasEditedCurrentDocRef = useRef<boolean>(false);
  const manualAuthInProgressRef = useRef<boolean>(false);
  const lastSyncedQuotationSigRef = useRef<string>('');
  const lastSyncedSellerSigRef = useRef<string>('');
  const sellerSyncTimerRef = useRef<number | null>(null);
  const phoneSyncTimerRef = useRef<number | null>(null);
  const initialRemoteDraftCheckedStaffRef = useRef<string | null>(null);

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

  const cloudStaffBundlesRef = useRef<CloudStaffBundle[]>(cloudStaffBundles);
  cloudStaffBundlesRef.current = cloudStaffBundles;

  const autoDailyDateRef = useRef<boolean>(autoDailyDate);
  autoDailyDateRef.current = autoDailyDate;

  const cloudQuotationSummariesRef = useRef<CloudQuotationSummary[]>([]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3500);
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

    const localDraft = loadActiveDraft(user.id);
    const localSavedQuotations = loadSavedQuotations(user.id);
    const localSavedClients = loadSavedClients(user.id);

    let initialDoc: QuotationDocument;
    if (options?.initialQuotation) {
      initialDoc = options.initialQuotation;
    } else if (localDraft) {
      initialDoc = bundle.autoDailyDate
        ? {
            ...localDraft,
            seller: {
              ...mergedSeller,
              ...localDraft.seller,
              customLogoDataUrl: localLogo,
            },
            meta: {
              ...localDraft.meta,
              date: formatSlashDate(new Date()),
            },
          }
        : localDraft;
    } else {
      initialDoc = createSampleQuotation(mergedSeller, bundle.nextQuotationNo);
    }

    hasEditedCurrentDocRef.current = false;
    initialRemoteDraftCheckedStaffRef.current = null;
    lastSyncedSellerSigRef.current = buildSellerSyncSignature(mergedSeller);
    lastSyncedQuotationSigRef.current = options?.initialQuotation
      ? buildQuotationSyncSignature(options.initialQuotation)
      : '';

    upsertLocalAccount(user);
    setLocalAccounts(loadAccounts());
    setActiveUserId(user.id);

    saveSellerProfile(user.id, mergedSeller);
    saveNextQuotationNumber(user.id, bundle.nextQuotationNo);
    saveAutoDailyDateSetting(user.id, bundle.autoDailyDate);
    saveAutoIncrementSetting(user.id, bundle.autoIncrement);

    setActiveUser(user);
    setWorkspaceUserId(user.id);
    setSellerDefaults(mergedSeller);
    setNextQuotationNo(bundle.nextQuotationNo);
    setAutoDailyDate(bundle.autoDailyDate);
    setAutoIncrement(bundle.autoIncrement);
    setSavedQuotations(localSavedQuotations);
    setSavedClients(localSavedClients);
    setQuotation(initialDoc);
    setStep(1);
    setDrawerOpen(false);
    setAccountModalOpen(false);

    if (!options?.silent) {
      showToast(
        options?.isNewAccount
          ? `Account created for ${user.name} · Starting at #${bundle.nextQuotationNo}`
          : `Welcome back, ${user.name}`
      );
    }
  };

  // Restore Firebase Cloud session OR local Name+PIN session seamlessly on load
  useEffect(() => {
    let isMounted = true;
    let unsubscribeProfiles: Unsubscribe | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubscribeProfiles) {
        unsubscribeProfiles();
        unsubscribeProfiles = null;
      }

      if (!isMounted) return;

      if (!user) {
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

      if (manualAuthInProgressRef.current) {
        unsubscribeProfiles = subscribeStaffProfiles(
          user.uid,
          (staffId) => loadSellerProfile(staffId).customLogoDataUrl ?? null,
          (bundles) => {
            if (!isMounted) return;
            setCloudStaffBundles(bundles);
            setIsBootstrappingCloud(false);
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

              setNextQuotationNo(matched.nextQuotationNo);
              saveNextQuotationNumber(matched.account.id, matched.nextQuotationNo);
              setAutoDailyDate(matched.autoDailyDate);
              saveAutoDailyDateSetting(matched.account.id, matched.autoDailyDate);
              setAutoIncrement(matched.autoIncrement);
              saveAutoIncrementSetting(matched.account.id, matched.autoIncrement);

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
          }
        );
      } catch {
        if (!isMounted) return;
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
    };
  }, []);

  // Subscribe to Active Staff's Cloud Clients & Cloud Quotations when Firebase Auth is active
  useEffect(() => {
    if (!cloudUser || !activeUser || workspaceUserId !== activeUser.id) return;

    const ownerUid = cloudUser.uid;
    const staffId = activeUser.id;
    let isCancelled = false;

    const unsubClients = subscribeStaffClients(ownerUid, staffId, (clients) => {
      if (isCancelled) return;
      setSavedClients(clients);
      saveClientsList(staffId, clients);
    });

    const localLogo = loadSellerProfile(staffId).customLogoDataUrl ?? null;
    const unsubQuotations = subscribeStaffQuotations(ownerUid, staffId, localLogo, async (summaries) => {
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
          summaryTotals: {
            grandTotal: sum.grandTotal,
            itemCount: sum.itemCount,
          },
        };
      });

      setSavedQuotations(mergedDocs);
      saveQuotationsList(staffId, mergedDocs);

      if (initialRemoteDraftCheckedStaffRef.current !== staffId) {
        initialRemoteDraftCheckedStaffRef.current = staffId;
        if (summaries.length > 0 && !hasEditedCurrentDocRef.current) {
          const bundle = cloudStaffBundlesRef.current.find((b) => b.account.id === staffId);
          const targetSummary =
            (bundle?.activeQuotationId
              ? summaries.find((s) => s.id === bundle.activeQuotationId)
              : undefined) || summaries[0];

          const localDraft = loadActiveDraft(staffId);
          const localDraftEmpty = !localDraft || !hasMeaningfulQuotationContent(localDraft);
          const remoteNewerThanLocal =
            localDraft &&
            new Date(targetSummary.updatedAt).getTime() >
              new Date(localDraft.updatedAt).getTime() + 1500;

          if (targetSummary && (localDraftEmpty || remoteNewerThanLocal)) {
            const docIdBeforeFetch = quotationRef.current.id;
            try {
              const fullDoc = await fetchQuotationWithItemsFromCloud(
                ownerUid,
                staffId,
                targetSummary
              );
              if (
                isCancelled ||
                hasEditedCurrentDocRef.current ||
                quotationRef.current.id !== docIdBeforeFetch
              ) {
                return;
              }

              const shouldAutoDate = bundle ? bundle.autoDailyDate : autoDailyDateRef.current;
              const finalDoc: QuotationDocument = shouldAutoDate
                ? {
                    ...fullDoc,
                    meta: {
                      ...fullDoc.meta,
                      date: formatSlashDate(new Date()),
                    },
                  }
                : fullDoc;

              lastSyncedQuotationSigRef.current = buildQuotationSyncSignature(finalDoc);
              quotationRef.current = finalDoc;
              setQuotation(finalDoc);
              saveActiveDraft(staffId, finalDoc);
            } catch {
              // Keep existing draft if fetching items fails momentarily
            }
          }
        }
      }
    });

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
    setQuotation((prev) => ({
      ...updater(prev),
      updatedAt: new Date().toISOString(),
    }));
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

  // Debounced auto-save to Local History + Cloud Firestore (when cloud session active)
  useEffect(() => {
    if (!activeUser || workspaceUserId !== activeUser.id) return;
    const isAlreadySaved = savedQuotationsRef.current.some(
      (item) => toSafeFirestoreId(item.id, 'qt') === toSafeFirestoreId(quotation.id, 'qt')
    );
    if (!hasEditedCurrentDocRef.current && !isAlreadySaved) return;
    if (!isAlreadySaved && !hasMeaningfulQuotationContent(quotation)) return;

    const currentSig = buildQuotationSyncSignature(quotation);
    if (currentSig === lastSyncedQuotationSigRef.current) return;

    const ownerUid = cloudUser?.uid ?? null;
    const staffId = activeUser.id;
    const docSnapshot = quotation;

    const timer = window.setTimeout(() => {
      const { totals } = calculateQuotation(
        docSnapshot.items,
        docSnapshot.meta.discount,
        docSnapshot.meta.vatPercent,
        docSnapshot.meta.deliveryCharges
      );
      const stampedDoc: QuotationDocument = {
        ...docSnapshot,
        summaryTotals: {
          grandTotal: totals.grandTotal,
          itemCount: docSnapshot.items.length,
        },
      };

      setSavedQuotations((prev) => {
        const targetId = toSafeFirestoreId(stampedDoc.id, 'qt');
        const existingIdx = prev.findIndex(
          (item) => toSafeFirestoreId(item.id, 'qt') === targetId
        );
        const next =
          existingIdx >= 0
            ? prev.map((item, idx) => (idx === existingIdx ? stampedDoc : item))
            : [stampedDoc, ...prev];
        saveQuotationsList(staffId, next);
        return next;
      });

      lastSyncedQuotationSigRef.current = currentSig;
      if (ownerUid) {
        void saveQuotationWithItemsToCloud(ownerUid, staffId, stampedDoc).catch(() => {
          lastSyncedQuotationSigRef.current = '';
        });

        const safeQtId = toSafeFirestoreId(stampedDoc.id, 'qt');
        const bundle = cloudStaffBundlesRef.current.find((b) => b.account.id === staffId);
        if (!bundle || bundle.activeQuotationId !== safeQtId) {
          void updateStaffProfileSettingsInCloud(ownerUid, staffId, {
            activeQuotationId: safeQtId,
          }).catch(() => {
            // Non-blocking pointer sync
          });
        }
      }
    }, 1100);

    return () => window.clearTimeout(timer);
  }, [cloudUser, activeUser, workspaceUserId, quotation]);

  // Keep Quotation Date synced to today's date when Auto Daily Date is enabled
  useEffect(() => {
    if (!activeUser || !autoDailyDate) return;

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
  }, [activeUser, autoDailyDate]);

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
    const user = cloudUserRef.current;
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

    const isAlreadySaved = savedQuotationsRef.current.some(
      (item) => toSafeFirestoreId(item.id, 'qt') === toSafeFirestoreId(currentQuotation.id, 'qt')
    );
    if (!hasEditedCurrentDocRef.current && !isAlreadySaved) return;
    if (!isAlreadySaved && !hasMeaningfulQuotationContent(currentQuotation)) return;

    const sig = buildQuotationSyncSignature(currentQuotation);
    if (user && sig !== lastSyncedQuotationSigRef.current) {
      lastSyncedQuotationSigRef.current = sig;
      void saveQuotationWithItemsToCloud(user.uid, staff.id, currentQuotation).catch(() => {
        // Ignore flush background failure
      });
      void updateStaffProfileSettingsInCloud(user.uid, staff.id, {
        activeQuotationId: toSafeFirestoreId(currentQuotation.id, 'qt'),
      }).catch(() => {
        // Ignore flush background failure
      });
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

    const sampleDoc =
      initialQuotation ||
      createSampleQuotation(DEFAULT_SELLER_PROFILE, account.startingQuotationNo || '1');
    const safeSampleId = toSafeFirestoreId(sampleDoc.id, 'qt');

    await createStaffProfileInCloud(fbUser.uid, account, {
      nextQuotationNo: account.startingQuotationNo || '1',
      autoDailyDate: true,
      autoIncrement: true,
      activeQuotationId: safeSampleId,
      seller: DEFAULT_SELLER_PROFILE,
    });
    await Promise.all(
      DEFAULT_CLIENTS.map((preset) => saveClientToCloud(fbUser.uid, account.id, preset))
    );
    await saveQuotationWithItemsToCloud(fbUser.uid, account.id, sampleDoc);

    saveClientsList(account.id, DEFAULT_CLIENTS);
    saveQuotationsList(account.id, [sampleDoc]);
    saveActiveDraft(account.id, sampleDoc);

    const createdBundle: CloudStaffBundle = {
      account,
      nextQuotationNo: account.startingQuotationNo || '1',
      autoDailyDate: true,
      autoIncrement: true,
      activeQuotationId: safeSampleId,
      lastWhatsappPhone: '',
      seller: DEFAULT_SELLER_PROFILE,
      updatedAtIso: new Date().toISOString(),
    };
    setCloudStaffBundles([createdBundle]);
    hydrateStaffWorkspace(createdBundle, {
      initialQuotation: sampleDoc,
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

        const newAccount: UserAccount = {
          id: staffId,
          name: params.name,
          pinHash,
          startingQuotationNo: params.startingQuotationNo,
          createdAt: new Date().toISOString(),
        };

        const sampleDoc = createSampleQuotation(
          params.importExistingData ? loadSellerProfile(staffId) : DEFAULT_SELLER_PROFILE,
          params.startingQuotationNo
        );

        await bootstrapCloudAccountWorkspace(cred.user, newAccount, true, sampleDoc);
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

        const account: UserAccount = localMatch || {
          id: fallbackId,
          name: params.name.trim(),
          pinHash,
          startingQuotationNo: '1',
          createdAt: new Date().toISOString(),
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
    if (!activeUser) return;
    setAutoDailyDate(enabled);
    saveAutoDailyDateSetting(activeUser.id, enabled);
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
    if (cloudUser) {
      void updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, {
        autoDailyDate: enabled,
      }).catch(() => {
        // Non-blocking
      });
    }
  };

  const handleToggleAutoIncrement = (enabled: boolean) => {
    if (!activeUser) return;
    setAutoIncrement(enabled);
    saveAutoIncrementSetting(activeUser.id, enabled);
    if (cloudUser) {
      void updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, {
        autoIncrement: enabled,
      }).catch(() => {
        // Non-blocking
      });
    }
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

    lastSyncedQuotationSigRef.current = buildQuotationSyncSignature(stampedDoc);
    if (cloudUser) {
      void saveQuotationWithItemsToCloud(cloudUser.uid, activeUser.id, stampedDoc).catch(() => {
        lastSyncedQuotationSigRef.current = '';
      });
      if (!options?.skipActivePointerUpdate) {
        void updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, {
          activeQuotationId: targetSafeId,
        }).catch(() => {
          // Non-blocking pointer update
        });
      }
    }

    return stampedDoc;
  };

  const resetEditorAfterPdfExport = (
    exportedDoc: QuotationDocument,
    nextNo: string,
    shouldSaveNextNo: boolean
  ) => {
    if (!activeUser) return;
    const blankBase = createBlankQuotation(exportedDoc.seller, nextNo);
    const freshDoc: QuotationDocument = {
      ...blankBase,
      meta: {
        ...blankBase.meta,
        date: autoDailyDate ? formatSlashDate(new Date()) : exportedDoc.meta.date,
        vatPercent: exportedDoc.meta.vatPercent,
      },
    };

    initialRemoteDraftCheckedStaffRef.current = activeUser.id;
    hasEditedCurrentDocRef.current = false;
    lastSyncedQuotationSigRef.current = '';
    quotationRef.current = freshDoc;
    if (shouldSaveNextNo) {
      setNextQuotationNo(nextNo);
      saveNextQuotationNumber(activeUser.id, nextNo);
    }
    setQuotation(freshDoc);
    saveActiveDraft(activeUser.id, freshDoc);
    goToStep(1);

    if (cloudUser) {
      void updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, {
        ...(shouldSaveNextNo ? { nextQuotationNo: nextNo } : {}),
        activeQuotationId: toSafeFirestoreId(freshDoc.id, 'qt'),
      }).catch(() => {
        // Non-blocking
      });
    }
  };

  const handleDownloadPdf = async () => {
    if (!activeUser || !exportSheetRef.current || isExporting) return;
    setIsExporting(true);
    try {
      const snapshot = quotationRef.current;
      const currentNo = snapshot.meta.quotationNo || nextQuotationNo;
      const filename = await downloadInvoicePdf(
        exportSheetRef.current,
        snapshot.client.name,
        currentNo
      );

      upsertSavedQuotation(snapshot, { skipActivePointerUpdate: true });

      const nextNo = autoIncrement ? incrementQuotationNumber(currentNo) : currentNo;
      resetEditorAfterPdfExport(snapshot, nextNo, autoIncrement);

      showToast(
        autoIncrement
          ? `Downloaded ${filename} · Cleared for Quotation #${nextNo}`
          : `Downloaded ${filename} · Cleared for next quotation`
      );
    } catch (err) {
      console.error('PDF export failed:', err);
      showToast('PDF download failed. Try "Print PDF" instead.', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (!activeUser || !exportSheetRef.current || isExporting || isSharingWhatsApp) return;
    setIsSharingWhatsApp(true);
    try {
      const snapshot = quotationRef.current;
      const currentNo = snapshot.meta.quotationNo || nextQuotationNo;
      const summary = formatWhatsAppSummary(snapshot);

      const outcome = await shareQuotationOnWhatsApp(exportSheetRef.current, snapshot);
      if (outcome.status === 'cancelled') {
        showToast('WhatsApp share cancelled — quotation kept.', 'error');
        return;
      }

      upsertSavedQuotation(snapshot, { skipActivePointerUpdate: true });

      const nextNo = autoIncrement ? incrementQuotationNumber(currentNo) : currentNo;
      resetEditorAfterPdfExport(snapshot, nextNo, autoIncrement);
      const nextNoNotice = autoIncrement ? ` · Next #${nextNo}` : '';

      if (outcome.status === 'native-shared') {
        showToast(`Sent ${outcome.filename} to WhatsApp${nextNoNotice}`);
      } else {
        setWhatsAppModal({
          isOpen: true,
          filename: outcome.filename,
          quotationNo: currentNo,
          message: summary,
        });
        showToast(`Saved ${outcome.filename} — cleared for next quotation${nextNoNotice}`);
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
    showToast(`Saved Quotation #${quotation.meta.quotationNo || 'Draft'}`);
  };

  const resolveFullQuotationDoc = async (doc: QuotationDocument): Promise<QuotationDocument> => {
    if (doc.items.length > 0 || !cloudUser || !activeUser) {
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
    };
    return fetchQuotationWithItemsFromCloud(cloudUser.uid, activeUser.id, fallbackSummary);
  };

  const handleLoadSavedQuotation = async (doc: QuotationDocument) => {
    if (!activeUser) return;
    try {
      const fullDoc = await resolveFullQuotationDoc(doc);
      const todayStr = formatSlashDate(new Date());
      let nextAutoDate = autoDailyDate;
      if (fullDoc.meta.date && fullDoc.meta.date !== todayStr && autoDailyDate) {
        nextAutoDate = false;
        setAutoDailyDate(false);
        saveAutoDailyDateSetting(activeUser.id, false);
      }
      initialRemoteDraftCheckedStaffRef.current = activeUser.id;
      hasEditedCurrentDocRef.current = false;
      lastSyncedQuotationSigRef.current = buildQuotationSyncSignature(fullDoc);
      quotationRef.current = fullDoc;
      setQuotation(fullDoc);
      goToStep(1);
      if (cloudUser) {
        void updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, {
          activeQuotationId: toSafeFirestoreId(fullDoc.id, 'qt'),
          ...(nextAutoDate !== autoDailyDate ? { autoDailyDate: nextAutoDate } : {}),
        }).catch(() => {
          // Non-blocking
        });
      }
      showToast(`Loaded Quotation #${fullDoc.meta.quotationNo}`);
    } catch {
      showToast('Could not load quotation items.', 'error');
    }
  };

  const handleDuplicateSavedQuotation = async (doc: QuotationDocument) => {
    if (!activeUser) return;
    try {
      const fullDoc = await resolveFullQuotationDoc(doc);
      const bumpedNo = incrementQuotationNumber(fullDoc.meta.quotationNo);
      const todayStr = formatSlashDate(new Date());
      const duplicated: QuotationDocument = {
        ...fullDoc,
        id: `qt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        updatedAt: new Date().toISOString(),
        meta: {
          ...fullDoc.meta,
          quotationNo: bumpedNo,
          date: todayStr,
        },
        items: fullDoc.items.map((it, idx) => ({
          ...it,
          id: `item-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        })),
      };
      initialRemoteDraftCheckedStaffRef.current = activeUser.id;
      hasEditedCurrentDocRef.current = true;
      lastSyncedQuotationSigRef.current = '';
      setNextQuotationNo(bumpedNo);
      saveNextQuotationNumber(activeUser.id, bumpedNo);
      setAutoDailyDate(true);
      saveAutoDailyDateSetting(activeUser.id, true);
      quotationRef.current = duplicated;
      setQuotation(duplicated);
      upsertSavedQuotation(duplicated);
      if (cloudUser) {
        void updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, {
          nextQuotationNo: bumpedNo,
          autoDailyDate: true,
        }).catch(() => {
          // Non-blocking
        });
      }
      goToStep(1);
      showToast(`Created Quotation #${bumpedNo}`);
    } catch {
      showToast('Could not duplicate quotation.', 'error');
    }
  };

  const handleDeleteSavedQuotation = (id: string) => {
    if (!activeUser) return;
    const safeId = toSafeFirestoreId(id, 'qt');
    setSavedQuotations((prev) => {
      const next = prev.filter((item) => toSafeFirestoreId(item.id, 'qt') !== safeId);
      saveQuotationsList(activeUser.id, next);
      return next;
    });
    if (cloudUser) {
      void deleteQuotationWithItemsFromCloud(cloudUser.uid, activeUser.id, id).catch(() => {
        // Non-blocking
      });
    }
    showToast('Removed saved quotation');
  };

  const handleCreateNewQuotation = () => {
    if (!activeUser) return;
    if (hasMeaningfulQuotationContent(quotation)) {
      upsertSavedQuotation(quotation, { skipActivePointerUpdate: true });
    }

    const baseNo =
      quotation.meta.quotationNo.trim() ||
      nextQuotationNo ||
      activeUser.startingQuotationNo ||
      '1';
    const nextNo = incrementQuotationNumber(baseNo);
    const blankDoc = createBlankQuotation(sellerDefaults, nextNo);

    initialRemoteDraftCheckedStaffRef.current = activeUser.id;
    hasEditedCurrentDocRef.current = false;
    lastSyncedQuotationSigRef.current = '';
    setNextQuotationNo(nextNo);
    saveNextQuotationNumber(activeUser.id, nextNo);
    setAutoDailyDate(true);
    saveAutoDailyDateSetting(activeUser.id, true);
    quotationRef.current = blankDoc;
    setQuotation(blankDoc);
    saveActiveDraft(activeUser.id, blankDoc);

    if (cloudUser) {
      void updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, {
        nextQuotationNo: nextNo,
        autoDailyDate: true,
        activeQuotationId: toSafeFirestoreId(blankDoc.id, 'qt'),
      }).catch(() => {
        // Non-blocking
      });
    }

    goToStep(1);
    showToast(`Started Quotation #${nextNo}`);
  };

  const handleLoadSampleQuotation = () => {
    if (!activeUser) return;
    const sampleNo = activeUser.startingQuotationNo || '1';
    const sampleDoc = createSampleQuotation(sellerDefaults, sampleNo);
    initialRemoteDraftCheckedStaffRef.current = activeUser.id;
    hasEditedCurrentDocRef.current = false;
    lastSyncedQuotationSigRef.current = '';
    setAutoDailyDate(true);
    saveAutoDailyDateSetting(activeUser.id, true);
    quotationRef.current = sampleDoc;
    setQuotation(sampleDoc);
    if (cloudUser) {
      void updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, {
        autoDailyDate: true,
        activeQuotationId: toSafeFirestoreId(sampleDoc.id, 'qt'),
      }).catch(() => {
        // Non-blocking
      });
    }
    goToStep(1);
    showToast(`Loaded sample Quotation #${sampleNo}`);
  };

  const handleSaveClientPreset = (client: ClientDetails) => {
    if (!activeUser || !client.name.trim()) return;
    let savedEntry: SavedClientPreset | null = null;
    setSavedClients((prev) => {
      const existingIdx = prev.findIndex(
        (c) => c.client.name.trim().toLowerCase() === client.name.trim().toLowerCase()
      );
      const entry: SavedClientPreset = {
        id: existingIdx >= 0 ? prev[existingIdx].id : `client-${Date.now()}`,
        client: { ...client },
      };
      savedEntry = entry;
      const next =
        existingIdx >= 0
          ? prev.map((c, idx) => (idx === existingIdx ? entry : c))
          : [entry, ...prev];
      saveClientsList(activeUser.id, next);
      return next;
    });
    if (cloudUser && savedEntry) {
      void saveClientToCloud(cloudUser.uid, activeUser.id, savedEntry).catch(() => {
        // Non-blocking
      });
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
      void deleteClientFromCloud(cloudUser.uid, activeUser.id, id).catch(() => {
        // Non-blocking
      });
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
      void updateStaffProfileSettingsInCloud(ownerUid, staffId, { seller }).catch(() => {
        lastSyncedSellerSigRef.current = '';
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
      void updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, { seller }).catch(
        () => {
          lastSyncedSellerSigRef.current = '';
        }
      );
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
      void updateStaffProfileSettingsInCloud(cloudUser.uid, activeUser.id, {
        seller: DEFAULT_SELLER_PROFILE,
      }).catch(() => {
        lastSyncedSellerSigRef.current = '';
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
      void updateStaffProfileSettingsInCloud(ownerUid, staffId, {
        lastWhatsappPhone: phone.slice(0, 32),
      }).catch(() => {
        // Non-blocking
      });
    }, 800);
  };

  const activeBundle = activeUser
    ? cloudStaffBundles.find((b) => b.account.id === activeUser.id)
    : undefined;

  if (!authReady || (cloudUser && isBootstrappingCloud && !activeUser)) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="no-print min-h-screen w-full flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-5 shadow-xl flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <Cloud className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <div className="text-sm font-bold font-display">Loading Workspace</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Restoring your quotations...</span>
              </div>
            </div>
          </div>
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
              onClick={() => setAccountModalOpen(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer max-w-[130px]"
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="truncate">{activeUser.name}</span>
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
              onChangeInvoice={handleQuotationChange}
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
              activeUserName={activeUser.name}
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
          onLoadSavedQuotation={(doc) => void handleLoadSavedQuotation(doc)}
          onDuplicateSavedQuotation={(doc) => void handleDuplicateSavedQuotation(doc)}
          onDeleteSavedQuotation={handleDeleteSavedQuotation}
          savedClients={savedClients}
          currentClient={quotation.client}
          onSaveClientPreset={handleSaveClientPreset}
          onApplyClientPreset={handleApplyClientPreset}
          onDeleteClientPreset={handleDeleteClientPreset}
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
          cloudPhone={activeBundle?.lastWhatsappPhone || ''}
          onCloudPhoneSave={handleCloudPhoneSave}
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
