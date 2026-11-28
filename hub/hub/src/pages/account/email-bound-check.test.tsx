// Vitest: the email drawer's and the waiting change's Check again judge the profile with the same bound rule as core's
// proof. The press is what a read answered at the submit showed (never an older cached profile), a read that left the
// email change fields out records "not known" (never "nothing waiting"), and a state that was there at the press proves
// nothing, also when core holds nothing any more (another tab stopped tracking it). With no press to judge by, the tab
// lock goes without saying the change was sent or cancelled.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch, settle, signIn, UID, type Call, type Reply } from '@core/test/env';
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page (a link in it reads the location), not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useEmailCancel, useEmailStart } from './data';
import { EmailSheet } from './parts/EmailSheet';
import { ProfileSection } from './parts/ProfileSection';
import { locks } from './parts/locks';
import strings from './strings.en.json';

const flush = async () => {
  for (let i = 0; i < 20; i++) await settle();
};
const ME = /\/users\/auth\/me(\?|$)/;
const LINK = '2026-12-01T00:00:00Z';
const NEW_LINK = '2026-12-02T00:00:00Z';
type Me = { email: string; pending?: string | null; until?: string | null; omit?: true };
const world: { me: Me } = { me: { email: 'ada@example.com', pending: null, until: null } };
const handler = (c: Call): Reply => {
  // Every write's answer is lost: its outcome is unknown.
  if (c.method !== 'GET') return { status: 502, body: {} };
  if (!ME.test(c.url)) return { status: 404, body: {} };
  const m = world.me;
  const fields = m.omit ? {} : { pending_email: m.pending ?? null, pending_email_expires_at: m.until ?? null, email_change_undo_until: null };
  return { status: 200, body: { data: { id: UID, username: 'ada', alias: 'Ada', email: m.email, email_verified: true, has_password: true, ...fields } } };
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

// Another tab's mounts of the two changes: they stop tracking core's hold while this tab's lock stays.
const other: { start?: ReturnType<typeof useEmailStart>; cancel?: ReturnType<typeof useEmailCancel> } = {};
function OtherTab() {
  other.start = useEmailStart();
  other.cancel = useEmailCancel();
  return null;
}
const stopTrackingElsewhere = async (which: 'start' | 'cancel') => {
  await act(async () => {
    const h = other[which]!;
    expect(await h.dismissRows(h.heldNow() as never)).toBe(true);
    await flush();
  });
};

const onSent = vi.fn();
const onSay = vi.fn();
const sheet = async () => {
  render(
    <>
      <OtherTab />
      <EmailSheet open onClose={() => undefined} onSent={onSent} />
    </>,
    { wrapper: wrap },
  );
  await act(flush);
};
const sendNew = async () => {
  fireEvent.change(screen.getByLabelText(strings['e.new']), { target: { value: 'new@example.com' } });
  fireEvent.change(screen.getByLabelText(strings['e.password']), { target: { value: 'my-password-here' } });
  await press(strings['e.send']);
  expect(locks.snapshot().get('email')).toBe('pending');
};

beforeEach(() => {
  boot();
  signIn();
  queryClient.clear();
  locks.clear();
  onSent.mockReset();
  onSay.mockReset();
  world.me = { email: 'ada@example.com', pending: null, until: null };
  onFetch(handler);
});

describe('the email drawer: Check again proves only this send', () => {
  it('with no press of its own (the tab lock alone), Check again lets the lock go and says nothing was sent', async () => {
    locks.sent('email');
    locks.settle('email', true);
    await sheet();
    await press(strings['check.again']);
    expect(locks.snapshot().get('email')).toBeUndefined();
    expect(onSent).not.toHaveBeenCalled();
  });

  it('a new link for the asked address after the send proves it', async () => {
    await sheet();
    await sendNew();
    world.me = { email: 'ada@example.com', pending: 'new@example.com', until: LINK };
    await press(strings['check.again']);
    expect(onSent).toHaveBeenCalledWith('new@example.com', false, false);
    expect(locks.snapshot().get('email')).toBeUndefined();
  });

  it('the press is read at the submit: a link another device asked after the drawer opened proves nothing', async () => {
    await sheet();
    // The drawer's profile said nothing was waiting; another device then asked the same address.
    world.me = { email: 'ada@example.com', pending: 'new@example.com', until: LINK };
    await sendNew();
    await press(strings['check.again']);
    expect(onSent).not.toHaveBeenCalled();
    expect(locks.snapshot().get('email')).toBe('pending');
  });

  it('a press whose read left the email change fields out proves nothing by a waiting link', async () => {
    world.me = { email: 'ada@example.com', omit: true };
    await sheet();
    await sendNew();
    world.me = { email: 'ada@example.com', pending: 'new@example.com', until: NEW_LINK };
    await press(strings['check.again']);
    expect(onSent).not.toHaveBeenCalled();
    expect(locks.snapshot().get('email')).toBe('pending');
  });

  it('a press whose read left the fields out is still proved by the confirm (the asked address is now the account\'s)', async () => {
    world.me = { email: 'ada@example.com', omit: true };
    await sheet();
    await sendNew();
    world.me = { email: 'new@example.com', pending: null, until: null };
    await press(strings['check.again']);
    expect(onSent).toHaveBeenCalledWith('new@example.com', false, true);
  });

  it('core holding nothing any more (stopped tracking in another tab) never makes a link that was there at the press "sent"', async () => {
    world.me = { email: 'ada@example.com', pending: 'new@example.com', until: LINK };
    await sheet();
    await sendNew();
    await stopTrackingElsewhere('start');
    await press(strings['check.again']);
    expect(onSent).not.toHaveBeenCalled();
    expect(locks.snapshot().get('email')).toBe('pending');
  });
});

describe('the waiting change: Check again proves only this cancel', () => {
  const row = async () => {
    world.me = { email: 'ada@example.com', pending: 'new@example.com', until: LINK };
    render(
      <>
        <OtherTab />
        <ProfileSection onRename={() => undefined} onEmail={() => undefined} onSay={onSay} />
      </>,
      { wrapper: wrap },
    );
    await act(flush);
    await press(strings['e.cancel']);
    expect(screen.getByText(strings['e.cancelUnknown'])).toBeInTheDocument();
  };

  it('nothing waiting under the address it was pressed under proves it', async () => {
    await row();
    world.me = { email: 'ada@example.com', pending: null, until: null };
    await press(strings['check.again']);
    expect(onSay).toHaveBeenCalledWith(strings['e.cancelled']);
  });

  it('the link opened meanwhile (the address changed) is no cancel, also when core holds nothing any more', async () => {
    await row();
    world.me = { email: 'new@example.com', pending: null, until: null };
    await stopTrackingElsewhere('cancel');
    await press(strings['check.again']);
    expect(onSay).not.toHaveBeenCalledWith(strings['e.cancelled']);
    expect(screen.getByText(strings['e.cancelUnknown'], { exact: false })).toBeInTheDocument();
  });
});
