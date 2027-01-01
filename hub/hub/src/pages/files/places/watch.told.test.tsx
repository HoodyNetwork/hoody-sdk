// drawn: how often the page is drawn for the answers of the round, and what it then holds, exist only in a drawn place
// watch.told.test.tsx: the quiet answers of the background round are drawn together, one that changes what waits at once.
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_UPLOADS, type Asked } from './places.pure';
import { GATHER_MS, useTold } from './watch';

const says = (id: string, o: Partial<Asked> = {}): Asked => ({ id, name: id, state: 'ready', places: [], stray: NO_UPLOADS, ...o });
const waits = (id: string, held: number) => says(id, { stray: { ...NO_UPLOADS, held } });
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
function start() {
  let drawn = 0;
  const { result, unmount } = renderHook(() => { drawn++; return useTold(); });
  const round = (a: Asked) => act(() => { result.current.tellRound(a); });
  return { round, unmount, told: () => result.current.told, tell: (a: Asked) => act(() => { result.current.tell(a); }), drawn: () => drawn };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('the answers of the round', () => {
  it('90 computers with nothing waiting, one every 400 ms: drawn a few times, and all are known in the end', async () => {
    const r = start(), before = r.drawn();
    for (let i = 0; i < 90; i++) { r.round(says('c' + i)); await pass(400); }
    await pass(GATHER_MS);
    expect(r.told().size).toBe(90);
    expect(r.drawn() - before).toBeLessThanOrEqual(Math.ceil((90 * 400) / GATHER_MS) + 1);
  });

  it('files that wait are shown at once, with what was gathered before; so is their end', async () => {
    const r = start();
    r.round(says('quiet'));
    expect(r.told().size).toBe(0);
    r.round(waits('cedar', 3));
    expect([...r.told().keys()]).toEqual(['quiet', 'cedar']);
    r.round(says('cedar'));
    expect(r.told().get('cedar')!.stray.held).toBe(0);
  });

  it('a computer that gives no answer does not hold the others back, and is known with them', async () => {
    const r = start();
    r.round(says('a'));
    r.round(says('silent', { state: 'failed' }));
    await pass(GATHER_MS);
    expect(r.told().get('a')!.state).toBe('ready');
    expect(r.told().get('silent')!.state).toBe('failed');
  });

  it('an answer that says what the last one said draws nothing; one that is only read again keeps the last one', async () => {
    const r = start();
    r.round(waits('cedar', 3));
    const before = r.drawn();
    r.round(waits('cedar', 3));
    r.round(says('cedar', { state: 'reading' }));
    await pass(GATHER_MS);
    expect(r.drawn()).toBe(before);
    expect(r.told().get('cedar')!.stray.held).toBe(3);
  });

  it('a computer the page shows is told at once, whatever it says', () => {
    const r = start();
    r.tell(says('atlas'));
    expect(r.told().has('atlas')).toBe(true);
  });

  it('a page that is left sets no timer behind', () => {
    const r = start();
    r.round(says('a'));
    r.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
