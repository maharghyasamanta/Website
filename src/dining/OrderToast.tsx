import { AnimatePresence, motion } from 'motion/react';
import { Bell, Check, Eye } from 'lucide-react';
import type { DiningNotification } from './orders';

interface OrderToastProps {
  toasts: DiningNotification[];
  onViewTable: (tableId: string, notificationId: string) => void;
  onMarkSeen: (notificationId: string) => void;
}

export default function OrderToast({
  toasts,
  onViewTable,
  onMarkSeen,
}: OrderToastProps) {
  return (
    <div
      data-testid="order-toast-stack"
      aria-live="polite"
      aria-atomic="false"
      className="fixed bottom-3 right-3 left-3 sm:bottom-4 sm:right-4 sm:left-auto z-[70] flex flex-col gap-2 sm:gap-2.5 sm:w-[390px] pointer-events-none"
    >
      <AnimatePresence initial={false}>
        {toasts.map((notif) => (
          <motion.div
            key={notif.id}
            data-testid={`order-toast-${notif.id}`}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.22 }}
            className="pointer-events-auto soda-modal-surface rounded-2xl border border-[#d0a473]/60 p-3 sm:p-4 shadow-[0_20px_50px_rgba(0,0,0,0.68)]"
          >
            <div className="flex items-start gap-3">
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                  notif.kind === 'order_ready'
                    ? 'bg-emerald-500/25 text-emerald-300'
                    : notif.kind === 'order_cancelled'
                    ? 'bg-red-500/25 text-red-200'
                    : 'bg-[#d0a473] text-[#15100a]'
                }`}
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs sm:text-[13px] font-semibold leading-snug text-white">
                  {notif.message}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid={`toast-view-table-${notif.id}`}
                    onClick={() => onViewTable(notif.tableId, notif.id)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#d0a473] hover:bg-[#dbb283] px-3 py-1 text-[11.5px] font-bold text-[#15100a] cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>View table</span>
                  </button>
                  <button
                    type="button"
                    data-testid={`toast-mark-seen-${notif.id}`}
                    onClick={() => onMarkSeen(notif.id)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-white/10 hover:bg-white/20 px-3 py-1 text-[11.5px] font-semibold text-white cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mark seen</span>
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
