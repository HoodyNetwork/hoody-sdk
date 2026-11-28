// LockNotices and maintenance: the lock host shows the maintenance words (title, body, the Hoody's reason as plain
// text) while the tab is locked, first; nothing while unlocked or when the status says the work is done.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as CoreShell from '@core/shell';
import { resetMaintenanceForTests, setMaintenanceForTests } from '@core/maintenance';

const eng = vi.hoisted(() => ({
  locked: false,
  listeners: new Set<() => void>(),
  setLocked(v: boolean) { this.locked = v; for (const l of [...this.listeners]) l(); },
}));
vi.mock('@core', () => ({ useCore: () => ({ identity: null }) }));
vi.mock('@core/shell', async (orig) => {
  const real = await orig<typeof CoreShell>();
  const { useSyncExternalStore } = await import('react');
  return {
    ...real,
    useLocked: () => useSyncExternalStore((l) => { eng.listeners.add(l); return () => { eng.listeners.delete(l); }; }, () => eng.locked),
  };
});

import { LockNotices, resetLockNoticesForTests, setLockBootPanel } from './LockNotices';

const TITLE = 'Hoody is under maintenance';
const BODY = "You can't use the Hub right now. This page comes back by itself when the work is done.";

beforeEach(() => {
  eng.locked = false;
  eng.listeners.clear();
  resetLockNoticesForTests();
  resetMaintenanceForTests();
});
afterEach(() => {
  cleanup();
  resetMaintenanceForTests();
});

describe('LockNotices: maintenance', () => {
  it('shows while locked, with the reason as plain text', () => {
    eng.locked = true;
    setMaintenanceForTests({ on: true, reason: '<b>Upgrade</b> until 14:00' });
    render(<LockNotices />);
    const n = document.querySelector('[data-hub-lock-notice="maintenance"]');
    expect(n).not.toBeNull();
    expect(n).toHaveTextContent(TITLE);
    expect(n).toHaveTextContent(BODY);
    // A <bdi>: the Hoody's own text, isolated (the same as dir="auto").
    const reason = n?.querySelector('[data-hub-maintenance-reason]');
    expect(reason?.tagName).toBe('BDI');
    expect(reason?.textContent).toBe('<b>Upgrade</b> until 14:00');
    expect(reason?.children.length).toBe(0);
  });

  it('hidden while unlocked', () => {
    setMaintenanceForTests({ on: true });
    render(<LockNotices />);
    expect(document.querySelector('[data-hub-lock-notice]')).toBeNull();
    act(() => { eng.setLocked(true); });
    expect(screen.getByText(TITLE)).toBeInTheDocument();
    act(() => { eng.setLocked(false); });
    expect(document.querySelector('[data-hub-lock-notice]')).toBeNull();
  });

  it('hidden when the status says OFF; no reason shows the default words only', () => {
    eng.locked = true;
    render(<LockNotices />);
    expect(document.querySelector('[data-hub-lock-notice]')).toBeNull();
    act(() => { setMaintenanceForTests({ on: true }); });
    const n = document.querySelector('[data-hub-lock-notice="maintenance"]');
    expect([...(n?.querySelectorAll('p') ?? [])].map((p) => p.textContent)).toEqual([TITLE, BODY]);
    expect(n?.querySelector('[data-hub-maintenance-reason]')).toBeNull();
    expect(n?.querySelector('button')).toBeNull();
    act(() => { setMaintenanceForTests({ on: false }); });
    expect(document.querySelector('[data-hub-lock-notice]')).toBeNull();
  });

  it('comes first: a purge-failed panel shows again once the work is done', () => {
    eng.locked = true;
    setLockBootPanel({ state: 'purge-failed' });
    setMaintenanceForTests({ on: true });
    render(<LockNotices />);
    expect(document.querySelector('[data-hub-lock-notice]')?.getAttribute('data-hub-lock-notice')).toBe('maintenance');
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    act(() => { setMaintenanceForTests({ on: false }); });
    expect(document.querySelector('[data-hub-lock-notice]')?.getAttribute('data-hub-lock-notice')).toBe('purge-failed');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
