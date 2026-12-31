// An address that names the questions: `#faq` opens the panel with its list, `#faq-<id>` with that answer open and in focus. Once
// per history entry (the mark lives on the entry itself), and only once there is a head to stand in and no other window is open.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider, useRouter } from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, type ReactNode, useState } from 'react';
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hubHref, hubNavigate } from '../../app/hrefs';
import { ConfirmDialog } from '../overlays/Overlays';
import { OverlayClosedNotice, overlaysBusy } from '../overlays/shared';
import { Faq, FaqLink, type FaqItem } from './Faq';
import { openAnswer } from './faq.testkit';
import { QuestionsSlot } from './headQuestions';

const ITEMS: FaqItem[] = [
  { id: 'rate', q: 'What is the rate?', a: 'Five percent of what a referral pays.' },
  { id: 'hold', q: 'Why is a payout held?', a: 'Payouts are held for 60 days.' },
  { id: 'eligible', q: 'Which purchases count?', a: 'Any delivered server purchase counts.' },
];

// jsdom draws nothing: whatever is connected and not hidden counts as drawn here.
const drawn = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'checkVisibility');
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'checkVisibility', { configurable: true, value: () => true });
});
afterEach(() => {
  if (drawn) Object.defineProperty(HTMLElement.prototype, 'checkVisibility', drawn);
  else delete (HTMLElement.prototype as unknown as Record<string, unknown>).checkVisibility;
});

function Bridge({ children }: { children: ReactNode }) {
  const router = useRouter();
  return (
    <AriaRouterProvider navigate={(to) => hubNavigate(to, (href) => void router.navigate({ href } as never))} useHref={hubHref}>
      {children}
    </AriaRouterProvider>
  );
}

async function mount(path: string, el: () => ReactElement) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <Bridge><main><h1 tabIndex={-1} data-hub-title="">Page</h1><QuestionsSlot />{el()}</main></Bridge> }),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return router;
}

const settle = (ms = 40) =>
  act(async () => {
    await new Promise((r) => window.requestAnimationFrame(() => r(undefined)));
    await new Promise((r) => setTimeout(r, ms));
  });

const panel = () => screen.queryByRole('dialog', { name: 'Questions' });
/** The question whose answer is open in the panel; null while all are closed or the panel is shut. */
const answer = openAnswer;
const shut = async () => {
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(panel()).toBeNull());
  await settle();
};
const go = (router: Awaited<ReturnType<typeof mount>>, href: string) => act(async () => { await router.navigate({ href } as never); });
const Plain = () => <Faq faq={{ items: ITEMS }} />;

describe('an address with a question', () => {
  it('#faq-<id> opens the panel with that answer, the keyboard on its question', async () => {
    await mount('/p#faq-hold', () => <Plain />);
    await settle();
    expect(answer()).toBe('Why is a payout held?');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Why is a payout held?' }));
    expect(screen.getByText('Payouts are held for 60 days.')).toBeVisible();
  });

  it('a link to a question while the panel stands open opens it there, folded or searched away as it was', async () => {
    const router = await mount('/p', () => <Plain />);
    const row = (name: string) => screen.getByRole('button', { name });
    await userEvent.click(row('Questions'));
    await settle();
    await go(router, '/p?n=1#faq-hold');
    await settle();
    await userEvent.click(row('Why is a payout held?'));
    await userEvent.type(screen.getByRole('searchbox'), 'rate');
    expect(screen.queryByRole('button', { name: 'Why is a payout held?' })).toBeNull();
    await go(router, '/p?n=2#faq-hold');
    await settle();
    expect(row('Why is a payout held?')).toHaveAttribute('aria-expanded', 'true');
    expect(document.activeElement).toBe(row('Why is a payout held?'));
    await go(router, '/p?n=3#faq-rate');
    await settle();
    expect(row('What is the rate?')).toHaveAttribute('aria-expanded', 'true');
    expect(document.activeElement).toBe(row('What is the rate?'));
    // Closed, the keyboard is back on the "?".
    await shut();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Questions' }));
  });

  it('the late look for the focus leaves it on the panel\'s own Close', async () => {
    await mount('/p#faq', () => <Plain />);
    await settle();
    const cross = screen.getAllByRole('button', { name: 'Close' })[0]!;
    act(() => cross.focus());
    await settle(500);
    expect(document.activeElement).toBe(cross);
  });

  it('#faq opens the list, its first answer open', async () => {
    await mount('/p#faq', () => <Plain />);
    await settle();
    expect(panel()!.querySelectorAll('li[id^="faq-"]')).toHaveLength(3);
    expect(answer()).toBe('What is the rate?');
  });

  it.each(['faq-nope', 'connect', 'xxxxrate'])('#%s names none of them: nothing opens, the address stays', async (hash) => {
    const router = await mount(`/p#${hash}`, () => <Plain />);
    await settle();
    expect(panel()).toBeNull();
    expect(router.state.location.hash).toBe(hash);
  });

  it('a page whose questions come later, or whose question is added later, opens it then', async () => {
    let grow: (n: number) => void = () => undefined;
    function Late() {
      const [n, setN] = useState(0);
      grow = setN;
      return n ? <Faq faq={{ items: ITEMS.slice(0, n) }} /> : <p>loading</p>;
    }
    await mount('/p#faq-hold', () => <Late />);
    await act(async () => grow(1));
    await settle();
    expect(panel()).toBeNull();
    await act(async () => grow(3));
    await settle();
    expect(answer()).toBe('Why is a payout held?');
  });
});

describe('once per history entry', () => {
  it('closed again it stays closed on that entry, also when the page is drawn anew; a new entry opens it', async () => {
    let toggle: () => void = () => undefined;
    function Page() {
      const [on, setOn] = useState(true);
      toggle = () => setOn((v) => !v);
      return on ? <Plain /> : null;
    }
    const router = await mount('/p#faq-hold', () => <Page />);
    await settle();
    expect((router.history.location.state as { faqLanded?: string[] }).faqLanded).toEqual(['faq-hold']);
    await shut();
    await act(async () => toggle());
    await act(async () => toggle());
    await settle();
    expect(panel()).toBeNull();
    await go(router, '/p?again=1#faq-rate');
    await settle();
    expect(answer()).toBe('What is the rate?');
  });

  it('Back to an entry that named a question does not open it again over what the person went back for', async () => {
    const router = await mount('/p#faq-hold', () => <Plain />);
    await settle();
    await shut();
    await go(router, '/p?n=2');
    await act(async () => router.history.back());
    await settle();
    expect(router.state.location.hash).toBe('faq-hold');
    expect(panel()).toBeNull();
  });

  it('the same link pressed twice opens the answer twice, each time a new entry', async () => {
    const router = await mount('/p', () => <><FaqLink item={ITEMS[2]!}>What counts</FaqLink><Plain /></>);
    const key = () => (router.state.location.state as { __TSR_key?: string }).__TSR_key;
    const seen = [key()];
    for (let i = 0; i < 2; i += 1) {
      await act(async () => fireEvent.click(screen.getByRole('link', { name: 'What counts' })));
      await settle();
      expect(answer()).toBe('Which purchases count?');
      seen.push(key());
      await shut();
    }
    expect(new Set(seen).size).toBe(3);
  });
});

describe('it waits for its turn', () => {
  it('behind an open window nothing opens; when that window has closed, the answer does', async () => {
    let reveal: () => void = () => undefined;
    function Behind() {
      const [open, setOpen] = useState(true);
      const [ready, setReady] = useState(false);
      reveal = () => setReady(true);
      return (
        <>
          {ready && <Plain />}
          <ConfirmDialog isOpen={open} onOpenChange={setOpen} title="Leave?" confirmLabel="Leave" onConfirm={() => setOpen(false)} body="Are you sure?" />
        </>
      );
    }
    await mount('/p#faq-rate', () => <Behind />);
    await settle();
    await act(async () => reveal());
    await settle();
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    expect(panel()).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Cancel' })));
    await waitFor(() => expect(answer()).toBe('What is the rate?'), { timeout: 3000 });
  });

  it('a window that is still closing counts as open', async () => {
    let close: () => void = () => undefined;
    function Exiting() {
      const [on, setOn] = useState(true);
      close = () => setOn(false);
      return on ? <OverlayClosedNotice /> : null;
    }
    await mount('/p#faq-rate', () => <><Exiting /><Plain /></>);
    await settle();
    expect(panel()).toBeNull();
    await act(async () => close());
    await waitFor(() => expect(answer()).toBe('What is the rate?'), { timeout: 3000 });
    await shut();
    expect(overlaysBusy()).toBe(false);
  });
});
