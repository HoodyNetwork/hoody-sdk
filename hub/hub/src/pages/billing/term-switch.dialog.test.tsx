// Vitest: the Change billing term dialog (?termSwitch=<sub id>) over the fixture subscriptions ('subs-terms': n12 on
// yearly billing). A scheduled term the plan no longer sells (its renewal falls back to monthly) opens on what the
// renewal really bills, so a radio is checked and the quote reads. A freshness read that fails sends
// nothing (refetch keeps the older data, so a failed read would otherwise look like an unchanged schedule) and says the
// read failed; a read that shows the schedule moved sends nothing and says the subscription changed.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { useMemo, useSyncExternalStore } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';

const N12 = 'a1b2c3d4e5f60718293a4b01';
const ctl = vi.hoisted(() => {
  const subs = new Set<() => void>();
  const c = { orphanNext: false, failRead: false, moveRead: false, held: false, runs: 0, version: 0 };
  return {
    c,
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
  return {
    ...real,
    useSubs: () => {
      const q = real.useSubs();
      const version = useSyncExternalStore(ctl.subscribe, () => ctl.c.version);
      // n12 made monthly now, with a switch to 6 months scheduled that its plan no longer sells: the API renews it monthly.
      const data = useMemo(() => {
        if (!q.data || !ctl.c.orphanNext) return q.data;
        return {
          ...q.data,
          subs: q.data.subs.map((s: any) => {
            if (s.id !== N12 || !s.terms) return s;
            const monthly = s.terms.planTerms.find((x: any) => x.termMonths === 1);
            return { ...s, terms: { ...s.terms, termMonths: 1, nextTermMonths: 6, renewal: { ...monthly, fallsBackToMonthly: true } } };
          }),
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [q.data, version]);
      const { refetch } = q;
      return useMemo(
        () => ({
          ...q,
          data,
          refetch: (...a: Parameters<typeof refetch>) =>
            ctl.c.failRead
              ? Promise.resolve({ ...q, data, isError: true, error: new Error('read failed') })
              : ctl.c.moveRead
                ? // A fresh read in which n12 now has a switch to 3 months scheduled (moved since the dialog opened).
                  refetch(...a).then((r: any) => ({
                    ...r,
                    data: r.data && { ...r.data, subs: r.data.subs.map((s: any) => (s.id === N12 && s.terms ? { ...s, terms: { ...s.terms, nextTermMonths: 3 } } : s)) },
                  }))
                : refetch(...a),
        }),
        [q, data, refetch],
      );
    },
    useBillingTerm: () => {
      const b = real.useBillingTerm();
      // held: core keeps an unread term change for every row (a hold from an earlier visit).
      return useMemo(
        () => ({
          ...b,
          run: (...a: Parameters<typeof b.run>) => (ctl.c.runs++, b.run(...a)),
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
  ctl.c.held = false;
  ctl.c.runs = 0;
});

async function open() {
  await renderPage(page, { state: 'subs-terms', path: `/billing?view=wallet&termSwitch=${N12}` });
  return screen.findByRole('dialog', { name: strings['switch.title'] }, { timeout: 20000 });
}
const radio = (dialog: HTMLElement, name: string) => within(within(dialog).getByRole('radiogroup', { name: strings['term.label'] })).getByRole('radio', { name: new RegExp(`^${name}`) }) as HTMLInputElement;

describe('Change billing term', () => {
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
  it('an unread change of a server no longer in the list still offers Check again and Stop tracking', async () => {
    ctl.c.held = true;
    await renderPage(page, { state: 'subs-terms', path: '/billing?view=wallet&termSwitch=ffffffffffffffffffffffff' });
    const dialog = await screen.findByRole('dialog', { name: strings['switch.title'] }, { timeout: 20000 });
    expect(await within(dialog).findByRole('button', { name: strings['hold.dismiss'] }, { timeout: 20000 })).toBeEnabled();
    expect(within(dialog).getByRole('button', { name: strings['buy.checkAgain'] })).toBeInTheDocument();
  });
});
