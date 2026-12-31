// Terminal: a Bot's approval can be allowed only once the whole command is on the card (the web's twin: gate.whole.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import S from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const button = (name: RegExp): SemNode | undefined => queryAllByRole(tree(), 'button').find((b) => name.test(b.name));
async function open(fx: string, cols = 120, rows = 60): Promise<string> {
  s = await renderPage({ page: 'bots', fx, path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief', cols, rows });
  await s.settle();
  await new Promise((r) => setTimeout(r, 300));
  return s.settle();
}

for (const [what, fx, first, last] of [
  ['24 lines', 'waitingApproveLong', 'mkdir -p site/part-01', 'mkdir -p site/part-24'],
  ['one line of 2,000 characters', 'waitingApproveWide', 'tar -czf backup.tgz', 'last-word'],
  ['24 lines, from the Bot\'s own read while its session does not answer', 'waitingApproveText', 'mkdir -p site/part-01', 'mkdir -p site/part-24'],
] as const) {
  test(`${what}: the card begins with the command, and on the way to Allow once its end stands above it`, async () => {
    let f = await open(fx);
    expect(f, f).toContain(first);
    expect(f, f).not.toContain(S['gate.whole.beginning']);
    expect(button(/^Allow once/)?.states.disabled ?? false).toBe(false);
    // Tab to the button, as a person does who allows it: the log follows the focus. A folded block is opened on the way.
    const focused = () => queryAllByRole(tree(), 'button').find((b) => b.states.focused)?.name ?? '';
    // From the card the first Tab goes to the message box, so this is once round the whole page: 82 steps.
    for (let i = 0; i < 90 && !/^Allow once/.test(focused()); i++) {
      if (/more lines|Show all/.test(focused())) await s!.keys.press('enter');
      await s!.keys.press('tab');
    }
    f = await s!.settle();
    expect(focused(), f).toMatch(/^Allow once/);
    expect(f, f).toContain(last);
    expect(f.indexOf(last)).toBeLessThan(f.lastIndexOf('Allow once'));
  }, 240_000);
}

test('a message that waits behind the approval is said on the card and on the Bot\'s row in the list', async () => {
  expect(await open('waitingApproveMessage')).toContain(S['now.messageWaits']);
  s?.close();
  s = await renderPage({ page: 'bots', fx: 'waitingApproveMessage', path: '/bots', cols: 120, rows: 40 });
  const f = await s.settle();
  expect(f, f).toContain(S['now.messageWaits']);
  expect(s.failures).toEqual([]);
}, 240_000);

test('only a beginning, as the agent wrote it: each of its first lines on a row of its own, none folded', async () => {
  const f = await open('waitingApproveBegins');
  const rows = f.split('\n').filter((r) => r.includes('mkdir -p site/part-'));
  expect(rows.length, f).toBe(12);
  for (const r of rows) expect(r.match(/mkdir/g), r).toHaveLength(1);
  expect(f, f).toContain(S['gate.whole.beginning']);
  expect(button(/^▸|Show all/), f).toBeUndefined();
  expect(button(/^Allow once/)?.states.disabled).toBe(true);
}, 240_000);

for (const [what, fx, words] of [
  ['the session does not answer', 'waitingApproveUnread', S['gate.whole.beginning']],
  ['the session waits on another request', 'waitingApproveOther', S['gate.whole.other']],
] as const) {
  test(`${what}: the card says so, Allow once waits and Deny does not`, async () => {
    const f = await open(fx);
    expect(f, f).toContain(words);
    expect(f, f).toContain(S['task.view.openAI']);
    expect(button(/^Allow once/)?.states.disabled).toBe(true);
    expect(button(/^Deny/)?.states.disabled ?? false).toBe(false);
  }, 240_000);
}
