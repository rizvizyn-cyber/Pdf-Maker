import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  Moon,
  ShieldCheck,
  Sun,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { UserAccount } from '../types/invoice';
import { hasLegacyWorkspaceData, isUserAdmin } from '../utils/accountStorage';

type AuthTab = 'signin' | 'create';

interface AccountModalProps {
  mode: 'gate' | 'modal';
  isOpen: boolean;
  localAccounts: UserAccount[];
  activeUser: UserAccount | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onSignInWithPin: (params: {
    name: string;
    pin: string;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  onCreateAccountWithPin: (params: {
    name: string;
    pin: string;
    startingQuotationNo: string;
    importExistingData: boolean;
  }) => Promise<{ ok: true } | { ok: false; error: string }>;
  onDeleteAccount: (userId: string) => Promise<void>;
  onSignOutStaff: () => void;
  onClose?: () => void;
}

const inputClass =
  'w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0A1238] dark:focus:border-[#FF5E00] focus:outline-none focus:ring-2 focus:ring-[#0A1238]/15 dark:focus:ring-[#FF5E00]/20 transition-all min-w-0';

export function AccountModal({
  mode,
  isOpen,
  localAccounts,
  activeUser,
  theme,
  onToggleTheme,
  onSignInWithPin,
  onCreateAccountWithPin,
  onDeleteAccount,
  onSignOutStaff,
  onClose,
}: AccountModalProps) {
  const [tab, setTab] = useState<AuthTab>(() => (localAccounts.length > 0 ? 'signin' : 'create'));

  const [signInName, setSignInName] = useState('');
  const [signInPin, setSignInPin] = useState('');
  const [showSignInPin, setShowSignInPin] = useState(false);

  const [createName, setCreateName] = useState('');
  const [createPin, setCreatePin] = useState('');
  const [showCreatePin, setShowCreatePin] = useState(false);
  const [startingNo, setStartingNo] = useState('1');
  const [importExisting, setImportExisting] = useState(() => hasLegacyWorkspaceData());

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const signInPinRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen && mode === 'modal') return;
    setTab(localAccounts.length > 0 ? 'signin' : 'create');
    setSignInPin('');
    setCreatePin('');
    setError('');
    setConfirmDeleteId(null);
    setImportExisting(hasLegacyWorkspaceData() && localAccounts.length === 0);
  }, [isOpen, mode, localAccounts.length]);

  useEffect(() => {
    if (mode !== 'modal' || !isOpen || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, isOpen, onClose]);

  if (mode === 'modal' && !isOpen) return null;

  const handleSelectQuickAccount = (acc: UserAccount) => {
    setTab('signin');
    setSignInName(acc.name);
    setSignInPin('');
    setError('');
    setConfirmDeleteId(null);
    window.setTimeout(() => {
      signInPinRef.current?.focus();
    }, 30);
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    const cleanName = signInName.trim();
    const cleanPin = signInPin.trim();
    if (!cleanName) {
      setError('Please enter or select your name.');
      return;
    }
    if (!cleanPin) {
      setError('Please enter your PIN.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onSignInWithPin({ name: cleanName, pin: cleanPin });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setSignInPin('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    const cleanName = createName.trim().replace(/\s+/g, ' ');
    const cleanPin = createPin.trim();
    const cleanStartNo = (startingNo || '1').trim().slice(0, 40) || '1';

    if (cleanName.length < 2) {
      setError('Please enter a valid name (at least 2 characters).');
      return;
    }
    if (cleanName.length > 80) {
      setError('Name must be 80 characters or fewer.');
      return;
    }
    if (cleanPin.length < 4) {
      setError('PIN must be at least 4 digits/characters.');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onCreateAccountWithPin({
        name: cleanName,
        pin: cleanPin,
        startingQuotationNo: cleanStartNo,
        importExistingData: importExisting,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setCreateName('');
      setCreatePin('');
      setStartingNo('1');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClick = async (userId: string) => {
    setSubmitting(true);
    try {
      await onDeleteAccount(userId);
      setConfirmDeleteId(null);
    } finally {
      setSubmitting(false);
    }
  };

  const cardContent = (
    <div className="w-full max-w-md rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_24px_60px_-14px_rgba(10,18,56,0.24)] dark:shadow-[0_28px_70px_-14px_rgba(0,0,0,0.85)] overflow-hidden min-w-0">
      <div className="h-1 w-full bg-gradient-to-r from-[#0A1238] via-[#FF5E00] to-[#0A1238]" />
      {/* Header */}
      <div className="px-5 py-4 bg-slate-50/70 dark:bg-slate-950/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#0A1238] dark:bg-[#FF5E00]/15 text-white dark:text-[#FF5E00] flex items-center justify-center shrink-0 shadow-xs">
            <KeyRound className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate font-display">
              {mode === 'gate' ? 'Quotation Studio · Sign In' : 'Switch or Manage Accounts'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              Name &amp; PIN protected workspace
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {mode === 'gate' && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          )}
          {mode === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close account switcher"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-5 space-y-4 max-h-[82vh] overflow-y-auto studio-scroll">
        {/* Current Active Staff Bar (in modal mode) */}
        {activeUser && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-center justify-between gap-3 min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {activeUser.name}
                  </span>
                  {isUserAdmin(activeUser) && (
                    <span className="inline-flex items-center gap-0.5 rounded-md bg-[#FF5E00] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shrink-0">
                      <ShieldCheck className="w-2.5 h-2.5" />
                      Admin
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {isUserAdmin(activeUser)
                    ? 'Admin workspace (can edit Quotation # & delete history)'
                    : 'Active workspace'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOutStaff}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Lock
            </button>
          </div>
        )}

        {/* Segmented Tabs with Shared Spring Slider */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
          <button
            type="button"
            onClick={() => {
              setTab('signin');
              setError('');
            }}
            className={`relative py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'signin'
                ? 'text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab === 'signin' && (
              <motion.span
                layoutId={`auth-tab-pill-${mode}`}
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-lg bg-[#0A1238] dark:bg-[#FF5E00] shadow-xs"
              />
            )}
            <LogIn className="w-3.5 h-3.5 relative z-10" />
            <span className="relative z-10">
              Sign In{localAccounts.length > 0 ? ` (${localAccounts.length})` : ''}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setError('');
            }}
            className={`relative py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'create'
                ? 'text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab === 'create' && (
              <motion.span
                layoutId={`auth-tab-pill-${mode}`}
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute inset-0 rounded-lg bg-[#0A1238] dark:bg-[#FF5E00] shadow-xs"
              />
            )}
            <UserPlus className="w-3.5 h-3.5 relative z-10" />
            <span className="relative z-10">New Account</span>
          </button>
        </div>

        {/* Registered Staff Users Quick Select */}
        {tab === 'signin' && localAccounts.length > 0 && (
          <div className="space-y-1.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Select your account:
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto studio-scroll pr-0.5">
              {localAccounts.map((acc) => {
                const isSelected =
                  signInName.trim().toLowerCase() === acc.name.trim().toLowerCase();
                const isConfirmingDelete = confirmDeleteId === acc.id;
                return (
                  <div
                    key={acc.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-all min-w-0 ${
                      isSelected
                        ? 'border-[#0A1238] dark:border-[#FF5E00] bg-[#0A1238]/[0.05] dark:bg-[#FF5E00]/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectQuickAccount(acc)}
                      className="flex-1 min-w-0 text-left flex items-center gap-2.5 cursor-pointer"
                    >
                      <span
                        className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'bg-[#0A1238] dark:bg-[#FF5E00] text-white'
                            : 'bg-[#0A1238]/10 dark:bg-slate-800 text-[#0A1238] dark:text-slate-200'
                        }`}
                      >
                        {acc.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {acc.name}
                      </span>
                      {isUserAdmin(acc) && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-[#FF5E00]/15 text-[#FF5E00] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0">
                          Admin
                        </span>
                      )}
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleDeleteClick(acc.id)}
                          className="px-2 py-1 rounded bg-red-600 text-[11px] font-semibold text-white hover:bg-red-700 cursor-pointer"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-1.5 py-1 rounded text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(acc.id)}
                        title={`Remove ${acc.name}`}
                        className="p-1 rounded text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Sign In Form */}
        {tab === 'signin' && (
          <form onSubmit={handleSignInSubmit} className="space-y-3.5 min-w-0">
            <div className="min-w-0">
              <label
                htmlFor="auth-signin-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Your Name
              </label>
              <input
                id="auth-signin-name"
                type="text"
                autoComplete="username"
                value={signInName}
                onChange={(e) => {
                  setSignInName(e.target.value);
                  setError('');
                }}
                placeholder="Enter your name"
                className={inputClass}
              />
            </div>

            <div className="min-w-0">
              <label
                htmlFor="auth-signin-pin"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                PIN Lock
              </label>
              <div className="relative">
                <input
                  ref={signInPinRef}
                  id="auth-signin-pin"
                  type={showSignInPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="current-password"
                  value={signInPin}
                  onChange={(e) => {
                    setSignInPin(e.target.value);
                    setError('');
                  }}
                  placeholder="Enter your 4+ digit PIN"
                  className={`${inputClass} pr-10 font-mono-tabular`}
                />
                <button
                  type="button"
                  onClick={() => setShowSignInPin((p) => !p)}
                  aria-label={showSignInPin ? 'Hide PIN' : 'Show PIN'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showSignInPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 px-3 py-2 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={submitting}
              className="w-full min-h-[42px] rounded-xl bg-[#0A1238] hover:bg-[#13205a] dark:bg-[#FF5E00] dark:hover:bg-[#e55400] px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 inline-flex items-center justify-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              {submitting ? 'Opening Workspace...' : 'Open My Workspace'}
            </motion.button>
          </form>
        )}

        {/* Create Account Form */}
        {tab === 'create' && (
          <form onSubmit={handleCreateSubmit} className="space-y-3.5 min-w-0">
            <div className="min-w-0">
              <label
                htmlFor="auth-create-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
              >
                Full Name
              </label>
              <input
                id="auth-create-name"
                type="text"
                maxLength={80}
                value={createName}
                onChange={(e) => {
                  setCreateName(e.target.value);
                  setError('');
                }}
                placeholder="e.g. Ahmed, Bilal, Usman"
                className={inputClass}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
              <div className="min-w-0">
                <label
                  htmlFor="auth-create-pin"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Choose PIN (4+ digits)
                </label>
                <div className="relative">
                  <input
                    id="auth-create-pin"
                    type={showCreatePin ? 'text' : 'password'}
                    inputMode="numeric"
                    value={createPin}
                    onChange={(e) => {
                      setCreatePin(e.target.value);
                      setError('');
                    }}
                    placeholder="e.g. 1234"
                    className={`${inputClass} pr-9 font-mono-tabular`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePin((p) => !p)}
                    aria-label={showCreatePin ? 'Hide PIN' : 'Show PIN'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    {showCreatePin ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="auth-create-start-no"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Start Quotation No.
                </label>
                <input
                  id="auth-create-start-no"
                  type="text"
                  maxLength={40}
                  value={startingNo}
                  onChange={(e) => setStartingNo(e.target.value)}
                  placeholder="1"
                  className={`${inputClass} font-mono-tabular`}
                />
              </div>
            </div>

            {hasLegacyWorkspaceData() && localAccounts.length === 0 && (
              <label className="flex items-start gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-2.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={importExisting}
                  onChange={(e) => setImportExisting(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Import existing quotation &amp; company details into this account</span>
              </label>
            )}

            {error && (
              <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 px-3 py-2 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={submitting}
              className="w-full min-h-[42px] rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 inline-flex items-center justify-center gap-1.5 transition-colors shadow-sm cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {submitting ? 'Creating Account...' : 'Create Account & Start'}
            </motion.button>
          </form>
        )}
      </div>
    </div>
  );

  if (mode === 'gate') {
    return (
      <div className="no-print min-h-screen w-full flex items-center justify-center p-4 studio-desk-bg">
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 360, damping: 30 }}
          className="w-full max-w-md min-w-0"
        >
          {cardContent}
        </motion.div>
      </div>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0A1238]/45 dark:bg-slate-950/75 backdrop-blur-[3px]"
            aria-hidden="true"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Account Switcher"
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="relative z-10 w-full max-w-md min-w-0"
          >
            {cardContent}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
