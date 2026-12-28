import { lazy, type ComponentType } from 'react';

/**
 * Retries a dynamic ES module import on transient network or Vite dev-proxy fetch hiccups
 * before surfacing an error to React Error Boundaries.
 */
export async function importWithRetry<T>(
  loader: () => Promise<T>,
  retries: number = 2,
  delayMs: number = 220
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await loader();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, delayMs * (attempt + 1));
        });
      }
    }
  }
  throw lastError;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
  retries: number = 2,
  delayMs: number = 220
) {
  return lazy(() => importWithRetry(loader, retries, delayMs));
}
