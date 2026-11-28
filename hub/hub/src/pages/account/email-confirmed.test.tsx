// Vitest: an email change whose start lost its answer, then confirmed by its link before the drawer was checked. The
// profile then shows the asked address as the verified one with nothing waiting: core's proof and the drawer's Check
// again both recognise it (one rule, emailStartSeen), the hold frees and the drawer closes saying the address changed.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch, settle, signIn, UID, type Call, type Reply } from '@core/test/env';
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page (a link in it reads the location), not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { emailStartProves, emailStartSeen, profileOf } from './data';
import { EmailSheet } from './parts/EmailSheet';
import { locks } from './parts/locks';
import strings from './strings.en.json';

const flush = async () => {
  for (let i = 0; i < 20; i++) await settle();
};
const ME = /\/users\/auth\/me(\?|$)/;
const world = { confirmed: false };
const handler = (c: Call): Reply => {
  if (c.method !== 'GET') return { status: 502, body: {} };
  if (ME.test(c.url)) {
    return world.confirmed
      ? { status: 200, body: { data: { id: UID, username: 'ada', alias: 'Ada', email: 'new@example.com', email_verified: true, has_password: true, pending_email: null, pending_email_expires_at: null, email_change_undo_until: '2026-12-01T00:00:00Z' } } }
      : { status: 200, body: { data: { id: UID, username: 'ada', alias: 'Ada', email: 'ada@example.com', email_verified: true, has_password: true, pending_email: null, pending_email_expires_at: null, email_change_undo_until: null } } };
  }
  return { status: 404, body: {} };
};
const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: ['/account'] }) });
const wrap = ({ children }: { children: ReactNode }) => (
  <RouterContextProvider router={router}>
    <CoreQueryProvider>{children}</CoreQueryProvider>
  </RouterContextProvider>
);
const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
    await flush();
  });
};

describe('an email change confirmed before Check again', () => {
  it('the proof rule: waiting on the asked address, or the asked address verified with nothing waiting', () => {
    const p = (x: Record<string, unknown>) => profileOf({ id: 'u', email: 'a@b.co', email_verified: true, pending_email: null, ...x });
    expect(emailStartSeen(p({ pending_email: 'N@b.co' }), 'n@b.co')).toBe('waiting');
    expect(emailStartSeen(p({ email: 'N@b.co' }), 'n@b.co')).toBe('confirmed');
    // Not verified, still waiting on another address, or fields left out: unknown.
    expect(emailStartSeen(p({ email: 'n@b.co', email_verified: false }), 'n@b.co')).toBeUndefined();
    expect(emailStartSeen(p({ email: 'n@b.co', pending_email: 'x@b.co' }), 'n@b.co')).toBeUndefined();
    expect(emailStartSeen(profileOf({ id: 'u', email: 'n@b.co', email_verified: true }), 'n@b.co')).toBeUndefined();
    expect(emailStartSeen(p({}), 'n@b.co')).toBeUndefined();
    expect(emailStartProves({ email: 'n@b.co', press: { from: 'a@b.co', waiting: null, until: null } }, [[p({ email: 'n@b.co' })]])).toBe('applied');
  });

  it('Check again frees the hold and closes the drawer saying the address changed', async () => {
    boot();
    signIn();
    queryClient.clear();
    locks.clear();
    world.confirmed = false;
    onFetch(handler);
    const onSent = vi.fn();
    const onClose = vi.fn();
    render(<EmailSheet open onClose={onClose} onSent={onSent} />, { wrapper: wrap });
    await act(flush);
    fireEvent.change(screen.getByLabelText(strings['e.new']), { target: { value: 'new@example.com' } });
    fireEvent.change(screen.getByLabelText(strings['e.password']), { target: { value: 'my-password-here' } });
    await press(strings['e.send']);
    expect(locks.snapshot().get('email')).toBe('pending');
    // The person opens the confirm link elsewhere.
    world.confirmed = true;
    await press(strings['check.again']);
    expect(onSent).toHaveBeenCalledWith('new@example.com', false, true);
    expect(onClose).toHaveBeenCalled();
    expect(locks.snapshot().get('email')).toBeUndefined();
  });
});
