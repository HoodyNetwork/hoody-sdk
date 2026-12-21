// Reply.term's rule for a reply still being written, as the web's (Reply.tsx Prose): `unfinished` with no caret (a reply paused
// at a waiting approval) gets no marks and asks the host for nothing, like a streaming one; its text may still change. Before,
// the terminal tested only the caret, so a reply paused at a gate drew marks and asked the host for the realm's list.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { setProxyDomain } from '../../core/hosts';
import { LinkHost, type HostComputer, type HostComputers, type LinkHostValue } from './linkHost';
import { Prose } from './Reply';

const PROXY = 'computers.cloud.test';
const P = 'a'.repeat(24);
const C = 'b'.repeat(24);
const atlas: HostComputer = { id: C, project: P, name: 'atlas' };
const computers: HostComputers = { rows: [{ id: C, project_id: P, name: 'atlas', status: 'running', server_name: 'sg1' }], complete: true, failed: false };
const TEXT = `It runs at https://${P}-${C}-http-3000.sg1.${PROXY} now.`;

let t: TestTerm | null = null;
beforeEach(() => setProxyDomain(PROXY));
afterEach(() => { t?.renderer.destroy(); t = null; setProxyDomain(null); });

const draw = async (o: { unfinished?: boolean; caret?: boolean }): Promise<{ f: string; asked: number }> => {
  let asked = 0;
  const host: LinkHostValue = { realm: 'global', lives: atlas, runs: atlas, computers, openHub: () => undefined, want: () => { asked++; } };
  t = await drawTest(<FocusRoot><LinkHost value={host}><Box dir="column" width={100}><Prose text={TEXT} marks {...o} /></Box></LinkHost></FocusRoot>, { width: 100, height: 10 });
  const f = await t.settle();
  return { f, asked };
};

test('a finished reply: its link is a mark and the host is asked for its list', async () => {
  const { f, asked } = await draw({});
  expect(f).toContain('◆ atlas · port 3000');
  expect(asked).toBe(1);
}, 60_000);

test('a reply paused at a gate (unfinished, no caret): no mark, nothing asked of the host', async () => {
  const { f, asked } = await draw({ unfinished: true });
  expect(f).not.toContain('◆');
  expect(asked).toBe(0);
}, 60_000);

test('a streaming reply (caret): no mark, nothing asked of the host', async () => {
  const { f, asked } = await draw({ caret: true });
  expect(f).not.toContain('◆');
  expect(asked).toBe(0);
}, 60_000);
