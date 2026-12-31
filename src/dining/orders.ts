import { FLAVORS, type FlavorConfig, type FlavorId } from '../data/flavors';
import {
  formatSpiritOrderTag,
  normalizeOrderOptions,
  type OrderItemOptions,
} from '../data/spiritConfig';
import {
  DINING_FLAGS,
  ORDER_LIMITS,
  TABLES,
  type TableConfig,
} from './config';

export type OrderStatus = 'new' | 'preparing' | 'ready' | 'served' | 'cancelled';

export type ActorRole = 'customer' | 'staff';

export type TableVisualState =
  | 'available'
  | 'occupied'
  | 'order_active'
  | 'ready_to_serve';

export type NotificationKind = 'new_order' | 'order_cancelled' | 'order_ready';

export interface OrderLineInput {
  itemId: string;
  qty: number;
  note?: string;
  options?: OrderItemOptions;
}

export interface OrderLineSnapshot {
  itemId: FlavorId;
  name: string;
  unitPriceInr: number;
  qty: number;
  lineTotalInr: number;
  note: string;
  options?: OrderItemOptions;
}

export interface OrderStatusEvent {
  status: OrderStatus;
  at: string;
  actor: ActorRole;
}

export interface DiningOrder {
  id: string;
  sessionId: string;
  tableId: string;
  tableLabel: string;
  /** Unique rotating table ID active when this order was placed. */
  tableCodeId?: string;
  seat: number | null;
  guestName: string;
  items: OrderLineSnapshot[];
  orderNote: string;
  totalUnits: number;
  totalInr: number;
  status: OrderStatus;
  createdAt: string;
  updatedAt: string;
  readyAt: string | null;
  servedAt: string | null;
  cancelledAt: string | null;
  cancelledBy: ActorRole | null;
  history: OrderStatusEvent[];
  deviceId: string | null;
}

export interface TableSession {
  id: string;
  tableId: string;
  tableCodeId?: string;
  openedAt: string;
  closedAt: string | null;
  orderIds: string[];
}

export interface DiningNotification {
  id: string;
  kind: NotificationKind;
  orderId: string;
  tableId: string;
  tableLabel: string;
  seat: number | null;
  guestName: string;
  itemsSummary: string;
  totalInr: number;
  message: string;
  createdAt: string;
  seen: boolean;
}

export interface DiningCounters {
  nextOrderNumber: number;
  nextSessionNumber: number;
  nextNotificationNumber: number;
  nextTableTokenNumber?: number;
}

export interface DiningState {
  version: 1;
  orders: DiningOrder[];
  sessions: TableSession[];
  notifications: DiningNotification[];
  counters: DiningCounters;
  /** Current unique rotating ID per tableId (e.g., "table-1" -> "T1-7X9K"). */
  activeTableIds?: Record<string, string>;
  /** Live menu price overrides configured in Restaurant View (integer INR). */
  priceOverrides?: Partial<Record<FlavorId, number>>;
}

export interface DiningPreferences {
  soundEnabled: boolean;
  browserNotificationsEnabled: boolean;
}

export interface DraftLine {
  itemId: FlavorId;
  qty: number;
  note: string;
  options?: OrderItemOptions;
}

export interface DeviceDiningState {
  deviceId: string;
  selectedTableId: string | null;
  selectedSeat: number | null;
  guestName: string;
  orderNote: string;
  draft: DraftLine[];
  lastOrderAt: string | null;
  /** Map of tableId -> list of order IDs placed from this device (filtered to current session on read). */
  myOrderIdsByTable: Record<string, string[]>;
}

export interface DiningRuleOptions {
  tables?: readonly TableConfig[];
  menu?: Record<string, Pick<FlavorConfig, 'id' | 'name' | 'price'>>;
  tableCodeRequired?: boolean;
  cooldownSeconds?: number;
  maxNewOrdersPerTable?: number;
}

export interface PlaceOrderInput {
  tableId: string;
  seat?: number | null;
  guestName?: string;
  tableCode?: string;
  orderNote?: string;
  items: OrderLineInput[];
  deviceId?: string | null;
  lastDeviceOrderAt?: string | null;
}

export interface FieldErrors {
  tableId?: string;
  seat?: string;
  guestName?: string;
  tableCode?: string;
  orderNote?: string;
  items?: string;
  itemNotes?: Record<string, string>;
  cooldown?: string;
}

export type EngineResult<T> =
  | { ok: true; state: DiningState; value: T }
  | { ok: false; error: string; fieldErrors?: FieldErrors };

export interface DerivedTableState {
  table: TableConfig;
  tableCodeId: string;
  session: TableSession | null;
  orders: DiningOrder[];
  openOrders: DiningOrder[];
  status: TableVisualState;
  newOrderCount: number;
  preparingOrderCount: number;
  readyOrderCount: number;
  servedOrderCount: number;
  openOrderCount: number;
  sessionTotalInr: number;
  latestActiveOrder: DiningOrder | null;
}

export interface RoomKpis {
  activeOrders: number;
  tablesOccupied: number;
  tablesTotal: number;
  ordersToday: number;
  revenueTodayInr: number;
  avgPrepMinutes: number | null;
}

const GUEST_NAME_REGEX = /^[\p{L} .'-]+$/u;

export const ALLOWED_STAFF_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  new: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['served'],
  served: [],
  cancelled: [],
};

export const ALLOWED_CUSTOMER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  new: ['cancelled'],
  preparing: [],
  ready: [],
  served: [],
  cancelled: [],
};

const TABLE_ID_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function formatTableCodeSuffix(seq: number): string {
  const safeSeq = Math.max(1, Math.floor(seq));
  const mixed = ((safeSeq * 2654435761) >>> 0) % (32 * 32 * 32 * 32);
  let out = '';
  let n = mixed;
  for (let i = 0; i < 4; i++) {
    out = TABLE_ID_ALPHABET[n % 32] + out;
    n = Math.floor(n / 32);
  }
  return out;
}

export function generateUniqueTableId(tableId: string, seq: number): string {
  const match = /(\d+)$/.exec(tableId);
  const prefix = match
    ? `T${match[1]}`
    : tableId.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'TBL';
  return `${prefix}-${formatTableCodeSuffix(seq)}`;
}

function buildInitialActiveTableIds(tables: readonly TableConfig[] = TABLES): Record<string, string> {
  const ids: Record<string, string> = {};
  tables.forEach((t, idx) => {
    ids[t.id] = generateUniqueTableId(t.id, idx + 1);
  });
  return ids;
}

export function getActiveTableId(state: DiningState, tableId: string): string {
  const existing = state.activeTableIds?.[tableId];
  if (existing && existing.trim().length > 0) {
    return existing;
  }
  const idx = TABLES.findIndex((t) => t.id === tableId);
  return generateUniqueTableId(tableId, idx >= 0 ? idx + 1 : 1);
}

function allocateNextTableId(
  state: DiningState,
  tableId: string
): { nextTableCodeId: string; nextActiveTableIds: Record<string, string>; nextTokenNumber: number } {
  const prevId = getActiveTableId(state, tableId);
  const existingIds = new Set(Object.values(state.activeTableIds ?? {}));
  let token = Math.max(TABLES.length + 1, state.counters.nextTableTokenNumber ?? TABLES.length + 1);
  let candidate = generateUniqueTableId(tableId, token);
  while (candidate === prevId || existingIds.has(candidate)) {
    token += 1;
    candidate = generateUniqueTableId(tableId, token);
  }
  return {
    nextTableCodeId: candidate,
    nextActiveTableIds: {
      ...buildInitialActiveTableIds(),
      ...(state.activeTableIds ?? {}),
      [tableId]: candidate,
    },
    nextTokenNumber: token + 1,
  };
}

export const MIN_MENU_PRICE_INR = 1;
export const MAX_MENU_PRICE_INR = 9999;

export function getEffectivePrice(
  itemId: FlavorId,
  priceOverrides?: Partial<Record<FlavorId, number>>
): number {
  const override = priceOverrides?.[itemId];
  if (typeof override === 'number' && Number.isFinite(override) && override >= MIN_MENU_PRICE_INR) {
    return Math.round(override);
  }
  return Math.round(FLAVORS[itemId].price);
}

export function buildEffectiveMenu(
  priceOverrides?: Partial<Record<FlavorId, number>>
): Record<FlavorId, Pick<FlavorConfig, 'id' | 'name' | 'price'>> {
  const menu = {} as Record<FlavorId, Pick<FlavorConfig, 'id' | 'name' | 'price'>>;
  (Object.keys(FLAVORS) as FlavorId[]).forEach((id) => {
    const item = FLAVORS[id];
    menu[id] = {
      id: item.id,
      name: item.name,
      price: getEffectivePrice(id, priceOverrides),
    };
  });
  return menu;
}

export function validateMenuPrice(
  raw: number | string
): { ok: true; value: number } | { ok: false; error: string } {
  const text = typeof raw === 'number' ? String(raw) : raw.trim();
  if (!text) {
    return { ok: false, error: 'Enter a price in ₹.' };
  }
  const num = Number(text);
  if (!Number.isFinite(num) || !Number.isInteger(num)) {
    return { ok: false, error: 'Price must be a whole number.' };
  }
  if (num < MIN_MENU_PRICE_INR || num > MAX_MENU_PRICE_INR) {
    return {
      ok: false,
      error: `Price must be between ₹${MIN_MENU_PRICE_INR} and ₹${MAX_MENU_PRICE_INR}.`,
    };
  }
  return { ok: true, value: num };
}

export function setMenuPriceOverride(
  state: DiningState,
  itemId: FlavorId,
  rawPrice: number | string
): EngineResult<{ itemId: FlavorId; price: number }> {
  if (!(itemId in FLAVORS)) {
    return { ok: false, error: 'Unknown menu item.' };
  }
  const validated = validateMenuPrice(rawPrice);
  if (!validated.ok) {
    return { ok: false, error: validated.error };
  }
  const defaultPrice = Math.round(FLAVORS[itemId].price);
  const nextOverrides: Partial<Record<FlavorId, number>> = { ...(state.priceOverrides ?? {}) };
  if (validated.value === defaultPrice) {
    delete nextOverrides[itemId];
  } else {
    nextOverrides[itemId] = validated.value;
  }
  return {
    ok: true,
    state: {
      ...state,
      priceOverrides: nextOverrides,
    },
    value: { itemId, price: validated.value },
  };
}

export function resetMenuPriceOverride(
  state: DiningState,
  itemId?: FlavorId
): DiningState {
  if (!itemId) {
    return {
      ...state,
      priceOverrides: {},
    };
  }
  const nextOverrides: Partial<Record<FlavorId, number>> = { ...(state.priceOverrides ?? {}) };
  delete nextOverrides[itemId];
  return {
    ...state,
    priceOverrides: nextOverrides,
  };
}

export function getDeliveredOrderHistory(state: DiningState): DiningOrder[] {
  return state.orders
    .filter((o) => o.status === 'served')
    .sort((a, b) => {
      const aTime = Date.parse(a.servedAt ?? a.updatedAt);
      const bTime = Date.parse(b.servedAt ?? b.updatedAt);
      return bTime - aTime;
    });
}

export function createEmptyDiningState(): DiningState {
  return {
    version: 1,
    orders: [],
    sessions: [],
    notifications: [],
    counters: {
      nextOrderNumber: 2001,
      nextSessionNumber: 1001,
      nextNotificationNumber: 3001,
      nextTableTokenNumber: TABLES.length + 1,
    },
    activeTableIds: buildInitialActiveTableIds(),
    priceOverrides: {},
  };
}

export function createDefaultPreferences(): DiningPreferences {
  return {
    soundEnabled: false,
    browserNotificationsEnabled: false,
  };
}

export function formatRupees(amount: number): string {
  const safe = Math.round(amount);
  const formatted = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  }).format(safe);
  return `₹${formatted}`;
}

export function formatItemsSummary(items: readonly OrderLineSnapshot[]): string {
  if (items.length === 0) return '';
  return items
    .map((line) => {
      if (line.itemId === 'spirit' || line.options) {
        return `${line.qty}× ${line.name} (${formatSpiritOrderTag(line.options)})`;
      }
      return `${line.qty}× ${line.name}`;
    })
    .join(', ');
}

export function formatSeatLabel(seat: number | null): string {
  return seat === null ? '' : `Seat ${seat}`;
}

export function formatOrderHeading(tableLabel: string, seat: number | null, guestName: string): string {
  const parts = [tableLabel];
  if (seat !== null) parts.push(`Seat ${seat}`);
  if (guestName && guestName.trim()) parts.push(guestName.trim());
  return parts.join(' · ');
}

export function collapseWhitespace(input: string): string {
  return input.trim().replace(/\s+/g, ' ');
}

export function validateGuestName(raw: string | undefined): {
  ok: true;
  value: string;
} | {
  ok: false;
  error: string;
} {
  const collapsed = collapseWhitespace(raw ?? '');
  if (!collapsed) {
    return { ok: true, value: 'Guest' };
  }
  if (collapsed.length > ORDER_LIMITS.MAX_GUEST_NAME_LEN) {
    return {
      ok: false,
      error: `Name must be ${ORDER_LIMITS.MAX_GUEST_NAME_LEN} characters or fewer.`,
    };
  }
  if (!GUEST_NAME_REGEX.test(collapsed)) {
    return {
      ok: false,
      error: "Name can only contain letters, spaces, ., ' or -.",
    };
  }
  return { ok: true, value: collapsed };
}

export function getOpenSessionForTable(
  state: DiningState,
  tableId: string
): TableSession | null {
  for (let i = state.sessions.length - 1; i >= 0; i--) {
    const s = state.sessions[i];
    if (s.tableId === tableId && s.closedAt === null) {
      return s;
    }
  }
  return null;
}

export function isOpenOrderStatus(status: OrderStatus): boolean {
  return status === 'new' || status === 'preparing' || status === 'ready';
}

export function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function placeOrder(
  state: DiningState,
  input: PlaceOrderInput,
  now: Date,
  options: DiningRuleOptions = {}
): EngineResult<{ order: DiningOrder; session: TableSession; notification: DiningNotification }> {
  const tables = options.tables ?? TABLES;
  const menu: Record<string, Pick<FlavorConfig, 'id' | 'name' | 'price'>> =
    options.menu ?? buildEffectiveMenu(state.priceOverrides);
  const tableCodeRequired =
    options.tableCodeRequired ?? DINING_FLAGS.TABLE_CODE_REQUIRED;
  const cooldownSeconds =
    options.cooldownSeconds ?? DINING_FLAGS.ORDER_COOLDOWN_SECONDS;
  const maxNewOrdersPerTable =
    options.maxNewOrdersPerTable ?? DINING_FLAGS.MAX_NEW_ORDERS_PER_TABLE;

  const fieldErrors: FieldErrors = {};

  // 1. Table validation
  const table = tables.find((t) => t.id === input.tableId);
  if (!table) {
    fieldErrors.tableId = 'Please select a valid table.';
  }

  // 2. Seat validation
  let resolvedSeat: number | null = null;
  if (input.seat !== undefined && input.seat !== null) {
    if (
      !Number.isInteger(input.seat) ||
      input.seat < 1 ||
      (table && input.seat > table.seats)
    ) {
      fieldErrors.seat = table
        ? `Seat must be a whole number between 1 and ${table.seats}.`
        : 'Invalid seat selection.';
    } else {
      resolvedSeat = input.seat;
    }
  }

  // 3. Optional table code validation
  if (table && tableCodeRequired) {
    const providedCode = (input.tableCode ?? '').trim();
    if (!providedCode) {
      fieldErrors.tableCode = 'Enter the 4-digit code shown on your table.';
    } else if (!/^\d{4}$/.test(providedCode) || providedCode !== table.tableCode) {
      fieldErrors.tableCode = 'That table code does not match this table.';
    }
  }

  // 4. Guest name validation
  const nameResult = validateGuestName(input.guestName);
  if (!nameResult.ok) {
    fieldErrors.guestName = nameResult.error;
  }

  // 5. Order-wide note validation
  const orderNote = (input.orderNote ?? '').trim();
  if (orderNote.length > ORDER_LIMITS.MAX_ORDER_NOTE_LEN) {
    fieldErrors.orderNote = `Order note must be ${ORDER_LIMITS.MAX_ORDER_NOTE_LEN} characters or fewer.`;
  }

  // 6. Line item validation & snapshotting
  if (!Array.isArray(input.items) || input.items.length === 0) {
    fieldErrors.items = 'Add at least one item before placing your order.';
  }

  const itemSnapshots: OrderLineSnapshot[] = [];
  const itemNoteErrors: Record<string, string> = {};
  let totalUnits = 0;
  let totalInr = 0;

  if (Array.isArray(input.items) && input.items.length > 0) {
    for (const line of input.items) {
      const menuItem = menu[line.itemId];
      if (!menuItem) {
        fieldErrors.items = `Unknown menu item "${line.itemId}".`;
        break;
      }
      if (
        typeof line.qty !== 'number' ||
        !Number.isFinite(line.qty) ||
        !Number.isInteger(line.qty) ||
        line.qty < ORDER_LIMITS.MIN_ITEM_QTY ||
        line.qty > ORDER_LIMITS.MAX_ITEM_QTY
      ) {
        fieldErrors.items = `Quantity for ${menuItem.name} must be a whole number between ${ORDER_LIMITS.MIN_ITEM_QTY} and ${ORDER_LIMITS.MAX_ITEM_QTY}.`;
        break;
      }
      const trimmedNote = (line.note ?? '').trim();
      if (trimmedNote.length > ORDER_LIMITS.MAX_ITEM_NOTE_LEN) {
        itemNoteErrors[line.itemId] = `Note for ${menuItem.name} must be ${ORDER_LIMITS.MAX_ITEM_NOTE_LEN} characters or fewer.`;
      }

      const unitPriceInr = Math.round(menuItem.price);
      const lineTotalInr = unitPriceInr * line.qty;
      totalUnits += line.qty;
      totalInr += lineTotalInr;

      const normalizedOptions = normalizeOrderOptions(menuItem.id, line.options);

      itemSnapshots.push({
        itemId: menuItem.id,
        name: menuItem.name,
        unitPriceInr,
        qty: line.qty,
        lineTotalInr,
        note: trimmedNote,
        ...(normalizedOptions ? { options: normalizedOptions } : {}),
      });
    }

    if (Object.keys(itemNoteErrors).length > 0) {
      fieldErrors.itemNotes = itemNoteErrors;
      if (!fieldErrors.items) {
        fieldErrors.items = 'One or more item notes are too long.';
      }
    }

    if (!fieldErrors.items && totalUnits > ORDER_LIMITS.MAX_TOTAL_UNITS) {
      fieldErrors.items = `Maximum ${ORDER_LIMITS.MAX_TOTAL_UNITS} items per order (currently ${totalUnits}).`;
    }
    if (!fieldErrors.items && totalInr > ORDER_LIMITS.MAX_ORDER_AMOUNT_INR) {
      fieldErrors.items = `Maximum order total is ${formatRupees(ORDER_LIMITS.MAX_ORDER_AMOUNT_INR)}.`;
    }
  }

  // 7. Per-device cooldown
  if (cooldownSeconds > 0 && input.lastDeviceOrderAt) {
    const lastMs = Date.parse(input.lastDeviceOrderAt);
    if (Number.isFinite(lastMs)) {
      const elapsedSec = (now.getTime() - lastMs) / 1000;
      if (elapsedSec >= 0 && elapsedSec < cooldownSeconds) {
        const remaining = Math.ceil(cooldownSeconds - elapsedSec);
        fieldErrors.cooldown = `Please wait ${remaining}s before placing another order.`;
      }
    }
  }

  // 8. Max concurrent "new" orders per table
  if (table && !fieldErrors.tableId) {
    const openSession = getOpenSessionForTable(state, table.id);
    if (openSession) {
      const openNewCount = state.orders.filter(
        (o) => o.sessionId === openSession.id && o.status === 'new'
      ).length;
      if (openNewCount >= maxNewOrdersPerTable) {
        fieldErrors.tableId = `${table.label} already has ${maxNewOrdersPerTable} new orders waiting. Please wait for staff to start preparing them.`;
      }
    }
  }

  const firstError =
    fieldErrors.tableId ??
    fieldErrors.seat ??
    fieldErrors.tableCode ??
    fieldErrors.guestName ??
    fieldErrors.orderNote ??
    fieldErrors.items ??
    fieldErrors.cooldown;

  if (firstError || !table || !nameResult.ok) {
    return {
      ok: false,
      error: firstError ?? 'Could not place order.',
      fieldErrors,
    };
  }

  const nowIso = now.toISOString();
  const orderNumber = state.counters.nextOrderNumber;
  const notificationNumber = state.counters.nextNotificationNumber;
  let sessionNumber = state.counters.nextSessionNumber;

  const orderId = `ORD-${orderNumber}`;
  const notificationId = `NTF-${notificationNumber}`;

  const existingSession = getOpenSessionForTable(state, table.id);
  let session: TableSession;
  let nextSessions: TableSession[];

  const activeTableCodeId = getActiveTableId(state, table.id);

  if (existingSession) {
    session = {
      ...existingSession,
      tableCodeId: existingSession.tableCodeId ?? activeTableCodeId,
      orderIds: [...existingSession.orderIds, orderId],
    };
    nextSessions = state.sessions.map((s) => (s.id === existingSession.id ? session : s));
  } else {
    session = {
      id: `SES-${sessionNumber}`,
      tableId: table.id,
      tableCodeId: activeTableCodeId,
      openedAt: nowIso,
      closedAt: null,
      orderIds: [orderId],
    };
    sessionNumber += 1;
    nextSessions = [...state.sessions, session];
  }

  const order: DiningOrder = {
    id: orderId,
    sessionId: session.id,
    tableId: table.id,
    tableLabel: table.label,
    tableCodeId: session.tableCodeId ?? activeTableCodeId,
    seat: resolvedSeat,
    guestName: nameResult.value,
    items: itemSnapshots,
    orderNote,
    totalUnits,
    totalInr,
    status: 'new',
    createdAt: nowIso,
    updatedAt: nowIso,
    readyAt: null,
    servedAt: null,
    cancelledAt: null,
    cancelledBy: null,
    history: [{ status: 'new', at: nowIso, actor: 'customer' }],
    deviceId: input.deviceId ?? null,
  };

  const itemsSummary = formatItemsSummary(itemSnapshots);
  const heading = formatOrderHeading(table.label, resolvedSeat, nameResult.value);
  const notification: DiningNotification = {
    id: notificationId,
    kind: 'new_order',
    orderId: order.id,
    tableId: table.id,
    tableLabel: table.label,
    seat: resolvedSeat,
    guestName: nameResult.value,
    itemsSummary,
    totalInr,
    message: `New order · ${heading} · ${itemsSummary} · ${formatRupees(totalInr)}`,
    createdAt: nowIso,
    seen: false,
  };

  const nextState: DiningState = {
    ...state,
    version: 1,
    orders: [...state.orders, order],
    sessions: nextSessions,
    notifications: [notification, ...state.notifications],
    counters: {
      ...state.counters,
      nextOrderNumber: orderNumber + 1,
      nextSessionNumber: sessionNumber,
      nextNotificationNumber: notificationNumber + 1,
    },
    activeTableIds: {
      ...buildInitialActiveTableIds(),
      ...(state.activeTableIds ?? {}),
      [table.id]: activeTableCodeId,
    },
  };

  return {
    ok: true,
    state: nextState,
    value: { order, session, notification },
  };
}

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus,
  actor: ActorRole
): boolean {
  const allowed =
    actor === 'staff'
      ? ALLOWED_STAFF_TRANSITIONS[from]
      : ALLOWED_CUSTOMER_TRANSITIONS[from];
  return allowed.includes(to);
}

export function transitionOrderStatus(
  state: DiningState,
  orderId: string,
  nextStatus: OrderStatus,
  actor: ActorRole,
  now: Date
): EngineResult<{ order: DiningOrder; notification: DiningNotification | null; rotatedTableCodeId: string | null }> {
  const existing = state.orders.find((o) => o.id === orderId);
  if (!existing) {
    return { ok: false, error: `Order ${orderId} was not found.` };
  }

  if (!canTransitionOrderStatus(existing.status, nextStatus, actor)) {
    if (actor === 'customer' && nextStatus === 'cancelled') {
      return {
        ok: false,
        error: 'Orders can only be cancelled while they are still New.',
      };
    }
    return {
      ok: false,
      error: `Cannot move order from ${existing.status} to ${nextStatus}.`,
    };
  }

  const nowIso = now.toISOString();
  const updatedOrder: DiningOrder = {
    ...existing,
    status: nextStatus,
    updatedAt: nowIso,
    readyAt: nextStatus === 'ready' ? nowIso : existing.readyAt,
    servedAt: nextStatus === 'served' ? nowIso : existing.servedAt,
    cancelledAt: nextStatus === 'cancelled' ? nowIso : existing.cancelledAt,
    cancelledBy: nextStatus === 'cancelled' ? actor : existing.cancelledBy,
    history: [...existing.history, { status: nextStatus, at: nowIso, actor }],
  };

  let notification: DiningNotification | null = null;
  let nextNotificationNumber = state.counters.nextNotificationNumber;
  let nextNotifications = state.notifications;

  if (actor === 'customer' && nextStatus === 'cancelled') {
    const heading = formatOrderHeading(
      existing.tableLabel,
      existing.seat,
      existing.guestName
    );
    notification = {
      id: `NTF-${nextNotificationNumber}`,
      kind: 'order_cancelled',
      orderId: existing.id,
      tableId: existing.tableId,
      tableLabel: existing.tableLabel,
      seat: existing.seat,
      guestName: existing.guestName,
      itemsSummary: formatItemsSummary(existing.items),
      totalInr: existing.totalInr,
      message: `Cancelled by guest · ${heading} · ${existing.id}`,
      createdAt: nowIso,
      seen: false,
    };
    nextNotificationNumber += 1;
    nextNotifications = [notification, ...state.notifications];
  } else if (nextStatus === 'ready') {
    const heading = formatOrderHeading(
      existing.tableLabel,
      existing.seat,
      existing.guestName
    );
    notification = {
      id: `NTF-${nextNotificationNumber}`,
      kind: 'order_ready',
      orderId: existing.id,
      tableId: existing.tableId,
      tableLabel: existing.tableLabel,
      seat: existing.seat,
      guestName: existing.guestName,
      itemsSummary: formatItemsSummary(existing.items),
      totalInr: existing.totalInr,
      message: `Ready to serve · ${heading} · ${existing.id}`,
      createdAt: nowIso,
      seen: false,
    };
    nextNotificationNumber += 1;
    nextNotifications = [notification, ...state.notifications];
  }

  let nextActiveTableIds = state.activeTableIds;
  let nextTableTokenNumber = state.counters.nextTableTokenNumber;
  let rotatedTableCodeId: string | null = null;

  // Rotate the table's unique ID once an order is completed (delivered/served)
  if (nextStatus === 'served') {
    const allocated = allocateNextTableId(state, existing.tableId);
    nextActiveTableIds = allocated.nextActiveTableIds;
    nextTableTokenNumber = allocated.nextTokenNumber;
    rotatedTableCodeId = allocated.nextTableCodeId;
  }

  const nextState: DiningState = {
    ...state,
    orders: state.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
    notifications: nextNotifications,
    counters: {
      ...state.counters,
      nextNotificationNumber,
      ...(nextTableTokenNumber !== undefined ? { nextTableTokenNumber } : {}),
    },
    ...(nextActiveTableIds ? { activeTableIds: nextActiveTableIds } : {}),
  };

  return {
    ok: true,
    state: nextState,
    value: { order: updatedOrder, notification, rotatedTableCodeId },
  };
}

export function closeTableSession(
  state: DiningState,
  tableId: string,
  now: Date
): EngineResult<{ session: TableSession }> {
  const openSession = getOpenSessionForTable(state, tableId);
  if (!openSession) {
    return { ok: false, error: 'This table has no open session.' };
  }

  const sessionOrders = state.orders.filter((o) => o.sessionId === openSession.id);
  const openOrders = sessionOrders.filter((o) => isOpenOrderStatus(o.status));
  if (openOrders.length > 0) {
    const count = openOrders.length;
    return {
      ok: false,
      error: `Cannot bill out while ${count} ${count === 1 ? 'order is' : 'orders are'} still open. Serve or cancel ${count === 1 ? 'it' : 'them'} first.`,
    };
  }

  const closedSession: TableSession = {
    ...openSession,
    closedAt: now.toISOString(),
  };

  const allocated = allocateNextTableId(state, tableId);

  return {
    ok: true,
    state: {
      ...state,
      sessions: state.sessions.map((s) =>
        s.id === openSession.id ? closedSession : s
      ),
      activeTableIds: allocated.nextActiveTableIds,
      counters: {
        ...state.counters,
        nextTableTokenNumber: allocated.nextTokenNumber,
      },
    },
    value: { session: closedSession },
  };
}

export function markNotificationSeen(
  state: DiningState,
  notificationId: string
): DiningState {
  return {
    ...state,
    notifications: state.notifications.map((n) =>
      n.id === notificationId ? { ...n, seen: true } : n
    ),
  };
}

export function markAllNotificationsSeen(state: DiningState): DiningState {
  return {
    ...state,
    notifications: state.notifications.map((n) =>
      n.seen ? n : { ...n, seen: true }
    ),
  };
}

export function countUnreadNotifications(state: DiningState): number {
  let count = 0;
  for (const n of state.notifications) {
    if (!n.seen) count += 1;
  }
  return count;
}

export function deriveTableState(
  state: DiningState,
  table: TableConfig
): DerivedTableState {
  const session = getOpenSessionForTable(state, table.id);
  const tableCodeId = getActiveTableId(state, table.id);
  if (!session) {
    return {
      table,
      tableCodeId,
      session: null,
      orders: [],
      openOrders: [],
      status: 'available',
      newOrderCount: 0,
      preparingOrderCount: 0,
      readyOrderCount: 0,
      servedOrderCount: 0,
      openOrderCount: 0,
      sessionTotalInr: 0,
      latestActiveOrder: null,
    };
  }

  const orders = state.orders
    .filter((o) => o.sessionId === session.id)
    .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

  let newOrderCount = 0;
  let preparingOrderCount = 0;
  let readyOrderCount = 0;
  let servedOrderCount = 0;
  let sessionTotalInr = 0;
  const openOrders: DiningOrder[] = [];

  for (const order of orders) {
    if (order.status !== 'cancelled') {
      sessionTotalInr += order.totalInr;
    }
    if (order.status === 'new') {
      newOrderCount += 1;
      openOrders.push(order);
    } else if (order.status === 'preparing') {
      preparingOrderCount += 1;
      openOrders.push(order);
    } else if (order.status === 'ready') {
      readyOrderCount += 1;
      openOrders.push(order);
    } else if (order.status === 'served') {
      servedOrderCount += 1;
    }
  }

  let status: TableVisualState = 'occupied';
  if (readyOrderCount > 0) {
    status = 'ready_to_serve';
  } else if (newOrderCount > 0 || preparingOrderCount > 0) {
    status = 'order_active';
  }

  const latestActiveOrder =
    openOrders.length > 0 ? openOrders[openOrders.length - 1] : null;

  return {
    table,
    tableCodeId,
    session,
    orders,
    openOrders,
    status,
    newOrderCount,
    preparingOrderCount,
    readyOrderCount,
    servedOrderCount,
    openOrderCount: openOrders.length,
    sessionTotalInr,
    latestActiveOrder,
  };
}

export function deriveAllTableStates(
  state: DiningState,
  tables: readonly TableConfig[] = TABLES
): DerivedTableState[] {
  return tables.map((table) => deriveTableState(state, table));
}

export function computeRoomKpis(
  state: DiningState,
  now: Date,
  tables: readonly TableConfig[] = TABLES
): RoomKpis {
  const tableStates = deriveAllTableStates(state, tables);
  const tablesOccupied = tableStates.filter((t) => t.session !== null).length;

  let activeOrders = 0;
  let ordersToday = 0;
  let revenueTodayInr = 0;
  let prepTotalMs = 0;
  let prepCount = 0;

  for (const order of state.orders) {
    if (isOpenOrderStatus(order.status)) {
      activeOrders += 1;
    }

    const createdDate = new Date(order.createdAt);
    if (!Number.isFinite(createdDate.getTime())) continue;
    if (!isSameLocalDay(createdDate, now)) continue;

    ordersToday += 1;

    if (order.status === 'served') {
      revenueTodayInr += order.totalInr;
    }

    const finishIso = order.readyAt ?? order.servedAt;
    if (finishIso) {
      const finishMs = Date.parse(finishIso);
      if (Number.isFinite(finishMs) && finishMs >= createdDate.getTime()) {
        prepTotalMs += finishMs - createdDate.getTime();
        prepCount += 1;
      }
    }
  }

  const avgPrepMinutes =
    prepCount > 0 ? Math.round((prepTotalMs / prepCount / 60_000) * 10) / 10 : null;

  return {
    activeOrders,
    tablesOccupied,
    tablesTotal: tables.length,
    ordersToday,
    revenueTodayInr,
    avgPrepMinutes,
  };
}

export function findOrderByIdAndTable(
  state: DiningState,
  orderId: string,
  tableId: string
): DiningOrder | null {
  const normalizedId = orderId.trim().toUpperCase();
  if (!normalizedId) return null;
  return (
    state.orders.find(
      (o) => o.id.toUpperCase() === normalizedId && o.tableId === tableId
    ) ?? null
  );
}

export function getDeviceOrdersForCurrentSession(
  state: DiningState,
  tableId: string,
  deviceOrderIds: readonly string[]
): DiningOrder[] {
  const session = getOpenSessionForTable(state, tableId);
  if (!session) return [];
  const idSet = new Set(deviceOrderIds);
  return state.orders
    .filter((o) => o.sessionId === session.id && idSet.has(o.id))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function formatTimeAgo(iso: string, now: Date): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'just now';
  const diffSec = Math.max(0, Math.floor((now.getTime() - ms) / 1000));
  if (diffSec < 45) return 'just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export function formatElapsedCompact(iso: string, now: Date): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '0m';
  const diffMin = Math.max(0, Math.floor((now.getTime() - ms) / 60_000));
  if (diffMin < 1) return '<1m';
  if (diffMin < 60) return `${diffMin}m`;
  const hr = Math.floor(diffMin / 60);
  const rem = diffMin % 60;
  return rem === 0 ? `${hr}h` : `${hr}h ${rem}m`;
}

export function formatClockTime(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getNextStaffStatus(status: OrderStatus): OrderStatus | null {
  switch (status) {
    case 'new':
      return 'preparing';
    case 'preparing':
      return 'ready';
    case 'ready':
      return 'served';
    default:
      return null;
  }
}

export function getStaffActionLabel(status: OrderStatus): string | null {
  switch (status) {
    case 'new':
      return 'Start preparing';
    case 'preparing':
      return 'Mark ready';
    case 'ready':
      return 'Mark served';
    default:
      return null;
  }
}
