// Plans: the switch row on top of the cards, and the Free strip. One compact row says what the plans are
// for before anything is pressed: Buy a new server (the default without ?sub=) or Upgrade a server (its count chip says
// how many servers can upgrade now; with two or more a Select in the row picks one, with one the row names it). Buying
// shows the billing term at the row's end, only when some plan sells more than one; an upgrade says what it keeps.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const ready = () => screen.findByRole('group', { name: 'Plus' }, { timeout: 15_000 }); // the file's first test loads the lazy page, slow on a busy host
const modes = () => screen.getByRole('radiogroup', { name: strings['plans.intentLabel'] });
// The switch's options are named by their labels alone (the count chip is their description).
const buyTab = () => within(modes()).getByRole('radio', { name: strings['plans.intentBuy'] });
const upgradeTab = () => within(modes()).getByRole('radio', { name: strings['plans.intentUpgrade'] });
const serverSelect = () => screen.queryByRole('button', { name: new RegExp(strings['plans.pickServer']) });
const termControl = () => screen.queryByRole('radiogroup', { name: strings['term.label'] });
const plansSection = () => document.querySelector<HTMLElement>('[data-section="plans"]')!;

describe('the switch row', () => {
  it('Buy a new server is chosen without ?sub=; Upgrade counts the servers that can upgrade now; term control sits beside it', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing' });
    await ready();
    expect(within(modes()).getAllByRole('radio')).toHaveLength(2);
    expect(buyTab()).toBeChecked();
    // n12 and Singapore M can upgrade; fra-7 is held and the new server has a change running, so neither counts.
    expect(upgradeTab()).toBeEnabled();
    expect(upgradeTab()).toHaveAccessibleDescription('2');
    // The server choice shows only while Upgrade is chosen; the term control shows for a new server.
    expect(serverSelect()).toBeNull();
    expect(termControl()).toBeInTheDocument();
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
    expect(upgradeTab()).toHaveFocus();
    expect(upgradeTab()).toBeChecked();
  });
  it('?sub= chooses Upgrade with that server picked; shows the term it keeps and no term control', async () => {
    await renderPage(page, { state: 'plans-terms', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(upgradeTab()).toBeChecked();
    expect(serverSelect()).toHaveTextContent('Swift Otter · Plus');
    // n12 is billed yearly: an upgrade keeps that term for the period.
    expect(within(plansSection()).getByText(strings['plans.upKeepsYearly'], { exact: false })).toBeInTheDocument();
    expect(termControl()).toBeNull();
  });
  it('choosing Upgrade picks a server; the Select picks another; Buy a new server takes it out again and restores the term', async () => {
    const { router } = await renderPage(page, { state: 'plans-terms', path: '/billing?term=12' });
    await ready();
    await userEvent.click(upgradeTab());
    await waitFor(() => expect(router.state.location.search).toMatchObject({ view: 'plans', sub: 'a1b2c3d4e5f60718293a4b01' }));
    await userEvent.click(serverSelect()!);
    await userEvent.click(await screen.findByRole('option', { name: /^Calm Falcon · Pro/ }));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ view: 'plans', sub: 'a1b2c3d4e5f60718293a4b03' }));
    expect(within(screen.getByRole('group', { name: 'Plus' })).getByText('Not an upgrade for Calm Falcon')).toBeInTheDocument();
    await userEvent.click(buyTab());
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('sub'));
    // Back to Buy: the term chosen last is offered again.
    expect(router.state.location.search).toMatchObject({ term: '12' });
    expect(await within(screen.getByRole('group', { name: 'Pro' })).findByRole('button', { name: 'Choose Pro' })).toBeEnabled();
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
    expect(within(plansSection()).getByText('Swift Otter · Plus')).toBeInTheDocument();
  });
  it('an account with its free server only: Upgrade is shown, off, and says when it opens (focusable, never dead)', async () => {
    const { router } = await renderPage(page, { state: 'plans-free-only', path: '/billing' });
    await ready();
    expect(buyTab()).toBeChecked();
    expect(upgradeTab()).toHaveAttribute('aria-disabled', 'true');
    expect(upgradeTab()).toHaveAccessibleDescription(strings['plans.upgradeNonePaid']);
    await userEvent.click(upgradeTab());
    expect(router.state.location.search).not.toHaveProperty('sub');
    expect(buyTab()).toBeChecked();
  });
  it('an account with no server at all: Upgrade is off; no free server named', async () => {
    await renderPage(page, { state: 'empty', path: '/billing' });
    await ready();
    expect(upgradeTab()).toHaveAttribute('aria-disabled', 'true');
    expect(within(plansSection()).queryByText(/Vivid Hawk/)).toBeNull();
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
    expect(modes()).toBeInTheDocument();
  });
  it('a link to a server that cannot upgrade: Upgrade stays chosen, helper says why, no card buys', async () => {
    await renderPage(page, { state: 'plans-sub-held', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    expect(upgradeTab()).toBeChecked();
    expect(screen.getByText(/can't be upgraded right now/)).toBeInTheDocument();
    for (const name of ['Plus', 'Pro']) {
      const c = screen.getByRole('group', { name });
      expect(within(c).queryByRole('button', { name: /^Choose / })).toBeNull();
      // The card's action stays in place, off, and says where to go instead (the server choice above).
      const up = within(c).getByRole('button', { name: /^Upgrade / });
      expect(up).toHaveAttribute('aria-disabled', 'true');
      expect(up).toHaveAccessibleDescription(strings['plans.pickAbove']);
    }
  });
});

describe('a blocked link with no other server that can upgrade', () => {
  it('says to choose Buy a new server, never to a server choice that is not there', async () => {
    await renderPage(page, { state: 'plans-sub-held-only', path: '/billing?sub=a1b2c3d4e5f60718293a4b01' });
    await ready();
    const note = screen.getByText(strings['plans.forCantBuyOnly'].replace('{{server}}', 'Swift Otter'));
    expect(note).toBeInTheDocument();
    expect(note.textContent).not.toMatch(/another of your servers/);
    expect(serverSelect()).toBeNull();
    for (const name of ['Plus', 'Pro']) {
      const c = screen.getByRole('group', { name });
      expect(within(c).queryByRole('button', { name: /^Choose / })).toBeNull();
      // No other server can upgrade: the off action says to choose Buy a new server above.
      const up = within(c).getByRole('button', { name: /^Upgrade / });
      expect(up).toHaveAttribute('aria-disabled', 'true');
      expect(up).toHaveAccessibleDescription(strings['plans.buyAbove']);
    }
  });
});

describe('the plan rows: one vocabulary', () => {
  // Kept from the old table: computers, never containers; disk speed stays as tip in Compare plans.
  it('computers in every plan, no "container", and the disk speed as a tip in Compare plans', async () => {
    await renderPage(page, { path: '/billing' });
    await ready();
    for (const name of ['Plus', 'Pro']) expect(screen.getByRole('group', { name }).textContent).toMatch(/computers/i);
    expect(plansSection().textContent).not.toMatch(/containers?/i);
    const cmp = await screen.findByRole('region', { name: strings['plans.cmp.title'] });
    const disk = within(cmp).getAllByRole('button', { name: '75 GB' })[0]!;
    await userEvent.click(disk);
    expect(await screen.findByText(strings['plans.cmp.diskTip'].replace('{{speed}}', '400 MiB/s'))).toBeInTheDocument();
  });
});

describe('the Free strip and owned counts', () => {
  it('$0, free server name, and the details link; nothing to buy', async () => {
    await renderPage(page, { path: '/billing' });
    await ready();
    const sec = plansSection();
    expect(within(sec).getByText(strings['story.free'].replace('{{price}}', '$0'))).toBeInTheDocument();
    expect(within(sec).getByText(/Vivid Hawk/)).toBeInTheDocument();
    expect(within(sec).getByText(strings['plans.freeDetails'])).toBeInTheDocument();
  });
  it('an account without a free server: no server name, and no computers count it cannot know', async () => {
    await renderPage(page, { state: 'empty', path: '/billing' });
    await ready();
    expect(within(plansSection()).queryByText(/Vivid Hawk/)).toBeNull();
    // Neither "N of M computers in use" nor "Up to M computers" on the Free line: the free server's limit is unread.
    const freeLine = within(plansSection()).queryByText(strings['fit.noFree'], { exact: false });
    expect(freeLine).not.toBeNull();
    expect(freeLine!.textContent).not.toMatch(/\d+ computers?/);
  });
  it('the paid cards count the account\'s servers on each plan (held ones too, ended ones not)', async () => {
    await renderPage(page, { path: '/billing' });
    await ready();
    expect(within(screen.getByRole('group', { name: 'Plus' })).getByText(/2 on this plan/)).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Pro' })).getByText(/2 on this plan/)).toBeInTheDocument();
  });
  it('a server on a retired version of a family is not counted on the family\'s current card', async () => {
    await renderPage(page, { state: 'plans-sub-retired', path: '/billing' });
    await ready();
    expect(within(screen.getByRole('group', { name: 'Pro' })).getByText(/1 on this plan/)).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Plus' })).getByText(/2 on this plan/)).toBeInTheDocument();
  });
});
