// Vitest, the Support page: what a person reads and does next.
// - An open list and an open thread read again every minute (a reply that arrives while Support is open shows).
// - A thread opens at its newest message: the newest message is brought into view.
// - A ticket left out of the list says how many, as a warning, with Refresh.
// - With a next cursor the toolbar says how many are loaded and that more can be loaded, once; the foot repeats no count.
// - With no reply box the footer's button is the filled one; at the message cap it says it starts a follow-up.
// - A close that may have gone through has its own title.
// - A possible match of a reply is a message of the thread on screen: Show the message, never an Open it link.
// - A session Support cannot serve (the server's member and permission refusals) offers the shell's Sign out, not
//   focused; the unread-count note says what it is about.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, writeChanges } from '@core/change-store';
import kit from '@kit/strings.en.json';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearCloseWaits, REREAD_MS } from './data';
import { T_LONG, T_OPEN, T_WAITING, requestLog } from './fixtures';
import { answers, reply } from '@core';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';
import kitStates from '@kit/states/strings.en.json';

const T = { timeout: 10000 };
const MINUTE = 60_000;
const OPEN_ID = String(T_OPEN.id);
const listReads = () => requestLog.filter((r) => r.route === 'list' && r.query.limit !== '50').length;
const getReads = () => requestLog.filter((r) => r.route === 'get').length;
const variantOf = (el: HTMLElement) => el.getAttribute('data-variant');

beforeEach(() => {
  clearCloseWaits();
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  requestLog.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('reads again while open', () => {
  it('the list reads again after a minute, and again after the next', { timeout: 60000 }, async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderPage(page, { path: '/support' });
    await screen.findByText(String(T_WAITING.subject), undefined, T);
    expect(REREAD_MS).toBe(MINUTE);
    const before = listReads();
    await act(async () => void (await vi.advanceTimersByTimeAsync(MINUTE / 2)));
    expect(listReads()).toBe(before);
    await act(async () => void (await vi.advanceTimersByTimeAsync(MINUTE / 2 + 1000)));
    await waitFor(() => expect(listReads()).toBeGreaterThan(before), T);
    const once = listReads();
    await act(async () => void (await vi.advanceTimersByTimeAsync(MINUTE + 1000)));
    await waitFor(() => expect(listReads()).toBeGreaterThan(once), T);
  });

  it('an open thread reads again after a minute', { timeout: 60000 }, async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderPage(page, { path: `/support?sel=${OPEN_ID}` });
    await screen.findByRole('textbox', { name: strings['reply.label'] }, T);
    const before = getReads();
    await act(async () => void (await vi.advanceTimersByTimeAsync(MINUTE / 2)));
    expect(getReads()).toBe(before);
    await act(async () => void (await vi.advanceTimersByTimeAsync(MINUTE / 2 + 1000)));
    await waitFor(() => expect(getReads()).toBeGreaterThan(before), T);
  });
});

it('a thread opens at its newest message', async () => {
  const seen: string[] = [];
  const spy = vi.fn(function (this: HTMLElement) { seen.push(this.textContent ?? ''); });
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: spy, configurable: true, writable: true });
  await renderPage(page, { path: `/support?sel=${String(T_LONG.id)}` });
  await screen.findByText('Message number 60 of the long thread.', undefined, T);
  await waitFor(() => expect(seen.some((t) => t.includes('Message number 60 of the long thread.'))).toBe(true), T);
  expect(seen.some((t) => t.includes('Message number 11 of the long thread.'))).toBe(false);
  // Show older is at the top with how many of the newest are shown (the API sends no total).
  expect(screen.getByText(strings['thread.newest_other'].replace('{{count}}', '50'))).toBeInTheDocument();
  // @ts-expect-error the test's own stand-in goes
  delete HTMLElement.prototype.scrollIntoView;
});

it('a ticket left out is a warning with its count and Refresh, which reads the list again', async () => {
  await renderPage(page, { state: 'dropped' });
  const note = await screen.findByText(strings['list.dropped_one'].replace('{{count}}', '1'), undefined, T);
  // The band's own Refresh (the toolbar has one of its own too).
  let band: HTMLElement | null = note;
  while (band && !within(band).queryByRole('button', { name: strings['action.refresh'] })) band = band.parentElement;
  expect(band).not.toBeNull();
  // A warning, said as one (a neutral band would be a status).
  expect(note.closest('[role="alert"]')).not.toBeNull();
  expect(screen.getByRole('table', { name: strings.title }).contains(band)).toBe(false);
  expect(within(band!).queryByRole('searchbox')).toBeNull();
  const before = listReads();
  await userEvent.click(within(band!).getByRole('button', { name: strings['action.refresh'] }));
  await waitFor(() => expect(listReads()).toBeGreaterThan(before), T);
});

it('with more to load the count says so once; with all loaded the foot repeats no count', { timeout: 30000 }, async () => {
  await renderPage(page, { state: 'paged' });
  await screen.findByText(strings['countMore_other'].replace('{{count}}', '3'), undefined, T);
  expect(screen.queryByText(strings['count_other'].replace('{{count}}', '3'))).toBeNull();
  for (let i = 0; i < 5 && screen.queryByRole('button', { name: strings['action.loadMore'] }); i++) {
    await userEvent.click(screen.getByRole('button', { name: strings['action.loadMore'] }));
    await waitFor(() => expect(screen.queryByRole('button', { name: strings['action.loadMore'], busy: true } as never)).toBeNull(), T);
  }
  await screen.findByText(strings['count_other'].replace('{{count}}', '7'), undefined, T);
  expect(screen.queryByText('7 loaded')).toBeNull();
  expect(screen.queryByText(/loaded, more to load/)).toBeNull();
});

it('at the message cap the footer starts a follow-up, and is the filled button', { timeout: 30000 }, async () => {
  await renderPage(page, { state: 'messageCap', path: `/support?sel=${OPEN_ID}` });
  const box = await screen.findByRole('textbox', { name: strings['reply.label'] }, T);
  await userEvent.type(box, 'One more detail.');
  await userEvent.click(screen.getByRole('button', { name: strings['action.send'] }));
  const follow = await screen.findByRole('button', { name: strings['action.followUp'] }, T);
  expect(variantOf(follow)).toBe('primary');
  expect(screen.queryByRole('button', { name: strings['action.new'] })).toBeNull();
});

it('New ticket about this opens New ticket for a follow-up of this ticket', { timeout: 30000 }, async () => {
  await renderPage(page, { state: 'messageCap', path: `/support?sel=${OPEN_ID}` });
  const box = await screen.findByRole('textbox', { name: strings['reply.label'] }, T);
  await userEvent.type(box, 'One more detail.');
  await userEvent.click(screen.getByRole('button', { name: strings['action.send'] }));
  await userEvent.click(await screen.findByRole('button', { name: strings['action.followUp'] }, T));
  const dialog = await screen.findByRole('dialog', undefined, T);
  const subject = strings['thread.followUp'].replace('{{subject}}', String(T_OPEN.subject));
  expect(within(dialog).getByDisplayValue(subject)).toBeInTheDocument();
});


it('a close that may have gone through says so in its own title', { timeout: 30000 }, async () => {
  await renderPage(page, { state: 'closeLostOpen', path: `/support?sel=${OPEN_ID}` });
  await screen.findByRole('textbox', { name: strings['reply.label'] }, T);
  await userEvent.click(screen.getByRole('button', { name: kit['action.more'] }));
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['action.close'] }));
  await userEvent.click(await screen.findByRole('button', { name: strings['close.confirm'] }));
  expect(await screen.findByText(strings['close.pendingTitle'], undefined, T)).toBeInTheDocument();
  expect(screen.queryByText(kit['outcome.pending.title'])).toBeNull();
});

it('a possible match of a reply: Show the message brings it into view, no Open it link', { timeout: 30000 }, async () => {
  const seen: string[] = [];
  Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', { value: function (this: HTMLElement) { seen.push(this.textContent ?? ''); }, configurable: true, writable: true });
  await renderPage(page, { state: 'sendUnknownApplied', path: `/support?sel=${OPEN_ID}` });
  const box = await screen.findByRole('textbox', { name: strings['reply.label'] }, T);
  await userEvent.type(box, 'Any news on this?');
  await userEvent.click(screen.getByRole('button', { name: strings['action.send'] }));
  await userEvent.click(await screen.findByRole('button', { name: /Check again/ }, T));
  const show = await screen.findByRole('button', { name: strings['send.showMessage'] }, T);
  expect(screen.queryByRole('link', { name: strings['send.matchLink'] })).toBeNull();
  await waitFor(() => expect(seen.some((t) => t.includes('Any news on this?'))).toBe(true), T);
  seen.length = 0;
  await userEvent.click(show);
  await waitFor(() => expect(seen.some((t) => t.includes('Any news on this?'))).toBe(true), T);
  // @ts-expect-error the test's own stand-in goes
  delete HTMLElement.prototype.scrollIntoView;
});

// Support's own refusals, as the server answers them (fixtures member and noPermission): each says why and offers the
// shell's Sign out, unfocused, and its press runs the shell's sign-out once.
for (const [state, body] of [['member', strings['access.member']], ['noPermission', strings['access.token']]] as const) {
  it(`a session Support cannot serve (${state}) offers Sign out through the shell without an unprompted focus ring`, async () => {
    const signOut = vi.fn();
    await renderPage(page, { state, path: '/support', shell: { realms: [], realmId: 'all', computers: [], signOut } });
    expect(await screen.findByText(body, undefined, T)).toBeInTheDocument();
    const b = await screen.findByRole('button', { name: kitStates['recipe.noAccess.signOut'] }, T);
    expect(document.activeElement).not.toBe(b);
    await userEvent.click(b);
    expect(signOut).toHaveBeenCalledTimes(1);
  });
}

// The list may still stand while one ticket is refused: the ticket's own place has the same button.
it('a ticket this session may not open offers Sign out too', async () => {
  const signOut = vi.fn();
  await renderPage(page, {
    path: `/support?sel=${OPEN_ID}`, shell: { realms: [], realmId: 'all', computers: [], signOut },
    rules: [reply(routes.get, answers.refused(403, 'INSUFFICIENT_PERMISSIONS'))],
  });
  expect(await screen.findByText(strings['access.token'], undefined, T)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: kitStates['recipe.noAccess.signOut'] }));
  expect(signOut).toHaveBeenCalledTimes(1);
});

it('a list whose unread count could not be read says which tickets it is about', async () => {
  await renderPage(page, { state: 'badgePartial', path: '/support' });
  const note = await screen.findByText(strings['list.badgePartial'], undefined, T);
  // It names the tickets and the replies, never "the unread count" a person cannot see.
  expect(note.textContent).toMatch(/tickets.*new replies/);
});
