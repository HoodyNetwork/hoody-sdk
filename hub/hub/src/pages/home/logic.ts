// Pure functions of the home page (no React, no I/O): easy to unit-test.
import { computerBeingMade, computerSel, computerState, isRecord, type ComputerDisplayState, type ComputerState, type Target, type UnseenReport, type VersionFact } from '@core';
import type { PixelSignName } from '@kit';
import { logsLinkFor } from '@kit/pure';
import { seenOf, type Seen } from './away/visit';
import type { Overview, SetupKind } from './data';

/** Setup states poll for a new computer every POLL_MS, at most POLLS times, then say they stalled. */
export const POLL_MS = 5000;

/** The page key that opens Customize (registered in view.tsx, shown on the Shortcuts card). */
export const CUSTOMIZE_KEY = 'c';
export const POLLS = 36;

// ── Greeting and modes ───────────────────────────────────────────────────────────────────────

export type GreetingKey = 'greeting.morning' | 'greeting.afternoon' | 'greeting.evening';

export function greetingKey(hour: number): GreetingKey {
  if (hour >= 5 && hour < 12) return 'greeting.morning';
  if (hour >= 12 && hour < 18) return 'greeting.afternoon';
  return 'greeting.evening';
}

/**
 * The page title. A newcomer (setup, or the first-run view of the computer Home saw being made) is welcomed by name:
 * short enough for a phone, and Open names the computer. An expired account (its server ended or was reinstalled) is a
 * returning one and gets the ordinary greeting.
 */
export function titleOf(o: { mode: HomeMode | undefined; setup?: string; firstRun: boolean; userName?: string; computerName?: string; computerRunning?: boolean; hour: number }): { key: 'greeting.setupNamed' | 'greeting.setup' | 'ready.title' | 'greeting.named' | GreetingKey; params?: Record<string, string> } {
  const returning = o.setup === 'expired' || o.setup === 'reinstalled';
  const newcomer = (o.mode === 'setup' && !returning) || o.firstRun;
  if (newcomer && o.userName) return { key: 'greeting.setupNamed', params: { name: o.userName } };
  if (o.mode === 'setup' && !returning) return { key: 'greeting.setup' };
  // "is ready" only for a computer read as running: one still starting is never announced as ready.
  if (o.firstRun && o.computerName && o.computerRunning) return { key: 'ready.title', params: { name: o.computerName } };
  return o.userName ? { key: 'greeting.named', params: { name: o.userName } } : { key: greetingKey(o.hour) };
}

export type HomeMode = 'shared-empty' | 'setup' | 'empty-realm' | 'pick-one' | 'ready';

/** What the dashboard shows, from the computer list alone. */
export function homeMode(ov: Overview): HomeMode {
  if (ov.computers.length === 0) {
    // Page 1 of a longer account-wide list held none of this realm's rows: that is not "empty", so offer the chooser
    // (its link opens Computers, which pages).
    if (!ov.listWhole) return 'pick-one';
    if (ov.shared) return 'shared-empty';
    if (ov.accountEmpty) return 'setup';
    return 'empty-realm';
  }
  if (!ov.pickedId || !ov.computers.some((c) => c.id === ov.pickedId)) return 'pick-one';
  return 'ready';
}

/** Pick-one with nothing to pick: the list answer is not the whole list and the part read holds none of the shown
 *  realm's computers. Home then says so and leads to Computers (which reads every page); it offers no chooser and no
 *  card that would repeat "pick a computer". */
export function listedBeyond(ov: Pick<Overview, 'computers' | 'listWhole'>): boolean {
  return ov.computers.length === 0 && !ov.listWhole;
}

/** True while a provisioning setup should be read again. */
export function shouldPoll(kind: SetupKind | undefined, polls: number): boolean {
  return kind === 'provisioning' && polls < POLLS;
}

/** A provisioning setup that has used up its polls is shown as stalled. */
export function effectiveSetup(kind: SetupKind, polls: number): SetupKind {
  return kind === 'provisioning' && polls >= POLLS ? 'stalled' : kind;
}

// ── Welcome (onboarding): observed, dismissed, re-opened ──────────────────────────────────────

/** The setup states of a new account getting its first computer, a paid plan's being set up included (paidSetup). An
 *  expired trial is an old account. */
const FIRST_RUN: readonly SetupKind[] = ['provisioning', 'stalled', 'invite', 'inviteFailed', 'waiting', 'capacity', 'mailbox', 'review', 'reviewDenied', 'held', 'heldEnded', 'heldClaim',
  'checkWaiting', 'checkRequired', 'checkAhead', 'checkPhone', 'checkPassed', 'checkReview', 'checkRefused', 'paidSetup'];

/**
 * The account is being onboarded only when Home saw its initial setup (no computer yet, a first-run setup state as
 * the server answered it: never the 'provisioning' shown while the setup read is pending or failed).
 * Nothing is guessed from a computer's age: a new realm, a replaced computer or a return after sign-out are not a new
 * account. An account Home never saw in setup keeps the explicit "What is Hoody?" entry.
 */
export function observesOnboarding(o: { mode: HomeMode; setup: SetupKind | undefined; shared: boolean }): boolean {
  return !o.shared && o.mode === 'setup' && !!o.setup && FIRST_RUN.includes(o.setup);
}

/**
 * The Welcome panel (value line, Open, the tour) shows for an account session while onboarding and not hidden, or
 * while asked for (?intro=1). That includes setup: an account with no computer at all (setup is entered only on the
 * account-wide empty proof, Overview.accountEmpty) sees the panel map-only, without a card, under the
 * setup panel that keeps the state's own action.
 */
export function welcomeVisible(o: { account: boolean; mode: HomeMode; onboarding: boolean; introHidden: boolean; asked: boolean }): boolean {
  if (!o.account || o.mode === 'shared-empty') return false;
  return o.asked || (o.onboarding && !o.introHidden);
}

// ── Give a star (parts/StarOffer.tsx) ─────────────────────────────────────────────────────────

/** The setup states the star button shows in: the account waits for a free server and has nothing to do for it (waiting
 *  for its invitation, "on the list", or its check passed and "in line"). Not while something is asked of it (an invite
 *  code, the check), on hold or under review, not once its server is being made, never beside a refusal or a state that
 *  could not be read; a refusal of an action on this page is the setup panel's to know. */
const CALM: readonly SetupKind[] = ['checkWaiting', 'waiting', 'checkPassed'];

export function calmSetup(kind: SetupKind): boolean {
  return CALM.includes(kind);
}

/** A list status that says a computer is being made and has not run yet: one rule for every page (core computerBeingMade). */
export const beingMade = computerBeingMade;

/** A computer's state bucket as Home words it: one still being made is starting (as the Computers page and its card
 *  say), never one that "needs a look". */
export function homeState(status: unknown): ComputerState {
  return beingMade(status) ? 'starting' : computerState(status);
}

const CONTEXT_TONE = {
  running: 'ok',
  stopped: 'neutral',
  paused: 'neutral',
  failed: 'danger',
  starting: 'info',
  gone: 'neutral',
  reinstalled: 'neutral',
  attention: 'warn',
} as const satisfies Record<ComputerDisplayState, 'ok' | 'neutral' | 'info' | 'warn' | 'danger'>;

/** How the Welcome offers Open: the screen's primary on a ready Home, unless another control holds it (secondary:
 *  the Your computer card's Start or Resume, Customize with every card hidden); none without a shown computer
 *  (pick-one's chooser, an empty realm's Get a computer). */
export function welcomeOpenAction(o: { mode: HomeMode; computer?: { displayState: ComputerDisplayState }; emptyDashboard: boolean; startShown: boolean }): 'primary' | 'secondary' | 'none' {
  if (o.mode !== 'ready' || !o.computer) return 'none';
  return o.emptyDashboard || o.startShown ? 'secondary' : 'primary';
}

/** The Your computer card offers its own primary Start or Resume: the card is on the dashboard and the shown computer
 *  is stopped or paused (computers/widget.tsx draws the button for exactly those two). */
export function startShownFor(o: { widgetShown: boolean; computer?: { displayState: ComputerDisplayState } }): boolean {
  return o.widgetShown && (o.computer?.displayState === 'stopped' || o.computer?.displayState === 'paused');
}

/** The context line's (and the Welcome card's) word and dot for the shown computer's state: each display state has its
 *  own word and the Computers page's tone, so Home and the Your computer card say the same (Paused, Failed). */
export function contextState(state: ComputerDisplayState): { key: `context.${ComputerDisplayState}`; tone: (typeof CONTEXT_TONE)[ComputerDisplayState] } {
  return { key: `context.${state}`, tone: CONTEXT_TONE[state] };
}

/**
 * Home opens the tour by itself once, and only on what it read: an account session in the All-realms view whose whole
 * list is one computer still being made (a new account's first computer; never a first computer of a realm: a
 * single-realm view cannot prove the account has no other computer). "Once" is the stored flag `toured` in Home's
 * prefs, which sign-out purges: once per sign-in in this browser. Decided only once those prefs are read (`prefsRead`):
 * while the store opens they read as defaults, and the hand-over and the offer happen once.
 * Nothing is guessed from age; an account whose computer already runs keeps the explicit ways in (the Welcome's link,
 * the command menu). Seeing that first computer being made is also Home seeing the account onboarded: the Welcome
 * shows when the person comes back.
 */
export function opensTour(o: { prefsRead: boolean; shared: boolean; toured: boolean; firstMaking: boolean }): boolean {
  return o.prefsRead && !o.shared && !o.toured && o.firstMaking;
}

/**
 * An account Home never opened the tour for, whose one computer already runs on this load (it was ready before Home
 * could see it being made): no redirect, the Welcome shows once with the tour as its marked way in. Never for an
 * account that hid the Welcome: its Hide stands.
 */
export function offersTour(o: { prefsRead: boolean; shared: boolean; toured: boolean; introHidden: boolean; firstRunning: boolean }): boolean {
  return o.prefsRead && !o.shared && !o.toured && !o.introHidden && o.firstRunning;
}

/** The setup panel's teaching title: waiting only makes sense while provisioning runs. */
export function fitsTitleKey(kind: SetupKind): 'intro.setupTitle' | 'intro.title' {
  return kind === 'provisioning' ? 'intro.setupTitle' : 'intro.title';
}

// ── Needs you: only things Home has seen, never an all-clear ───────────────────────────────────

export type NeedKey = 'bots' | 'computers' | 'room' | 'changes' | 'more' | 'reports' | 'chats' | 'due' | 'due:also' | 'others' | 'version' | `who:${string}` | `notice:${string}` | `held:${string}`;

/** A Bot or a chat that waits for the person, by name. */
export interface Waiting {
  kind: 'bot' | 'chat';
  /** Its key; also the end of the line's own key. */
  id: string;
  /** A chat's computer: a copied computer has the chats of the first one under the same ids, and each is a line. */
  on?: string;
  /** '' = the chat has no title yet. */
  name: string;
  href: string;
  /** What it asks, in its own words, where the shell has them. */
  ask?: string;
  why: 'answer' | 'tasks' | 'limit' | 'people';
  /** It waits in another realm than the chosen one: that realm's name. */
  elsewhere?: string;
}

/** What the shell read of the account beside Bots and chats: a payment that is due, and the unread notices that need the person
 *  (each matter once). Absent = none, or not known. */
export interface AccountNeeds {
  due?: { text: string; href: string; also?: { text: string; href: string } };
  needNotices?: readonly { id: string; title: string; line: string; href: string; sign?: PixelSignName }[];
}

/** The Bots of every running computer that has answered, as the shell reads them for all pages; absent = not known. */
export interface ShellBots {
  menuBots?: readonly { key: string; name: string; waiting: boolean; running: boolean; ask: string; why: '' | Waiting['why'] }[];
}

/** A running computer that takes a new version with a restart. */
export interface NewVersion {
  readonly id: string;
  readonly name: string;
  readonly handle: string;
  readonly target: Target;
  readonly fact: VersionFact;
}

export interface NeedItem {
  key: NeedKey;
  count: number;
  /** The computers of the line 'version'; with one, `name` is its name. */
  versions?: readonly NewVersion[];
  /** Servers whose disk is almost full or full ('room'); with one, `name` is the server's and `handle` a computer's on it. */
  room?: 'low' | 'full';
  /** The one computer's name when exactly one needs a look. */
  name?: string;
  /** The computer's link handle when exactly one needs a look. */
  handle?: string;
  /** A held change's line: what it is and where it is checked ('held:' items, and 'more' for the first one not shown). */
  held?: HeldLine;
  /** A line whose words and way are its page's own (a payment, a notice). */
  own?: { text: string; note?: string; href: string; sign?: PixelSignName };
  /** The Bot or chat of a 'who:' line. */
  who?: Waiting;
  /** realm: counted in the shown realm; account: the whole account in this browser; none: the line says all of it. */
  scope: 'realm' | 'account' | 'none';
  /** The Bots whose last scheduled run nobody has looked at yet ('reports'), failed ones first. */
  reports?: readonly UnseenReport[];
  chats?: readonly string[];
  /** A warning: "needs a look" covers unknown statuses too, so it is never the red of a known failure. `info`: only news, nothing
   *  that waits for the person (reports, none of them of a failed run). */
  tone: 'warn' | 'info';
}

/** One held change (sent, outcome not known) as Home names it: a script save, a change of a known page, another Scripts
 *  change (`look`: no page lists it to check, so it says where to look and gets no Check), or one whose page is not known.
 *  `href` is where its sender page checks it (null: no page to send the person to). */
export interface HeldLine {
  id: string;
  kind: 'script' | 'page' | 'look' | 'unknown';
  /** The script's path inside its folder (kind 'script'). */
  path?: string;
  /** The computer's name, from Home's own computers list (never an id); absent when the list does not hold it. */
  computer?: string;
  /** The sender page's id (kind 'page' and 'look'). */
  page?: string;
  href: string | null;
}

/** One unresolved change as Home reads it (core changesOverview, or an attempt hold mapped to the same facts). */
export interface UnresolvedInput {
  /** Opaque and stable for this one send (core's ChangeOverview.ref, or an attempt's own): the line's id and list key, so a
   *  line never takes over another hold's key when one before it resolves. */
  ref: string;
  base: string | null;
  page: string | null;
  identity: unknown;
  target: unknown;
  at: number;
  /** Sent, its outcome not known; false: its send is out now. */
  held: boolean;
}

/** The scripts write definition's base (scripts data.ts `write`, a coreSource change): its identity is { path, opId }. */
export const SCRIPT_WRITE_BASE = 's:scripts:write';
/** How many held lines the strip shows; the rest are one "more" line. */
export const HELD_SHOWN = 3;

// core's ChangeTarget names the computer `container` (the store writes it as `computer`; core reads it back as `container`).
const computerIdOf = (target: unknown): string | null => {
  const c = target && typeof target === 'object' ? (target as { container?: unknown }).container : null;
  const id = c && typeof c === 'object' ? (c as { id?: unknown }).id : null;
  return typeof id === 'string' && id ? id : null;
};
/** The computer a held change is about: the one its identity names (a page with a list of computers changes any of them: KVM, an SSH
 *  key), else the top bar's at the send, which core records on every change. */
const computerOfChange = (u: UnresolvedInput): string | null => {
  const named = u.identity && typeof u.identity === 'object' ? (u.identity as { computer?: unknown }).computer : null;
  return typeof named === 'string' && named ? named : computerIdOf(u.target);
};

/** The one change of the Keys page that belongs to a computer (keys/data.ts sshSetM); its other ones are the account's. */
const SSH_KEY_BASE = 'lock:computer.ssh_key';

/** The pages that show the top bar's computer and take another one from their link (shell/LinkedComputer.tsx): a held change's Check
 *  names its computer there, or the page would show, and act on, whichever computer the top bar has by then. Logs is one too: its
 *  address comes from its own helper (logsLinkFor, in heldLine). */
const NAMED_PAGES: Readonly<Record<string, (sel: string) => string>> = {
  schedules: (sel) => `/schedules?computer=${sel}`,
  scripts: (sel) => `/scripts?computer=${sel}`,
  programs: (sel) => `/programs?computer=${sel}`,
  tunnels: (sel) => `/tunnels?computer=${sel}`,
  vms: (sel) => `/vms?computer=${sel}`,
};

/**
 * Names one held change. A script save names its path and computer and links to that script on Scripts (scriptHref:
 * scripts links.script; null when it can't select it, then the Scripts page itself). Any other Scripts change (a template
 * deploy, a restore, comments, env, tests, a delete, a run) is a `look` line with no link: /scripts lists only held script
 * saves (HeldWrites), so a Check there would find nothing to check. A script save that names no path
 * links to /scripts, which lists it with its Stop tracking. Another page's change links to that page (its Check lives
 * there). A change whose page is not known gets no link. The computer's name comes only from
 * `computers` (Home's list, by id); an id is never shown. `n` tells apart two changes of one base sent at the same time
 * (0 for the first), so a line keeps its key while the ones before it resolve.
 */
export function heldLine(
  u: UnresolvedInput,
  computers: readonly { id: string; name: string; handle: string }[],
  scriptHref: (handle: string, rootRel: string) => string | null,
): HeldLine {
  const id = u.ref;
  const cid = computerOfChange(u);
  const comp = cid ? computers.find((c) => c.id === cid) : undefined;
  const named = comp ? { computer: comp.name } : {};
  // How the link names it. One Home does not list (past its first page) goes by the end of its id alone, as the pages read it.
  const at = cid ? (comp?.handle ?? computerSel({ id: cid, name: 'computer' })) : null;
  const sel = at ? encodeURIComponent(at) : null;
  const ident = u.identity && typeof u.identity === 'object' ? (u.identity as { path?: unknown }) : {};
  if (u.base === SCRIPT_WRITE_BASE && typeof ident.path === 'string') {
    // Shown as the Scripts list names it: inside its folder (`default/1/a/b.ts` → `a/b.ts`).
    const path = ident.path.replace(/^default\/[1-9][0-9]{0,3}\//, '') || ident.path;
    return { id, kind: 'script', path, ...named, href: (comp ? scriptHref(comp.handle, ident.path) : null) ?? (sel ? `/scripts?computer=${sel}` : '/scripts') };
  }
  if (u.page === 'scripts' && u.base !== SCRIPT_WRITE_BASE) return { id, kind: 'look', page: u.page, ...named, href: null };
  // The AI page shows the top bar's computer and takes none from its address: no Check, the sentence names the computer.
  if (u.page === 'ai' && sel) return { id, kind: 'page', page: u.page, ...named, href: null };
  if (u.page === 'keys' && u.base === SSH_KEY_BASE && sel) return { id, kind: 'page', page: u.page, ...named, href: `/keys/ssh?computer=${sel}` };
  if (u.page === 'logs' && at) return { id, kind: 'page', page: u.page, ...named, href: logsLinkFor({ computer: at }) };
  if (u.page) return { id, kind: 'page', page: u.page, ...named, href: (sel ? NAMED_PAGES[u.page]?.(sel) : null) ?? '/' + u.page };
  return { id, kind: 'unknown', href: null };
}

/** The Scripts sends that only ask the computer something and change nothing (scripts/data.ts, `proves: NOTHING_CHANGED`):
 *  the code check, the address lookup, the three comments checks and the op settle. A held one is a question whose answer
 *  was lost, never a change, and core frees it at its next read-back, so Home names no line for it, held or being sent
 *  (a false "a change was made" is worse than a list to keep). needs.held.test.tsx pins this list to
 *  data.ts, so a new question there cannot drift. */
export const SCRIPT_QUESTION_BASES: ReadonlySet<string> = new Set([
  's:scripts:validate',
  's:scripts:resolve',
  's:scripts:commentsCheck',
  's:scripts:commentsParse',
  's:scripts:commentsPrint',
  's:scripts:settle',
]);

/** Home's held lines (oldest first, as `rows`) and how many sends are out now, read-only questions left out. */
export function unresolvedLines(
  rows: readonly UnresolvedInput[],
  computers: readonly { id: string; name: string; handle: string }[],
  scriptHref: (handle: string, rootRel: string) => string | null,
): { held: HeldLine[]; sending: number } {
  const changes = rows.filter((r) => r.base === null || !SCRIPT_QUESTION_BASES.has(r.base));
  const held = changes.filter((r) => r.held).map((r) => heldLine(r, computers, scriptHref));
  return { held, sending: changes.length - held.length };
}

/**
 * Where focus goes when the focused item `gone` leaves the list: the first surviving item after it in the old order,
 * else the nearest surviving one before it, else none.
 */
export function survivorAfter(oldOrder: readonly string[], gone: string, now: readonly string[]): string | undefined {
  const at = oldOrder.indexOf(gone);
  const alive = (k: string) => now.includes(k);
  return oldOrder.slice(at + 1).find(alive) ?? [...oldOrder.slice(0, Math.max(at, 0))].reverse().find(alive);
}

export interface NeedsInput extends AccountNeeds {
  /** Bots of the shown realm waiting for a person, as the shell last read them; undefined = not known. */
  botsWaiting: number | undefined;
  /** The shown realm's computers that need a look (Overview.needLook); undefined = not known yet. */
  computers: readonly { name: string; handle: string }[] | undefined;
  /** Changes and attempts of this account held (sent, outcome not known), named, oldest first. */
  held: readonly HeldLine[];
  /** Changes and attempts of this account whose send is out now. */
  sending: number;
  /** Bots of the shown realm with a report nobody has looked at (the shell's); absent = none, or not known. */
  reports?: readonly UnseenReport[];
  chats?: readonly string[];
  /** The Bots and chats that wait, by name, Bots first; absent = the shell has no names, and the two counts above stand. */
  who?: readonly Waiting[];
  /** The servers whose disk is almost full or full; absent = none, or not known. */
  rooms?: readonly { level: 'low' | 'full'; server?: string | undefined; handle?: string | undefined }[];
  /** The computers a new version waits for; absent = none, or not known. */
  versions?: readonly NewVersion[];
}

/** So many Bots and chats stand by name (as on Notifications); the rest is one line with the way there. */
export const WHO_SHOWN = 3;

/** The line of one Bot or chat that waits. */
export const whoItem = (w: Waiting): NeedItem => ({ key: w.on ? `who:${w.on}/${w.id}` : `who:${w.id}`, count: 1, who: w, scope: 'none', tone: 'warn' });

/** The line of one notice that needs the person. */
export const noticeItem = (n: NonNullable<AccountNeeds['needNotices']>[number]): NeedItem => ({ key: `notice:${n.id}`, count: 1, own: { text: n.title, note: n.line, href: n.href, ...(n.sign ? { sign: n.sign } : {}) }, scope: 'none', tone: 'warn' });

/**
 * What needs the person, from reads already made. Only positive observations become items: a count that is 0 or
 * not known adds nothing, and there is no "nothing needs you" item (a partial or stale read can say 0). Each held
 * change is its own line, up to HELD_SHOWN; the rest are one "more" line that links to the first of them.
 */
export function needsItems(i: NeedsInput): NeedItem[] {
  const out: NeedItem[] = [];
  // The order: the restart that updates a computer (what stands below may not work until then), what has failed or stops soon
  // (computers, disks, the payment), then Bots and chats that wait, then the rest.
  const versions = i.versions ?? [];
  if (versions.length > 0) out.push({ key: 'version', count: versions.length, versions, scope: 'realm', tone: 'warn', ...(versions.length === 1 ? { name: versions[0]!.name } : {}) });
  const look = i.computers ?? [];
  if (look.length > 0) {
    const one = look.length === 1 ? look[0] : undefined;
    out.push({ key: 'computers', count: look.length, scope: 'realm', tone: 'warn', ...(one ? { name: one.name, handle: one.handle } : {}) });
  }
  const rooms = i.rooms ?? [];
  if (rooms.length > 0) {
    const one = rooms.length === 1 ? rooms[0] : undefined;
    out.push({ key: 'room', count: rooms.length, scope: 'realm', tone: 'warn', room: rooms.some((r) => r.level === 'full') ? 'full' : 'low', ...(one?.server ? { name: one.server } : {}), ...(one?.handle ? { handle: one.handle } : {}) });
  }
  if (i.due) out.push({ key: 'due', count: 1, own: i.due, scope: 'none', tone: 'warn' });
  if (i.due?.also) out.push({ key: 'due:also', count: 1, own: i.due.also, scope: 'none', tone: 'warn' });
  const named = i.who ?? [];
  out.push(...named.slice(0, WHO_SHOWN).map(whoItem));
  // The counts can know of more than the names (a computer that has not answered yet): nobody is left out.
  const unnamed = named.length ? Math.max((i.botsWaiting ?? 0) + (i.chats?.length ?? 0), named.length) - Math.min(named.length, WHO_SHOWN) : 0;
  if (!named.length && typeof i.botsWaiting === 'number' && i.botsWaiting > 0) out.push({ key: 'bots', count: i.botsWaiting, scope: 'realm', tone: 'warn' });
  if (!named.length && i.chats?.length) out.push({ key: 'chats', count: i.chats.length, chats: i.chats, scope: 'realm', tone: 'warn' });
  for (const h of i.held.slice(0, HELD_SHOWN)) out.push({ key: `held:${h.id}`, count: 1, held: h, scope: 'account', tone: 'warn' });
  const rest = i.held.slice(HELD_SHOWN);
  if (rest.length > 0) out.push({ key: 'more', count: rest.length, held: rest.find((h) => h.href) ?? rest[0], scope: 'account', tone: 'warn' });
  if (i.sending > 0) out.push({ key: 'changes', count: i.sending, scope: 'account', tone: 'warn' });
  // Notices fill up to three with the names, and one always shows.
  const notices = i.needNotices ?? [], room = Math.max(1, WHO_SHOWN - Math.min(named.length, WHO_SHOWN));
  out.push(...notices.slice(0, room).map(noticeItem));
  const others = unnamed + Math.max(0, notices.length - room);
  if (others > 0) out.push({ key: 'others', count: others, scope: 'none', tone: 'warn' });
  // News comes after what waits for the person.
  const reports = i.reports ?? [];
  if (reports.length > 0) out.push({ key: 'reports', count: reports.length, reports, scope: 'realm', tone: reports.some((r) => r.report.failed) ? 'warn' : 'info' });
  return out;
}

/** What the live region says: it changes only when an item, its count or its computer changes, not on every poll. */
export function needsSignature(items: readonly NeedItem[]): string {
  return items.map((n) => `${n.key}:${n.count}:${n.name ?? n.own?.text ?? (n.who ? `${n.who.name}/${n.who.why}/${n.who.ask ?? ''}` : '')}:${n.room ?? ''}${n.held ? `${n.held.kind}/${n.held.path ?? n.held.page ?? ''}/${n.held.computer ?? ''}` : ''}${n.reports ? `:${n.reports.map((r) => `${r.key}/${r.report.seq}`).join(',')}` : ''}`).join('|');
}

// ── Start something: tiles and their prerequisites ─────────────────────────────────────────────

export type TileId = 'bot' | 'board' | 'script' | 'schedule' | 'keys' | 'vault' | 'ai' | 'computer';
export interface TileDef {
  id: TileId;
  /** The page whose link (served or none) decides the tile. */
  page: string;
  /** Needs a computer in the shown realm to be useful. */
  needsComputer: boolean;
  /** One of the four big tiles; the rest are the More links. */
  main: boolean;
}

const TILES: readonly TileDef[] = [
  { id: 'bot', page: 'bots', needsComputer: true, main: true },
  { id: 'board', page: 'board', needsComputer: true, main: true },
  { id: 'script', page: 'scripts', needsComputer: true, main: true },
  { id: 'schedule', page: 'schedules', needsComputer: true, main: true },
  { id: 'keys', page: 'keys', needsComputer: false, main: false },
  { id: 'vault', page: 'vault', needsComputer: false, main: false },
  { id: 'ai', page: 'ai', needsComputer: true, main: false },
  { id: 'computer', page: 'computers', needsComputer: false, main: false },
];

/** The tiles whose prerequisites hold. */
export function tilesFor(o: { hasComputer: boolean }): TileDef[] {
  return TILES.filter((t) => o.hasComputer || !t.needsComputer);
}

/**
 * A tile's target: the creation place when this load serves the page, nothing when it hides it. (The classic
 * branch, asPage, is unused: no load gives a classic link.)
 */
export function tileTarget(link: { kind: 'hub' | 'classic'; href: string } | null, hubPath: string): { href: string; asPage: boolean } | null {
  if (!link) return null;
  return link.kind === 'hub' ? { href: hubPath, asPage: false } : { href: link.href, asPage: true };
}

// ── Widgets: what manifests contribute plus Home's own cards, arranged by the user's preferences ──

export interface Prefs {
  /** Widget keys in the user's order; keys not listed follow in manifest order (under a theme: the theme's order). */
  order: readonly string[];
  /** Keys the person hid. */
  hidden: readonly string[];
  /** Keys the person explicitly showed (only those: never a copy of what is visible). It matters under a theme that
   *  leaves a card out: the person's show wins over it. Absent when there is none. */
  shown?: readonly string[];
  /** The person hid the Start here card (or First steps, the card before it): parts/start.ts. */
  checklistHidden?: boolean;
  /** The first-visit welcome was seen. */
  welcomed?: boolean;
  /** The user has opened Ask with a question from Home. */
  asked?: boolean;
  /** Home saw this account being onboarded (setup, or its first computer on its first day). */
  onboarding?: boolean;
  /** The person hid the Welcome panel. */
  introHidden?: boolean;
  /** Home opened the tour (pages/onboarding) for this account once. */
  toured?: boolean;
  /** Home saw a Bot of this account (the Start here card's last step). */
  botMade?: boolean;
  /** The person followed the star button (parts/StarOffer.tsx) or the Welcome panel's link to the same repository. */
  starHidden?: boolean;
  /** The person took the button Look (kit/look/LookRow.tsx) out of Home's head, in Customize. */
  looksHidden?: boolean;
  /** The id of the computer the person last opened. Core writes it (computerOpened.ts); kept here through every change. */
  opened?: string;
  /** Up to when Home showed what happened, and since when (away/visit.ts). */
  seen?: Seen;
  /** The program Home showed last in its middle: it is open again on the next visit. */
  tool?: HomeTool;
  /** Who gets what is written on Home, as the person chose it last (parts/answerers.ts ids, or NEW_CHAT), and the name it had. */
  to?: WriteTo;
}
export interface WriteTo { readonly id: string; readonly name: string }
export const NEW_CHAT = 'new';
const writeToOf = (v: unknown): WriteTo | undefined =>
  isRecord(v) && typeof v.id === 'string' && (v.id === NEW_CHAT || /^(bot|chat):[^\s]{1,300}$/.test(v.id)) && typeof v.name === 'string' && v.name.length <= 300 ? { id: v.id, name: v.name } : undefined;

/** What Home's middle can show of a computer, in the order of its list. */
export const HOME_TOOLS = ['terminal', 'desktop', 'files', 'browser', 'code', 'board'] as const;
export type HomeTool = (typeof HOME_TOOLS)[number];

export type PrefFlag = 'checklistHidden' | 'welcomed' | 'asked' | 'onboarding' | 'introHidden' | 'toured' | 'botMade' | 'starHidden' | 'looksHidden';
const FLAGS: readonly PrefFlag[] = ['checklistHidden', 'welcomed', 'asked', 'onboarding', 'introHidden', 'toured', 'botMade', 'starHidden', 'looksHidden'];

export const DEFAULT_PREFS: Prefs = { order: [], hidden: [] };
/** The most keys a stored list is read with. */
const PREF_KEYS = 64;

export function widgetKey(pageId: string, id: string): string {
  return `${pageId}:${id}`;
}

export interface Arrangeable {
  key: string;
  order?: number;
}

/** A theme's default for the cards (parts/arrangement.ts themeCards): its order of the keys, and the keys it leaves
 *  out. Undefined: the default Hub (every card shows, in the manifest order). */
export interface ThemeDefault {
  order: readonly string[];
  off: ReadonlySet<string>;
}

/** Whether a card shows: the person's explicit show, else the person's hide, else the theme's default (shown unless
 *  the theme leaves it out). The person's Customize beats the theme. */
export function cardVisible(prefs: Prefs, key: string, theme?: ThemeDefault): boolean {
  if (prefs.shown?.includes(key)) return true;
  if (prefs.hidden.includes(key)) return false;
  return !theme?.off.has(key);
}

/** Default order: by `order` then by key, or the theme's order when one applies. Then the user's order wins for the
 *  keys it names (the effective order). `hidden` is derived (the keys that do not show), never stored. */
export function arrange<T extends Arrangeable>(widgets: readonly T[], prefs: Prefs, theme?: ThemeDefault): { all: T[]; shown: T[]; hidden: ReadonlySet<string> } {
  const sorted = [...widgets].sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.key.localeCompare(b.key));
  const themeRank = theme ? new Map(theme.order.map((k, i) => [k, i] as const)) : undefined;
  // A card the theme's order does not know (it appeared after the order was worked out) keeps its default place at the end.
  const base = themeRank ? sorted.map((w, i) => ({ w, r: themeRank.get(w.key) ?? theme!.order.length + i })).sort((a, b) => a.r - b.r).map((x) => x.w) : sorted;
  const rank = new Map(prefs.order.map((k, i) => [k, i] as const));
  const named = base.filter((w) => rank.has(w.key)).sort((a, b) => (rank.get(a.key) ?? 0) - (rank.get(b.key) ?? 0));
  const rest = base.filter((w) => !rank.has(w.key));
  const all = [...named, ...rest];
  const hidden = new Set(all.filter((w) => !cardVisible(prefs, w.key, theme)).map((w) => w.key));
  return { all, shown: all.filter((w) => !hidden.has(w.key)), hidden };
}

/** Moves `key` one place up (-1) or down (+1) inside `keys`; a key at the edge stays. */
export function moveKey(keys: readonly string[], key: string, delta: -1 | 1): string[] {
  const i = keys.indexOf(key);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= keys.length) return [...keys];
  const out = [...keys];
  const a = out[i];
  const b = out[j];
  if (a === undefined || b === undefined) return out;
  out[i] = b;
  out[j] = a;
  return out;
}

/** The order to store after a move: `order` is the new order of the cards this view has, `stored` the one before. A
 *  stored card this view does not have (another realm's web card, one that needs a computer) keeps its place, and the
 *  view's cards take the other places in their new order, a card not stored yet at the end. Kept within what parsePrefs
 *  reads back: the view's cards all, the others while there is room. */
export function storedOrder(stored: readonly string[], order: readonly string[]): string[] {
  const here = new Set(order);
  let room = PREF_KEYS - order.length;
  const left = [...order];
  const out: string[] = [];
  for (const key of new Set(stored)) {
    if (!here.has(key)) { if (room-- > 0) out.push(key); continue; }
    const next = left.shift();
    if (next !== undefined) out.push(next);
  }
  return [...out, ...left];
}

/** The person hides (`hidden`) or shows (`!hidden`) a card. The opposite override for that key is cleared (showing
 *  removes it from `hidden`, hiding removes it from `shown`), and the new one is stored only where it differs from the
 *  default in force (`byDefault`: the theme shows the card; true in the default Hub): a hide of a card the theme shows
 *  goes in `hidden` (as it always did), a show of a card the theme leaves out goes in `shown`. In the default Hub the
 *  stored value is therefore exactly what it was before themes. */
export function setHidden(prefs: Prefs, key: string, hidden: boolean, byDefault = true): Prefs {
  const rest = prefs.hidden.filter((k) => k !== key);
  const shownRest = (prefs.shown ?? []).filter((k) => k !== key);
  const shown = !hidden && !byDefault ? [...shownRest, key] : shownRest;
  const { shown: _old, ...base } = prefs;
  return { ...base, hidden: hidden && byDefault ? [...rest, key] : rest, ...(shown.length > 0 ? { shown } : {}) };
}

/** Nothing of the arrangement is the person's own (order, hidden and shown all empty): Reset ("Use the theme's
 *  arrangement" under a theme) would change nothing. */
export const arrangementIsDefault = (prefs: Prefs): boolean => prefs.order.length === 0 && prefs.hidden.length === 0 && (prefs.shown?.length ?? 0) === 0;

/** Reset: the theme's (or the default Hub's) arrangement again; the flags stay. */
export function resetArrangement(prefs: Prefs): Prefs {
  const { shown: _shown, ...base } = prefs;
  return { ...base, order: [], hidden: [] };
}

/** Cleans a stored value: anything that is not two string lists becomes the default (and `shown` a third, when there);
 *  the flags are kept only when true. */
export function parsePrefs(raw: unknown): Prefs {
  if (typeof raw !== 'object' || raw === null) return DEFAULT_PREFS;
  const r = raw as Record<string, unknown>;
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, PREF_KEYS) : []);
  const shown = list(r.shown);
  const opened = typeof r.opened === 'string' && /^[0-9a-f]{24}$/.test(r.opened) ? { opened: r.opened } : {};
  const seen = seenOf(r.seen);
  const tool = HOME_TOOLS.find((x) => x === r.tool);
  const to = writeToOf(r.to);
  const out: Prefs = { order: list(r.order), hidden: list(r.hidden), ...(shown.length > 0 ? { shown } : {}), ...opened, ...(seen ? { seen } : {}), ...(tool ? { tool } : {}), ...(to ? { to } : {}) };
  return FLAGS.reduce<Prefs>((p, f) => (r[f] === true ? { ...p, [f]: true } : p), out);
}

/** Index of the next focus target when moving through `count` items with an arrow key. */
export function stepFocus(current: number, count: number, key: string): number {
  if (count === 0) return -1;
  if (current < 0) return 0;
  if (key === 'ArrowRight' || key === 'ArrowDown') return Math.min(current + 1, count - 1);
  if (key === 'ArrowLeft' || key === 'ArrowUp') return Math.max(current - 1, 0);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return current;
}

// ── What a fresh read proves about a setup change (the `proves` of its useLockedChange) ──────────────
/** The fresh answers of a read-back, per read: [the computers query's `{ rows, whole }` per fresh list, setup states per fresh read]. */
type Answers = readonly (readonly unknown[])[];
type Verdict = 'applied' | undefined;
/** Retry: nothing read today proves it, the Computers page's rule for the same lock (it sends Retry with no proof). A
 *  computer in the list can be one no retry made (a paid server, a share, one made before), and the setup state moves
 *  for other reasons too. A lost retry stays held until the person's warned Stop tracking (HeldSetup, shown in every
 *  view of Home). */
export function retryProves(_identity: unknown, _answers: Answers): Verdict {
  return undefined;
}

/** Redeem: nothing read today proves it, the Computers page's rule. A computer in the list can be one no code made (a
 *  paid server, a share, one made before), and the setup state moves past the code for any unlock (another code, the
 *  gate switched off, a grant) or was already past it before the send. A lost redeem stays held until the person's
 *  warned Stop tracking (HeldSetup, shown in every view of Home). */
export function redeemProves(_identity: unknown, _answers: Answers): Verdict {
  return undefined;
}
