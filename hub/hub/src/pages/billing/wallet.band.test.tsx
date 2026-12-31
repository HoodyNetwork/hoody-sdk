// Vitest: the card that says what the wallet holds and what falls due ("Your statement"). It has the page's one Add funds,
// whatever the width of the page; a suspended account can not press it; a balance that was not read shows no amount.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import page from './page';
import strings from './strings.en.json';

// Every observer here reports this width for what it observes, like a real layout at that width.
const layout = vi.hoisted(() => ({ width: 1200, observers: new Set<() => void>() }));
beforeEach(() => {
  layout.width = 1200;
  layout.observers = new Set();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private fire: (() => void) | null = null;
      constructor(private cb: (entries: unknown[], o: unknown) => void) {}
      observe(el: Element) {
        this.fire = () => this.cb([{ target: el, contentRect: { width: layout.width, height: 600 } }], this);
        layout.observers.add(this.fire);
        this.fire();
      }
      unobserve() {}
      disconnect() {
        if (this.fire) layout.observers.delete(this.fire);
        this.fire = null;
      }
    },
  );
});
afterEach(() => { vi.unstubAllGlobals(); });

const T = 60_000;
const up = async (state?: string) => {
  const r = await renderPage(page, { state, path: '/billing?view=wallet' });
  const card = await screen.findByRole('region', { name: strings['st.title'] }, { timeout: 20_000 });
  return { ...r, card };
};
const add = (el: HTMLElement) => within(el).queryAllByRole('button', { name: strings['addFunds.name'] });

describe('the wallet card', () => {
  it('has the one Add funds of the page, and it opens the Add funds window', async () => {
    const { card, router } = await up();
    expect(add(document.body)).toHaveLength(1);
    await userEvent.click(add(card)[0]!);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sheet: 'funds' }));
  }, T);

  it('keeps that one at every width, with no floating copy', async () => {
    layout.width = 390;
    const { card } = await up();
    const once = () => {
      expect(add(card)).toHaveLength(1);
      expect(add(document.body)).toHaveLength(1);
      expect(document.querySelector('[data-hub-fab]')).toBeNull();
    };
    await waitFor(once);
    act(() => {
      layout.width = 1200;
      [...layout.observers].forEach((fire) => fire());
    });
    await waitFor(once);
  }, T);

  it('a suspended account can not press it, and hears why', async () => {
    const { card, router } = await up('banned');
    await waitFor(() => expect(add(card)[0]).toHaveAttribute('aria-disabled', 'true'));
    expect(add(card)[0]).toHaveAccessibleDescription(strings['mkt.suspended']);
    await userEvent.click(add(card)[0]!);
    expect(router.state.location.search).not.toHaveProperty('sheet');
  }, T);

  it('a balance that was not read: said, with Try again and no amount of the wallet', async () => {
    const { card } = await up('widget-balance-error');
    expect(await within(card).findByText(strings.balanceErr)).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: /try again|retry/i })).toBeInTheDocument();
    expect(card.textContent).not.toMatch(/Your wallet holds|Your \$[\d,.]+ covers/);
  }, T);

  it('an access key that may read neither the wallet nor the servers: said, and no Try again that would change nothing', async () => {
    const { queryClient } = await up();
    const refused = Object.assign(new Error('refused'), { kind: 'not_sent', notSent: true, code: 'TOKEN_SESSION_REFUSED' });
    await act(async () => {
      for (const q of queryClient.getQueryCache().getAll().filter((x) => /"billing","(balance|subs|kinds)"/.test(JSON.stringify(x.queryKey)))) {
        q.setState({ status: 'error', error: refused, fetchStatus: 'idle' });
      }
    });
    const card = screen.getByRole('region', { name: strings['st.title'] });
    await within(card).findByText(strings.balanceErr, {}, { timeout: 20_000 });
    expect(within(card).queryByRole('button', { name: /try again|retry/i })).toBeNull();
    const list = document.querySelector('[data-band="list-failed"]');
    expect(list).not.toBeNull();
    expect(within(list as HTMLElement).queryByRole('button')).toBeNull();
  }, T);
});
