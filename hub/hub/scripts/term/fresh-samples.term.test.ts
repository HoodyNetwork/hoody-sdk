// Every terminal test file begins with the same sample world, whatever ran before it in the process:
//  - one time: a sample module that takes "now" while it loads takes the fixture clock's (sample-clock.ts), also when the first
//    file to load it draws on the real clock;
//  - fresh agents: what a person answered in one drawn page (an approval) waits again in the next (ask/registry.ts).
// The pairs of files that were red for it: term/shell/page-hint-typing.term, then kit/data/group-gap.term; and
// pages/bots/taskView.term, then pages/ai/fixtureChat.strict.term.
import { afterEach, expect, test } from 'bun:test';
import path from 'node:path';
import { withGateArm } from '../../src/kit/agent/gateArm';
import { focusedNode, semanticsOf, type SemNode } from '../../src/term/prim/semantics';
import { clockFrozen, GOLDEN_NOW } from './clock';
import { renderPage, type PageSession } from './render';
import { SRC } from './resolve';
import { isSampleModule, onFixtureClock } from './sample-clock';

let s: PageSession | null = null;
let restore: (() => void) | null = null;
afterEach(() => { s?.close(); s = null; restore?.(); restore = null; });

test('which modules are samples: fixture files and sample folders of hub/src, never a test nor anything outside it', () => {
  const at = (f: string): boolean => isSampleModule(path.join(SRC, f));
  for (const f of ['pages/keys/fixtures.ts', 'pages/ai/parts/fixtures.chats.ts', 'pages/ai/autoFixtures.ts', 'kit/pickers/fixtures/catalogue7k.ts', 'core/fixtures.ts']) expect(at(f), f).toBe(true);
  for (const f of ['pages/keys/index.tsx', 'pages/keys/fixtures.reset.test.ts', 'pages/fixture-memory.term.test.ts', 'ask/registry.ts', '../scripts/term/fixtures.ts']) expect(at(f), f).toBe(false);
});

test('only a sample module gets the clock put around it, and its lines keep their numbers', () => {
  const code = 'export const a = 1;\nexport const b = 2;';
  expect(onFixtureClock(path.join(SRC, 'ask/registry.ts'), code)).toBe(code);
  const lines = onFixtureClock(path.join(SRC, 'pages/keys/fixtures.ts'), code).split('\n');
  expect(lines[0]).toEndWith('export const a = 1;');
  expect(lines[1]).toBe('export const b = 2;');
});

test('samples loaded on the real clock carry the fixture clock\'s times, and the real clock is back after the load', async () => {
  expect(clockFrozen()).toBe(false);
  const { chatWorld } = await import('../../src/pages/ai/parts/fixtures.chats');
  expect(clockFrozen()).toBe(false);
  const times = chatWorld().sessions.flatMap((c) => [c.started_at, c.last_request_at]).filter((t) => t !== undefined).map((t) => Date.parse(t));
  expect(times.length).toBeGreaterThan(0);
  const newest = Math.max(...times);
  expect(newest).toBeLessThanOrEqual(GOLDEN_NOW);
  expect(newest).toBeGreaterThan(GOLDEN_NOW - 86_400_000);
}, 60_000);

const CHAT = '/ai/c/s-wait?computer=atlas.00a1&realm=f1f1f1f1f1f1f1f1f1f1f1f1';
const ALLOW = /^Allow once/;
const focused = (): string => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  const tree: SemNode[] = semanticsOf({ root: r.root, stdin: r.stdin });
  return focusedNode(tree)?.name ?? '';
};
async function until(ok: (f: string) => boolean): Promise<string> {
  for (const end = performance.now() + 20_000; !ok(s!.frame) && performance.now() < end; await s!.settle()) await new Promise((r) => setTimeout(r, 100));
  return s!.frame;
}

test('an approval answered in one drawn page waits again in the next', async () => {
  restore = withGateArm(0);
  s = await renderPage({ page: 'ai', path: CHAT, cols: 120, rows: 40, settleMs: 3000 });
  expect(await until((f) => f.includes('Allow once'))).toContain('Allow once');
  for (let i = 0; i < 80 && !ALLOW.test(focused()); i++) await s.keys.press('tab');
  expect(focused()).toMatch(ALLOW);
  await s.keys.press('return');
  expect(await until((f) => !f.includes('Allow once'))).not.toContain('Allow once');
  s.close();
  s = await renderPage({ page: 'ai', path: CHAT, cols: 120, rows: 40, settleMs: 3000 });
  expect(await until((f) => f.includes('Allow once'))).toContain('Allow once');
}, 240_000);
