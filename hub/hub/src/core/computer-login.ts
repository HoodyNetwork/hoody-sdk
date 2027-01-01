// computer-login.ts: a computer whose access rule asks for a user name and a password. Which computers asked, the logins
// the person gave the Hub for them, and the one send that uses them.
//
// Contract, in plain words:
//   - The browser never asks by itself: every call to a computer goes out with `credentials: 'omit'` (kit.ts), so a refusal
//     comes back as an answer instead of the browser's own box. A Hub opened from disk in Firefox (page origin
//     'null') is the one exception: the address gives a page from disk no refusal it can read, so its agent calls keep `include`.
//   - fetchProgram is transport().fetch for a call to a computer's agent or program. A login leaves only as this call's
//     Authorization header, only to the address the call's own target gives (hosts.ts programOf, compared whole), and only
//     once that address asked: it answered 401 with X-Hoody-Error-Code AUTH_REQUIRED (the address's own refusal, made
//     before any program sees the request, so sending the call again is safe). Redirects are never followed (kit.ts).
//     A caller's own Authorization (a script run) is never replaced or added to.
//   - A login that address refused is not sent there again. A login that opened it before and no longer does is spent for it:
//     once it opens nothing any more it is forgotten, and the Hub asks once with the user name filled in.
//     Reads that are under way together may all carry it: the address stops all logins from web pages for ten minutes after
//     twenty wrong ones, but counts the same wrong login once.
//   - An address that asked is asked again without the login after ASKED_MS, or once a call with the login got no
//     answer: a rule taken away stops the login from being sent. A request that can't go twice (a file) takes the login along
//     where the address asked, or where the login opened it before and nothing here has shown that it is open now.
//   - 403 to a login the address does not let into this program, while the same call without it gets the 401: another
//     login can open it, so the Hub asks (loginRefused) and that login is not sent there again.
//   - A login is kept for one computer, for one program of it (a second login beside one that still works for the others,
//     asked at one of them before), or for every computer of the project (the person's own tick; it still goes only to a
//     computer that asks). With `remember` it is an encrypted account preference (prefs.ts, removed at sign-out); without,
//     it lives in this page only. Two tabs: what each one typed stays; for the same place, the later one.
//     Nothing here is logged, put in an error or handed to a page: pages get the user name, never the password.
//   - signIn checks a typed login with one harmless read and keeps it only when the address let it in. An address that lets it
//     in but has no program behind it (a 5xx, where the call without a login gets the 401) let it in too.
//   - loginWanted names the address the Hub needs a login for; openLogin shows the form (shell/ComputerLogin.tsx). A failed
//     call names it too, as "<computer>/<program>" (`loginAt` of its rejection): its notice signs in to that program.
//     onLoginSaved tells whoever waits that a computer can be read again: a login was kept, or the rule is gone.
//   - An agent that answers 403 to a call without credentials is asked once more with the browser's own (a cookie an access
//     rule reads): a 403 never opens the browser's box. Never from a Hub opened from disk.
import { useSyncExternalStore } from 'react';
import { endAgentHold } from './agent-backoff';
import { loggingOut, snapshot, subscribe as onCore, target as shownTarget, type Target } from './ctx';
import { edgeSays } from './edgeCodes';
import { buildPortUrl, programLabel, programOf } from './hosts';
import { hostEnv } from './host-env';
import { createListeners } from './listeners';
import type { AccountPref, LocalSetting } from './prefs';
import { defineRoute, type Route } from './routes';
import { routingAllows } from './routing';
import { isPlainRecord } from './shape';
import { noteShutAnswer } from './shut-note';
import { transport, type CallMeta } from './transport';

/** The storage key of the remembered logins (registry.ts and shared.js: removed at sign-out). */
export const LOGINS_KEY = 'hub_logins_v1';
/** The code a call refused for a missing or wrong login fails with (kit.ts). */
export const COMPUTER_LOGIN = 'COMPUTER_LOGIN';
/** How long an address that asked gets the login at once; then one call goes without it again. */
export const ASKED_MS = 30 * 60_000;
/** How long a login the browser was told is taken to open the address still, without a read. */
const HANDED_MS = 60_000;
/** How long a program's page waits for the row of its computer. */
const ROW_MS = 1_500;
/** How long an address has to answer before its page opens all the same. */
const CUT_MS = 4_000;
/** The storage key of what is known to ask nothing (openNow; registry.ts and shared.js: removed at sign-out). */
const OPEN_KEY = 'hub_open_computers:{uid}';
const MAX_OPEN = 500;
/** Longest user name and password the form takes (characters). */
export const LOGIN_MAX = 256;
const MAX_LOGINS = 60;
const MAX_OPENED = 256;
const CHECK_MS = 20_000;
const MAX_REWRITES = 3;

/** One address of a computer: its target and the program's label by its own name (`agent-1`, `notifications-3`: hosts.ts programOf). */
export interface LoginPlace {
  readonly target: Target;
  readonly program: string;
  /** The target was read from an address (login-door.ts), not from a row of the Hub's own. */
  readonly loose?: true;
}
export interface ComputerLogin { readonly user: string; readonly password: string }
export type LoginScope = 'computer' | 'project';
/** What signIn found: let in (and kept); wrong; right, but it doesn't open this program; too many wrong ones; no answer. */
export type LoginTry = 'ok' | 'wrong' | 'closed' | 'busy' | 'unreachable';
/** The login the Hub uses for a computer, as a page may show it. */
export interface LoginShown { readonly user: string; readonly scope: LoginScope; readonly remembered: boolean }

// `opened`: the addresses ("<computer>/<program>") this login opened.
interface Kept extends ComputerLogin { readonly at: number; readonly opened: readonly string[] }
type Book = Readonly<Record<string, Kept>>;
/** A login found for an address: its slot, whether the store or this page holds it, and what it is sent as. */
interface Hit { readonly slot: string; readonly remember: boolean; readonly header: string }

// ---- what the page remembers ----

const SLOT = /^(?:c:[A-Za-z0-9]{1,64}(?:\/[a-z][a-z0-9]*-\d{1,5})?|p:[A-Za-z0-9]{1,64})$/;
const EMPTY: Book = Object.freeze({});
/** "<computer>/<program>" by the program's own name: logins stored before named Notifications `n` and a long terminal `t`. */
const ownAddress = (x: string): string => {
  const at = x.indexOf('/');
  return at < 0 ? x : `${x.slice(0, at)}/${programLabel(x.slice(at + 1), x.slice(0, at))}`;
};
function parseBook(raw: unknown): Book {
  if (!isPlainRecord(raw)) return EMPTY;
  const out: Record<string, Kept> = {};
  for (const [stored, v] of Object.entries(raw)) {
    if (!SLOT.test(stored) || !isPlainRecord(v) || typeof v.user !== 'string' || typeof v.password !== 'string') continue;
    if (v.user.length > LOGIN_MAX || v.password.length > LOGIN_MAX) continue;
    const slot = stored.startsWith('c:') ? `c:${ownAddress(stored.slice(2))}` : stored;
    const at = typeof v.at === 'number' ? v.at : 0;
    // Kept under both names (a tab of an older Hub): the later one.
    if (Object.hasOwn(out, slot) && out[slot]!.at > at) continue;
    out[slot] = { user: v.user, password: v.password, at, opened: Array.isArray(v.opened) ? [...new Set(v.opened.filter((x): x is string => typeof x === 'string').map(ownAddress))].slice(0, MAX_OPENED) : [] };
  }
  return Object.freeze(out);
}

type MakePref = <T>(key: string, parse: (raw: unknown) => T) => AccountPref<T>;
type MakeSetting = (key: string, o: { account: true }) => LocalSetting;
let accountPref: MakePref | null = null, localSetting: MakeSetting | null = null;
/** prefs.ts hands its stores over as it loads: it needs realm.ts, which needs api.ts and kit.ts, which need this file. */
export function setLoginStore(make: MakePref, setting: MakeSetting): void { accountPref = make; localSetting = setting; }

let stored: { readonly pref: AccountPref<Book>; readonly off: () => void } | null = null;
// Made on first use. Null before prefs.ts has loaded, and where the key is not registered (a page whose shared.js is older
// than this Hub): logins then serve this page only, and no notice that draws a button breaks.
function book(): AccountPref<Book> | null {
  if (!stored) {
    if (!accountPref) return null;
    try {
      const pref = accountPref(LOGINS_KEY, parseBook);
      stored = { pref, off: pref.subscribe(revise) };
    } catch { return null; }
  }
  return stored.pref;
}
const saved = (): Book => book()?.get() ?? EMPTY;
/** What this page changed and the store has not confirmed (null: removed), by when its login was typed or removed: put on top
 *  of another tab's value when that one came first, except where that tab's login is the later one. `learned`: only what a
 *  stored login opens, so nothing without that very login. */
const unsaved = new Map<string, { readonly k: Kept | null; readonly at: number; readonly learned: boolean }>();
let rewrites = 0;

let owner: string | null = null;
/** Logins kept for this page only. */
const page = new Map<string, Kept>();
/** Addresses that asked, by when (a monotonic clock). */
const asked = new Map<string, number>();
/** The login headers each address refused. */
const refused = new Map<string, Set<string>>();
/** The logins that opened an address in this page: `<address>\n<header>`. */
const worked = new Set<string>();
/** Addresses that let a call in without a login in this page, since they last asked. */
const bare = new Set<string>();
/** Logins an address knows but does not let into its program (keys as in `worked`). */
const shut = new Set<string>();
/** The 403 answers that came for that reason. */
const shutAnswers = new WeakSet<Response>();
/** Addresses the Hub has no working login for, in the order they asked. */
const wanted = new Map<string, LoginPlace>();
/** Addresses whose login was refused after it had worked: the form says so and starts with what it was. */
const lapsed = new Map<string, Lapse>();
interface Lapse { readonly user: string; readonly project: boolean; readonly header: string }
function endLapsed(computer: string): void { for (const a of [...lapsed.keys()]) if (computerIn(a) === computer) lapsed.delete(a); }
/** The login that no longer works here: this address's own; or its computer's, where that very login was refused too, or no
 *  login is kept for it any more. */
function lapsedAt(p: LoginPlace): Lapse | undefined {
  const a = addressOf(p), c = computerOf(p), none = hitsOf(p).length === 0;
  return lapsed.get(a) ?? [...lapsed].find(([x, l]) => computerIn(x) === c && (none || refused.get(a)?.has(l.header) === true))?.[1];
}
const later = new Set<string>();
/** What the latest row of each computer says: its project, and whether access rules are set (null: not known). */
const rows = new Map<string, { readonly project: string | null; readonly ruled: boolean | null }>();
/** A list of the account's computers was read in this page. */
let listed = false;
const rowWaits = new Set<() => void>();
/** The logins the browser itself was told, by when (keys as in `worked`). */
const handed = new Map<string, number>();
/** Addresses that let loginToHand's read in without a login, or answered it nothing this page can read (a port of the
 *  person's own), since they last asked or their computer began to. */
const passed = new Set<string>();
/** Agents that answered 403 without credentials: whether the browser's own opened them. */
const ownWay = new Map<string, boolean>();
const listeners = createListeners();
const savedListeners = new Set<(computers: (at: string) => boolean) => void>();
let rev = 0;
/** This module is storing the logins itself: revise() has nothing to learn from that write. */
let writing = false;
function changed(): void { rev++; listeners.emit(); }

export interface LoginPrompt {
  /** The address the form signs in to; null while it is closed. */
  readonly place: LoginPlace | null;
  /** Changes with every opening, so the form starts empty. */
  readonly id: number;
  /** The user name to start with. */
  readonly user: string;
  /** Whether the login used so far serves the whole project. */
  readonly project: boolean;
  /** The login used before no longer works. */
  readonly again: boolean;
  /** The person changes a login that works: the new one takes its place for every program. */
  readonly replace: boolean;
}
const CLOSED = Object.freeze({ place: null, user: '', project: false, again: false, replace: false });
let prompt: LoginPrompt = Object.freeze({ ...CLOSED, id: 0 });

function forgetPage(): void {
  for (const m of [page, asked, refused, wanted, lapsed, ownWay, unsaved, worked, bare, shut, later, rows, handed, passed]) m.clear();
  rewrites = 0;
  listed = false;
  if (prompt.place) prompt = Object.freeze({ ...CLOSED, id: prompt.id });
}
/** Another account, or none: everything this page knew for the one before goes. */
function sync(): void {
  const now = loggingOut() ? null : snapshot().account;
  if (now === owner) return;
  owner = now;
  forgetPage();
  changed();
}
onCore(sync);

const mono = (): number => globalThis.performance.now();
const computerOf = (p: LoginPlace): string => p.target.container.id;
const addressOf = (p: LoginPlace): string => `${computerOf(p)}/${p.program}`;
/** Whether the Hub knows this computer to be in the project: from its row, or because the project's login opened it before. */
function inProject(p: LoginPlace): boolean {
  const c = computerOf(p), row = rows.get(c), project = p.target.project.id;
  return row ? row.project === project : keptAt(`p:${project}`)?.opened.some((x) => x.startsWith(c + '/')) === true;
}
const slotsOf = (p: LoginPlace): readonly string[] => [`c:${addressOf(p)}`, `c:${computerOf(p)}`, ...(p.loose && !inProject(p) ? [] : [`p:${p.target.project.id}`])];

function basic(l: ComputerLogin): string {
  let s = '';
  for (const b of new TextEncoder().encode(`${l.user}:${l.password}`)) s += String.fromCharCode(b);
  return 'Basic ' + btoa(s);
}
const savedAt = (slot: string): Kept | null => (Object.hasOwn(saved(), slot) ? saved()[slot]! : null);
const keptAt = (slot: string): Kept | null => page.get(slot) ?? savedAt(slot);
const allSlots = (): readonly string[] => [...new Set([...page.keys(), ...Object.keys(saved())])];

/** The logins kept for this address: its own first, then its computer's, then its project's. */
const hitsOf = (p: LoginPlace): readonly Hit[] => slotsOf(p).flatMap((slot) => {
  const here = page.get(slot), there = savedAt(slot);
  return [...(here ? [{ slot, remember: false, header: basic(here) }] : []), ...(there ? [{ slot, remember: true, header: basic(there) }] : [])];
});
/** The login to send to this address, or null: the first one kept for it that it has not refused and that is let in there. */
function loginFor(p: LoginPlace): Hit | null {
  const no = refused.get(addressOf(p));
  return hitsOf(p).find((h) => !no?.has(h.header) && !shut.has(keyOf(p, h.header))) ?? null;
}
/** The kept login a hit was made from, when it is still the one there. */
function keptOf(hit: Hit): Kept | null {
  const k = hit.remember ? savedAt(hit.slot) : page.get(hit.slot);
  return k && basic(k) === hit.header ? k : null;
}

/** Stores the stored value with this page's changes on top. False: the store took nothing. */
function write(): boolean {
  const b = book();
  if (!b) return false;
  const next: Record<string, Kept> = { ...b.get() };
  for (const [s, { k, at, learned }] of unsaved) {
    const there = Object.hasOwn(next, s) ? next[s]!.at : null;
    if ((there !== null && there > at) || (learned && there !== at)) unsaved.delete(s);
    else if (k) next[s] = k;
    else delete next[s];
  }
  const slots = Object.keys(next);
  if (slots.length > MAX_LOGINS) {
    slots.sort((x, y) => next[x]!.at - next[y]!.at);
    for (const s of slots.slice(0, slots.length - MAX_LOGINS)) delete next[s];
  }
  writing = true;
  try {
    const took = b.write(owner, Object.freeze(next)) !== 'refused';
    if (took && b.status() === 'ok') unsaved.clear();
    return took;
  } finally { writing = false; }
}
/** One slot of the store (`at`: when the login in it was typed, or removed). False: the store took nothing. */
function store(slot: string, k: Kept | null, at: number, learned = false): boolean {
  unsaved.set(slot, { k, at, learned: learned && (unsaved.get(slot)?.learned ?? true) });
  if (write()) return true;
  unsaved.delete(slot);
  return false;
}
/** What the person said for a slot: a typed login, in the store or for this page only, or none any more. */
function put(slot: string, l: Omit<Kept, 'at'> | null, remember: boolean): void {
  // Later than the login it takes the place of, also where this device's clock was set back since.
  const before = savedAt(slot), at = Math.max(Date.now(), (before?.at ?? 0) + 1), k = l && { ...l, at };
  if (k && !remember) page.set(slot, k); else page.delete(slot);
  if (k && remember) {
    // The saved preferences are still opening, or can't be used: the login serves this page.
    if (!store(slot, k, at)) page.set(slot, k);
  } else if (before) store(slot, null, at);
}
/** What the Hub learned about a kept login (the addresses it opens; null: none any more), where that login is held. */
function learn(hit: Hit, was: Kept, k: Kept | null): void {
  if (hit.remember) store(hit.slot, k, was.at, true);
  else if (k) page.set(hit.slot, k);
  else page.delete(hit.slot);
}

// ---- the send ----

/** True for the refusal of a computer's address that a login answers. */
export function asksForLogin(res: Response): boolean {
  return res.status === 401 && res.headers.get('x-hoody-error-code') === 'AUTH_REQUIRED';
}
/** True on a page opened from disk: a computer's address answers it no refusal it can read (see the contract). By the protocol:
 *  the page's origin is "null" in Firefox and "file://" in Chromium and Safari. */
export function fromDisk(): boolean {
  try { return hostEnv().pageAddress?.protocol === 'file:'; } catch { return false; }
}
/** Whether an agent call takes along what the browser itself holds for the address: only from disk, and only in Firefox. */
export function withBrowsersOwn(): boolean {
  return fromDisk() && hostEnv().pageAddress?.origin === 'null';
}
function placeOf(url: string, t: Target | null | undefined): LoginPlace | null {
  const program = t ? programOf(url, t) : null;
  return t && program ? { target: t, program } : null;
}
function askedNow(address: string): boolean {
  const at = asked.get(address);
  return at !== undefined && mono() - at < ASKED_MS;
}
/** Whether any address of this computer asked lately. */
function computerAsks(p: LoginPlace): boolean {
  const c = computerOf(p);
  for (const a of asked.keys()) if (a.startsWith(c + '/') && askedNow(a)) return true;
  return false;
}
/** Whether a request that can't go twice takes the login along (see the contract). */
function sendsAtOnce(p: LoginPlace): boolean {
  const a = addressOf(p);
  if (askedNow(a)) return true;
  const hit = bare.has(a) ? null : loginFor(p);
  return hit !== null && (computerAsks(p) || !!keptOf(hit)?.opened.includes(a));
}
// The kit hands its headers over as a plain object (kit.ts exchange, kit-io.ts).
const namesOf = (init: RequestInit): string[] => Object.keys(init.headers ?? {}).map((n) => n.toLowerCase());
/** A request the browser asks about first (a preflight), so a refusal of that question reads as no answer at all. */
const asksFirst = (init: RequestInit): boolean => (init.method !== undefined && !/^(GET|HEAD|POST)$/i.test(init.method)) || namesOf(init).some((n) => n !== 'accept');
const withLogin = (init: RequestInit, header: string | null): RequestInit => (header === null ? init : { ...init, credentials: 'omit', headers: { ...(init.headers as Record<string, string>), Authorization: header } });

/** The computer's latest accepted row still names the server this target was read with (routing.ts). */
const mayAsk = (p: LoginPlace): boolean => routingAllows(p.target.container.id, p.target.container.server_name);

const keyOf = (p: LoginPlace, header: string): string => `${addressOf(p)}\n${header}`;
const isDenied = (res: Response): boolean => res.status === 403 && res.headers.get('x-hoody-error-code') === 'ACCESS_DENIED';
const drop = (res: Response | null): void => { res?.body?.cancel().then(null, () => { /* nothing to read */ }); };
/** The computer of an id, or of an address "<computer>/<program>" (loginAt). */
const computerIn = (at: string): string => at.split('/', 1)[0]!;
/** Whoever waits for these computers hears that they can be read again. */
function tell(computers: ReadonlySet<string>): void {
  const has = (at: string): boolean => computers.has(computerIn(at));
  for (const f of [...savedListeners]) { try { f(has); } catch { /* the listener's own */ } }
}

/** An answer that is not the address's 401. */
function noteOpen(p: LoginPlace, hit: Hit | null, status: number): void {
  // An address that is itself failing, refuses every login for now, or refuses this one says nothing for it.
  if (status >= 500 || status === 429 || (status === 403 && hit)) return;
  const a = addressOf(p);
  lapsed.delete(a);
  if (hit) {
    worked.add(keyOf(p, hit.header));
    const k = keptOf(hit);
    if (k && !k.opened.includes(a) && k.opened.length < MAX_OPENED) learn(hit, k, { ...k, opened: [...k.opened, a] });
  } else if (status !== 403) {
    bare.add(a);
    asked.delete(a);
  }
  if (!wanted.delete(a)) return;
  changed();
  tell(new Set([computerOf(p)]));
}
function noteAsked(p: LoginPlace): void {
  const a = addressOf(p), c = computerOf(p), row = rows.get(c), open = openNow(), before = computerAsks(p);
  asked.set(a, mono());
  bare.delete(a);
  // A computer that begins to ask may ask at any of its addresses.
  for (const x of [...passed]) if (x === a || (!before && computerIn(x) === c)) passed.delete(x);
  // Its row is older than this answer: only one read from now on says again that it has no access rules.
  if (row?.ruled === false) rows.set(c, { ...row, ruled: null });
  if (open.delete(c)) keepOpen(open);
}
function noteRefused(p: LoginPlace, hit: Hit): void {
  const a = addressOf(p);
  const no = refused.get(a) ?? new Set<string>();
  refused.set(a, no.add(hit.header));
  worked.delete(keyOf(p, hit.header));
  const k = keptOf(hit);
  if (!k?.opened.includes(a)) return;
  // It opened this address before: the rule changed. Once it opens nothing any more it is not kept.
  const opened = k.opened.filter((x) => x !== a);
  lapsed.set(a, { user: k.user, project: hit.slot.startsWith('p:'), header: hit.header });
  learn(hit, k, opened.length ? { ...k, opened } : null);
}

function want(p: LoginPlace): void {
  const a = addressOf(p);
  if (wanted.has(a)) return;
  wanted.set(a, Object.freeze({ target: p.target, program: p.program, ...(p.loose ? { loose: p.loose } : {}) }));
  changed();
}

/** One call to a computer's agent or program (see the contract). `again`: the request can be sent twice (its body is not a
 *  stream), so a call refused for a missing login goes out once more with it. */
export async function fetchProgram(url: string, init: RequestInit, meta: CallMeta, o: { again: boolean }): Promise<Response> {
  const p = placeOf(url, meta.target);
  if (!p || init.credentials === 'include' || namesOf(init).includes('authorization')) return transport().fetch(url, init, meta);
  sync();
  const who = owner, signal = init.signal;
  const send = (h: Hit | null): Promise<Response> => transport().fetch(url, withLogin(init, h ? h.header : null), meta);
  let hit = (o.again ? askedNow(addressOf(p)) : sendsAtOnce(p)) && mayAsk(p) ? loginFor(p) : null;
  let res: Response;
  try {
    res = await send(hit);
  } catch (e) {
    // No answer with the login: the address may not take one any more. The next call goes without it.
    if (hit) { if (!signal?.aborted && owner === who) asked.delete(addressOf(p)); throw e; }
    if (!o.again || signal?.aborted || owner !== who || !asksFirst(init) || !(computerAsks(p) || loginFor(p))) throw e;
    // The browser's question before the call was refused (nothing was sent), or the connection failed: a plain read tells.
    const plain = await check(p, null, signal).catch(() => null);
    if (!plain || !asksForLogin(plain)) throw e;
    res = plain;
  }
  for (;;) {
    if (owner !== who) return res;
    if (asksForLogin(res)) {
      if (hit) noteRefused(p, hit);
      noteAsked(p);
    } else if (hit && isDenied(res) && await shutsOut(p, hit, signal)) {
      shutAnswers.add(res);
      if (owner !== who) return res;
    } else {
      if (owner === who) noteOpen(p, hit, res.status);
      return res.status === 403 && !hit && o.again ? ownCredentials(p, url, init, meta, res) : res;
    }
    const next = loginFor(p);
    if (!next) { want(p); return res; }
    if (!o.again || signal?.aborted || !mayAsk(p)) return res;
    drop(res);
    hit = next;
    res = await send(hit);
  }
}

/** Whether the address let the login in but not into this program: without it the same address asks for one. (A computer that
 *  is closed to everybody answers 403 to both.) */
async function shutsOut(p: LoginPlace, hit: Hit, signal: AbortSignal | null | undefined): Promise<boolean> {
  const key = keyOf(p, hit.header), who = owner;
  if (shut.has(key)) return true;
  const plain = await check(p, null, signal).catch(() => null);
  drop(plain);
  if (!plain || !asksForLogin(plain)) return false;
  if (owner === who) shut.add(key);
  return true;
}
/** The refusal of a computer's address that another login answers: none or a wrong one (401), or one that does not open
 *  this program (403). */
export function loginRefused(res: Response): boolean { return asksForLogin(res) || shutAnswers.has(res); }

/** A 403 of the agent's address to a call without credentials: once more with the browser's own (see the contract). */
async function ownCredentials(p: LoginPlace, url: string, init: RequestInit, meta: CallMeta, res: Response): Promise<Response> {
  const a = addressOf(p);
  if (p.program !== 'agent-1' || fromDisk() || !isDenied(res) || ownWay.get(a) === false || init.signal?.aborted) return res;
  try {
    const own = await transport().fetch(url, { ...init, credentials: 'include' }, meta);
    ownWay.set(a, own.status !== 403);
    return own;
  } catch {
    if (!init.signal?.aborted) ownWay.set(a, false);
    return res;
  }
}

/** The login header for a request another engine sends (the file worker), or null (sendsAtOnce). */
export function loginHeaderFor(url: string, t: Target | null | undefined): string | null {
  const p = placeOf(url, t);
  if (!p) return null;
  sync();
  return sendsAtOnce(p) && mayAsk(p) ? loginFor(p)?.header ?? null : null;
}
/** What the address answered to that request (`header`: the login it carried): the same notes as for a call of
 *  fetchProgram. True: refused for its login, before any program saw it. */
export function noteProgramAnswer(url: string, t: Target | null | undefined, header: string | null, status: number, code: string | null): boolean {
  const p = placeOf(url, t);
  if (!p) return false;
  sync();
  const hit = header === null ? null : hitsOf(p).find((h) => h.header === header) ?? { slot: `c:${computerOf(p)}`, remember: false, header };
  if (status !== 401 || code !== 'AUTH_REQUIRED') { noteOpen(p, hit, status); return false; }
  if (hit) noteRefused(p, hit);
  noteAsked(p);
  if (!loginFor(p)) want(p);
  return true;
}

// ---- a program's own page (login-door.ts) ----

let openSetting: LocalSetting | null = null;
function openStore(): LocalSetting | null {
  try { openSetting ??= localSetting?.(OPEN_KEY, { account: true }) ?? null; } catch { /* a page whose shared.js is older than this Hub */ }
  return openSetting;
}
/** The computers whose last row said that they have no access rules, as this browser remembers them: their pages open at once
 *  when the Hub loads again, until a list was read. Only what a list keeps true: no other computer, and no single address, is
 *  remembered. */
const openNow = (): Set<string> => new Set((openStore()?.get() ?? '').split(' ').filter(Boolean));
function keepOpen(all: ReadonlySet<string>): void {
  const s = openStore(), v = [...all].slice(-MAX_OPEN).join(' ');
  if (s && s.get() !== v) s.set(v);
}

/** The rows of a successful read of the shown account's computers (power.ts, as each answer comes): whose project each is in,
 *  and whether it has access rules. */
export function noteRuleRows(list: readonly unknown[]): void {
  sync();
  listed = true;
  for (const r of list) {
    if (!isPlainRecord(r) || typeof r.id !== 'string') continue;
    const has = r.has_proxy_permissions, before = rows.get(r.id);
    // Null: the API could not check.
    rows.set(r.id, { project: typeof r.project_id === 'string' ? r.project_id : before?.project ?? null, ruled: typeof has === 'boolean' ? has : has === null ? null : before?.ruled ?? null });
  }
  if (hostEnv().handLogin) {
    const open = openNow();
    for (const [c, r] of rows) if (r.ruled === false) open.add(c); else open.delete(c);
    keepOpen(open);
  }
  for (const f of [...rowWaits]) f();
  // A row that came late: the project's login opens what asked before it.
  const ready = [...wanted.values()].filter((p) => p.loose && loginFor(p) !== null);
  if (ready.length) settle((p) => ready.includes(p));
}
/** Settles once the rows that were read say so (`there`); false: they did not within ROW_MS. */
function rowsSay(there: () => boolean, signal: AbortSignal): Promise<boolean> {
  return new Promise((r) => {
    const look = (): void => { if (there()) end(); };
    const end = (): void => { clearTimeout(timer); rowWaits.delete(look); signal.removeEventListener('abort', end); r(there()); };
    const timer = setTimeout(end, ROW_MS);
    rowWaits.add(look);
    signal.addEventListener('abort', end);
  });
}
/** Whether the browser may be asked for a login at this address: the computer asked lately; or neither its row (before a list
 *  came: what this browser remembers) says that it has no access rules, nor has a call here shown that the address is open. */
export function mayBeAsked(p: LoginPlace): boolean {
  const c = computerOf(p), row = rows.get(c);
  // No computer of this account has this address: it opens as any other page.
  if (loggingOut() || fromDisk() || !mayAsk(p) || (row?.project != null && row.project !== p.target.project.id)) return false;
  return computerAsks(p) || (!bare.has(addressOf(p)) && (row ? row.ruled !== false : listed || !openNow().has(c)));
}
/** Whether the Hub keeps a login it can send to this address. */
export const loginKeptFor = (p: LoginPlace): boolean => !loggingOut() && loginFor(p) !== null;
/** Whether the browser opens this address by itself, as far as this page saw: it was told the login the Hub keeps for it, or
 *  the address let a read in without one. */
export function browserKnows(p: LoginPlace): boolean {
  const hit = loginFor(p);
  return passed.has(addressOf(p)) || (hit !== null && handed.has(keyOf(p, hit.header)));
}

const urlOf = (p: LoginPlace): string => {
  const at = p.program.lastIndexOf('-');
  return buildPortUrl(p.target.project, p.target.container, p.program.slice(0, at), p.program.slice(at + 1));
};
/** The address refused the Hub for its access rules: noted as a refused call would be (kit.ts), for the words in the page's place. */
function shutHere(p: LoginPlace): 'shut' {
  noteShutAnswer(p.target, urlOf(p), 403, 'ACCESS_DENIED');
  return 'shut';
}
/** A login the address lets in, for the browser itself. `path`: what was read there. `handed`: it was told a moment ago. */
export interface LoginToHand extends ComputerLogin { readonly path: string; readonly handed: boolean }
/** Reads the address as a call would: the login that opens it, 'asks' when none kept does, 'shut' when its access rules let this
 *  Hub in with none, null when it opens without one or gives no answer to go by. `left`: whoever waited is gone. `quiet`: another
 *  program's page only calls this address, so the Hub asks nobody for it. */
export async function loginToHand(p: LoginPlace, left?: AbortSignal, quiet = false): Promise<LoginToHand | 'asks' | 'shut' | null> {
  if (left?.aborted) return null;
  sync();
  const who = owner, path = checkPath(p), ac = new AbortController(), signal = ac.signal, cut = (): void => { ac.abort(); };
  const give = (hit: Hit): LoginToHand | null => {
    const k = keptOf(hit), at = handed.get(keyOf(p, hit.header));
    return k && { user: k.user, password: k.password, path, handed: at !== undefined && mono() - at < HANDED_MS };
  };
  const known = loginFor(p), told = known && give(known);
  if (told?.handed) return told;
  let timer: ReturnType<typeof setTimeout> | undefined;
  left?.addEventListener('abort', cut);
  try {
    let late = false;
    if (!known && !listed && !computerAsks(p)) {
      // The Hub is loading and its list is on the way: it tells whether anything can ask, so nobody's own page is read for that.
      late = !await rowsSay(() => listed, signal);
      if (owner !== who || !mayBeAsked(p)) return null;
    }
    // From here on: the wait for the list takes nothing from the time the address has to answer.
    timer = setTimeout(cut, CUT_MS);
    if (!askedNow(addressOf(p))) {
      const plain = await check(p, null, signal).catch(() => null);
      drop(plain);
      if (owner !== who) return null;
      if (!plain || !asksForLogin(plain)) {
        // Cut, failing, or refused for another reason: that shows nobody an open address.
        if (plain ? plain.status < 500 && plain.status !== 429 && plain.status !== 403 : !signal.aborted) passed.add(addressOf(p));
        if (plain) noteOpen(p, null, plain.status);
        return plain && isDenied(plain) ? shutHere(p) : null;
      }
      noteAsked(p);
    }
    while (!signal.aborted) {
      const hit = loginFor(p);
      if (!hit) {
        // The project's login goes to its own computers only, and this address alone doesn't prove that it is one of them.
        if (p.loose && !late && !rows.has(computerOf(p)) && keptAt(`p:${p.target.project.id}`) && await rowsSay(() => rows.has(computerOf(p)), signal)) continue;
        if (owner !== who) return null;
        if (!quiet) want(p);
        return 'asks';
      }
      // A page on a port answers other websites nothing they can read, and a program that is only starting answers late. A
      // refused login is answered at once, and readably: no answer means that this one was let in.
      const res = await check(p, hit.header, signal).catch(() => null);
      drop(res);
      if (owner !== who) return null;
      if (res && asksForLogin(res)) { noteRefused(p, hit); noteAsked(p); continue; }
      if (res && isDenied(res)) {
        if (await shutsOut(p, hit, signal)) continue;
        return owner === who ? shutHere(p) : null;
      }
      if (res?.status === 429) return null;
      if (res) noteOpen(p, hit, res.status);
      return give(hit);
    }
    return null;
  } catch { return null; } finally {
    clearTimeout(timer);
    left?.removeEventListener('abort', cut);
  }
}
/** One harmless read of the address with what a call would send, after its rules changed: whether they let this Hub in by now. null:
 *  no answer that decides it. */
export async function letsInNow(p: LoginPlace): Promise<boolean | null> {
  const who = owner, ac = new AbortController(), timer = setTimeout(() => ac.abort(), CHECK_MS);
  try {
    const res = await check(p, loginFor(p)?.header ?? null, ac.signal);
    drop(res);
    const says = edgeSays(res.headers.get('x-hoody-error-code'));
    if (owner !== who || res.status === 429) return null;
    if (says === 'locked') return false;
    // A program that gives no answer was asked: the rules let the read pass. Every other word of the proxy came before them.
    return says === null || says === 'password' || says === 'noAnswer' || says === 'slow' ? true : null;
  } catch { return null; } finally { clearTimeout(timer); }
}
/** The browser was told this login for this address. */
export function noteHanded(p: LoginPlace, l: ComputerLogin): void { handed.set(keyOf(p, basic(l)), mono()); }

// ---- signing in ----

let checkRoutes: { readonly agent: Route; readonly kit: Route } | null = null;
/** The routes a check is sent as: the agent's, and one for every other program. */
export function loginCheckRoutes(): { readonly agent: Route; readonly kit: Route } {
  checkRoutes ??= {
    agent: defineRoute({ method: 'GET', path: '/health', scope: 'agent', realm: 'none', maxBytes: 4096 }),
    kit: defineRoute({ method: 'GET', path: '/api/v1/files/health', scope: 'kit', kit: 'files', index: 1, maxBytes: 4096 }),
  };
  return checkRoutes;
}
const checkPath = (p: LoginPlace): string => `/api/v1/${p.program.slice(0, p.program.lastIndexOf('-'))}/health`;
/** One harmless read of the address, with a login or without. */
function check(p: LoginPlace, header: string | null, signal?: AbortSignal | null): Promise<Response> {
  const routes = loginCheckRoutes();
  const { container, project } = p.target, at = p.program.lastIndexOf('-');
  const url = buildPortUrl(project, container, p.program.slice(0, at), p.program.slice(at + 1)) + checkPath(p);
  const init: RequestInit = { method: 'GET', headers: { Accept: 'application/json', ...(header === null ? {} : { Authorization: header }) }, credentials: 'omit', cache: 'no-store', redirect: 'manual', ...(signal ? { signal } : {}) };
  // The address is this computer's own, as its latest row names it, or nothing is sent.
  if (programOf(url, p.target) !== p.program || !mayAsk(p)) return Promise.reject(new TypeError('address'));
  const route = p.program === 'agent-1' ? routes.agent : routes.kit;
  return transport().fetch(url, init, { route, method: 'GET', path: route.path, query: {}, body: null, target: p.target });
}

export interface LoginKeep {
  readonly remember: boolean;
  /** For every computer of the project that asks. */
  readonly project: boolean;
  /** In place of every login kept for this computer (LoginPrompt.replace). */
  readonly replace?: boolean;
}
/** The computer's own login (or its project's), other than the typed one, still opens another of its programs: asked there.
 *  Without an answer it is taken to (nothing kept is lost). */
async function stillOpens(p: LoginPlace, header: string, signal: AbortSignal): Promise<boolean> {
  const c = computerOf(p), whole = keptAt(`c:${c}`) ?? keptAt(`p:${p.target.project.id}`);
  if (!whole || basic(whole) === header) return false;
  const other = whole.opened.find((x) => x !== addressOf(p) && x.startsWith(c + '/'));
  if (!other) return false;
  const res = await check({ target: p.target, program: other.slice(c.length + 1) }, basic(whole), signal).catch(() => null);
  drop(res);
  return !res || !(asksForLogin(res) || isDenied(res));
}
/** Keeps a login the address let in; `beside`: for this program only, beside the computer's own. */
function keep(p: LoginPlace, l: ComputerLogin, o: LoginKeep, beside: boolean): void {
  const c = computerOf(p), a = addressOf(p), header = basic(l);
  const slot = o.project ? `p:${p.target.project.id}` : beside ? `c:${a}` : `c:${c}`;
  if (!beside) for (const s of allSlots()) if (s !== slot && (s === `c:${c}` || s === `c:${a}` || (o.replace && s.startsWith(`c:${c}/`)))) put(s, null, false);
  put(slot, { user: l.user, password: l.password, opened: [a] }, o.remember);
  // Refused before, at any of these addresses: it is tried there again.
  for (const [x, no] of refused) if (o.project || x.startsWith(c + '/')) no.delete(header);
  for (const x of shut) if (x.endsWith('\n' + header) && (o.project || x.startsWith(c + '/'))) shut.delete(x);
  worked.add(keyOf(p, header));
  noteAsked(p);
  endLapsed(c);
  later.delete(c);
  settle((x) => (o.project ? x.target.project.id === p.target.project.id : beside ? addressOf(x) === a : computerOf(x) === c), p);
}
/** The Hub may read these computers again: nothing is wanted there, the background reads go on, and whoever waits is told. */
function settle(match: (p: LoginPlace) => boolean, also?: LoginPlace): void {
  const done = new Map<string, Target>();
  if (also) done.set(computerOf(also), also.target);
  for (const [k, x] of [...wanted]) if (match(x)) { wanted.delete(k); done.set(computerOf(x), x.target); }
  for (const t of done.values()) endAgentHold(t);
  changed();
  tell(new Set(done.keys()));
}
/** The stored logins changed (they opened after the page started, another tab saved one): addresses that waited go on. */
function revise(): void {
  if (writing || loggingOut()) return;
  const st = stored?.pref.status();
  if (st === 'ok') { unsaved.clear(); rewrites = 0; }
  // Another tab stored first: its logins stay, with this page's own on top.
  else if (st === 'conflict' && unsaved.size > 0 && rewrites < MAX_REWRITES) { rewrites++; write(); }
  const ready = [...wanted.values()].filter((p) => loginFor(p) !== null);
  if (ready.length) settle((p) => ready.includes(p));
  else changed();
}

/** Checks a typed login at the address that asked and keeps it when it was let in. Nothing is kept otherwise. */
export async function signIn(p: LoginPlace, l: ComputerLogin, o: LoginKeep): Promise<LoginTry> {
  sync();
  const who = owner, ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), CHECK_MS);
  try {
    const res = await check(p, basic(l), ac.signal);
    drop(res);
    if (owner !== who || who === null) return 'unreachable';
    if (asksForLogin(res)) return 'wrong';
    if (res.status === 429) return 'busy';
    if (isDenied(res)) return 'closed';
    if (res.status >= 500) {
      // The login is judged before the program is looked for: refused without it and not with it, it is right.
      const plain = await check(p, null, ac.signal);
      drop(plain);
      if (!asksForLogin(plain)) return 'unreachable';
    }
    const beside = !o.project && !o.replace && await stillOpens(p, basic(l), ac.signal);
    if (owner !== who) return 'unreachable';
    keep(p, l, o, beside);
    return 'ok';
  } catch { return 'unreachable'; } finally { clearTimeout(timer); }
}

/** Forgets the login used for this computer; one kept for the whole project goes for all of its computers. */
export function forgetLogin(t: Target): void {
  sync();
  const c = t.container.id, own = allSlots().filter((s) => s === `c:${c}` || s.startsWith(`c:${c}/`));
  for (const s of own.length ? own : [`p:${t.project.id}`]) put(s, null, false);
  endLapsed(c);
  for (const a of [...asked.keys()]) if (own.length === 0 || a.startsWith(c + '/')) asked.delete(a);
  changed();
}

// ---- what pages and the shell read ----

/** Where a login for this computer may be kept: its own, those of single programs, its project's. */
const slotsOfComputer = (t: Target): readonly string[] => [`c:${t.container.id}`, ...allSlots().filter((s) => s.startsWith(`c:${t.container.id}/`)), `p:${t.project.id}`];
/** The login the Hub uses for this computer, or null. */
export function loginShown(t: Target | null | undefined): LoginShown | null {
  if (!t || loggingOut()) return null;
  const c = t.container.id;
  for (const s of slotsOfComputer(t)) {
    const k = keptAt(s);
    // A project's login counts here only once this computer took it.
    if (k && (!s.startsWith('p:') || tookIt(c, k))) return { user: k.user, scope: s.startsWith('p:') ? 'project' : 'computer', remembered: !page.has(s) && book()?.pageCopy() === false };
  }
  return null;
}
function tookIt(computer: string, k: Kept): boolean {
  if (k.opened.some((x) => x.startsWith(computer + '/'))) return true;
  const header = basic(k);
  for (const x of worked) if (x.startsWith(computer + '/') && x.endsWith('\n' + header)) return true;
  return false;
}
/** The address the Hub needs a login for. `at` names a computer (any address of it), or one address of it
 *  ("<computer>/<program>", loginAt: that one or none). Without it: of the computer the shell shows, else of the only
 *  computer that asks. */
export function loginWanted(at?: string | null): LoginPlace | null {
  // A terminal has no form for it yet, so nothing there offers one.
  if (loggingOut() || !hostEnv().browserPage) return null;
  const all = [...wanted.values()];
  const of = (id: string): LoginPlace | null => all.find((p) => computerOf(p) === id) ?? null;
  if (at) return at.includes('/') ? wanted.get(at) ?? null : of(at);
  const shown = shownTarget();
  const hit = shown ? of(shown.container.id) : null;
  return hit ?? (all.length > 0 && all.every((p) => computerOf(p) === computerOf(all[0]!)) ? all[0]! : null);
}
/** "Not now" for this computer, until the page is loaded again. */
export function putOffLogin(computer: string): void { later.add(computer); changed(); }
export const loginPutOff = (computer: string): boolean => later.has(computer);
/** The login used for this address worked before and no longer does. */
export const loginLapsed = (p: LoginPlace): boolean => lapsedAt(p) !== undefined;
/** Told when computers can be read again: a login was kept (here, in another tab, or opened late), or a rule is gone. The
 *  question it gets takes a computer's id or a loginAt. */
export function onLoginSaved(fn: (computers: (at: string) => boolean) => void): () => void {
  savedListeners.add(fn);
  return () => { savedListeners.delete(fn); };
}

/** Opens the form for this address (the one place the Hub asks). */
export function openLogin(p: LoginPlace): void { ask(p, false); }
function ask(p: LoginPlace, replace: boolean): void {
  const was = replace ? undefined : lapsedAt(p), now = loginShown(p.target);
  prompt = Object.freeze({ place: p, id: prompt.id + 1, user: was?.user ?? now?.user ?? '', project: was ? was.project : now?.scope === 'project', again: was !== undefined, replace });
  changed();
}
/** The form for a computer whose login is changed from its own page: the new one takes the place of all kept for it. Checked
 *  at an address the login opened, else at one that asks. */
export function changeLogin(t: Target): void {
  const c = t.container.id;
  const seen = slotsOfComputer(t).flatMap((s) => keptAt(s)?.opened ?? []).find((x) => x.startsWith(c + '/'));
  ask(seen ? { target: t, program: seen.slice(c.length + 1) } : loginWanted(c) ?? { target: t, program: 'agent-1' }, true);
}
/** Where a call to this address signs in: `loginAt` of its rejection. */
export function loginAtOf(url: string, t: Target | null | undefined): string | undefined {
  const p = placeOf(url, t);
  return p ? addressOf(p) : undefined;
}
export function closeLogin(): void {
  if (!prompt.place) return;
  prompt = Object.freeze({ ...CLOSED, id: prompt.id });
  changed();
}
const promptNow = (): LoginPrompt => prompt;
const revNow = (): number => rev;
const listen = (fn: () => void): (() => void) => { book(); return listeners.add(fn); };
export function useLoginPrompt(): LoginPrompt { return useSyncExternalStore(listen, promptNow, promptNow); }
/** Counts the changes: a reader that asks loginWanted, loginShown or loginPutOff while it renders calls this. */
export function useLoginRev(): number { return useSyncExternalStore(listen, revNow, revNow); }

/** Back to the boot state (dispose.ts resetCoreSteps). */
export function resetComputerLogin(): void {
  owner = null;
  // resetPrefs dropped the store this object reads (prefs.ts prefsGeneration).
  stored?.off();
  stored = null;
  forgetPage();
  changed();
}
