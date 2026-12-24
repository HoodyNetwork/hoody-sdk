// The Start here card's rules (start.ts): a step is done only from a fact, the card shows only for a first day or an
// account known to have no Bot, it goes when all three are done, and hiding it (or First steps before it) holds.
import { describe, expect, it } from 'vitest';
import type { SetupKind } from '../data';
import { DEFAULT_PREFS, parsePrefs } from '../logic';
import { openCase, startFacts, startHidden, startSteps, withStartHidden, type StartInput } from './start';

const base: StartInput = { account: true, prefsRead: true, mode: 'ready', computers: 1, newcomer: true, opened: false, bot: false };
const states = (o: Partial<StartInput>) => {
  const f = startFacts({ ...base, ...o });
  return f && startSteps(f).map((s) => s.state);
};

describe('the steps', () => {
  it('the first one not done is next, the ones after it wait', () => {
    expect(states({ mode: 'setup', computers: 0, setup: 'heldClaim' })).toEqual(['now', 'later', 'later']);
    expect(states({})).toEqual(['done', 'now', 'later']);
    expect(states({ opened: true })).toEqual(['done', 'done', 'now']);
  });

  it('a Bot made before any computer was opened here is done; the computer stays next', () => {
    expect(states({ bot: true })).toEqual(['done', 'now', 'done']);
  });

  it('what is not known is not done: a Bot list that did not answer leaves the step open for a newcomer', () => {
    expect(states({ opened: true, bot: undefined })).toEqual(['done', 'done', 'now']);
  });
});

describe('when it shows', () => {
  it('goes when all three are done', () => {
    expect(states({ opened: true, bot: true })).toBeNull();
  });

  it('an account Home did not see from its first day: only while it is known to have no Bot', () => {
    expect(states({ newcomer: false })).toEqual(['done', 'now', 'later']);
    expect(states({ newcomer: false, bot: undefined })).toBeNull();
    expect(states({ newcomer: false, bot: true })).toBeNull();
  });

  it('a computer there for a while is not asked to be opened: the Bot step is next, and with a Bot there is no card', () => {
    for (const newcomer of [true, false]) {
      expect(states({ newcomer, settled: true }), String(newcomer)).toEqual(['done', 'now']);
      expect(states({ newcomer, settled: true, bot: true }), String(newcomer)).toBeNull();
      expect(states({ newcomer, settled: true, bot: undefined }), String(newcomer)).toBeNull();
      // Opened here: the step is a fact again, and is shown as done.
      expect(states({ newcomer, settled: true, opened: true }), String(newcomer)).toEqual(['done', 'done', 'now']);
    }
    expect(startSteps(startFacts({ ...base, settled: true })!).map((x) => x.id)).toEqual(['server', 'bot']);
    // No computer left: getting one is the step, however old the account is.
    expect(states({ mode: 'empty-realm', computers: 0, noComputer: 'claimed', settled: true })).toEqual(['done', 'now', 'later']);
  });

  it('never for a shared session, while the preferences open, or on a shared empty screen', () => {
    expect(states({ account: false })).toBeNull();
    expect(states({ prefsRead: false })).toBeNull();
    expect(states({ mode: 'shared-empty', computers: 0 })).toBeNull();
  });

  it('the setup screen: the states that wait for the first server, never an unread one or one that ended', () => {
    const at = (setup: SetupKind | undefined, more: Partial<StartInput> = {}) => states({ mode: 'setup', computers: 0, newcomer: false, bot: undefined, ...(setup ? { setup } : {}), ...more });
    for (const kind of ['provisioning', 'invite', 'waiting', 'capacity', 'review', 'held', 'heldClaim', 'paidSetup', 'checkRequired', 'checkPassed'] as const) expect(at(kind), kind).toEqual(['now', 'later', 'later']);
    for (const kind of ['unavailable', 'owned', 'paidReserved', 'replacing', 'reinstalled', 'expired'] as const) expect(at(kind), kind).toBeNull();
    expect(at('waiting', { setupUnknown: true })).toBeNull();
    expect(at(undefined)).toBeNull();
  });

  it('a claim that went through: the server is there, the computer is next', () => {
    expect(states({ mode: 'setup', computers: 0, setup: 'provisioning', coming: true })).toEqual(['done', 'now', 'later']);
  });

  it('no computer outside the setup screen: only with a server known to be claimed or free to claim', () => {
    expect(states({ mode: 'empty-realm', computers: 0, noComputer: 'claimed' })).toEqual(['done', 'now', 'later']);
    expect(states({ mode: 'empty-realm', computers: 0, noComputer: 'free' })).toEqual(['now', 'later', 'later']);
    // One realm without computers says nothing about the account.
    expect(states({ mode: 'empty-realm', computers: 0 })).toBeNull();
  });

  it('a claimed server being prepared: the server is there; one that is ready has its own screen', () => {
    expect(states({ mode: 'setup', computers: 0, setup: 'owned', preparing: true })).toEqual(['done', 'now', 'later']);
    expect(states({ mode: 'setup', computers: 0, setup: 'owned' })).toBeNull();
  });

  it('a declined review: only while an invite code can still help', () => {
    expect(states({ mode: 'setup', computers: 0, setup: 'reviewDenied' })).toEqual(['now', 'later', 'later']);
    expect(states({ mode: 'setup', computers: 0, setup: 'reviewDenied', inviteAllowed: false })).toBeNull();
  });

  it('every computer deleted since: one is to get again before a Bot can be made, and a first day that ended stays over', () => {
    expect(states({ mode: 'empty-realm', computers: 0, noComputer: 'claimed', opened: true })).toEqual(['done', 'now', 'later']);
    expect(states({ mode: 'empty-realm', computers: 0, noComputer: 'claimed', opened: true, bot: true })).toBeNull();
    expect(states({ mode: 'setup', computers: 0, setup: 'heldClaim', opened: true, bot: true })).toBeNull();
  });
});

describe('hiding it', () => {
  it("its own Hide and First steps' (the card before it), in both ways it could be hidden", () => {
    expect(startHidden(DEFAULT_PREFS)).toBe(false);
    expect(startHidden({ hidden: [], checklistHidden: true })).toBe(true);
    expect(startHidden({ hidden: ['home:steps'] })).toBe(true);
  });

  it('showing it again clears both, and keeps everything else the person arranged', () => {
    const was = { order: ['home:keys', 'home:steps'], hidden: ['home:steps', 'home:realms'], checklistHidden: true, onboarding: true };
    const now = withStartHidden(was, false);
    expect(startHidden(now)).toBe(false);
    expect(now).toEqual({ order: ['home:keys', 'home:steps'], hidden: ['home:realms'], onboarding: true });
    expect(startHidden(withStartHidden(now, true))).toBe(true);
  });

  it('the stored document keeps the opened computer and the Bot flag; a bad id is dropped', () => {
    const id = 'a'.repeat(24);
    expect(parsePrefs({ order: [], hidden: [], opened: id, botMade: true })).toMatchObject({ opened: id, botMade: true });
    expect(parsePrefs({ order: [], hidden: [], opened: 'atlas' }).opened).toBeUndefined();
  });
});

it('what step 2 says of each computer state', () => {
  expect([openCase('running'), openCase('starting'), openCase('stopped'), openCase('paused')]).toEqual(['running', 'starting', 'stopped', 'stopped']);
});
