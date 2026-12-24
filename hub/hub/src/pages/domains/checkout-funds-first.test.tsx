// Vitest: a wallet that doesn't cover the name is said right under the term, above the owner's details, so a new buyer
// adds funds before typing them. Details already typed are kept only on the form: Add funds then opens in a new tab and
// the form stays, with Check balance. Leaving saves no contact, places no order, and puts none of the details in the
// address or in browser storage.
/* eslint-disable no-restricted-globals -- the test reads the browser's storage to prove no typed detail is kept there */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, commerce, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
  sessionStorage.clear();
});

type User = ReturnType<typeof userEvent.setup>;
const DAY = 86_400_000;
const ok = (data: unknown): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data } });
const refused = (status: number, code: string): FixtureAnswer => ({ status, body: { statusCode: status, error: code, message: code } });
const named = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const AGREE = named(strings['buy.agree']);
const BUY = 'Buy ada-studio.com for $18.99';
const TYPED = { firstName: 'Beatrix', lastName: 'Typedname', email: 'beatrix@typed.example' } as const;

/** A buyer with no saved contact; `wallet.covers` says which terms the wallet pays for, `wallet.answer` (when set) answers
 *  the price read instead, `wallet.reads` counts them. Every write is kept. */
function buyer(covers: (years: number) => boolean) {
  const wallet: { covers: typeof covers; answer: FixtureAnswer | null; reads: number } = { covers, answer: null, reads: 0 };
  const writes: string[] = [];
  const rules = [
    reply(routes.contacts, () => ok({ items: [] })),
    reply(routes.quote, (req: FixtureRequest) => {
      wallet.reads += 1;
      if (wallet.answer) return wallet.answer;
      const years = Number(req.query.years ?? 1);
      return ok({
        name: 'ada-studio.com', action: 'register', years, total_cents: 1899 * years, renewal_charge_cents: 1899, currency: 'USD', new_expires_at: new Date(Date.now() + years * 365 * DAY).toISOString(),
        grace: false, https_only: false, first_year_discount: null, wallet_coverage: wallet.covers(years) ? 'covers_term' : 'covers_nothing',
      });
    }),
    reply(routes.register, () => {
      writes.push('order');
      return refused(402, 'INSUFFICIENT_BALANCE');
    }),
    reply(routes.contactAdd, () => {
      writes.push('contact');
      return refused(500, 'INTERNAL_ERROR');
    }),
  ];
  return { wallet, writes, rules };
}
const open = async (rules: unknown[], path = '/domains/new?quote=ada-studio.com') => {
  const r = await renderPage(page, { state: 'empty', path, rules: rules as never });
  const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
  await within(dialog).findByText('You pay now',undefined, { timeout: 20000 });
  return { r, dialog };
};
const field = (dialog: HTMLElement, k: keyof typeof TYPED) => within(dialog).getByRole('textbox', { name: named(strings[`contact.f.${k}`]) }) as HTMLInputElement;
async function typeOwner(user: User, dialog: HTMLElement) {
  for (const k of ['firstName', 'lastName', 'email'] as const) {
    await user.clear(field(dialog, k));
    await user.type(field(dialog, k), TYPED[k]);
  }
}
const typedStays = (dialog: HTMLElement) => {
  for (const k of ['firstName', 'lastName', 'email'] as const) expect(field(dialog, k).value).toBe(TYPED[k]);
};
const funds = (dialog: HTMLElement) => within(dialog).findByRole('link', { name: named(strings['buy.addFunds']) }, { timeout: 10000 });
const pickYears = async (user: User, dialog: HTMLElement, years: number) => {
  await user.click(within(dialog).getByRole('button', { name: new RegExp(strings['quote.term']) }));
  await user.click(await screen.findByRole('option', { name: named(String(years)) }));
};
/** Everything the browser keeps for this page: the address and both storages. */
const kept = (at: string) => [at, window.location.href, ...[localStorage, sessionStorage].flatMap((s) => Object.keys(s).map((k) => `${k}=${s.getItem(k)}`))].join('\n');
const before = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
const askLeave = () => screen.queryByText('Discard changes?');

describe('a small balance, nothing typed', () => {
  it('Add funds stands after the term and before every owner field, and leaves at once with nothing made', async () => {
    const b = buyer(() => false);
    const { r, dialog } = await open(b.rules);
    const add = await funds(dialog);
    expect(before(within(dialog).getByRole('button', { name: new RegExp(strings['quote.term']) }), add)).toBe(true);
    expect(before(add, within(dialog).getByRole('button', { name: new RegExp(strings['buy.owner.label']) }))).toBe(true);
    expect(before(add, field(dialog, 'firstName'))).toBe(true);
    expect(add.getAttribute('target')).toBeNull();
    await userEvent.setup().click(add);
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/billing'));
    expect(askLeave()).toBeNull();
    // The way back carries the choices, as before.
    await waitFor(() => expect(commerce.readBuyResume()).toMatchObject({ domain: expect.stringMatching(/^\/domains\/new\?quote=ada-studio\.com&co=1-1-(w1-)?new$/) }));
    expect(b.writes).toEqual([]);
  });
});

describe('the balance becomes short after the details are typed', () => {
  it('the form stays, Add funds opens in a new tab, and nothing is saved or put in the address', async () => {
    const b = buyer((years) => years === 1);
    const { r, dialog } = await open(b.rules);
    const user = userEvent.setup();
    await typeOwner(user, dialog);
    const first = field(dialog, 'firstName');
    await pickYears(user, dialog, 2);
    const add = await funds(dialog);
    typedStays(dialog);
    // The very same field, never drawn anew.
    expect(field(dialog, 'firstName')).toBe(first);
    expect(add.getAttribute('target')).toBe('_blank');
    expect(add.getAttribute('rel')).toBe('noopener noreferrer');
    expect(add.getAttribute('aria-label')).toBe(`${strings['buy.addFunds']} (opens in a new tab)`);
    expect(add.getAttribute('href')).toMatch(/\/billing\?sheet=funds$/);
    const at = r.router.state.location.href;
    // The press itself opens a browser tab: here only that this tab goes nowhere.
    await user.click(add);
    expect(r.router.state.location.href).toBe(at);
    expect(askLeave()).toBeNull();
    typedStays(dialog);
    // This tab started no funding of its own: an earlier way back stays as it was.
    expect(commerce.readBuyResume()).toBeNull();
    const all = kept(at);
    for (const v of Object.values(TYPED)) expect(all).not.toContain(v);
    expect(b.writes).toEqual([]);
  });

  it('refused for the balance at Buy: the same, and the details go on', async () => {
    const b = buyer(() => true);
    const { dialog } = await open(b.rules);
    const user = userEvent.setup();
    await typeOwner(user, dialog);
    for (const [k, v] of [['phone', '4165550123'], ['address1', '1 Example Road'], ['city', 'Toronto'], ['state', 'ON'], ['postalCode', 'M5X 1A9']] as const) {
      const box = within(dialog).queryByRole('textbox', { name: named(strings[`contact.f.${k}`]) });
      if (box) await user.type(box, v);
    }
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    b.wallet.covers = () => false;
    await user.click(within(dialog).getAllByRole('button', { name: BUY }).at(-1)!);
    await waitFor(() => expect(b.writes).toEqual(['order']));
    expect((await funds(dialog)).getAttribute('target')).toBe('_blank');
    typedStays(dialog);
  }, 60_000);
});

describe('coming back from funding', () => {
  it('Check balance on the kept form: the row goes, the details are still there and Buy waits for the agreement only', async () => {
    const b = buyer((years) => years === 1);
    const { dialog } = await open(b.rules);
    const user = userEvent.setup();
    await typeOwner(user, dialog);
    await pickYears(user, dialog, 2);
    await funds(dialog);
    b.wallet.covers = () => true;
    await user.click(within(dialog).getByRole('button', { name: strings['buy.checkBalance'] }));
    await waitFor(() => expect(within(dialog).queryByRole('link', { name: named(strings['buy.addFunds']) })).toBeNull());
    typedStays(dialog);
    expect(within(dialog).getAllByText(strings['buy.off.agree']).length).toBeGreaterThan(0);
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await waitFor(() => expect(isOff(within(dialog).getAllByRole('button', { name: /^Buy \S+ for/ }).at(-1)!)).toBe(false));
    expect(b.writes).toEqual([]);
  });

  it('by the return address (funded before typing): the choices are back, no balance row, the agreement is asked', async () => {
    const b = buyer(() => true);
    const { dialog } = await open(b.rules, '/domains/new?quote=ada-studio.com&co=2-0-new');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: new RegExp(strings['quote.term']) }).textContent).toContain('2'));
    expect(within(dialog).queryByRole('link', { name: named(strings['buy.addFunds']) })).toBeNull();
    expect((within(dialog).getByRole('checkbox', { name: AGREE }) as HTMLInputElement).checked).toBe(false);
    expect(field(dialog, 'firstName').value).toBe('');
    expect(b.writes).toEqual([]);
  });
});

describe('Check again that fails', () => {
  const buy = (dialog: HTMLElement) => within(dialog).getAllByRole('button', { name: /^Buy \S+ for/ }).at(-1)!;
  /** While no price is read, the button names none. */
  const buyNoPrice = (dialog: HTMLElement) => {
    expect(within(dialog).queryByRole('button', { name: /^Buy \S+ for/ })).toBeNull();
    return within(dialog).getAllByRole('button', { name: strings['buy.ctaNoPrice'] }).at(-1)!;
  };
  /** Typed details, the agreement given, a short wallet. */
  const short = async () => {
    const b = buyer(() => false);
    const { dialog } = await open(b.rules);
    const user = userEvent.setup();
    await typeOwner(user, dialog);
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await funds(dialog);
    return { b, dialog, user };
  };

  it('the row stays and says why, the focus stays on its button (now Try again), and Buy is off until a price is read', async () => {
    const { b, dialog, user } = await short();
    const check = within(dialog).getByRole('button', { name: strings['buy.checkBalance'] });
    b.wallet.answer = answers.pending5xx(503);
    // The wallet would cover it by now: the failed read says nothing of that, so the old price is never bought on.
    b.wallet.covers = () => true;
    await user.click(check);
    await waitFor(() => expect(check.textContent).toBe(strings.tryAgain));
    expect(check.isConnected).toBe(true);
    expect(document.activeElement).toBe(check);
    expect(within(dialog).getByRole('link', { name: named(strings['buy.addFunds']) }).getAttribute('target')).toBe('_blank');
    // Said in the row, after the term and before the owner.
    const why = within(dialog).getAllByText(strings['buy.priceFailed'])[0]!;
    expect(before(within(dialog).getByRole('button', { name: new RegExp(strings['quote.term']) }), why)).toBe(true);
    expect(before(why, within(dialog).getByRole('button', { name: new RegExp(strings['buy.owner.label']) }))).toBe(true);
    typedStays(dialog);
    expect(isOff(buyNoPrice(dialog))).toBe(true);
    await user.click(buyNoPrice(dialog));
    expect(b.writes).toEqual([]);
    // Try again on the same button: the price is read, the wallet covers it, Buy is on.
    const at = b.wallet.reads;
    b.wallet.answer = null;
    await user.click(check);
    await waitFor(() => expect(within(dialog).queryByRole('link', { name: named(strings['buy.addFunds']) })).toBeNull());
    expect(b.wallet.reads).toBe(at + 1);
    expect(within(dialog).queryByText(strings['buy.priceFailed'])).toBeNull();
    // The pressed button went with the row: the next heading of the form has the focus, still over the owner's details.
    expect(check.isConnected).toBe(false);
    const heading = document.activeElement!;
    expect(heading.hasAttribute('data-hub-heading')).toBe(true);
    expect(dialog.contains(heading)).toBe(true);
    expect(before(heading, field(dialog, 'firstName'))).toBe(true);
    await waitFor(() => expect(isOff(buy(dialog))).toBe(false));
    typedStays(dialog);
  }, 60_000);

  it('the person types on while the wallet is read again: the focus stays in their field when the row goes', async () => {
    const { b, dialog, user } = await short();
    const check = within(dialog).getByRole('button', { name: strings['buy.checkBalance'] });
    b.wallet.covers = () => true;
    b.wallet.answer = answers.slow({
      statusCode: 200, message: 'OK',
      data: { name: 'ada-studio.com', action: 'register', years: 1, total_cents: 1899, renewal_charge_cents: 1899, currency: 'USD', new_expires_at: new Date(Date.now() + 365 * DAY).toISOString(), grace: false, https_only: false, first_year_discount: null, wallet_coverage: 'covers_term' },
    }, 1500);
    await user.click(check);
    await user.click(field(dialog, 'firstName'));
    expect(check.isConnected).toBe(true);
    await waitFor(() => expect(check.isConnected).toBe(false), { timeout: 10000 });
    expect(document.activeElement).toBe(field(dialog, 'firstName'));
  }, 60_000);

  it('refused for this name: the row says so and asks for no top-up', async () => {
    const { b, dialog, user } = await short();
    const check = within(dialog).getByRole('button', { name: strings['buy.checkBalance'] });
    b.wallet.answer = refused(409, 'DOMAIN_NOT_AVAILABLE');
    await user.click(check);
    await waitFor(() => expect(within(dialog).queryByRole('link', { name: named(strings['buy.addFunds']) })).toBeNull());
    // In the row (before the owner), not only in the notice by the price.
    const why = within(dialog).getAllByText(strings['refusal.DOMAIN_NOT_AVAILABLE'])[0]!;
    expect(before(why, within(dialog).getByRole('button', { name: new RegExp(strings['buy.owner.label']) }))).toBe(true);
    expect(document.activeElement).toBe(check);
    expect(isOff(buyNoPrice(dialog))).toBe(true);
  }, 60_000);

  it.each([
    ['too many requests', 429, 'RATE_LIMIT_EXCEEDED', true],
    ['a premium name', 409, 'DOMAIN_PREMIUM_UNSUPPORTED', false],
  ] as const)('%s: said in the row by its own sentence; only a passing failure keeps Add funds', async (_how, status, code, fund) => {
    const { b, dialog, user } = await short();
    const check = within(dialog).getByRole('button', { name: strings['buy.checkBalance'] });
    b.wallet.answer = refused(status, code);
    await user.click(check);
    await waitFor(() => expect(check.textContent).toBe(strings.tryAgain), { timeout: 20000 });
    const why = within(dialog).getAllByText(strings[`refusal.${code}`])[0]!;
    expect(before(why, within(dialog).getByRole('button', { name: new RegExp(strings['buy.owner.label']) }))).toBe(true);
    expect(within(dialog).queryByRole('link', { name: named(strings['buy.addFunds']) }) !== null).toBe(fund);
    expect(isOff(buyNoPrice(dialog))).toBe(true);
  }, 60_000);
});

describe('Buy while the price is read again', () => {
  it('is off, and a press sends nothing: the price on screen may be the old one', async () => {
    const b = buyer(() => true);
    const saved = {
      id: `c7${'1'.padStart(22, '0')}`, label: 'Personal', is_default: true, first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', email_masked: 'a**@example.com',
      phone: '+1.4165550123', address1: '1 Example Road', address2: null, city: 'Toronto', state: null, postal_code: 'M5X 1A9', country: 'CA', created_at: '2026-12-08T12:00:00.000Z', updated_at: '2026-12-08T12:00:00.000Z',
    };
    const { dialog } = await open([reply(routes.contacts, () => ok({ items: [saved] })), ...b.rules]);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    const buy = () => within(dialog).getAllByRole('button', { name: BUY }).at(-1)!;
    // A saved owner, the agreement given, a wallet that covers it: only the price read holds it back below.
    await waitFor(() => expect(isOff(buy())).toBe(false));
    const at = b.wallet.reads;
    b.wallet.answer = answers.slow({ statusCode: 200, message: 'OK', data: {} }, 600_000);
    act(() => { void invalidate(['quote']); });
    await waitFor(() => expect(b.wallet.reads).toBe(at + 1));
    await waitFor(() => expect(isOff(buy())).toBe(true));
    expect(within(dialog).getAllByText(strings['buy.off.price']).length).toBeGreaterThan(0);
    await user.click(buy());
    await new Promise((r) => { setTimeout(r, 300); });
    expect(b.writes).toEqual([]);
  }, 60_000);
});

describe('the first typed letter', () => {
  it('Add funds stays the very same button: only the new tab and its name change', async () => {
    const b = buyer(() => false);
    const { dialog } = await open(b.rules);
    const add = await funds(dialog);
    expect(add.getAttribute('target')).toBeNull();
    expect(add.getAttribute('aria-label')).toBeNull();
    // One arrow before and after (forward, then new tab) on a button of the same look: it always holds one, so nothing moves.
    const arrow = () => {
      const icons = add.querySelectorAll('svg');
      expect(icons).toHaveLength(1);
      return icons[0]!.innerHTML;
    };
    const first = arrow();
    const look = add.className;
    await userEvent.setup().type(field(dialog, 'firstName'), 'B');
    await waitFor(() => expect(add.getAttribute('target')).toBe('_blank'));
    expect(add.isConnected).toBe(true);
    expect(add.className).toBe(look);
    expect(arrow()).not.toBe(first);
  });
});

describe('a balance that covers it', () => {
  it('no Add funds row; the wallet is a plain line of the price', async () => {
    const b = buyer(() => true);
    const { dialog } = await open(b.rules);
    expect(within(dialog).getByText(strings['quote.covers'])).toBeTruthy();
    expect(within(dialog).queryByRole('link', { name: named(strings['buy.addFunds']) })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: strings['buy.checkBalance'] })).toBeNull();
  });
});

describe('leaving in the same tab', () => {
  it('only the agreement given (no details typed): Add funds asks before leaving, and Discard leaves with nothing made', async () => {
    const b = buyer(() => false);
    const { r, dialog } = await open(b.rules);
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    const add = await funds(dialog);
    expect(add.getAttribute('target')).toBeNull();
    await user.click(add);
    expect(await screen.findByText('Discard changes?')).toBeTruthy();
    expect(r.router.state.location.pathname).toBe('/domains/new');
    await user.click(screen.getByRole('button', { name: 'Discard' }));
    // Only this page is served here (no Billing), so what is checked is that the checkout goes and made nothing.
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buy ada-studio.com' })).toBeNull());
    expect(b.writes).toEqual([]);
  });
});
