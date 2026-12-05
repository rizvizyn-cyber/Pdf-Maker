import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Moon,
  Sun,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { UserAccount } from '../types/invoice';
import { hashPin, normalizeAccountName } from '../utils/accountStorage';
import { toSafeFirestoreId } from '../utils/cloudSync';

type AuthTab = 'signin' | 'create';

interface AccountModalProps {
  mode: 'gate' | 'modal';
  isOpen: boolean;
  cloudUserEmail: string | null;
  isSigningInGoogle?: boolean;
  googleAuthError?: string;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  cloudAccounts: UserAccount[];
  activeUser: UserAccount | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onCreateStaffAccount: (params: {
    id: string;
    name: string;
    pinHash: string;
    startingQuotationNo: string;
  }) => Promise<void>;
  onSelectAuthenticatedUser: (user: UserAccount, isNewAccount: boolean) => void;
  onDeleteStaffAccount: (userId: string) => Promise<void>;
  onSignOutStaff: () => void;
  onClose?: () => void;
}

const inputClass =
  'w-full min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors min-w-0';

export function AccountModal({
  mode,
  isOpen,
  cloudUserEmail,
  isSigningInGoogle = false,
  googleAuthError = '',
  onGoogleSignIn,
  onGoogleSignOut,
  cloudAccounts,
  activeUser,
  theme,
  onToggleTheme,
  onCreateStaffAccount,
  onSelectAuthenticatedUser,
  onDeleteStaffAccount,
  onSignOutStaff,
  onClose,
}: AccountModalProps) {
  const [tab, setTab] = useState<AuthTab>(() => (cloudAccounts.length > 0 ? 'signin' : 'create'));

  const [signInName, setSignInName] = useState('');
  const [signInPin, setSignInPin] = useState('');
  const [showSignInPin, setShowSignInPin] = useState(false);

  const [createName, setCreateName] = useState('');
  const [createPin, setCreatePin] = useState('');
  const [showCreatePin, setShowCreatePin] = useState(false);
  const [startingNo, setStartingNo] = useState('1');

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const signInPinRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen && mode === 'modal') return;
    setTab(cloudAccounts.length > 0 ? 'signin' : 'create');
    setSignInPin('');
    setCreatePin('');
    setError('');
    setConfirmDeleteId(null);
  }, [isOpen, mode, cloudAccounts.length]);

  useEffect(() => {
    if (mode !== 'modal' || !isOpen || !onClose) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, isOpen, onClose]);

  if (mode === 'modal' && !isOpen) return null;

  // Step 1: Require Google Cloud Sign-In when no Firebase user is authenticated
  if (!cloudUserEmail) {
    return (
      <div className="no-print min-h-screen w-full flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden min-w-0">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate font-display">
                  Quotation Studio · Cloud Sync
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Connect Google to sync all quotations across devices
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="p-5 space-y-4">
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Sign in once with your Google account so your staff accounts, quotation numbers, saved quotations, clients, and company branding sync automatically to the cloud database.
            </p>

            {googleAuthError && (
              <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 px-3 py-2 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{googleAuthError}</span>
              </div>
            )}

            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={isSigningInGoogle}
              className="w-full min-h-[44px] rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Cloud className="w-4 h-4" />
              {isSigningInGoogle ? 'Signing in...' : 'Continue with Google'}
            </button>
          </div>
        </div>
      </div>
    );
  }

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
    setSubmitting(true);
    try {
      const cleanName = signInName.trim();
      const cleanPin = signInPin.trim();
      if (!cleanName) {
        setError('Please enter or select your staff name.');
        return;
      }
      if (!cleanPin) {
        setError('Please enter your PIN.');
        return;
      }

      const normalizedTarget = normalizeAccountName(cleanName);
      const found = cloudAccounts.find(
        (acc) => normalizeAccountName(acc.name) === normalizedTarget
      );
      if (!found) {
        setError(`No staff profile found for "${cleanName}". Create a new account first.`);
        return;
      }

      const candidateHash = await hashPin(cleanPin, found.id);
      if (candidateHash !== found.pinHash) {
        setError('Incorrect PIN. Please try again.');
        return;
      }

      setSignInPin('');
      onSelectAuthenticatedUser(found, false);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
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

      const targetNormalized = normalizeAccountName(cleanName);
      if (cloudAccounts.some((acc) => normalizeAccountName(acc.name) === targetNormalized)) {
        setError(`An account named "${cleanName}" already exists. Sign in or pick another name.`);
        return;
      }

      const id = toSafeFirestoreId(
        `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        'usr'
      );
      const pinHash = await hashPin(cleanPin, id);

      await onCreateStaffAccount({
        id,
        name: cleanName,
        pinHash,
        startingQuotationNo: cleanStartNo,
      });

      const createdUser: UserAccount = {
        id,
        name: cleanName,
        pinHash,
        startingQuotationNo: cleanStartNo,
        createdAt: new Date().toISOString(),
      };

      setCreateName('');
      setCreatePin('');
      setStartingNo('1');
      onSelectAuthenticatedUser(createdUser, true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAccount = async (userId: string) => {
    setSubmitting(true);
    try {
      await onDeleteStaffAccount(userId);
      setConfirmDeleteId(null);
    } finally {
      setSubmitting(false);
    }
  };

  const cardContent = (
    <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden min-w-0">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-600/15 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate font-display">
              {mode === 'gate' ? 'Select Staff Account' : 'Switch or Manage Accounts'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {cloudUserEmail}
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
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {activeUser.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Cloud-synced workspace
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

        {/* Segmented Tabs */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700">
          <button
            type="button"
            onClick={() => {
              setTab('signin');
              setError('');
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'signin'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            Sign In ({cloudAccounts.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setError('');
            }}
            className={`py-2 px-3 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'create'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            New Account
          </button>
        </div>

        {/* Registered Cloud Staff Users Quick Select */}
        {tab === 'signin' && cloudAccounts.length > 0 && (
          <div className="space-y-1.5 min-w-0">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Select a cloud-synced staff account:
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto studio-scroll pr-0.5">
              {cloudAccounts.map((acc) => {
                const isSelected =
                  signInName.trim().toLowerCase() === acc.name.trim().toLowerCase();
                const isConfirmingDelete = confirmDeleteId === acc.id;
                return (
                  <div
                    key={acc.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors min-w-0 ${
                      isSelected
                        ? 'border-blue-600 bg-blue-600/10'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectQuickAccount(acc)}
                      className="flex-1 min-w-0 text-left flex items-center gap-2 cursor-pointer"
                    >
                      <span className="w-6 h-6 rounded-full bg-blue-600/15 text-blue-600 dark:text-blue-400 text-[11px] font-bold flex items-center justify-center shrink-0">
                        {acc.name.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {acc.name}
                      </span>
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleDeleteAccount(acc.id)}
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
                Staff Name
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
                PIN Code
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

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[42px] rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              {submitting ? 'Verifying...' : 'Open My Workspace'}
            </button>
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

            {error && (
              <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 px-3 py-2 flex items-start gap-2 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[42px] rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {submitting ? 'Saving to Cloud...' : 'Create Account & Start'}
            </button>
          </form>
        )}

        {/* Google Cloud Sign-Out Footer */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-500 dark:text-slate-400 truncate">
            Cloud: {cloudUserEmail}
          </span>
          <button
            type="button"
            onClick={onGoogleSignOut}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Switch Google
          </button>
        </div>
      </div>
    </div>
  );

  if (mode === 'gate') {
    return (
      <div className="no-print min-h-screen w-full flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-950">
        {cardContent}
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
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            aria-hidden="true"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Account Switcher"
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md min-w-0"
          >
            {cardContent}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
