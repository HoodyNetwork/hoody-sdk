// Vitest: where a paid plan's server goes. Buy a plan's drawer asks where the server should be: "Automatic" (the
// default) and the plan's own locations from the regions read, a full one listed and off. The price is read again for
// the choice and says where the server will be. A refused location names itself, charges nothing and sends the person
// back to the picker; a list that cannot be read leaves Automatic and never blocks the purchase. The Plans view names
// only locations the read lists with room; a subscription shows its server's own location; an upgrade keeps it.
import { describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetUnknownCheckouts } from './data';
import lineup from './lineup/strings.en.json';
import { PAY, choosePlace as choose, placeField, placeLine, placeNow, places, pressPlace } from './order/order.testing';
import order from './order/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const BUY = '/billing?checkout=buy&plan=fam-plus';
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String(v[k]));

async function openBuy(state = 'many') {
  resetUnknownCheckouts();
  await renderPage(page, { state, path: BUY });
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  await within(dialog).findByRole('checkbox', undefined, { timeout: 20000 });
  return dialog;
}
const phaseOf = (dialog: HTMLElement) => dialog.querySelector('[data-phase]')?.getAttribute('data-phase');
const autoNow = (place: string) => fill(order['where.autoNow'], { place });
const confirm = async (dialog: HTMLElement) => {
  await waitFor(() => expect(within(dialog).getByRole('checkbox')).toBeChecked()); // ticked for each choice
  await userEvent.click(within(dialog).getByRole('button', { name: PAY.buy }));
};

describe('Buy a plan: the Location choice', () => {
  it('lists Automatic first, then the plan\'s locations as city and country; a full one is listed, off, as Full', async () => {
    const dialog = await openBuy();
    // The default is Automatic, with where that would be right now (the quote's hint).
    expect(placeNow(dialog)).toBe(autoNow('Frankfurt'));
    // Asked before the price.
    expect(placeField(dialog)!.compareDocumentPosition(within(dialog).getByText(order.today)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const list = await places(dialog);
    expect(list.map((p) => p.text)).toEqual([
      `${autoNow('Frankfurt')} ${order['where.autoBit']}`, 'Frankfurt Germany', 'Helsinki Finland', 'Singapore', `New York ${order['where.full']}`,
    ]);
    expect(list.map((p) => p.off)).toEqual([false, false, false, false, true]);
    expect(list.map((p) => p.on)).toEqual([true, false, false, false, false]);
    // A press on the full one chooses nothing.
    await pressPlace(dialog, /New York/);
    expect(placeNow(dialog)).toBe(autoNow('Frankfurt'));
  });

  it('a choice reads the price again, opens it ticked and says where the server will be and that it cannot move', async () => {
    const dialog = await openBuy();
    expect((within(dialog).getByRole('checkbox') as HTMLInputElement).checked).toBe(true);
    await choose(dialog, /Helsinki/);
    expect(placeNow(dialog)).toBe('Helsinki');
    await waitFor(() => expect((within(dialog).getByRole('checkbox') as HTMLInputElement).checked).toBe(true));
    // That it is for good stands behind the name of the line.
    await userEvent.click(within(placeLine(dialog)).getByRole('button', { name: order.where }));
    expect(await screen.findByText(order['where.tip'])).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    // Back to Automatic: the hint again.
    await choose(dialog, /^Automatic/);
    await waitFor(() => expect(placeNow(dialog)).toBe(autoNow('Frankfurt')));
  });

  it('the address follows the choice, so a reload opens the same place; Automatic leaves none in it', async () => {
    resetUnknownCheckouts();
    const { router } = await renderPage(page, { state: 'many', path: `${BUY}&region=sg-sin` });
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
    await waitFor(() => expect(placeNow(dialog)).toBe('Singapore'), { timeout: 20000 });
    await choose(dialog, /Helsinki/);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'buy', region: 'fi-hel' }));
    const { href } = router.state.location;
    await choose(dialog, /^Automatic/);
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('region'));
    cleanup();
    await renderPage(page, { state: 'many', path: href });
    const again = await screen.findByRole('dialog', undefined, { timeout: 20000 });
    await waitFor(() => expect(placeNow(again)).toBe('Helsinki'), { timeout: 20000 });
  }, 60_000);

  it("a machine's days: the address follows the choice in the window that stands, and a reload opens those days", async () => {
    const { router } = await renderPage(page, { path: '/billing?checkout=rent&item=l01&days=90' });
    const days = (dialog: HTMLElement, n: number) => within(dialog).findByRole('radio', { name: new RegExp(`^${n} days`) }, { timeout: 20000 });
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
    expect(await days(dialog, 90)).toBeChecked();
    await userEvent.click(await days(dialog, 30));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ checkout: 'rent', item: 'l01', days: '30' }));
    // The same window, with the focus where it was.
    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(await days(dialog, 30)).toBeChecked();
    // Another link to the same machine counts over the choice.
    await act(async () => { router.history.push('/billing?checkout=rent&item=l01&days=365'); });
    await waitFor(async () => expect(await days(screen.getByRole('dialog'), 365)).toBeChecked(), { timeout: 20000 });
    await userEvent.click(await days(screen.getByRole('dialog'), 30));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ days: '30' }));
    const { href } = router.state.location;
    cleanup();
    await renderPage(page, { path: href });
    expect(await days(await screen.findByRole('dialog', undefined, { timeout: 20000 }), 30)).toBeChecked();
  }, 60_000);

  it('a purchase with a choice lands there: the receipt names the location', async () => {
    const dialog = await openBuy();
    await choose(dialog, /Singapore/);
    await confirm(dialog);
    await waitFor(() => expect(phaseOf(dialog)).toBe('done'), { timeout: 20000 });
    expect(placeLine(dialog)).toHaveTextContent(/Singapore$/);
  });

  it('the chosen location filled before the purchase: named, nothing charged, back on the review with the picker', async () => {
    const dialog = await openBuy('send-region-full');
    await choose(dialog, /Helsinki/);
    await confirm(dialog);
    const said = await within(dialog).findByText(fill(strings['loc.refusedFullIn'], { place: 'Helsinki, Finland' }), undefined, { timeout: 20000 });
    expect(said).toBeInTheDocument();
    expect(said.textContent).toMatch(/Nothing was charged/);
    await waitFor(() => expect(phaseOf(dialog)).toBe('review'));
    // Not the failure screen: the picker is there to choose another, and Confirm needs the box again.
    expect((await places(dialog)).filter((p) => p.off).map((p) => p.text)).toEqual([`New York ${order['where.full']}`]);
    expect((within(dialog).getByRole('checkbox') as HTMLInputElement).checked).toBe(false);
    // The Band says the refusal once; the field adds no line of its own.
    expect(within(dialog).getAllByText(/Nothing was charged/)).toHaveLength(1);
    // Choosing another location takes the refusal's words away with it.
    await choose(dialog, /Singapore/);
    expect(within(dialog).queryByText(/Nothing was charged/)).toBeNull();
  });

  it('a location that left the list: said, nothing charged, back on the review', async () => {
    const dialog = await openBuy('send-region-unknown');
    await choose(dialog, /Helsinki/);
    await confirm(dialog);
    expect(await within(dialog).findByText(strings['loc.refusedUnknown'], undefined, { timeout: 20000 })).toBeInTheDocument();
    await waitFor(() => expect(phaseOf(dialog)).toBe('review'));
  });

  it('the list cannot be read: the drawer says so, offers Automatic only with a Retry, and the purchase still goes through', async () => {
    const dialog = await openBuy('regions-error');
    expect(placeLine(dialog)).toHaveTextContent(strings['loc.listErr']);
    expect(within(placeLine(dialog)).getByRole('button', { name: /retry|try again/i })).toBeInTheDocument();
    expect(await places(dialog)).toHaveLength(1);
    expect(placeNow(dialog)).toMatch(/^Automatic/);
    await confirm(dialog);
    await waitFor(() => expect(phaseOf(dialog)).toBe('done'), { timeout: 20000 });
  });

  it('while the list is being read: Automatic alone, and it says the locations are being read', async () => {
    const dialog = await openBuy('regions-loading');
    expect(placeLine(dialog)).toHaveTextContent(strings['loc.loading']);
    expect(await places(dialog)).toHaveLength(1);
  });

  it('every location full: each is listed off; Automatic stays the choice', async () => {
    const dialog = await openBuy('regions-all-full');
    const list = await places(dialog);
    expect(list.map((p) => p.off)).toEqual([false, true, true, true, true]);
    expect(list[0]!.on).toBe(true);
    // The line under the field says what the plan card says.
    expect(placeLine(dialog)).toHaveTextContent(strings['plans.regionsFull']);
    // Automatic promises no room beside its name when none has any.
    expect(list[0]!.text).not.toContain(order['where.autoBit']);
  });

  it('only Buy a plan has the choice: a payment and an upgrade have none', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { path: '/billing?checkout=pay&sub=a1b2c3d4e5f60718293a4b02' });
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
    await within(dialog).findByRole('checkbox', undefined, { timeout: 20000 });
    expect(placeField(dialog)).toBeNull();
  });
});

describe('an upgrade keeps the server where it is', () => {
  it('the review says the location as a fact, with no picker', async () => {
    resetUnknownCheckouts();
    await renderPage(page, { state: 'many', path: '/billing?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=plan-pro-v2&exact=true' });
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
    await within(dialog).findByRole('checkbox', undefined, { timeout: 20000 });
    expect(placeLine(dialog)).toHaveTextContent(/Singapore/);
    expect(placeField(dialog)).toBeNull();
  });
});

// Without room anywhere: lineup/right-offer.test.tsx.
describe('the plans name only countries the read lists with room', () => {
  it('a paid plan: the countries with room, the full one left out', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=plans' });
    const plus = await screen.findByRole('region', { name: 'Plus' }, { timeout: 20000 });
    const count = await within(plus).findByText(fill(lineup.countries_other, { count: 3 }));
    await userEvent.click(count);
    const said = await screen.findByText(/Finland/, { ignore: 'li, h3' });
    for (const land of ['Germany', 'Finland', 'Singapore']) expect(said).toHaveTextContent(land);
    expect(said).not.toHaveTextContent('United States');
  });
  it('no location name is copy any more: the strings hold none', () => {
    expect(Object.keys(strings).filter((k) => /^plans\.region\./.test(k))).toEqual([]);
  });
});

describe('a server of one\'s own shows where it is', () => {
  it('from its subscription\'s own region', async () => {
    // Plans says of one's servers only what needs the person; each stands with its place in the wallet.
    await renderPage(page, { state: 'many', path: '/billing?view=wallet' });
    const line = async (name: string) => (await screen.findByRole('heading', { level: 3, name }, { timeout: 20000 })).closest('li');
    expect(await line('Bright Lynx')).toHaveTextContent('Frankfurt');
    expect(await line('Swift Otter')).toHaveTextContent('Singapore');
  });
});
