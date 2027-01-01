import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { bindWebglContextListeners, resolveWebglFallbackSrc } from './webglFallback';

describe('webglFallback', () => {
  it('resolves static photo paths, overrides, and canvas fallbacks cleanly', () => {
    assert.equal(resolveWebglFallbackSrc('momos'), '/assets/aistudio/image_2f586e9b.png');
    assert.equal(
      resolveWebglFallbackSrc('biriyani', { biriyani: '/custom.jpg' }),
      '/custom.jpg'
    );
    assert.equal(
      resolveWebglFallbackSrc('classic', undefined, (id) => `data:img/${id}`),
      'data:img/classic'
    );
  });

  it('calls preventDefault on webglcontextlost and invokes callbacks with clean unsubscribe', () => {
    const handlers = new Map<string, Array<(e: Event) => void>>();
    const mockTarget = {
      addEventListener(type: string, fn: (e: Event) => void) {
        const list = handlers.get(type) ?? [];
        list.push(fn);
        handlers.set(type, list);
      },
      removeEventListener(type: string, fn: (e: Event) => void) {
        const list = handlers.get(type) ?? [];
        handlers.set(
          type,
          list.filter((item) => item !== fn)
        );
      },
    };

    let lostCount = 0;
    let restoredCount = 0;
    let prevented = false;

    const cleanup = bindWebglContextListeners(
      mockTarget,
      () => {
        lostCount += 1;
      },
      () => {
        restoredCount += 1;
      }
    );

    const fakeEvent = {
      preventDefault() {
        prevented = true;
      },
    } as unknown as Event;

    for (const fn of handlers.get('webglcontextlost') ?? []) fn(fakeEvent);
    for (const fn of handlers.get('webglcontextrestored') ?? []) fn(fakeEvent);

    assert.equal(prevented, true);
    assert.equal(lostCount, 1);
    assert.equal(restoredCount, 1);

    cleanup();
    assert.equal((handlers.get('webglcontextlost') ?? []).length, 0);
    assert.equal((handlers.get('webglcontextrestored') ?? []).length, 0);
  });
});
