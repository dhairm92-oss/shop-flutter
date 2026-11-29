import React, { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Inbox, X } from 'lucide-react';
import { TiltCard } from './motion';

/** Joins class names, skipping empty ones. */
export function cx(...names) {
  return names.filter(Boolean).join(' ');
}

const FOCUS_RING =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background';

export const FIELD_CLASS = cx(
  'w-full px-3 py-2 rounded-control border border-border bg-surface/80 text-sm text-content',
  'placeholder:text-content-muted shadow-soft outline-none transition',
  'focus:border-primary focus:ring-2 focus:ring-primary/30 disabled:opacity-50'
);
export const INVALID_FIELD_CLASS = 'border-danger focus:border-danger focus:ring-danger/30';

/** Glass surface: translucent, blurred, soft border, layered shadow, rounded-2xl. Set `tilt` for 3D hover. */
export function GlassCard({ as: Component = 'div', tilt = false, className = '', children, ...rest }) {
  const card = (
    <Component className={cx('glass-panel rounded-2xl', className)} {...rest}>
      {children}
    </Component>
  );
  return tilt ? <TiltCard>{card}</TiltCard> : card;
}

const BUTTON_VARIANTS = {
  primary: 'bg-accent-gradient text-white shadow-glow hover:brightness-110',
  secondary: 'border border-border bg-surface/70 text-content hover:bg-surface-muted',
  ghost: 'text-content-muted hover:text-content hover:bg-surface-muted',
  danger: 'bg-danger text-white hover:brightness-110',
  link: 'text-primary hover:underline px-0 py-0'
};
const BUTTON_SIZES = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm'
};

export function Button({ variant = 'primary', size = 'md', icon: Icon, className = '', children, type = 'button', ...rest }) {
  return (
    <button
      type={type}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-control font-semibold transition disabled:opacity-60 disabled:cursor-not-allowed',
        FOCUS_RING,
        BUTTON_SIZES[size] ?? BUTTON_SIZES.md,
        BUTTON_VARIANTS[variant] ?? BUTTON_VARIANTS.primary,
        className
      )}
      {...rest}
    >
      {Icon && <Icon aria-hidden="true" className="w-4 h-4 shrink-0" />}
      {children}
    </button>
  );
}

/** A square icon-only button; `label` is its accessible name. */
export function IconButton({ icon: Icon, label, className = '', type = 'button', ...rest }) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        'inline-flex items-center justify-center w-9 h-9 rounded-control text-content-muted hover:text-content hover:bg-surface-muted transition',
        FOCUS_RING,
        className
      )}
      {...rest}
    >
      <Icon aria-hidden="true" className="w-5 h-5" />
    </button>
  );
}

/** Label + control + error message, wired with ids for screen readers. */
export function Field({ id, label, error, hint, className = '', children }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-medium mb-1 text-content">
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-content-muted">{hint}</p>}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

const BADGE_TONES = {
  neutral: 'bg-surface-muted text-content-muted ring-border',
  primary: 'bg-primary/10 text-primary ring-primary/20',
  success: 'bg-success/10 text-success ring-success/20',
  warning: 'bg-warning/10 text-warning ring-warning/20',
  danger: 'bg-danger/10 text-danger ring-danger/20',
  accent: 'bg-accent/10 text-accent ring-accent/20'
};

export function Badge({ tone = 'neutral', className = '', children, ...rest }) {
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ring-1 ring-inset whitespace-nowrap',
        BADGE_TONES[tone] ?? BADGE_TONES.neutral,
        className
      )}
      {...rest}
    >
      {children}
    </span>
  );
}

export const ORDER_STATUS_LABELS = {
  PENDING: 'قيد الانتظار',
  PROCESSING: 'قيد التجهيز',
  SHIPPED: 'تم الشحن',
  DELIVERED: 'تم التسليم',
  CANCELLED: 'ملغي'
};
export const ORDER_STATUS_TONES = {
  PENDING: 'warning',
  PROCESSING: 'primary',
  SHIPPED: 'accent',
  DELIVERED: 'success',
  CANCELLED: 'danger'
};

export function StatusBadge({ status }) {
  return (
    <Badge tone={ORDER_STATUS_TONES[status] ?? 'neutral'} data-status={status}>
      {ORDER_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

/** Initials of a name or e-mail, at most two letters. */
export function initialsOf(text) {
  const source = String(text ?? '').trim();
  if (!source) return '؟';
  const base = source.includes('@') ? source.split('@')[0] : source;
  const parts = base.split(/[\s._-]+/).filter(Boolean);
  const letters = (parts.length > 1 ? [parts[0][0], parts[1][0]] : [base[0], base[1]]).filter(Boolean);
  return letters.join('').toUpperCase();
}

export function Avatar({ name, label, size = 'md', className = '' }) {
  const sizes = { sm: 'w-8 h-8 text-xs', md: 'w-9 h-9 text-sm', lg: 'w-11 h-11 text-base' };
  return (
    <span
      role="img"
      aria-label={label ?? name}
      title={name}
      className={cx(
        'inline-flex items-center justify-center rounded-full bg-accent-gradient text-white font-bold shadow-glow select-none',
        sizes[size] ?? sizes.md,
        className
      )}
    >
      {initialsOf(name)}
    </span>
  );
}

/** A grey shimmering placeholder shown while data loads. */
export function Skeleton({ className = '' }) {
  return <span aria-hidden="true" className={cx('block animate-pulse rounded-lg bg-surface-muted', className)} />;
}

/** Several skeleton lines inside a status region, so screen readers hear "loading". */
export function SkeletonBlock({ lines = 4, label = 'جارٍ التحميل...', className = '' }) {
  return (
    <div role="status" aria-label={label} className={cx('space-y-3 p-4', className)}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} className={cx('h-4', index % 3 === 2 ? 'w-2/3' : 'w-full')} />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** A friendly "nothing here yet" message with an icon and an optional action. */
export function EmptyState({ icon: Icon = Inbox, title, hint, action, className = '' }) {
  return (
    <div className={cx('flex flex-col items-center justify-center text-center gap-2 py-10 px-4', className)}>
      <span className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary/10 text-primary">
        <Icon aria-hidden="true" className="w-6 h-6" />
      </span>
      <p className="font-semibold text-content">{title}</p>
      {hint && <p className="text-sm text-content-muted max-w-sm">{hint}</p>}
      {action}
    </div>
  );
}

/** Page title row with an optional description and actions on the inline end. */
export function PageHeader({ title, description, actions }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold text-content">{title}</h2>
        {description && <p className="text-sm text-content-muted mt-1">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Inline error text announced to screen readers. */
export function ErrorText({ children, className = '' }) {
  if (!children) return null;
  return (
    <p role="alert" className={cx('text-sm text-danger', className)}>
      {children}
    </p>
  );
}

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * A side drawer for forms and details. It slides in from the inline end (the left in RTL),
 * moves focus inside, keeps Tab inside, and closes on Escape or a backdrop click.
 */
export function Drawer({ open, title, onClose, children, footer, width = 'max-w-xl' }) {
  const panelRef = useRef(null);
  const headingId = useId();
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const panel = panelRef.current;
    const first = panel?.querySelector('input,select,textarea') ?? panel?.querySelector(FOCUSABLE);
    first?.focus?.();
    return () => {
      if (previous && typeof previous.focus === 'function' && document.contains(previous)) previous.focus();
    };
  }, [open]);

  if (!open) return null;

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose?.();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = Array.from(panelRef.current?.querySelectorAll(FOCUSABLE) ?? []);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  // Rendered into <body>: an animated (transformed) parent would otherwise shift a fixed overlay.
  const overlay = (
    <div className="fixed inset-0 z-50 flex justify-end" onKeyDown={handleKeyDown}>
      <div aria-hidden="true" data-testid="drawer-backdrop" className="absolute inset-0 bg-navy-950/50 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        initial={reduce ? false : { opacity: 0, x: '-8%' }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className={cx(
          'relative h-full w-full flex flex-col glass-panel rounded-none sm:rounded-s-2xl',
          'bg-surface/95',
          width
        )}
      >
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-border">
          <h2 id={headingId} className="text-lg font-bold text-content">
            {title}
          </h2>
          <IconButton icon={X} label="إغلاق النافذة" onClick={onClose} />
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="px-6 py-4 border-t border-border">{footer}</div>}
      </motion.div>
    </div>
  );
  return typeof document !== 'undefined' && document.body ? createPortal(overlay, document.body) : overlay;
}
