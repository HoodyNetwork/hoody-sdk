// Vitest: the Ask and Realms sections read both the pointer and the phone-width media queries on every render, so a
// pointer that changes while the Guide is open (a tablet that gets a mouse, a device toggle) re-renders them with the
// same hooks: the key hint appears without React throwing on a changed hook count.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@app/testing';
import { RealmsSection } from './parts/Sections';
import strings from './strings.en.json';

const table = strings as Record<string, string>;

/** A matchMedia whose `(pointer: coarse)` answer the test sets; every other query is false. */
function fakeMedia(coarse: boolean) {
  const lists = new Set<{ query: string; fire: () => void }>();
  const state = { coarse };
  vi.stubGlobal('matchMedia', (query: string) => {
    const handlers = new Set<() => void>();
    const entry = { query, fire: () => { for (const h of handlers) h(); } };
    lists.add(entry);
    return {
      get matches() { return query === '(pointer: coarse)' ? state.coarse : false; },
      media: query,
      addEventListener: (_: string, h: () => void) => handlers.add(h),
      removeEventListener: (_: string, h: () => void) => handlers.delete(h),
      addListener: (h: () => void) => handlers.add(h),
      removeListener: (h: () => void) => handlers.delete(h),
    };
  });
  return (next: boolean) => { state.coarse = next; for (const l of lists) if (l.query === '(pointer: coarse)') l.fire(); };
}

describe('Guide sections: a pointer change while open', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('Realms: a coarse pointer that becomes a mouse shows the key hint, with no hook-order error', () => {
    const setCoarse = fakeMedia(true);
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<RealmsSection facts={undefined} />);
    const hint = table['realms.hint']!.replace('{{keys}}', 'Alt R');
    expect(screen.queryByText(hint)).toBeNull();
    act(() => setCoarse(false));
    expect(screen.getByText(hint)).toBeTruthy();
    act(() => setCoarse(true));
    expect(screen.queryByText(hint)).toBeNull();
    expect(errors.mock.calls.map((c) => String(c[0])).filter((m) => /hooks/i.test(m))).toEqual([]);
    errors.mockRestore();
  });
});
