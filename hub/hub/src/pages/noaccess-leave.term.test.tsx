// Every page whose access-key (or realm sign-in) session cannot use it offers one way out, the kit NoAccessState's
// `signOut`: in the terminal that is the account menu's Leave the Hub (the shell's signOut leaves the Hub there and never
// signs the CLI out), and never the web's "Sign out". One kit state, so no page can drift to its own words again.
// Leave never takes the focus by itself: keys that arrive before the person has gone to it (a second Enter, a search
// typed as "/my domain" and Enter, in one stdin read) never leave the Hub. Tab reaches it, and Enter there leaves.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Each page draws Leave the Hub once, unfocused, and no Sign out | '<page>: an access-key session's way out is …' |
// | 2 | "\r\r" in one read never leaves | '<page>: two Enters in one read never leave' |
// | 3 | "/my domain\r" in one read never leaves | '<page>: a typed search and Enter in one read never leave' |
// | 4 | Tab to Leave, then Enter, leaves (quits, or asks first) | '<page>: Tab to Leave and Enter leaves' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../scripts/term/render';
import { focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../term/prim/semantics';
import { loggingOut } from '@core/ctx';
import kitStates from '@kit/states/strings.en.json';
import shellStrings from '../shell/strings.en.json';

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
afterEach(() => { s?.close(); s = null; });

// The kit state's terminal word: the account menu's Leave (notifications/token-leave.term.test.tsx pins them equal).
const LEAVE = kitStates['recipe.noAccess.leave'];
// What leaving draws when work is at stake (QuitPrompt); with none the shell quits at once.
const ASKED = [shellStrings['leave.title'], shellStrings['leave.unsavedTitle']];
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const buttons = (name: string): SemNode[] => queryAllByRole(tree(), 'button', { name });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** One stdin chunk, as a terminal delivers keys that arrive together. */
const oneRead = (bytes: string): void => { (s!.renderer as unknown as { stdin: { emit(e: 'data', b: Buffer): unknown } }).stdin.emit('data', Buffer.from(bytes)); };

const PAGES: readonly [page: string, fx: string, path: string][] = [
  ['account', 'access-key', '/account'],
  ['domains', 'accessKey', '/domains'],
  ['vault', 'accessKey', '/vault'],
  ['referrals', 'token', '/referrals'],
  ['notifications', 'access-key', '/notifications'],
  ['support', 'token', '/support'],
];

/** Draws the page until its Leave is drawn; the quits counted from then on. */
async function open(page: string, fx: string, path: string): Promise<{ quits: string[]; frame: string }> {
  const quits: string[] = [];
  s = await renderPage({ page, fx, cols: 100, rows: 30, path, onQuit: () => { quits.push('quit'); } });
  let frame = await s.settle();
  for (let i = 0; i < 20 && buttons(LEAVE).length === 0; i++) frame = await s.settle();
  expect(buttons(LEAVE).length, frame).toBe(1);
  return { quits, frame };
}

/** Settles a few turns, then: the Hub did not quit, did not ask to, and no sign-out ran. */
async function stayed(quits: string[]): Promise<void> {
  let frame = await s!.settle();
  for (let i = 0; i < 4; i++) { await pause(50); frame = await s!.settle(); }
  expect(quits, frame).toEqual([]);
  for (const a of ASKED) expect(frame, frame).not.toContain(a);
  expect(loggingOut()).toBe(false);
}

for (const [page, fx, path] of PAGES) {
  test(`${page}: an access-key session's way out is ${LEAVE}, unfocused, never Sign out`, async () => {
    const { frame } = await open(page, fx, path);
    // `focused` is set only on the focused node.
    expect(buttons(LEAVE)[0]!.states.focused === true, frame).toBe(false);
    expect(buttons(kitStates['recipe.noAccess.signOut']).length, frame).toBe(0);
  }, 120_000);

  test(`${page}: two Enters in one read never leave`, async () => {
    const { quits } = await open(page, fx, path);
    oneRead('\r\r');
    await stayed(quits);
  }, 120_000);

  test(`${page}: a typed search and Enter in one read never leave`, async () => {
    const { quits } = await open(page, fx, path);
    oneRead('/my domain\r');
    await stayed(quits);
  }, 120_000);

  test(`${page}: Tab to Leave and Enter leaves`, async () => {
    const { quits } = await open(page, fx, path);
    for (let i = 0; i < 200 && focusedNode(tree())?.name !== LEAVE; i++) await s!.keys.press('tab');
    expect(focusedNode(tree())?.name).toBe(LEAVE);
    await s!.keys.press('enter');
    let frame = await s!.settle();
    for (let i = 0; i < 20 && quits.length === 0 && !ASKED.some((a) => frame.includes(a)); i++) { await pause(50); frame = await s!.settle(); }
    expect(quits.length === 1 || ASKED.some((a) => frame.includes(a)), frame).toBe(true);
    expect(loggingOut()).toBe(false);
  }, 120_000);
}
