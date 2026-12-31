// ResultRow in the terminal, by the web's rules (ResultRow.tsx, ResultRow.test.tsx): under a finished reply, what the turn
// made. A site only from the reply's own link to a running web port of yours: "atlas · port 3000", Open (handed outside
// the Hub: the host's browser) and ⋯ with Copy address and Put on Board; "N files changed" with Show edits only where the chat has
// Details. Nothing is guessed. The address holds the computer's ids: it is never drawn. The terminal conversation draws
// the site too, and "N files changed" with the right plural for one.
import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { act, getByRole, queryAllByRole, semanticsOf, type SemRoot } from '../../term/prim/semantics';
import { beginTermSession, type TermSession } from '../../term/env/session';
import { setProxyDomain } from '../../core/hosts';
import { closeToast, toastQueue } from '../states/Toast.store';
import { can, type CapFacts } from './capability';
import { LinkHost, type HostComputer, type HostComputers, type LinkHostValue } from './linkHost';
import { Prose } from './Reply';
import { ResultRow } from './ResultRow';
import { SessionView } from './SessionView';
import type { ConvBlock, ConversationSource, ConvSnapshot, StepView } from './source';
import { Things } from './things/Things';

const PROXY = 'computers.cloud.test';
const P = 'a'.repeat(24);
const C = 'b'.repeat(24);
const atlas: HostComputer = { id: C, project: P, name: 'atlas' };
const list = (status: string): HostComputers => ({ rows: [{ id: C, project_id: P, name: 'atlas', status, server_name: 'sg1' }], complete: true, failed: false });
const hostOf = (status = 'running', more: Partial<LinkHostValue> = {}): LinkHostValue => ({ realm: 'global', lives: atlas, runs: atlas, computers: list(status), openHub: () => undefined, ...more });
const port = (n: number) => `https://${P}-${C}-http-${n}.sg1.${PROXY}`;
/** The kind is a sign before it, not a word. */
const SITE = 'atlas · port 3000';

let t: TestTerm | null = null;
let s: TermSession | null = null;
const clearToasts = () => { for (const x of [...toastQueue().visibleToasts]) closeToast(x.key); };
beforeEach(() => { setProxyDomain(PROXY); clearToasts(); });
afterEach(() => { t?.renderer.destroy(); t = null; s?.end(); s = null; setProxyDomain(null); clearToasts(); });

const draw = async (node: ReactNode, width = 80, height = 12): Promise<string> => {
  t = await drawTest(<FocusRoot><OverlayHost><Box dir="column" width={width}>{node}</Box></OverlayHost></FocusRoot>, { width, height });
  return t.settle();
};
const sem = () => semanticsOf(t!.renderer as unknown as SemRoot);
const press = async (role: 'button' | 'menuitem', name: string): Promise<string> => {
  act(getByRole(sem(), role, { name }), 'press');
  return t!.settle();
};

/** A chat whose agent changed one note, which its Notes calls `name`: its things stand under the reply and in the row (things/ThingMark.term.tsx). */
describe('names in an answer', () => {
  const N = 'a1b2c3d4e5f6a7b8c9d0e1f1';
  const rows: StepView[] = [{ id: 's1', state: 'ok', verb: 'Run', notes: [{ id: N, did: 'changed', added: ['First', 'Second'] }] }];
  const show = async (name: string | null, opened: string[] = []) => {
    s = beginTermSession({});
    const host = hostOf('running', { openHub: (p) => { opened.push(p); }, noteName: async () => name });
    await draw(<LinkHost value={host}><Things turns={[[{ k: 'steps', key: 'k', label: '', state: 'ok', rows }]]}><Prose text="I changed **Welcome** for you." marks /><ResultRow text="" steps={rows} /></Things></LinkHost>, 70);
    return t!.settle();
  };
  test('listed under the reply; a press opens the Hub page by its ids', async () => {
    const opened: string[] = [];
    const f = await show('Welcome', opened);
    expect(f).toContain('Named here:');
    expect(f).toContain('+2');
    expect(opened).toEqual([]);
    act(queryAllByRole(sem(), 'button', { name: 'Open Welcome' })[0]!, 'press');
    await t!.settle();
    expect(opened).toEqual([`/notes?sel=${encodeURIComponent(`${C}~${N}`)}`]);
  });
  test('What changed shows the added lines', async () => {
    await show('Welcome');
    const f = await press('button', 'What changed');
    expect(f).toContain('+ First');
    expect(f).toContain('+ Second');
  });
  test('a note without a name from Notes: words only', async () => {
    const f = await show(null);
    expect(f).toContain('Welcome');
    expect(f).not.toContain('Named here:');
    expect(queryAllByRole(sem(), 'button', { name: 'Open Welcome' })).toEqual([]);
  });
});

describe('ResultRow', () => {
  test('a reply linking a running web port of yours: Site, Open hands the whole address outside, ⋯ Copy and Put on Board', async () => {
    const opened: string[] = [];
    s = beginTermSession({ openExternal: (u) => { opened.push(u); } });
    const boardAdds: string[] = [];
    const hubOpened: string[] = [];
    const host = hostOf('running', { boardAdd: (x) => { boardAdds.push(x.label); return '/board?add=x'; }, openHub: (p) => { hubOpened.push(p); } });
    const f = await draw(<LinkHost value={host}><ResultRow text={`Running at ${port(3000)}/app now.`} /></LinkHost>);
    expect(f).toContain(SITE);
    // The address holds the computer's ids: never drawn.
    expect(f).not.toContain(C);
    await press('button', 'Open atlas · port 3000');
    expect(opened).toEqual([`${port(3000)}/app`]);
    await press('button', 'More for atlas · port 3000');
    expect(queryAllByRole(sem(), 'menuitem', { name: 'Copy address' })).toHaveLength(1);
    const after = await press('menuitem', 'Put on Board');
    expect(hubOpened, after).toEqual(['/board?add=x']);
    expect(boardAdds).toEqual(['atlas · port 3000']);
  }, 60_000);

  test('a link with a sign-in value, no browser here: Open copies the whole address; the value is drawn nowhere', async () => {
    const copied: string[] = [];
    s = beginTermSession({ copy: (x) => { copied.push(x); } });
    const url = `${port(3000)}/app?token=demo&page=2`;
    const f = await draw(<LinkHost value={hostOf()}><ResultRow text={`Running at [preview](${url}) now.`} /></LinkHost>);
    expect(f).toContain(SITE);
    const after = await press('button', 'Open atlas · port 3000');
    expect(copied).toEqual([url]);
    const bodies = toastQueue().visibleToasts.map((x) => String(x.content.body ?? ''));
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toContain('/app?token=…&page=2');
    for (const text of [f, after, ...bodies]) expect(text).not.toContain('demo');
  }, 60_000);

  test('no site is guessed: no link, a stopped computer, another site, or no host', async () => {
    for (const [text, host] of [
      ['All done, nothing to open.', hostOf()],
      [`It ran at ${port(3000)}.`, hostOf('stopped')],
      ['See https://example.com/docs.', hostOf()],
      [`It ran at ${port(3000)}.`, null],
    ] as const) {
      const f = await draw(<LinkHost value={host}><ResultRow text={text} /></LinkHost>);
      expect(f).not.toContain(SITE);
      expect(queryAllByRole(sem(), 'button', { name: /^Open / })).toHaveLength(0);
      t!.renderer.destroy();
      t = null;
    }
  }, 60_000);

  test('the files count, and Show edits only where the chat has Details', async () => {
    let reviews = 0;
    const three = await draw(<ResultRow text="Done." files={3} onReview={() => { reviews++; }} />);
    expect(three).toContain('3 files changed');
    await press('button', 'Show edits in Details: 3 files changed');
    expect(reviews).toBe(1);
    t!.renderer.destroy();
    const one = await draw(<ResultRow text="Done." files={1} />);
    expect(one).toContain('1 file changed');
    expect(queryAllByRole(sem(), 'button', { name: /Show edits/ })).toHaveLength(0);
  }, 60_000);
});

const FACTS: CapFacts = {
  mode: 'read', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const reply = (o: Partial<Extract<ConvBlock, { k: 'reply' }>> = {}): ConvBlock => ({ k: 'reply', key: 'r1', text: `Running at ${port(3000)}/app now.`, streaming: false, final: true, cost: null, at: null, files: 2, ...o } as ConvBlock);
const sourceOf = (blocks: ConvBlock[]): ConversationSource => {
  const snap = { facts: FACTS, title: 't', blocks, gates: [] } as unknown as ConvSnapshot;
  return { kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's1' }, snapshot: () => snap, subscribe: () => () => undefined, watch: () => undefined, can: (a: Parameters<ConversationSource['can']>[0]) => can(a, FACTS) } as unknown as ConversationSource;
};

describe('in the conversation', () => {
  test('under a finished reply: the site and the files, as on the web', async () => {
    const f = await draw(<LinkHost value={hostOf()}><Box dir="column" height={20}><SessionView source={sourceOf([reply()])} size="l" onReview={() => undefined} /></Box></LinkHost>, 80, 20);
    expect(f).toContain(SITE);
    expect(f).toContain('2 files changed');
    expect(queryAllByRole(sem(), 'button', { name: 'Open atlas · port 3000' })).toHaveLength(1);
  }, 60_000);

  test('never while the reply streams', async () => {
    const f = await draw(<LinkHost value={hostOf()}><Box dir="column" height={20}><SessionView source={sourceOf([reply({ streaming: true, final: false })])} size="l" onReview={() => undefined} /></Box></LinkHost>, 80, 20);
    expect(f).not.toContain(SITE);
    expect(f).not.toContain('files changed');
  }, 60_000);
});
