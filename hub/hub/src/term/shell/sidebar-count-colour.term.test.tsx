// The terminal sidebar paints a page's count muted, as the web draws it neutral; only the Bots waiting (the web's
// accent) keep the warn colour, so Email's unread count never reads as a waiting Bot.
// A Bot's message nobody has seen is the web's dot with its number there; what waits goes before it.
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useState, type ReactNode } from 'react';
import { bootFixtureCore, queryClient, type UnseenReport } from '@core';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { definePage, type PageManifest } from '../../kit/page';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import { NewsWatch } from '../../shell/news';
import { PagesProvider } from '../../shell/pageLinks';
import { FocusRoot } from '../prim';
import { drawTest, type TestTerm } from '../prim/testing';
import { colourHex, setColourTier, setThemeMode } from '../prim/tokens';
import { beginTermSession, type TermSession } from '../env/session';
import { Sidebar } from './Sidebar';

let t: TestTerm | null = null;
let session: TermSession | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; session?.end(); session = null; setColourTier('truecolor'); setThemeMode('dark'); });

const page = (id: string, name: string, order: number, total?: number): PageManifest =>
  definePage({
    id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: () => null }), status: 'ready', sensitive: false,
    nav: { group: 'main', order, icon: 'apps', label: 'nav' },
    strings: { title: name, nav: name, 'n.label_other': '{{name}}, {{count}}', 'n.tip_other': '{{count}}' },
    ...(total === undefined ? {} : { navCount: { load: async () => ({ default: () => ({ total }) }), label: 'n.label', tip: 'n.tip', unread: true as const } }),
  });

function Later({ children }: { children: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const id = setTimeout(() => setOn(true), 0); return () => clearTimeout(id); }, []);
  return on ? children : null;
}

/** Draws until the frame has it, or about a second is over. */
async function drawnWith(has: (frame: string) => boolean): Promise<string> {
  let f = await t!.settle();
  for (let i = 0; i < 20 && !has(f); i++) { await new Promise((r) => setTimeout(r, 50)); f = await t!.settle(); }
  return f;
}

type Ints = { toInts(): number[] };
type Span = { text: string; fg: Ints };
const hexOf = (c: Ints): string => '#' + c.toInts().slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('');

test('Email\'s count is muted, the Bots waiting are warn', async () => {
  setThemeMode('dark');
  session = beginTermSession();
  bootFixtureCore(); // the sidebar reads the signed-in account (whether an agent waits)
  const pages = [page('home', 'Home', 1), page('bots', 'Bots', 2), page('mail', 'Email', 3, 3)];
  const data = { realms: [], realmId: 'all', computers: [], botsWaiting: 5 } as unknown as ShellData;
  t = await drawTest(
    <FocusRoot>
      <ShellDataProvider value={data}>
        <PagesProvider pages={pages}>
          <Later><Sidebar pages={pages} current="home" go={() => {}} /></Later>
        </PagesProvider>
      </ShellDataProvider>
    </FocusRoot>,
    { width: 40, height: 16 },
  );
  const f = await drawnWith((x) => /Email\s+3/.test(x));
  expect(f, f).toMatch(/Email\s+3/);
  const lines = (t.captureSpans().lines as unknown as { spans: Span[] }[]).map((l) => l.spans);
  const countOn = (name: string, n: string): string => {
    // The page's own line, not the area AI & Bots above it.
    const line = lines.find((l) => l.map((x) => x.text).join('').replace(/^▌/, '').trimStart().startsWith(name))!;
    const s = line.find((x) => x.text.trim() === n);
    expect(s, `${name} ${n}`).toBeDefined();
    return hexOf(s!.fg);
  };
  expect(countOn('Email', '3')).toBe(colourHex('muted'));
  expect(countOn('Bots', '5')).toBe(colourHex('warn'));
});

const wrote = (name: string): UnseenReport => ({ key: `c1~global~${name.toLowerCase()}`, name, report: { seq: 5, at: 1, title: 'Check', firstLine: 'Done.', failed: false } });
const reports = { rows: [wrote('Helper'), wrote('Ada')], atLeast: false };

/** The Bots row, once it holds `want`. */
async function botsRow(data: Partial<ShellData>, want: RegExp): Promise<string> {
  session = beginTermSession();
  bootFixtureCore();
  const pages = [page('home', 'Home', 1), page('bots', 'Bots', 2)];
  const Menu = () => (
    <FocusRoot>
      <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], ...data }}>
        <PagesProvider pages={pages}><NewsWatch /><Sidebar pages={pages} current="home" go={() => {}} /></PagesProvider>
      </ShellDataProvider>
    </FocusRoot>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Menu }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await router.load();
  t = await drawTest(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>, { width: 40, height: 16 });
  const row = (f: string) => f.split('\n').find((l) => /^[ ▌]+Bots\b/.test(l)) ?? '';
  return row(await drawnWith((f) => want.test(row(f))));
}

test('the dot and how many Bots have written', async () => {
  expect(await botsRow({ reports }, /•/)).toMatch(/Bots +• 2\b/);
});

test('a Bot that waits for the person goes before it', async () => {
  const row = await botsRow({ reports, botsWaiting: 1 }, /1/);
  expect(row).toMatch(/Bots +1\b/);
  expect(row).not.toContain('•');
});
