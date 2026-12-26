// What a person typed to support is never lost without a question:
// - a New ticket half written over the ticket list: an address of this same page without the drawer (the command
//   palette's "Support") asks "Discard changes?", as Close does;
// - a reply the ticket refused for good (50 messages reached, closed for good, gone): the new ticket starts with its
//   text, the page says so, and leaving before that asks; an earlier ticket's late answer never takes its place;
// - text typed here while another window's send holds the lock: leaving asks, for a reply and for a new ticket. A send
//   of this window still asks nothing (its text is kept with it: held-draft.test, remount.test).
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { heldAttempts, holdAttempt, resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import kitStrings from '@kit/strings.en.json';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { BY_CREATE, BY_REPLY, CREATE_LOCK, replyLock, resetUnclaimedForTests, unclaimedLocksForTests, type SendResult } from './data';
import { T_LONG, T_OPEN, requestLog } from './fixtures';
import { putPrefill, resetPrefillForTests } from './links';
import page from './page';
import strings from './strings.en.json';

// The fixtures refuse a reply at the message cap only; the other two refusals are answered here.
const refuse = vi.hoisted(() => ({ reply: null as string | null }));
vi.mock('./data', async (orig) => {
  const data = await orig<typeof Data>();
  return {
    ...data,
    sendReply: (ticket: string, body: string): Promise<SendResult> =>
      refuse.reply === null ? data.sendReply(ticket, body) : Promise.resolve({ verdict: refuse.reply } as SendResult),
  };
});

const OPEN_ID = String(T_OPEN.id);
const LONG_ID = String(T_LONG.id);
const SLOW = { timeout: 20000 };
const TEXT = 'One more detail about the invoice.';

beforeEach(() => {
  refuse.reply = null;
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  resetPrefillForTests();
  resetUnclaimedForTests();
  requestLog.length = 0;
});

type R = Awaited<ReturnType<typeof renderPage>>;
/** A step the page may hold with its question, so it is never waited for. */
const go = (r: R, href: string) =>
  act(async () => {
    void r.router.navigate({ href } as never);
    await new Promise((res) => setTimeout(res, 20));
  });
const search = (r: R) => r.router.state.location.search as Record<string, unknown>;
const asks = () => screen.findByText(kitStrings['drawer.discardAsk'], undefined, SLOW);
const subject = () => screen.findByRole('textbox', { name: strings['new.subject'] }, SLOW);
const message = () => screen.findByRole('textbox', { name: strings['new.message'] }, SLOW);
const replyBox = () => screen.findByRole('textbox', { name: strings['reply.label'] }, SLOW);
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }, SLOW));
/** A send of another window holds the lock. holdAttempt alone is this window's own send (the drawer is then busy and
 *  refuses without a question), so the stored hold gets another window's stamp and this window forgets it as its own. */
const otherWindowHolds = (lock: string, by: string, meta: unknown) =>
  act(async () => {
    const got = await holdAttempt(lock, { by, meta });
    expect(got.ok).toBe(true);
    writeChanges((readChanges() ?? []).map((r) => (r.id.startsWith(ATTEMPT_PREFIX) ? { ...r, sending: { tab: 'other-window', at: Date.now() } } : r)));
    resetAttempts();
    expect(heldAttempts(lock).map((h) => h.inFlight)).toEqual(['elsewhere']);
  });

describe('a New ticket half written', () => {
  it('this page without the drawer: asks; Keep editing keeps the text, Discard closes it', { timeout: 60000 }, async () => {
    const r = await renderPage(page, { path: '/support?new=1' });
    await userEvent.type(await message(), TEXT);
    await go(r, '/support');
    await asks();
    expect(search(r)).toMatchObject({ new: '1' });
    await press(kitStrings['drawer.keepEditing']);
    await waitFor(() => expect(screen.queryByText(kitStrings['drawer.discardAsk'])).toBeNull(), SLOW);
    expect(await message()).toHaveValue(TEXT);
    await go(r, '/support');
    await asks();
    await press(kitStrings['drawer.discard']);
    await waitFor(() => expect(screen.queryByRole('textbox', { name: strings['new.message'] })).toBeNull(), SLOW);
    expect(search(r)).not.toHaveProperty('new');
  });

  it('an empty one asks nothing', { timeout: 60000 }, async () => {
    const r = await renderPage(page, { path: '/support?new=1' });
    await subject();
    await go(r, '/support');
    await waitFor(() => expect(screen.queryByRole('textbox', { name: strings['new.subject'] })).toBeNull(), SLOW);
    expect(screen.queryByText(kitStrings['drawer.discardAsk'])).toBeNull();
  });

  it("typed while another window's new ticket holds the lock: asks", { timeout: 60000 }, async () => {
    const r = await renderPage(page, { path: '/support?new=1' });
    const box = await message();
    await userEvent.type(box, TEXT);
    await otherWindowHolds(CREATE_LOCK, BY_CREATE, { ticket: null, category: 'billing' });
    await waitFor(() => expect(box).toHaveAttribute('readonly'), SLOW);
    await go(r, `/support?sel=${LONG_ID}`);
    await asks();
    expect(search(r)).toMatchObject({ new: '1' });
    await press(kitStrings['drawer.keepEditing']);
    await waitFor(() => expect(screen.queryByText(kitStrings['drawer.discardAsk'])).toBeNull(), SLOW);
    expect(await message()).toHaveValue(TEXT);
  });
});

describe('a reply the ticket refused for good', () => {
  const refused = async (state?: string): Promise<R> => {
    const r = await renderPage(page, { path: `/support?sel=${OPEN_ID}`, ...(state ? { state } : {}) });
    await userEvent.type(await replyBox(), TEXT);
    await press(strings['action.send']);
    expect(await screen.findByText(strings['thread.unsent'], undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: strings['reply.label'] })).toBeNull();
    return r;
  };
  const followUp = strings['thread.followUp'].replace('{{subject}}', String(T_OPEN.subject));

  it('at the message cap: the new ticket about this has the subject and the text', { timeout: 60000 }, async () => {
    await refused('messageCap');
    await press(strings['action.followUp']);
    expect(await subject()).toHaveValue(followUp);
    expect(await message()).toHaveValue(TEXT);
    expect(screen.queryByText(kitStrings['drawer.discardAsk'])).toBeNull();
  });

  it('closed for good: the same', { timeout: 60000 }, async () => {
    refuse.reply = 'closedForGood';
    await refused();
    expect(screen.getByText(strings['thread.closedForGood'])).toBeInTheDocument();
    await press(strings['action.followUp']);
    expect(await subject()).toHaveValue(followUp);
    expect(await message()).toHaveValue(TEXT);
  });

  it('a ticket that is gone: its New ticket has the text', { timeout: 60000 }, async () => {
    refuse.reply = 'notFound';
    await refused();
    const card = screen.getByText(strings['thread.notFound']);
    const news = screen.getAllByRole('button', { name: strings['action.new'] });
    // The page's header has a New ticket of its own, before the card's.
    const mine = news.filter((b) => card.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(mine).toHaveLength(1);
    await userEvent.click(mine[0]!);
    expect(await message()).toHaveValue(TEXT);
    expect(await subject()).toHaveValue('');
  });

  it('discarded on the way to another address: the next New ticket starts empty', { timeout: 60000 }, async () => {
    const r = await refused('messageCap');
    await press(strings['action.followUp']);
    expect(await message()).toHaveValue(TEXT);
    await go(r, '/support');
    await asks();
    await press(kitStrings['drawer.discard']);
    await waitFor(() => expect(screen.queryByRole('textbox', { name: strings['new.message'] })).toBeNull(), SLOW);
    // The palette's New ticket: an address, not the page's own button.
    await go(r, '/support?new=1');
    expect(await message()).toHaveValue('');
    expect(await subject()).toHaveValue('');
  });

  it("an earlier ticket's late refusal never takes its place: it waits for the next New ticket", { timeout: 60000 }, async () => {
    const r = await renderPage(page, { state: 'refusedSlow', path: '/support' });
    putPrefill({ category: 'billing', subject: 'Earlier subject', body: 'Earlier text.' });
    await go(r, '/support?new=1');
    await subject();
    await press(strings['action.sendTicket']);
    await waitFor(() => expect(requestLog.filter((x) => x.route === 'create')).toHaveLength(1), SLOW);
    await go(r, `/support?sel=${OPEN_ID}`);
    await waitFor(() => expect(unclaimedLocksForTests()).toHaveLength(1), SLOW);
    refuse.reply = 'messageCap';
    await userEvent.type(await replyBox(), TEXT);
    await press(strings['action.send']);
    await press(strings['action.followUp']);
    expect(await message()).toHaveValue(TEXT);
    await new Promise((res) => setTimeout(res, 300)); // reason: a kept answer would be taken in an effect after mount
    expect(await message()).toHaveValue(TEXT);
    expect(await subject()).toHaveValue(followUp);
    expect(screen.queryByText(strings['quota.tickets_day'], { exact: false })).toBeNull();
    await go(r, '/support');
    await asks();
    await press(kitStrings['drawer.discard']);
    await waitFor(() => expect(screen.queryByRole('textbox', { name: strings['new.message'] })).toBeNull(), SLOW);
    await go(r, '/support?new=1');
    await waitFor(async () => expect(await message()).toHaveValue('Earlier text.'), SLOW);
    expect(screen.getByText(strings['quota.tickets_day'], { exact: false })).toBeInTheDocument();
  });

  it('another ticket opened before the text went anywhere: asks',{ timeout: 60000 }, async () => {
    const r = await refused('messageCap');
    await go(r, `/support?sel=${LONG_ID}`);
    const ask = await screen.findByRole('alertdialog', { name: kitStrings['drawer.discardAsk'] }, SLOW);
    expect(search(r)).toMatchObject({ sel: OPEN_ID });
    await userEvent.click(within(ask).getByRole('button', { name: kitStrings['drawer.discard'] }));
    await waitFor(() => expect(search(r)).toMatchObject({ sel: LONG_ID }), SLOW);
  });
});

it("a reply typed while another window's reply holds the lock: another ticket asks first", { timeout: 60000 }, async () => {
  const r = await renderPage(page, { path: `/support?sel=${OPEN_ID}` });
  const box = await replyBox();
  await userEvent.type(box, TEXT);
  await otherWindowHolds(replyLock(OPEN_ID), BY_REPLY, { ticket: OPEN_ID, category: null });
  await waitFor(() => expect(box).toHaveAttribute('readonly'), SLOW);
  await go(r, `/support?sel=${LONG_ID}`);
  const ask = await screen.findByRole('alertdialog', { name: kitStrings['drawer.discardAsk'] }, SLOW);
  await userEvent.click(within(ask).getByRole('button', { name: kitStrings['drawer.keepEditing'] }));
  expect(await replyBox()).toHaveValue(TEXT);
  expect(search(r)).toMatchObject({ sel: OPEN_ID });
});
