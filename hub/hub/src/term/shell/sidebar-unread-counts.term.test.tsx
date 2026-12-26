// The terminal's page lists show unread counts only: a page's own count shows beside its row when its manifest
// navCount is marked `unread` (Email's unread mail, Support's replies). A count of things (the Board's programs) is left
// out: a bare number there would read as unread, and the terminal has no tip to say what it counts. Its reader is not
// loaded at all (so it draws nothing from the shared random stream either).
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useState, type ReactNode } from 'react';
import { bootFixtureCore } from '@core';
import { definePage, type PageManifest } from '../../kit/page';
import { PagesProvider } from '../../shell/pageLinks';
import { FocusRoot } from '../prim';
import { drawTest, type TestTerm } from '../prim/testing';
import { beginTermSession, type TermSession } from '../env/session';
import { navLabel, Sidebar } from './Sidebar';

let t: TestTerm | null = null;
let session: TermSession | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; session?.end(); session = null; });

const loads: Record<string, number> = {};
const page = (id: string, name: string, order: number, total?: number, unread = false): PageManifest =>
  definePage({
    id,
    path: `/${id}`,
    title: 'title',
    layout: 'settings',
    load: async () => ({ default: () => null }),
    status: 'ready',
    sensitive: false,
    nav: { group: 'main', order, icon: 'apps', label: 'nav' },
    strings: { title: name, nav: name, 'n.label_other': '{{name}}, {{count}}', 'n.tip_other': '{{count}}' },
    ...(total === undefined
      ? {}
      : {
          navCount: {
            load: async () => {
              loads[id] = (loads[id] ?? 0) + 1;
              return { default: () => ({ total }) };
            },
            label: 'n.label',
            tip: 'n.tip',
            ...(unread ? { unread: true as const } : {}),
          },
        }),
  });

/** Mounts its children after the first draw, outside the test renderer's act scope (React warns of a reader that
 *  suspends inside it). */
function Later({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const id = setTimeout(() => setOn(true), 0); return () => clearTimeout(id); }, []);
  return on ? children : null;
}

test('a page list names a page with the short word that belongs to it', () => {
  const mail = page('mail', 'Email', 2);
  expect(navLabel(mail)).toBe('Email');
  expect(navLabel({ ...mail, nav: { ...mail.nav!, tag: 'nav.tag' }, strings: { ...mail.strings, 'nav.tag': 'BETA' } })).toBe('Email BETA');
});

const rowOf = (f: string, name: string): string => f.split('\n').find((l) => new RegExp(`^[ ▌]${name}\\b`).test(l)) ?? '';

test('the sidebar shows Email\'s unread count and leaves the Board\'s program count out, unread', async () => {
  session = beginTermSession();
  bootFixtureCore(); // the sidebar reads the signed-in account (whether an agent waits)
  const pages = [page('home', 'Home', 1), page('mail', 'Email', 2, 3, true), page('board', 'Board', 3, 7)];
  t = await drawTest(
    <FocusRoot>
      <PagesProvider pages={pages}>
        <Later>
          <Sidebar pages={pages} current="home" go={() => {}} />
        </Later>
      </PagesProvider>
    </FocusRoot>,
    { width: 40, height: 16 },
  );
  let f = await t.settle();
  for (let i = 0; i < 10 && !/\d/.test(rowOf(f, 'Email')); i++) { await new Promise((r) => setTimeout(r, 50)); f = await t.settle(); }
  expect(rowOf(f, 'Email'), f).toMatch(/^ Email\s+3\s/);
  expect(rowOf(f, 'Board'), f).toMatch(/^ Board\s+│/);
  expect(loads.board ?? 0).toBe(0);
});
