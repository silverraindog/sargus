import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BellRing, ExternalLink, Pause, X } from 'lucide-react';
import { AbroadAlertEvent, GenericAlertToast } from '../types/torn';

interface AbroadAlertToastItemProps {
  toast: AbroadAlertEvent;
  durationMs: number;
  onInspect: (toast: AbroadAlertEvent) => void;
  onDismiss: (id: string) => void;
}

const AbroadAlertToastItem: React.FC<AbroadAlertToastItemProps> = ({
  toast,
  durationMs,
  onInspect,
  onDismiss,
}) => {
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(1); // 1 -> 0
  const remainingRef = useRef<number>(durationMs);
  const lastFrameRef = useRef<number | null>(null);
  const dismissedRef = useRef(false);

  // Reset timer if duration or toast identity changes
  useEffect(() => {
    remainingRef.current = durationMs;
    lastFrameRef.current = null;
    dismissedRef.current = false;
    setProgress(1);
  }, [toast.id, durationMs]);

  useEffect(() => {
    if (isPaused) {
      lastFrameRef.current = null;
      return;
    }

    let rafId = 0;

    const tick = (now: number) => {
      if (dismissedRef.current) return;

      if (lastFrameRef.current !== null) {
        const delta = now - lastFrameRef.current;
        remainingRef.current = Math.max(0, remainingRef.current - delta);
        setProgress(remainingRef.current / durationMs);

        if (remainingRef.current <= 0) {
          dismissedRef.current = true;
          onDismiss(toast.id);
          return;
        }
      }

      lastFrameRef.current = now;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, durationMs, onDismiss, toast.id]);

  const secondsLeft = Math.ceil((progress * durationMs) / 1000);
  const isUrgent = progress <= 0.25 && !isPaused;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 96, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 96, scale: 0.94, transition: { duration: 0.22, ease: 'easeIn' } }}
      transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.85 }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      role="status"
      aria-live="polite"
      className="pointer-events-auto relative w-full overflow-hidden rounded-xl border border-emerald-500/45 bg-gradient-to-br from-slate-900/95 via-indigo-950/95 to-emerald-950/95 text-emerald-100 shadow-2xl shadow-black/60 backdrop-blur-md"
    >
      <div className="p-3.5 pb-4 font-mono">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 shrink-0 rounded-lg border border-emerald-500/40 bg-emerald-500/20 p-2 text-emerald-300 shadow-inner">
            <BellRing className="h-4 w-4 animate-pulse" />
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                Stock Alert Triggered
              </span>
              <span className="flex items-center gap-1 text-[10px] text-slate-400 tabular-nums">
                {isPaused && <Pause className="h-2.5 w-2.5 text-amber-300" />}
                <span>{isPaused ? 'Paused' : `${secondsLeft}s`}</span>
              </span>
            </div>

            <div className="mt-1 truncate text-xs font-bold text-white">
              {toast.countryFlag} {toast.itemName}{' '}
              <span className="font-normal text-slate-400">({toast.country})</span>
            </div>

            <div className="mt-0.5 text-[11px] text-emerald-100/90">
              <strong className="text-emerald-300">{toast.stock.toLocaleString()}</strong> in stock
              <span className="text-slate-400"> · threshold {toast.threshold.toLocaleString()}</span>
            </div>

            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onInspect(toast)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1 text-[11px] font-extrabold text-slate-950 transition-colors hover:bg-emerald-400"
              >
                <span>Inspect Item</span>
                <ExternalLink className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                className="rounded-lg border border-slate-700/80 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="-mr-1 -mt-1 shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-800/80 hover:text-white"
            title="Dismiss notification"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Auto-dismiss countdown progress bar */}
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-950/80">
        <div
          className={`h-full origin-left transition-colors duration-300 ${
            isPaused
              ? 'bg-amber-400'
              : isUrgent
              ? 'bg-gradient-to-r from-amber-400 to-rose-400'
              : 'bg-gradient-to-r from-indigo-400 via-emerald-400 to-emerald-300'
          }`}
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>
    </motion.div>
  );
};

interface AbroadAlertToastContainerProps {
  toasts: AbroadAlertEvent[];
  durationMs?: number;
  onInspect: (toast: AbroadAlertEvent) => void;
  onDismiss: (id: string) => void;
}

export const AbroadAlertToastContainer: React.FC<AbroadAlertToastContainerProps> = ({
  toasts,
  durationMs = 10000,
  onInspect,
  onDismiss,
}) => {
  return (
    <div className="pointer-events-none fixed top-20 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5">
      <AnimatePresence mode="popLayout" initial={false}>
        {toasts.map((toast) => (
          <AbroadAlertToastItem
            key={toast.id}
            toast={toast}
            durationMs={durationMs}
            onInspect={onInspect}
            onDismiss={onDismiss}
          />
        ))}
      </AnimatePresence>
    </div>
  );
};

interface GenericAlertToastItemProps {
  toast: GenericAlertToast;
  durationMs: number;
  onAction?: (toast: GenericAlertToast) => void;
  onDismiss: (id: string) => void;
}

const TONE_CLASSES: Record<
  GenericAlertToast['tone'],
  { border: string; bg: string; iconBg: string; label: string; bar: string; btn: string }
> = {
  emerald: {
    border: 'border-emerald-500/45',
    bg: 'from-slate-900/95 via-slate-950/95 to-emerald-950/95',
    iconBg: 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300',
    label: 'text-emerald-400',
    bar: 'from-emerald-400 to-lime-300',
    btn: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
  },
  amber: {
    border: 'border-amber-500/45',
    bg: 'from-slate-900/95 via-slate-950/95 to-amber-950/95',
    iconBg: 'border-amber-500/40 bg-amber-500/20 text-amber-300',
    label: 'text-amber-400',
    bar: 'from-amber-400 to-orange-400',
    btn: 'bg-amber-500 hover:bg-amber-400 text-slate-950',
  },
  rose: {
    border: 'border-rose-500/45',
    bg: 'from-slate-900/95 via-slate-950/95 to-rose-950/95',
    iconBg: 'border-rose-500/40 bg-rose-500/20 text-rose-300',
    label: 'text-rose-400',
    bar: 'from-rose-400 to-amber-400',
    btn: 'bg-rose-500 hover:bg-rose-400 text-white',
  },
  indigo: {
    border: 'border-indigo-500/45',
    bg: 'from-slate-900/95 via-slate-950/95 to-indigo-950/95',
    iconBg: 'border-indigo-500/40 bg-indigo-500/20 text-indigo-300',
    label: 'text-indigo-400',
    bar: 'from-indigo-400 to-sky-400',
    btn: 'bg-indigo-500 hover:bg-indigo-400 text-white',
  },
};

const GenericAlertToastItem: React.FC<GenericAlertToastItemProps> = ({
  toast,
  durationMs,
  onAction,
  onDismiss,
}) => {
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(1);
  const remainingRef = useRef<number>(durationMs);
  const lastFrameRef = useRef<number | null>(null);
  const dismissedRef = useRef(false);

  useEffect(() => {
    remainingRef.current = durationMs;
    lastFrameRef.current = null;
    dismissedRef.current = false;
    setProgress(1);
  }, [toast.id, durationMs]);

  useEffect(() => {
    if (isPaused) {
      lastFrameRef.current = null;
      return;
    }
    let rafId = 0;
    const tick = (now: number) => {
      if (dismissedRef.current) return;
      if (lastFrameRef.current !== null) {
        remainingRef.current = Math.max(0, remainingRef.current - (now - lastFrameRef.current));
        setProgress(remainingRef.current / durationMs);
        if (remainingRef.current <= 0) {
          dismissedRef.current = true;
          onDismiss(toast.id);
          return;
        }
      }
      lastFrameRef.current = now;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPaused, durationMs, onDismiss, toast.id]);

  const tone = TONE_CLASSES[toast.tone];
  const secondsLeft = Math.ceil((progress * durationMs) / 1000);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: 96, scale: 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 96, scale: 0.94, transition: { duration: 0.22, ease: 'easeIn' } }}
      transition={{ type: 'spring', stiffness: 360, damping: 28, mass: 0.85 }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      role="status"
      aria-live="polite"
      className={`pointer-events-auto relative w-full overflow-hidden rounded-xl border ${tone.border} bg-gradient-to-br ${tone.bg} text-slate-100 shadow-2xl shadow-black/60 backdrop-blur-md`}
    >
      <div className="p-3.5 pb-4 font-mono">
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 shrink-0 rounded-lg border p-2 ${tone.iconBg}`}>
            <BellRing className="h-4 w-4 animate-pulse" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className={`text-[10px] font-bold uppercase tracking-wider ${tone.label}`}>
                {toast.badge}
              </span>
              <span className="flex items-center gap-1 text-[10px] text-slate-400 tabular-nums">
                {isPaused && <Pause className="h-2.5 w-2.5 text-amber-300" />}
                <span>{isPaused ? 'Paused' : `${secondsLeft}s`}</span>
              </span>
            </div>
            <div className="mt-1 truncate text-xs font-bold text-white">{toast.title}</div>
            <div className="mt-0.5 text-[11px] text-slate-300">{toast.subtitle}</div>
            {toast.detail && <div className="mt-0.5 text-[10px] text-slate-400">{toast.detail}</div>}
            <div className="mt-2.5 flex items-center gap-2">
              {toast.actionLabel && onAction && (
                <button
                  type="button"
                  onClick={() => onAction(toast)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-[11px] font-extrabold transition-colors ${tone.btn}`}
                >
                  <span>{toast.actionLabel}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                className="rounded-lg border border-slate-700/80 bg-slate-900/70 px-2.5 py-1 text-[11px] text-slate-300 transition-colors hover:border-slate-600 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onDismiss(toast.id)}
            className="-mr-1 -mt-1 shrink-0 rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-800/80 hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-950/80">
        <div
          className={`h-full origin-left bg-gradient-to-r ${isPaused ? 'from-amber-400 to-amber-300' : tone.bar}`}
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>
    </motion.div>
  );
};

interface GenericAlertToastContainerProps {
  toasts: GenericAlertToast[];
  durationMs?: number;
  onAction?: (toast: GenericAlertToast) => void;
  onDismiss: (id: string) => void;
}

export const GenericAlertToastContainer: React.FC<GenericAlertToastContainerProps> = ({
  toasts,
  durationMs = 9000,
  onAction,
  onDismiss,
}) => {
  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed bottom-20 left-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5">
      <AnimatePresence mode="popLayout" initial={false}>
        {toasts.map((toast) => (
          <GenericAlertToastItem
            key={toast.id}
            toast={toast}
            durationMs={durationMs}
            onAction={onAction}
            onDismiss={onDismiss}
          />
        ))}
      </AnimatePresence>
    </div>
  );
};

