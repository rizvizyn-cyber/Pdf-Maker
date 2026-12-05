import { UserAccount } from '../types/invoice';

const ACCOUNTS_REGISTRY_KEY = 'zahrat_accounts_registry_v1';
const ACTIVE_USER_ID_KEY = 'zahrat_active_user_id_v1';

const LEGACY_KEYS = {
  SELLER_PROFILE: 'zahrat_quotation_seller_v2',
  SAVED_QUOTATIONS: 'zahrat_quotation_history_v2',
  SAVED_CLIENTS: 'zahrat_quotation_clients_v2',
  ACTIVE_DRAFT: 'zahrat_quotation_draft_v2',
  QUOTATION_COUNTER: 'zahrat_quotation_counter_v2',
  AUTO_INCREMENT_FLAG: 'zahrat_quotation_auto_inc_v2',
  AUTO_DAILY_DATE_FLAG: 'zahrat_quotation_auto_date_v2',
};

export function normalizeAccountName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

export async function hashPin(pin: string, salt = 'zahrat-pin-v1'): Promise<string> {
  const input = `${salt}:${pin.trim()}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const encoded = new TextEncoder().encode(input);
    const buffer = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }

  // Deterministic fallback for restricted non-secure origins
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export function isUserAdmin(user: UserAccount | null | undefined): boolean {
  if (!user) return false;
  if (user.role === 'admin' || user.isAdmin === true) return true;
  return normalizeAccountName(user.name) === 'zynrizvi7';
}

export function loadAccounts(): UserAccount[] {
  try {
    const raw = localStorage.getItem(ACCOUNTS_REGISTRY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (u): u is UserAccount =>
          Boolean(u) &&
          typeof u.id === 'string' &&
          typeof u.name === 'string' &&
          typeof u.pinHash === 'string'
      )
      .map((acc) => {
        const adminFlag = normalizeAccountName(acc.name) === 'zynrizvi7' || acc.role === 'admin' || acc.isAdmin === true;
        return {
          ...acc,
          role: adminFlag ? 'admin' : (acc.role || 'staff'),
          isAdmin: adminFlag,
        };
      });
  } catch {
    return [];
  }
}

function saveAccounts(accounts: UserAccount[]): void {
  try {
    localStorage.setItem(ACCOUNTS_REGISTRY_KEY, JSON.stringify(accounts));
  } catch {
    // Ignore storage error
  }
}

export function upsertLocalAccount(account: UserAccount): void {
  const existing = loadAccounts();
  const norm = normalizeAccountName(account.name);
  const idx = existing.findIndex(
    (acc) => acc.id === account.id || normalizeAccountName(acc.name) === norm
  );
  const next =
    idx >= 0
      ? existing.map((acc, i) => (i === idx ? account : acc))
      : [...existing, account];
  saveAccounts(next);
}

export async function deriveCloudAuthCredentials(
  name: string,
  pin: string
): Promise<{ email: string; password: string; normalizedName: string }> {
  const normalizedName = normalizeAccountName(name);
  const asciiSlug =
    normalizedName
      .replace(/[^a-z0-9]+/g, '.')
      .replace(/^\.+|\.+$/g, '')
      .slice(0, 24) || 'staff';
  const nameDigest = (await hashPin(normalizedName, 'zahrat-name-slug-v1')).slice(0, 8);
  const email = `${asciiSlug}.${nameDigest}@zahratalnouf.app`;
  const password = await hashPin(pin.trim(), `zahrat-fb-auth-v1:${normalizedName}`);
  return { email, password, normalizedName };
}

export function getActiveUserId(): string | null {
  try {
    const raw = localStorage.getItem(ACTIVE_USER_ID_KEY);
    return raw && raw.trim() ? raw.trim() : null;
  } catch {
    return null;
  }
}

export function setActiveUserId(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(ACTIVE_USER_ID_KEY, userId);
    } else {
      localStorage.removeItem(ACTIVE_USER_ID_KEY);
    }
  } catch {
    // Ignore storage error
  }
}

export function getActiveUser(): UserAccount | null {
  const activeId = getActiveUserId();
  if (!activeId) return null;
  const accounts = loadAccounts();
  return accounts.find((acc) => acc.id === activeId) || null;
}

export function hasLegacyWorkspaceData(): boolean {
  try {
    return Boolean(
      localStorage.getItem(LEGACY_KEYS.ACTIVE_DRAFT) ||
        localStorage.getItem(LEGACY_KEYS.SAVED_QUOTATIONS) ||
        localStorage.getItem(LEGACY_KEYS.SELLER_PROFILE)
    );
  } catch {
    return false;
  }
}

export function getUserStorageKey(userId: string, suffix: string): string {
  return `zahrat_u_${userId}_${suffix}`;
}

export function importLegacyWorkspaceToUser(userId: string): void {
  try {
    const pairs: [string, string][] = [
      [LEGACY_KEYS.SELLER_PROFILE, getUserStorageKey(userId, 'seller_v2')],
      [LEGACY_KEYS.SAVED_QUOTATIONS, getUserStorageKey(userId, 'history_v2')],
      [LEGACY_KEYS.SAVED_CLIENTS, getUserStorageKey(userId, 'clients_v2')],
      [LEGACY_KEYS.ACTIVE_DRAFT, getUserStorageKey(userId, 'draft_v2')],
      [LEGACY_KEYS.QUOTATION_COUNTER, getUserStorageKey(userId, 'counter_v2')],
      [LEGACY_KEYS.AUTO_INCREMENT_FLAG, getUserStorageKey(userId, 'auto_inc_v2')],
      [LEGACY_KEYS.AUTO_DAILY_DATE_FLAG, getUserStorageKey(userId, 'auto_date_v2')],
    ];

    for (const [oldKey, newKey] of pairs) {
      const value = localStorage.getItem(oldKey);
      if (value !== null) {
        localStorage.setItem(newKey, value);
      }
    }
  } catch {
    // Ignore storage error
  }
}

export async function createAccount(params: {
  name: string;
  pin: string;
  startingQuotationNo?: string;
  importExistingData?: boolean;
}): Promise<{ ok: true; user: UserAccount } | { ok: false; error: string }> {
  const cleanName = params.name.trim().replace(/\s+/g, ' ');
  const cleanPin = params.pin.trim();
  const cleanStartNo = (params.startingQuotationNo || '1').trim() || '1';

  if (cleanName.length < 2) {
    return { ok: false, error: 'Please enter a valid name (at least 2 characters).' };
  }

  if (cleanPin.length < 4) {
    return { ok: false, error: 'PIN must be at least 4 digits/characters.' };
  }

  const existing = loadAccounts();
  const targetNormalized = normalizeAccountName(cleanName);
  if (existing.some((acc) => normalizeAccountName(acc.name) === targetNormalized)) {
    return {
      ok: false,
      error: `An account named "${cleanName}" already exists. Sign in or pick another name.`,
    };
  }

  const id = `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const pinHash = await hashPin(cleanPin, id);

  const adminFlag = targetNormalized === 'zynrizvi7';
  const newUser: UserAccount = {
    id,
    name: cleanName,
    pinHash,
    startingQuotationNo: cleanStartNo,
    createdAt: new Date().toISOString(),
    role: adminFlag ? 'admin' : 'staff',
    isAdmin: adminFlag,
  };

  saveAccounts([...existing, newUser]);

  if (params.importExistingData) {
    importLegacyWorkspaceToUser(id);
  } else {
    try {
      localStorage.setItem(getUserStorageKey(id, 'counter_v2'), cleanStartNo);
    } catch {
      // Ignore storage error
    }
  }

  setActiveUserId(id);
  return { ok: true, user: newUser };
}

export async function authenticateAccount(
  name: string,
  pin: string
): Promise<{ ok: true; user: UserAccount } | { ok: false; error: string }> {
  const cleanName = name.trim();
  const cleanPin = pin.trim();

  if (!cleanName) {
    return { ok: false, error: 'Please enter or select your account name.' };
  }
  if (!cleanPin) {
    return { ok: false, error: 'Please enter your PIN.' };
  }

  const accounts = loadAccounts();
  const normalizedTarget = normalizeAccountName(cleanName);
  const found = accounts.find((acc) => normalizeAccountName(acc.name) === normalizedTarget);

  if (!found) {
    return { ok: false, error: `No account found for "${cleanName}". Create a new account first.` };
  }

  const candidateHash = await hashPin(cleanPin, found.id);
  if (candidateHash !== found.pinHash) {
    return { ok: false, error: 'Incorrect PIN. Please try again.' };
  }

  setActiveUserId(found.id);
  return { ok: true, user: found };
}

export function deleteAccount(userId: string): void {
  const remaining = loadAccounts().filter((acc) => acc.id !== userId);
  saveAccounts(remaining);

  if (getActiveUserId() === userId) {
    setActiveUserId(null);
  }

  try {
    const suffixes = [
      'seller_v2',
      'history_v2',
      'clients_v2',
      'draft_v2',
      'counter_v2',
      'auto_inc_v2',
      'auto_date_v2',
    ];
    for (const suffix of suffixes) {
      localStorage.removeItem(getUserStorageKey(userId, suffix));
    }
  } catch {
    // Ignore storage error
  }
}
