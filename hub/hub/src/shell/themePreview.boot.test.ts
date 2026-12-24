// app/main.tsx installs the theme preview at module load, before shared.js has loaded, where the core snapshot throws
// ("shared.js is not loaded"). The install must not read it (the Hub would never draw);
// the computer target is read only while a preview draws.
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as CoreShell from '@core/shell';

const core = vi.hoisted(() => ({ ready: false, reads: 0 }));
vi.mock('@core/shell', async (importOriginal) => {
  const real = await importOriginal<typeof CoreShell>();
  return {
    ...real,
    snapshot: () => {
      core.reads += 1;
      if (!core.ready) throw new Error('shared.js is not loaded (storedSession)');
      return real.snapshot();
    },
  };
});

const { installThemeApply } = await import('./themePreview');

let off: (() => void) | null = null;
afterEach(() => {
  off?.();
  off = null;
  core.ready = false;
  core.reads = 0;
});

describe('installing the theme preview at boot', () => {
  it('reads no core snapshot (shared.js not loaded yet): no throw', () => {
    expect(() => {
      off = installThemeApply();
    }).not.toThrow();
    expect(core.reads).toBe(0);
  });
});
