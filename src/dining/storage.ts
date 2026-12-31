import { FLAVORS, type FlavorId } from '../data/flavors';
import {
  isValidOrderItemOptions,
  normalizeOrderOptions,
} from '../data/spiritConfig';
import { DINING_STORAGE_KEYS } from './config';
import {
  createDefaultPreferences,
  createEmptyDiningState,
  type DeviceDiningState,
  type DiningCounters,
  type DiningNotification,
  type DiningOrder,
  type DiningPreferences,
  type DiningState,
  type DraftLine,
  type OrderLineSnapshot,
  type OrderStatus,
  type TableSession,
} from './orders';

const VALID_STATUSES = new Set<OrderStatus>([
  'new',
  'preparing',
  'ready',
  'served',
  'cancelled',
]);

const VALID_NOTIF_KINDS = new Set([
  'new_order',
  'order_cancelled',
  'order_ready',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isValidLineSnapshot(value: unknown): value is OrderLineSnapshot {
  if (!isRecord(value)) return false;
  if (value.options !== undefined && !isValidOrderItemOptions(value.options)) {
    return false;
  }
  return (
    typeof value.itemId === 'string' &&
    typeof value.name === 'string' &&
    typeof value.unitPriceInr === 'number' &&
    Number.isFinite(value.unitPriceInr) &&
    typeof value.qty === 'number' &&
    Number.isInteger(value.qty) &&
    value.qty >= 1 &&
    typeof value.lineTotalInr === 'number' &&
    Number.isFinite(value.lineTotalInr) &&
    typeof value.note === 'string'
  );
}

function isValidOrder(value: unknown): value is DiningOrder {
  if (!isRecord(value)) return false;
  if (
    typeof value.id !== 'string' ||
    typeof value.sessionId !== 'string' ||
    typeof value.tableId !== 'string' ||
    typeof value.tableLabel !== 'string' ||
    typeof value.guestName !== 'string' ||
    typeof value.orderNote !== 'string' ||
    typeof value.totalUnits !== 'number' ||
    typeof value.totalInr !== 'number' ||
    typeof value.status !== 'string' ||
    !VALID_STATUSES.has(value.status as OrderStatus) ||
    typeof value.createdAt !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    !Array.isArray(value.items) ||
    !value.items.every(isValidLineSnapshot) ||
    !Array.isArray(value.history)
  ) {
    return false;
  }
  return value.seat === null || (typeof value.seat === 'number' && Number.isInteger(value.seat));
}

function isValidSession(value: unknown): value is TableSession {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.tableId === 'string' &&
    typeof value.openedAt === 'string' &&
    (value.closedAt === null || typeof value.closedAt === 'string') &&
    Array.isArray(value.orderIds) &&
    value.orderIds.every((id) => typeof id === 'string')
  );
}

function isValidNotification(value: unknown): value is DiningNotification {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.kind === 'string' &&
    VALID_NOTIF_KINDS.has(value.kind) &&
    typeof value.orderId === 'string' &&
    typeof value.tableId === 'string' &&
    typeof value.tableLabel === 'string' &&
    typeof value.guestName === 'string' &&
    typeof value.itemsSummary === 'string' &&
    typeof value.totalInr === 'number' &&
    typeof value.message === 'string' &&
    typeof value.createdAt === 'string' &&
    typeof value.seen === 'boolean' &&
    (value.seat === null || (typeof value.seat === 'number' && Number.isInteger(value.seat)))
  );
}

function isValidCounters(value: unknown): value is DiningCounters {
  if (!isRecord(value)) return false;
  return (
    isPositiveInt(value.nextOrderNumber) &&
    value.nextOrderNumber >= 1 &&
    isPositiveInt(value.nextSessionNumber) &&
    value.nextSessionNumber >= 1 &&
    isPositiveInt(value.nextNotificationNumber) &&
    value.nextNotificationNumber >= 1
  );
}

export function parseDiningStateJson(raw: string | null): DiningState {
  if (!raw) return createEmptyDiningState();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1) {
      return createEmptyDiningState();
    }
    if (
      !Array.isArray(parsed.orders) ||
      !Array.isArray(parsed.sessions) ||
      !Array.isArray(parsed.notifications) ||
      !isValidCounters(parsed.counters)
    ) {
      return createEmptyDiningState();
    }
    const orders = parsed.orders.filter(isValidOrder);
    const sessions = parsed.sessions.filter(isValidSession);
    const notifications = parsed.notifications.filter(isValidNotification);
    if (
      orders.length !== parsed.orders.length ||
      sessions.length !== parsed.sessions.length ||
      notifications.length !== parsed.notifications.length
    ) {
      return createEmptyDiningState();
    }
    const activeTableIds: Record<string, string> = {};
    if (isRecord(parsed.activeTableIds)) {
      for (const [k, v] of Object.entries(parsed.activeTableIds)) {
        if (typeof v === 'string' && v.trim().length > 0) {
          activeTableIds[k] = v;
        }
      }
    }

    const priceOverrides: Partial<Record<FlavorId, number>> = {};
    if (isRecord(parsed.priceOverrides)) {
      for (const [k, v] of Object.entries(parsed.priceOverrides)) {
        if (
          k in FLAVORS &&
          typeof v === 'number' &&
          Number.isInteger(v) &&
          v >= 1 &&
          v <= 9999
        ) {
          priceOverrides[k as FlavorId] = v;
        }
      }
    }

    const nextTableTokenNumber = isPositiveInt(parsed.counters.nextTableTokenNumber)
      ? Math.max(1, parsed.counters.nextTableTokenNumber)
      : undefined;

    return {
      version: 1,
      orders,
      sessions,
      notifications,
      counters: {
        nextOrderNumber: parsed.counters.nextOrderNumber,
        nextSessionNumber: parsed.counters.nextSessionNumber,
        nextNotificationNumber: parsed.counters.nextNotificationNumber,
        ...(nextTableTokenNumber !== undefined ? { nextTableTokenNumber } : {}),
      },
      ...(Object.keys(activeTableIds).length > 0 ? { activeTableIds } : {}),
      ...(Object.keys(priceOverrides).length > 0 ? { priceOverrides } : {}),
    };
  } catch {
    return createEmptyDiningState();
  }
}

export function getSafeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadDiningState(storage: Storage | null = getSafeStorage()): DiningState {
  if (!storage) return createEmptyDiningState();
  try {
    return parseDiningStateJson(storage.getItem(DINING_STORAGE_KEYS.DATA));
  } catch {
    return createEmptyDiningState();
  }
}

export function saveDiningState(
  state: DiningState,
  storage: Storage | null = getSafeStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(DINING_STORAGE_KEYS.DATA, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadDiningPreferences(
  storage: Storage | null = getSafeStorage()
): DiningPreferences {
  if (!storage) return createDefaultPreferences();
  try {
    const raw = storage.getItem(DINING_STORAGE_KEYS.PREFS);
    if (!raw) return createDefaultPreferences();
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return createDefaultPreferences();
    return {
      soundEnabled: Boolean(parsed.soundEnabled),
      browserNotificationsEnabled: Boolean(parsed.browserNotificationsEnabled),
    };
  } catch {
    return createDefaultPreferences();
  }
}

export function saveDiningPreferences(
  prefs: DiningPreferences,
  storage: Storage | null = getSafeStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(DINING_STORAGE_KEYS.PREFS, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

function generateDeviceId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `dev-${Date.now().toString(36)}-${rand}`;
}

export function createEmptyDeviceState(deviceId: string = generateDeviceId()): DeviceDiningState {
  return {
    deviceId,
    selectedTableId: null,
    selectedSeat: null,
    guestName: '',
    orderNote: '',
    draft: [],
    lastOrderAt: null,
    myOrderIdsByTable: {},
  };
}

function isValidDraftLine(value: unknown): value is DraftLine {
  if (!isRecord(value)) return false;
  if (value.options !== undefined && !isValidOrderItemOptions(value.options)) {
    return false;
  }
  return (
    typeof value.itemId === 'string' &&
    value.itemId in FLAVORS &&
    typeof value.qty === 'number' &&
    Number.isInteger(value.qty) &&
    value.qty >= 1 &&
    value.qty <= 20 &&
    typeof value.note === 'string'
  );
}

export function loadDeviceState(
  storage: Storage | null = getSafeStorage()
): DeviceDiningState {
  if (!storage) return createEmptyDeviceState();
  try {
    const raw = storage.getItem(DINING_STORAGE_KEYS.DEVICE);
    if (!raw) {
      const fresh = createEmptyDeviceState();
      saveDeviceState(fresh, storage);
      return fresh;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return createEmptyDeviceState();

    const myOrderIdsByTable: Record<string, string[]> = {};
    if (isRecord(parsed.myOrderIdsByTable)) {
      for (const [k, v] of Object.entries(parsed.myOrderIdsByTable)) {
        if (Array.isArray(v)) {
          myOrderIdsByTable[k] = v.filter((id): id is string => typeof id === 'string');
        }
      }
    }

    return {
      deviceId:
        typeof parsed.deviceId === 'string' && parsed.deviceId.length > 0
          ? parsed.deviceId
          : generateDeviceId(),
      selectedTableId:
        typeof parsed.selectedTableId === 'string' ? parsed.selectedTableId : null,
      selectedSeat:
        typeof parsed.selectedSeat === 'number' && Number.isInteger(parsed.selectedSeat)
          ? parsed.selectedSeat
          : null,
      guestName: typeof parsed.guestName === 'string' ? parsed.guestName : '',
      orderNote: typeof parsed.orderNote === 'string' ? parsed.orderNote : '',
      draft: Array.isArray(parsed.draft)
        ? parsed.draft.filter(isValidDraftLine).map((d) => {
            const opts = normalizeOrderOptions(d.itemId, d.options);
            return {
              itemId: d.itemId as FlavorId,
              qty: d.qty,
              note: d.note,
              ...(opts ? { options: opts } : {}),
            };
          })
        : [],
      lastOrderAt: typeof parsed.lastOrderAt === 'string' ? parsed.lastOrderAt : null,
      myOrderIdsByTable,
    };
  } catch {
    return createEmptyDeviceState();
  }
}

export function saveDeviceState(
  device: DeviceDiningState,
  storage: Storage | null = getSafeStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(DINING_STORAGE_KEYS.DEVICE, JSON.stringify(device));
    return true;
  } catch {
    return false;
  }
}

/** Demo-grade staff PIN session flag (NOT real security). */
export function isStaffPinUnlocked(): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return false;
    return window.sessionStorage.getItem(DINING_STORAGE_KEYS.STAFF_UNLOCKED) === 'true';
  } catch {
    return false;
  }
}

/** Demo-grade staff PIN session flag (NOT real security). */
export function setStaffPinUnlocked(unlocked: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    if (unlocked) {
      window.sessionStorage.setItem(DINING_STORAGE_KEYS.STAFF_UNLOCKED, 'true');
    } else {
      window.sessionStorage.removeItem(DINING_STORAGE_KEYS.STAFF_UNLOCKED);
    }
  } catch {
    // Ignore storage errors
  }
}
