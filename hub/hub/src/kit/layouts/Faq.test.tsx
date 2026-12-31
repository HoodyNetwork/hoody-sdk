// A page's questions: the "?" in the head, the panel it opens (every question, each answer under its own, the field that
// searches and hands words to the agent), and FaqLink: the router-built href, a press on the page and the peek (a press inside
// an overlay, or on a question that cannot be reached). Links and addresses that open the panel: Faq.landing.test.tsx.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider, useRouter } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, type ReactNode, useState } from 'react';
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { hubHref, hubNavigate } from '../../app/hrefs';
import { ConfirmDialog, Drawer } from '../overlays/Overlays';
import { GalleryFaq } from '../gallery/layouts';
import { Faq, FaqLink, type FaqItem } from './Faq';
import { openQuestions } from './faq.testkit';
import { QuestionsSlot } from './headQuestions';
import { QuestionsAsideContext } from './questionsAside';

const ITEMS: FaqItem[] = [
  { id: 'rate', q: 'What is the rate?', a: 'Five percent of what a referral pays.' },
  { id: 'hold', q: 'Why is a payout held?', a: 'Payouts are held for 60 days.', action: { label: 'Program rules', href: '/guide' } },
  { id: 'eligible', q: 'Which purchases count?', a: 'Any delivered server purchase counts.' },
];
const MANY: FaqItem[] = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'].map((id) => ({ id, q: `Question ${id}?`, a: `Answer ${id}.` }));

// jsdom draws nothing: whatever is connected and not hidden counts as drawn here.
const drawn = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'checkVisibility');
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'checkVisibility', { configurable: true, value: () => true });
});
afterEach(() => {
  if (drawn) Object.defineProperty(HTMLElement.prototype, 'checkVisibility', drawn);
  else delete (HTMLElement.prototype as unknown as Record<string, unknown>).checkVisibility;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The kit's routing of a link (the app's AriaBridge): a hub path goes through the router. */
function Bridge({ children }: { children: ReactNode }) {
  const router = useRouter();
  return (
    <AriaRouterProvider navigate={(to) => hubNavigate(to, (href) => void router.navigate({ href } as never))} useHref={hubHref}>
      {children}
    </AriaRouterProvider>
  );
}

/** A page with a head, as every page has one: its "?" stands there. */
async function mount(path: string, el: () => ReactElement, about?: string) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <Bridge>
          <main>
            <header data-testid="head">
              <h1 tabIndex={-1} data-hub-title="">Page</h1>
              <QuestionsSlot about={about} />
            </header>
            {el()}
          </main>
        </Bridge>
      ),
    }),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

const settle = (ms = 5) =>
  act(async () => {
    await new Promise((r) => window.requestAnimationFrame(() => r(undefined)));
    await new Promise((r) => setTimeout(r, ms));
  });

const question = (name: RegExp | string) => screen.getByRole('button', { name });
const sign = () => document.querySelector<HTMLElement>('[data-faq-folded]')!;
const panel = () => screen.queryByRole('dialog', { name: 'Questions' });
const rows = () => [...panel()!.querySelectorAll('li[id^="faq-"]')].map((el) => el.textContent);
const show = async (el: () => ReactElement, about?: string) => {
  const router = await mount('/', el, about);
  await userEvent.click(sign());
  await settle();
  return router;
};

describe('the "?" of the head', () => {
  it('stands in the head, and no question stands on the page until it is pressed', async () => {
    await mount('/', () => <Faq faq={{ items: ITEMS }} />);
    expect(within(screen.getByTestId('head')).getByRole('button', { name: 'Questions' })).toBe(sign());
    expect(sign()).toHaveAttribute('aria-expanded', 'false');
    expect(panel()).toBeNull();
    for (const i of ITEMS) expect(screen.queryByText(i.q)).toBeNull();
  });

  it('a page without a head keeps it where the questions stand: they can always be reached', async () => {
    const router = createRouter({ routeTree: createRootRoute({ component: () => <Faq faq={{ items: ITEMS }} /> }), history: createMemoryHistory({ initialEntries: ['/'] }) });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    expect(await screen.findByRole('button', { name: 'Questions' }, { timeout: 2000 })).toBeInTheDocument();
  });

  it('opens the panel named "Questions" with the name of the page under it; Escape closes it', async () => {
    await show(() => <Faq faq={{ items: ITEMS }} />);
    expect(sign()).toHaveAttribute('aria-expanded', 'true');
    expect(panel()).toHaveTextContent('Page');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel()).toBeNull());
    expect(sign()).toHaveAttribute('aria-expanded', 'false');
  });

  it("a page may name itself as the menu does, and the head's sentence leads the list", async () => {
    await show(() => <Faq faq={{ items: ITEMS, page: 'Files' }} />, 'Everything on this computer.');
    expect(panel()).toHaveTextContent('Files');
    expect(panel()).toHaveTextContent('Everything on this computer.');
  });

  it('each new `asked` number opens the panel; a render with the same number does not', async () => {
    let ask: (n: number) => void = () => undefined;
    function Page() {
      const [n, setN] = useState(0);
      const [, again] = useState(0);
      ask = (v) => { setN(v); again((x) => x + 1); };
      return <Faq faq={{ items: ITEMS }} asked={n} />;
    }
    await mount('/', () => <Page />);
    expect(panel()).toBeNull();
    await act(async () => ask(1));
    expect(panel()).not.toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel()).toBeNull());
    await act(async () => ask(1));
    expect(panel()).toBeNull();
    await act(async () => ask(2));
    expect(panel()).not.toBeNull();
  });

  // The check runs before any hook, so no router is needed to see the throw.
  it('throws in dev when it has no items, and for two items with one id', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Faq faq={{ items: [] }} />)).toThrow(/items/);
    expect(() => render(<Faq faq={{ items: [ITEMS[0]!, { ...ITEMS[1]!, id: 'rate' }] }} />)).toThrow(/duplicate item id "rate"/);
  });
});

describe('the list', () => {
  it('has every question at once, only the first one open, and the keyboard in the field', async () => {
    await show(() => <Faq faq={{ items: MANY }} />);
    expect(MANY.map((i) => question(i.q).getAttribute('aria-expanded'))).toEqual(MANY.map((_, n) => String(n === 0)));
    expect(document.activeElement).toBe(within(panel()!).getByRole('searchbox'));
  });

  it('small headings stand from seven questions on, not over fewer', async () => {
    const grouped = MANY.map((i, n) => ({ ...i, group: n < 4 ? 'Access' : 'Files' }));
    const heads = () => within(panel()!).queryAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    await show(() => <Faq faq={{ items: grouped }} />);
    expect(heads()).toEqual(['Access', 'Files']);
    cleanup();
    await show(() => <Faq faq={{ items: grouped.slice(0, 6) }} />);
    expect(heads()).toEqual([]);
  });

  it('the question about the part of the page in the middle of the window comes first, open, under its own heading', async () => {
    const near = MANY.map((i) => (i.id === 'three' ? { ...i, near: 'part' } : i));
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function box(this: HTMLElement) {
      return (this.id === 'part' ? { top: 0, bottom: 5000 } : { top: 0, bottom: 0 }) as DOMRect;
    });
    await show(() => <><section id="part" /><Faq faq={{ items: near }} /></>);
    expect(within(panel()!).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual(['About what you see now', 'More questions']);
    expect(rows()[0]).toContain('Question three?');
    expect(rows()).toHaveLength(MANY.length);
    expect(question('Question three?')).toHaveAttribute('aria-expanded', 'true');
  });

  it('what the shell offers at the end ("Ask the team") stands in the panel only', async () => {
    const pressed = vi.fn();
    await mount('/', () => (
      <QuestionsAsideContext.Provider value={<button type="button" onClick={pressed}>Ask the team</button>}>
        <Faq faq={{ items: ITEMS }} />
      </QuestionsAsideContext.Provider>
    ));
    expect(screen.queryByText('Ask the team')).toBeNull();
    await userEvent.click(sign());
    await userEvent.click(within(panel()!).getByRole('button', { name: 'Ask the team' }));
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('the field searches the questions and the answers; nothing found is said', async () => {
    await show(() => <Faq faq={{ items: ITEMS }} />);
    const field = within(panel()!).getByRole('searchbox');
    await userEvent.type(field, '60 days');
    expect(rows()).toEqual(['Why is a payout held?']);
    await userEvent.clear(field);
    await userEvent.type(field, 'zebra');
    expect(rows()).toEqual([]);
    expect(within(panel()!).getByText(/^No answer has these words\./)).toBeVisible();
  });
});

describe('one answer', () => {
  it('opens under its question, with its link, and the other questions stay; a second press closes it', async () => {
    await show(() => <Faq faq={{ items: ITEMS }} />);
    expect(screen.queryByRole('link', { name: /Program rules/ })).toBeNull();
    const row = question(/Why is a payout held/);
    await userEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'true');
    expect(document.activeElement).toBe(row);
    const card = document.getElementById('faq-hold')!;
    expect(within(card).getByText('Payouts are held for 60 days.')).toBeVisible();
    expect(within(card).getByRole('link', { name: /Program rules/ })).toHaveAttribute('href', '#/guide');
    expect(rows()).toHaveLength(3);
    await userEvent.click(row);
    expect(row).toHaveAttribute('aria-expanded', 'false');
    // Folded, its link is out of the keyboard's way too.
    expect(document.getElementById('faq-hold-answer')).toHaveAttribute('inert');
  });

  it('two answers stand open side by side: opening one does not close the first, which stands open from the start', async () => {
    await show(() => <Faq faq={{ items: ITEMS }} />);
    await userEvent.click(question(/Why is a payout held/));
    for (const name of [/What is the rate/, /Why is a payout held/]) expect(question(name)).toHaveAttribute('aria-expanded', 'true');
  });

  it('in full where the page gives it so: the short answer, a table, more lines and the way on; the text it replaces is not drawn', async () => {
    const useRich = () => ({
      short: 'Take ==Plus==.', text: '- **Cheaper**: one\n- two', act: { label: 'See plans', href: '/billing' as const },
      table: { head: ['', 'Plus', 'Pro'], rows: [['Price', '**$5**', '$9']] },
    });
    await show(() => <Faq faq={{ items: [{ ...ITEMS[0]!, useRich }] }} />);
    const card = document.getElementById('faq-rate')!;
    expect(card.querySelector('mark')).toHaveTextContent('Plus');
    expect(within(card).getByRole('table', { name: 'What is the rate?' })).toHaveTextContent('Price$5$9');
    expect(within(card).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Cheaper: one', 'two']);
    expect(within(card).getByRole('link', { name: /See plans/ })).toHaveAttribute('href', '#/billing');
    expect(card).not.toHaveTextContent(ITEMS[0]!.a);
  });

  it('its link leads there and closes the panel', async () => {
    const router = await show(() => <Faq faq={{ items: ITEMS }} />);
    await userEvent.click(question(/Why is a payout held/));
    await userEvent.click(screen.getByRole('link', { name: /Program rules/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/guide'));
    await waitFor(() => expect(panel()).toBeNull());
  });

  it('opened anew the panel starts with the first answer open, not with the one read last', async () => {
    await show(() => <Faq faq={{ items: ITEMS }} />);
    await userEvent.click(question(/Why is a payout held/));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel()).toBeNull());
    openQuestions();
    expect(rows()).toHaveLength(3);
    expect(question(/Why is a payout held/)).toHaveAttribute('aria-expanded', 'false');
    expect(question(/What is the rate/)).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('FaqLink: the href', () => {
  it('is the page path and search with #faq-<id>, built by the router (a search value with a special character is serialized its way)', async () => {
    const router = await mount('/p?name=a%26b%20c&n=1', () => <FaqLink item={ITEMS[0]!}>How it works</FaqLink>);
    const link = screen.getByRole('link', { name: 'How it works' });
    const built = router.buildLocation({ to: '/p', search: router.state.location.search, hash: 'faq-rate' } as never).href;
    expect(link).toHaveAttribute('href', `#${built}`);
    // Not a concatenation: the ampersand and the space of the value travel escaped, the hash is last.
    expect(built).toContain('%26');
    expect(built).not.toMatch(/a&b/);
    expect(built.endsWith('#faq-rate')).toBe(true);
  });

  it('keeps the current search when there is none, and an escaped path as it is', async () => {
    const router = await mount('/ai/c/sess_01HX.y%3Az-9', () => <FaqLink item={ITEMS[0]!}>How</FaqLink>);
    const built = router.buildLocation({ to: router.state.location.pathname, search: {}, hash: 'faq-rate' } as never).href;
    expect(screen.getByRole('link', { name: 'How' })).toHaveAttribute('href', `#${built}`);
  });
});

describe('FaqLink on the page', () => {
  const Both = ({ item = ITEMS[0]!, text = 'How it works' }) => <><FaqLink item={item}>{text}</FaqLink><Faq faq={{ items: ITEMS }} /></>;

  it('a press with the "?" on the page navigates to the anchor (a pushed entry) and opens the panel there, no peek', async () => {
    const router = await mount('/p?x=1', () => <Both />);
    const before = router.state.location.state.__TSR_key;
    await act(async () => fireEvent.click(screen.getByRole('link', { name: 'How it works' })));
    await settle();
    expect(router.state.location.hash).toBe('faq-rate');
    expect(router.state.location.search).toMatchObject({ x: 1 });
    expect(router.state.location.state.__TSR_key).not.toBe(before);
    expect(screen.queryByRole('dialog', { name: 'Answer' })).toBeNull();
    expect(panel()).toHaveTextContent(ITEMS[0]!.a);
  });

  it('a Cmd, Ctrl, Shift or Alt press keeps the browser default: no panel, no peek and no client navigation', async () => {
    vi.stubGlobal('open', vi.fn());
    const router = await mount('/p', () => <><Both /><FaqLink item={{ ...ITEMS[1]!, id: 'elsewhere' }}>Why held</FaqLink></>);
    for (const name of ['How it works', 'Why held']) {
      for (const mod of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }]) {
        screen.getByRole('link', { name }).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...mod }));
      }
    }
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.state.location.hash).toBe('');
  });

  it('a question that cannot be reached (the page shows none) opens a peek with the whole answer and its action', async () => {
    const router = await mount('/p', () => <FaqLink item={ITEMS[1]!}>Why held</FaqLink>);
    await act(async () => fireEvent.click(screen.getByRole('link', { name: 'Why held' })));
    await settle();
    const peek = screen.getByRole('dialog', { name: 'Answer' });
    expect(within(peek).getByText('Payouts are held for 60 days.')).toBeInTheDocument();
    expect(within(peek).getByRole('link', { name: /Program rules/ })).toBeInTheDocument();
    expect(router.state.location.hash).toBe('');
  });

  it('a "?" in a hidden or inert part of the page is not reachable: the press peeks', async () => {
    const router = await mount('/p', () => (
      <>
        <FaqLink item={ITEMS[0]!}>How it works</FaqLink>
        <div hidden><QuestionsSlot /><div><Faq faq={{ items: ITEMS }} /></div></div>
      </>
    ));
    await act(async () => fireEvent.click(screen.getByRole('link', { name: 'How it works' })));
    await settle();
    expect(screen.getByRole('dialog', { name: 'Answer' })).toBeInTheDocument();
    expect(router.state.location.hash).toBe('');
  });

  it("the peek's action closes the popover, then navigates to its route", async () => {
    const router = await mount('/p', () => <FaqLink item={ITEMS[1]!}>Why held</FaqLink>);
    await act(async () => fireEvent.click(screen.getByRole('link', { name: 'Why held' })));
    await settle();
    await act(async () => fireEvent.click(within(screen.getByRole('dialog', { name: 'Answer' })).getByRole('link', { name: /Program rules/ })));
    await settle(30);
    expect(screen.queryByRole('dialog', { name: 'Answer' })).toBeNull();
    expect(router.state.location.pathname).toBe('/guide');
  });

  it('Escape closes the peek and focus returns to the link', async () => {
    const user = userEvent.setup();
    await mount('/p', () => <FaqLink item={ITEMS[1]!}>Why held</FaqLink>);
    const link = screen.getByRole('link', { name: 'Why held' });
    await user.click(link);
    await settle();
    expect(screen.getByRole('dialog', { name: 'Answer' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await settle(30);
    expect(screen.queryByRole('dialog', { name: 'Answer' })).toBeNull();
    expect(document.activeElement).toBe(link);
  });
});

describe('FaqLink inside an overlay: always a peek, never a navigation, no action', () => {
  function Host() {
    const [open, setOpen] = useState(true);
    return (
      <>
        <Faq faq={{ items: ITEMS }} />
        <ConfirmDialog isOpen={open} onOpenChange={setOpen} title="Join the program" confirmLabel="Join" onConfirm={() => undefined} body={<FaqLink item={ITEMS[1]!}>Why is it held</FaqLink>} />
      </>
    );
  }

  it('a press opens the peek with the whole answer and no action, and does not navigate', async () => {
    const router = await mount('/p', () => <Host />);
    await settle();
    await act(async () => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('link', { name: 'Why is it held' })));
    await settle();
    const peek = screen.getByRole('dialog', { name: 'Answer' });
    expect(within(peek).getByText('Payouts are held for 60 days.')).toBeInTheDocument();
    expect(within(peek).queryByRole('link')).toBeNull();
    expect(router.state.location.hash).toBe('');
  });

  it('Escape closes only the peek: focus is back on the link and the dialog is still open', async () => {
    const user = userEvent.setup();
    await mount('/p', () => <Host />);
    await settle();
    const link = within(screen.getByRole('alertdialog')).getByRole('link', { name: 'Why is it held' });
    await user.click(link);
    await settle();
    expect(screen.getByRole('dialog', { name: 'Answer' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await settle(30);
    expect(screen.queryByRole('dialog', { name: 'Answer' })).toBeNull();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(document.activeElement).toBe(link);
  });

  it("a dirty Drawer is not asked to close by the peek's Escape (its leave guard does not fire)", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    await mount('/p', () => (
      <Drawer resizeKey="test-faq-peek" isOpen onOpenChange={onOpenChange} title="Edit" dirty discardText="Discard changes?">
        <input aria-label="Name" defaultValue="x" />
        <FaqLink item={ITEMS[1]!}>Why is it held</FaqLink>
      </Drawer>
    ));
    await settle();
    const link = screen.getByRole('link', { name: 'Why is it held' });
    await user.click(link);
    await settle();
    expect(screen.getByRole('dialog', { name: 'Answer' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await settle(30);
    expect(screen.queryByRole('dialog', { name: 'Answer' })).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
    // No discard ask appeared: the drawer never saw a close request.
    expect(screen.queryByText('Discard changes?')).toBeNull();
    expect(document.activeElement).toBe(link);
  });
});

describe('the gallery entry', () => {
  it('shows the "?", a FaqLink on the page that opens its question, and a FaqLink in a ConfirmDialog that peeks', async () => {
    const router = await mount('/_kit', () => <GalleryFaq />);
    await act(async () => fireEvent.click(screen.getByRole('link', { name: 'What is the rate?' })));
    await settle();
    expect(router.state.location.hash).toBe('faq-rate');
    expect(panel()).not.toBeNull();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel()).toBeNull());
    await act(async () => fireEvent.click(screen.getAllByRole('button', { name: 'Join' })[0]!));
    await settle();
    await act(async () => fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('link', { name: 'Why are payouts held?' })));
    await settle();
    expect(within(screen.getByRole('dialog', { name: 'Answer' })).getByText(/held for 60 days/)).toBeInTheDocument();
  });
});
