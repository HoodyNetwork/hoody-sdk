// Vitest: how the Inbox tells unread from read, as every message list does (kit MessageRows): an unread row has a dot
// that says "Unread" and a bold title; a read row has neither. A row's icon says what the notice is about; on a notice
// the platform marked a warning or an error the icon has a lamp while unread, and none once read.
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

  // The level (Error, Warning) is a lamp on the row's sign, as in the bell, and a word for a screen reader.
  const levelWords = [strings['sev.ERROR'], strings['sev.WARNING']];
  /** The signs of the rows that have a level. */
  const withLevel = (table: HTMLElement) =>
    dataRows(table)
      .flatMap((row) => levelWords.flatMap((w) => within(row).queryAllByText(w)))
      .map((word) => word.parentElement as HTMLElement);
  const hasLamp = (sign: HTMLElement) => sign.querySelector('[class*="lamp"]') !== null;

  it('a read row with an error or a warning says it and has no lamp', async () => {
    await renderPage(page, { path: '/notifications?box=archive' });
    const read = await screen.findByRole('table', {}, { timeout: 8000 });
    await waitFor(() => expect(withLevel(read).length).toBeGreaterThan(0));
    for (const m of withLevel(read)) expect(hasLamp(m)).toBe(false);
  });

  it('an unread row with an error or a warning has a lamp on its sign', async () => {
    await renderPage(page, { path: '/notifications?box=unread' });
    const table = await screen.findByRole('table', {}, { timeout: 8000 });
    await waitFor(() => expect(withLevel(table).length).toBeGreaterThan(0));
    for (const m of withLevel(table)) expect(hasLamp(m)).toBe(true);
  });

  it('a row with no level shows none: no lamp on its icon and no level word', async () => {
    await renderPage(page);
    const table = await screen.findByRole('table', {}, { timeout: 8000 });
    await waitFor(() => expect(dataRows(table).length).toBeGreaterThan(0));
    const plain = dataRows(table).filter((row) => /Payment received/.test(row.textContent ?? ''));
    expect(plain.length).toBeGreaterThan(0);
    for (const row of plain) {
      expect(hasLamp(row)).toBe(false);
      for (const w of [strings['sev.ERROR'], strings['sev.WARNING'], strings['sev.SUCCESS'], strings['sev.INFO']]) expect(within(row).queryByText(w)).toBeNull();
    }
  });
});
