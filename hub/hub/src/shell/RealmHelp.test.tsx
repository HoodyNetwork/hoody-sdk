// The list of realms says what a realm is (the top bar's list, and the phone's sheet): one sentence, and a "?" at its end with an
// example, what sharing gives and the way to the whole answer. The claims are written out here, so a wrong sentence fails.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '@app/fixtures';
import type * as Core from '@core';
import type { PageManifest } from '@kit/page';
import { Bar } from './bar/Bar';
import { ShellDataProvider, type ShellData } from './context';
import { render } from './menu.testkit';
import { PagesProvider } from './pageLinks';

const now = vi.hoisted(() => ({ account: true }));
vi.mock('@core', async (load) => ({ ...(await load<typeof Core>()), useCan: (c: string) => c !== 'account' || now.account }));

let width = 1440;
vi.stubGlobal('matchMedia', (q: string) => {
  const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
  return {
    get matches() { return m ? (m[1] === '<' ? width < Number(m[2]) : width >= Number(m[2])) : false; },
    media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false,
  };
});

const SENTENCE = 'Separate views of your account, each with its own computers, Bots and secrets';
const page = (id: string, path: string) => ({ id, path, title: id, strings: { [id]: id }, load: async () => ({ default: () => null }), status: 'ready' }) as unknown as PageManifest;
const setRealm = vi.fn();
const data = {
  realms: [{ id: 'r1', name: 'Personal', computers: 8 }, { id: 'r2', name: 'Lab', computers: 0 }, { id: 'r3', name: 'Studio', computers: null }], realmId: 'all',
  computers: [{ id: 'c1', name: 'box-one', running: true }], account: { name: 'Ada' }, setRealm, signOut: () => {},
} as unknown as ShellData;

async function open(at: number, shell = data) {
  width = at;
  const Page = () => (
    <PagesProvider pages={[page('home', '/home'), page('realms', '/realms')]}>
      <ShellDataProvider value={shell}><Bar onOpenPalette={() => {}} onOpenShortcuts={() => {}} /></ShellDataProvider>
    </PagesProvider>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/home'] }) });
  await act(async () => { render(<RouterProvider router={router} />); await router.load(); });
  const trigger = at < 768 ? screen.getByRole('button', { name: / Realm and computer$/ }) : document.querySelector('[data-hub-switch="realm"]') as HTMLElement;
  await act(async () => { fireEvent.click(trigger); });
  await screen.findByText(SENTENCE, { exact: false });
}
const mark = () => screen.getByRole('button', { name: 'What is a realm?' });
const tip = () => screen.findByRole('dialog', { name: 'What is a realm?' });

beforeEach(() => { localStorage.clear(); now.account = true; setRealm.mockClear(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe.each([1440, 390])('the list of realms at %i px', (at) => {
  it('says what a realm is, and its "?" gives an example, what sharing gives and the whole answer', async () => {
    await open(at);
    await userEvent.click(mark());
    const box = await tip();
    for (const said of ['A separate view', 'You see only its computers, Bots and secrets.', 'One for staging', 'Apart from production.', 'Share one realm', 'People get every computer in it, not your other realms, vault or wallet.']) expect(box).toHaveTextContent(said);
    // The list stays open under it.
    expect(screen.getByText(SENTENCE, { exact: false })).toBeInTheDocument();
    const more = within(box).getByRole('link', { name: 'Learn more' });
    expect(more).toHaveAttribute('href', '/realms#faq-whatIs');
    await userEvent.click(more);
    await waitFor(() => expect(screen.queryByText(SENTENCE, { exact: false })).toBeNull());
    expect(setRealm).not.toHaveBeenCalled();
  });

  it('opens on keyboard focus alone; Tab goes on to "Learn more", and the first Escape closes only the explanation', async () => {
    // This DOM never says that a focus was made with the keyboard (:focus-visible); here every focus is.
    const real = Element.prototype.matches;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, q: string) { return q === ':focus-visible' ? this === document.activeElement : real.call(this, q); });
    await open(at);
    for (let i = 0; i < 12 && document.activeElement !== mark(); i++) await userEvent.tab();
    expect(mark()).toHaveFocus();
    const box = await tip();
    await userEvent.tab();
    expect(within(box).getByRole('link', { name: 'Learn more' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'What is a realm?' })).toBeNull());
    expect(screen.getByText(SENTENCE, { exact: false })).toBeInTheDocument();
  });

  it('says of every realm how many computers it has, 0 too, or that they are not counted yet', async () => {
    await open(at);
    for (const [name, said] of [['Personal', '8 computers'], ['Lab', '0 computers'], ['Studio', 'Computers not counted yet']] as const) {
      // The phone's row is named by the realm alone and described by its count; the list's row says both.
      if (at < 768) expect(screen.getByRole('button', { name })).toHaveAccessibleDescription(expect.stringContaining(said));
      else expect(screen.getByRole('option', { name: new RegExp(`^${name}`) })).toHaveTextContent(said);
    }
  });

  it('a shared access, whose one realm is never counted, is not told that a count is on its way', async () => {
    await open(at, { ...data, realms: [{ id: 'r3', name: 'Studio', computers: null }], realmId: 'r3', setRealm: undefined } as unknown as ShellData);
    expect(screen.queryByText('Computers not counted yet')).toBeNull();
    if (at < 768) expect(screen.getByRole('button', { name: 'Studio' })).not.toHaveAttribute('aria-describedby');
  });
});

it('a session the realms page shows nothing to gets the explanation without the link', async () => {
  now.account = false;
  await open(1440);
  await userEvent.click(mark());
  expect(within(await tip()).queryByRole('link')).toBeNull();
});
