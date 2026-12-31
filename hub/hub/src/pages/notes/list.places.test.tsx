// The list of notes in the menu: by day with the last changed first, or by folder; the switch between them is remembered, a search says
// where each find is, the open note is marked once, and a note has the same menu as in the table.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import { dayOf, twinWord } from './logic';
import type { Row } from './types';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
let menu: HTMLElement;
beforeEach(() => {
  localStorage.clear();
  menu = document.createElement('div');
  menu.innerHTML = '<div data-menu-head="notes"></div><div data-menu-below="notes"></div>';
  document.body.append(menu);
});
afterEach(() => { cleanup(); menu.remove(); });

const inMenu = () => within(menu);
const region = (name: string, within_ = menu) => within(within_).getByRole('region', { name });
const rowsOf = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('[data-row]')].map((r) => (r.textContent ?? '').trim());
const marked = () => [...menu.querySelectorAll('[data-more]')].flatMap((dots) => [...dots.parentElement!.querySelectorAll('[aria-current=page]')]);
const show = async (state: string) => {
  await renderPage(page, { state, path: '/notes' });
  await inMenu().findByRole('radio', { name: strings['list.folders'] }, WAIT);
};
const folders = () => userEvent.click(inMenu().getByRole('radio', { name: strings['list.folders'] }));
const recent = () => userEvent.click(inMenu().getByRole('radio', { name: strings['list.last'] }));

describe('the list of notes', () => {
  it('puts a note under the day it was changed, by the calendar and not by hours', () => {
    const noon = new Date(2026, 11, 29, 12).getTime(), h = 3_600_000;
    expect(dayOf(noon - 11 * h, noon)).toBe('today');
    expect(dayOf(noon - 13 * h, noon)).toBe('yesterday');
    expect(dayOf(noon - 35 * h, noon)).toBe('yesterday');
    expect(dayOf(noon - 37 * h, noon)).toBe('earlier');
    expect(dayOf(null, noon)).toBe('earlier');
  });

  it('notes with the same title say one word more: the section where that tells them apart, else the time', () => {
    const note = (id: string, title: string, computerId: string, section: string) => ({ id, title, computerId, section }) as Row;
    const words = twinWord([
      note('a', 'Weekly plan', 'c1', 'Work'), note('b', 'Weekly plan', 'c1', 'Personal'), note('c', 'Weekly plan', 'c2', 'Work'),
      note('d', 'Log', 'c1', 'Work'), note('e', 'Log', 'c1', 'Work'), note('f', 'Alone', 'c1', 'Work'),
    ]);
    expect([...words]).toEqual([['a', 'section'], ['b', 'section'], ['c', 'section'], ['d', 'time'], ['e', 'time']]);
  });

  it('a menu panel that is only kept out of sight (folded) is no place for the list; shown again, the list is back in it', async () => {
    await show('default');
    menu.setAttribute('data-kept', '');
    await waitFor(() => expect(menu.querySelectorAll('[data-row], button, [role=radio]')).toHaveLength(0), WAIT);
    menu.removeAttribute('data-kept');
    expect(await inMenu().findByRole('radio', { name: strings['list.folders'] }, WAIT)).toBeInTheDocument();
  });

  it('starts by folder for everyone who never chose', async () => {
    await show('default');
    expect(inMenu().getByRole('radio', { name: strings['list.folders'] })).toBeChecked();
    expect(region('Work', region('atlas'))).toBeInTheDocument();
  });

  it('remembers Recent for whoever chose it, and forgets it after switching back', async () => {
    const kept = () => localStorage.getItem('hub.v3.pane.notes.list.recent.fold');
    await show('default');
    expect(kept()).toBeNull();
    await recent();
    expect(inMenu().getByRole('radio', { name: strings['list.last'] })).toBeChecked();
    expect(inMenu().queryByRole('region', { name: 'atlas' })).toBeNull();
    expect(kept()).toBe('1');
    await folders();
    expect(region('atlas')).toBeInTheDocument();
    expect(kept()).toBeNull();
  });

  it('by time: the notes of all computers, the last changed first, each with its computer, the open one marked once', async () => {
    await show('default');
    await recent();
    const all = rowsOf(menu).filter((r) => !r.startsWith(strings['list.all']));
    ['Welcome', 'Weekly plan', 'Staging release notes', 'Deploy checklist', 'User feedback', 'Reading list'].forEach((name, i) => expect(all[i]).toContain(name));
    expect(all[0]).toMatch(/atlas, Personal$/); // the open one says its section too
    expect(all[1]).toMatch(/atlas$/);
    expect(all[2]).toMatch(/borealis$/);
    expect(marked()).toHaveLength(1);
    expect(marked()[0]).toHaveTextContent('Welcome');
  });

  it('by folder: only the folder of the open note stands open', async () => {
    await show('default');
    await folders();
    expect(rowsOf(region('Personal', region('atlas'))).join()).toContain('Welcome');
    expect(rowsOf(region('Work', region('atlas')))).toEqual([expect.stringMatching(/^Work/)]);
    expect(marked()).toHaveLength(1);
  });

  it('a folder opens and closes, and stands as it was left after a search', async () => {
    await show('default');
    await folders();
    const work = () => region('Work', region('atlas'));
    await userEvent.click(within(work()).getByRole('button', { name: /^Work/ }));
    expect(within(work()).getByRole('button', { name: 'Deploy checklist' })).toBeInTheDocument();
    await userEvent.type(inMenu().getByRole('searchbox'), 'weekly');
    await waitFor(() => expect(inMenu().queryByRole('region', { name: 'atlas' })).toBeNull(), WAIT);
    await userEvent.clear(inMenu().getByRole('searchbox'));
    await waitFor(() => expect(within(work()).getByRole('button', { name: 'Deploy checklist' })).toBeInTheDocument(), WAIT);
  });

  it('a level with one entry falls away: no computer with one computer, no folder with one section', async () => {
    await show('single');
    await folders();
    expect(inMenu().queryByRole('region', { name: 'atlas' })).toBeNull();
    expect(region('Projects')).toBeInTheDocument();
    expect(inMenu().getByRole('button', { name: 'Add to atlas' })).toBeInTheDocument();
    cleanup();
    await show('oneSection');
    await recent();
    // By time the one section is not said on every row either.
    expect(rowsOf(menu).join()).not.toContain('Work');
    await folders();
    expect(inMenu().queryByRole('region', { name: 'Work' })).toBeNull();
    expect(within(region('Notes')).getByRole('button', { name: 'Backup schedule' })).toBeInTheDocument();
  });

  it('a search shows its finds alone, each with its place', async () => {
    await show('default');
    await userEvent.type(inMenu().getByRole('searchbox'), 'release');
    await waitFor(() => expect(rowsOf(menu)).toEqual([expect.stringContaining(strings['find.ask']), expect.stringMatching(/Staging release notes.*borealis \/ Work/)]), WAIT);
  });

  it('200 notes in twelve sections: the folders are closed but the one of the open note, and no number claims to be all', async () => {
    await show('folders');
    await folders();
    expect(within(region('atlas')).getByRole('button', { name: /^A?atlas/ })).toHaveTextContent('100+');
    const open = [...region('atlas').querySelectorAll('section')].filter((x) => x.querySelector('[aria-expanded=true]'));
    expect(open.map((x) => x.getAttribute('aria-label'))).toEqual(['Work']);
    expect(marked()[0]).toHaveTextContent('Weekly plan');
  });

  it('a computer whose Notes cannot be listed keeps a way into them, beside the notes of the others', async () => {
    await show('default');
    await userEvent.click(inMenu().getByRole('button', { name: /computers are not ready/ }));
    // Beside its Update there is no second button: the way into its own Notes stands in the row's three dots.
    await userEvent.click(await inMenu().findByRole('button', { name: 'Actions for granite' }, WAIT));
    expect(await screen.findByRole('menuitem', { name: strings['action.openNotes'] })).toBeInTheDocument();
    cleanup();
    await show('mixed');
    await userEvent.click(inMenu().getByRole('button', { name: /not ready/ }));
    // Behind a password: the sign-in where the Hub can do it, else its own Notes.
    const line = (await inMenu().findByText('borealis', undefined, WAIT)).parentElement!.parentElement!;
    expect(within(line).getAllByRole('button').length).toBeGreaterThan(0);
  });

  it('an open note never moves because another computer did not answer: the list alone says it, with its Try again', async () => {
    const said = () => screen.queryAllByText(/borealis/).filter((x) => !menu.contains(x));
    await show('oneFails');
    await screen.findByRole('button', { name: strings['ask.ai'] }, WAIT);
    expect(said()).toEqual([]);
    await userEvent.click(inMenu().getByRole('button', { name: /not ready/ }));
    const line = (await inMenu().findByText('borealis', undefined, WAIT)).parentElement!.parentElement!;
    expect(within(line).getByRole('button', { name: strings['action.tryAgain'] })).toBeInTheDocument();
    // Over the table of all notes the notice stands as before.
    await userEvent.click(inMenu().getByRole('button', { name: new RegExp(`^${strings['list.all']}`) }));
    await waitFor(() => expect(said().length).toBeGreaterThan(0), WAIT);
  });

  it('the three dots of a note open the menu the table has for it, for that note', async () => {
    await show('default');
    await recent();
    await userEvent.click(inMenu().getByRole('button', { name: 'What you can do with Trip ideas' }));
    const list = await screen.findByRole('menu', {}, WAIT);
    for (const name of ['action.copyLink', 'move.action', 'action.openComputer', 'action.delete'] as const) expect(within(list).getByRole('menuitem', { name: new RegExp(strings[name].replace(/[.…]+$/, '')) })).toBeInTheDocument();
    await userEvent.click(within(list).getByRole('menuitem', { name: new RegExp(strings['action.delete']) }));
    expect(await screen.findByRole('alertdialog', {}, WAIT).catch(() => screen.findByRole('dialog'))).toHaveTextContent('Trip ideas');
  });
});
