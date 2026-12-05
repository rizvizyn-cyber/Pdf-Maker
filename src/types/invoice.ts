export interface SellerProfile {
  companyNamePrimary: string;
  companyNameSecondary: string;
  companyArabicPrimary: string;
  companyArabicSecondary: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  addressArabicLine1: string;
  addressArabicLine2: string;
  customLogoDataUrl: string | null;
  documentTitle: string;
  thankYouScript: string;
  thankYouSubtext: string;
  navyColor: string;
  orangeColor: string;
  trn?: string;
}

export interface ClientDetails {
  name: string;
  address: string;
  trn?: string;
}

export interface QuotationMeta {
  quotationNo: string;
  date: string;
  discount: number;
  deliveryCharges: number;
  vatPercent: number;
}

export interface QuotationLineItem {
  id: string;
  description: string;
  specification: string;
  unit: string;
  quantity: number;
  rate: number;
}

export interface QuotationDocument {
  id: string;
  updatedAt: string;
  seller: SellerProfile;
  client: ClientDetails;
  meta: QuotationMeta;
  items: QuotationLineItem[];
  staffName?: string;
  staffId?: string;
  summaryTotals?: {
    grandTotal: number;
    itemCount: number;
  };
}

export interface SavedClientPreset {
  id: string;
  client: ClientDetails;
}

export interface CalculatedLineItem extends QuotationLineItem {
  total: number;
}

export interface QuotationTotals {
  subtotal: number;
  discount: number;
  deliveryCharges: number;
  taxableAmount: number;
  vatAmount: number;
  grandTotal: number;
}

export interface UserAccount {
  id: string;
  name: string;
  pinHash: string;
  startingQuotationNo: string;
  createdAt: string;
  role?: 'admin' | 'staff';
  isAdmin?: boolean;
}

export type CloudSyncState = 'synced' | 'syncing' | 'offline' | 'error' | 'local-only';
