export type TableShape = 'round' | 'rect';

export interface TableConfig {
  id: string;
  label: string;
  area: string;
  seats: number;
  x: number;
  y: number;
  width: number;
  height: number;
  shape: TableShape;
  rotation: number;
  tableCode: string;
}

export interface RoomFixture {
  id: 'entrance' | 'kitchen';
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RoomLayoutConfig {
  viewBoxWidth: number;
  viewBoxHeight: number;
  fixtures: readonly RoomFixture[];
}

export const DINING_FLAGS = {
  /** Demo-grade PIN gate for Restaurant view (NOT real security). */
  STAFF_PIN_ENABLED: false,
  /** Demo-grade staff PIN used only when STAFF_PIN_ENABLED is true. */
  STAFF_PIN: '4821',
  /** When true, guests must enter the 4-digit tableCode shown on their table card. */
  TABLE_CODE_REQUIRED: false,
  /** Minimum seconds between consecutive orders from the same device. */
  ORDER_COOLDOWN_SECONDS: 15,
  /** Maximum simultaneous orders in "new" status allowed per table. */
  MAX_NEW_ORDERS_PER_TABLE: 3,
} as const;

export const ORDER_LIMITS = {
  MIN_ITEM_QTY: 1,
  MAX_ITEM_QTY: 20,
  MAX_TOTAL_UNITS: 25,
  MAX_ORDER_AMOUNT_INR: 25000,
  MAX_GUEST_NAME_LEN: 40,
  MAX_ITEM_NOTE_LEN: 120,
  MAX_ORDER_NOTE_LEN: 200,
} as const;

export const TABLES: readonly TableConfig[] = [
  {
    id: 'table-1',
    label: 'Table 1',
    area: 'Window',
    seats: 2,
    x: 165,
    y: 175,
    width: 112,
    height: 112,
    shape: 'round',
    rotation: 0,
    tableCode: '1111',
  },
  {
    id: 'table-2',
    label: 'Table 2',
    area: 'Family',
    seats: 4,
    x: 425,
    y: 180,
    width: 154,
    height: 98,
    shape: 'rect',
    rotation: 0,
    tableCode: '2222',
  },
  {
    id: 'table-3',
    label: 'Table 3',
    area: 'Banquet',
    seats: 6,
    x: 310,
    y: 365,
    width: 214,
    height: 102,
    shape: 'rect',
    rotation: 0,
    tableCode: '3333',
  },
  {
    id: 'table-4',
    label: 'Table 4',
    area: 'Terrace',
    seats: 4,
    x: 685,
    y: 265,
    width: 132,
    height: 132,
    shape: 'round',
    rotation: 0,
    tableCode: '4444',
  },
] as const;

export const ROOM_LAYOUT: RoomLayoutConfig = {
  viewBoxWidth: 840,
  viewBoxHeight: 490,
  fixtures: [
    {
      id: 'entrance',
      label: 'Entrance',
      x: 28,
      y: 416,
      width: 148,
      height: 46,
    },
    {
      id: 'kitchen',
      label: 'Kitchen Pass',
      x: 310,
      y: 24,
      width: 250,
      height: 48,
    },
  ],
};

export const DINING_STORAGE_KEYS = {
  DATA: 'resutoran_v1_dining_data',
  PREFS: 'resutoran_v1_dining_prefs',
  DEVICE: 'resutoran_v1_dining_device',
  STAFF_UNLOCKED: 'resutoran_v1_staff_unlocked',
} as const;

export const HIGHLIGHT_DURATION_MS = 10_000;
export const CLOCK_TICK_MS = 30_000;
