import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  ClientDetails,
  QuotationDocument,
  QuotationLineItem,
  SavedClientPreset,
  SellerProfile,
  UserAccount,
} from '../types/invoice';
import { normalizeAccountName } from './accountStorage';
import {
  calculateQuotation,
  DEFAULT_CLIENTS,
  DEFAULT_SELLER_PROFILE,
  formatSlashDate,
  loadAutoDailyDateSetting,
  loadAutoIncrementSetting,
  loadNextQuotationNumber,
  loadSavedClients,
  loadSavedQuotations,
  loadSellerProfile,
} from './invoiceStorage';

export interface CloudStaffBundle {
  account: UserAccount;
  nextQuotationNo: string;
  autoDailyDate: boolean;
  autoIncrement: boolean;
  activeQuotationId: string;
  lastWhatsappPhone: string;
  seller: SellerProfile;
  updatedAtIso: string;
}

export interface CloudQuotationSummary {
  id: string;
  updatedAt: string;
  seller: SellerProfile;
  client: ClientDetails;
  meta: QuotationDocument['meta'];
  subtotal: number;
  grandTotal: number;
  itemCount: number;
  staffName?: string;
  staffId?: string;
}

export interface CloudSyncListenerCallbacks {
  onMetadata?: (meta: { fromCache: boolean; hasPendingWrites: boolean }) => void;
  onError?: (error: unknown) => void;
}

function clampStr(value: unknown, maxLen: number, fallback = ''): string {
  const str = typeof value === 'string' ? value : fallback;
  return str.slice(0, maxLen);
}

function safeNonNeg(value: unknown, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? Math.round(num * 100) / 100 : fallback;
}

export function toSafeFirestoreId(raw: string, prefix = 'id'): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 128);
  return cleaned || `${prefix}_${Date.now()}`;
}

function safeHexColor(color: unknown, fallback: string): string {
  if (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color.trim())) {
    return color.trim();
  }
  return fallback;
}

function toCloudSeller(seller: SellerProfile) {
  return {
    companyNamePrimary: clampStr(seller.companyNamePrimary, 120),
    companyNameSecondary: clampStr(seller.companyNameSecondary, 120),
    companyArabicPrimary: clampStr(seller.companyArabicPrimary, 120),
    companyArabicSecondary: clampStr(seller.companyArabicSecondary, 120),
    phone: clampStr(seller.phone, 40),
    trn: clampStr(seller.trn ?? DEFAULT_SELLER_PROFILE.trn ?? '104818123200003', 40),
    addressLine1: clampStr(seller.addressLine1, 160),
    addressLine2: clampStr(seller.addressLine2, 160),
    addressArabicLine1: clampStr(seller.addressArabicLine1, 160),
    addressArabicLine2: clampStr(seller.addressArabicLine2, 160),
    documentTitle: clampStr(seller.documentTitle || 'QUOTATION', 60),
    thankYouScript: clampStr(seller.thankYouScript, 120),
    thankYouSubtext: clampStr(seller.thankYouSubtext, 300),
    navyColor: safeHexColor(seller.navyColor, DEFAULT_SELLER_PROFILE.navyColor),
    orangeColor: safeHexColor(seller.orangeColor, DEFAULT_SELLER_PROFILE.orangeColor),
  };
}

function fromCloudSeller(raw: unknown, localCustomLogo: string | null = null): SellerProfile {
  const obj = raw && typeof raw === 'object' ? (raw as Partial<SellerProfile>) : {};
  return {
    ...DEFAULT_SELLER_PROFILE,
    ...obj,
    customLogoDataUrl: localCustomLogo,
  };
}

function timestampToIso(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  if (ts && typeof ts === 'object' && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function ensureWorkspaceDoc(user: User): Promise<void> {
  const path = `workspaces/${user.uid}`;
  const ref = doc(db, 'workspaces', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = clampStr(user.displayName || user.email || 'Workspace Owner', 120);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerUid: user.uid,
        displayName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeStaffProfiles(
  ownerUid: string,
  localLogoLookup: (staffId: string) => string | null,
  onData: (profiles: CloudStaffBundle[]) => void,
  callbacks?: CloudSyncListenerCallbacks
): Unsubscribe {
  const path = `workspaces/${ownerUid}/staff`;
  const q = query(
    collection(db, 'workspaces', ownerUid, 'staff'),
    where('ownerUid', '==', ownerUid),
    limit(30)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      callbacks?.onMetadata?.({
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
      });
      const list: CloudStaffBundle[] = snapshot.docs.map((d) => {
        const data = d.data();
        const staffId = String(data.id || d.id);
        const name = String(data.name || 'Staff');
        const isAdminFlag = normalizeAccountName(name) === 'zynrizvi7';
        return {
          account: {
            id: staffId,
            name,
            pinHash: String(data.pinHash || ''),
            startingQuotationNo: String(data.startingQuotationNo || '1'),
            createdAt: timestampToIso(data.createdAt),
            role: isAdminFlag ? 'admin' : 'staff',
            isAdmin: isAdminFlag,
          },
          nextQuotationNo: String(data.nextQuotationNo || data.startingQuotationNo || '1'),
          autoDailyDate: Boolean(data.autoDailyDate ?? true),
          autoIncrement: Boolean(data.autoIncrement ?? true),
          activeQuotationId: String(data.activeQuotationId || ''),
          lastWhatsappPhone: String(data.lastWhatsappPhone || ''),
          seller: fromCloudSeller(data.seller, localLogoLookup(staffId)),
          updatedAtIso: timestampToIso(data.updatedAt),
        };
      });
      list.sort((a, b) => a.account.createdAt.localeCompare(b.account.createdAt));
      onData(list);
    },
    (error) => {
      callbacks?.onError?.(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchStaffProfiles(
  ownerUid: string,
  localLogoLookup: (staffId: string) => string | null
): Promise<CloudStaffBundle[]> {
  const path = `workspaces/${ownerUid}/staff`;
  try {
    const q = query(
      collection(db, 'workspaces', ownerUid, 'staff'),
      where('ownerUid', '==', ownerUid),
      limit(30)
    );
    const snapshot = await getDocs(q);
    const list: CloudStaffBundle[] = snapshot.docs.map((d) => {
      const data = d.data();
      const staffId = String(data.id || d.id);
      const name = String(data.name || 'Staff');
      const isAdminFlag = normalizeAccountName(name) === 'zynrizvi7';
      return {
        account: {
          id: staffId,
          name,
          pinHash: String(data.pinHash || ''),
          startingQuotationNo: String(data.startingQuotationNo || '1'),
          createdAt: timestampToIso(data.createdAt),
          role: isAdminFlag ? 'admin' : 'staff',
          isAdmin: isAdminFlag,
        },
        nextQuotationNo: String(data.nextQuotationNo || data.startingQuotationNo || '1'),
        autoDailyDate: Boolean(data.autoDailyDate ?? true),
        autoIncrement: Boolean(data.autoIncrement ?? true),
        activeQuotationId: String(data.activeQuotationId || ''),
        lastWhatsappPhone: String(data.lastWhatsappPhone || ''),
        seller: fromCloudSeller(data.seller, localLogoLookup(staffId)),
        updatedAtIso: timestampToIso(data.updatedAt),
      };
    });
    list.sort((a, b) => a.account.createdAt.localeCompare(b.account.createdAt));
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createStaffProfileInCloud(
  ownerUid: string,
  account: UserAccount,
  options?: {
    nextQuotationNo?: string;
    autoDailyDate?: boolean;
    autoIncrement?: boolean;
    activeQuotationId?: string;
    lastWhatsappPhone?: string;
    seller?: SellerProfile;
  }
): Promise<void> {
  const staffId = toSafeFirestoreId(account.id, 'usr');
  const path = `workspaces/${ownerUid}/staff/${staffId}`;
  const ref = doc(db, 'workspaces', ownerUid, 'staff', staffId);

  try {
    await setDoc(ref, {
      id: staffId,
      ownerUid,
      name: clampStr(account.name.trim(), 80, 'Staff'),
      pinHash: clampStr(account.pinHash, 128),
      startingQuotationNo: clampStr(account.startingQuotationNo || '1', 40, '1'),
      nextQuotationNo: clampStr(options?.nextQuotationNo || account.startingQuotationNo || '1', 40, '1'),
      autoDailyDate: options?.autoDailyDate ?? true,
      autoIncrement: options?.autoIncrement ?? true,
      activeQuotationId: clampStr(options?.activeQuotationId || '', 128),
      lastWhatsappPhone: clampStr(options?.lastWhatsappPhone || '', 32),
      seller: toCloudSeller(options?.seller || DEFAULT_SELLER_PROFILE),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStaffProfileSettingsInCloud(
  ownerUid: string,
  staffIdRaw: string,
  patch: {
    nextQuotationNo?: string;
    autoDailyDate?: boolean;
    autoIncrement?: boolean;
    activeQuotationId?: string;
    lastWhatsappPhone?: string;
    seller?: SellerProfile;
  }
): Promise<void> {
  const staffId = toSafeFirestoreId(staffIdRaw, 'usr');
  const path = `workspaces/${ownerUid}/staff/${staffId}`;
  const ref = doc(db, 'workspaces', ownerUid, 'staff', staffId);

  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.nextQuotationNo !== undefined) {
    payload.nextQuotationNo = clampStr(patch.nextQuotationNo || '1', 40, '1');
  }
  if (patch.autoDailyDate !== undefined) {
    payload.autoDailyDate = Boolean(patch.autoDailyDate);
  }
  if (patch.autoIncrement !== undefined) {
    payload.autoIncrement = Boolean(patch.autoIncrement);
  }
  if (patch.activeQuotationId !== undefined) {
    payload.activeQuotationId = clampStr(patch.activeQuotationId, 128);
  }
  if (patch.lastWhatsappPhone !== undefined) {
    payload.lastWhatsappPhone = clampStr(patch.lastWhatsappPhone, 32);
  }
  if (patch.seller !== undefined) {
    payload.seller = toCloudSeller(patch.seller);
  }

  try {
    await updateDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStaffProfileInCloud(ownerUid: string, staffIdRaw: string): Promise<void> {
  const staffId = toSafeFirestoreId(staffIdRaw, 'usr');
  const path = `workspaces/${ownerUid}/staff/${staffId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', ownerUid, 'staff', staffId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeStaffClients(
  ownerUid: string,
  staffIdRaw: string,
  onData: (clients: SavedClientPreset[]) => void,
  callbacks?: CloudSyncListenerCallbacks
): Unsubscribe {
  const staffId = toSafeFirestoreId(staffIdRaw, 'usr');
  const path = `workspaces/${ownerUid}/staff/${staffId}/clients`;
  const q = query(
    collection(db, 'workspaces', ownerUid, 'staff', staffId, 'clients'),
    where('ownerUid', '==', ownerUid),
    where('staffId', '==', staffId),
    limit(100)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      callbacks?.onMetadata?.({
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
      });
      const list: SavedClientPreset[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          client: {
            name: String(data.name || ''),
            address: String(data.address || ''),
            trn: String(data.trn || ''),
          },
        };
      });
      onData(list);
    },
    (error) => {
      callbacks?.onError?.(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function saveClientToCloud(
  ownerUid: string,
  staffIdRaw: string,
  preset: SavedClientPreset
): Promise<void> {
  const staffId = toSafeFirestoreId(staffIdRaw, 'usr');
  const clientId = toSafeFirestoreId(preset.id, 'client');
  const path = `workspaces/${ownerUid}/staff/${staffId}/clients/${clientId}`;
  const ref = doc(db, 'workspaces', ownerUid, 'staff', staffId, 'clients', clientId);

  const safeName = clampStr(preset.client.name.trim(), 180);
  if (!safeName) return;
  const safeAddress = clampStr(preset.client.address.trim(), 400);
  const safeTrn = clampStr((preset.client.trn || '').trim(), 40);

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        name: safeName,
        address: safeAddress,
        trn: safeTrn,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: clientId,
        ownerUid,
        staffId,
        name: safeName,
        address: safeAddress,
        trn: safeTrn,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteClientFromCloud(
  ownerUid: string,
  staffIdRaw: string,
  clientIdRaw: string
): Promise<void> {
  const staffId = toSafeFirestoreId(staffIdRaw, 'usr');
  const clientId = toSafeFirestoreId(clientIdRaw, 'client');
  const path = `workspaces/${ownerUid}/staff/${staffId}/clients/${clientId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', ownerUid, 'staff', staffId, 'clients', clientId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeStaffQuotations(
  ownerUid: string,
  staffIdRaw: string,
  localLogo: string | null,
  onData: (summaries: CloudQuotationSummary[]) => void,
  callbacks?: CloudSyncListenerCallbacks
): Unsubscribe {
  const staffId = toSafeFirestoreId(staffIdRaw, 'usr');
  const path = `workspaces/${ownerUid}/staff/${staffId}/quotations`;
  const q = query(
    collection(db, 'workspaces', ownerUid, 'staff', staffId, 'quotations'),
    where('ownerUid', '==', ownerUid),
    where('staffId', '==', staffId),
    limit(60)
  );

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      callbacks?.onMetadata?.({
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
      });
      const summaries: CloudQuotationSummary[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          updatedAt: timestampToIso(data.updatedAt),
          seller: fromCloudSeller(data.seller, localLogo),
          client: {
            name: String(data.clientName || ''),
            address: String(data.clientAddress || ''),
            trn: String(data.clientTrn || ''),
          },
          meta: {
            quotationNo: String(data.quotationNo || ''),
            date: String(data.date || formatSlashDate(new Date())),
            discount: safeNonNeg(data.discount, 0),
            deliveryCharges: safeNonNeg(data.deliveryCharges, 0),
            vatPercent: safeNonNeg(data.vatPercent, 5),
          },
          subtotal: safeNonNeg(data.subtotal, 0),
          grandTotal: safeNonNeg(data.grandTotal, 0),
          itemCount: Math.max(0, Math.round(Number(data.itemCount || 0))),
        };
      });
      summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData(summaries);
    },
    (error) => {
      callbacks?.onError?.(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchQuotationWithItemsFromCloud(
  ownerUid: string,
  staffIdRaw: string,
  summary: CloudQuotationSummary
): Promise<QuotationDocument> {
  const staffId = toSafeFirestoreId(staffIdRaw, 'usr');
  const quotationId = toSafeFirestoreId(summary.id, 'qt');
  const itemsPath = `workspaces/${ownerUid}/staff/${staffId}/quotations/${quotationId}/items`;

  try {
    const q = query(
      collection(db, 'workspaces', ownerUid, 'staff', staffId, 'quotations', quotationId, 'items'),
      where('ownerUid', '==', ownerUid),
      where('staffId', '==', staffId),
      where('quotationId', '==', quotationId),
      limit(100)
    );
    const snap = await getDocs(q);
    const itemEntries = snap.docs.map((d) => {
      const data = d.data();
      return {
        sortOrder: Number(data.sortOrder ?? 0),
        item: {
          id: String(data.id || d.id),
          description: String(data.description || ''),
          specification: String(data.specification || ''),
          unit: String(data.unit || 'PCS'),
          quantity: safeNonNeg(data.quantity, 0),
          rate: safeNonNeg(data.rate, 0),
        } satisfies QuotationLineItem,
      };
    });
    itemEntries.sort((a, b) => a.sortOrder - b.sortOrder);

    const items: QuotationLineItem[] =
      itemEntries.length > 0
        ? itemEntries.map((entry) => entry.item)
        : [
            {
              id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              description: '',
              specification: '',
              unit: 'PCS',
              quantity: 0,
              rate: 0,
            },
          ];

    return {
      id: quotationId,
      updatedAt: summary.updatedAt,
      seller: summary.seller,
      client: summary.client,
      meta: summary.meta,
      items,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, itemsPath);
  }
}

export async function saveQuotationWithItemsToCloud(
  ownerUid: string,
  staffIdRaw: string,
  quotationDoc: QuotationDocument
): Promise<void> {
  const staffId = toSafeFirestoreId(staffIdRaw, 'usr');
  const quotationId = toSafeFirestoreId(quotationDoc.id, 'qt');
  const quotationPath = `workspaces/${ownerUid}/staff/${staffId}/quotations/${quotationId}`;
  const quotationRef = doc(db, 'workspaces', ownerUid, 'staff', staffId, 'quotations', quotationId);

  const boundedItems = quotationDoc.items.slice(0, 100);
  const { totals } = calculateQuotation(
    boundedItems,
    quotationDoc.meta.discount,
    quotationDoc.meta.vatPercent,
    quotationDoc.meta.deliveryCharges
  );

  try {
    const [existingQuotationSnap, existingItemsSnap] = await Promise.all([
      getDoc(quotationRef),
      getDocs(
        query(
          collection(db, 'workspaces', ownerUid, 'staff', staffId, 'quotations', quotationId, 'items'),
          where('ownerUid', '==', ownerUid),
          where('staffId', '==', staffId),
          where('quotationId', '==', quotationId),
          limit(100)
        )
      ),
    ]);

    const batch = writeBatch(db);
    const sharedQuotationFields = {
      quotationNo: clampStr(quotationDoc.meta.quotationNo, 40),
      date: clampStr(quotationDoc.meta.date, 32),
      clientName: clampStr(quotationDoc.client.name, 180),
      clientAddress: clampStr(quotationDoc.client.address, 400),
      clientTrn: clampStr((quotationDoc.client.trn || '').trim(), 40),
      discount: safeNonNeg(quotationDoc.meta.discount, 0),
      deliveryCharges: safeNonNeg(quotationDoc.meta.deliveryCharges, 0),
      vatPercent: Math.min(100, safeNonNeg(quotationDoc.meta.vatPercent, 5)),
      subtotal: safeNonNeg(totals.subtotal, 0),
      grandTotal: safeNonNeg(totals.grandTotal, 0),
      itemCount: boundedItems.length,
      seller: toCloudSeller(quotationDoc.seller),
      updatedAt: serverTimestamp(),
    };

    if (existingQuotationSnap.exists()) {
      batch.update(quotationRef, sharedQuotationFields);
    } else {
      batch.set(quotationRef, {
        id: quotationId,
        ownerUid,
        staffId,
        ...sharedQuotationFields,
        createdAt: serverTimestamp(),
      });
    }

    const existingItemIds = new Set(existingItemsSnap.docs.map((d) => d.id));
    const nextItemIds = new Set<string>();

    boundedItems.forEach((item, index) => {
      const itemId = toSafeFirestoreId(item.id, `item_${index}`);
      nextItemIds.add(itemId);
      const itemRef = doc(
        db,
        'workspaces',
        ownerUid,
        'staff',
        staffId,
        'quotations',
        quotationId,
        'items',
        itemId
      );

      const mutableItemFields = {
        sortOrder: index,
        description: clampStr(item.description, 400),
        specification: clampStr(item.specification, 300),
        unit: clampStr(item.unit || 'PCS', 24, 'PCS'),
        quantity: safeNonNeg(item.quantity, 0),
        rate: safeNonNeg(item.rate, 0),
        updatedAt: serverTimestamp(),
      };

      if (existingItemIds.has(itemId)) {
        batch.update(itemRef, mutableItemFields);
      } else {
        batch.set(itemRef, {
          id: itemId,
          ownerUid,
          staffId,
          quotationId,
          ...mutableItemFields,
          createdAt: serverTimestamp(),
        });
      }
    });

    for (const oldItemId of existingItemIds) {
      if (!nextItemIds.has(oldItemId)) {
        const oldItemRef = doc(
          db,
          'workspaces',
          ownerUid,
          'staff',
          staffId,
          'quotations',
          quotationId,
          'items',
          oldItemId
        );
        batch.delete(oldItemRef);
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, quotationPath);
  }
}

export async function deleteQuotationWithItemsFromCloud(
  ownerUid: string,
  staffIdRaw: string,
  quotationIdRaw: string
): Promise<void> {
  const staffId = toSafeFirestoreId(staffIdRaw, 'usr');
  const quotationId = toSafeFirestoreId(quotationIdRaw, 'qt');
  const quotationPath = `workspaces/${ownerUid}/staff/${staffId}/quotations/${quotationId}`;

  try {
    const itemsSnap = await getDocs(
      query(
        collection(db, 'workspaces', ownerUid, 'staff', staffId, 'quotations', quotationId, 'items'),
        where('ownerUid', '==', ownerUid),
        where('staffId', '==', staffId),
        where('quotationId', '==', quotationId),
        limit(100)
      )
    );

    const batch = writeBatch(db);
    for (const itemDoc of itemsSnap.docs) {
      batch.delete(itemDoc.ref);
    }
    batch.delete(doc(db, 'workspaces', ownerUid, 'staff', staffId, 'quotations', quotationId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, quotationPath);
  }
}

export async function migrateSingleLocalAccountToCloudIfEmpty(
  ownerUid: string,
  localAcc: UserAccount
): Promise<CloudStaffBundle | null> {
  const existingCloudStaff = await fetchStaffProfiles(ownerUid, () => null);
  if (existingCloudStaff.length > 0) {
    return existingCloudStaff[0];
  }

  const seller = loadSellerProfile(localAcc.id);
  const nextNo = loadNextQuotationNumber(localAcc.id, localAcc.startingQuotationNo || '1');
  const autoDailyDate = loadAutoDailyDateSetting(localAcc.id);
  const autoIncrement = loadAutoIncrementSetting(localAcc.id);
  const savedQuotations = loadSavedQuotations(localAcc.id);
  const savedClients = loadSavedClients(localAcc.id);

  await createStaffProfileInCloud(ownerUid, localAcc, {
    nextQuotationNo: nextNo,
    autoDailyDate,
    autoIncrement,
    activeQuotationId: '',
    seller,
  });

  const clientsToMigrate = savedClients.length > 0 ? savedClients : DEFAULT_CLIENTS;
  for (const preset of clientsToMigrate.slice(0, 30)) {
    await saveClientToCloud(ownerUid, localAcc.id, preset);
  }

  const mergedDocs = new Map<string, QuotationDocument>();
  for (const qDoc of savedQuotations.slice(0, 20)) {
    mergedDocs.set(qDoc.id, qDoc);
  }

  for (const qDoc of mergedDocs.values()) {
    await saveQuotationWithItemsToCloud(ownerUid, localAcc.id, qDoc);
  }

  return {
    account: localAcc,
    nextQuotationNo: nextNo,
    autoDailyDate,
    autoIncrement,
    activeQuotationId: '',
    lastWhatsappPhone: '',
    seller,
    updatedAtIso: new Date().toISOString(),
  };
}

export function subscribeGlobalQuotationCounter(
  onData: (currentNumber: number) => void,
  callbacks?: CloudSyncListenerCallbacks
): Unsubscribe {
  const path = 'settings/quotationCounter';
  const ref = doc(db, 'settings', 'quotationCounter');

  return onSnapshot(
    ref,
    { includeMetadataChanges: true },
    (snapshot) => {
      callbacks?.onMetadata?.({
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
      });

      if (!snapshot.exists()) {
        onData(1);
        void setDoc(
          ref,
          {
            currentNumber: 1,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {
          // Ignore init race condition if another client initializes
        });
      } else {
        const rawNum = Number(snapshot.data()?.currentNumber);
        const parsed = Number.isFinite(rawNum) && rawNum >= 1 ? Math.floor(rawNum) : 1;
        onData(parsed);
      }
    },
    (error) => {
      callbacks?.onError?.(error);
      handleFirestoreError(error, OperationType.GET, path);
    }
  );
}

export function subscribeGlobalQuotations(
  localLogo: string | null,
  onData: (summaries: CloudQuotationSummary[]) => void,
  callbacks?: CloudSyncListenerCallbacks
): Unsubscribe {
  const path = 'quotations';
  const q = query(collection(db, 'quotations'), limit(120));

  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      callbacks?.onMetadata?.({
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
      });
      const summaries: CloudQuotationSummary[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          updatedAt: timestampToIso(data.updatedAt),
          seller: fromCloudSeller(data.seller, localLogo),
          client: {
            name: String(data.clientName || ''),
            address: String(data.clientAddress || ''),
            trn: String(data.clientTrn || ''),
          },
          meta: {
            quotationNo: String(data.quotationNo || data.id || d.id),
            date: String(data.date || formatSlashDate(new Date())),
            discount: safeNonNeg(data.discount, 0),
            deliveryCharges: safeNonNeg(data.deliveryCharges, 0),
            vatPercent: safeNonNeg(data.vatPercent, 5),
          },
          subtotal: safeNonNeg(data.subtotal, 0),
          grandTotal: safeNonNeg(data.grandTotal, 0),
          itemCount: Math.max(0, Math.round(Number(data.itemCount || 0))),
          staffName: typeof data.staffName === 'string' ? data.staffName : undefined,
          staffId: typeof data.staffId === 'string' ? data.staffId : undefined,
        };
      });

      summaries.sort((a, b) => {
        const numA = parseInt(a.meta.quotationNo, 10);
        const numB = parseInt(b.meta.quotationNo, 10);
        if (Number.isFinite(numA) && Number.isFinite(numB)) {
          return numB - numA;
        }
        return b.updatedAt.localeCompare(a.updatedAt);
      });

      onData(summaries);
    },
    (error) => {
      callbacks?.onError?.(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function fetchGlobalQuotationWithItems(
  summary: CloudQuotationSummary
): Promise<QuotationDocument> {
  const quotationId = toSafeFirestoreId(summary.id, 'qt');
  const itemsPath = `quotations/${quotationId}/items`;

  try {
    const q = query(
      collection(db, 'quotations', quotationId, 'items'),
      limit(100)
    );
    const snap = await getDocs(q);
    const itemEntries = snap.docs.map((d) => {
      const data = d.data();
      return {
        sortOrder: Number(data.sortOrder ?? 0),
        item: {
          id: String(data.id || d.id),
          description: String(data.description || ''),
          specification: String(data.specification || ''),
          unit: String(data.unit || 'PCS'),
          quantity: safeNonNeg(data.quantity, 0),
          rate: safeNonNeg(data.rate, 0),
        } satisfies QuotationLineItem,
      };
    });
    itemEntries.sort((a, b) => a.sortOrder - b.sortOrder);

    const items: QuotationLineItem[] =
      itemEntries.length > 0
        ? itemEntries.map((entry) => entry.item)
        : [
            {
              id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              description: '',
              specification: '',
              unit: 'PCS',
              quantity: 0,
              rate: 0,
            },
          ];

    return {
      id: quotationId,
      updatedAt: summary.updatedAt,
      seller: summary.seller,
      client: summary.client,
      meta: summary.meta,
      items,
      staffName: summary.staffName,
      staffId: summary.staffId,
      summaryTotals: {
        grandTotal: summary.grandTotal,
        itemCount: summary.itemCount,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, itemsPath);
  }
}

export async function setGlobalQuotationCounter(
  nextNumber: number,
  staffId: string,
  staffName: string
): Promise<number> {
  const safeNum = Math.min(9999999, Math.max(1, Math.floor(Number(nextNumber) || 1)));
  const path = 'settings/quotationCounter';
  const counterRef = doc(db, 'settings', 'quotationCounter');
  try {
    await setDoc(
      counterRef,
      {
        currentNumber: safeNum,
        updatedAt: serverTimestamp(),
        updatedByStaffId: clampStr(staffId, 128),
        updatedByStaffName: clampStr(staffName, 120),
      },
      { merge: true }
    );
    return safeNum;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function atomicClaimAndSaveQuotation(params: {
  quotationDoc: QuotationDocument;
  staffId: string;
  staffName: string;
  preferredNumber?: number;
}): Promise<{ claimedQuotationNo: string; nextQuotationNo: string }> {
  const counterRef = doc(db, 'settings', 'quotationCounter');
  const boundedItems = params.quotationDoc.items.slice(0, 100);
  const { totals } = calculateQuotation(
    boundedItems,
    params.quotationDoc.meta.discount,
    params.quotationDoc.meta.vatPercent,
    params.quotationDoc.meta.deliveryCharges
  );

  return runTransaction(db, async (transaction) => {
    // a) Read latest currentNumber from settings/quotationCounter
    const counterSnap = await transaction.get(counterRef);
    let targetNum = 1;
    if (
      params.preferredNumber !== undefined &&
      Number.isFinite(params.preferredNumber) &&
      params.preferredNumber >= 1
    ) {
      targetNum = Math.min(9999999, Math.floor(params.preferredNumber));
    } else if (counterSnap.exists()) {
      const val = Number(counterSnap.data()?.currentNumber);
      targetNum = Number.isFinite(val) && val >= 1 ? Math.floor(val) : 1;
    }

    // b) Check if targetNum document already exists in quotations
    let finalNum = targetNum;
    let targetQuotationRef = doc(db, 'quotations', String(finalNum));
    let existingSnap = await transaction.get(targetQuotationRef);

    while (existingSnap.exists()) {
      finalNum += 1;
      targetQuotationRef = doc(db, 'quotations', String(finalNum));
      existingSnap = await transaction.get(targetQuotationRef);
    }

    const claimedQuotationNo = String(finalNum);
    const nextQuotationNo = String(finalNum + 1);

    // c) Save quotation to root quotations/{finalNum}
    const quotationPayload = {
      id: claimedQuotationNo,
      quotationNo: claimedQuotationNo,
      date: clampStr(params.quotationDoc.meta.date, 32),
      clientName: clampStr(params.quotationDoc.client.name, 180),
      clientAddress: clampStr(params.quotationDoc.client.address, 400),
      clientTrn: clampStr((params.quotationDoc.client.trn || '').trim(), 40),
      discount: safeNonNeg(params.quotationDoc.meta.discount, 0),
      deliveryCharges: safeNonNeg(params.quotationDoc.meta.deliveryCharges, 0),
      vatPercent: Math.min(100, safeNonNeg(params.quotationDoc.meta.vatPercent, 5)),
      subtotal: safeNonNeg(totals.subtotal, 0),
      grandTotal: safeNonNeg(totals.grandTotal, 0),
      itemCount: boundedItems.length,
      staffId: clampStr(params.staffId, 128),
      staffName: clampStr(params.staffName, 120),
      seller: toCloudSeller(params.quotationDoc.seller),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    transaction.set(targetQuotationRef, quotationPayload);

    // Save line items in subcollection quotations/{finalNum}/items/{itemId}
    boundedItems.forEach((item, index) => {
      const itemId = toSafeFirestoreId(item.id, `item_${index}`);
      const itemRef = doc(db, 'quotations', claimedQuotationNo, 'items', itemId);
      transaction.set(itemRef, {
        id: itemId,
        quotationId: claimedQuotationNo,
        sortOrder: index,
        description: clampStr(item.description, 400),
        specification: clampStr(item.specification, 300),
        unit: clampStr(item.unit || 'PCS', 24, 'PCS'),
        quantity: safeNonNeg(item.quantity, 0),
        rate: safeNonNeg(item.rate, 0),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // d) Increment settings/quotationCounter.currentNumber by +1
    transaction.set(
      counterRef,
      {
        currentNumber: finalNum + 1,
        updatedAt: serverTimestamp(),
        updatedByStaffId: clampStr(params.staffId, 128),
        updatedByStaffName: clampStr(params.staffName, 120),
      },
      { merge: true }
    );

    return {
      claimedQuotationNo,
      nextQuotationNo,
    };
  });
}

export async function deleteGlobalQuotation(quotationId: string): Promise<void> {
  const safeId = toSafeFirestoreId(quotationId, 'qt');
  const path = `quotations/${safeId}`;
  try {
    const itemsSnap = await getDocs(
      query(collection(db, 'quotations', safeId, 'items'), limit(100))
    );
    const batch = writeBatch(db);
    for (const itemDoc of itemsSnap.docs) {
      batch.delete(itemDoc.ref);
    }
    batch.delete(doc(db, 'quotations', safeId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllGlobalQuotationsAndResetCounter(
  staffId: string,
  staffName: string
): Promise<void> {
  const path = 'quotations';
  try {
    const snap = await getDocs(query(collection(db, 'quotations'), limit(200)));
    for (const qDoc of snap.docs) {
      const itemsSnap = await getDocs(
        query(collection(db, 'quotations', qDoc.id, 'items'), limit(100))
      );
      const batch = writeBatch(db);
      for (const itemDoc of itemsSnap.docs) {
        batch.delete(itemDoc.ref);
      }
      batch.delete(qDoc.ref);
      await batch.commit();
    }
    await setGlobalQuotationCounter(1, staffId, staffName);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

