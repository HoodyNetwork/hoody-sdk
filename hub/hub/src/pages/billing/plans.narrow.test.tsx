// Plans: the switch row on top of the grid, and the Free card. One compact row (PlanGrid bar) says what the plans are
// for before anything is pressed: Buy a new server (the default without ?sub=; the row says once that the free server
// stays) or Upgrade a server (its count chip says how many servers can upgrade now; with two or more a Select in the row
// picks one, with one the row names it). Buying shows the billing term at the row's end, only when some plan sells more
// than one; an upgrade says there what it keeps. Free is not a catalogue plan, so its card shows only what the Hub knows.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const ready = () => screen.findByRole('group', { name: 'Small' }, { timeout: 15_000 }); // the file's first test loads the lazy page, slow on a busy host
const modes = () => screen.getByRole('radiogroup', { name: strings['plans.intentLabel'] });
// The switch's options are named by their labels alone (the count chip is their description).
const buyTab = () => within(modes()).getByRole('radio', { name: strings['plans.intentBuy'] });
const upgradeTab = () => within(modes()).getByRole('radio', { name: strings['plans.intentUpgrade'] });
const serverSelect = () => screen.queryByRole('button', { name: new RegExp(strings['plans.pickServer']) });
const termControl = () => screen.queryByRole('radiogroup', { name: strings['term.label'] });
// The switch row: the part of the grid box above the cards.
const bar = () => document.querySelector<HTMLElement>('[data-plan-part="bar"]') as HTMLElement;

describe('the switch row', () => {
  it('Buy a new server is chosen without ?sub=; Upgrade counts the servers that can upgrade now; the row says nothing between the switch and the term control', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing' });
    await ready();
    expect(within(modes()).getAllByRole('radio')).toHaveLength(2);
    expect(buyTab()).toBeChecked();
    // n12 and Singapore M can upgrade; fra-7 is held and the new server has a change running, so neither counts.
    expect(upgradeTab()).toBeEnabled();
    expect(upgradeTab()).toHaveAccessibleDescription('2');
    // Buying, the row holds the switch and the term control only: the Free card says that the free server is kept.
    expect(within(bar()).queryByText(/ash-3/)).toBeNull();
    expect(bar().children).toHaveLength(2);
    // The server choice shows only while Upgrade is chosen; the term control sits in the same row for a new server.
    expect(serverSelect()).toBeNull();
    expect(within(bar()).getByRole('radiogroup', { name: strings['term.label'] })).toBeInTheDocument();
    // One row: the switch, the note and the term control are all in it, and no Billing term label stacks above it.
    expect(screen.queryByText(strings['term.label'])).toBeNull();
  });
  it('the switch is one tab stop; the arrows move between its options and Enter chooses', async () => {
    const { router } = await renderPage(page, { state: 'plans-terms', path: '/billing' });
    await ready();
    buyTab().focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(upgradeTab()).toHaveFocus();
    // The arrows move the focus only; Enter chooses.
    expect(router.state.location.search).not.toHaveProperty('sub');
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sub: 'a1b2c3d4e5f60718293a4b01' }));
    // The choice keeps the focus where it was pressed (the row is not drawn again under it). (jsdom moves a toolbar's
    // focus rightwards only; the leftward arrow is the kit's own browser spec's.)
    expect(upgradeTab()).toHaveFocus();
    expect(upgradeTab()).toBeChecked();
  });
  it('?sub= chooses Upgrade with that server picked; the row says the term it keeps and the restart, with no term control', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(upgradeTab()).toBeChecked();
    expect(serverSelect()).toHaveTextContent('n12 · Small');
    // n12 is billed yearly: an upgrade keeps that term for the period.
    expect(within(bar()).getByText(strings['plans.upKeepsYearly'])).toBeInTheDocument();
    expect(termControl()).toBeNull();
  });
  it('choosing Upgrade picks a server; the Select picks another; Buy a new server takes it out again and restores the term', async () => {
    const { router } = await renderPage(page, { state: 'plans-terms', path: '/billing?term=12' });
    await ready();
    await userEvent.click(upgradeTab());
    await waitFor(() => expect(router.state.location.search).toMatchObject({ view: 'plans', sub: 'a1b2c3d4e5f60718293a4b01' }));
    await userEvent.click(serverSelect()!);
    await userEvent.click(await screen.findByRole('option', { name: /^Singapore M · Medium/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ view: 'plans', sub: 'a1b2c3d4e5f60718293a4b03' }));
    expect(await within(screen.getByRole('group', { name: 'Large' })).findByRole('button', { name: 'Upgrade to Large: Singapore M' })).toBeEnabled();
    await userEvent.click(buyTab());
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('sub'));
    // Back to Buy: the term chosen last is offered again.
    expect(router.state.location.search).toMatchObject({ term: '12' });
    expect(await within(screen.getByRole('group', { name: 'Large' })).findByRole('button', { name: 'Choose Large' })).toBeEnabled();
    // Back to Upgrade: the server picked last is offered again.
    await userEvent.click(upgradeTab());
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sub: 'a1b2c3d4e5f60718293a4b03' }));
  });
  it('one server that can upgrade: the row names it as words, and there is no Select', async () => {
    const { router } = await renderPage(page, { state: 'plans-one-server', path: '/billing' });
    await ready();
    expect(upgradeTab()).toHaveAccessibleDescription('1');
    await userEvent.click(upgradeTab());
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sub: 'a1b2c3d4e5f60718293a4b01' }));
    expect(serverSelect()).toBeNull();
    expect(within(bar()).getByText('n12 · Small')).toBeInTheDocument();
  });
  it('an account with its free server only: Upgrade is shown, off, and says when it opens (focusable, never dead)', async () => {
    const { router } = await renderPage(page, { state: 'plans-free-only', path: '/billing' });
    await ready();
    expect(buyTab()).toBeChecked();
    expect(upgradeTab()).toHaveAttribute('aria-disabled', 'true');
    expect(upgradeTab()).toHaveAccessibleDescription(strings['plans.upgradeNonePaid']);
    // Its free server is kept when it buys one: said on the Free card, as for any account with one.
    expect(screen.getByRole('group', { name: strings['plans.free'] }).querySelector('[data-plan-part="price-keep"]')).toHaveTextContent(strings['plans.freeKeep']);
    await userEvent.click(upgradeTab());
    expect(router.state.location.search).not.toHaveProperty('sub');
    expect(buyTab()).toBeChecked();
  });
  it('an account with no server at all: Upgrade is off; the row names no free server', async () => {
    await renderPage(page, { state: 'empty', path: '/billing' });
    await ready();
    expect(upgradeTab()).toHaveAttribute('aria-disabled', 'true');
    expect(within(bar()).queryByText(/ash-3/)).toBeNull();
    expect(within(screen.getByRole('group', { name: strings['plans.free'] })).queryByText(/You keep/)).toBeNull();
  });
  it('paid servers none of which can upgrade now: Upgrade waits for an active one', async () => {
    await renderPage(page, { state: 'plans-none-active', path: '/billing' });
    await ready();
    expect(upgradeTab()).toHaveAccessibleDescription(strings['plans.upgradeNoneActive']);
  });
  it('picking a term tells a screen reader the prices it now shows, in the term\'s own name', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing' });
    await ready();
    expect(screen.queryByText(/^Showing .* prices\.$/)).toBeNull(); // nothing on load
    await userEvent.click(within(termControl()!).getByRole('radio', { name: new RegExp(`^${strings['term.yearly']}`) }));
    await waitFor(() => expect(screen.getByText(strings['term.announcedYearly'])).toBeInTheDocument());
    await userEvent.click(within(termControl()!).getByRole('radio', { name: new RegExp(`^${strings['term.monthly']}`) }));
    await waitFor(() => expect(screen.getByText(strings['term.announced_one'])).toBeInTheDocument());
  });
  it('one term on sale: no term control in the row', async () => {
    await renderPage(page, { state: 'plans-one-term', path: '/billing' });
    await ready();
    expect(termControl()).toBeNull();
    expect(within(bar()).getByRole('radiogroup', { name: strings['plans.intentLabel'] })).toBeInTheDocument();
  });
  it('a link to a server that cannot upgrade: Upgrade stays chosen, the band under the row says why, no card buys', async () => {
    await renderPage(page, { state: 'plans-sub-held', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(upgradeTab()).toBeChecked();
    const band = await waitFor(() => document.querySelector<HTMLElement>('[data-plan-part="notice"]') as HTMLElement);
    expect(band).toHaveTextContent(/can't be upgraded right now/);
    // The band sits between the row and the cards.
    expect(bar().compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (const name of ['Small', 'Medium', 'Large']) {
      const c = screen.getByRole('group', { name });
      expect(within(c).queryByRole('button', { name: /^(Choose|Upgrade) / })).toBeNull();
      // Another server can upgrade: each paid card points to the choice above, never a blank where its action goes.
      expect(c.querySelector('[data-plan-part="action"]')).toHaveTextContent(strings['plans.pickAbove']);
    }
  });
});

describe('a blocked link with no other server that can upgrade', () => {
  it('the band and every paid card point to Buy a new server, never to a server choice that is not there', async () => {
    await renderPage(page, { state: 'plans-sub-held-only', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    const band = await waitFor(() => document.querySelector<HTMLElement>('[data-plan-part="notice"]') as HTMLElement);
    expect(band).toHaveTextContent(strings['plans.forCantBuyOnly'].replace('{{server}}', 'n12'));
    expect(band).not.toHaveTextContent(/another of your servers/);
    expect(serverSelect()).toBeNull();
    for (const name of ['Small', 'Medium', 'Large']) {
      const c = screen.getByRole('group', { name });
      expect(within(c).queryByRole('button', { name: /^(Choose|Upgrade) / })).toBeNull();
      expect(c.querySelector('[data-plan-part="action"]')).toHaveTextContent(strings['plans.buyAbove']);
    }
  });
});

describe('the plan rows: one vocabulary', () => {
  // Kept from the old table: computers, never containers; disk read and write named when they differ.
  it('a Computers row in every plan, no "container", and the disk speed with read and write named', async () => {
    await renderPage(page, { path: '/billing' });
    await ready();
    for (const name of ['Small', 'Medium', 'Large'])
      expect(within(screen.getByRole('group', { name })).getByText(strings['buy.resComputers'], { selector: 'dt' })).toHaveTextContent('Computers');
    const plans = screen.getByRole('group', { name: 'Small' }).parentElement as HTMLElement;
    expect(plans.textContent).not.toMatch(/containers?/i);
    // The disk speed is no line of the cards, nor a row of the Compare plans table: it is the tip of each plan's Disk
    // value there, read and write named (plans-compare-tips.test.ts).
    expect(within(plans).queryByText('400 MiB/s read, 200 MiB/s write')).toBeNull();
    const cmp = await screen.findByRole('region', { name: strings['plans.cmp.title'] });
    expect(within(cmp).queryByText('400 MiB/s read, 200 MiB/s write')).toBeNull();
    const disk = within(cmp).getAllByRole('button', { name: '60 GB' })[0]!;
    await userEvent.click(disk);
    expect(await screen.findByText(strings['plans.cmp.diskTip'].replace('{{speed}}', '400 MiB/s read, 200 MiB/s write'))).toBeInTheDocument();
  });
});

describe('the Free card', () => {
  it('$0, Your plan and the free server, its computers, the Free AI tier, the FAQ answer in the action place; nothing to buy', async () => {
    await renderPage(page, { path: '/billing' });
    await ready();
    const free = screen.getByRole('group', { name: strings['plans.free'] });
    expect(within(free).getByText('$0')).toBeInTheDocument();
    expect(within(free).getByText(strings.yourPlan)).toBeInTheDocument();
    // The free server under the price, then that it is kept when a new server is bought (no ribbon in this row: under
    // the details link); the card is the only place on the screen that names it (once, under the price: the keep line says "it").
    expect(free.querySelector('[data-plan-part="price-note"]')).toHaveTextContent('Your free server: ash-3');
    const keep = free.querySelector('[data-plan-part="price-keep"]') as HTMLElement;
    expect(keep).toHaveTextContent('You keep it when you buy more.');
    expect(keep.querySelector('svg')).not.toBeNull();
    expect(screen.getAllByText(/ash-3/).every((e) => free.contains(e))).toBe(true);
    expect(within(free).getByText(strings['buy.resComputers'], { selector: 'dt' }).nextElementSibling).toHaveTextContent(/^3$/);
    // The Free tier is the scale's base: one step lit, named in words.
    expect(within(free).getByText(strings['plans.aiLabel'], { selector: 'dt' }).nextElementSibling).toHaveTextContent(/^Free 1×$/);
    expect(within(free).getByRole('img', { name: strings['plans.aiScaleBase'] })).toBeInTheDocument();
    // The details link stands in the action's place, so Free has no empty gap where the paid cards' actions are.
    const details = within(free).getByText(strings['plans.freeDetails']);
    expect(details.closest('[data-plan-part="action"]')).not.toBeNull();
    expect(within(free).queryByRole('button', { name: /^(Choose|Upgrade) / })).toBeNull();
  });
  it('an account without a free server: no Your plan, no server line, no computers it cannot know', async () => {
    await renderPage(page, { state: 'empty', path: '/billing' });
    await ready();
    const free = screen.getByRole('group', { name: strings['plans.free'] });
    expect(within(free).queryByText(strings.yourPlan)).toBeNull();
    expect(within(free).queryByText(/Your free server/)).toBeNull();
    expect(within(free).queryByText(strings['buy.resComputers'], { selector: 'dt' })).toBeNull();
    expect(within(free).getByText(strings['plans.aiLabel'], { selector: 'dt' }).nextElementSibling).toHaveTextContent(/^Free 1×$/);
  });
  it('upgrading: Free is not an upgrade for the server, said in its action place', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    const free = screen.getByRole('group', { name: strings['plans.free'] });
    expect(within(free).getByText('Not an upgrade for n12').closest('[data-plan-part="action"]')).not.toBeNull();
    expect(within(free).queryByText(strings.yourPlan)).toBeNull();
  });
  it('the paid cards count the account\'s servers on each plan (held ones too, ended ones not)', async () => {
    await renderPage(page, { path: '/billing' });
    await ready();
    expect(within(screen.getByRole('group', { name: 'Small' })).getByText('2 of your servers')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Medium' })).getByText('2 of your servers')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Large' })).queryByText(/of your servers/)).toBeNull();
  });
  it('a server on a retired version of a family is not counted on the family\'s current card', async () => {
    await renderPage(page, { state: 'plans-sub-retired', path: '/billing' });
    await ready();
    expect(within(screen.getByRole('group', { name: 'Medium' })).getByText('1 of your servers')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Small' })).getByText('2 of your servers')).toBeInTheDocument();
  });
});
