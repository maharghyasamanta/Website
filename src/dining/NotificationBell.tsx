import { useEffect, useRef, useState } from 'react';
import { Bell, BellRing, CheckCheck, Volume2, VolumeX } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  formatTimeAgo,
  type DiningNotification,
  type DiningPreferences,
  type DiningState,
} from './orders';
import { canUseBrowserNotifications } from './alerts';
import { StatusBadge } from './StatusBanner';

interface NotificationBellProps {
  state: DiningState;
  unreadCount: number;
  prefs: DiningPreferences;
  now: Date;
  onMarkSeen: (id: string) => void;
  onMarkAllSeen: () => void;
  onViewTable: (tableId: string, notificationId: string) => void;
  onToggleSound: () => void;
  onToggleBrowserNotifications: () => void;
}

export default function NotificationBell({
  state,
  unreadCount,
  prefs,
  now,
  onMarkSeen,
  onMarkAllSeen,
  onViewTable,
  onToggleSound,
  onToggleBrowserNotifications,
}: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  const latest = state.notifications.slice(0, 12);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="order-notification-bell"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={
          unreadCount > 0
            ? `Order notifications, ${unreadCount} unread`
            : 'Order notifications'
        }
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex h-10 items-center gap-2 rounded-full bg-white/10 hover:bg-white/18 border border-white/18 px-3.5 text-xs font-bold text-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d0a473]"
      >
        <Bell className="w-4 h-4 text-[#e8be84]" aria-hidden="true" />
        <span className="hidden sm:inline">Alerts</span>
        {unreadCount > 0 && (
          <span
            data-testid="order-notification-badge"
            className="flex min-w-[20px] h-[20px] items-center justify-center rounded-full bg-[#d0a473] text-[#15100a] px-1 text-[11px] font-extrabold leading-none tabular-nums"
          >
            {unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label="Recent order notifications"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.16 }}
            className="absolute right-0 mt-2 w-[min(360px,calc(100vw-2rem))] z-50 soda-modal-surface rounded-2xl border border-[#cf9e61]/35 p-3 shadow-[0_24px_60px_rgba(0,0,0,0.72)]"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
              <span className="font-archivo text-xs font-black uppercase tracking-wider text-white">
                Notifications
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllSeen}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#e8be84] hover:text-white cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Mark all seen</span>
                </button>
              )}
            </div>

            {/* Optional alert toggles (all default off) */}
            <div className="flex flex-wrap items-center gap-2 py-2.5 border-b border-white/10">
              <button
                type="button"
                aria-pressed={prefs.soundEnabled}
                onClick={onToggleSound}
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
                  prefs.soundEnabled
                    ? 'bg-[#d0a473]/25 border-[#d0a473] text-[#f3cfa5]'
                    : 'bg-white/5 border-white/15 text-white/75 hover:text-white'
                }`}
              >
                {prefs.soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Chime {prefs.soundEnabled ? 'on' : 'off'}</span>
              </button>

              {canUseBrowserNotifications() && (
                <button
                  type="button"
                  aria-pressed={prefs.browserNotificationsEnabled}
                  onClick={onToggleBrowserNotifications}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
                    prefs.browserNotificationsEnabled
                      ? 'bg-[#d0a473]/25 border-[#d0a473] text-[#f3cfa5]'
                      : 'bg-white/5 border-white/15 text-white/75 hover:text-white'
                  }`}
                >
                  <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Browser alert {prefs.browserNotificationsEnabled ? 'on' : 'off'}
                  </span>
                </button>
              )}
            </div>

            <div className="mt-2 max-h-[320px] overflow-y-auto space-y-2 pr-0.5">
              {latest.length === 0 ? (
                <p className="py-6 text-center text-xs text-white/60">
                  No notifications yet. New orders will appear here live.
                </p>
              ) : (
                latest.map((notif: DiningNotification) => {
                  const order = state.orders.find((o) => o.id === notif.orderId);
                  return (
                    <div
                      key={notif.id}
                      className={`rounded-xl border p-2.5 text-xs ${
                        notif.seen
                          ? 'bg-white/[0.03] border-white/10 text-white/70'
                          : 'bg-[#d0a473]/12 border-[#d0a473]/45 text-white'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold">
                          {notif.tableLabel}
                          {notif.seat !== null ? ` · Seat ${notif.seat}` : ''}
                        </span>
                        <span className="text-[10.5px] text-white/60 whitespace-nowrap">
                          {formatTimeAgo(notif.createdAt, now)}
                        </span>
                      </div>
                      <p className="mt-1 text-[11.5px] leading-snug text-white/85">
                        {notif.itemsSummary}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-2 flex-wrap">
                        {order ? <StatusBadge status={order.status} /> : <span />}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onViewTable(notif.tableId, notif.id);
                              setOpen(false);
                            }}
                            className="text-[11px] font-bold text-[#e8be84] hover:text-white cursor-pointer"
                          >
                            View table
                          </button>
                          {!notif.seen && (
                            <button
                              type="button"
                              onClick={() => onMarkSeen(notif.id)}
                              className="text-[11px] font-semibold text-white/75 hover:text-white cursor-pointer"
                            >
                              Mark seen
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
