import { AlertCircle, CheckCircle2, Clock, Flame, XCircle } from 'lucide-react';
import type { OrderStatus } from './orders';

export const STATUS_META: Record<
  OrderStatus,
  { label: string; className: string; dotColor: string }
> = {
  new: {
    label: 'New',
    className: 'bg-[#d0a473]/20 text-[#f3cfa5] border-[#d0a473]/45',
    dotColor: '#d0a473',
  },
  preparing: {
    label: 'Preparing',
    className: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
    dotColor: '#fbbf24',
  },
  ready: {
    label: 'Ready',
    className: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45',
    dotColor: '#34d399',
  },
  served: {
    label: 'Served',
    className: 'bg-white/10 text-white/80 border-white/20',
    dotColor: '#a3a3a3',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-red-900/40 text-red-200 border-red-500/40',
    dotColor: '#f87171',
  },
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const meta = STATUS_META[status];
  const Icon =
    status === 'new'
      ? Clock
      : status === 'preparing'
      ? Flame
      : status === 'ready'
      ? CheckCircle2
      : status === 'served'
      ? CheckCircle2
      : XCircle;

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold tracking-wide uppercase whitespace-nowrap ${meta.className}`}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </span>
  );
}

interface StatusBannerProps {
  tone: 'error' | 'success' | 'info';
  message: string;
  onDismiss?: () => void;
}

export default function StatusBanner({ tone, message, onDismiss }: StatusBannerProps) {
  const styles =
    tone === 'error'
      ? 'bg-red-950/85 border-red-500/45 text-red-100'
      : tone === 'success'
      ? 'bg-emerald-950/85 border-emerald-400/45 text-emerald-100'
      : 'bg-white/10 border-[#d0a473]/35 text-white';

  const Icon = tone === 'error' ? AlertCircle : CheckCircle2;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? 'assertive' : 'polite'}
      className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs sm:text-sm ${styles}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-snug">{message}</p>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs font-semibold underline opacity-80 hover:opacity-100 shrink-0 cursor-pointer"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}
