import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CLOCK_TICK_MS,
  HIGHLIGHT_DURATION_MS,
  TABLES,
} from './config';
import type { FlavorId } from '../data/flavors';
import {
  buildEffectiveMenu,
  closeTableSession,
  computeRoomKpis,
  countUnreadNotifications,
  deriveAllTableStates,
  getActiveTableId,
  getDeliveredOrderHistory,
  getEffectivePrice,
  markAllNotificationsSeen,
  markNotificationSeen,
  placeOrder,
  resetMenuPriceOverride,
  setMenuPriceOverride,
  transitionOrderStatus,
  type ActorRole,
  type DeviceDiningState,
  type DiningNotification,
  type DiningPreferences,
  type DiningState,
  type DraftLine,
  type EngineResult,
  type OrderStatus,
  type PlaceOrderInput,
} from './orders';
import { getDiningSyncAdapter } from './realtime';
import {
  loadDeviceState,
  loadDiningPreferences,
  saveDeviceState,
  saveDiningPreferences,
} from './storage';
import {
  playOrderChime,
  requestBrowserNotificationPermission,
  showBrowserNotification,
} from './alerts';

export interface TableHighlightState {
  tableId: string;
  seat: number | null;
  expiresAt: number;
}

const DEFAULT_TITLE = 'レストラン Resutoran | Curated Craft Drinks & Biryani';

export function useDining(options: { isRestaurantActive?: boolean } = {}) {
  const { isRestaurantActive = false } = options;
  const adapter = useMemo(() => getDiningSyncAdapter(), []);

  const [state, setState] = useState<DiningState>(() => adapter.readState());
  const [device, setDevice] = useState<DeviceDiningState>(() => loadDeviceState());
  const [prefs, setPrefs] = useState<DiningPreferences>(() => loadDiningPreferences());
  const [now, setNow] = useState<Date>(() => new Date());
  const [highlight, setHighlight] = useState<TableHighlightState | null>(null);
  const [dismissedToastIds, setDismissedToastIds] = useState<Set<string>>(() => new Set());
  const prevNotifIdsRef = useRef<Set<string>>(
    new Set(state.notifications.map((n) => n.id))
  );
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const restaurantActiveRef = useRef(isRestaurantActive);
  restaurantActiveRef.current = isRestaurantActive;
  const highlightTimerRef = useRef<number | null>(null);

  // Trigger a temporary pulsing caramel ring on the newly ordered table
  const triggerHighlight = useCallback((tableId: string, seat: number | null) => {
    const expiresAt = Date.now() + HIGHLIGHT_DURATION_MS;
    setHighlight({ tableId, seat, expiresAt });
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlight((prev) => (prev && prev.expiresAt <= Date.now() ? null : prev));
      highlightTimerRef.current = null;
    }, HIGHLIGHT_DURATION_MS + 50);
  }, []);

  // Subscribe to cross-tab BroadcastChannel + storage updates
  useEffect(() => {
    const unsubscribe = adapter.subscribe((nextState, message) => {
      setState(nextState);
      setNow(new Date());

      if (message?.highlightTableId) {
        triggerHighlight(message.highlightTableId, message.highlightSeat ?? null);
      }

      // Detect newly arrived unread notifications for optional sound/browser alerts
      const prevIds = prevNotifIdsRef.current;
      const incoming = nextState.notifications.filter((n) => !prevIds.has(n.id) && !n.seen);
      prevNotifIdsRef.current = new Set(nextState.notifications.map((n) => n.id));

      if (incoming.length > 0) {
        const latestNew = incoming[0];
        if (latestNew.kind === 'new_order' && !message?.highlightTableId) {
          triggerHighlight(latestNew.tableId, latestNew.seat);
        }
        if (restaurantActiveRef.current || prefsRef.current.browserNotificationsEnabled) {
          if (prefsRef.current.soundEnabled && restaurantActiveRef.current) {
            playOrderChime();
          }
          if (prefsRef.current.browserNotificationsEnabled) {
            showBrowserNotification('Resutoran · Dine-In', latestNew.message);
          }
        }
      }
    });

    return () => {
      unsubscribe();
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, [adapter, triggerHighlight]);

  // Refresh "now" every 30 seconds for live elapsed/relative times
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, CLOCK_TICK_MS);
    return () => window.clearInterval(id);
  }, []);

  const unreadCount = useMemo(() => countUnreadNotifications(state), [state]);

  // Update document.title with unread count when staff have unread notifications
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.title = unreadCount > 0 ? `(${unreadCount}) Resutoran` : DEFAULT_TITLE;
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [unreadCount]);

  const updateDevice = useCallback((updater: (prev: DeviceDiningState) => DeviceDiningState) => {
    setDevice((prev) => {
      const next = updater(prev);
      saveDeviceState(next);
      return next;
    });
  }, []);

  const updateDraft = useCallback(
    (updater: (prev: DraftLine[]) => DraftLine[]) => {
      updateDevice((prev) => ({
        ...prev,
        draft: updater(prev.draft),
      }));
    },
    [updateDevice]
  );

  const submitOrder = useCallback(
    (input: Omit<PlaceOrderInput, 'deviceId' | 'lastDeviceOrderAt'>) => {
      const currentDevice = loadDeviceState();
      const result = adapter.transact<
        EngineResult<{
          order: ReturnType<typeof placeOrder> extends infer R
            ? R extends { ok: true; value: { order: infer O } }
              ? O
              : never
            : never;
          session: { id: string; tableId: string; openedAt: string; closedAt: string | null; orderIds: string[] };
          notification: DiningNotification;
        }>
      >((latest) => {
        const outcome = placeOrder(
          latest,
          {
            ...input,
            deviceId: currentDevice.deviceId,
            lastDeviceOrderAt: currentDevice.lastOrderAt,
          },
          new Date(),
          { menu: buildEffectiveMenu(latest.priceOverrides) }
        );
        if (!outcome.ok) {
          return { commit: false, result: outcome };
        }
        return {
          commit: true,
          state: outcome.state,
          result: outcome,
          meta: {
            highlightTableId: outcome.value.order.tableId,
            highlightSeat: outcome.value.order.seat,
            highlightAt: Date.now(),
          },
        };
      });

      if (result.ok) {
        updateDevice((prev) => {
          const prevIds = prev.myOrderIdsByTable[result.value.order.tableId] ?? [];
          return {
            ...prev,
            selectedTableId: result.value.order.tableId,
            selectedSeat: result.value.order.seat,
            guestName: result.value.order.guestName === 'Guest' ? prev.guestName : result.value.order.guestName,
            orderNote: '',
            draft: [],
            lastOrderAt: result.value.order.createdAt,
            myOrderIdsByTable: {
              ...prev.myOrderIdsByTable,
              [result.value.order.tableId]: [result.value.order.id, ...prevIds],
            },
          };
        });
      }

      return result;
    },
    [adapter, updateDevice]
  );

  const changeOrderStatus = useCallback(
    (orderId: string, nextStatus: OrderStatus, actor: ActorRole) => {
      return adapter.transact<ReturnType<typeof transitionOrderStatus>>((latest) => {
        const outcome = transitionOrderStatus(
          latest,
          orderId,
          nextStatus,
          actor,
          new Date()
        );
        if (!outcome.ok) {
          return { commit: false, result: outcome };
        }
        return {
          commit: true,
          state: outcome.state,
          result: outcome,
        };
      });
    },
    [adapter]
  );

  const closeTable = useCallback(
    (tableId: string) => {
      return adapter.transact<ReturnType<typeof closeTableSession>>((latest) => {
        const outcome = closeTableSession(latest, tableId, new Date());
        if (!outcome.ok) {
          return { commit: false, result: outcome };
        }
        return {
          commit: true,
          state: outcome.state,
          result: outcome,
        };
      });
    },
    [adapter]
  );

  const updateMenuPrice = useCallback(
    (itemId: FlavorId, rawPrice: number | string) => {
      return adapter.transact<ReturnType<typeof setMenuPriceOverride>>((latest) => {
        const outcome = setMenuPriceOverride(latest, itemId, rawPrice);
        if (!outcome.ok) {
          return { commit: false, result: outcome };
        }
        return {
          commit: true,
          state: outcome.state,
          result: outcome,
        };
      });
    },
    [adapter]
  );

  const resetMenuPrice = useCallback(
    (itemId?: FlavorId) => {
      adapter.transact((latest) => ({
        commit: true,
        state: resetMenuPriceOverride(latest, itemId),
        result: undefined,
      }));
    },
    [adapter]
  );

  const markSeen = useCallback(
    (notificationId: string) => {
      adapter.transact((latest) => ({
        commit: true,
        state: markNotificationSeen(latest, notificationId),
        result: undefined,
      }));
    },
    [adapter]
  );

  const markAllSeen = useCallback(() => {
    adapter.transact((latest) => ({
      commit: true,
      state: markAllNotificationsSeen(latest),
      result: undefined,
    }));
  }, [adapter]);

  const dismissToast = useCallback((notificationId: string) => {
    setDismissedToastIds((prev) => {
      const next = new Set(prev);
      next.add(notificationId);
      return next;
    });
  }, []);

  const toggleSound = useCallback(() => {
    setPrefs((prev) => {
      const next = { ...prev, soundEnabled: !prev.soundEnabled };
      saveDiningPreferences(next);
      if (next.soundEnabled) {
        playOrderChime();
      }
      return next;
    });
  }, []);

  const toggleBrowserNotifications = useCallback(async () => {
    if (prefsRef.current.browserNotificationsEnabled) {
      setPrefs((prev) => {
        const next = { ...prev, browserNotificationsEnabled: false };
        saveDiningPreferences(next);
        return next;
      });
      return;
    }
    const granted = await requestBrowserNotificationPermission();
    setPrefs((prev) => {
      const next = { ...prev, browserNotificationsEnabled: granted };
      saveDiningPreferences(next);
      return next;
    });
  }, []);

  const tableStates = useMemo(() => deriveAllTableStates(state, TABLES), [state]);
  const kpis = useMemo(() => computeRoomKpis(state, now, TABLES), [state, now]);
  const deliveredOrders = useMemo(() => getDeliveredOrderHistory(state), [state]);
  const priceOverrides = useMemo(() => state.priceOverrides ?? {}, [state.priceOverrides]);
  const getPrice = useCallback(
    (itemId: FlavorId) => getEffectivePrice(itemId, state.priceOverrides),
    [state.priceOverrides]
  );
  const getTableCodeId = useCallback(
    (tableId: string) => getActiveTableId(state, tableId),
    [state]
  );
  const unreadNotifications = useMemo(
    () => state.notifications.filter((n) => !n.seen),
    [state.notifications]
  );
  const visibleToasts = useMemo(
    () =>
      unreadNotifications
        .filter((n) => !dismissedToastIds.has(n.id))
        .slice(0, 3),
    [unreadNotifications, dismissedToastIds]
  );

  return {
    state,
    device,
    prefs,
    now,
    highlight,
    unreadCount,
    unreadNotifications,
    visibleToasts,
    tableStates,
    kpis,
    deliveredOrders,
    priceOverrides,
    getPrice,
    getTableCodeId,
    updateDevice,
    updateDraft,
    submitOrder,
    changeOrderStatus,
    closeTable,
    updateMenuPrice,
    resetMenuPrice,
    markSeen,
    markAllSeen,
    dismissToast,
    toggleSound,
    toggleBrowserNotifications,
  };
}
