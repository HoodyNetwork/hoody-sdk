// Terminal: a task's request that takes the place of the Bot's own on the page answers no key in its first moment (GateCard.term.tsx: each
// new card waits by itself). The web's twin: gate.tasks.page.test.tsx.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { withGateArm } from '../../kit/agent/gateArm';
import K from '../../kit/agent/Conversation.strings.en.json';

let s: PageSession | null = null;
let restore: (() => void) | null = null;
afterEach(() => { s?.close(); s = null; restore?.(); restore = null; });
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const TASK = K['agent.asker.task'].replace('{{task}}', 'Deploy the staging site');
const sleep = (ms: number) => new Promise((r) => { setTimeout(r, ms); });
const until = async (ok: () => boolean): Promise<void> => { for (let i = 0; i < 60 && !ok(); i++) { await sleep(250); await s!.settle(); } };
const deny = (): SemNode | undefined => queryAllByRole(tree(), 'button').find((b) => b.name.startsWith(K['agent.deny']));
/** How many requests the card says are waiting ("2 of 3"). */
const waiting = (): number => Number(/\d+ of (\d+)/.exec(s!.frame)?.[1] ?? 0);

test('Deny on a task\'s request that follows the Bot\'s own: nothing in the first moment, an answer after it', async () => {
  let now = performance.now();
  restore = withGateArm(600, () => now);
  s = await renderPage({ page: 'bots', fx: 'asksThree', path: `/bots?sel=${encodeURIComponent(CHIEF)}`, cols: 120, rows: 40, settleMs: 3000 });
  await until(() => deny() !== undefined);
  now += 5_000;
  const next = queryAllByRole(tree(), 'button', { name: K['agent.asker.next'] })[0];
  expect(next, s.frame).toBeDefined();
  act(next!, 'focus');
  await s.keys.press('return');
  await until(() => s!.frame.includes(TASK) && s!.frame.includes('./deploy.sh staging') && deny() !== undefined);
  expect(s.frame).toContain(TASK);
  const all = waiting();
  expect(all, s.frame).toBeGreaterThan(1);
  act(deny()!, 'focus');
  await s.settle();
  expect(focusedNode(tree())?.name).toMatch(/^Deny/);
  now += 100;
  await s.keys.press('return');
  await s.settle();
  expect(waiting(), 'a press in the first moment').toBe(all);
  expect(s.frame).toContain('./deploy.sh staging');
  now += 5_000;
  await until(() => deny() !== undefined);
  act(deny()!, 'focus');
  await s.keys.press('return');
  // Answered: one request less waits, and the page shows the next one.
  await until(() => waiting() === all - 1);
  expect(waiting(), 'a later press').toBe(all - 1);
  expect(s.failures).toEqual([]);
}, 240_000);
