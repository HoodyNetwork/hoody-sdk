// Vitest: the two-step warnings free what they were shown over, never what came after.
// - The section: a Check again that could not tell names the changes it read; a change that becomes pending while that
//   warning is open (new codes from the drawer or another tab) is not freed by its Start over, and a page lock that a
//   newer send of the same change replaced is not settled by it either.
// - The section: a change core still holds shows its banner while the status read is still out, and held new codes
//   mark the repeat risk, so the next new-codes send asks for the tick as after this tab's own unknown send.
// - The set-up drawer: both snapshots are taken at the press, so a Check again that re-arms while the first free is
//   being stored does not move what the press frees.
import { boot, signIn } from '@core/test/env';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { SetupSheet } from './parts/SetupSheet';
import { TwoFactorSection } from './parts/TwoFactorSection';
import { locks } from './parts/locks';
import kitStates from '@kit/states/strings.en.json';
import strings from './strings.en.json';

type Row = { identity: unknown; hold: string };
const fake = vi.hoisted(() => ({
  rows: { codes: [] as Row[], start: [] as Row[], verify: [] as Row[], gate: [] as Row[], off: [] as Row[] },
  pending: { codes: false, start: false, verify: false, gate: false, off: false },
  freed: [] as Array<[string, string[]]>,
  statusPending: false,
  // The read-backs that prove their change, and a status read that answers fresh.
  proves: new Set<string>(),
  statusOk: false,
  /** Runs while a Check again reads: another tab settles a change and starts it again. */
  during: null as null | (() => void),
  /** The dismissals core refuses (a hold already settled or replaced). */
  refuses: new Set<string>(),
  held: {} as Partial<Record<'codes' | 'start' | 'verify' | 'gate' | 'off', { p: Promise<boolean>; land: () => void }>>,
}));
const unread = { isPending: false, isError: true, error: new Error('down'), data: undefined, refetch: async () => ({ isError: true, data: undefined }) };
const hook = (name: 'codes' | 'start' | 'verify' | 'gate' | 'off') => ({
  run: async () => ({ outcome: 'pending' as const }),
  running: false,
  get pending() {
    return fake.pending[name];
  },
  readBack: async () => {
    fake.during?.();
    return fake.proves.has(name);
  },
  heldNow: () => [...fake.rows[name]],
  dismissRows: (rows: readonly Row[]) => {
    fake.freed.push([name, rows.map((r) => r.hold)]);
    return fake.held[name]?.p ?? Promise.resolve(!fake.refuses.has(name));
  },
});
vi.mock('./data', async (orig) => {
  const data = await orig<typeof Data>();
  return {
    ...data,
    useProfile: () => ({ ...unread }),
    useTwoFactor: () =>
      fake.statusPending
        ? { isPending: true, isError: false, error: null, data: undefined, refetch: async () => ({ isError: true, data: undefined }) }
        : { ...unread, refetch: async () => (fake.statusOk ? { isError: false, data: { enabled: false } } : { isError: true, data: undefined }) },
    useSetGate: () => hook('gate'),
    useTurnOff: () => hook('off'),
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
const hold = (op: 'codes' | 'setup' | 'gate') => {
  locks.sent(op);
  locks.settle(op, true);
};
const holdAnswer = (name: 'codes' | 'start' | 'verify') => {
  let land!: () => void;
  const p = new Promise<boolean>((r) => { land = () => r(true); });
  fake.held[name] = { p, land };
  return async () => { await act(async () => { land(); await flush(); }); };
};

beforeEach(() => {
  boot();
  signIn();
  locks.clear();
  fake.rows = { codes: [], start: [], verify: [], gate: [], off: [] };
  fake.pending = { codes: false, start: false, verify: false, gate: false, off: false };
  fake.freed = [];
  fake.statusPending = false;
  fake.proves = new Set();
  fake.statusOk = false;
  fake.during = null;
  fake.refuses = new Set();
  fake.held = {};
});

describe('the two-step section', () => {
  it('a Check again that proves one change and not another warns over the unproven one only: Start over frees its holds alone', async () => {
    fake.rows.start = [{ identity: 'setup', hold: 's1' }];
    fake.rows.codes = [{ identity: 'newCodes', hold: 'c1' }];
    hold('setup');
    hold('codes');
    // The set-up's read-backs prove it on a fresh status read; the new codes have no proof.
    fake.proves = new Set(['start', 'verify']);
    fake.statusOk = true;
    render(<TwoFactorSection onOpen={() => undefined} />);
    await click(strings['check.again']);
    expect(locks.snapshot().get('setup')).toBeUndefined();
    await click(strings['check.startOver']);
    await click(kitStates['outcome.pending.dismissConfirm']);
    expect(fake.freed).toEqual([['codes', ['c1']]]);
  });

  it('new codes that became pending while the set-up warning was open are not freed by its Start over', async () => {
    fake.rows.start = [{ identity: 'setup', hold: 's1' }];
    hold('setup');
    render(<TwoFactorSection onOpen={() => undefined} />);
    await click(strings['check.again']);
    expect(await screen.findByRole('button', { name: strings['check.startOver'] })).toBeInTheDocument();
    // New codes go out from the drawer while the warning stays open.
    act(() => {
      fake.rows.codes = [{ identity: 'newCodes', hold: 'c1' }];
      hold('codes');
    });
    await click(strings['check.startOver']);
    await click(kitStates['outcome.pending.dismissConfirm']);
    expect(fake.freed).toEqual([['start', ['s1']]]);
    expect(locks.snapshot().get('codes')).toBe('pending');
  });

  it('a page-only codes hold replaced by a newer send while the warning was open: Start over leaves the newer lock', async () => {
    // No core rows (a send that left only the page lock): the empty snapshot frees nothing in core.
    hold('codes');
    render(<TwoFactorSection onOpen={() => undefined} />);
    await click(strings['check.again']);
    expect(await screen.findByRole('button', { name: strings['check.startOver'] })).toBeInTheDocument();
    act(() => hold('codes'));
    await click(strings['check.startOver']);
    await click(kitStates['outcome.pending.dismissConfirm']);
    expect(locks.snapshot().get('codes')).toBe('pending');
    expect(screen.getByRole('button', { name: strings['check.startOver'] })).toBeInTheDocument();
  });

  it('codes held after a Check again that read only the gate: Start over frees the gate alone, the codes wait for their own Check again', async () => {
    fake.rows.gate = [{ identity: 'setGate', hold: 'g1' }];
    hold('gate');
    render(<TwoFactorSection onOpen={() => undefined} />);
    await click(strings['check.again']);
    act(() => {
      fake.rows.codes = [{ identity: 'newCodes', hold: 'c1' }];
      hold('codes');
    });
    await click(strings['check.startOver']);
    await click(kitStates['outcome.pending.dismissConfirm']);
    expect(fake.freed).toEqual([['gate', ['g1']]]);
    expect(locks.snapshot().get('gate')).toBeUndefined();
    expect(locks.snapshot().get('codes')).toBe('pending');
    expect(screen.queryByRole('button', { name: strings['check.startOver'] })).toBeNull();
    await click(strings['check.again']);
    expect(await screen.findByRole('button', { name: strings['check.startOver'] })).toBeInTheDocument();
  });

  it('a held last set-up step with its drawer closed: Start over frees that step, then the start', async () => {
    fake.pending.verify = true;
    fake.rows.verify = [{ identity: 'verifySetup', hold: 'v1' }];
    fake.rows.start = [{ identity: 'setup', hold: 's1' }];
    hold('setup');
    render(<TwoFactorSection onOpen={() => undefined} />);
    await click(strings['check.again']);
    await click(strings['check.startOver']);
    await click(kitStates['outcome.pending.dismissConfirm']);
    expect(fake.freed).toEqual([['verify', ['v1']], ['start', ['s1']]]);
    expect(locks.snapshot().get('setup')).toBeUndefined();
  });

  it('a change settled and started again while the Check again read is not offered to Stop tracking until a check reads it', async () => {
    fake.pending.gate = true;
    fake.rows.gate = [{ identity: 'setGate', hold: 'g1' }];
    fake.during = () => { fake.rows.gate = [{ identity: 'setGate', hold: 'g2' }]; };
    render(<TwoFactorSection onOpen={() => undefined} />);
    await click(strings['check.again']);
    expect(screen.queryByRole('button', { name: strings['check.startOver'] })).toBeNull();
    fake.during = null;
    await click(strings['check.again']);
    await click(strings['check.startOver']);
    await click(kitStates['outcome.pending.dismissConfirm']);
    expect(fake.freed).toEqual([['gate', ['g2']]]);
  });

  it('a refused Stop tracking says that nothing was stopped, until the next Check again', async () => {
    fake.pending.gate = true;
    fake.rows.gate = [{ identity: 'setGate', hold: 'g1' }];
    render(<TwoFactorSection onOpen={() => undefined} />);
    await click(strings['check.again']);
    fake.refuses = new Set(['gate']);
    await click(strings['check.startOver']);
    await click(kitStates['outcome.pending.dismissConfirm']);
    expect(await screen.findByText(strings['check.nothing'])).toBeInTheDocument();
    await click(strings['check.again']);
    expect(screen.queryByText(strings['check.nothing'])).toBeNull();
  });

  it('a change only core holds shows its banner while the status read is still out', async () => {
    fake.statusPending = true;
    fake.pending.codes = true;
    fake.rows.codes = [{ identity: 'newCodes', hold: 'c1' }];
    render(<TwoFactorSection onOpen={() => undefined} />);
    await act(flush);
    expect(screen.getByRole('button', { name: strings['check.again'] })).toBeInTheDocument();
  });

  it('new codes only core holds (a reload) mark the repeat risk: the next send asks for the tick', async () => {
    fake.pending.codes = true;
    render(<TwoFactorSection onOpen={() => undefined} />);
    await act(flush);
    expect(locks.maybeSnapshot().has('codes')).toBe(true);
  });
});

describe('the set-up drawer', () => {
  it('a Check again that re-arms while the verify free is being stored does not move the start hold the press frees', async () => {
    fake.pending.verify = true;
    fake.rows.verify = [{ identity: 'verifySetup', hold: 'v1' }];
    fake.rows.start = [{ identity: 'setup', hold: 's1' }];
    hold('setup');
    render(<SetupSheet open onClose={() => undefined} onOn={() => undefined} />);
    await click(strings['check.again']);
    const land = holdAnswer('verify');
    await click(strings['check.startOver']);
    await click(kitStates['outcome.pending.dismissConfirm']);
    // Meanwhile the start was replaced, and the person checks again (the warning re-arms over the replacement).
    fake.rows.start = [{ identity: 'setup', hold: 's2' }];
    await click(strings['check.again']);
    await land();
    expect(fake.freed).toEqual([['verify', ['v1']], ['start', ['s1']]]);
  });
});
