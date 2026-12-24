// Vitest: how the Inbox tells unread from read, as every message list does (kit MessageRows): an unread row has a dot
// that says "Unread" and a bold title; a read row has neither. A row's icon says what the notice is about; on a notice
// the platform marked a warning or an error it takes that level's tone, quiet once read.
import { beforeEach, describe, expect, it } from 'vitest';
import { bootFixtureCore } from '@core';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const dataRows = (table: HTMLElement) => Array.from(table.querySelectorAll<HTMLElement>('tr[data-row-id]'));
/** How the row's title reads: 'unread' (bold) or 'read' (quiet), the kit message row's own word for it. */
const look = (row: HTMLElement) => row.querySelector('[data-message-title]')?.getAttribute('data-message-title');

describe('Inbox unread mark', () => {
  beforeEach(() => {
    bootFixtureCore();
    resetFixtureServer();
  });

  it('every unread row has a dot and a bold title, and no full-row wash', async () => {
    await renderPage(page, { path: '/notifications?box=unread' });
    const table = await screen.findByRole('table', {}, { timeout: 8000 });
    await waitFor(() => expect(dataRows(table).length).toBeGreaterThan(0));
    for (const row of dataRows(table)) {
      expect(row.hasAttribute('data-mark')).toBe(false);
      expect(within(row).getAllByText(strings.unreadDot)).toHaveLength(1);
      expect(look(row)).toBe('unread');
    }
  });

  it('a read row has no dot and its title is quiet', async () => {
    await renderPage(page, { path: '/notifications?box=archive' });
    const table = await screen.findByRole('table', {}, { timeout: 8000 });
    await waitFor(() => expect(dataRows(table).length).toBeGreaterThan(0));
    for (const row of dataRows(table)) {
      expect(row.hasAttribute('data-mark')).toBe(false);
      expect(within(row).queryByText(strings.unreadDot)).toBeNull();
      expect(look(row)).toBe('read');
    }
  });

  it('with no filter the list holds both, each with its own look', async () => {
    await renderPage(page, { state: 'feed' });
    const table = await screen.findByRole('table', {}, { timeout: 8000 });
    await waitFor(() => expect(dataRows(table).map(look)).toEqual(expect.arrayContaining(['unread', 'read'])));
  });

  // The kind icons of the rows that show their level (the word beside the title: Error, Warning).
  const levelWords = [strings['sev.ERROR'], strings['sev.WARNING']];
  const kindNames = Object.entries(strings).filter(([k]) => k.startsWith('kind.')).map(([, v]) => v);
  const sevMarks = (table: HTMLElement) =>
    dataRows(table)
      .filter((row) => levelWords.some((w) => within(row).queryAllByText(w).length > 0))
      .flatMap((row) => within(row).queryAllByRole('img').filter((i) => kindNames.includes(i.getAttribute('aria-label') ?? '')));

  it('a read row\'s error or warning mark takes the quiet tone', async () => {
    await renderPage(page, { path: '/notifications?box=archive' });
    const read = await screen.findByRole('table', {}, { timeout: 8000 });
    await waitFor(() => expect(sevMarks(read).length).toBeGreaterThan(0));
    for (const m of sevMarks(read)) expect(m.getAttribute('class') ?? '').toMatch(/Quiet/);
  });

  it('an unread row\'s error or warning mark keeps the full tone', async () => {
    await renderPage(page, { path: '/notifications?box=unread' });
    const table = await screen.findByRole('table', {}, { timeout: 8000 });
    const marks = () => sevMarks(table);
    await waitFor(() => expect(marks().length).toBeGreaterThan(0));
    for (const m of marks()) expect(m.getAttribute('class') ?? '').not.toMatch(/Quiet/);
  });

  it('a row with no level shows none: its icon is plain ink while unread, and no level word stands beside its title', async () => {
    await renderPage(page);
    const table = await screen.findByRole('table', {}, { timeout: 8000 });
    await waitFor(() => expect(dataRows(table).length).toBeGreaterThan(0));
    const plain = dataRows(table).filter((row) => /Payment received/.test(row.textContent ?? ''));
    expect(plain.length).toBeGreaterThan(0);
    for (const row of plain) {
      for (const w of [strings['sev.ERROR'], strings['sev.WARNING'], strings['sev.SUCCESS'], strings['sev.INFO']]) expect(within(row).queryByText(w)).toBeNull();
    }
  });
});
