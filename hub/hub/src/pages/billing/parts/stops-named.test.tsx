// The Wallet's first sentence names the one server that isn't paid, also in a language with a single plural form.
// drawn: the choice between the two sentences is made where it is drawn
import { render, screen } from '@app/testing';
import { makeT } from '@kit';
import type * as Kit from '@kit';
import { expect, it, vi } from 'vitest';
import type * as Data from '../data';
import { inventory } from '../inventory';
import billing from '../strings.en.json';
import type { RawSub } from '../types';
import { AccountSummary } from './AccountSummary';

vi.mock('@kit', async (orig) => ({ ...(await orig<typeof Kit>()), useGo: () => () => undefined }));
vi.mock('../data', async (orig) => ({ ...(await orig<typeof Data>()), useBalance: () => ({ isError: false, isPending: false, data: { general: '42.50', referral: '0.00' }, refetch: () => undefined }) }));

const now = Date.parse('2026-12-29T12:00:00Z');
const sub = (n: number, name: string): RawSub => ({
  id: `a1b2c3d4e5f60718293a4b0${n}`, state: 'active', server_id: `6612aa0b0c0d0e0f1011121${n}`, server_name: `n${n}`, server_display_name: name, auto_renew: false,
  paid_through: '2026-12-29T06:00:00Z', hold_stop_at: '2026-12-30T06:00:00Z',
  terms: { termMonths: 1, nextTermMonths: null, planTerms: [], renewal: { termMonths: 1, billedMonths: 1, freeMonths: 0, discountPercent: 0, listCents: 1000, chargeCents: 1000, savingsCents: 0, effectiveCentsPerMonth: 1000, fallsBackToMonthly: false } },
}) as unknown as RawSub;
/** As Japanese has it: only the form for "other". */
const oneForm = Object.fromEntries(Object.entries(billing).filter(([k]) => !(k.endsWith('_one') && k.replace(/_one$/, '_other') in billing)));
const show = (subs: RawSub[], words: Record<string, string>) =>
  render(<AccountSummary t={makeT(words as typeof billing)} now={now} upcoming={inventory(subs, [], [], { servers: [] }, 4250, now).rows} />);

it.each([['two forms', billing], ['one form', oneForm]])('one server: its name is said (%s)', (_what, words) => {
  show([sub(1, 'Bright Lynx')], words);
  expect(screen.getByText(/^Bright Lynx isn’t paid and stops on Dec 30/)).toBeInTheDocument();
});

it('one server with no price read: the second sentence is about one', () => {
  show([{ ...sub(1, 'Bright Lynx'), terms: undefined } as unknown as RawSub], billing);
  expect(screen.getByText(/^Turn on its auto-renew to keep it\. Your wallet holds \$42\.50\.$/)).toBeInTheDocument();
});

it('a phone: the balance is said, and what is missing has its own line', () => {
  const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(340);
  try {
    const due = { ...sub(1, 'Bright Lynx'), auto_renew: true, hold_stop_at: undefined, paid_through: '2026-12-31T06:00:00Z' } as unknown as RawSub;
    const dear = { ...due, terms: { ...due.terms, renewal: { ...due.terms!.renewal, listCents: 60000, chargeCents: 60000, effectiveCentsPerMonth: 60000 } } } as unknown as RawSub;
    const { container } = show([dear], billing);
    expect(container).toHaveTextContent('Your $42.50 doesn’t cover it.');
    expect(screen.getByText(/^servers need \$[\d,.]+ more until/)).toBeInTheDocument();
  } finally { wide.mockRestore(); }
});

it('two servers: how many', () => {
  show([sub(1, 'Bright Lynx'), sub(2, 'Swift Otter')], oneForm);
  expect(screen.getByText(/^2 servers aren’t paid/)).toBeInTheDocument();
});
