// The inboxes in the Email rail, in a terminal: the mark, the address and the unread count are three things on the line,
// never one word ("Aada@hoody.email2"); a long address gives way and its count stays, all counts in one column; the open
// one carries the bar; and each line is one link a reader hears as on the web ("ada@hoody.email, 2 unread emails").
// Words are read from the files on disk: the terminal app writes its own wording into the imported string tables.
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { useState, type ReactNode } from 'react';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { Box, FocusRoot } from '../../term/prim';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { drawTest } from '../../term/prim/testing';
import { MB_WORK } from './fixtures';
import type { Mailbox } from './logic';
import { MailboxRail } from './parts/MailboxRail';

const web = JSON.parse(readFileSync(path.join(import.meta.dir, 'strings.en.json'), 'utf8')) as Record<string, string>;

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const links = (name: string | RegExp): SemNode[] => queryAllByRole(tree(), 'link', { name });
async function until(ok: () => boolean): Promise<void> {
  for (let i = 0; i < 10 && !ok(); i++) await s!.settle();
}
/** The rail's own cells: between the sidebar's edge and the rail's handle. */
const rail = (): string[] => s!.frame.split('\n').map((l) => l.split('│')[1] ?? '');
const row = (start: string): string => rail().find((l) => l.includes(start)) ?? '';

const ADA = web['navCount.label_other']!.replace('{{name}}', 'ada@hoody.email').replace('{{count}}', '2');

test('a mailbox line keeps its mark, its address and its unread count apart, and marks the open one', async () => {
  s = await renderPage({ page: 'mail', fx: 'many', cols: 120, rows: 40, path: '/mail' });
  await until(() => row('ada@') !== '');
  expect(row('ada@'), s.frame).toMatch(/^ +A ada@hoody\.email +2 *$/);
  // work@… has one unread email and does not fit: the address is cut, its count stands where ada's does.
  expect(row('work@'), s.frame).toMatch(/^ +A work@\S+… 1 *$/);
  expect(row('work@').trimEnd().length, s.frame).toBe(row('ada@').trimEnd().length);
  // One link per mailbox, named as on the web.
  expect(links(ADA).length, s.frame).toBe(1);

  // Opened: the bar, and "current page" for a reader.
  expect(row('ada@'), s.frame).not.toContain('▌');
  act(links(ADA)[0]!, 'press');
  await until(() => row('ada@').includes('▌'));
  expect(row('ada@'), s.frame).toMatch(/^ *▌A ada@hoody\.email +2 *$/);
  expect(links(ADA)[0]!.states.current, s.frame).toBe('page');
}, 240_000);

test('a mailbox being deleted is left out, and stays while its mail is open', async () => {
  s = await renderPage({ page: 'mail', fx: 'workDeleting', cols: 120, rows: 40, path: '/mail' });
  await until(() => links(/^ada@/).length > 0);
  expect(links(/^ada@/).length, s.frame).toBe(1);
  expect(links(/^work@/).length, s.frame).toBe(0);
  s.close();
  s = await renderPage({ page: 'mail', fx: 'workDeleting', cols: 120, rows: 40, path: `/mail?mb=${MB_WORK}` });
  await until(() => links(/^work@/).length > 0);
  expect(links(/^work@/)[0]?.states.current, s.frame).toBe('page');
}, 240_000);

/** A router around the rail alone (its lines are links); nothing is routed. */
function Routed({ children }: { children: ReactNode }) {
  const [r] = useState(() => createRouter({ routeTree: createRootRoute({ component: () => <>{children}</> }), history: createMemoryHistory({ initialEntries: ['/'] }), origin: 'http://localhost' } as never));
  return <RouterProvider router={r as never} />;
}
const box = (id: string, address: string, displayName: string): Mailbox => ({ id, address, displayName, unread: { inbox: 7, held: 0, spam: 0 } }) as unknown as Mailbox;

test('a name whose first letter grows in capitals ("ß" is drawn "SS") keeps its line and the column of counts', async () => {
  const t = await drawTest(
    <FocusRoot><Routed><Box dir="column" width={24}>
      <MailboxRail open={undefined} mailboxes={[box('a', 'beta@hoody.email', 'Beta'), box('b', 'sz@hoody.email', 'ßeta'), box('c', 'a-long-one@hoody.email', 'ßeta')]} />
    </Box></Routed></FocusRoot>,
    { width: 40, height: 10 },
  );
  try {
    const f = await t.settle();
    const at = (start: string): string => f.split('\n').find((l) => l.includes(start)) ?? '';
    expect(at('beta@'), f).toMatch(/^ B beta@hoody\.email +7\s*$/);
    expect(at('sz@'), f).toMatch(/^ SS sz@hoody\.email +7\s*$/);
    expect(at('a-long'), f).toMatch(/^ SS a-long\S*… 7\s*$/);
    for (const start of ['sz@', 'a-long']) expect([start, at(start).lastIndexOf('7')], f).toEqual([start, at('beta@').lastIndexOf('7')]);
  } finally { t.renderer.destroy(); }
});
