// Vitest: the Change billing term dialog (?termSwitch=<sub id>) over the fixture subscriptions ('subs-terms': n12 on
// yearly billing). A scheduled term the plan no longer sells (its renewal falls back to monthly) opens on what the
// renewal really bills, so a radio is checked and the quote reads. A freshness read that fails sends
// nothing (refetch keeps the older data, so a failed read would otherwise look like an unchanged schedule) and says the
// read failed; a read that shows the schedule moved sends nothing and says the subscription changed. The plan, the
// paid-through date, the renewal's charge and the offers of its terms belong to the schedule, and the price is asked
// again for the new one, whichever read brought it. Confirm waits for that price, and is off while it cannot be read.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { useMemo, useSyncExternalStore } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import lost from '@kit/states/lostAnswer.strings.en.json';
import type * as Data from './data';
import page from './page';
import moves from './parts/ExtendDialog.strings.en.json';
import strings from './strings.en.json';

const N12 = 'a1b2c3d4e5f60718293a4b01';
const ctl = vi.hoisted(() => {
  const subs = new Set<() => void>();
  const c = {
    orphanNext: false,
    failRead: false,
    moveRead: false,
    // What the next read finds changed on n12, and whether the page has it already.
    planRead: null as null | 'plan' | 'charge' | 'date' | 'offer',
    moved: false,
    // The price of the changed row is still being read.
    priceOut: false,
    // The price was read once, and its refresh fails.
    priceFails: false,
    // The API's refusal of the price (its code), or of the change itself.
    priceRefused: null as null | string,
    sendRefused: null as null | string,
    held: false,
    runs: 0,
    // The reads before a send, one that is still out, and what the price's own read answers now.
    reads: 0,
    waitRead: null as Promise<void> | null,
    quote: {} as { chargeCents?: number; savingsCents?: number; paidThrough?: string; nextPaidThrough?: string },
    asked: [] as string[],
    version: 0,
  };
  const tell = () => {
    c.version++;
    for (const f of subs) f();
  };
  return {
    c,
    /** The changed row reaches the page; its price is not answered yet. */
    shift() {
      if (c.moved) return;
      c.moved = true;
      c.priceOut = true;
      tell();
    },
    /** The changed row's own price arrives. */
    price() {
      c.priceOut = false;
      tell();
    },
    failPrice() {
      c.priceFails = true;
      tell();
    },
    set(k: 'orphanNext' | 'failRead' | 'moveRead' | 'held', v: boolean) {
      c[k] = v;
      c.version++;
      for (const f of subs) f();
    },
    subscribe(f: () => void) {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
});
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  // n12 upgraded, dearer at its renewal, paid for longer, or its other terms on another offer; its own terms are the same.
  const changed = (s: any) => {
    if (s.id !== N12 || !s.terms) return s;
    if (ctl.c.planRead === 'plan') return { ...s, plan_id: 'plan-pro-v2' };
    if (ctl.c.planRead === 'date') return { ...s, paid_through: '2031-01-31T00:00:00.000Z' };
    if (ctl.c.planRead === 'offer') return { ...s, terms: { ...s.terms, planTerms: s.terms.planTerms.map((x: any) => ({ ...x, discountPercent: x.discountPercent + 1 })) } };
    return { ...s, terms: { ...s.terms, renewal: { ...s.terms.renewal, chargeCents: s.terms.renewal.chargeCents + 1500 } } };
  };
  return {
    ...real,
    useSubs: () => {
      const q = real.useSubs();
      const version = useSyncExternalStore(ctl.subscribe, () => ctl.c.version);
      // n12 made monthly now, with a switch to 6 months scheduled that its plan no longer sells: the API renews it monthly.
      const data = useMemo(() => {
        if (q.data && ctl.c.moved) return { ...q.data, subs: q.data.subs.map(changed) };
        if (!q.data || !ctl.c.orphanNext) return q.data;
        return {
          ...q.data,
          subs: q.data.subs.map((s: any) => {
            if (s.id !== N12 || !s.terms) return s;
            const monthly = s.terms.planTerms.find((x: any) => x.termMonths === 1);
            return { ...s, terms: { ...s.terms, planTerms: s.terms.planTerms.filter((x: any) => x.termMonths !== 6), termMonths: 1, nextTermMonths: 6, renewal: { ...monthly, fallsBackToMonthly: true } } };
          }),
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [q.data, version]);
      const { refetch } = q;
      return useMemo(
        () => ({
          ...q,
          data,
          refetch: async (...a: Parameters<typeof refetch>) => {
            ctl.c.reads++;
            if (ctl.c.waitRead) await ctl.c.waitRead;
            return ctl.c.failRead
              ? Promise.resolve({ ...q, data, isError: true, error: new Error('read failed') })
              : ctl.c.moveRead
                ? // A fresh read in which n12 now has a switch to 3 months scheduled (moved since the dialog opened).
                  refetch(...a).then((r: any) => ({
                    ...r,
                    data: r.data && { ...r.data, subs: r.data.subs.map((s: any) => (s.id === N12 && s.terms ? { ...s, terms: { ...s.terms, nextTermMonths: 3 } } : s)) },
                  }))
                : ctl.c.planRead
                  ? // A fresh read that finds n12 changed: the page has it from then on too, as after any read.
                    refetch(...a).then((r: any) => {
                      ctl.shift();
                      return { ...r, data: r.data && { ...r.data, subs: r.data.subs.map(changed) } };
                    })
                  : refetch(...a);
          },
        }),
        [q, data, refetch],
      );
    },
    // Each price asked for, by its term and the schedule it is shown for (the read's key).
    useSwitchQuote: (ask: Parameters<typeof real.useSwitchQuote>[0]) => {
      const key = ask ? `${ask.term} at ${ask.schedule}` : '';
      if (key && !ctl.c.asked.includes(key)) ctl.c.asked.push(key);
      const q = real.useSwitchQuote(ask);
      useSyncExternalStore(ctl.subscribe, () => ctl.c.version);
      if (!q.data) return q;
      if (ctl.c.priceRefused) return { ...q, data: undefined, isError: true, error: Object.assign(new Error('refused'), { code: ctl.c.priceRefused, status: 409 }) } as unknown as typeof q;
      if (ctl.c.priceFails) return { ...q, isError: true, error: new Error('price not read') } as unknown as typeof q;
      if (Object.keys(ctl.c.quote).length) return { ...q, data: { ...q.data, ...ctl.c.quote } } as unknown as typeof q;
      // The changed row has another price, once it is read; under the old schedule the old one stands.
      if (!ask || ask.schedule === ctl.c.asked[0]!.split(' at ')[1]) return q;
      return (ctl.c.priceOut ? { ...q, data: undefined, isPending: true } : { ...q, data: { ...q.data, chargeCents: 4321 } }) as unknown as typeof q;
    },
    useBillingTerm: () => {
      const b = real.useBillingTerm();
      // held: core keeps an unread term change for every row (a hold from an earlier visit).
      return useMemo(
        () => ({
          ...b,
          run: (...a: Parameters<typeof b.run>) => (ctl.c.runs++, ctl.c.sendRefused ? Promise.resolve({ outcome: 'failed', code: ctl.c.sendRefused } as unknown as Awaited<ReturnType<typeof b.run>>) : b.run(...a)),
          ...(ctl.c.held ? { rowHeld: () => true, holds: async () => [{ vars: { id: N12, term_months: 1 }, hold: 'h-term' }] } : {}),
        }),
        [b],
      );
    },
  };
});

afterEach(() => {
  ctl.c.orphanNext = false;
  ctl.c.failRead = false;
  ctl.c.moveRead = false;
  ctl.c.planRead = null;
  ctl.c.moved = false;
  ctl.c.priceOut = false;
  ctl.c.priceFails = false;
  ctl.c.priceRefused = null;
  ctl.c.sendRefused = null;
  ctl.c.held = false;
  ctl.c.runs = 0;
  ctl.c.reads = 0;
  ctl.c.waitRead = null;
  ctl.c.quote = {};
  ctl.c.asked = [];
});

async function open() {
  await renderPage(page, { state: 'subs-terms', path: `/billing?view=wallet&termSwitch=${N12}` });
  return screen.findByRole('dialog', { name: strings['switch.title'] }, { timeout: 20000 });
}
const radio = (dialog: HTMLElement, name: string) => within(within(dialog).getByRole('radiogroup', { name: strings['term.label'] })).getByRole('radio', { name: new RegExp(`^${name}`) }) as HTMLInputElement;

// Confirm is off in two ways (kit Dialog): with a reason it is aria-disabled and says why; while the price is still being
// read there is no reason to give, and it is natively disabled.
describe('Change billing term', () => {
  it.each([
    ['a higher price', { chargeCents: 2500 }, '$25.00', false],
    ['a lower price', { chargeCents: 1500 }, '$15.00', false],
    ['another saving', { savingsCents: 300 }, null, false],
    ['another renewal date', { paidThrough: '2032-01-01T00:00:00.000Z' }, null, false],
    ['another paid period', { nextPaidThrough: '2033-01-01T00:00:00.000Z' }, null, false],
    ['a price that moves during the read before the send', { chargeCents: 3000 }, '$30.00', true],
  ] as const)('%s under the press sends nothing, is said, and the next press sends', async (_what, update, price, during) => {
    ctl.c.quote = { chargeCents: 2000 };
    const dialog = await open();
    await waitFor(() => expect(radio(dialog, 'Yearly')).toBeChecked());
    const user = userEvent.setup();
    await user.click(radio(dialog, 'Monthly'));
    const total = async (text: string) => waitFor(() => expect(within(dialog).getAllByText(text).length).toBeGreaterThan(0));
    await total('$20.00');
    const target = within(dialog).getByRole('button', { name: strings['switch.confirm'] });
    await waitFor(() => expect(target).toBeEnabled());
    ctl.c.reads = 0;
    let resume = (): void => undefined;
    if (during) {
      ctl.c.waitRead = new Promise<void>((resolve) => { resume = resolve; });
      await user.click(target);
      expect(ctl.c.reads).toBe(1);
    } else await user.pointer({ target, keys: '[MouseLeft>]' });
    act(() => {
      Object.assign(ctl.c.quote, update);
      ctl.price();
    });
    if (price) await total(price);
    if (during) await act(async () => resume());
    else await user.pointer({ target, keys: '[/MouseLeft]' });
    const said = price ? moves['ext.priceChanged'].replace('{{from}}', '$20.00').replace('{{to}}', price) : moves['switch.changed'];
    await waitFor(() => expect(ctl.c.runs || dialog.textContent?.includes(said)).toBeTruthy());
    expect([ctl.c.reads, ctl.c.runs]).toEqual([during ? 1 : 0, 0]);
    expect(dialog).toHaveTextContent(said);
    await user.click(target);
    await waitFor(() => expect(ctl.c.runs).toBe(1));
  });
  // Coming back onto the button with the mouse still down is the same press: it agreed to the price at its first down.
  it('a price that moves while the held pointer is off the button: back on it and let go sends nothing, and says so', async () => {
    ctl.c.quote = { chargeCents: 2000 };
    const dialog = await open();
    await waitFor(() => expect(radio(dialog, 'Yearly')).toBeChecked());
    const user = userEvent.setup();
    await user.click(radio(dialog, 'Monthly'));
    const total = async (text: string) => waitFor(() => expect(within(dialog).getAllByText(text).length).toBeGreaterThan(0));
    await total('$20.00');
    const target = within(dialog).getByRole('button', { name: strings['switch.confirm'] });
    await waitFor(() => expect(target).toBeEnabled());
    ctl.c.reads = 0;
    await user.pointer([{ target, keys: '[MouseLeft>]' }, { target: within(dialog).getByRole('radiogroup', { name: strings['term.label'] }) }]);
    act(() => {
      Object.assign(ctl.c.quote, { chargeCents: 2500 });
      ctl.price();
    });
    await total('$25.00');
    await user.pointer([{ target }, { target, keys: '[/MouseLeft]' }]);
    const said = moves['ext.priceChanged'].replace('{{from}}', '$20.00').replace('{{to}}', '$25.00');
    await waitFor(() => expect(ctl.c.reads || dialog.textContent?.includes(said)).toBeTruthy());
    expect([ctl.c.reads, ctl.c.runs]).toEqual([0, 0]);
    expect(dialog).toHaveTextContent(said);
    await user.click(target);
    await waitFor(() => expect(ctl.c.runs).toBe(1));
  });

  it('a scheduled term no longer sold opens on monthly (what the renewal bills), checked, with its quote', async () => {
    ctl.set('orphanNext', true);
    const dialog = await open();
    await within(dialog).findByText(/^Next renewal/, undefined, { timeout: 20000 });
    expect(radio(dialog, 'Monthly').checked).toBe(true);
    expect(within(dialog).queryByText(strings['switch.quoteErr'])).toBeNull();
  });
  it('the yearly row opens on its own term (control), disabling Schedule switch with the footer reason instead of a quote', async () => {
    const dialog = await open();
    const send = await within(dialog).findByRole('button', { name: strings['switch.confirm'] }, { timeout: 20000 });
    expect(radio(dialog, 'Yearly').checked).toBe(true);
    expect(within(dialog).queryByText(/^Next renewal/)).toBeNull();
    expect(send).toHaveAttribute('aria-disabled', 'true');
    expect(send).toHaveAccessibleDescription(strings['switch.pick']);
    // Every term says what it costs before one is picked, and the way out beside the change is Cancel.
    const group = within(dialog).getByRole('radiogroup', { name: strings['term.label'] });
    await waitFor(() => expect(group.textContent?.match(/\$\d[\d,.]*/g)).toHaveLength(within(group).getAllByRole('radio').length));
    expect(within(dialog).getByRole('button', { name: strings['action.cancel'] })).toBeInTheDocument();
    // Another term picked: the quote (its Ledger) comes back and Schedule switch enables.
    await userEvent.click(radio(dialog, 'Monthly'));
    await within(dialog).findByText(/^Next renewal/, undefined, { timeout: 20000 });
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'));
  });
  it('the freshness read fails: nothing is sent, and the dialog says the read failed, not that the subscription changed', async () => {
    const dialog = await open();
    await waitFor(() => expect(radio(dialog, 'Yearly').checked).toBe(true), { timeout: 20000 });
    await userEvent.click(radio(dialog, 'Monthly'));
    ctl.set('failRead', true);
    const send = await within(dialog).findByRole('button', { name: strings['switch.confirm'] });
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(send);
    expect(await within(dialog).findByText(strings['subs.loadErr'])).toBeInTheDocument();
    expect(within(dialog).queryByText(strings['switch.unread'])).toBeNull();
    expect(ctl.c.runs).toBe(0);
  });
  it('the freshness read shows the schedule moved: nothing is sent, and the dialog says the subscription changed (control)', async () => {
    const dialog = await open();
    await waitFor(() => expect(radio(dialog, 'Yearly').checked).toBe(true), { timeout: 20000 });
    await userEvent.click(radio(dialog, 'Monthly'));
    ctl.set('moveRead', true);
    const send = await within(dialog).findByRole('button', { name: strings['switch.confirm'] });
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(send);
    expect(await within(dialog).findByText(strings['switch.unread'])).toBeInTheDocument();
    expect(within(dialog).queryByText(strings['subs.loadErr'])).toBeNull();
    expect(ctl.c.runs).toBe(0);
  });
  // The price confirmed was the earlier plan's (or the earlier date's, or offer's): the row's own terms are the same in all.
  it.each(['plan', 'charge', 'date', 'offer'] as const)('the freshness read shows another %s with the same terms: nothing is sent, Confirm waits for the new price, and only the next press sends', async (moved) => {
    const dialog = await open();
    await waitFor(() => expect(radio(dialog, 'Yearly').checked).toBe(true), { timeout: 20000 });
    await userEvent.click(radio(dialog, 'Monthly'));
    ctl.c.planRead = moved;
    const send = await within(dialog).findByRole('button', { name: strings['switch.confirm'] });
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'));
    const before = ctl.c.asked.filter((a) => a.startsWith('1 at ')).length;
    expect(before).toBe(1);
    await userEvent.click(send);
    expect(await within(dialog).findByText(strings['switch.unread'])).toBeInTheDocument();
    expect(ctl.c.runs).toBe(0);
    await waitFor(() => expect(ctl.c.asked.filter((a) => a.startsWith('1 at '))).toHaveLength(2));
    // The new price is still out: neither the old one nor a send.
    await waitFor(() => expect(send).toBeDisabled());
    expect(within(dialog).queryByText(/^Next renewal/)).toBeNull();
    await userEvent.click(send);
    expect(ctl.c.runs).toBe(0);
    act(() => ctl.price());
    await waitFor(() => expect(dialog).toHaveTextContent('$43.21'));
    await waitFor(() => expect(send).toBeEnabled());
    expect(send).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(send);
    await waitFor(() => expect(ctl.c.runs).toBe(1));
  });
  it('the row changes by a read in the background: the price under it is asked again at once, before any press', async () => {
    const dialog = await open();
    await waitFor(() => expect(radio(dialog, 'Yearly').checked).toBe(true), { timeout: 20000 });
    await userEvent.click(radio(dialog, 'Monthly'));
    await within(dialog).findByText(/^Next renewal/, undefined, { timeout: 20000 });
    const send = within(dialog).getByRole('button', { name: strings['switch.confirm'] });
    ctl.c.planRead = 'date';
    act(() => ctl.shift());
    await waitFor(() => expect(within(dialog).queryByText(/^Next renewal/)).toBeNull());
    expect(send).toBeDisabled();
    act(() => ctl.price());
    await waitFor(() => expect(dialog).toHaveTextContent('$43.21'));
    expect(ctl.c.runs).toBe(0);
  });
  it('a price that was read once and then fails to refresh: Confirm is off with that reason, and nothing is sent', async () => {
    const dialog = await open();
    await waitFor(() => expect(radio(dialog, 'Yearly').checked).toBe(true), { timeout: 20000 });
    await userEvent.click(radio(dialog, 'Monthly'));
    const send = await within(dialog).findByRole('button', { name: strings['switch.confirm'] });
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'));
    act(() => ctl.failPrice());
    await waitFor(() => expect(send).toHaveAttribute('aria-disabled', 'true'));
    expect(send).toHaveAccessibleDescription(strings['switch.quoteErr']);
    await userEvent.click(send);
    expect(ctl.c.runs).toBe(0);
  });
  it('an upgrade of the server is under way, seen at the price: one plain sentence, nothing to confirm, and a read again', async () => {
    ctl.c.priceRefused = 'SUBSERVER_DORMANT';
    const dialog = await open();
    expect(await within(dialog).findAllByText(strings['switch.changing'], {}, { timeout: 20000 })).toHaveLength(1);
    expect(dialog).not.toHaveTextContent(strings['switch.quoteErr']);
    expect(within(dialog).getByRole('button', { name: strings['buy.checkAgain'] })).toBeEnabled();
    expect(within(dialog).queryByRole('button', { name: strings['switch.confirm'] })).toBeNull();
    expect(ctl.c.runs).toBe(0);
  });
  it('the upgrade started after the price was read: the change is refused with the same sentence', async () => {
    ctl.c.sendRefused = 'SUBSERVER_DORMANT';
    const dialog = await open();
    await waitFor(() => expect(radio(dialog, 'Yearly').checked).toBe(true), { timeout: 20000 });
    await userEvent.click(radio(dialog, 'Monthly'));
    const send = within(dialog).getByRole('button', { name: strings['switch.confirm'] });
    await waitFor(() => expect(send).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(send);
    expect(await within(dialog).findByText(strings['switch.changing'])).toBeInTheDocument();
    expect(within(dialog).queryByText(strings['switch.failed'])).toBeNull();
    expect(ctl.c.runs).toBe(1);
  });
  it('while a change is unread nothing that sends is offered, and Check again sends nothing', async () => {
    ctl.c.held = true;
    const dialog = await open();
    await userEvent.click(await within(dialog).findByRole('button', { name: lost.check }, { timeout: 20000 }));
    await waitFor(() => expect(within(dialog).getByRole('button', { name: lost.check })).not.toHaveAttribute('aria-disabled', 'true'));
    expect(within(dialog).queryByRole('button', { name: strings['switch.confirm'] })).toBeNull();
    expect(ctl.c.runs).toBe(0);
  });
  it('an unread change of a server no longer in the list still offers Check again and Stop tracking', async () => {
    ctl.c.held = true;
    await renderPage(page, { state: 'subs-terms', path: '/billing?view=wallet&termSwitch=ffffffffffffffffffffffff' });
    const dialog = await screen.findByRole('dialog', { name: strings['switch.title'] }, { timeout: 20000 });
    const more = await within(dialog).findByRole('button', { name: lost.more }, { timeout: 20000 });
    expect(within(dialog).getByRole('button', { name: lost.check })).toBeInTheDocument();
    await userEvent.click(more);
    expect(await screen.findByRole('menuitem', { name: /Stop tracking/ })).toBeInTheDocument();
  });
});
