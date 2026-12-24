// A Simple the theme reader refuses draws Full: the hook sits above the shell's own boundaries, so it never throws.
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { projectReadyTheme } from '@core/hubReadyTheme';
import type * as Read from '@kit/theme/v3/read';

const reads = vi.hoisted(() => ({ n: 0 }));
vi.mock('@kit/theme/v3/read', async (orig) => ({
  ...(await orig<typeof Read>()),
  readReadyMade: () => (reads.n++, { ok: false, code: 'text', path: '', skipped: [] }),
}));

import { recordReadyThemes, useDrawnReadyTheme, useReadyShellTheme } from './readyTheme';

const off = recordReadyThemes();
afterEach(off);

it('the shell gets no theme, and Simple is read once, not at every render', () => {
  const { result, rerender } = renderHook(() => ({ drawn: useDrawnReadyTheme(), theme: useReadyShellTheme() }));
  act(() => void projectReadyTheme('u1', { data: { hub_ready_theme: 'simple', hub_ready_theme_rev: 1 } }));
  rerender();
  expect(result.current).toEqual({ drawn: 'simple', theme: null });
  expect(reads.n).toBe(1);
});
