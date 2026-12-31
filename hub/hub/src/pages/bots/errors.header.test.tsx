// Vitest: a read that failed on the Bots page keeps its rejection (the Details fold, "Copy details for support"), and
// there is one New Bot wherever it is offered: in the header of All Bots, beside the field of the first page, and with a Bot open
// in the menu at the left alone.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { ALL_BOTS } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

describe('the Bots list that could not be read', () => {
  it('shows the rejection\'s details', async () => {
    await renderPage(page, { state: 'error' });
    expect(await screen.findByRole('button', { name: /Details/ })).toBeInTheDocument();
  });
});

describe('New Bot: one way to it, with or without a Bot open', () => {
  /** The one New Bot on the page: in the page header, never in the list's or the Bot's pane. */
  const theNewBot = async () => {
    const all = await screen.findAllByRole('button', { name: strings['action.new'] });
    expect(all).toHaveLength(1);
    const button = all[0]!;
    expect(button.closest('header'), 'in the page header').not.toBeNull();
    expect(button.closest('table'), 'not in the list itself').toBeNull();
    return button;
  };

  // With no Bot open its accent follows the page's own rule (quiet while a Bot waits for the person, as here: the waiting
  // card's answer is the accent); only where it is matters to this file.
  it('is the page header\'s, and the only one, on All Bots', async () => {
    await renderPage(page, { path: ALL_BOTS });
    await theNewBot();
  });

  it('is a link beside the field on the first page, the only one', async () => {
    await renderPage(page);
    const all = await screen.findAllByRole('link', { name: strings['action.new'] });
    expect(all.map((a) => a.getAttribute('href'))).toEqual([expect.stringMatching(/\/bots\?(.*&)?drawer=new(&|$)/)]);
    expect(screen.queryByRole('button', { name: strings['action.new'] })).toBeNull();
  });

  // An open Bot takes the whole page: the menu at the left has New Bot (pages/ai/menu/team.test.tsx), its page has none beside it.
  for (const [what, extra] of [['a Bot open', ''], ['the list hidden (?list=0)', '&list=0'], ['Details open', '&details=1']] as const) {
    it(`is not said again on the Bot's page with ${what}`, async () => {
      await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}${extra}` });
      await screen.findByRole('tab', { name: new RegExp(`^${strings['tab.activity']}`) });
      expect(screen.queryByRole('button', { name: strings['action.new'] })).toBeNull();
      expect(screen.queryByRole('link', { name: strings['action.new'] })).toBeNull();
    });
  }

  it('is reached and pressed from the keyboard: it is in the tab order and Enter opens New Bot', async () => {
    await renderPage(page, { path: ALL_BOTS });
    const button = await theNewBot();
    expect(button.tabIndex).toBeGreaterThanOrEqual(0);
    expect(button).not.toBeDisabled();
    button.focus();
    expect(button).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: strings['newBot.title'] })).toBeInTheDocument();
  });

  it('is the empty list\'s own while no Bot is listed: never a second one beside it', async () => {
    await renderPage(page, { state: 'empty', path: ALL_BOTS });
    expect(await screen.findAllByRole('button', { name: strings['action.new'] })).toHaveLength(1);
  });
});

describe('a Bot conversation that could not be read', () => {
  it('keeps the rejection: the error state offers Details', async () => {
    await renderPage(page, { state: 'logError', path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    const title = await screen.findByText(strings['activity.error'], {}, { timeout: 10000 });
    // The log's own error state (the title's block), not another one on the page.
    let box: HTMLElement | null = title.parentElement;
    while (box && !within(box).queryByRole('button', { name: /Try again|Retry/ })) box = box.parentElement;
    expect(box, 'the error state with its retry').not.toBeNull();
    expect(within(box!).getByRole('button', { name: /Details/ })).toBeInTheDocument();
  });
});
