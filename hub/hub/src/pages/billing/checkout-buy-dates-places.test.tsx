// Vitest: Buy a plan says one date and one place all the way through. The date it is paid until is the API's own
// paid_through, before and after the press, by the same format; the place carries its country in the Hub's language, its
// city as the API gives it. The footer's "tick the box first" leads to the box.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { installLanguage } from '@kit/lang';
import { attemptChange, attemptQuote } from './checkout-live';
import { resetUnknownCheckouts } from './data';
import { day } from './logic';
import { PAY, findPaid, lineOf, findPriced } from './order/order.testing';
import order from './order/strings.en.json';
import page from './page';
import { placeName, placeParts, planRegions } from './plans-regions';
import strings from './strings.en.json';

// The first window of a file loads its parts: 8 s were measured on a test computer, later ones 1 to 2 s.
vi.setConfig({ testTimeout: 60000 });

const openBuy = async () => {
  resetUnknownCheckouts();
  await renderPage(page, { path: '/billing?checkout=buy&plan=fam-plus' });
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  await findPriced(dialog, PAY.buy);
  return dialog;
};

describe('Buy a plan: the date it is paid until', () => {
  // Close to midnight UTC, where a UTC day and a local day would differ.
  it.each(['2027-01-22T23:40:00.000Z', '2027-01-22T00:10:00.000Z'])('the price and the receipt read the same day from %s', (at) => {
    const region = { region: 'de-fra', country: 'DE', city: 'Frankfurt' };
    const quote = attemptQuote(
      'buy',
      { action: 'purchase', plan_id: 'p', price_cents_per_month: 1000, term_months: 12, billed_months: 12, free_months: 0, discount_percent: 0, list_cents: 12000, charge_cents: 12000, savings_cents: 0, effective_cents_per_month: 1000, paid_through: at, cap: null, available: true, region },
      { generalCents: 50000, referralCents: 0, spendableCents: 50000, server: '', termMonths: 12 },
    );
    const before = quote.notes.find((n) => n.k === 'buy.paidUntilEff')?.v?.date;
    const done = attemptChange({ ok: true, result: { operation: { charge_cents: 12000 }, subscription: { paid_through: at, region }, replayed: false, failed: false } } as unknown as Parameters<typeof attemptChange>[0], null);
    const until = done.outcome === 'done' ? done.data?.until : null;
    expect(until).toBe(at);
    expect(before).toBe(day(until));
  });

  it('the sample purchase: the renewal date of the price is the date of the receipt', async () => {
    const dialog = await openBuy();
    const [from, to] = strings['co.renewsFromWallet'].split('{{date}}');
    const said = lineOf(dialog, order.then)!.textContent!;
    const date = said.split(from!)[1]!.split(to!.split('{{')[0]!)[0]!;
    expect(within(dialog).getByRole('checkbox')).toBeChecked();
    await userEvent.click(within(dialog).getByRole('button', { name: PAY.buy }));
    await findPaid('$10.00');
    expect(lineOf(dialog, order['done.until'])).toHaveTextContent(date);
  });
});

describe('Buy a plan: the footer line leads to the agreement', () => {
  it('a press focuses the box and ticks nothing; ticked, the line is gone', async () => {
    const dialog = await openBuy();
    const box = within(dialog).getByRole('checkbox');
    await userEvent.click(box); // it opens ticked
    await userEvent.click(within(dialog).getByRole('button', { name: strings.consent }));
    await waitFor(() => expect(box).toHaveFocus());
    expect(box).not.toBeChecked();
    await userEvent.click(box);
    expect(within(dialog).queryByRole('button', { name: strings.consent })).toBeNull();
  });
});

describe('a place in the language of the Hub', () => {
  afterEach(() => installLanguage('en', null, []));
  const FRA = { region: 'de-fra', country: 'DE', city: 'Frankfurt' };
  const SG = { region: 'sg-sin', country: 'SG', city: 'Singapore' };

  it('English, as the terminal always is: the names as before', () => {
    expect([FRA, SG, { region: 'us-nyc', country: 'US', city: 'New York' }].map(placeName)).toEqual(['Frankfurt, Germany', 'Singapore', 'New York, United States']);
    expect(placeName({ region: 'de-fra', country: 'DE', city: '' })).toBe('Germany');
    expect(placeName({ region: 'de-fra', country: '', city: '' })).toBe('DE-FRA');
  });

  it.each([['de', 'Deutschland', 'Singapur'], ['fr', 'Allemagne', 'Singapour'], ['ar', 'ألمانيا', 'سنغافورة']])('%s: the country by its own name there, the city as it is, a city-state once', (lang, germany, singapore) => {
    installLanguage(lang, {}, ['en', lang]);
    // Arabic writes its own comma, also after a city in Latin letters.
    const frankfurt = lang === 'ar' ? `Frankfurt، ${germany}` : `Frankfurt, ${germany}`;
    expect(placeName(FRA)).toBe(frankfurt);
    expect(placeParts(FRA)).toEqual({ city: 'Frankfurt', country: germany });
    expect(placeName(SG)).toBe(singapore);
    const read = planRegions({ isPending: false, isError: false, data: [{ ...FRA, available: true }] });
    expect(read).toMatchObject({ regions: [{ name: frankfurt }] });
  });
});
