// Vitest: the short form of what is for sale (Brief.tsx), as Home and Get started show it: a list that couldn't be read is said, and
// machines without a price by the month never take the page down.
import { act, fireEvent, isOff, renderPage, screen, waitFor, within } from '@app/testing';
import { onAPhone } from '@app/testing.phone';
import { interpolate } from '@kit';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import page from '../page';
import { listings } from '../servers/fixtures';
import type { Listing } from '../servers/logic';
import { Brief } from './Brief';
import { machineOffer } from './offers.pure';
import words from './strings.en.json';
import { type W, question } from './words';

const WAIT = { timeout: 15_000 };
const SLOW = 40_000;
type What = { shared?: boolean; whole?: boolean };
type Answer = 'lost' | Error | Listing[];
type Reads = { plans?: 'lost' | []; stock?: Answer; offers?: Answer };

const KEYS = { plans: '"billing","plans"', stock: '"billing","servers.stock"', offers: '"billing","servers.offers"' } as const;

/** The short form alone, with the three lists answering as given (the sample ones where nothing is said). */
async function show({ shared = true, whole = true }: What, reads: Reads, state = 'world') {
  const only = { ...page, load: () => Promise.resolve({ default: () => <main><Brief shared={shared} whole={whole} from="/home" /></main> }) };
  const { queryClient } = await renderPage(only as typeof page, { state });
  if (shared || whole) await waitFor(() => expect(document.querySelector('[data-brief]')).not.toBeNull(), WAIT);
  await act(async () => {
    for (const [name, answer] of Object.entries(reads) as [keyof typeof KEYS, Answer][]) {
      const hit = queryClient.getQueryCache().getAll().filter((q) => JSON.stringify(q.queryKey).includes(KEYS[name]));
      expect(hit.length, name).toBeGreaterThan(0);
      for (const q of hit) q.setState(!Array.isArray(answer) ? { status: 'error', error: answer === 'lost' ? new Error('no answer') : answer, data: undefined, fetchStatus: 'idle' } : { status: 'success', error: null, data: answer, fetchStatus: 'idle' });
    }
  });
  return within(screen.getByRole('main'));
}
const names = () => [...document.querySelectorAll('[data-brief] h3')].map((h) => h.textContent);
const again = () => screen.queryByRole('button', { name: words['have.again'] });

// In an Arabic line "3 vCPU · 6 GB RAM" was drawn as "vCPU · 6 GB RAM 3": a number and its Latin word are one piece, left to right.
it('the size of a server: each number stays with its word, whatever way the page reads', async () => {
  await show({}, {});
  await waitFor(() => expect(names()).toEqual(['Plus', 'Pro', 'Bare metal']), WAIT);
  const pieces = [...document.querySelectorAll('[data-brief] li bdi[dir="ltr"]')].map((x) => (x.textContent ?? '').replace(/\u00a0/g, ' '));
  expect(pieces).toEqual(expect.arrayContaining(['3 vCPU', '6 GB RAM', '6 vCPU', '16 GB RAM']));
  expect(pieces.filter((x) => /^\d+ [GT]B RAM$/.test(x))).toHaveLength(3);
}, SLOW);

describe('a list that could not be read', () => {
  it('the shared servers: the machines stay, and one line says what is missing', async () => {
    const box = await show({}, { plans: 'lost' });
    await box.findByText(words['part.plans'], undefined, WAIT);
    expect(names()).toEqual(['Bare metal']);
    expect(again()).not.toBeNull();
  }, SLOW);

  it('the machines: the shared servers stay, and one line says what is missing', async () => {
    const box = await show({}, { stock: 'lost', offers: 'lost' });
    await box.findByText(words['part.machines.all'], undefined, WAIT);
    expect(names()).toEqual(['Plus', 'Pro']);
    expect(again()).not.toBeNull();
  }, SLOW);

  it('one of the two lists of machines: the cards stay, and the line says that a few may be missing', async () => {
    const box = await show({}, { offers: 'lost' });
    await box.findByText(words['part.machines'], undefined, WAIT);
    expect(names()).toEqual(['Plus', 'Pro', 'Bare metal']);
  }, SLOW);

  it.each([
    ['the shared servers, with no machine for rent', { plans: 'lost', stock: [], offers: [] }],
    ['the machines, with no shared server', { plans: [], stock: 'lost', offers: 'lost' }],
    ['both', { plans: 'lost', stock: 'lost', offers: 'lost' }],
  ] as [string, Reads][])('%s: never an empty place, and never "nothing for sale"', async (_, reads) => {
    const box = await show({}, reads);
    await box.findByText(words.error, undefined, WAIT);
    expect(names()).toEqual([]);
    expect(box.queryByText(words.none)).toBeNull();
    expect(again()).not.toBeNull();
  }, SLOW);

  it('says nothing of a list that is not offered here', async () => {
    await show({ whole: false }, { stock: 'lost', offers: 'lost' });
    await waitFor(() => expect(names()).toEqual(['Plus', 'Pro']), WAIT);
    expect(again()).toBeNull();
  }, SLOW);

  it('and not of the shared servers where only machines are', async () => {
    await show({ shared: false }, { plans: 'lost' });
    await waitFor(() => expect(names()).toEqual(['Bare metal']), WAIT);
    expect(again()).toBeNull();
  }, SLOW);
});

describe('on a phone', () => {
  let restore = () => {};
  beforeEach(() => { restore = onAPhone(); });
  afterEach(() => restore());

  it('each offer is a row with its price, none is open at first, and one at a time opens to its button', async () => {
    const box = await show({}, {});
    await waitFor(() => expect(names()).toEqual(['Plus', 'Pro', 'Bare metal']), WAIT);
    expect([...document.querySelectorAll('[data-brief] section')].every((x) => x.textContent!.includes('$'))).toBe(true);
    expect(box.queryByRole('button', { name: /^Get Plus/ })).toBeNull();
    const plus = box.getByRole('button', { name: 'Plus' });
    fireEvent.click(plus);
    expect(plus.getAttribute('aria-expanded')).toBe('true');
    expect(box.getByRole('button', { name: /^Get Plus/ })).toBeTruthy();
    fireEvent.click(box.getByRole('button', { name: 'Pro' }));
    expect(plus.getAttribute('aria-expanded')).toBe('false');
    expect(box.queryByRole('button', { name: /^Get Plus/ })).toBeNull();
    expect(box.getByRole('button', { name: /^Get Pro/ })).toBeTruthy();
  }, SLOW);

  it('an offer nobody can buy now says so in its closed row, beside its price', async () => {
    const box = await show({ whole: false }, {}, 'regions-all-full');
    const plus = await box.findByRole('button', { name: `Plus · ${words['places.full']}` }, WAIT);
    expect(plus.getAttribute('aria-expanded')).toBe('false');
    expect(plus.closest('section')!.textContent).toContain('$');
  }, SLOW);
});

it('everything read and nothing for sale: it says so', async () => {
  const box = await show({}, { plans: [], stock: [], offers: [] });
  await box.findByText(words.none, undefined, WAIT);
  expect(again()).toBeNull();
}, SLOW);

describe('machines without a price by the month', () => {
  const term = (days: number, cents: number) => ({ ...listings[0]!.terms[0]!, days, priceCents: cents, feeCents: null, totalCents: cents, sale: true });
  const machine = (id: string, days: number, cents: number): Listing => ({ ...listings[0]!, id, terms: [term(days, cents)] });

  it('a sale and no term of 30 days: the card names the first payment and its days, never a month', async () => {
    const box = await show({}, { stock: [machine('a', 90, 34970), machine('b', 90, 24970)], offers: [] });
    await waitFor(() => expect(names()).toEqual(['Plus', 'Pro', 'Bare metal']), WAIT);
    const card = within(box.getByRole('heading', { name: 'Bare metal' }).closest('section')!);
    expect(card.getByText('$249.70')).toBeTruthy();
    expect(card.getByText('$249.70 today for 90 days, then the list price')).toBeTruthy();
    expect(card.queryByText(/a month/)).toBeNull();
  }, SLOW);

  it('the question to the agent names its first payment, never "a month" without an amount', () => {
    const all: Record<string, string> = words;
    const w = ((key: string, v: Record<string, string | number> = {}) => interpolate(all[key] ?? all[`${key}_other`] ?? key, v)) as unknown as W;
    const line = question(w, [machineOffer(machine('a', 90, 34970))], []).split('\n').find((x) => x.includes('$349.70'))!;
    expect(line).not.toContain(words.month);
  });
});

it('a suspended account that only one list of machines names: the buttons are off, and the card says why', async () => {
  const box = await show({}, { offers: Object.assign(new Error('refused'), { status: 403, code: 'ACCOUNT_BANNED' }) });
  await waitFor(() => expect(isOff(box.getByRole('button', { name: /^Get Plus/ }))).toBe(true), WAIT);
  expect(again()).toBeNull();
}, SLOW);
