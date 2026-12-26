// Vitest: an account drawer closed while one of its reads is still out. An email change let go of during the profile
// read before its send is never sent, and a Check again answered after its drawer was closed says what it found without
// closing the drawer opened since (the page has one `sheet` for them all: new backup codes may be on screen in it).
import { CoreQueryProvider, queryClient } from '@core';
import { boot, deferred, onFetch, settle, signIn, UID, type Call, type Reply } from '@core/test/env';
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page (a link in it reads the location), not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useProfile } from './data';
import { EmailSheet } from './parts/EmailSheet';
import { NameSheet } from './parts/NameSheet';
import { locks } from './parts/locks';
import overlayStrings from '@kit/overlays/strings.en.json';
import strings from './strings.en.json';

const flush = async () => {
  for (let i = 0; i < 20; i++) await settle();
};
const ME = /\/users\/auth\/me(\?|$)/;
// The profile the server holds, and a gate its reads wait for while one is set.
const world: { alias: string; pending: string | null; hold: Promise<void> | null } = { alias: 'Ada', pending: null, hold: null };
const writes: Call[] = [];
const handler = async (c: Call): Promise<Reply> => {
  if (c.method !== 'GET') {
    writes.push(c);
    // Every write's answer is lost: its outcome is unknown.
    return { status: 502, body: {} };
  }
  if (!ME.test(c.url)) return { status: 404, body: {} };
  if (world.hold) await world.hold;
  return {
    status: 200,
    body: {
      data: {
        id: UID, username: 'ada', alias: world.alias, email: 'ada@example.com', email_verified: true, has_password: true,
        pending_email: world.pending, pending_email_expires_at: world.pending ? '2026-12-01T00:00:00Z' : null, email_change_undo_until: null,
      },
    },
  };
};
const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: ['/account'] }) });
/** The page under the drawer: it reads the profile too, so a read goes on once the drawer is gone. */
function Page() {
  useProfile();
  return null;
}
const page = (sheet: ReactNode) => (
  <RouterContextProvider router={router}>
    <CoreQueryProvider>
      <Page />
      {sheet}
    </CoreQueryProvider>
  </RouterContextProvider>
);
const press = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
    await flush();
  });
};
const typeEmail = () => {
  fireEvent.change(screen.getByLabelText(strings['e.new']), { target: { value: 'new@example.com' } });
  fireEvent.change(screen.getByLabelText(strings['e.password']), { target: { value: 'my-password-here' } });
};

beforeEach(() => {
  boot();
  signIn();
  queryClient.clear();
  locks.clear();
  world.alias = 'Ada';
  world.pending = null;
  world.hold = null;
  writes.length = 0;
  onFetch(handler);
});

describe('the email drawer while it reads the profile before its send', () => {
  it('is busy from the press: Cancel waits, and a second press sends nothing more', async () => {
    render(page(<EmailSheet open onClose={() => undefined} onSent={() => undefined} />));
    await act(flush);
    typeEmail();
    const gate = deferred();
    world.hold = gate.p;
    await press(strings['e.send']);
    expect(writes).toEqual([]);
    expect(screen.getByRole('button', { name: overlayStrings.cancel })).toBeDisabled();
    await act(async () => {
      fireEvent.submit(document.getElementById('account-email-form')!);
      await flush();
    });
    world.hold = null;
    await act(async () => {
      gate.res();
      await flush();
    });
    // The control: left open, the change is sent, once.
    expect(writes).toHaveLength(1);
  });

  it('closed meanwhile: nothing is sent', async () => {
    const view = render(page(<EmailSheet open onClose={() => undefined} onSent={() => undefined} />));
    await act(flush);
    typeEmail();
    const gate = deferred();
    world.hold = gate.p;
    await press(strings['e.send']);
    view.rerender(page(null));
    world.hold = null;
    await act(async () => {
      gate.res();
      await flush();
    });
    expect(writes).toEqual([]);
    expect(locks.snapshot().get('email')).toBeUndefined();
  });
});

describe('a Check again answered after its drawer was closed', () => {
  const late = async (sheet: ReactNode, prove: () => void) => {
    const view = render(page(sheet));
    await act(flush);
    return {
      closeThenAnswer: async () => {
        prove();
        const gate = deferred();
        world.hold = gate.p;
        await press(strings['check.again']);
        view.rerender(page(null));
        world.hold = null;
        await act(async () => {
          gate.res();
          await flush();
        });
      },
    };
  };

  it('the name drawer says the name was saved and closes nothing', async () => {
    const onClose = vi.fn();
    const onDone = vi.fn();
    const d = await late(<NameSheet open onClose={onClose} onDone={onDone} />, () => {
      world.alias = 'Grace';
    });
    fireEvent.change(screen.getByRole('textbox', { name: strings['p.alias'] }), { target: { value: 'Grace' } });
    await press(strings['p.save']);
    expect(locks.snapshot().get('name')).toBe('pending');
    await d.closeThenAnswer();
    expect(onDone).toHaveBeenCalledWith('Ada', 'Grace');
    expect(onClose).not.toHaveBeenCalled();
    expect(locks.snapshot().get('name')).toBeUndefined();
  });

  it('the email drawer says the link was sent and closes nothing', async () => {
    const onClose = vi.fn();
    const onSent = vi.fn();
    const d = await late(<EmailSheet open onClose={onClose} onSent={onSent} />, () => {
      world.pending = 'new@example.com';
    });
    typeEmail();
    await press(strings['e.send']);
    expect(locks.snapshot().get('email')).toBe('pending');
    await d.closeThenAnswer();
    expect(onSent).toHaveBeenCalledWith('new@example.com', false, false);
    expect(onClose).not.toHaveBeenCalled();
    expect(locks.snapshot().get('email')).toBeUndefined();
  });
});
