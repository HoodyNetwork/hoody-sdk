// AI models, Claude Code's typed setup in the terminal. "Open a terminal to sign in" types the command
// into a terminal on the computer; the web shows that terminal inline (the Board's Frame, an iframe) with a splitter under
// it. A terminal draws no iframe, so the block was an empty box, a "Resize the setup terminal" splitter that resized
// nothing, and words pointing at "the terminal below". Here: no frame, no splitter, words saying where the command runs,
// and Open in a new tab (the computer's terminal, handed outside the Hub) with Check again.
//   - The page test (the page's fixture, the terminal's words): the page fixture's computer names no routing node, so the
//     page builds no address for the setup terminal there and offers no Open in a new tab (the web's fixture neither).
//   - The section test: a computer with its routing node, as a real one has, so the address is built: no splitter, and
//     Open in a new tab hands the share address outside.
//   - The sign-in link and the code field are the terminal Hub's too: the link is read from the setup terminal's output
//     and shown here (Open sign-in page hands it outside the Hub, whole), and the code is typed for the person. No frame
//     is drawn, so the command is typed at once: nothing waits for a screen to attach.
import { afterEach, expect, test } from 'bun:test';
import '../../term/env/router-globals';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/history';
import { createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import type { providers, Target } from '@core';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { setProxyDomain } from '../../core/hosts';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { parseSearch, stringifySearch } from '../../term/app/router';
import { beginTermSession, type TermSession } from '../../term/env/session';
import { FocusRoot } from '../../term/prim';
import { act, queryAllByRole, semanticsOf, type Role, type SemRoot } from '../../term/prim/semantics';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { CALLBACK, MARK_PASTE, MARK_URL } from './agyLink';
import type { Api } from './api';
import { claudeOf, COMMANDS } from './logic';
import { AgySignInAssist, ClaudeSection } from './parts/Claude';
import { AiProvider, type AiCtx } from './parts/ctx';
import strings from './strings.en.json';

let s: PageSession | null = null;
let t: TestTerm | null = null;
let host: TermSession | null = null;
afterEach(() => { s?.close(); s = null; t?.renderer.destroy(); t = null; host?.end(); host = null; setProxyDomain(null); });

const flat = (f: string) => f.replace(/[│┃]/g, ' ').replace(/\s+/g, ' ');

test('the page: the typed sign-in says where it runs; no dead splitter; Check again', async () => {
  s = await renderPage({ page: 'ai', path: '/ai/models?section=claude', fx: 'claudeSignedOut', cols: 120, rows: 40, settleMs: 3000 });
  const nodes = (role: Role, name: string | RegExp) => {
    const r = s!.renderer as unknown as { root: never; stdin: never };
    return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), role, { name });
  };
  const until = async (ok: (f: string) => boolean, ms = 20_000): Promise<string> => {
    const end = performance.now() + ms;
    while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
    return s!.frame;
  };
  await until(() => nodes('button', strings['claude.signIn']).length > 0);
  const [open] = nodes('button', strings['claude.signIn']);
  expect(open, s.frame).toBeDefined();
  act(open!, 'press');
  await s.settle();
  const f = await until((x) => x.includes(strings['claude.typedTitle']));
  expect(f).toContain(strings['claude.typedTitle']);
  expect(nodes('separator', strings['claude.termResize'])).toEqual([]);
  expect(flat(f)).toContain('running in a terminal on the computer');
  expect(flat(f)).not.toContain('terminal below');
  expect(nodes('button', strings['claude.check']).length, f).toBeGreaterThan(0);
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
  expect(f).not.toContain('could not be drawn');
}, 180_000);

// The section alone, on a computer that has its routing node (the web's Claude.test.tsx mounts it the same way).
type Settled = providers.Settled<unknown>;
const ok = (body: unknown = {}): Settled => ({ ok: true, body });
const A: Target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'sv1' } };
const acpBody = (): Settled =>
  ok({ status: 'ok', report: { agents: [{ name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_out', enabled: true, startable: true, setup_user: 'ada', install_hint: COMMANDS.install, login_hint: COMMANDS.login }] } });
const LINK = 'https://claude.com/cai/oauth/authorize?code=true&client_id=11111111-2222-4333-8444-555555555555&response_type=code&redirect_uri=https%3A%2F%2Fplatform.claude.com%2Foauth%2Fcode%2Fcallback&state=ZyXwVuTsRqPoNmLkJiHgFeDcBa9876543210_-ZyXwV';
const SHELL: ShellData = { realms: [], realmId: 'global', computers: [{ id: 'c1', name: 'atlas' }], computerId: 'c1' };

function mounted(api: Api, body: ReactNode = <ClaudeSection />): ReactNode {
  const ctx = {
    m: { computer: { id: 'c1', name: 'atlas' }, target: A, realm: 'global', realmIds: [], claude: claudeOf(acpBody(), null), acpDefaultCap: true, loads: { claude: 'ok' } },
    api, env: {}, reload: () => undefined, connect: () => undefined, goto: () => undefined,
  } as unknown as AiCtx;
  const root = createRootRoute({ component: () => <ShellDataProvider value={SHELL}><AiProvider value={ctx}>{body}</AiProvider></ShellDataProvider> });
  const index = createRoute({ getParentRoute: () => root, path: '/', component: () => null });
  const router = createRouter({ routeTree: root.addChildren([index]), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://hub.term', parseSearch, stringifySearch } as never);
  return <QueryClientProvider client={new QueryClient()}><FocusRoot><RouterProvider router={router as never} /></FocusRoot></QueryClientProvider>;
}

test('the section on a routable computer: no splitter; Open in a new tab hands the terminal\'s address outside; Check again', async () => {
  setProxyDomain('computers.cloud.test');
  const opened: string[] = [];
  const typed: Array<[string, boolean | undefined]> = [];
  let listed = 0;
  host = beginTermSession({ openExternal: (u) => { opened.push(u); } });
  const api = {
    termCaps: async () => ok(),
    termCreate: async (n: number) => ok({ status: 'ok', terminal_id: String(n), incarnation: 'inc-1' }),
    termWait: async () => ok(),
    termWrite: async (_o: unknown, input: string, enter?: boolean) => { typed.push([input, enter]); return ok(); },
    termSessions: async () => { listed += 1; return ok([]); },
    termRaw: async () => ok(`ada@atlas:~$ claude auth login\r\nIf the browser didn't open, visit: \u001b[34m${LINK}\u001b[39m\r\nPaste code here if prompted > `),
    termDelete: async () => ok(),
    acp: async () => acpBody(),
  } as unknown as Api;
  t = await drawTest(mounted(api), { width: 120, height: 40 });
  const first = await t.settle();
  const nodes = (role: Role, name: string | RegExp) => queryAllByRole(semanticsOf(t!.renderer as unknown as SemRoot), role, { name });
  const [signIn] = nodes('button', strings['claude.signIn']);
  expect(signIn, first).toBeDefined();
  act(signIn!, 'press');
  let f = await t.settle();
  for (let i = 0; i < 20 && !f.includes(strings['claude.typedTitle']); i++) f = await t.settle();
  expect(f).toContain(strings['claude.typedTitle']);
  // The web's splitter sizes the inline terminal; a terminal draws no frame, so there is nothing to size.
  expect(nodes('separator', strings['claude.termResize'])).toEqual([]);
  expect(nodes('button', strings['claude.check']).length, f).toBeGreaterThan(0);
  const tab = nodes('link', strings['claude.termTab']);
  expect(tab.length, f).toBe(1);
  act(tab[0]!, 'press');
  const after = await t.settle();
  expect(opened, after).toHaveLength(1);
  expect(opened[0]).toMatch(/^https:\/\/[^/]+\.sv1\.computers\.cloud\.test\//);
  // The address holds the computer's ids: never drawn.
  expect(after).not.toContain('computers.cloud.test');
  // No frame here, so the command went in at once (the terminal list was never asked for an attached screen).
  expect(typed[0]).toEqual([COMMANDS.login, undefined]);
  expect(listed).toBe(0);
  // The sign-in link, read from the terminal's output: shown with its copy, and Open sign-in page hands it outside whole.
  let g = after;
  for (let i = 0; i < 40 && nodes('link', strings['claude.linkOpen']).length === 0; i++) { await new Promise((r) => setTimeout(r, 250)); g = await t.settle(); }
  const openLink = nodes('link', strings['claude.linkOpen']);
  expect(openLink.length, g).toBe(1);
  expect(g).toContain(strings['claude.link']);
  act(openLink[0]!, 'press');
  await t.settle();
  expect(opened[1]).toBe(LINK);
  // The code field and its Send.
  expect(nodes('textbox', strings['claude.code']).length, g).toBe(1);
  expect(nodes('button', strings['claude.codeSend']).length, g).toBe(1);
  // A code typed in the field and Send pressed: the code is written once with no Enter of its own, then Enter as a
  // key of its own. The terminal's last line is Claude's prompt for the code, so it is typed.
  const CODE = 'AbCdEfGhIjKlMnOpQrStUvWx0123456789-_#ZyXwVuTsRqPoNmLk';
  act(nodes('textbox', strings['claude.code'])[0]!, 'type', CODE);
  await t.settle();
  act(nodes('button', strings['claude.codeSend'])[0]!, 'press');
  for (let i = 0; i < 40 && typed.length < 3; i++) { await new Promise((r) => setTimeout(r, 250)); await t.settle(); }
  expect(typed.slice(1)).toEqual([[CODE, false], ['\r', false]]);
  g = await t.settle();
  expect(g).toContain(strings['claude.codeSent'].slice(0, 16));
  expect(g).not.toContain(CODE);
}, 120_000);

// Enter in the code field sends the code, as Send code does: not from an empty field, and once while it is being sent.
const GOOGLE = `https://accounts.google.com/o/oauth2/v2/auth?client_id=1234-abc.apps.googleusercontent.com&redirect_uri=${encodeURIComponent(CALLBACK)}&response_type=code&scope=openid&state=s123`;
const AGY = "'/usr/local/bin/hoody-claude-acp' agy login";
for (const [name, label, code, sent, printed] of [
  ['Claude Code', strings['claude.code'], 'AbCdEfGhIjKlMnOpQrStUvWx0123456789-_#ZyXwVuTsRqPoNmLk', strings['claude.codeSent'], `ada@atlas:~$ claude auth login\r\nIf the browser didn't open, visit: ${LINK}\r\nPaste code here if prompted > `],
  ['Antigravity', strings['agy.code'], '4/0AeanS0abcDEF_ghi', strings['agy.codeSent'], `${AGY}\r\n${MARK_URL} ${GOOGLE}\r\n${MARK_PASTE}\r\n`],
] as const) {
  test(`${name}: Enter in the code field sends the code once, and nothing from an empty field`, async () => {
    setProxyDomain('computers.cloud.test');
    host = beginTermSession({ openExternal: () => undefined });
    const typed: string[] = [];
    const api = {
      termCaps: async () => ok(),
      termCreate: async (n: number) => ok({ status: 'ok', terminal_id: String(n), incarnation: 'inc-1' }),
      termWait: async () => ok(),
      termWrite: async (_o: unknown, input: string) => { typed.push(input); await new Promise((r) => setTimeout(r, 100)); return ok(); },
      termSessions: async () => ok([]),
      termRaw: async () => ok(printed),
      termDelete: async () => ok(),
      acp: async () => acpBody(),
    } as unknown as Api;
    const agy = name === 'Antigravity';
    t = await drawTest(mounted(api, agy ? <AgySignInAssist term={{ owned: { n: 4242, inc: 'i1' }, api }} command={AGY} nap={(ms) => new Promise((r) => setTimeout(r, Math.min(ms, 20)))} held={false} onUnknown={() => undefined} /> : undefined), { width: 120, height: 40 });
    await t.settle();
    const nodes = (role: Role, n: string | RegExp) => queryAllByRole(semanticsOf(t!.renderer as unknown as SemRoot), role, { name: n });
    const until = async (done: () => boolean) => { for (let i = 0; i < 80 && !done(); i++) { await new Promise((r) => setTimeout(r, 100)); await t!.settle(); } };
    if (!agy) act(nodes('button', strings['claude.signIn'])[0]!, 'click');
    await until(() => nodes('link', strings['claude.linkOpen']).length > 0);
    const before = typed.length;
    act(nodes('textbox', label)[0]!, 'focus');
    await t.settle();
    t.mockInput.pressEnter();
    await new Promise((r) => setTimeout(r, 400));
    await t.settle();
    expect(typed.length).toBe(before);
    await t.mockInput.typeText(code);
    await t.settle();
    t.mockInput.pressEnter();
    t.mockInput.pressEnter();
    await until(() => flat(t!.captureCharFrame()).includes(sent.slice(0, 16)));
    expect(typed.slice(before)).toEqual([code, '\r']);
    const f = await t.settle();
    expect(flat(f)).toContain(sent.slice(0, 16));
    expect(f).not.toContain(code);
    // The field is empty again and still has the keyboard.
    expect(nodes('textbox', label)[0]!.states.focused, f).toBe(true);
  }, 60_000);

  test(`${name}: the link that comes while a code is being typed leaves the cursor where it is`, async () => {
    setProxyDomain('computers.cloud.test');
    host = beginTermSession({ openExternal: () => undefined });
    const typed: string[] = [];
    // Until then the terminal shows the command alone.
    let linked = false;
    const api = {
      termCaps: async () => ok(),
      termCreate: async (n: number) => ok({ status: 'ok', terminal_id: String(n), incarnation: 'inc-1' }),
      termWait: async () => ok(),
      termWrite: async (_o: unknown, input: string) => { typed.push(input); return ok(); },
      termSessions: async () => ok([]),
      termRaw: async () => ok(linked ? printed : printed.slice(0, printed.indexOf('\r\n') + 2)),
      termDelete: async () => ok(),
      acp: async () => acpBody(),
    } as unknown as Api;
    const agy = name === 'Antigravity';
    t = await drawTest(mounted(api, agy ? <AgySignInAssist term={{ owned: { n: 4242, inc: 'i1' }, api }} command={AGY} nap={(ms) => new Promise((r) => setTimeout(r, Math.max(100, Math.min(ms, 200))))} held={false} onUnknown={() => undefined} /> : undefined), { width: 120, height: 40 });
    await t.settle();
    const nodes = (role: Role, n: string | RegExp) => queryAllByRole(semanticsOf(t!.renderer as unknown as SemRoot), role, { name: n });
    const until = async (done: () => boolean) => { for (let i = 0; i < 80 && !done(); i++) { await new Promise((r) => setTimeout(r, 100)); await t!.settle(); } };
    if (!agy) act(nodes('button', strings['claude.signIn'])[0]!, 'click');
    await until(() => nodes('textbox', label).length > 0);
    const before = typed.length;
    act(nodes('textbox', label)[0]!, 'focus');
    await t.settle();
    // The code without its second character, the cursor right after the first.
    await t.mockInput.typeText(code[0]! + code.slice(2));
    await t.settle();
    for (let i = 0; i < code.length - 2; i++) t.mockInput.pressArrow('left');
    await t.settle();
    expect(nodes('link', strings['claude.linkOpen'])).toEqual([]);
    linked = true;
    await until(() => nodes('link', strings['claude.linkOpen']).length > 0);
    const f = await t.settle();
    expect(nodes('link', strings['claude.linkOpen']), f).toHaveLength(1);
    expect(nodes('textbox', label)[0]!.states.focused, f).toBe(true);
    await t.mockInput.typeText(code[1]!);
    await t.settle();
    t.mockInput.pressEnter();
    await until(() => typed.length >= before + 2);
    expect(typed.slice(before)).toEqual([code, '\r']);
  }, 60_000);
}

// The connect drawer in a 120-column terminal Hub is 77 columns wide. Beside the masked code field, Send code was
// pushed under it after a mouse press (as the shot presses) and past the drawer's visible rows: the action was hidden.
// The terminal Hub stacks them: Send code has the row right under the field, drawn on screen above the drawer's foot,
// with the long form of the link (the tallest) shown above it.
test.each([[120, 40], [120, 60]])('the connect drawer at %ix%i: Send code is drawn right under the code field, on screen', async (cols, rows) => {
  s = await renderPage({ page: 'ai', path: '/ai/models?connect=anthropic', fx: 'claudeSignedOut', cols, rows, settleMs: 3000 });
  const nodes = (role: Role, name: string | RegExp) => {
    const r = s!.renderer as unknown as { root: never; stdin: never };
    return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), role, { name });
  };
  const until = async (ok: () => boolean, ms = 30_000): Promise<string> => {
    const end = performance.now() + ms;
    while (!ok() && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
    return s!.frame;
  };
  await until(() => nodes('button', strings['claude.signIn']).length > 0);
  const press = nodes('button', strings['claude.signIn']);
  act(press[press.length - 1]!, 'click');
  const g = await until(() => nodes('textbox', strings['claude.code']).length > 0 && nodes('link', strings['claude.linkOpen']).length > 0);
  const [field] = nodes('textbox', strings['claude.code']);
  const [send] = nodes('button', strings['claude.codeSend']);
  expect(field, g).toBeDefined();
  expect(send, g).toBeDefined();
  expect(send!.box[1], g).toBe(field!.box[1] + 1);
  expect(send!.box[0] + send!.box[2], g).toBeLessThanOrEqual(cols);
  // On screen: the frame's own rows show the button, above the drawer's foot (Back, Close).
  const lines = g.split('\n');
  const at = lines.findIndex((r) => r.includes(`[${strings['claude.codeSend']}]`));
  const foot = lines.findIndex((r) => r.includes('[Back]'));
  expect(at, g).toBeGreaterThan(-1);
  expect(foot, g).toBeGreaterThan(at);
  // The row above it is the code field's. The press removed Sign in from under the focus, which was handed on to the
  // step's first stop, the field: it is drawn focused (the heavy rail and a caret, not its idle fill).
  expect(field!.box[1], g).toBe(at - 1);
  expect(field!.states.focused, g).toBe(true);
  expect(lines[at - 1], g).toMatch(/┃\s/);
  expect(s.failures).toEqual([]);
}, 180_000);

// A 77-column, 24-row terminal: the sign-in step with the link Claude Code prints now (the short form), the code field
// and Send code on the row under it, all on one screen.
test('the sign-in step at 77x24: Send code is on screen, right under the code field', async () => {
  setProxyDomain('computers.cloud.test');
  host = beginTermSession({ openExternal: () => undefined });
  const SHORT = `https://claude.ai/oauth/authorize?z-${'Ab0-Cd1_Ef2Gh3Ij4Kl5Mn6Op7Qr8St9Uv-Wx_Yz0Ab'}`;
  const api = {
    termCaps: async () => ok(),
    termCreate: async (n: number) => ok({ status: 'ok', terminal_id: String(n), incarnation: 'inc-1' }),
    termWait: async () => ok(),
    termWrite: async () => ok(),
    termSessions: async () => ok([]),
    termRaw: async () => ok(`ada@atlas:~$ claude auth login\r\nIf the browser didn't open, visit:\r\n${SHORT}\r\nPaste code here if prompted > `),
    termDelete: async () => ok(),
    acp: async () => acpBody(),
  } as unknown as Api;
  t = await drawTest(mounted(api), { width: 77, height: 24 });
  await t.settle();
  const nodes = (role: Role, name: string | RegExp) => queryAllByRole(semanticsOf(t!.renderer as unknown as SemRoot), role, { name });
  act(nodes('button', strings['claude.signIn'])[0]!, 'click');
  let g = await t.settle();
  for (let i = 0; i < 40 && nodes('link', strings['claude.linkOpen']).length === 0; i++) { await new Promise((r) => setTimeout(r, 250)); g = await t.settle(); }
  const lines = g.split('\n');
  const at = lines.findIndex((r) => r.includes(`[${strings['claude.codeSend']}]`));
  expect(at, g).toBeGreaterThan(-1);
  // The row above it is the code field's, focused (the focus of the removed Sign in button was handed on to it).
  const [field] = nodes('textbox', strings['claude.code']);
  expect(field!.box[1], g).toBe(at - 1);
  expect(field!.states.focused, g).toBe(true);
  expect(lines[at - 1], g).toMatch(/^┃\s/);
  expect(lines[at - 2], g).toContain(strings['claude.code']);
  const [send] = nodes('button', strings['claude.codeSend']);
  expect(send!.box[1], g).toBeLessThan(24);
  expect(send!.box[0] + send!.box[2], g).toBeLessThanOrEqual(77);
}, 90_000);
