// Vitest: the buy checkout's subtitle names the plan's catalogue monthly price only for a plan sold monthly alone. A
// plan whose one term on sale is longer (monthly off for new sales) shows no catalogue price: it is not what is sold.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import page from './page';

// Small (fam-plus, $12.00 a month) sells monthly and yearly in this state; here it sells yearly only.
vi.mock('./data', async (orig) => {
  const a: Record<string, any> = await orig();
  const seen = new WeakMap<object, unknown[]>();
  const yearlyOnly = (list: any[]) => {
    let out = seen.get(list);
    if (!out) {
      out = list.map((p) => (p.family_id === 'fam-plus' ? { ...p, terms: p.terms.filter((x: any) => x.termMonths > 1) } : p));
      seen.set(list, out);
    }
    return out;
  };
  return {
    ...a,
    usePlans: () => {
      const q = a.usePlans();
      return Array.isArray(q.data) ? { ...q, data: yearlyOnly(q.data) } : q;
    },
  };
});

async function open(plan: string) {
  await renderPage(page, { state: 'plans-terms', path: `/billing?checkout=buy&plan=${plan}` });
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  await within(dialog).findByRole('checkbox', undefined, { timeout: 20000 });
  return dialog;
}

describe('buy checkout subtitle and the catalogue monthly price', () => {
  it('a plan whose only term on sale is yearly shows no monthly list price', async () => {
    const dialog = await open('fam-plus');
    expect(within(dialog).getByText('Small')).toBeInTheDocument();
    expect(within(dialog).queryByText('Small · $12.00 / month')).toBeNull();
  });
  it('a plan sold monthly alone keeps its monthly price', async () => {
    const dialog = await open('fam-max');
    expect(within(dialog).getByText('Large · $59.00 / month')).toBeInTheDocument();
  });
});
