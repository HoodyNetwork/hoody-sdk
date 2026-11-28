// Vitest: an account Stop tracking (the change may have gone through and no read can tell) asks before it frees
// anything: one press opens the kit's question, only its confirm frees the hold shown, and Cancel on the question
// leaves every hold and lock in place. The question is bound to the holds it was opened over: a Check again that ends
// while it is open, over a send that replaced the shown one, never makes its confirm free the replacement.
import { boot, signIn } from '@core/test/env';
// eslint-disable-next-line no-restricted-imports -- a router for a part rendered without its page (a link in it reads the location), not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterContextProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { CodeSheet } from './parts/CodeSheet';
import { EmailSheet } from './parts/EmailSheet';
import { EmailsSection } from './parts/EmailsSection';
import { NameSheet } from './parts/NameSheet';
import { PasswordSheet } from './parts/PasswordSheet';
import { ProfileSection } from './parts/ProfileSection';
import { SetupSheet } from './parts/SetupSheet';
import { TwoFactorSection } from './parts/TwoFactorSection';
import { locks } from './parts/locks';
import kitStates from '@kit/states/strings.en.json';
import strings from './strings.en.json';

type Row = { identity: unknown; hold: string };
type Name = 'codes' | 'start' | 'verify' | 'rename' | 'password' | 'email' | 'emailCancel' | 'support' | 'updates';
const NAMES: readonly Name[] = ['codes', 'start', 'verify', 'rename', 'password', 'email', 'emailCancel', 'support', 'updates'];
const fake = vi.hoisted(() => ({
  rows: {} as Record<string, Row[]>,
  pending: {} as Record<string, boolean>,
  // A read-back still out: it answers when the test says.
  reading: {} as Record<string, Promise<boolean>>,
  freed: [] as Array<[string, string[]]>,
  statusPending: false,
  profile: undefined as unknown,
}));
const unread = { isPending: false, isError: true, error: new Error('down'), data: undefined, refetch: async () => ({ isError: true, data: undefined }) };
const hook = (name: Name) => ({
  run: async () => ({ outcome: 'pending' as const }),
  running: false,
  get pending() {
    return fake.pending[name] ?? false;
  },
  holds: fake.rows[name] ?? [],
  readBack: () => fake.reading[name] ?? Promise.resolve(false),
  heldNow: () => [...(fake.rows[name] ?? [])],
  dismissRows: (rows: readonly Row[]) => {
    fake.freed.push([name, rows.map((r) => r.hold)]);
    return Promise.resolve(true);
  },
});
vi.mock('./data', async (orig) => {
  const data = await orig<typeof Data>();
  return {
    ...data,
    useProfile: () => (fake.profile ? { isPending: false, isError: false, error: null, data: fake.profile, refetch: async () => ({ isError: false, data: fake.profile }) } : { ...unread }),
    useRename: () => hook('rename'),
    useChangePassword: () => hook('password'),
    useEmailStart: () => hook('email'),
    useEmailCancel: () => hook('emailCancel'),
    useSupportMail: () => hook('support'),
    useUpdatesMail: () => hook('updates'),
    useTwoFactor: () => (fake.statusPending ? { isPending: true, isError: false, error: null, data: undefined, refetch: async () => ({ isError: true, data: undefined }) } : unread),
    useSetGate: () => ({ ...hook('codes'), pending: false }),
    useTurnOff: () => ({ ...hook('codes'), pending: false }),
    useNewCodes: () => hook('codes'),
    useStartSetup: () => hook('start'),
    useVerifySetup: () => hook('verify'),
  };
});
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};
const click = async (name: string) => {
  await act(async () => {
    fireEvent.click(await screen.findByRole('button', { name }));
    await flush();
  });
};
const hold = (op: 'codes' | 'setup' | 'off' | 'name' | 'password' | 'email' | 'emailCancel') => {
  locks.sent(op);
  locks.settle(op, true);
};

beforeEach(() => {
  boot();
  signIn();
  locks.clear();
  fake.rows = Object.fromEntries(NAMES.map((n) => [n, []]));
  fake.pending = {};
  fake.reading = {};
  fake.freed = [];
  fake.statusPending = false;
  fake.profile = undefined;
});

describe('Stop tracking asks first: one press frees nothing', () => {
  it('the two-step section: the press opens the question; only its confirm frees the shown hold', async () => {
    fake.rows.start = [{ identity: 'setup', hold: 's1' }];
    hold('setup');
    render(<TwoFactorSection onOpen={() => undefined} />);
    await click(strings['check.again']);
    await click(strings['check.startOver']);
    expect(fake.freed).toEqual([]);
    expect(locks.snapshot().get('setup')).toBe('pending');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await click(kitStates['outcome.pending.dismissConfirm']);
    expect(fake.freed).toEqual([['start', ['s1']]]);
    expect(locks.snapshot().get('setup')).toBeUndefined();
  });

  it('the set-up drawer: the press opens the question; Cancel on it frees nothing', async () => {
    fake.pending.verify = true;
    fake.rows.verify = [{ identity: 'verifySetup', hold: 'v1' }];
    fake.rows.start = [{ identity: 'setup', hold: 's1' }];
    hold('setup');
    render(<SetupSheet open onClose={() => undefined} onOn={() => undefined} />);
    await click(strings['check.again']);
    await click(strings['check.startOver']);
    expect(fake.freed).toEqual([]);
    const ask = screen.getByRole('alertdialog');
    await act(async () => {
      fireEvent.click(within(ask).getByRole('button', { name: /cancel/i }));
      await flush();
    });
    expect(fake.freed).toEqual([]);
    expect(locks.snapshot().get('setup')).toBe('pending');
    await click(strings['check.startOver']);
    await click(kitStates['outcome.pending.dismissConfirm']);
    expect(fake.freed).toEqual([['verify', ['v1']], ['start', ['s1']]]);
  });
});

/** A Check again whose read-back is still out; the returned function answers it (inconclusive). */
const readOut = (...names: Name[]) => {
  let answer!: (v: boolean) => void;
  const p = new Promise<boolean>((r) => {
    answer = r;
  });
  for (const n of names) fake.reading[n] = p;
  return () => answer(false);
};
const kitConfirm = () => screen.getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] });
const pageConfirm = () => within(screen.getByRole('alertdialog')).getByRole('button', { name: strings['check.startOver'] });

/**
 * The warning armed over `a1` (one inconclusive Check again). A second Check again is out when the question opens;
 * another tab then replaces the shown hold with `a2`, the check ends inconclusive (the warning is taken again over
 * `a2`) and the person's yes lands before the page drew that: it may free what the question was opened over, never the
 * replacement. Returns the holds freed.
 */
const router = createRouter({ routeTree: createRootRoute(), history: createMemoryHistory({ initialEntries: ['/account'] }) });
const routed = ({ children }: { children: ReactNode }) => <RouterContextProvider router={router}>{children}</RouterContextProvider>;
async function confirmAcrossRetake(names: Name[], el: ReactElement, confirm: () => HTMLElement): Promise<string[]> {
  for (const n of names) {
    fake.rows[n] = [{ identity: n, hold: `${n}-a1` }];
    fake.pending[n] = true;
  }
  render(el, { wrapper: routed });
  await click(strings['check.again']);
  const answer = readOut(...names);
  await click(strings['check.again']);
  await click(strings['check.startOver']);
  const yes = confirm();
  await act(async () => {
    for (const n of names) fake.rows[n] = [{ identity: n, hold: `${n}-a2` }];
    answer();
    await flush();
    fireEvent.click(yes);
    await flush();
  });
  await act(flush);
  return fake.freed.flatMap(([, h]) => h);
}

describe('the question frees the holds it was opened over, never what a Check again took after', () => {
  it('the name drawer', async () => {
    hold('name');
    const freed = await confirmAcrossRetake(['rename'], <NameSheet open onClose={() => undefined} onDone={() => undefined} />, kitConfirm);
    expect(freed).toEqual(['rename-a1']);
  });

  it('the password drawer', async () => {
    hold('password');
    const freed = await confirmAcrossRetake(['password'], <PasswordSheet open onClose={() => undefined} onChanged={() => undefined} onUnsure={() => undefined} />, kitConfirm);
    expect(freed).toEqual(['password-a1']);
  });

  it('the email drawer', async () => {
    hold('email');
    const freed = await confirmAcrossRetake(['email'], <EmailSheet open onClose={() => undefined} onSent={() => undefined} />, kitConfirm);
    expect(freed).toEqual(['email-a1']);
  });

  it('the code drawer', async () => {
    hold('off');
    const h = hook('codes');
    function Sheet() {
      return <CodeSheet resizeKey="test-startover-bound" open onClose={() => undefined} title="Off" lead="lead" confirm="Turn off" op="off" send={async () => ({ outcome: 'pending' as const })} readBack={h.readBack} holds={h.heldNow} dismiss={h.dismissRows} onDone={() => undefined} />;
    }
    const freed = await confirmAcrossRetake(['codes'], <Sheet />, kitConfirm);
    expect(freed).toEqual(['codes-a1']);
  });

  it('the set-up drawer', async () => {
    hold('setup');
    const freed = await confirmAcrossRetake(['verify', 'start'], <SetupSheet open onClose={() => undefined} onOn={() => undefined} />, kitConfirm);
    expect(freed).toEqual(['verify-a1', 'start-a1']);
  });

  it('the support mail switch', async () => {
    const freed = await confirmAcrossRetake(['support'], <EmailsSection />, pageConfirm);
    expect(freed).not.toContain('support-a2');
    expect(freed).toEqual(['support-a1']);
  });

  it('the product updates switch', async () => {
    const freed = await confirmAcrossRetake(['updates'], <EmailsSection />, pageConfirm);
    expect(freed).not.toContain('updates-a2');
    expect(freed).toEqual(['updates-a1']);
  });

  it('the waiting email change\'s cancel', async () => {
    hold('emailCancel');
    fake.profile = { id: 'u', username: 'ada', alias: 'Ada', email: 'a@b.co', emailVerified: true, hasPassword: true, pendingEmail: 'n@b.co', pendingUntil: '2026-12-01T00:00:00Z', undoUntil: null };
    const freed = await confirmAcrossRetake(['emailCancel'], <ProfileSection onRename={() => undefined} onEmail={() => undefined} onSay={() => undefined} />, pageConfirm);
    // The row's question confirms only while its snapshot is still the warning's: after the retake it frees nothing.
    expect(freed).not.toContain('emailCancel-a2');
    expect(freed).toEqual([]);
  });
});
