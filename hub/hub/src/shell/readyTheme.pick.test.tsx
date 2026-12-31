// A person picks Simple in the account menu, with nothing of the way mocked: the menu, the save, the account's value, the
// quiet moment and the redraw. The page they were on stays the same page (typed text included), and Undo goes back.
import '@app/fixtures';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { bootFixtureCore, fixtureWorld, queryClient } from '@core';
import { projectReadyTheme, seenReadyThemeRev } from '@core/hubReadyTheme';
import { answers, reply } from '@core/transport';
import { definePage, type PageManifest } from '@kit/page';
import { buildPageRouter } from '../app/pageRouter';
import { AppShell } from './AppShell';
import { recordReadyThemes } from './readyTheme';
import { __resetLoadSeams } from './resetLoad';
import strings from './strings.en.json';
import { readyThemePutRoute, startThemeSwitch } from './themeSwitch';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

const FIELD = 'Note';
function Home() {
  return (
    <>
      <h1 data-hub-title tabIndex={-1}>
        Home
      </h1>
      <input aria-label={FIELD} defaultValue="" />
    </>
  );
}
const page = (id: string, name: string, group: string, View: () => ReactElement): PageManifest =>
  definePage({ id, path: `/${id}`, title: 'title', layout: 'settings', load: async () => ({ default: View }), status: 'ready', sensitive: false, strings: { title: name }, nav: { group, order: 0, icon: 'apps', label: 'title' } } as never);
// Programs is in none of Simple's groups: More tools, Simple's mark, is there exactly when Simple is drawn.
// Account gives the menu its area Account & help, where Full's account menu stands.
const PAGES = [page('home', 'Home', 'main', Home), page('programs', 'Programs', 'build', () => <h1>Programs</h1>), page('account', 'Account', 'account', () => <h1>Account</h1>)];

const ACCOUNT = fixtureWorld.account.id;
const moreTools = () => screen.queryByRole('button', { name: strings['nav.moreTools'] });
const press = async (el: Element) => act(async () => { fireEvent.click(el); });
/** Simple's account menu, in the top bar. */
const openMenu = () => press(screen.getByRole('button', { name: strings['top.account'] }));
/** Full's: beside Home the menu is its strip alone, and an arrow key on Account & help opens that area over the page,
 *  which stays open. The menu's button there also says the person's name. */
async function openFullMenu() {
  const sign = document.querySelector('[data-column="strip"] [data-area="account"]')!;
  await act(async () => { fireEvent.keyDown(sign, { key: 'ArrowRight' }); });
  await press(await screen.findByRole('button', { name: new RegExp(`, ${strings['top.account']}$`) }));
}
/** What is in Full's menu loads as it is first opened (account/PersonMenu.tsx). */
const row = (name: string) => screen.findByRole('menuitemradio', { name: new RegExp(`^${name}`) }, { timeout: 20_000 });

/** The saves sent, and the answer each waits for. */
let sent: unknown[] = [];
let answer: Array<() => void> = [];

const offs: Array<() => void> = [];
beforeEach(async () => {
  sent = [];
  answer = [];
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
  vi.stubGlobal('matchMedia', (q: string) => {
    const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
    const matches = m ? (m[1] === '<' ? 1440 < Number(m[2]) : 1440 >= Number(m[2])) : false;
    return { matches, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false };
  });
  localStorage.clear();
  localStorage.setItem('hub.v3.shell', JSON.stringify({ collapsed: false }));
  __resetLoadSeams.set(false);
  bootFixtureCore({
    keepStorage: true,
    rules: [
      // The account's own save: one revision on, as the API does it, once the test lets it answer.
      reply(readyThemePutRoute, async (req) => {
        sent.push(req.body);
        const body = req.body as { ready: string; expected_rev: number };
        await new Promise<void>((go) => answer.push(go));
        return answers.ok({ data: { ready: body.ready, rev: body.expected_rev + 1 } });
      }),
    ],
  });
  queryClient.clear();
  offs.push(recordReadyThemes(), startThemeSwitch());
});
afterEach(() => {
  while (offs.length) offs.pop()!();
  cleanup();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('Simple from the account menu: drawn once saved, the page kept with its text, and Undo back to Full', async () => {
  // Revisions only rise, and another file's case may have read this account before.
  const rev = (seenReadyThemeRev(ACCOUNT) ?? 0) + 1;
  projectReadyTheme(ACCOUNT, { data: { hub_ready_theme: 'full', hub_ready_theme_rev: rev } });
  const router = buildPageRouter(PAGES, { queryClient, history: createMemoryHistory({ initialEntries: ['/home'] }) }, (ps, routed) => (
    <AppShell pages={ps} dock={null}>
      {routed}
    </AppShell>
  ));
  await act(async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
  const field = await screen.findByRole<HTMLInputElement>('textbox', { name: FIELD });
  fireEvent.change(field, { target: { value: 'half a sentence' } });
  expect(moreTools()).toBeNull();

  await openFullMenu();
  expect(await row(strings['readyTheme.full'])).toHaveAttribute('aria-checked', 'true');
  // An account that can be saved to: the pick is for every device, not for this page only.
  expect(await row(strings['readyTheme.simple'])).toHaveTextContent(strings['readyTheme.everywhere']);
  await press(await row(strings['readyTheme.simple']));
  await waitFor(() => expect(answer).toHaveLength(1));
  expect(sent).toEqual([{ ready: 'simple', via: 'settings', expected_rev: rev }]);
  // Not drawn before the account holds it.
  expect(moreTools()).toBeNull();

  await act(async () => answer[0]!());
  // No click, key or page change in between: the pick is drawn by itself.
  await waitFor(() => expect(moreTools()).not.toBeNull());
  const kept = screen.getByRole('textbox', { name: FIELD });
  expect(kept).toBe(field);
  expect(kept).toHaveValue('half a sentence');

  await openMenu();
  expect(await row(strings['readyTheme.simple'])).toHaveAttribute('aria-checked', 'true');
  await press(screen.getByRole('menuitem', { name: strings['readyTheme.undo'] }));
  await waitFor(() => expect(answer).toHaveLength(2));
  expect(sent[1]).toEqual({ ready: 'full', via: 'undo', expected_rev: rev + 1 });
  await act(async () => answer[1]!());
  await waitFor(() => expect(moreTools()).toBeNull());
  expect(screen.getByRole('textbox', { name: FIELD })).toBe(field);
  expect(field).toHaveValue('half a sentence');
});
