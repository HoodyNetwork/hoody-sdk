// Vitest: "Continue to payment" in the Add funds panel never puts the browser's own "leave this page?" question in
// front of the provider's page. The real core and the real form (useFunds) in a kit Drawer as the page mounts it; only
// the navigation itself (leaveTo) is observed: at the moment the Hub navigates, the test asks the question the way the
// browser does, with a cancelable beforeunload on window.
// The panel opens the payment page once its answer is drawn, when it has no request out and no typed amount left: its
// own leave question has stood down by then. Nothing is silenced for anybody else: while the request is out a reload
// is asked about as before, another panel's unsaved work is still asked about at the redirect, and the panel asks
// again as soon as it holds unsent work.
// The same ordinary path never reads as a warning: while this tab's own first request is out the page's band says the
// top-up is being set up, and nothing says it "may have gone through".
// eslint-disable-next-line no-restricted-imports -- a test harness for the hook, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness for the hook, not page code
import { createHashHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fs from 'node:fs';
import path from 'node:path';
import { Component, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Drawer, useStrings } from '@kit';
import { queryClient } from '@core/query';
import { boot, calls, deferred, onFetch, settle, UID, type Reply } from '@core/test/env';
import { useFunds } from './parts/Funds';
import { HeldTopUpSlot } from './parts/HeldTopUp';
import strings from './strings.en.json';
import lost from '@kit/states/lostAnswer.strings.en.json';

/** True when the page would ask before unloading. */
function asks(): boolean {
  const e = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
}

// What the browser would have asked when the Hub navigated: one entry per navigation, [address, asked].
const left = vi.hoisted(() => [] as Array<[string, boolean]>);
// `refuse`: the browser refuses the navigation, as window.location.assign does by throwing.
const nav = vi.hoisted(() => ({ refuse: false }));
vi.mock('./data', async (orig) => {
  const a: Record<string, unknown> = await orig();
  // leaveTo is the page's one navigation (data.web.ts: window.location.assign). Here it records the address and what
  // the browser would ask at that very moment, and stays on the page.
  return {
    ...a,
    useTopUp: a.useTopUpLive,
    useTopUpHeld: a.useTopUpHeldLive,
    leaveTo: (u: string) => {
      left.push([u, asks()]);
      if (nav.refuse) throw new DOMException('refused', 'SecurityError');
    },
  };
});

/** Stands in for the page's error boundary: says so when the panel was torn down by an error. */
class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override render(): ReactNode {
    return this.state.failed ? <p>The page failed.</p> : this.props.children;
  }
}

// The panel as the page mounts it (view.tsx FundsOpen), over the page's own band for a held top-up. `other`: a second
// panel that holds unsaved work of its own.
function FundsDrawer({ other = false }: { other?: boolean }) {
  const t = useStrings(strings);
  const funds = useFunds(t, () => undefined, t('action.cancel'), null, false, { subtitleShown: true });
  return (
    <>
      <HeldTopUpSlot t={t} banned={false} />
      {other && (
        <Drawer resizeKey="test-billing-funds-depart-other" isOpen onOpenChange={() => undefined} title="Other work" size="sm" dirty>
          <p>Unsaved work of another panel.</p>
        </Drawer>
      )}
      <Drawer resizeKey="test-billing-funds-depart" isOpen onOpenChange={() => undefined} title={t('top.title')} subtitle={t('top.lede')} size="sm" busy={funds.busy} dirty={funds.dirty} footer={funds.footer}>
        {funds.body}
      </Drawer>
    </>
  );
}
const band = () => document.querySelector<HTMLElement>('[data-band="topup-unknown"]');

// Every router's history is ended in teardown: it listens on window (beforeunload, popstate) until then.
const histories: Array<{ destroy: () => void }> = [];
async function mount(other = false) {
  const history = createHashHistory();
  histories.push(history);
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <Boundary>
          <FundsDrawer other={other} />
        </Boundary>
      ),
    }),
    history,
  });
  await act(async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await router.load();
  });
}

const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await settle();
};
const AVAIL: Reply = { status: 200, body: { data: { card: { enabled: true, min_usd: 5, max_usd: 2000 }, crypto: { enabled: true, min_usd: 5, max_usd: 2000 } } } };
const URL_PAY = 'https://checkout.stripe.com/c/pay/cs_test_9';
const PAID: Reply = { status: 201, body: { data: { intent: {}, checkout_url: URL_PAY } } };
const LOST: Reply = { status: 500, body: {} };
const WARNS = 'A $20.00 top-up may have gone through. [alert]';
const CALM = 'Setting up your $20.00 top-up.';
// Core's stored record of held top-ups, as another tab of the same account would write it.
const STORE = 'hub.v3.topup_pending';
function otherTabHolds(amount: string): void {
  // eslint-disable-next-line no-restricted-globals -- the test plays another tab writing core's record
  localStorage.setItem(STORE, JSON.stringify([{ user_id: UID, key: 'k'.repeat(24), method: 'card', amount, at: Date.now() }]));
  act(() => {
    window.dispatchEvent(new StorageEvent('storage', { key: STORE }));
  });
}
const REFUSED: Reply = { status: 400, body: { statusCode: 400, error: 'Bad Request', code: 'PAYMENT_PROVIDER_REFUSED', message: 'Refused' } };

/** What the page band read as, at every change of the page from now on: its title, with "[alert]" when it warns
 *  (the note that a held top-up went away elsewhere is a reading of its own). */
function watchBand(): { seen: string[]; stop: () => void } {
  const seen: string[] = [];
  const note = (): void => {
    const b = band();
    const gone = (document.body.textContent ?? '').includes(strings['top.resolvedTitle']) ? strings['top.resolvedTitle'] : '(none)';
    const now = b ? (b.querySelector('strong')?.textContent ?? '') + (b.querySelector('[role="alert"]') || b.matches('[role="alert"]') ? ' [alert]' : '') : gone;
    if (seen[seen.length - 1] !== now) seen.push(now);
  };
  note();
  const mo = new MutationObserver(note);
  mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  return { seen, stop: () => { note(); mo.disconnect(); } };
}

/** The lock every record write waits for is held by someone else until the returned function is called. */
function holdTheLock(): () => void {
  const real = (navigator as unknown as { locks: { request: (name: string, fn: () => unknown) => Promise<unknown> } }).locks;
  const open = deferred<void>();
  Object.defineProperty(navigator, 'locks', { configurable: true, value: { request: (name: string, fn: () => unknown) => open.p.then(() => real.request(name, fn)) } });
  return () => {
    Object.defineProperty(navigator, 'locks', { configurable: true, value: real });
    open.res();
  };
}

/** The form's amount field. */
const amountField = (): HTMLElement => screen.getByRole('textbox', { name: strings['top.amount'] });

/** The amount field with `text` typed in place of what it held. */
async function typeAmount(text: string): Promise<void> {
  const field = await screen.findByRole('textbox', { name: strings['top.amount'] });
  await userEvent.clear(field);
  await userEvent.type(field, text);
}

/** The title of the receipt the panel shows once the payment page is next ($20.00 by card unless said otherwise). */
const receiptTitle = (amount = '$20.00'): string => strings['top.leaveTitleCard'].replace('{{amount}}', amount);

beforeEach(() => {
  left.length = 0;
  nav.refuse = false;
  boot();
  queryClient.clear();
});
afterEach(() => {
  cleanup();
  for (const h of histories.splice(0)) h.destroy();
});

describe('Add funds: the browser is not asked when the Hub leaves for the payment page', () => {
  it('while the request is out a reload is asked about; the Hub\'s navigation to the provider is not', async () => {
    const answer = deferred<Reply>();
    onFetch((c) => (c.method === 'GET' ? AVAIL : answer.p));
    await mount();
    await act(flush);
    const go = await screen.findByRole('button', { name: strings['top.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    await userEvent.click(go);
    await act(flush);
    // The request is really in flight: the person closing or reloading the tab now is asked first.
    expect(left).toEqual([]);
    expect(asks()).toBe(true);
    // The ordinary wait: the page says the top-up is being set up, and nothing reads as a warning.
    await waitFor(() => expect(band()).not.toBeNull());
    expect(within(band()!).getByText(CALM)).toBeInTheDocument();
    expect(within(band()!).queryByRole('alert')).toBeNull();
    expect(document.body.textContent).not.toMatch(/may have gone through/);
    expect(screen.queryByText(lost.title)).toBeNull();
    await act(async () => {
      answer.res(PAID);
      await flush();
    });
    await waitFor(() => expect(left).toHaveLength(1));
    // The navigation itself: the provider's address, and no question in front of it.
    expect(left[0]).toEqual([URL_PAY, false]);
    // What the person reads meanwhile is the receipt of what was asked for, with the link as the way on.
    expect(await screen.findByText(receiptTitle())).toBeInTheDocument();
    expect(screen.getByRole('link', { name: strings['top.open'] })).toHaveAttribute('href', URL_PAY);
    // The answer came: nothing is held any more, and nothing ever said it may have gone through.
    await waitFor(() => expect(band()).toBeNull());
    expect(document.body.textContent).not.toMatch(/may have gone through/);
    expect(screen.queryByText(strings['top.resolvedTitle'])).toBeNull();
  });

  it('a typed amount is not asked about either when its own send leaves for the provider', async () => {
    onFetch((c) => (c.method === 'GET' ? AVAIL : PAID));
    await mount();
    await act(flush);
    await typeAmount('75');
    // Typed and not sent: closing the tab would lose it, so the browser asks.
    expect(asks()).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: strings['top.go'] }));
    await waitFor(() => expect(left).toHaveLength(1));
    expect(left[0]).toEqual([URL_PAY, false]);
  });
});

describe('Add funds: the redirect silences nobody else, and nothing afterwards', () => {
  it('another panel\'s unsaved work is still asked about when the top-up leaves for the provider', async () => {
    onFetch((c) => (c.method === 'GET' ? AVAIL : PAID));
    await mount(true);
    await act(flush);
    const go = await screen.findByRole('button', { name: strings['top.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    await userEvent.click(go);
    await waitFor(() => expect(left).toHaveLength(1));
    // The other panel's work would be lost by this navigation: the browser asks, as it does for a reload.
    expect(left[0]).toEqual([URL_PAY, true]);
  });

  it('when the page did not leave, the panel holds nothing to lose and asks nothing; the payment page opens once', async () => {
    onFetch((c) => (c.method === 'GET' ? AVAIL : PAID));
    await mount();
    await act(flush);
    const go = await screen.findByRole('button', { name: strings['top.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    await userEvent.click(go);
    await waitFor(() => expect(left).toHaveLength(1));
    expect(left[0]).toEqual([URL_PAY, false]);
    // The navigation did not happen (this test keeps the page). Nothing is held now, so nothing is asked.
    await act(flush);
    expect(asks()).toBe(false);
    // The form gave way to the receipt: there is no field left to type a second payment into.
    expect(screen.getByText(receiptTitle())).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: strings['top.amount'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['top.go'] })).toBeNull();
    // Another draw of the panel (the Why opened) never opens the payment page a second time.
    await userEvent.click(screen.getByRole('button', { name: strings['top.why.q'] }));
    await act(flush);
    expect(asks()).toBe(false);
    expect(left).toHaveLength(1);
  });
});

describe('Add funds: an answered top-up never reads as a warning, at any moment', () => {
  it.each([
    ['the record write runs at once', false],
    ['the record write waits behind another holder of the lock', true],
  ] as const)('the payment page answer, while %s: the band goes from calm to gone', async (_how, waits) => {
    const answer = deferred<Reply>();
    onFetch((c) => (c.method === 'GET' ? AVAIL : answer.p));
    await mount();
    await act(flush);
    const go = await screen.findByRole('button', { name: strings['top.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    await userEvent.click(go);
    await act(flush);
    await waitFor(() => expect(band()).not.toBeNull());
    const watch = watchBand();
    const release = waits ? holdTheLock() : null;
    await act(async () => {
      answer.res(PAID);
      await flush();
    });
    await waitFor(() => expect(left).toHaveLength(1));
    if (release) {
      // The Hub is already leaving for the payment page; what the page still shows is the calm notice.
      expect(watch.seen).toEqual([CALM]);
      await act(async () => {
        release();
        await flush();
      });
    }
    await waitFor(() => expect(band()).toBeNull());
    watch.stop();
    expect(watch.seen).toEqual([CALM, '(none)']);
  });

  it('a first send the API refuses: the band goes from calm to gone, and the panel says nothing was charged', async () => {
    const answer = deferred<Reply>();
    onFetch((c) => (c.method === 'GET' ? AVAIL : answer.p));
    await mount();
    await act(flush);
    const go = await screen.findByRole('button', { name: strings['top.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    await userEvent.click(go);
    await act(flush);
    await waitFor(() => expect(band()).not.toBeNull());
    const watch = watchBand();
    await act(async () => {
      answer.res(REFUSED);
      await flush();
    });
    await waitFor(() => expect(band()).toBeNull());
    watch.stop();
    expect(watch.seen).toEqual([CALM, '(none)']);
    const said = document.querySelector('[data-outcome="failed"]');
    expect(said?.textContent).toContain(strings['top.failed']);
    expect(screen.queryByText(strings['top.resolvedTitle'])).toBeNull();
    expect(left).toEqual([]);
  });
});

describe('Add funds: only this tab\'s own first send reads as the ordinary wait', () => {
  async function send(): Promise<void> {
    await mount();
    await act(flush);
    const go = await screen.findByRole('button', { name: strings['top.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    await userEvent.click(go);
    await act(flush);
  }

  it('an answer that is lost turns the calm notice into the warning, and it stays', async () => {
    const answer = deferred<Reply>();
    onFetch((c) => (c.method === 'GET' ? AVAIL : answer.p));
    await send();
    await waitFor(() => expect(band()).not.toBeNull());
    const watch = watchBand();
    await act(async () => {
      answer.res(LOST);
      await flush();
    });
    await waitFor(() => expect(within(band()!).getByRole('alert')).toBeInTheDocument());
    await act(flush);
    watch.stop();
    expect(watch.seen).toEqual([CALM, WARNS]);
    expect(left).toEqual([]);
  });

  it('a top-up another tab holds, found when this send is admitted: the warning for that one, never the calm notice', async () => {
    onFetch((c) => (c.method === 'GET' ? AVAIL : PAID));
    await mount();
    await act(flush);
    const go = await screen.findByRole('button', { name: strings['top.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    const watch = watchBand();
    // This send waits for the lock; meanwhile another tab's top-up of the same account is held.
    const release = holdTheLock();
    await userEvent.click(go);
    await act(flush);
    otherTabHolds('33.00');
    await act(async () => {
      release();
      await flush();
    });
    await waitFor(() => expect(band()).not.toBeNull());
    await act(flush);
    watch.stop();
    expect(watch.seen).toEqual(['(none)', 'A $33.00 top-up may have gone through. [alert]']);
    // Nothing was sent beside it.
    expect(calls.filter((c) => c.method === 'POST')).toEqual([]);
    expect(left).toEqual([]);
  });

  it('a record still held long after its definite answer is read as it is: the warning', async () => {
    const answer = deferred<Reply>();
    onFetch((c) => (c.method === 'GET' ? AVAIL : answer.p));
    await send();
    await waitFor(() => expect(band()).not.toBeNull());
    const watch = watchBand();
    // The record cannot be dropped: someone else keeps the lock.
    const release = holdTheLock();
    const timers = vi.spyOn(globalThis, 'setTimeout');
    await act(async () => {
      answer.res(PAID);
      await flush();
    });
    await waitFor(() => expect(left).toHaveLength(1));
    expect(watch.seen).toEqual([CALM]);
    // The wait the page gives the drop runs out (its timer is run here, not waited for).
    const waits = timers.mock.calls.filter((c) => c[1] === 10_000);
    timers.mockRestore();
    expect(waits).toHaveLength(1);
    await act(async () => {
      (waits[0]![0] as () => void)();
      await flush();
    });
    expect(watch.seen).toEqual([CALM, WARNS]);
    await act(async () => {
      release();
      await flush();
    });
    await waitFor(() => expect(band()).toBeNull());
    watch.stop();
    expect(watch.seen).toEqual([CALM, WARNS, '(none)']);
  });
});

describe('Add funds: while the request is out the form is frozen', () => {
  it('the method and the amount cannot be changed until the answer; what was sent is what the payment page is for', async () => {
    const answer = deferred<Reply>();
    const bodies: unknown[] = [];
    onFetch((c) => {
      if (c.method === 'GET') return AVAIL;
      bodies.push(c.body);
      return answer.p;
    });
    await mount();
    await act(flush);
    const go = await screen.findByRole('button', { name: strings['top.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    const fifty = (): HTMLElement => screen.getByRole('button', { name: '$50' });
    const crypto = (): HTMLElement => screen.getByRole('radio', { name: new RegExp('^' + strings['top.crypto']) });
    expect(amountField()).toBeEnabled();
    expect(fifty()).toBeEnabled();
    expect(crypto()).toBeEnabled();
    await userEvent.click(go);
    await act(flush);
    // Out: the field, the quick amounts and the method take nothing.
    expect(amountField()).toBeDisabled();
    expect(fifty()).toBeDisabled();
    expect(crypto()).toBeDisabled();
    await userEvent.click(fifty());
    await userEvent.click(crypto());
    expect(amountField()).toHaveValue('20');
    expect(screen.getByRole('button', { name: '$20' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('radio', { name: new RegExp('^' + strings['top.card']) })).toBeChecked();
    await act(async () => {
      answer.res(REFUSED);
      await flush();
    });
    // Answered: the form takes input again, and really takes it.
    await waitFor(() => expect(amountField()).toBeEnabled());
    expect(crypto()).toBeEnabled();
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toMatchObject({ amount: '20.00' });
    await userEvent.click(crypto());
    expect(crypto()).toBeChecked();
    await userEvent.click(fifty());
    expect(amountField()).toHaveValue('50');
    await typeAmount('30');
    expect(amountField()).toHaveValue('30');
  });

  it('a typed amount is locked with the rest while its request is out', async () => {
    const answer = deferred<Reply>();
    onFetch((c) => (c.method === 'GET' ? AVAIL : answer.p));
    await mount();
    await act(flush);
    await typeAmount('75');
    const field = amountField;
    await userEvent.click(screen.getByRole('button', { name: strings['top.go'] }));
    await act(flush);
    expect(field()).toBeDisabled();
    expect(field()).toHaveValue('75');
    await act(async () => {
      answer.res(REFUSED);
      await flush();
    });
    await waitFor(() => expect(field()).toBeEnabled());
  });
});

describe('Add funds: a navigation the browser refuses', () => {
  it('keeps the panel with "Open the payment page" as the way on', async () => {
    nav.refuse = true;
    onFetch((c) => (c.method === 'GET' ? AVAIL : PAID));
    await mount();
    await act(flush);
    const go = await screen.findByRole('button', { name: strings['top.go'] });
    await waitFor(() => expect(go).toBeEnabled());
    await userEvent.click(go);
    await waitFor(() => expect(left).toHaveLength(1));
    await act(flush);
    expect(screen.queryByText('The page failed.')).toBeNull();
    expect(screen.getByText(receiptTitle())).toBeInTheDocument();
    expect(screen.getByRole('link', { name: strings['top.open'] })).toHaveAttribute('href', URL_PAY);
    // Tried once, not again on every draw.
    expect(left).toHaveLength(1);
  });
});

// A tripwire for a new redirect site, not a proof: it reads the sources for the direct forms only.
describe('inventory: where the billing page navigates the document', () => {
  const dir = __dirname;
  const read = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8');
  /** The source without its comments: a call that is only written about is not a call. */
  const code = (f: string) => read(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const sources = (): string[] => {
    const files: string[] = [];
    const walk = (d: string): void => {
      for (const e of fs.readdirSync(path.join(dir, d), { withFileTypes: true })) {
        const rel = path.join(d, e.name);
        if (e.isDirectory()) { if (e.name !== 'term-golden') walk(rel); }
        else if (/\.tsx?$/.test(e.name) && !/\.(test|spec|term)\.tsx?$/.test(e.name)) files.push(rel);
      }
    };
    walk('.');
    return files;
  };

  const navigates = /\blocation\s*\.\s*(assign|replace)\s*\(|\blocation(\s*\.\s*href)?\s*=[^=]/;
  // What reads like a departure and is none: only these exact words, only in these files. Everything else there is still checked.
  const NO_DEPARTURE: Readonly<Record<string, { words: string; why: string }>> = {
    'frame.tsx': { words: 'const location = useLiveLocation();', why: "a name for the Hub's own address, which it only reads" },
    'lineup/ServersPage.tsx': { words: 'const location = useLiveLocation();', why: "a name for the Hub's own address, which it only reads" },
    'parts/CheckoutDrawer.tsx': { words: 'location={order.location}', why: 'the city a server stands in, handed to the order form' },
  };
  const checked = (f: string, src = code(f)): string => {
    const none = NO_DEPARTURE[f.split(path.sep).join('/')];
    return none ? src.replaceAll(none.words, '') : src;
  };

  it('a named exception hides nothing else in its file', () => {
    for (const [f, { words }] of Object.entries(NO_DEPARTURE)) {
      expect(navigates.test(checked(f, words))).toBe(false);
      for (const leaves of ['window.location.assign(url)', 'location.replace(url)', 'location.href = url', 'window.location = url']) expect(navigates.test(checked(f, `${words}\n${leaves}`))).toBe(true);
    }
  });

  it('a direct location call or assignment is written in data.web.ts, and nowhere else', () => {
    const files = sources();
    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((f) => navigates.test(checked(f)))).toEqual(['data.web.ts']);
  });

  it('leaveTo is called from the panel and from the held top-up band only', () => {
    // data.web.ts declares it ("function leaveTo("), which is not a call; data.ts only re-exports it.
    const callers = sources().filter((f) => /(?<!function )\bleaveTo\(/.test(code(f)));
    expect(callers.sort()).toEqual([path.join('parts', 'Funds.tsx'), path.join('parts', 'HeldTopUp.tsx')]);
  });
});
