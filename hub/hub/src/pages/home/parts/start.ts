// "Start here": the three steps of a new account, as facts. Pure.
//
// A step is done only from something Home read: a server is the account's (it has a computer, or the setup state says
// the claim went through), a computer was opened (core computerOpened.ts), a Bot exists (core useAnyBot, or one seen
// before). What is not known is never shown as done. "Not opened" only means "not known in this browser", so an account
// that has had a computer for a while (`settled`) is not asked to open it: the card leaves that step out. For it, and for
// an account Home did not see from its first day, the card shows only while the account is known to have no Bot.
import type { ComputerDisplayState } from '@core';
import type { SetupKind } from '../data';
import type { HomeMode, Prefs } from '../logic';

export type StartId = 'server' | 'computer' | 'bot';
/** done; now: the first step that is not; later: the ones after it. */
export type StartState = 'done' | 'now' | 'later';
export interface StartStep { id: StartId; state: StartState }

export interface StartFacts {
  /** The account has its server. */
  server: boolean;
  /** A computer was opened from this Hub (false: not that this browser knows); undefined: not asked, the step is left out. */
  opened: boolean | undefined;
  /** A Bot exists or existed; undefined: not known. */
  bot: boolean | undefined;
}

const ORDER: readonly StartId[] = ['server', 'computer', 'bot'];

export function startSteps(f: StartFacts): StartStep[] {
  const done: Record<StartId, boolean> = { server: f.server, computer: f.opened === true, bot: f.bot === true };
  const asked = f.opened === undefined ? ORDER.filter((id) => id !== 'computer') : ORDER;
  const now = asked.find((id) => !done[id]);
  return asked.map((id) => ({ id, state: done[id] ? 'done' : id === now ? 'now' : 'later' }));
}

/** The First steps card this one replaced, as a person's stored order or hidden list may still name it. */
export const OLD_STEPS_KEY = 'home:steps';

/** The person hid it: with its own Hide, or First steps before it in Customize. */
export const startHidden = (prefs: Pick<Prefs, 'hidden' | 'checklistHidden'>): boolean => prefs.checklistHidden === true || prefs.hidden.includes(OLD_STEPS_KEY);

/** Hides it or shows it again. Showing clears both ways it can be hidden. */
export function withStartHidden(prefs: Prefs, hidden: boolean): Prefs {
  const { checklistHidden: _was, ...rest } = prefs;
  return hidden ? { ...rest, checklistHidden: true } : { ...rest, hidden: prefs.hidden.filter((k) => k !== OLD_STEPS_KEY) };
}

/** The setup states of an account that waits for its first server or can claim it. The others (no free server for this
 *  account, a server already there, an ended or reinstalled one) are not a first day. */
const WAITS: ReadonlySet<SetupKind> = new Set<SetupKind>([
  'provisioning', 'stalled', 'invite', 'inviteFailed', 'waiting', 'capacity', 'review', 'reviewDenied', 'held', 'heldEnded', 'heldClaim', 'emailChange', 'paidSetup',
  'checkWaiting', 'checkRequired', 'checkAhead', 'checkPhone', 'checkPassed', 'checkReview',
]);

/** The ones of them that go on without the person: the step says "In progress" ("On the waiting list" while a server
 *  has yet to come free). The others wait for the person or for nothing, and the setup panel under the card says which. */
const MOVES: ReadonlySet<SetupKind> = new Set<SetupKind>(['provisioning', 'paidSetup', 'waiting', 'review', 'heldEnded', 'checkWaiting', 'checkPassed', 'checkReview']);
export const setupMoves = (setup: SetupKind): boolean => MOVES.has(setup);

export interface StartInput {
  account: boolean;
  /** Home's stored preferences are read (while they open, whether the person hid the card is not known). */
  prefsRead: boolean;
  mode: HomeMode;
  computers: number;
  /** Setup screen: the state shown, its claim already through (the computer is on its way), its latest read failed. */
  setup?: SetupKind;
  coming?: boolean;
  setupUnknown?: boolean;
  /** Setup screen, 'owned': the claimed server is being prepared. */
  preparing?: boolean;
  /** Setup screen, 'reviewDenied': false when no invite code helps either. */
  inviteAllowed?: boolean;
  /** No computer in the account, outside the setup screen: a free server can be claimed now, or the account has one. */
  noComputer?: 'free' | 'claimed';
  /** Home saw this account from its first day. */
  newcomer: boolean;
  /** A computer was opened from this Hub once, whichever it was (it may be deleted since). */
  opened: boolean;
  /** One of the shown computers was made more than a week ago: it may well have been opened where this browser did not see it. */
  settled?: boolean;
  bot: boolean | undefined;
}

/** The facts when the card has something to say, else null (the person's own Hide is not asked here). */
export function startFacts(o: StartInput): StartFacts | null {
  if (!o.account || !o.prefsRead || o.mode === 'shared-empty') return null;
  // Both were done once: the first day is over, also when every computer is gone since.
  if (o.opened && o.bot === true) return null;
  let server: boolean;
  let first = o.newcomer;
  if (o.mode === 'setup') {
    const preparing = o.setup === 'owned' && o.preparing === true;
    if (o.setupUnknown || !o.setup || !(preparing || WAITS.has(o.setup))) return null;
    if (o.setup === 'reviewDenied' && o.inviteAllowed === false) return null;
    server = preparing || o.coming === true;
    first = true;
  } else if (o.computers > 0) server = true;
  else {
    if (!o.noComputer) return null;
    server = o.noComputer === 'claimed';
    first = true;
  }
  if (!first && o.bot !== false) return null;
  if (o.settled && !o.opened && o.computers > 0) return o.bot === false ? { server, opened: undefined, bot: false } : null;
  // With no computer left there is none to open and none for a Bot to run on: the next step is to get one.
  return { server, opened: o.opened && o.computers > 0, bot: o.bot };
}

/** What step 2 says of the computer to open. */
export type OpenCase = 'running' | 'starting' | 'stopped' | 'down';
export function openCase(state: ComputerDisplayState): OpenCase {
  if (state === 'running' || state === 'starting') return state;
  return state === 'stopped' || state === 'paused' ? 'stopped' : 'down';
}
