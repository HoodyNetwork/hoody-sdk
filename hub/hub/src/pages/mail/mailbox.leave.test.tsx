// A mailbox's settings hold typed text (name and signature, auto-reply, AI filter rules): a way to another page asks
// "Discard changes?" first, once for the whole page, as every side form does; a section of the same page never asks, and
// nothing typed means no question.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { MB_MAIN } from './fixtures';
import { lines, listed, type Shown } from './list.testkit';
import page from './page';
import { openArea } from './mailbox.testkit';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const asked = () => screen.findByRole('alertdialog', { name: kitStrings['drawer.discardAsk'] }, WAIT);
const signature = () => screen.findByRole('textbox', { name: strings['box.signature'] }, WAIT);
/** All inboxes stands in the Hub's menu beside the page: a press there goes to this address. Not awaited, as the question
 *  holds it. */
const toInbox = async (r: Shown) => act(async () => { void r.router.navigate({ href: '/mail' } as never); });
const inboxOpen = async () => { await listed(); return lines()[0]!; };

afterEach(cleanup);

describe('leaving a mailbox\'s settings with typed text', () => {
  it('asks; Keep editing keeps the text, Discard goes on', { timeout: 40_000 }, async () => {
    const r = await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=identity` });
    await userEvent.type(await signature(), ' and more');
    await toInbox(r);
    const ask = await asked();
    await userEvent.click(within(ask).getByRole('button', { name: kitStrings['drawer.keepEditing'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), WAIT);
    expect(await signature()).toHaveValue('Ada\nSent from Hoody and more');
    await toInbox(r);
    await userEvent.click(within(await asked()).getByRole('button', { name: kitStrings['drawer.discard'] }));
    expect(await inboxOpen()).toBeInTheDocument();
  });

  it('text in two sections: one question', { timeout: 40_000 }, async () => {
    const r = await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=identity` });
    await userEvent.type(await signature(), ' and more');
    // The auto-reply is off with nothing written: its form opens with the switch.
    await openArea(strings['ar.title']);
    await userEvent.click(await screen.findByRole('switch', { name: new RegExp(strings['ar.on']) }, WAIT));
    await userEvent.type(await screen.findByRole('textbox', { name: new RegExp(`^${strings['ar.message']}`) }, WAIT), 'Away');
    await toInbox(r);
    await userEvent.click(within(await asked()).getByRole('button', { name: kitStrings['drawer.discard'] }));
    expect(await inboxOpen()).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('the mailbox deleted: no question about text it can no longer keep', { timeout: 40_000 }, async () => {
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=identity` });
    await userEvent.type(await signature(), ' and more');
    await openArea(strings['box.data']);
    const more =() => within(screen.getByRole('heading', { name: strings['box.data'] }).closest('section')!).getAllByRole('button').filter((b) => b.getAttribute('aria-haspopup') === 'true');
    await waitFor(() => expect(more().length).toBeGreaterThan(0), WAIT);
    let item: HTMLElement | null = null;
    for (const b of more()) {
      await userEvent.click(b);
      item = screen.queryByRole('menuitem', { name: new RegExp(`^${strings['addr.delete']}`) });
      if (item) break;
      await userEvent.keyboard('{Escape}');
    }
    await userEvent.click(item!);
    await userEvent.click(within(await screen.findByRole('alertdialog', undefined, WAIT)).getByRole('button', { name: strings['addr.delete'] }));
    expect(await screen.findByRole('heading', { name: strings['tab.addresses'], level: 1 }, WAIT)).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('nothing typed: no question', async () => {
    const r = await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=identity` });
    await signature();
    await toInbox(r);
    expect(await inboxOpen()).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});
