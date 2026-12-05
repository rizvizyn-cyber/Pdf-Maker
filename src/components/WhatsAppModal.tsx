import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy, ExternalLink, FileCheck2, MessageCircle, X } from 'lucide-react';

interface WhatsAppModalProps {
  isOpen: boolean;
  userId: string;
  filename: string;
  quotationNo: string;
  initialMessage: string;
  cloudPhone?: string;
  onCloudPhoneSave?: (phone: string) => void;
  onClose: () => void;
}

function getPhoneStorageKey(userId: string): string {
  return `zahrat_u_${userId}_whatsapp_phone_v1`;
}

export function WhatsAppModal({
  isOpen,
  userId,
  filename,
  quotationNo,
  initialMessage,
  cloudPhone = '',
  onCloudPhoneSave,
  onClose,
}: WhatsAppModalProps) {
  const [phone, setPhone] = useState<string>(() => {
    try {
      return cloudPhone || localStorage.getItem(getPhoneStorageKey(userId)) || '';
    } catch {
      return cloudPhone || '';
    }
  });
  const [message, setMessage] = useState(initialMessage);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      const local = localStorage.getItem(getPhoneStorageKey(userId)) || '';
      setPhone(cloudPhone || local);
    } catch {
      setPhone(cloudPhone || '');
    }
  }, [userId, cloudPhone]);

  useEffect(() => {
    if (isOpen) {
      setMessage(initialMessage);
      setCopied(false);
    }
  }, [isOpen, initialMessage]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const handlePhoneChange = (val: string) => {
    setPhone(val);
    try {
      localStorage.setItem(getPhoneStorageKey(userId), val);
    } catch {
      // Ignore storage error
    }
    onCloudPhoneSave?.(val);
  };

  const digits = phone.replace(/[^\d]/g, '');
  const encodedText = encodeURIComponent(message);
  const whatsappUrl = digits
    ? `https://wa.me/${digits}?text=${encodedText}`
    : `https://wa.me/?text=${encodedText}`;

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#0A1238]/45 dark:bg-slate-950/75 backdrop-blur-[3px]"
            aria-hidden="true"
          />

          {/* Modal Card */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Send Quotation PDF on WhatsApp"
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
          >
            <div className="h-1 w-full bg-gradient-to-r from-[#0A1238] via-emerald-500 to-[#FF5E00]" />
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    Send Quotation #{quotationNo} on WhatsApp
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    PDF ready — attach and send in chat
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4">
              {/* Downloaded File Notice */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-start gap-2.5">
                <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="min-w-0 text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  <div className="font-semibold truncate">{filename} saved to your device</div>
                  <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                    Click &ldquo;Open WhatsApp&rdquo; below and attach this PDF file in the chat.
                  </div>
                </div>
              </div>

              {/* Optional WhatsApp Phone Number */}
              <div className="min-w-0">
                <label
                  htmlFor="wa-phone-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  Client WhatsApp Number (optional, with country code)
                </label>
                <input
                  id="wa-phone-input"
                  type="tel"
                  value={phone}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  placeholder="e.g. 971543538106 (or leave blank to pick contact)"
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono-tabular focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>

              {/* Editable Message */}
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="wa-message-input"
                    className="text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    WhatsApp Message
                  </label>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3 h-3" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy Text
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  id="wa-message-input"
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs leading-relaxed text-slate-900 dark:text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 resize-none"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[38px] px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Close
              </button>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={onClose}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Open WhatsApp
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
