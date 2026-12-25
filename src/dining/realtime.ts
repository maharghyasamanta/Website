import { DINING_STORAGE_KEYS } from './config';
import type { DiningState } from './orders';
import { getSafeStorage, loadDiningState, saveDiningState } from './storage';

const CHANNEL_NAME = 'resutoran_v1_dining_sync';

export interface SyncMessage {
  type: 'state_updated';
  at: number;
  highlightTableId?: string;
  highlightSeat?: number | null;
  highlightAt?: number;
}

export interface DiningSyncAdapter {
  readState: () => DiningState;
  /**
   * Executes an atomic read-modify-write against the latest persisted state so
   * concurrent tabs never overwrite each other's orders or allocate duplicate IDs.
   */
  transact: <T>(
    updater: (latest: DiningState) => { commit: false; result: T } | { commit: true; state: DiningState; result: T; meta?: Omit<SyncMessage, 'type' | 'at'> }
  ) => T;
  subscribe: (onChange: (state: DiningState, message?: SyncMessage) => void) => () => void;
}

export function createLocalDiningSyncAdapter(
  storageOverride?: Storage | null
): DiningSyncAdapter {
  let channel: BroadcastChannel | null = null;
  try {
    if (typeof window !== 'undefined' && typeof window.BroadcastChannel === 'function') {
      channel = new window.BroadcastChannel(CHANNEL_NAME);
    }
  } catch {
    channel = null;
  }

  const listeners = new Set<(state: DiningState, message?: SyncMessage) => void>();

  const notifyLocal = (state: DiningState, message?: SyncMessage) => {
    listeners.forEach((cb) => cb(state, message));
  };

  const broadcast = (message: SyncMessage) => {
    try {
      channel?.postMessage(message);
    } catch {
      // BroadcastChannel unavailable; storage event fallback still fires in other tabs.
    }
  };

  const readState = () => loadDiningState(storageOverride ?? getSafeStorage());

  const transact: DiningSyncAdapter['transact'] = (updater) => {
    const storage = storageOverride ?? getSafeStorage();
    const latest = loadDiningState(storage);
    const outcome = updater(latest);
    if (outcome.commit) {
      saveDiningState(outcome.state, storage);
      const message: SyncMessage = {
        type: 'state_updated',
        at: Date.now(),
        ...outcome.meta,
      };
      notifyLocal(outcome.state, message);
      broadcast(message);
    }
    return outcome.result;
  };

  const subscribe: DiningSyncAdapter['subscribe'] = (onChange) => {
    listeners.add(onChange);

    const handleChannelMessage = (event: MessageEvent<SyncMessage>) => {
      if (!event.data || event.data.type !== 'state_updated') return;
      onChange(readState(), event.data);
    };

    const handleStorageEvent = (event: StorageEvent) => {
      if (event.key !== DINING_STORAGE_KEYS.DATA) return;
      onChange(readState(), { type: 'state_updated', at: Date.now() });
    };

    if (channel) {
      channel.addEventListener('message', handleChannelMessage);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', handleStorageEvent);
    }

    return () => {
      listeners.delete(onChange);
      if (channel) {
        channel.removeEventListener('message', handleChannelMessage);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', handleStorageEvent);
      }
    };
  };

  return {
    readState,
    transact,
    subscribe,
  };
}

let sharedAdapter: DiningSyncAdapter | null = null;

export function getDiningSyncAdapter(): DiningSyncAdapter {
  if (!sharedAdapter) {
    sharedAdapter = createLocalDiningSyncAdapter();
  }
  return sharedAdapter;
}
