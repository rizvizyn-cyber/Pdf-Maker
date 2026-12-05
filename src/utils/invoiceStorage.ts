import {
  CalculatedLineItem,
  QuotationDocument,
  QuotationLineItem,
  QuotationTotals,
  SavedClientPreset,
  SellerProfile,
} from '../types/invoice';
import { getUserStorageKey } from './accountStorage';

export const DEFAULT_SELLER_PROFILE: SellerProfile = {
  companyNamePrimary: 'ZAHRAT AL NOUF',
  companyNameSecondary: 'BLDG MAT LLC',
  companyArabicPrimary: 'زهرة النوف',
  companyArabicSecondary: 'لتجارة مواد البناء ذ.م.م',
  phone: '054 353 8106',
  addressLine1: 'Al Sajaa Industrial Area',
  addressLine2: 'Sharjah - U.A.E',
  addressArabicLine1: 'المنطقة الصناعية السجعة',
  addressArabicLine2: 'الشارقة - الإمارات العربية المتحدة',
  customLogoDataUrl: null,
  documentTitle: 'QUOTATION',
  thankYouScript: 'Thank you for your business!',
  thankYouSubtext: 'We appreciate your trust and look forward to serving you again.',
  navyColor: '#0A1238',
  orangeColor: '#FF5E00',
};

export const DEFAULT_CLIENTS: SavedClientPreset[] = [
  {
    id: 'client-al-baraha',
    client: {
      name: 'AL BARAHA BUILDING CONTRACTING LLC',
      address: 'AJMAN, UAE',
    },
  },
];

export function formatSlashDate(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

export function incrementQuotationNumber(currentNo: string): string {
  const trimmed = currentNo.trim();
  if (!trimmed) return '1';
  if (/^\d+$/.test(trimmed)) {
    const next = parseInt(trimmed, 10) + 1;
    return String(next).padStart(trimmed.length > 2 ? trimmed.length : 1, '0');
  }
  const match = trimmed.match(/^(.*?)(\d+)([^\d]*)$/);
  if (match) {
    const [, prefix, digits, suffix] = match;
    const nextDigits = String(parseInt(digits, 10) + 1).padStart(digits.length, '0');
    return `${prefix}${nextDigits}${suffix}`;
  }
  return `${trimmed}-1`;
}

export function loadNextQuotationNumber(userId: string, fallbackStart = '1'): string {
  try {
    const raw = localStorage.getItem(getUserStorageKey(userId, 'counter_v2'));
    return raw && raw.trim() ? raw.trim() : fallbackStart;
  } catch {
    return fallbackStart;
  }
}

export function saveNextQuotationNumber(userId: string, nextNo: string): void {
  try {
    localStorage.setItem(getUserStorageKey(userId, 'counter_v2'), nextNo);
  } catch {
    // Ignore storage error
  }
}

export function loadAutoIncrementSetting(userId: string): boolean {
  try {
    const raw = localStorage.getItem(getUserStorageKey(userId, 'auto_inc_v2'));
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveAutoIncrementSetting(userId: string, enabled: boolean): void {
  try {
    localStorage.setItem(getUserStorageKey(userId, 'auto_inc_v2'), String(enabled));
  } catch {
    // Ignore storage error
  }
}

export function loadAutoDailyDateSetting(userId: string): boolean {
  try {
    const raw = localStorage.getItem(getUserStorageKey(userId, 'auto_date_v2'));
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function saveAutoDailyDateSetting(userId: string, enabled: boolean): void {
  try {
    localStorage.setItem(getUserStorageKey(userId, 'auto_date_v2'), String(enabled));
  } catch {
    // Ignore storage error
  }
}

function createUniqueId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createSampleQuotation(
  seller: SellerProfile = DEFAULT_SELLER_PROFILE,
  quotationNo = '1'
): QuotationDocument {
  return {
    id: createUniqueId('qt'),
    updatedAt: new Date().toISOString(),
    seller: { ...seller },
    client: {
      name: '',
      address: '',
    },
    meta: {
      quotationNo,
      date: formatSlashDate(new Date()),
      discount: 0,
      deliveryCharges: 0,
      vatPercent: 5,
    },
    items: [
      {
        id: 'item-1',
        description: 'WOOD 40mm x 80mm\nLength 4 Meter',
        specification: '40mm x 80mm\nLength: 4 Meter',
        unit: 'PCS',
        quantity: 2000,
        rate: 26,
      },
    ],
  };
}

export function createBlankQuotation(
  seller: SellerProfile = DEFAULT_SELLER_PROFILE,
  nextQuotationNo: string
): QuotationDocument {
  return {
    id: createUniqueId('qt'),
    updatedAt: new Date().toISOString(),
    seller: { ...seller },
    client: {
      name: '',
      address: '',
    },
    meta: {
      quotationNo: nextQuotationNo,
      date: formatSlashDate(new Date()),
      discount: 0,
      deliveryCharges: 0,
      vatPercent: 5,
    },
    items: [
      {
        id: createUniqueId('item'),
        description: '',
        specification: '',
        unit: 'PCS',
        quantity: 0,
        rate: 0,
      },
    ],
  };
}

export function calculateQuotation(
  items: QuotationLineItem[],
  discountInput: number,
  vatPercentInput: number,
  deliveryChargesInput = 0
): {
  lines: CalculatedLineItem[];
  totals: QuotationTotals;
} {
  let subtotal = 0;

  const lines: CalculatedLineItem[] = items.map((item) => {
    const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0;
    const rate = Number.isFinite(item.rate) ? Math.max(0, item.rate) : 0;
    const total = Math.round(qty * rate * 100) / 100;
    subtotal += total;

    return {
      ...item,
      total,
    };
  });

  subtotal = Math.round(subtotal * 100) / 100;
  const discount = Math.min(
    subtotal,
    Math.round((Number.isFinite(discountInput) ? Math.max(0, discountInput) : 0) * 100) / 100
  );
  const deliveryCharges =
    Math.round(
      (Number.isFinite(deliveryChargesInput) ? Math.max(0, deliveryChargesInput) : 0) * 100
    ) / 100;
  const taxableAmount = Math.round((subtotal - discount + deliveryCharges) * 100) / 100;
  const vatPct = Number.isFinite(vatPercentInput) ? Math.max(0, vatPercentInput) : 0;
  const vatAmount = Math.round(taxableAmount * (vatPct / 100) * 100) / 100;
  const grandTotal = Math.round((taxableAmount + vatAmount) * 100) / 100;

  return {
    lines,
    totals: {
      subtotal,
      discount,
      deliveryCharges,
      taxableAmount,
      vatAmount,
      grandTotal,
    },
  };
}

export function loadSellerProfile(userId: string): SellerProfile {
  try {
    const raw = localStorage.getItem(getUserStorageKey(userId, 'seller_v2'));
    if (!raw) return DEFAULT_SELLER_PROFILE;
    return { ...DEFAULT_SELLER_PROFILE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SELLER_PROFILE;
  }
}

export function saveSellerProfile(userId: string, profile: SellerProfile): void {
  try {
    localStorage.setItem(getUserStorageKey(userId, 'seller_v2'), JSON.stringify(profile));
  } catch {
    // Ignore storage error
  }
}

function normalizeQuotation(raw: unknown): QuotationDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<QuotationDocument>;
  if (!candidate.meta || typeof candidate.meta.quotationNo !== 'string') return null;

  const rawItems = Array.isArray(candidate.items) ? candidate.items : [];
  const items: QuotationLineItem[] =
    rawItems.length > 0
      ? rawItems.map((it, idx) => ({
          id: typeof it?.id === 'string' && it.id ? it.id : `item-${Date.now()}-${idx}`,
          description: typeof it?.description === 'string' ? it.description : '',
          specification: typeof it?.specification === 'string' ? it.specification : '',
          unit: typeof it?.unit === 'string' && it.unit ? it.unit : 'PCS',
          quantity: Number.isFinite(Number(it?.quantity)) ? Math.max(0, Number(it.quantity)) : 0,
          rate: Number.isFinite(Number(it?.rate)) ? Math.max(0, Number(it.rate)) : 0,
        }))
      : [
          {
            id: createUniqueId('item'),
            description: '',
            specification: '',
            unit: 'PCS',
            quantity: 0,
            rate: 0,
          },
        ];

  return {
    id: typeof candidate.id === 'string' && candidate.id ? candidate.id : createUniqueId('qt'),
    updatedAt:
      typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date().toISOString(),
    seller: {
      ...DEFAULT_SELLER_PROFILE,
      ...(candidate.seller && typeof candidate.seller === 'object' ? candidate.seller : {}),
    },
    client: {
      name: typeof candidate.client?.name === 'string' ? candidate.client.name : '',
      address: typeof candidate.client?.address === 'string' ? candidate.client.address : '',
    },
    meta: {
      quotationNo: String(candidate.meta.quotationNo),
      date:
        typeof candidate.meta.date === 'string' && candidate.meta.date
          ? candidate.meta.date
          : formatSlashDate(new Date()),
      discount: Number.isFinite(Number(candidate.meta.discount))
        ? Math.max(0, Number(candidate.meta.discount))
        : 0,
      deliveryCharges: Number.isFinite(Number(candidate.meta.deliveryCharges))
        ? Math.max(0, Number(candidate.meta.deliveryCharges))
        : 0,
      vatPercent: Number.isFinite(Number(candidate.meta.vatPercent))
        ? Math.max(0, Number(candidate.meta.vatPercent))
        : 5,
    },
    items,
  };
}

export function loadSavedQuotations(userId: string): QuotationDocument[] {
  try {
    const raw = localStorage.getItem(getUserStorageKey(userId, 'history_v2'));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((entry) => normalizeQuotation(entry))
      .filter((entry): entry is QuotationDocument => entry !== null);
  } catch {
    return [];
  }
}

export function saveQuotationsList(userId: string, list: QuotationDocument[]): void {
  try {
    localStorage.setItem(getUserStorageKey(userId, 'history_v2'), JSON.stringify(list));
  } catch {
    // Ignore storage error
  }
}

export function loadSavedClients(userId: string): SavedClientPreset[] {
  try {
    const raw = localStorage.getItem(getUserStorageKey(userId, 'clients_v2'));
    if (!raw) return DEFAULT_CLIENTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_CLIENTS;
  } catch {
    return DEFAULT_CLIENTS;
  }
}

export function saveClientsList(userId: string, clients: SavedClientPreset[]): void {
  try {
    localStorage.setItem(getUserStorageKey(userId, 'clients_v2'), JSON.stringify(clients));
  } catch {
    // Ignore storage error
  }
}

export function loadActiveDraft(userId: string): QuotationDocument | null {
  try {
    const raw = localStorage.getItem(getUserStorageKey(userId, 'draft_v2'));
    if (!raw) return null;
    return normalizeQuotation(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function saveActiveDraft(userId: string, doc: QuotationDocument): void {
  try {
    localStorage.setItem(getUserStorageKey(userId, 'draft_v2'), JSON.stringify(doc));
  } catch {
    // Ignore storage error
  }
}

export function loadPendingSyncIds(userId: string): string[] {
  try {
    const raw = localStorage.getItem(getUserStorageKey(userId, 'pending_sync_ids_v1'));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function savePendingSyncIds(userId: string, ids: string[]): void {
  try {
    localStorage.setItem(
      getUserStorageKey(userId, 'pending_sync_ids_v1'),
      JSON.stringify(Array.from(new Set(ids)))
    );
  } catch {
    // Ignore storage error
  }
}

