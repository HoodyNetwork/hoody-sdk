// Vitest: what a card or a machine offers is what its order opens, and what can not be had is not offered. Two versions of
// one plan, an id that names two plans, two servers with one id ending, a suspended account, locations without room, a
// list of one's servers that was not read, and the price and the saving of each term of a machine.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from '../page';
import billing from '../strings.en.json';
import words from './strings.en.json';

const WAIT = { timeout: 20_000 };
const T = 60_000;
const PATH = '/billing?view=plans';
const plain = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/[\u2066-\u2069\u200e\u200f]/g, '').replaceAll('\u00a0', ' ');
const get = (name: string) => words.get.replace('{{name}}', name);
const card = (name: string) => screen.findByRole('region', { name }, WAIT);
const open = async (state?: string, query = '') => {
  const r = await renderPage(page, { path: PATH + query, state });
  await card('Plus');
  return r;
};
/** The order window's own heading and price button say which plan it is. */
const order = () => screen.findByRole('dialog', {}, WAIT);

describe('the order opens the plan of the card', () => {
  // The amount from the card to the receipt: order/terms.live.test.tsx.
  it.each([['Pro', 'plan-pro-v2'], ['Medium Plus', 'plan-pro-v3']])('two versions of one plan on sale: %s opens %s', async (name, id) => {
    const { router } = await open('plans-two-versions');
    await userEvent.click(within(await card(name)).getByRole('button', { name: get(name) }));
    const win = await order();
    // With its price: until that is read another button stands there, without one, and goes when it comes.
    expect(await within(win).findByRole('button', { name: new RegExp(`^Get ${name} for `) }, WAIT)).toBeInTheDocument();
    expect(win).toHaveAccessibleName(`Get ${name}`);
    expect(router.state.location.search).toMatchObject({ checkout: 'buy', plan: id, exact: 'true' });
  }, T);

  it('an id that names two plans: that card sells nothing, the others do', async () => {
    await open('plans-handle-collision');
    expect(within(await card('Large')).getByRole('button', { name: get('Large') })).toHaveAttribute('aria-disabled', 'true');
    expect(within(await card('Plus')).getByRole('button', { name: get('Plus') })).toBeEnabled();
  }, T);

  it('an exact link to that id opens its own plan, never the other one', async () => {
    await renderPage(page, { state: 'plans-handle-collision', path: '/billing?checkout=buy&plan=plan-max-v1&exact=true' });
    const win = await order();
    expect(await within(win).findByRole('button', { name: /^Get Large for / }, WAIT)).toBeInTheDocument();
    expect(plain(win)).not.toContain('Odd');
  }, T);

  it.each([
    ['buy', '/billing?checkout=buy&plan=plan-max-v1&exact=true'],
    ['upgrade', '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=plan-max-v1&exact=true'],
  ])('a version that left the catalogue (%s): the plan is gone, no other is sold in its place', async (_kind, path) => {
    await renderPage(page, { state: 'plans-version-replaced', path });
    const win = await order();
    expect(await within(win).findByText(billing['co.planGone'], {}, WAIT)).toBeInTheDocument();
    expect(plain(win)).not.toContain('Odd');
  }, T);
});

describe('the upgrade is for the server it names', () => {
  const TWIN1 = 'cccccccccccccccc0a0b0c0d';
  const link = `/billing?checkout=upgrade&sub=${TWIN1}&plan=plan-pro-v2&exact=true`;

  it('the link on the card carries the whole id of its server', async () => {
    const { router } = await open('plans-sub-twins');
    const up = await within(await card('Pro')).findByRole('link', { name: /^Upgrade / }, WAIT);
    const named = /^Upgrade (.+) to Pro/.exec(plain(up))![1]!;
    await userEvent.click(up);
    const win = await order();
    await within(win).findByRole('button', { name: /^Upgrade( for|$)/ }, WAIT);
    expect(plain(win)).toContain(named);
    expect(String((router.state.location.search as Record<string, unknown>).sub)).toMatch(/^[0-9a-f]{24}$/);
  }, T);

  it.each([
    ['the permanent discount, which counts on an upgrade: its price', 'member-upgrade', /^Upgrade .+ to Pro for \$22\.50 a month$/, null],
    ['a code, which does not count and may hide that discount: no price', 'codes', /^Upgrade .+ to Pro$/, words['upgrade.noCode']],
  ])('the card says %s', async (_, state, link, note) => {
    await open(state);
    const pro = await card('Pro');
    expect(plain(await within(pro).findByRole('link', { name: /^Upgrade / }, WAIT))).toMatch(link);
    for (const k of ['upgrade.noCode', 'upgrade.price'] as const) expect(plain(pro).includes(words[k])).toBe(words[k] === note);
  }, T);

  it('of two servers with one id ending the window names the one asked for', async () => {
    await renderPage(page, { state: 'plans-sub-twins', path: link });
    const win = await order();
    expect((await within(win).findAllByText(/Development 1/, {}, WAIT)).length).toBeGreaterThan(0);
    expect(plain(win)).not.toContain('Development 2');
  }, T);

  it('once that server is gone the other one is never taken', async () => {
    await renderPage(page, { state: 'plans-sub-twins-gone', path: link });
    const win = await order();
    expect(await within(win).findByText(billing.payMissing, {}, WAIT)).toBeInTheDocument();
    expect(plain(win)).not.toContain('Development 2');
  }, T);

  it('servers that could not be read again: no upgrade is offered', async () => {
    const { queryClient } = await open();
    await within(await card('Pro')).findByRole('link', { name: /^Upgrade / }, WAIT);
    const read = queryClient.getQueryCache().findAll().find((x) => Array.isArray((x.state.data as { subs?: unknown } | undefined)?.subs))!;
    act(() => read.setState({ ...read.state, status: 'error', error: new Error('refresh failed'), fetchStatus: 'idle' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: /^Upgrade / })).toBeNull());
  }, T);
});

describe('what can not be had is not sold', () => {
  it('a suspended account: every button of a plan or a machine is off and says why', async () => {
    await open('banned', '&sel=l01');
    for (const name of ['Plus', 'Pro']) {
      const b = within(await card(name)).getByRole('button', { name: get(name) });
      expect(b).toHaveAttribute('aria-disabled', 'true');
      expect(b).toHaveAccessibleDescription(words.banned);
    }
    for (const b of screen.queryAllByRole('button', { name: /^(Get|Reserve) / })) expect(b, plain(b)).toHaveAttribute('aria-disabled', 'true');
  }, T);

  it.each(['regions-all-full', 'regions-none'])('%s: the cards say so, sell nothing and name no place', async (state) => {
    await open(state);
    for (const name of ['Plus', 'Pro']) {
      const c = await card(name);
      await waitFor(() => expect(within(c).getByRole('button', { name: words['places.full'] })).toHaveAttribute('aria-disabled', 'true'), WAIT);
      expect(within(c).queryByRole('button', { name: get(name) })).toBeNull();
      expect(plain(c)).not.toMatch(/Frankfurt|Helsinki|Germany|Finland/);
    }
  }, T);
});

describe('the terms of an opened machine', () => {
  /** Each term with what it costs and what it saves, as its tile says it. */
  const tiles = async (id: string) => {
    await open('many', `&sel=${id}`);
    const group = await screen.findByRole('radiogroup', { name: words['open.pay'] }, WAIT);
    return within(group).getAllByRole('radio').map((r) => plain(r.closest('label') ?? r));
  };
  it('each says its whole price, and a longer one what it saves by the day', async () => {
    const [d30, d90, d365] = await tiles('l01');
    expect(d30).toContain('$69');
    expect(d30).not.toContain('%');
    expect(d90).toContain('$189');
    expect(d90).toContain(words['open.less'].replace('{{pct}}', '8'));
    expect(d365).toContain('$690');
    expect(d365).toContain(words['open.less'].replace('{{pct}}', '16'));
  }, T);

  it('a setup fee is in what is paid today, and not in the saving', async () => {
    const [d30, d90] = await tiles('o01');
    expect(d30).toContain('$178');
    expect(d90).toContain('$419');
    expect(d90).toContain(words['open.less'].replace('{{pct}}', '6'));
  }, T);
});
