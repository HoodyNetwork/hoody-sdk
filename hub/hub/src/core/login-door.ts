// login-door.ts: a program's own page opens (a frame in the Hub, a tab of its own) without the browser asking for the
// computer's login again.
//
// Contract, in plain words:
//   - No request of a frame or a tab can carry a header of the Hub's. So before one opens, the browser itself is told the
//     login of that address (web-login.ts), and the page then opens at its plain address: no link, frame, address bar or
//     history ever holds a login.
//   - Only where a question can come (computer-login.ts mayBeAsked): one of the computer's programs asked lately, or its row
//     doesn't say that it has no access rules. Everywhere else a page opens at once, as it always did, with no request more:
//     also while the Hub loads and no list came yet, where this browser remembers that the computer had no rules. What it
//     does not know, waits for the list, which is on its way then.
//   - The address is read first, with the login the Hub keeps for it: a wrong one is never handed over, and 'asks' says
//     that the Hub has none that opens it (a frame then shows Sign in: kit states/ProgramDoor.tsx). 'shut' says that the access
//     rules let this Hub in with no login at all: noted for shut-out.ts, and the frame's place says why.
//   - An address alone proves nothing: a project's login goes only to a computer the Hub knows to be in that project (its
//     row, or a program of it that this login opened before), and nothing goes where a row names another project.
//   - A program's page calls other programs of its computer (SIBLINGS): each is an address of its own to a browser, so each
//     is told too, where a login is kept for it. The page waits for them a moment only, and nobody is asked for them.
//   - It ends: the wait for the list after ROW_MS, the address's reads CUT_MS later (both computer-login.ts loginToHand), the
//     telling after HAND_MS. Whatever fails, the page opens and says so itself.
//   - A tab opens in the press itself (host-env.ts openTab), blank until the browser knows. Links are caught in one place
//     (watchProgramLinks), whatever draws them: a plain press always, the others (the middle button, Ctrl, Cmd, Shift) only
//     until the browser knows the login or the address was seen to need none; from then on it opens them in its own way. Its
//     own menu gives time enough.
//   - What the browser was told it keeps until it is closed, like a login typed into its own box: Forget and signing out
//     end what the Hub sends, not that.
import { browserKnows, loginAtOf, loginKeptFor, loginToHand, mayBeAsked, noteHanded, type LoginPlace } from './computer-login';
import { hostEnv, openTab, setLoginHand, setTabDoor } from './host-env';
import { buildPortUrl, programOf, targetOfPortUrl } from './hosts';

const HAND_MS = 3_000;
const SIBLING_MS = 1_500;

/** The other programs a program's own page calls, by the number of its address. */
const SIBLINGS: Readonly<Record<string, (n: number) => readonly string[]>> = {
  // Its viewer reads the computer's notifications of that display.
  display: (n) => [`notifications-${n}`],
  // Desktop N shows display 1600 + N, a browser N display 500 + N (run-open/kitRoutes.ts).
  desktop: (n) => [`display-${1600 + n}`, `notifications-${1600 + n}`],
  browser: (n) => [`display-${500 + n}`, `notifications-${500 + n}`],
  // The editor's address leads to the port its instance listens on.
  code: (n) => [`http-${60000 + n}`],
  notes: () => ['agent-1'],
  vm: () => ['agent-1'],
};

function placeOf(url: string): LoginPlace | null {
  const t = targetOfPortUrl(url), program = t && programOf(url, t);
  return program ? { target: t, program, loose: true } : null;
}
function siblingsOf(p: LoginPlace): readonly LoginPlace[] {
  const at = p.program.lastIndexOf('-');
  return (SIBLINGS[p.program.slice(0, at)]?.(Number(p.program.slice(at + 1))) ?? []).map((program) => ({ ...p, program }));
}

/** The address as a refused call names it (`loginAt`), or undefined for anything else than a computer's program. */
export function doorAt(url: string): string | undefined {
  return loginAtOf(url, targetOfPortUrl(url));
}
/** Whether openReady has anything to do for this address. False: open it at once. */
export function doorNeeded(url: string): boolean {
  const p = hostEnv().handLogin ? placeOf(url) : null;
  return p !== null && mayBeAsked(p);
}

setLoginHand(async (host, path, user, password) => (await import('./web-login')).handLogin(host, path, user, password));

/** What the promise gives, or `late` when it takes longer or fails. */
function within<T>(ms: number, p: Promise<T>, late: T): Promise<T> {
  return new Promise((r) => {
    const timer = setTimeout(r, ms, late);
    void p.catch(() => late).then((v) => { clearTimeout(timer); r(v); });
  });
}
/** What an address says before its page opens: 'asks' for a login the Hub does not have; 'shut': its access rules keep the Hub out
 *  whatever login it has, so the page there would be the proxy's bare refusal. */
export type DoorSays = 'open' | 'asks' | 'shut';
/** One address: read, and the browser told what opens it. `left`: whoever waited may be gone, then nothing is told. */
async function ready(p: LoginPlace, left: AbortSignal | undefined, sibling: boolean): Promise<DoorSays> {
  const l = await loginToHand(p, left, sibling);
  if (l === 'asks' || l === 'shut') return l;
  const hand = l && !l.handed && !left?.aborted ? hostEnv().handLogin : undefined;
  if (l && hand) {
    const at = p.program.lastIndexOf('-');
    const u = new URL(buildPortUrl(p.target.project, p.target.container, p.program.slice(0, at), p.program.slice(at + 1)));
    // Not told (no answer in time, or that part of the Hub did not load): the next opening tries again.
    if (await within(HAND_MS, hand(u.hostname, l.path, l.user, l.password), false)) noteHanded(p, l);
  }
  return 'open';
}
/** Settles once the browser can open this address by itself, or with why it can't (DoorSays). */
export async function openReady(url: string, signal?: AbortSignal): Promise<DoorSays> {
  const p = !signal?.aborted && doorNeeded(url) ? placeOf(url) : null;
  if (!p) return 'open';
  const go = (x: LoginPlace): Promise<DoorSays> => ready(x, signal, x !== p).catch(() => 'open' as const);
  const others = new Map<string, Promise<unknown>>();
  const startOthers = (): void => { for (const x of siblingsOf(p)) if (!others.has(x.program) && loginKeptFor(x)) others.set(x.program, go(x)); };
  const main = go(p);
  startOthers();
  const found = await main;
  if (found !== 'open') return found;
  // The computer's row may have come only now, and the project's login with it.
  startOthers();
  // One that is still starting keeps nobody waiting.
  await within(SIBLING_MS, Promise.all(others.values()), []);
  return found;
}

const keptFor = (url: string): LoginPlace | null => {
  const p = doorNeeded(url) ? placeOf(url) : null;
  return p !== null && loginKeptFor(p) ? p : null;
};
// A tab without a login the Hub knows opens as it always did: the browser asks in that tab.
setTabDoor((url) => (keptFor(url) ? openReady(url).then(() => undefined) : null));

/** Every link of the page that opens a program in a tab of its own goes through the door. Returns the end of it. */
export function watchProgramLinks(doc: Document): () => void {
  const linkOf = (e: Event): { readonly url: string; readonly p: LoginPlace } | null => {
    const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[href]') : null;
    const p = a?.target === '_blank' && a.getAttribute('aria-disabled') !== 'true' ? keptFor(a.href) : null;
    return a && p ? { url: a.href, p } : null;
  };
  const click = (e: MouseEvent): void => {
    // With Alt the browser saves the address; the right button's own click opens nothing.
    if (e.altKey || e.button > 1) return;
    const l = linkOf(e), plain = e.button === 0 && !(e.ctrlKey || e.metaKey || e.shiftKey);
    if (!l || (!plain && browserKnows(l.p))) return;
    e.preventDefault();
    openTab(l.url, 'noopener,noreferrer');
  };
  const menu = (e: Event): void => {
    const l = linkOf(e);
    if (l) void openReady(l.url);
  };
  // On the way down: many a row keeps its clicks to itself.
  const all = [['click', click], ['auxclick', click], ['contextmenu', menu]] as const;
  for (const [type, f] of all) doc.addEventListener(type, f, true);
  return () => { for (const [type, f] of all) doc.removeEventListener(type, f, true); };
}
