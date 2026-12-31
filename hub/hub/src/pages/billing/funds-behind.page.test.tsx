// Add funds opens over the page it was pressed on: the page behind and the menu (it reads ?view=) stand still, and Cancel,
// the cross and Back all end there. An address that names no page stands over the wallet.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import { behind, links } from './links';
import movementWords from './movements/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 10_000 };
const title = (name: string) => screen.findByRole('heading', { level: 1, name, hidden: true }, T);

describe('the address of Add funds', () => {
  const of = (href: string) => Object.fromEntries(new URL(href, 'http://hub').searchParams);
  it.each([
    [links.view('wallet'), { view: 'wallet' }],
    [links.movements + '&mvkind=refund', { view: 'wallet', show: 'movements', mvkind: 'refund' }],
    [links.usage, { view: 'wallet', show: 'usage' }],
    [links.subscriptions, { view: 'wallet' }],
    ['/billing#subscriptions', { view: 'wallet' }],
    [links.documents({ doc: 'd1' }), { view: 'documents' }],
    ['/billing?view=plans&win=get&sub=abc', { view: 'plans' }],
    ['/billing?view=wallet&extend=r1&sheet=funds', { view: 'wallet' }],
  ])('from %s names that page, and no window of it', (from, place) => {
    expect(of(links.funds(from))).toEqual({ ...place, sheet: 'funds', from });
  });
  it('from Plans opens over the plans', () => {
    expect(links.funds('/plans?term=12')).toBe('/plans?sheet=funds&from=%2Fplans%3Fterm%3D12');
  });
  it('from another page names none, and stands over the wallet', () => {
    expect(links.funds('/domains/example.dev')).toBe('/billing?sheet=funds&from=%2Fdomains%2Fexample.dev');
    for (const from of [undefined, '/home', '//elsewhere.example', '/billing', '/billingother?view=plans']) expect(behind({ sheet: 'funds', from })).toEqual({ view: 'wallet' });
    expect(behind({ sheet: 'funds', from: '/billing?view=documents' })).toEqual({ view: 'documents' });
  });
});

describe('Add funds over its page', () => {
  it.each([
    ['the wallet', links.view('wallet'), strings['view.wallet']],
    ['money in and out, filtered', links.movements + '&mvkind=refund', movementWords.title],
    ['documents', links.documents(), strings['view.documents']],
  ])('%s: Cancel, the cross and Back end where it was pressed', async (_, path, name) => {
    const { router } = await renderPage(page, { path });
    await title(name);
    const start = router.state.location.searchStr;
    const open = async () => {
      await userEvent.click((await screen.findAllByRole('button', { name: strings['addFunds.name'] }, T))[0]!);
      const dialog = await screen.findByRole('dialog', {}, T);
      expect(router.state.location.search).toMatchObject({ sheet: 'funds', view: new URL(path, 'http://hub').searchParams.get('view') });
      await title(name);
      return dialog;
    };
    const home = () => waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(router.state.location.searchStr).toBe(start);
    }, T);
    await userEvent.click(within(await open()).getByRole('button', { name: strings['action.cancel'] }));
    await home();
    await userEvent.click(within(await open()).getByRole('button', { name: strings['action.close'] }));
    await home();
    await open();
    act(() => router.history.back());
    await home();
    await title(name);
  });

  it.each([
    ['/billing?sheet=funds', strings['view.wallet']],
    ['/billing?sheet=funds&from=%2Fbilling%3Fview%3Dwallet%26show%3Dmovements', movementWords.title],
    ['/billing?sheet=funds&from=%2Fhome', strings['view.wallet']],
  ])('the old address %s stands over %s', async (path, name) => {
    await renderPage(page, { path });
    expect(await screen.findByRole('dialog', {}, T)).toBeInTheDocument();
    await title(name);
  });

  it('without a way back, Cancel ends on the wallet', async () => {
    const { router } = await renderPage(page, { path: '/billing?sheet=funds' });
    await userEvent.click(within(await screen.findByRole('dialog', {}, T)).getByRole('button', { name: strings['action.cancel'] }));
    await waitFor(() => expect(router.state.location.search).toEqual({ view: 'wallet' }), T);
  });
});
