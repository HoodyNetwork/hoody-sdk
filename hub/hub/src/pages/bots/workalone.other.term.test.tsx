// The terminal's twin of workalone.test.tsx and workalone.read.test.tsx for an agent that another account holds: the command to
// copy, Check again, and that both stay on a change of tab, where the terminal draws the line in another place.
import { afterAll, afterEach, beforeAll, expect, mock, test } from 'bun:test';
import path from 'node:path';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { AGENT_SIGN_OUT } from '../../app/AgentSignIn.pure';
import signIn from '../../app/agentSignIn.strings.en.json';
import type * as SignIn from '../../core/agent-signin';
import { act, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import { copiesOf } from '../../term/prim/testing';
import words from './parts/WorkAlone.strings.en.json';
import strings from './strings.en.json';

// What the agent answers to the press, and to Check again. Off: as they are.
const w = { on: false, says: 'account' as SignIn.AgentLogin, checks: 0 };
beforeAll(async () => {
  const core: typeof SignIn = { ...(await import('../../core/agent-signin')) };
  await mock.module(path.join(import.meta.dir, '../../core/agent-signin.ts'), () => ({
    ...core,
    // The sample Bot's computer is none of the sample world's, so the shell shows its own one again under the press.
    watchComputer: (...args: Parameters<typeof SignIn.watchComputer>) => (w.on ? () => undefined : core.watchComputer(...args)),
    signInAgent: (...args: Parameters<typeof SignIn.signInAgent>) => (w.on ? Promise.resolve({ kind: 'notAllowed', reason: 'otherAccount' }) : core.signInAgent(...args)),
    agentReplaceOffer: (...args: Parameters<typeof SignIn.agentReplaceOffer>) => (w.on ? Promise.resolve(false) : core.agentReplaceOffer(...args)),
    checkAgentLogin: (...args: Parameters<typeof SignIn.checkAgentLogin>) => { if (!w.on) return core.checkAgentLogin(...args); w.checks++; return Promise.resolve(w.says); },
  }));
});
afterAll(() => { w.on = false; });

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; w.on = false; });
/** The page as one line: the menu beside it, borders and wrapping dropped, so a wrapped sentence reads whole. */
const flat = (frame: string): string => frame.split('\n').map((line) => line.slice(line.indexOf('│') + 1)).join(' ').replace(/[│┃▌▐█]/g, ' ').replace(/\s+/g, ' ');
/** Waits for words on the page. */
async function until(has: string): Promise<void> {
  for (let i = 0; i < 30 && !flat(s!.frame).includes(has); i++) await s!.settle();
  expect(flat(s!.frame), s!.frame).toContain(has);
}
/** Waits for a control, then presses it: the last one, since New Bot opens over the list, whose own notice has the same button. */
async function press(name: string, role: 'button' | 'tab' = 'button'): Promise<void> {
  const at = () => queryAllByRole(semanticsOf(s!.renderer as never), role).filter((n) => (role === 'tab' ? n.name.startsWith(name) : n.name === name)).at(-1);
  for (let i = 0; i < 30 && !at(); i++) await s!.settle();
  expect(at(), `${name}\n${s!.frame}`).toBeDefined();
  act(at()!, 'press');
  await s!.settle();
}

/** The page, and a press that met another account. */
async function open(at: string): Promise<PageSession> {
  Object.assign(w, { on: true, says: 'account', checks: 0 });
  s = await renderPage({ page: 'bots', fx: 'agentSignInEnded', path: at, cols: 120, rows: 50 });
  await press(words['alone.press']);
  await until(signIn['signin.copyCommand']);
  return s;
}
const CHIEF = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

for (const [what, at] of [['the Bot\'s page', CHIEF], ['New Bot', '/bots?drawer=new&initial=c-atlas']] as const) {
  test(`${what}: another account holds the agent: the command to copy and Check again, until it is signed out there`, async () => {
    const p = await open(at);
    const said = flat(p.frame);
    expect(said, p.frame).toContain(AGENT_SIGN_OUT);
    expect(said, p.frame).toContain('then come back here.');
    expect(said, p.frame).not.toContain(words['alone.press']);
    const copied = copiesOf(p.renderer as never);
    await press(signIn['signin.copyCommand']);
    expect(copied).toEqual([AGENT_SIGN_OUT]);
    await press(signIn['signin.check']);
    expect(w.checks).toBe(1);
    expect(flat(p.frame), p.frame).toContain(AGENT_SIGN_OUT);
    w.says = 'login';
    await press(signIn['signin.check']);
    await until(words['alone.press']);
    expect(flat(p.frame), p.frame).not.toContain(AGENT_SIGN_OUT);
    expect(p.failures).toEqual([]);
  }, 180_000);
}

test('the Bot\'s page: the command stays on a change of tab, there and back', async () => {
  const p = await open(CHIEF);
  for (const tab of [strings['tab.link'], strings['tab.activity']]) {
    await press(tab, 'tab');
    await until(AGENT_SIGN_OUT);
    expect(flat(p.frame), tab).not.toContain(words['alone.press']);
  }
  expect(p.failures).toEqual([]);
}, 180_000);
