// A Programs list row keeps one frameless ⋯ menu with its actions (Start/Restart, Stop, Logs, Copy id), and exposes
// at most one quiet hover action (Start, else Restart) without repeating framed action buttons across every row.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';

const ACTION = /^(Start|Restart|Stop) /;

/** The list row of a program, by its name as the Name cell shows it. */
async function rowOf(name: string): Promise<HTMLElement> {
  return waitFor(() => {
    const r = screen.getAllByRole('row').find((x) => within(x).queryByText(name, { exact: true }) !== null && x.closest('[role="table"], table') !== null);
    if (!r) throw new Error(`no list row for ${name}`);
    return r;
  });
}

/** The visible action buttons of a row (Start, Restart, Stop), by accessible name. */
const rowActions = (row: HTMLElement) => within(row).queryAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '').filter((n) => ACTION.test(n));

/** The row's ⋯ menu, opened: its items' names. */
async function menuOf(row: HTMLElement): Promise<string[]> {
  await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
  const menu = await screen.findByRole('menu');
  const names = within(menu).getAllByRole('menuitem').map((m) => m.getAttribute('aria-label') ?? (m.textContent ?? '').trim());
  await userEvent.keyboard('{Escape}');
  return names;
}

describe('Programs list row actions', () => {
  it('a running program: Restart is revealed on hover (not framed inline); Stop and Logs are in ⋯', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const row = await rowOf('web');
    await userEvent.hover(row);
    expect(rowActions(row)).toEqual(['Restart web']);
    const items = await menuOf(row);
    expect(items.some((n) => n.startsWith('Stop web'))).toBe(true);
    expect(items.some((n) => n.startsWith('Logs of web'))).toBe(true);
  });

  it('a stopped program: Start is revealed on hover', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const row = await rowOf('docs-preview');
    await userEvent.hover(row);
    expect(rowActions(row)).toEqual(['Start docs-preview']);
  });

  it('a program that can only stop (a temporary run): no hover action; Stop and Logs are in its menu', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const row = await rowOf('http-server');
    const names = within(row).queryAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
    expect(names.filter((n) => /^(Start|Restart|Stop|Logs)/.test(n))).toEqual([]);
    const items = await menuOf(row);
    expect(items.some((n) => n.startsWith('Stop http-server'))).toBe(true);
    expect(items.some((n) => n.startsWith('Logs of http-server'))).toBe(true);
  });

  it('a range program: its actions name all its parts', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const row = await rowOf('api');
    await userEvent.hover(row);
    expect(rowActions(row)).toEqual(['Restart all ports of api']);
    const items = await menuOf(row);
    expect(items.some((n) => n.startsWith('Stop all ports of api'))).toBe(true);
    expect(items.some((n) => n.startsWith('Logs of api'))).toBe(true);
  });

  it('no row keeps the old Actions column: one hover action at most per row', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    await rowOf('web');
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).toBeNull();
    for (const r of screen.getAllByRole('row').filter((x) => x.querySelector('td'))) expect(rowActions(r).length).toBeLessThanOrEqual(1);
  });
});
