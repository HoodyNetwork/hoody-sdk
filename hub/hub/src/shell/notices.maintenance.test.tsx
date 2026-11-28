// The maintenance panel (Maintenance.tsx), first in CoreNotices: the Hoody API is under maintenance as its status read
// says (core/maintenance.ts). Its reason is plain text; Try again reads the status again; it covers the suspended
// screen and the offline banner, which come back as they were once the work is done.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fixtureWorld } from '@core';
import { setIdentity } from '@core/ctx';
import { resetMaintenanceForTests, setMaintenanceForTests } from '@core/maintenance';

const h = vi.hoisted(() => ({ check: vi.fn() }));
vi.mock('@core/shell', async (orig) => ({ ...(await orig<object>()), checkMaintenance: h.check }));

import { MaintenanceBoot } from './Maintenance';
import { CoreNotices, showBootPanel } from './notices';

const TITLE = 'Hoody is under maintenance';
const BODY = "You can't use the Hub right now. This page comes back by itself when the work is done.";

afterEach(() => {
  resetMaintenanceForTests();
  h.check.mockReset();
});

describe('the maintenance panel', () => {
  it('shows over a booted shell when the status turns ON, and goes away when it turns OFF', async () => {
    render(<CoreNotices />);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    act(() => { setMaintenanceForTests({ on: true }); });
    const panel = screen.getByRole('alertdialog', { name: TITLE });
    expect(panel).toHaveTextContent(BODY);
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus();
    act(() => { setMaintenanceForTests({ on: false }); });
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('a state set before CoreNotices mounts (the boot read) shows on mount', () => {
    setMaintenanceForTests({ on: true, reason: 'Upgrade' });
    render(<CoreNotices />);
    expect(screen.getByRole('alertdialog', { name: TITLE })).toHaveTextContent('Upgrade');
  });

  it('the boot screen alone (main.tsx, no shell) shows the same panel', () => {
    setMaintenanceForTests({ on: true });
    render(<MaintenanceBoot />);
    expect(screen.getByRole('alertdialog', { name: TITLE })).toHaveTextContent(BODY);
  });

  it('the reason is text only: markup shows literally, in its own dir="auto" paragraph', () => {
    const reason = '<img src=x onerror=alert(1)><b>bold</b>';
    setMaintenanceForTests({ on: true, reason });
    render(<CoreNotices />);
    const p = document.querySelector('[data-hub-maintenance-reason]');
    expect(p?.tagName).toBe('P');
    expect(p?.getAttribute('dir')).toBe('auto');
    expect(p?.textContent).toBe(reason);
    expect(p?.children.length).toBe(0);
    expect(document.querySelector('[data-hub-maintenance] img, [data-hub-maintenance] b')).toBeNull();
  });

  it('no reason: the default words only', () => {
    setMaintenanceForTests({ on: true, reason: null });
    render(<CoreNotices />);
    expect(document.querySelector('[data-hub-maintenance-reason]')).toBeNull();
    const texts = [...screen.getByRole('alertdialog').querySelectorAll('p')].map((p) => p.textContent);
    expect(texts).toEqual([BODY]);
  });

  it('wins over the suspended screen; the suspended screen is back once the work is done', () => {
    const a = fixtureWorld.account;
    act(() => { setIdentity({ id: a.id, username: a.username, email: a.email, banned: true }); });
    setMaintenanceForTests({ on: true });
    render(<CoreNotices />);
    expect(screen.getAllByRole('alertdialog').map((d) => d.hasAttribute('data-hub-maintenance'))).toEqual([true]);
    expect(screen.queryByText('Your account is suspended')).toBeNull();
    act(() => { setMaintenanceForTests({ on: false }); });
    expect(screen.getByRole('alertdialog', { name: 'Your account is suspended' })).toBeInTheDocument();
    act(() => { setIdentity({ id: a.id, username: a.username, email: a.email, banned: false }); });
  });

  it('wins over the offline banner', () => {
    showBootPanel({ state: 'offline' });
    setMaintenanceForTests({ on: true });
    render(<CoreNotices />);
    expect(screen.getByRole('alertdialog', { name: TITLE })).toBeInTheDocument();
    expect(screen.queryByRole('status')).toBeNull();
    act(() => { setMaintenanceForTests({ on: false }); });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('Try again reads the status again', async () => {
    setMaintenanceForTests({ on: true });
    render(<CoreNotices />);
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(h.check).toHaveBeenCalledTimes(1);
  });

  it('the panel itself never reloads the page on the lift (core-boot decides)', () => {
    const reload = vi.fn();
    const loc = window.location;
    Object.defineProperty(window, 'location', { configurable: true, value: { ...loc, reload } });
    try {
      setMaintenanceForTests({ on: true });
      render(<CoreNotices />);
      act(() => { setMaintenanceForTests({ on: false }); });
      expect(reload).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(window, 'location', { configurable: true, value: loc });
    }
  });
});
