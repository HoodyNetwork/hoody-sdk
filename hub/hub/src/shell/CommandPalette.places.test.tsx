// The search window finds a computer by the city of its server in both names: the Hub's language and the API's English. Japanese,
// because in German the matcher's forgiven typos would find "Singapore" in "Singapur" by themselves.
// drawn: which words of a computer are searched is decided inside the window, and only its drawn rows show what was found
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { installLanguage } from '@kit/lang';
import type { PageManifest } from '@kit/page';
import { foundRows } from './bar/find/rows.testkit';
import type { Held } from './bar/find/Things';
import type { Thing } from './bar/find/find.pure';
import { CommandPalette } from './CommandPalette';
import { ShellDataProvider } from './context';

const now = vi.hoisted(() => ({ held: undefined as unknown }));
vi.mock('./search/deep', () => ({ loadDeep: () => Promise.resolve([]) }));
vi.mock('./bar/ComputerPart', async (load) => ({ ...(await load<object>()), Now: () => null }));
vi.mock('./bar/find/Things', async (load) => {
  const { useEffect } = await import('react');
  return {
    ...(await load<object>()),
    HeldProbe: ({ onHeld }: { onHeld: (h: Held) => void }) => { useEffect(() => onHeld(now.held as Held), [onHeld]); return null; },
    PageProbes: () => null,
  };
});

const page = (id: string, title: string) => ({ id, path: `/${id}`, title: 'title', strings: { title, nav: title }, status: 'ready', nav: { icon: 'home', group: 'main', label: 'nav' } });
const PAGES = [page('computers', 'Computers'), page('files', 'Files')] as unknown as PageManifest[];
const computer = (name: string, line: string): Thing => ({ id: `computer:${name}`, group: 'computers', name, to: `/computers?sel=${name}`, mark: { kind: 'computer', name }, computer: name, line });
const files = (name: string): Thing => ({ id: `computer:${name}:files`, group: 'computers', name: 'Files', to: `/files?a=${name}`, mark: { kind: 'computer', name }, computer: name, line: name, says: 'folder document' });

async function typed(text: string, things: Thing[]) {
  installLanguage('ja', {}, ['ja']);
  now.held = { things, places: things.map((x) => files(x.name)), visits: [], waiting: [] } satisfies Held;
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], computerId: undefined }}>
          <CommandPalette pages={PAGES} isOpen onOpenChange={() => {}} />
        </ShellDataProvider>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/files'] }),
  });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  await userEvent.type(screen.getByRole('searchbox'), text);
  await act(async () => {});
  return foundRows().join('\n');
}

afterEach(() => installLanguage('en', null, []));

it.each(['Singapore', 'シンガポール'])('"%s" finds the computer there, and not the one elsewhere', async (text) => {
  const rows = await typed(text, [computer('atlas', 'シンガポール'), computer('borealis', 'Frankfurt')]);
  expect(rows).toContain('atlas');
  expect(rows).not.toContain('borealis');
});

it('a computer that is named like the city keeps its places in a whole question', async () => {
  expect(await typed('why are the files of singapore gone', [computer('singapore', 'Frankfurt')])).toMatch(/Files/);
});
