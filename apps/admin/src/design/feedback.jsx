import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { cx } from './ui';

export const TOAST_DURATION_MS = 4000;

const TONES = {
  success: { icon: CheckCircle2, className: 'text-success', ring: 'ring-success/30' },
  error: { icon: AlertTriangle, className: 'text-danger', ring: 'ring-danger/30' },
  info: { icon: Info, className: 'text-primary', ring: 'ring-primary/30' }
};

const NOOP_TOASTS = { show: () => null, success: () => null, error: () => null, info: () => null, dismiss: () => {} };

const ToastContext = createContext(NOOP_TOASTS);

/** Toasts for the whole dashboard; pages call useToast().success('...') or .error('...'). */
export function useToast() {
  return useContext(ToastContext);
}

let nextToastId = 0;

function Toast({ toast, onDismiss }) {
  const reduce = useReducedMotion();
  const tone = TONES[toast.tone] ?? TONES.info;
  const Icon = tone.icon;
  return (
    <motion.li
      initial={reduce ? false : { opacity: 0, y: -8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.18 }}
      data-tone={toast.tone}
      className={cx(
        'pointer-events-auto flex items-start gap-3 w-80 max-w-[calc(100vw-2rem)] p-3 rounded-2xl glass-panel ring-1',
        tone.ring
      )}
    >
      <Icon aria-hidden="true" className={cx('w-5 h-5 mt-0.5 shrink-0', tone.className)} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold text-content">{toast.title}</p>
        {toast.description && <p className="text-xs text-content-muted mt-0.5">{toast.description}</p>}
      </div>
      <button
        type="button"
        aria-label="إغلاق الإشعار"
        onClick={() => onDismiss(toast.id)}
        className="shrink-0 rounded-lg p-1 text-content-muted hover:text-content hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60"
      >
        <X aria-hidden="true" className="w-4 h-4" />
      </button>
    </motion.li>
  );
}

/**
 * Holds the toasts. They float in a fixed corner (so the page never shifts),
 * close by themselves after a few seconds and can be dismissed at once.
 */
export function ToastProvider({ children, duration = TOAST_DURATION_MS }) {
  const [toasts, setToasts] = useState([]);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const show = useCallback(
    (tone, title, description) => {
      nextToastId += 1;
      const id = nextToastId;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, description }]);
      if (duration > 0) {
        timers.current.set(id, setTimeout(() => dismiss(id), duration));
      }
      return id;
    },
    [dismiss, duration]
  );

  useEffect(() => {
    const active = timers.current;
    return () => {
      active.forEach((timer) => clearTimeout(timer));
      active.clear();
    };
  }, []);

  const value = useMemo(
    () => ({
      show,
      dismiss,
      success: (title, description) => show('success', title, description),
      error: (title, description) => show('error', title, description),
      info: (title, description) => show('info', title, description)
    }),
    [show, dismiss]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="status"
        aria-live="polite"
        aria-label="الإشعارات"
        className="fixed top-4 end-4 z-[60] pointer-events-none"
      >
        <ul className="flex flex-col gap-2">
          {toasts.map((toast) => (
            <Toast key={toast.id} toast={toast} onDismiss={dismiss} />
          ))}
        </ul>
      </div>
    </ToastContext.Provider>
  );
}
