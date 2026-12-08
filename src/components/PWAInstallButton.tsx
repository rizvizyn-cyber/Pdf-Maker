import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  PackageCheck,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isEmbeddedFrame, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  // Suppress install prompt when already launched as an installed standalone Android/iOS/Desktop app
  if (isInstalled) {
    return null;
  }

  const appOriginUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyAppUrl = async () => {
    if (!appOriginUrl) return;
    try {
      await navigator.clipboard.writeText(appOriginUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Ignore clipboard restriction
    }
  };

  return (
    <>
      {isInstallable ? (
        <motion.button
          whileTap={{ scale: 0.97 }}
          type="button"
          onClick={() => void install()}
          title="Install Zahrat Quote as a standalone Android/Desktop App"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#FF5E00]/45 bg-[#FF5E00]/10 dark:bg-[#FF5E00]/15 px-2 sm:px-2.5 py-1.5 text-[11px] font-semibold text-[#0A1238] dark:text-[#FF7A2E] hover:bg-[#FF5E00]/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#FF5E00] shrink-0" />
          <span className="hidden md:inline">Install App</span>
        </motion.button>
      ) : (
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          title="Install on Android / Download APK (No Play Store)"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 sm:px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#FF5E00] shrink-0" />
          <span className="hidden md:inline">Android / APK</span>
        </button>
      )}

      <AnimatePresence>
        {modalOpen && (
          <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setModalOpen(false)}
              className="fixed inset-0 bg-[#0A1238]/45 dark:bg-slate-950/75 backdrop-blur-[3px]"
              aria-hidden="true"
            />

            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Install Android App or Download APK"
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 8 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
            >
              <div className="h-1 w-full bg-[#FF5E00] shrink-0" />

              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#0A1238]/10 dark:bg-[#FF5E00]/15 text-[#0A1238] dark:text-[#FF5E00] flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate font-display">
                      Use as Android App / APK
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      Direct installation — no Play Store required
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close modal"
                  className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4 overflow-y-auto studio-scroll text-xs">
                {isIOS ? (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-2">
                    <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Share className="w-4 h-4 text-[#FF5E00]" />
                      Install on iPhone / iPad
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                      1. Open this link in <strong>Safari</strong>.<br />
                      2. Tap the <strong>Share</strong> button in the toolbar.<br />
                      3. Scroll down and tap <strong>Add to Home Screen</strong>.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Method 1: Direct Android WebAPK via Chrome */}
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-4 space-y-2.5">
                      <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <PackageCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        Option 1 · Instant Android App (Chrome WebAPK)
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        Open this app in <strong>Google Chrome</strong> on Android, tap the{' '}
                        <strong>&#8942;</strong> menu, and choose{' '}
                        <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
                        Android installs it as a full standalone app icon with no Play Store.
                      </p>
                      {isEmbeddedFrame && appOriginUrl && (
                        <a
                          href={appOriginUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open Live App in Full Tab
                        </a>
                      )}
                    </div>

                    {/* Method 2: Downloadable .apk File for Sideloading */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 space-y-2.5">
                      <div className="font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <Download className="w-4 h-4 text-[#FF5E00]" />
                        Option 2 · Download Sideloadable .APK File
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        Need an actual <strong>.apk</strong> file to send via WhatsApp or install on staff phones?
                        This app is 100% APK-ready:
                      </p>
                      <ol className="list-decimal pl-4 space-y-1 text-slate-600 dark:text-slate-300 leading-relaxed">
                        <li>Copy your live Shared App URL below.</li>
                        <li>
                          Open <strong>PWABuilder.com</strong>, paste the URL, and click{' '}
                          <strong>Package for Stores &rarr; Android</strong> to download your signed{' '}
                          <strong>.apk</strong> file.
                        </li>
                        <li>
                          Tap the <strong>.apk</strong> file on any Android phone to install directly
                          (no Play Store needed).
                        </li>
                      </ol>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleCopyAppUrl()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          {copiedUrl ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                              URL Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              Copy App URL
                            </>
                          )}
                        </button>
                        <a
                          href="https://www.pwabuilder.com/"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1238] hover:bg-[#13205a] dark:bg-[#FF5E00] dark:hover:bg-[#e55400] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors"
                        >
                          Open PWABuilder
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline Mode — Cached app shell active</span>
    </div>
  );
};
