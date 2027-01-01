// Vitest: the order of a plan names the plan's catalogue monthly price only for a plan sold monthly alone. A
// plan whose one term on sale is longer (monthly off for new sales) shows no catalogue price: it is not what is sold.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { lineOf } from './order/order.testing';
import order from './order/strings.en.json';
import page from './page';
import type * as Data from './data';

// Plus (fam-plus, $10.00 a month) sells yearly only here; Pro (fam-pro, $25.00 a month) sells monthly only.
type Term = { termMonths: number };
type Plan = { family_id: string; terms: Term[] };
type PlansRead = { data?: unknown };
vi.mock('./data', async (orig) => {
  const a = await orig<typeof Data>();
  const seen = new WeakMap<object, Plan[]>();
  const shape = (list: Plan[]): Plan[] => {
    let out = seen.get(list);
    if (!out) {
      out = list.map((p) =>
        p.family_id === 'fam-plus'
          ? { ...p, terms: p.terms.filter((x) => x.termMonths > 1) }
          : p.family_id === 'fam-pro'
            ? { ...p, terms: p.terms.filter((x) => x.termMonths === 1) }
            : p,
      );
      seen.set(list, out);
    }
    return out;
  };
  return {
    ...a,
    usePlans: () => {
      const q: PlansRead = a.usePlans();
      return Array.isArray(q.data) ? { ...q, data: shape(q.data as Plan[]) } : q;
    },
  };
});

// The price read answers for one plan per state: Plus in plans-terms, Pro in checkout-terms-medium (fixtures.ts buyTerms).
async function open(plan: string, state = 'plans-terms') {
  await renderPage(page, { state, path: `/billing?checkout=buy&plan=${plan}` });
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  await within(dialog).findByRole('checkbox', undefined, { timeout: 20000 });
  return dialog;
}

describe('the order of a plan and the catalogue monthly price', () => {
  it('a plan whose only term on sale is yearly shows no monthly list price', async () => {
    const dialog = await open('fam-plus');
    expect(within(dialog).getByRole('heading', { name: 'Get Plus' })).toBeInTheDocument();
    expect(dialog.textContent).not.toMatch(/\$10(\.00)? ?(\/|a) ?month/);
  });
  it('a plan sold monthly alone says its monthly price', async () => {
    const dialog = await open('fam-pro', 'checkout-terms-medium');
    expect(within(dialog).getByRole('heading', { name: 'Get Pro' })).toBeInTheDocument();
    expect(lineOf(dialog, order['again.month'])).toHaveTextContent('$25.00');
  });
  it('a price read that says another price: the catalogue\'s is not named beside it', async () => {
    const dialog = await open('fam-pro');
    expect(within(dialog).queryByText(/\$25\.00/)).toBeNull();
  });
});
