// The one field over all notes, on the page: finds in the text with their place, who was not searched, the keys, and the question to AI.
// drawn: the field stands in the menu or on the page, and what Enter and the arrows do shows only in the drawn list.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const start = vi.hoisted(() => vi.fn((_: { text?: string; context?: string; computer?: { id: string } }) => true));
vi.mock('@kit', async (real) => ({ ...(await real<object>()), askOn: () => true, startAgentConversation: start }));

const WAIT = { timeout: 8000 };
// For what must not happen: the clock runs by itself, and `later` takes it past everything the page still has under way.
const clock = () => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
const later = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
let menu: HTMLElement;
beforeEach(() => {
  // eslint-disable-next-line no-restricted-globals -- each test starts without what the one before it kept
  localStorage.clear();
  start.mockClear();
  menu = document.createElement('div');
  menu.innerHTML = '<div data-menu-head="notes"></div><div data-menu-below="notes"></div>';
  document.body.append(menu);
});
afterEach(() => { cleanup(); vi.useRealTimers(); menu.remove(); });

const field = () => within(menu).findByRole('searchbox', { name: strings['find.field'] }, WAIT);
const finds = () => [...menu.querySelectorAll<HTMLElement>('[data-find]')];
const show = async (path = '/notes') => { await renderPage(page, { state: 'default', path }); return field(); };

describe('search in all notes', () => {
  it('finds words inside the notes of all computers, with the line around them and where each is', async () => {
    const input = await show();
    await userEvent.type(input, 'restore');
    await waitFor(() => expect(finds().length).toBeGreaterThan(2), WAIT);
    const text = finds().map((x) => x.textContent ?? '');
    expect(text.some((x) => x.includes('Backup schedule') && x.includes('atlas / Projects'))).toBe(true);
    expect(text.some((x) => x.includes('Staging release notes') && x.includes('borealis / Work'))).toBe(true);
    expect([...menu.querySelectorAll('mark')].map((x) => x.textContent?.toLowerCase())).toContain('restore');
    // The list gives its place to the finds.
    expect(within(menu).queryByRole('radio', { name: strings['list.folders'] })).toBeNull();
  });

  it('names the computers that were not searched', async () => {
    await userEvent.type(await show(), 'restore');
    expect(await within(menu).findByText(/^Notes on granite is too old/, {}, WAIT)).toBeInTheDocument();
    expect(within(menu).getByText(/^Not searched, because not running:/)).toBeInTheDocument();
  });

  it('Enter opens the first find; with none it goes to Ask AI and sends nothing', async () => {
    const input = await show('/notes?all=1');
    await userEvent.type(input, 'zzqx');
    await within(menu).findByText(strings['list.none'], {}, WAIT);
    await userEvent.keyboard('{Enter}');
    expect(document.activeElement).toHaveAttribute('data-ask');
    expect(start).not.toHaveBeenCalled();
    await userEvent.clear(input);
    await userEvent.type(input, 'restore');
    await waitFor(() => expect(finds().length).toBeGreaterThan(2), WAIT);
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(menu.querySelector('[data-find][aria-current=page]')).not.toBeNull(), WAIT);
  });

  it('a link fills the field and sends nothing; the press sends the question once, with the notes that fit', async () => {
    const input = await show('/notes?find=restore+snapshot');
    expect(input).toHaveValue('restore snapshot');
    const ask = await within(menu).findByRole('button', { name: new RegExp(`^${strings['find.ask']}`) }, WAIT);
    await waitFor(() => expect(finds().length).toBeGreaterThan(0), WAIT);
    expect(start).not.toHaveBeenCalled();
    await userEvent.click(ask);
    await waitFor(() => expect(start).toHaveBeenCalledTimes(1), WAIT);
    const sent = start.mock.calls[0]![0];
    expect(sent.text).toBe('restore snapshot');
    expect(sent.context).toContain('Backup schedule (on atlas, in Projects)');
    expect(sent.context).toMatch(/could not be searched, or not fully, say so in the answer: .*granite/);
  });

  it('a whole question lists the notes that hold some of its words, and says so', async () => {
    await show('/notes?find=how+do+I+restore+the+gearbox');
    expect(await within(menu).findByText(strings['find.near'], {}, WAIT)).toBeInTheDocument();
    expect(finds().some((x) => x.textContent?.includes('Backup schedule'))).toBe(true);
  });

  it('two presses in a row send one question', async () => {
    clock();
    await show('/notes?find=restore');
    const ask = await within(menu).findByRole('button', { name: new RegExp(`^${strings['find.ask']}`) }, WAIT);
    ask.click();
    ask.click();
    await waitFor(() => expect(start).toHaveBeenCalled(), WAIT);
    await later(2000);
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('nothing is sent when the words were taken away before the notes were found', async () => {
    clock();
    const input = await show('/notes?find=restore');
    const ask = await within(menu).findByRole('button', { name: new RegExp(`^${strings['find.ask']}`) }, WAIT);
    ask.click();
    await userEvent.clear(input);
    await later(2000);
    expect(start).not.toHaveBeenCalled();
  });

  it('the arrows walk from the field through the rows and back', async () => {
    const input = await show('/notes?find=restore');
    await waitFor(() => expect(finds().length).toBeGreaterThan(2), WAIT);
    input.focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toHaveAttribute('data-ask');
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(finds()[0]);
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(document.activeElement).toBe(input);
  });

  it('a link to finds shows them also where the menu is folded, not the last note', async () => {
    clock();
    menu.innerHTML = '';
    await renderPage(page, { state: 'default', path: '/notes?find=restore' });
    await waitFor(() => expect(document.querySelectorAll('[data-find]').length).toBeGreaterThan(2), WAIT);
    const input = screen.getByRole('searchbox', { name: strings['find.field'] });
    expect(input).toHaveValue('restore');
    // Other words are typed: the field stays under the hand, also while it is empty.
    await userEvent.clear(input);
    await later(2000);
    expect(input).toBeInTheDocument();
    await userEvent.type(input, 'b');
    expect(input).toBeInTheDocument();
    expect(input).toHaveValue('b');
  });

  it('the caret stays in the field while the notes arrive', async () => {
    clock();
    menu.innerHTML = '';
    await renderPage(page, { state: 'default', path: '/notes?find=a' });
    const input = await screen.findByRole('searchbox', { name: strings['find.field'] }, WAIT);
    input.focus();
    await screen.findAllByText('Weekly plan', {}, WAIT);
    await later(2000);
    expect(document.activeElement).toBe(input);
  });

  it('a search emptied in the menu is over: the open note stays when the menu is folded', async () => {
    clock();
    const input = await show();
    await waitFor(() => expect(document.querySelector('iframe')).not.toBeNull(), WAIT);
    await userEvent.type(input, 'restore');
    await userEvent.clear(input);
    menu.innerHTML = '';
    await later(2000);
    expect(document.querySelector('iframe')).not.toBeNull();
  });

  it('without a menu beside it the field stands over the list, and it is the only one', async () => {
    menu.innerHTML = '';
    await renderPage(page, { state: 'default', path: '/notes?all=1' });
    await screen.findByRole('searchbox', { name: strings['find.field'] }, WAIT);
    expect(screen.getAllByRole('searchbox')).toHaveLength(1);
  });
});
