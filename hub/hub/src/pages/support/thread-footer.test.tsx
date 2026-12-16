// Vitest, the Support thread's footer: DetailPage `footer` is a detail-footer slot, so it holds the kit DetailFooter in
// every state, and its actions still work there.
// - An open ticket: the reply box's lines and field are the footer's `body`, Send after them as its one action; Send posts
//   the reply and empties the field, and Close ticket (⋯) still closes the ticket with the box kept in the footer.
// - Closed for good: the words are the footer's notice and New ticket, filled, is its one action; it opens New ticket.
// - At the message cap: the words are the notice and New ticket about this its one action.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import kit from '@kit/strings.en.json';
import { beforeEach, describe, expect, it } from 'vitest';
import { clearCloseWaits } from './data';
import { T_GOOD, T_OPEN, requestLog } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 10000 };
const OPEN_ID = String(T_OPEN.id);

beforeEach(() => {
  clearCloseWaits();
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  requestLog.length = 0;
});

/** The kit DetailFooter that holds `el`, checked to be the page footer's own content (DetailPage `footer`). */
function footerOf(el: HTMLElement): HTMLElement {
  const parts = el.closest<HTMLElement>('[class*="footerParts"]');
  expect(parts, 'inside the kit DetailFooter').not.toBeNull();
  expect(parts!.parentElement?.className ?? '').toMatch(/detailFooter/);
  return parts!;
}
/** The DetailFooter's action row that `button` stands in directly. */
const actionRowOf = (button: HTMLElement) => {
  const row = button.parentElement!;
  expect(row.className).toMatch(/footerActions/);
  return row;
};

describe('the thread footer is the kit DetailFooter', () => {
  it('an open ticket: the field before Send, the footer\'s one action; Send posts and Close still closes', { timeout: 40000 }, async () => {
    await renderPage(page, { path: `/support?sel=${OPEN_ID}` });
    const box = await screen.findByRole('textbox', { name: strings['reply.label'] }, T);
    const send = screen.getByRole('button', { name: strings['action.send'] });
    const footer = footerOf(box);
    expect(footerOf(send)).toBe(footer);
    const row = actionRowOf(send);
    // Send is the footer's one action; the box's lines and field come before it, in the footer's own full-width `body`
    // part (no page CSS stretching them across the action row)
    const lines = [...footer.children].find((c) => c.contains(box));
    expect(lines).toBeDefined();
    expect(lines!.className).toMatch(/footerBody/);
    expect(lines!.contains(send)).toBe(false);
    expect(row.contains(box)).toBe(false);
    expect(lines!.compareDocumentPosition(send) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // the status sentence is folded into the reply field's description inside the footer body
    const status = within(lines! as HTMLElement).getByText((_, el) => [strings['thread.waitingYou'], strings['thread.waitingSupport']].includes(el?.textContent ?? ''));
    expect(lines!.contains(status)).toBe(true);
    expect(within(footer).getAllByRole('button')).toEqual([send]);

    await userEvent.type(box, 'Footer reply.');
    await userEvent.click(send);
    await waitFor(() => expect(requestLog.filter((r) => r.route === 'reply')).toHaveLength(1), T);
    expect((requestLog.find((r) => r.route === 'reply')!.body as { body?: string }).body).toBe('Footer reply.');
    await waitFor(() => expect(screen.getByRole('textbox', { name: strings['reply.label'] })).toHaveValue(''), T);
    expect(await screen.findByText('Footer reply.', undefined, T)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: kit['action.more'] }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['action.close'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['close.confirm'] }));
    await waitFor(() => expect(requestLog.filter((r) => r.route === 'close')).toHaveLength(1), T);
    // closed, not for good: the reply box stays, in the kit footer
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), T);
    footerOf(screen.getByRole('textbox', { name: strings['reply.label'] }));
  });

  it('closed for good: the words are the notice and New ticket, filled, is the one action; it opens New ticket', { timeout: 30000 }, async () => {
    await renderPage(page, { path: `/support?sel=${String(T_GOOD.id)}` });
    const words = await screen.findByText(strings['thread.closedForGood'], undefined, T);
    expect(words.className).toMatch(/footerNotice/);
    const footer = footerOf(words);
    const buttons = within(footer).getAllByRole('button');
    expect(buttons).toHaveLength(1);
    expect(buttons[0]).toHaveAccessibleName(strings['action.new']);
    expect(buttons[0]!.getAttribute('data-variant')).toBe('primary');
    actionRowOf(buttons[0]!);
    await userEvent.click(buttons[0]!);
    expect(await screen.findByRole('dialog', undefined, T)).toBeInTheDocument();
  });

  it('at the message cap: the words are the notice and New ticket about this is the one action', { timeout: 30000 }, async () => {
    await renderPage(page, { state: 'messageCap', path: `/support?sel=${OPEN_ID}` });
    const box = await screen.findByRole('textbox', { name: strings['reply.label'] }, T);
    await userEvent.type(box, 'One more detail.');
    await userEvent.click(screen.getByRole('button', { name: strings['action.send'] }));
    const follow = await screen.findByRole('button', { name: strings['action.followUp'] }, T);
    const footer = footerOf(follow);
    actionRowOf(follow);
    expect(within(footer).getByText(strings['thread.messageCap']).className).toMatch(/footerNotice/);
    expect(within(footer).getAllByRole('button')).toEqual([follow]);
  });
});
