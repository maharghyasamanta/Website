import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createEmptyDiningState,
  placeOrder,
  transitionOrderStatus,
  closeTableSession,
  markNotificationSeen,
  markAllNotificationsSeen,
  countUnreadNotifications,
  deriveTableState,
  computeRoomKpis,
  findOrderByIdAndTable,
  getDeviceOrdersForCurrentSession,
  validateGuestName,
  formatRupees,
  getActiveTableId,
  getDeliveredOrderHistory,
  getEffectivePrice,
  setMenuPriceOverride,
  resetMenuPriceOverride,
  validateMenuPrice,
  type DiningState,
} from './orders';
import { parseDiningStateJson } from './storage';
import { createLocalDiningSyncAdapter } from './realtime';
import { TABLES, DINING_STORAGE_KEYS } from './config';

function makeMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

const BASE_TIME = new Date('2026-12-25T12:00:00.000Z');
const afterSeconds = (sec: number) => new Date(BASE_TIME.getTime() + sec * 1000);
const afterMinutes = (min: number) => new Date(BASE_TIME.getTime() + min * 60 * 1000);

test('placeOrder creates a valid order, session, notification, and integer-rupee total', () => {
  const state = createEmptyDiningState();
  const res = placeOrder(
    state,
    {
      tableId: 'table-2',
      seat: 3,
      guestName: '  Ravi   Kumar  ',
      orderNote: '  Serve together  ',
      items: [
        { itemId: 'biriyani', qty: 2, note: '  less spicy ' },
        { itemId: 'blue', qty: 1 },
      ],
      deviceId: 'dev-1',
    },
    BASE_TIME
  );

  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.value.order.id, 'ORD-2001');
  assert.equal(res.value.session.id, 'SES-1001');
  assert.equal(res.value.notification.id, 'NTF-3001');
  assert.equal(res.value.order.guestName, 'Ravi Kumar');
  assert.equal(res.value.order.seat, 3);
  assert.equal(res.value.order.orderNote, 'Serve together');
  assert.equal(res.value.order.items[0].note, 'less spicy');
  assert.equal(res.value.order.totalUnits, 3);
  assert.equal(res.value.order.totalInr, 2 * 150 + 60);
  assert.equal(res.value.order.totalInr, 360);
  assert.ok(Number.isInteger(res.value.order.totalInr));
  assert.equal(res.value.notification.seen, false);
  assert.match(res.value.notification.message, /Table 2 · Seat 3 · Ravi Kumar/);
  assert.match(res.value.notification.message, /₹360/);
  assert.equal(formatRupees(12500), '₹12,500');
});

test('placeOrder rejects empty order, invalid quantities, unknown item, unknown table, and bad seat', () => {
  const state = createEmptyDiningState();

  const emptyRes = placeOrder(state, { tableId: 'table-1', items: [] }, BASE_TIME);
  assert.equal(emptyRes.ok, false);

  const qtyZero = placeOrder(
    state,
    { tableId: 'table-1', items: [{ itemId: 'classic', qty: 0 }] },
    BASE_TIME
  );
  assert.equal(qtyZero.ok, false);

  const qty21 = placeOrder(
    state,
    { tableId: 'table-1', items: [{ itemId: 'classic', qty: 21 }] },
    BASE_TIME
  );
  assert.equal(qty21.ok, false);

  const qtyDecimal = placeOrder(
    state,
    { tableId: 'table-1', items: [{ itemId: 'classic', qty: 1.5 }] },
    BASE_TIME
  );
  assert.equal(qtyDecimal.ok, false);

  const unknownItem = placeOrder(
    state,
    { tableId: 'table-1', items: [{ itemId: 'mystery-dish', qty: 1 }] },
    BASE_TIME
  );
  assert.equal(unknownItem.ok, false);

  const unknownTable = placeOrder(
    state,
    { tableId: 'table-99', items: [{ itemId: 'classic', qty: 1 }] },
    BASE_TIME
  );
  assert.equal(unknownTable.ok, false);

  const seatTooHigh = placeOrder(
    state,
    { tableId: 'table-1', seat: 3, items: [{ itemId: 'classic', qty: 1 }] },
    BASE_TIME
  );
  assert.equal(seatTooHigh.ok, false);

  const seatZero = placeOrder(
    state,
    { tableId: 'table-2', seat: 0, items: [{ itemId: 'classic', qty: 1 }] },
    BASE_TIME
  );
  assert.equal(seatZero.ok, false);

  const maxUnits = placeOrder(
    state,
    {
      tableId: 'table-2',
      items: [
        { itemId: 'classic', qty: 20 },
        { itemId: 'blue', qty: 6 },
      ],
    },
    BASE_TIME
  );
  assert.equal(maxUnits.ok, false);
});

test('price snapshot is unaffected by a later menu price change', () => {
  const mutableMenu = {
    biriyani: { id: 'biriyani' as const, name: 'Chicken Biriyani', price: 150 },
  };
  const res = placeOrder(
    createEmptyDiningState(),
    { tableId: 'table-2', items: [{ itemId: 'biriyani', qty: 2 }] },
    BASE_TIME,
    { menu: mutableMenu }
  );
  assert.equal(res.ok, true);
  if (!res.ok) return;

  // Mutate menu price later
  mutableMenu.biriyani.price = 999;

  assert.equal(res.value.order.items[0].unitPriceInr, 150);
  assert.equal(res.value.order.items[0].lineTotalInr, 300);
  assert.equal(res.value.order.totalInr, 300);
});

test('guest name validation handles empty, punctuation, digits, and 41 characters', () => {
  const emptyRes = validateGuestName('   ');
  assert.equal(emptyRes.ok, true);
  if (emptyRes.ok) assert.equal(emptyRes.value, 'Guest');

  const validRes = validateGuestName("  O'Brien-Jr.  ");
  assert.equal(validRes.ok, true);
  if (validRes.ok) assert.equal(validRes.value, "O'Brien-Jr.");

  const digitsRes = validateGuestName('Ravi2');
  assert.equal(digitsRes.ok, false);

  const tooLongRes = validateGuestName('A'.repeat(41));
  assert.equal(tooLongRes.ok, false);

  const exactly40 = validateGuestName('A'.repeat(40));
  assert.equal(exactly40.ok, true);
});

test('table sessions open on first order, share subsequent orders, block close when open, and reopen fresh after close', () => {
  let state = createEmptyDiningState();

  const o1 = placeOrder(
    state,
    { tableId: 'table-2', items: [{ itemId: 'classic', qty: 1 }], deviceId: 'dev-a' },
    BASE_TIME
  );
  assert.equal(o1.ok, true);
  if (!o1.ok) return;
  state = o1.state;

  const o2 = placeOrder(
    state,
    {
      tableId: 'table-2',
      items: [{ itemId: 'biriyani', qty: 1 }],
      deviceId: 'dev-a',
      lastDeviceOrderAt: o1.value.order.createdAt,
    },
    afterSeconds(30)
  );
  assert.equal(o2.ok, true);
  if (!o2.ok) return;
  state = o2.state;

  assert.equal(o1.value.session.id, o2.value.session.id);

  // Blocked while open
  const blockedClose = closeTableSession(state, 'table-2', afterMinutes(2));
  assert.equal(blockedClose.ok, false);

  // Move o1 to served and o2 to cancelled
  const s1 = transitionOrderStatus(state, o1.value.order.id, 'preparing', 'staff', afterMinutes(1));
  assert.equal(s1.ok, true);
  if (!s1.ok) return;
  const s2 = transitionOrderStatus(s1.state, o1.value.order.id, 'ready', 'staff', afterMinutes(4));
  assert.equal(s2.ok, true);
  if (!s2.ok) return;
  const s3 = transitionOrderStatus(s2.state, o1.value.order.id, 'served', 'staff', afterMinutes(6));
  assert.equal(s3.ok, true);
  if (!s3.ok) return;
  const c2 = transitionOrderStatus(s3.state, o2.value.order.id, 'cancelled', 'customer', afterMinutes(2));
  assert.equal(c2.ok, true);
  if (!c2.ok) return;
  state = c2.state;

  // Now close succeeds
  const closed = closeTableSession(state, 'table-2', afterMinutes(10));
  assert.equal(closed.ok, true);
  if (!closed.ok) return;
  state = closed.state;

  // Device's current session orders are empty after closing
  assert.equal(
    getDeviceOrdersForCurrentSession(state, 'table-2', [o1.value.order.id, o2.value.order.id]).length,
    0
  );

  // Next order opens a new session
  const o3 = placeOrder(
    state,
    { tableId: 'table-2', items: [{ itemId: 'coffee', qty: 1 }], deviceId: 'dev-a' },
    afterMinutes(15)
  );
  assert.equal(o3.ok, true);
  if (!o3.ok) return;
  assert.notEqual(o3.value.session.id, o1.value.session.id);
  assert.equal(o3.value.session.id, 'SES-1002');
});

test('enforces legal/illegal status transitions and guest cancel only while New', () => {
  const placed = placeOrder(
    createEmptyDiningState(),
    { tableId: 'table-1', items: [{ itemId: 'classic', qty: 1 }] },
    BASE_TIME
  );
  assert.equal(placed.ok, true);
  if (!placed.ok) return;
  const id = placed.value.order.id;

  // Illegal skips
  assert.equal(transitionOrderStatus(placed.state, id, 'ready', 'staff', afterMinutes(1)).ok, false);
  assert.equal(transitionOrderStatus(placed.state, id, 'served', 'staff', afterMinutes(1)).ok, false);

  // Guest can cancel while New
  const guestCancelOk = transitionOrderStatus(placed.state, id, 'cancelled', 'customer', afterMinutes(1));
  assert.equal(guestCancelOk.ok, true);
  if (!guestCancelOk.ok) return;
  assert.equal(guestCancelOk.value.notification?.kind, 'order_cancelled');

  // Cannot transition out of Cancelled
  assert.equal(transitionOrderStatus(guestCancelOk.state, id, 'preparing', 'staff', afterMinutes(2)).ok, false);

  // Staff prepares -> guest can no longer cancel
  const prep = transitionOrderStatus(placed.state, id, 'preparing', 'staff', afterMinutes(2));
  assert.equal(prep.ok, true);
  if (!prep.ok) return;
  assert.equal(transitionOrderStatus(prep.state, id, 'cancelled', 'customer', afterMinutes(3)).ok, false);

  // Staff can cancel from Preparing
  assert.equal(transitionOrderStatus(prep.state, id, 'cancelled', 'staff', afterMinutes(3)).ok, true);

  // Legal forward flow: Preparing -> Ready -> Served
  const ready = transitionOrderStatus(prep.state, id, 'ready', 'staff', afterMinutes(5));
  assert.equal(ready.ok, true);
  if (!ready.ok) return;
  assert.equal(ready.value.notification?.kind, 'order_ready');
  // Cannot go back to Preparing
  assert.equal(transitionOrderStatus(ready.state, id, 'preparing', 'staff', afterMinutes(6)).ok, false);
  // Staff cannot cancel once Ready
  assert.equal(transitionOrderStatus(ready.state, id, 'cancelled', 'staff', afterMinutes(6)).ok, false);

  const served = transitionOrderStatus(ready.state, id, 'served', 'staff', afterMinutes(8));
  assert.equal(served.ok, true);
  if (!served.ok) return;
  // Cannot go back from Served
  assert.equal(transitionOrderStatus(served.state, id, 'ready', 'staff', afterMinutes(9)).ok, false);
});

test('enforces MAX_NEW_ORDERS_PER_TABLE, per-device cooldown, and TABLE_CODE_REQUIRED flag', () => {
  let state = createEmptyDiningState();

  // Cooldown check
  const first = placeOrder(
    state,
    { tableId: 'table-3', items: [{ itemId: 'classic', qty: 1 }], deviceId: 'dev-c' },
    BASE_TIME
  );
  assert.equal(first.ok, true);
  if (!first.ok) return;
  state = first.state;

  const tooSoon = placeOrder(
    state,
    {
      tableId: 'table-3',
      items: [{ itemId: 'blue', qty: 1 }],
      deviceId: 'dev-c',
      lastDeviceOrderAt: first.value.order.createdAt,
    },
    afterSeconds(5)
  );
  assert.equal(tooSoon.ok, false);

  // Max 3 new orders per table
  const second = placeOrder(
    state,
    { tableId: 'table-3', items: [{ itemId: 'blue', qty: 1 }] },
    afterSeconds(20)
  );
  assert.equal(second.ok, true);
  if (!second.ok) return;
  const third = placeOrder(
    second.state,
    { tableId: 'table-3', items: [{ itemId: 'campa', qty: 1 }] },
    afterSeconds(40)
  );
  assert.equal(third.ok, true);
  if (!third.ok) return;
  const fourth = placeOrder(
    third.state,
    { tableId: 'table-3', items: [{ itemId: 'coffee', qty: 1 }] },
    afterSeconds(60)
  );
  assert.equal(fourth.ok, false);

  // Table code flag ON vs OFF
  const codeMissing = placeOrder(
    createEmptyDiningState(),
    { tableId: 'table-2', items: [{ itemId: 'classic', qty: 1 }] },
    BASE_TIME,
    { tableCodeRequired: true }
  );
  assert.equal(codeMissing.ok, false);

  const codeWrong = placeOrder(
    createEmptyDiningState(),
    { tableId: 'table-2', tableCode: '9999', items: [{ itemId: 'classic', qty: 1 }] },
    BASE_TIME,
    { tableCodeRequired: true }
  );
  assert.equal(codeWrong.ok, false);

  const codeRight = placeOrder(
    createEmptyDiningState(),
    { tableId: 'table-2', tableCode: '2222', items: [{ itemId: 'classic', qty: 1 }] },
    BASE_TIME,
    { tableCodeRequired: true }
  );
  assert.equal(codeRight.ok, true);

  const codeIgnoredWhenOff = placeOrder(
    createEmptyDiningState(),
    { tableId: 'table-2', tableCode: '0000', items: [{ itemId: 'classic', qty: 1 }] },
    BASE_TIME,
    { tableCodeRequired: false }
  );
  assert.equal(codeIgnoredWhenOff.ok, true);
});

test('derives table states, unread notifications, KPI revenue and average prep time accurately', () => {
  const table2 = TABLES.find((t) => t.id === 'table-2')!;
  let state: DiningState = createEmptyDiningState();

  assert.equal(deriveTableState(state, table2).status, 'available');

  const o1 = placeOrder(
    state,
    { tableId: 'table-2', items: [{ itemId: 'biriyani', qty: 2 }] },
    BASE_TIME
  );
  assert.equal(o1.ok, true);
  if (!o1.ok) return;
  state = o1.state;
  assert.equal(deriveTableState(state, table2).status, 'order_active');
  assert.equal(countUnreadNotifications(state), 1);

  const prep = transitionOrderStatus(state, o1.value.order.id, 'preparing', 'staff', afterMinutes(2));
  assert.equal(prep.ok, true);
  if (!prep.ok) return;
  state = prep.state;
  assert.equal(deriveTableState(state, table2).status, 'order_active');

  const ready = transitionOrderStatus(state, o1.value.order.id, 'ready', 'staff', afterMinutes(10));
  assert.equal(ready.ok, true);
  if (!ready.ok) return;
  state = ready.state;
  assert.equal(deriveTableState(state, table2).status, 'ready_to_serve');
  assert.equal(countUnreadNotifications(state), 2); // new_order + order_ready

  const served = transitionOrderStatus(state, o1.value.order.id, 'served', 'staff', afterMinutes(12));
  assert.equal(served.ok, true);
  if (!served.ok) return;
  state = served.state;
  assert.equal(deriveTableState(state, table2).status, 'occupied');

  // Mark one seen, then all seen
  state = markNotificationSeen(state, o1.value.notification.id);
  assert.equal(countUnreadNotifications(state), 1);
  state = markAllNotificationsSeen(state);
  assert.equal(countUnreadNotifications(state), 0);

  // KPI check
  const kpis = computeRoomKpis(state, afterMinutes(15));
  assert.equal(kpis.activeOrders, 0);
  assert.equal(kpis.tablesOccupied, 1);
  assert.equal(kpis.tablesTotal, 4);
  assert.equal(kpis.ordersToday, 1);
  assert.equal(kpis.revenueTodayInr, 300);
  assert.equal(kpis.avgPrepMinutes, 10);

  // Lookup by ID + table
  assert.equal(findOrderByIdAndTable(state, 'ord-2001', 'table-2')?.id, 'ORD-2001');
  assert.equal(findOrderByIdAndTable(state, 'ORD-2001', 'table-1'), null);
});

test('concurrent two-writer sync adapter allocates unique sequential IDs and storage handles corruption', () => {
  const sharedStorage = makeMemoryStorage();
  const writerA = createLocalDiningSyncAdapter(sharedStorage);
  const writerB = createLocalDiningSyncAdapter(sharedStorage);

  const idA = writerA.transact((latest) => {
    const res = placeOrder(
      latest,
      { tableId: 'table-1', items: [{ itemId: 'classic', qty: 1 }] },
      BASE_TIME
    );
    if (!res.ok) return { commit: false, result: '' };
    return { commit: true, state: res.state, result: res.value.order.id };
  });

  const idB = writerB.transact((latest) => {
    const res = placeOrder(
      latest,
      { tableId: 'table-2', items: [{ itemId: 'blue', qty: 1 }] },
      afterSeconds(1)
    );
    if (!res.ok) return { commit: false, result: '' };
    return { commit: true, state: res.state, result: res.value.order.id };
  });

  assert.equal(idA, 'ORD-2001');
  assert.equal(idB, 'ORD-2002');
  assert.notEqual(idA, idB);

  const raw = sharedStorage.getItem(DINING_STORAGE_KEYS.DATA);
  assert.equal(parseDiningStateJson(raw).orders.length, 2);

  // Corruption fallbacks
  assert.equal(parseDiningStateJson('{bad json').orders.length, 0);
  assert.equal(parseDiningStateJson(JSON.stringify({ version: 99 })).orders.length, 0);
  assert.equal(parseDiningStateJson(null).counters.nextOrderNumber, 2001);
});

test('tables have unique IDs and rotate to a new unique ID once an order is completed (served) or table closed', () => {
  let state = createEmptyDiningState();
  const initialIds = TABLES.map((t) => getActiveTableId(state, t.id));
  assert.equal(new Set(initialIds).size, TABLES.length);

  const t1InitialId = getActiveTableId(state, 'table-1');
  const t2InitialId = getActiveTableId(state, 'table-2');

  const placed = placeOrder(
    state,
    { tableId: 'table-1', items: [{ itemId: 'biriyani', qty: 1 }] },
    BASE_TIME
  );
  assert.equal(placed.ok, true);
  if (!placed.ok) return;
  state = placed.state;
  assert.equal(placed.value.order.tableCodeId, t1InitialId);

  const prep = transitionOrderStatus(state, placed.value.order.id, 'preparing', 'staff', afterMinutes(1));
  assert.equal(prep.ok, true);
  if (!prep.ok) return;
  state = prep.state;
  assert.equal(getActiveTableId(state, 'table-1'), t1InitialId);

  const ready = transitionOrderStatus(state, placed.value.order.id, 'ready', 'staff', afterMinutes(5));
  assert.equal(ready.ok, true);
  if (!ready.ok) return;
  state = ready.state;
  assert.equal(getActiveTableId(state, 'table-1'), t1InitialId);

  const served = transitionOrderStatus(state, placed.value.order.id, 'served', 'staff', afterMinutes(6));
  assert.equal(served.ok, true);
  if (!served.ok) return;
  state = served.state;

  const t1AfterServe = getActiveTableId(state, 'table-1');
  assert.notEqual(t1AfterServe, t1InitialId);
  assert.equal(served.value.rotatedTableCodeId, t1AfterServe);
  assert.equal(getActiveTableId(state, 'table-2'), t2InitialId);
  // Historical order retains the table ID used when placed
  assert.equal(served.value.order.tableCodeId, t1InitialId);

  // Closing the table rotates ID again
  const closed = closeTableSession(state, 'table-1', afterMinutes(8));
  assert.equal(closed.ok, true);
  if (!closed.ok) return;
  const t1AfterClose = getActiveTableId(closed.state, 'table-1');
  assert.notEqual(t1AfterClose, t1AfterServe);
  assert.notEqual(t1AfterClose, t1InitialId);
});

test('getDeliveredOrderHistory returns only served orders sorted newest-first with table ID and timestamp', () => {
  let state = createEmptyDiningState();

  const o1 = placeOrder(state, { tableId: 'table-1', items: [{ itemId: 'classic', qty: 1 }] }, BASE_TIME);
  assert.equal(o1.ok, true);
  if (!o1.ok) return;
  state = o1.state;

  const o2 = placeOrder(state, { tableId: 'table-2', items: [{ itemId: 'bengali', qty: 1 }] }, afterMinutes(1));
  assert.equal(o2.ok, true);
  if (!o2.ok) return;
  state = o2.state;

  // Serve o1 at +4m and o2 at +9m
  state = (transitionOrderStatus(state, o1.value.order.id, 'preparing', 'staff', afterMinutes(2)) as { ok: true; state: DiningState }).state;
  state = (transitionOrderStatus(state, o1.value.order.id, 'ready', 'staff', afterMinutes(3)) as { ok: true; state: DiningState }).state;
  state = (transitionOrderStatus(state, o1.value.order.id, 'served', 'staff', afterMinutes(4)) as { ok: true; state: DiningState }).state;

  state = (transitionOrderStatus(state, o2.value.order.id, 'preparing', 'staff', afterMinutes(5)) as { ok: true; state: DiningState }).state;
  state = (transitionOrderStatus(state, o2.value.order.id, 'ready', 'staff', afterMinutes(7)) as { ok: true; state: DiningState }).state;
  state = (transitionOrderStatus(state, o2.value.order.id, 'served', 'staff', afterMinutes(9)) as { ok: true; state: DiningState }).state;

  // Place a third open order (should not appear in delivered history)
  const o3 = placeOrder(state, { tableId: 'table-3', items: [{ itemId: 'blue', qty: 1 }] }, afterMinutes(10));
  assert.equal(o3.ok, true);
  if (!o3.ok) return;
  state = o3.state;

  const delivered = getDeliveredOrderHistory(state);
  assert.equal(delivered.length, 2);
  assert.equal(delivered[0].id, o2.value.order.id);
  assert.equal(delivered[1].id, o1.value.order.id);
  assert.equal(delivered[0].tableLabel, 'Table 2');
  assert.ok(delivered[0].servedAt);
  assert.ok(delivered[0].tableCodeId);
});

test('menu price overrides validate, persist, affect new orders, leave past snapshots intact, and reset cleanly', () => {
  assert.equal(validateMenuPrice(0).ok, false);
  assert.equal(validateMenuPrice(-5).ok, false);
  assert.equal(validateMenuPrice(12.5).ok, false);
  assert.equal(validateMenuPrice(10000).ok, false);
  assert.equal(validateMenuPrice('220').ok, true);

  let state = createEmptyDiningState();
  const initialOrder = placeOrder(state, { tableId: 'table-1', items: [{ itemId: 'biriyani', qty: 1 }] }, BASE_TIME);
  assert.equal(initialOrder.ok, true);
  if (!initialOrder.ok) return;
  state = initialOrder.state;
  assert.equal(initialOrder.value.order.totalInr, 150);

  const updated = setMenuPriceOverride(state, 'biriyani', '225');
  assert.equal(updated.ok, true);
  if (!updated.ok) return;
  state = updated.state;
  assert.equal(getEffectivePrice('biriyani', state.priceOverrides), 225);

  const parsed = parseDiningStateJson(JSON.stringify(state));
  assert.equal(parsed.priceOverrides?.biriyani, 225);
  assert.equal(parsed.activeTableIds?.['table-1'], state.activeTableIds?.['table-1']);

  const newOrder = placeOrder(state, { tableId: 'table-2', items: [{ itemId: 'biriyani', qty: 2 }] }, afterMinutes(2));
  assert.equal(newOrder.ok, true);
  if (!newOrder.ok) return;
  assert.equal(newOrder.value.order.totalInr, 450);
  // Previous order snapshot stays 150
  assert.equal(newOrder.state.orders[0].totalInr, 150);

  const reset = resetMenuPriceOverride(newOrder.state, 'biriyani');
  assert.equal(getEffectivePrice('biriyani', reset.priceOverrides), 150);
  assert.equal(reset.priceOverrides?.biriyani, undefined);
});

test('placeOrder preserves distinct spirit options per line and parseDiningStateJson stays backward-compatible with legacy payloads', () => {
  const res = placeOrder(
    createEmptyDiningState(),
    {
      tableId: 'table-2',
      items: [
        { itemId: 'spirit', qty: 1, options: { spirit: 'rum', iceCubes: 2 } },
        { itemId: 'spirit', qty: 2, options: { spirit: 'gin', iceCubes: 4 }, note: 'extra lime' },
      ],
    },
    BASE_TIME
  );
  assert.equal(res.ok, true);
  if (!res.ok) return;

  assert.equal(res.value.order.items.length, 2);
  assert.deepEqual(res.value.order.items[0].options, { spirit: 'rum', iceCubes: 2 });
  assert.deepEqual(res.value.order.items[1].options, { spirit: 'gin', iceCubes: 4 });
  assert.equal(res.value.order.totalInr, 180 * 3);
  assert.match(res.value.notification.itemsSummary, /Rum · Ice: 2 cubes/);
  assert.match(res.value.notification.itemsSummary, /Gin · Ice: 4 cubes/);

  // Round-trip through JSON
  const roundTripped = parseDiningStateJson(JSON.stringify(res.state));
  assert.equal(roundTripped.orders.length, 1);
  assert.deepEqual(roundTripped.orders[0].items[1].options, { spirit: 'gin', iceCubes: 4 });

  // Legacy payload missing `options` on snapshots parses cleanly
  const legacyRaw = JSON.stringify({
    ...res.state,
    orders: [
      {
        ...res.state.orders[0],
        items: [
          {
            itemId: 'biriyani',
            name: 'Chicken Biriyani',
            unitPriceInr: 150,
            qty: 1,
            lineTotalInr: 150,
            note: '',
          },
        ],
      },
    ],
  });
  const legacyParsed = parseDiningStateJson(legacyRaw);
  assert.equal(legacyParsed.orders.length, 1);
  assert.equal(legacyParsed.orders[0].items[0].options, undefined);
});


