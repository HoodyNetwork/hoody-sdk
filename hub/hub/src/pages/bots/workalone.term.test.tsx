// The terminal's twin of workalone.test.tsx and workalone.signing.test.tsx: the line about the missing sign-in and its button on
// the Bot's page and in New Bot, what the line says while the press runs, and that the agent is signed in at its end. The
// terminal has no browser to sign out in: its words name `hoody logout` (term/app/termWords.json).
import { afterAll, afterEach, beforeAll, expect, mock, test } from 'bun:test';
import path from 'node:path';
import { useSyncExternalStore } from 'react';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import signIn from '../../app/agentSignIn.strings.en.json';
import type * as SignIn from '../../core/agent-signin';
import { act, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { TERM_WORDS } from '../../term/app/termWords';
import type * as Data from './data';
import words from './parts/WorkAlone.strings.en.json';

// The press's answer comes when a test lets it, and the page's own read then shows the agent signed in. Off: as they are.
const w = { on: false, signed: false, release: null as null | (() => void), listeners: new Set<() => void>() };
const watch = (fn: () => void) => { w.listeners.add(fn); return () => { w.listeners.delete(fn); }; };
beforeAll(async () => {
  const core: typeof SignIn = { ...(await import('../../core/agent-signin')) };
  await mock.module(path.join(import.meta.dir, '../../core/agent-signin.ts'), () => ({
    ...core,
    // The sample Bot's computer is none of the sample world's, so the shell shows its own one again under the press.
    watchComputer: (...args: Parameters<typeof SignIn.watchComputer>) => (w.on ? () => undefined : core.watchComputer(...args)),
    signInAgent: (...args: Parameters<typeof SignIn.signInAgent>) => (w.on ? new Promise((done) => { w.release = () => { done({ kind: 'signedIn' }); }; }) : core.signInAgent(...args)),
  }));
  const data: typeof Data = { ...(await import('./data')) };
  await mock.module(path.join(import.meta.dir, 'data.ts'), () => ({
    ...data,
    useAgentLogin: (...args: Parameters<typeof Data.useAgentLogin>) => {
      const login = data.useAgentLogin(...args);
      const signed = useSyncExternalStore(watch, () => w.signed);
      if (!w.on) return login;
      return { out: login.out && !signed, reread: () => { w.signed = true; for (const fn of w.listeners) fn(); return Promise.resolve(true); } };
    },
  }));
});
afterAll(() => { w.on = false; });

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; Object.assign(w, { on: false, signed: false, release: null }); });
/** The page as one line: the menu beside it, borders and wrapping dropped, so a wrapped sentence reads whole. */
const flat = (frame: string): string => frame.split('\n').map((line) => line.slice(line.indexOf('│') + 1)).join(' ').replace(/[│┃▌▐█]/g, ' ').replace(/\s+/g, ' ');
const KEY = TERM_WORDS['pages/bots/parts/WorkAlone.strings.en.json']!['alone.key']!;
const NEED = `${words['alone.need']} ${KEY}`.replaceAll('{{computer}}', 'atlas');

test('the terminal\'s words: hoody logout ends the key; never that timers stop', () => {
  // What the missing sign-in costs (no work on a timer) is the sentence before it, true again once the key has ended.
  expect(KEY).toContain('hoody logout on this device ends it.');
  expect(KEY).not.toMatch(/timers? stops?/);
  // At 80x24 the line stands under a Bot's request: longer than this it pushes "1 of 2, Previous request, Next request" off the
  // screen (shot-bot-agent-out), and in New Bot ChatGPT out of the first view of the models (shot-new-bot-agent-out).
  expect(KEY.length).toBeLessThanOrEqual(101);
  // The shared box and the message to a Bot on another computer name it too: the terminal's Hub has no sign-out of its own.
  const box = TERM_WORDS['app/agentSignIn.strings.en.json']!;
  for (const text of [box['signin.hint'], box['signin.hint.own'], TERM_WORDS['pages/bots/parts/Peers.strings.en.json']!['peers.msg.signInBody']]) {
    // "ends", not "expires": the terminal keeps 8 keys, and a new start deletes the oldest (boot-keys.ts).
    expect(text).toContain('until you sign out with hoody logout on this device or its key ends (Keys page).');
  }
});

for (const [what, at] of [['the Bot\'s page', '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief'], ['New Bot', '/bots?drawer=new&initial=c-atlas']] as const) {
  test(`${what}: the line and its button, once`, async () => {
    s = await renderPage({ page: 'bots', fx: 'agentSignInEnded', path: at, cols: 120, rows: 50 });
    const frame = await s.settle();
    const parts = flat(frame).split(words['alone.press']);
    expect(parts, frame).toHaveLength(2);
    // The button stands at the end of the sentence's first line: without it the sentence reads whole.
    expect(parts.join(' ').replace(/\s+/g, ' '), frame).toContain(NEED);
    expect(s.failures).toEqual([]);
  }, 180_000);

  test(`${what}: nothing for a signed-in agent`, async () => {
    s = await renderPage({ page: 'bots', fx: 'idle', path: at, cols: 120, rows: 50 });
    const frame = await s.settle();
    expect(flat(frame)).not.toContain(words['alone.press']);
  }, 180_000);

  test(`${what}: the press says that the sign-in runs, then that the agent is signed in`, async () => {
    w.on = true;
    s = await renderPage({ page: 'bots', fx: 'agentSignInEnded', path: at, cols: 120, rows: 50, settleMs: 5000 });
    await s.settle();
    const r = s.renderer as unknown as { root: never; stdin: never };
    // New Bot stands over the list, whose own notice has a button with the same words: the drawer's is the last one.
    const button = queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), 'button', { name: words['alone.press'] }).at(-1);
    act(button!, 'press');
    let frame = await s.settle();
    expect(flat(frame), frame).toContain(signIn['signin.busy']);
    expect(w.release).not.toBeNull();
    w.release!();
    frame = await s.settle();
    expect(flat(frame), frame).not.toContain(signIn['signin.busy']);
    expect(flat(frame), frame).not.toContain(words['alone.press']);
    // The toast wraps in its narrow box beside the page: its first line.
    expect(flat(frame), frame).toContain('✓ The agent on atlas is signed');
    expect(s.failures).toEqual([]);
  }, 180_000);
}
