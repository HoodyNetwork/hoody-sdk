// New role in the terminal: its fields stand open, an example fills them, and pressed too early the button goes to the field that is
// missing (the web's twin: NewAgent.test.tsx).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../../term/prim/semantics';
import calm from '../calm.strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
type Role = Parameters<typeof queryAllByRole>[1];
const named = (role: Role, has: string): SemNode[] => queryAllByRole(semanticsOf(s!.renderer as never), role).filter((n) => (n.name ?? '').includes(has));
async function find(role: Role, has: string): Promise<SemNode> {
  for (let i = 0; i < 30 && named(role, has).length === 0; i++) await s!.settle();
  const at = named(role, has)[0];
  expect(at, `${role} ${has}\n${s!.frame}`).toBeDefined();
  return at!;
}
const flat = (): string => s!.frame.replace(/[│┃▌▐█▀▄░]/g, ' ').replace(/\s+/g, ' ');

for (const [cols, rows] of [[160, 60], [80, 40]] as const) {
  test(`${cols} columns: the fields are open and an example fills them`, async () => {
    s = await renderPage({ page: 'ai', path: '/ai/agents?win=new-agent', cols, rows, settleMs: 5000 });
    await find('textbox', strings['create.name']);
    await find('textbox', calm.what);
    expect(flat()).toContain(calm.needWhat);
    act(await find('radio', strings['create.start.review']), 'press');
    await s.settle();
    expect(flat()).toContain('code-reviewer');
    expect(flat()).not.toContain(calm.needWhat);
  }, 180_000);
}
