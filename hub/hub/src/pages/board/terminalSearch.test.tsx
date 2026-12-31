// Finding something in a terminal's output: the words are taken literally, the newest line stands first, and a failed search says so.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answers, reply } from '@core';
import page from './page';
import strings from './parts/terminalSearch.strings.en.json';
import { findRoute, foundOf, patternOf } from './terminalSearch';

describe('the search', () => {
  it('takes the words literally, an \\E among them too', () => {
    expect(patternOf('a.b*')).toBe('.*\\Qa.b*\\E.*');
    expect(patternOf('x\\Ey')).toBe('.*\\Qx\\E\\\\E\\Qy\\E.*');
  });

  it('gives one entry per line, the newest first; anything but a list is null', () => {
    const hit = (row: number, text: string) => ({ row, col: 0, length: text.length, text });
    const got = foundOf({ hits: [hit(-3, 'old'), hit(-3, 'old   '), hit(2, 'new  '), hit(1, '   '), null, { row: 'x', text: 'y' }], truncated: true });
    expect(got).toEqual({ lines: [{ row: 2, text: 'new' }, { row: -3, text: 'old' }], cut: true, part: false });
    expect(foundOf({ hits: 'x' })).toBeNull();
    expect(foundOf(null)).toBeNull();
  });
});

describe('from the menu of a terminal', () => {
  const open = async (rules: NonNullable<Parameters<typeof renderPage>[1]>['rules'] = []) => {
    await renderPage(page, { path: '/board/open/atlas.00a1/terminal-1', rules });
    await userEvent.click(await screen.findByRole('button', { name: /menu/i }, { timeout: 8000 }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings.menu }));
    const d = await screen.findByRole('dialog', { name: 'Search Terminal 1' });
    await userEvent.type(within(d).getByRole('searchbox'), 'ERROR');
    return d;
  };

  it('asks for that terminal and shows its lines, the newest first', async () => {
    const d = await open();
    const lines = await within(d).findAllByRole('listitem', undefined, { timeout: 8000 });
    expect(lines.map((x) => x.textContent)).toEqual(['error: script "dev" exited with code 1', 'Error: Port 3000 is already in use', 'error when starting dev server:']);
  }, 40000);

  it('a search that failed is never "no line"', async () => {
    const d = await open([reply(findRoute, answers.refused(404, 'SESSION_NOT_FOUND'))]);
    expect(await within(d).findByText('Terminal 1 could not be searched.', undefined, { timeout: 15000 })).toBeInTheDocument();
    expect(within(d).queryByText(strings.none)).toBeNull();
  }, 40000);
});
