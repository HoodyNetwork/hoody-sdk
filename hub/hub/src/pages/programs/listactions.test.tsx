// Each row offers one lifecycle button and a direct Logs link alongside its menu.
import { describe, expect, it, vi } from 'vitest';
import type * as Kit from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';
import run from './run/strings.en.json';

vi.mock('@kit', async (orig) => ({ ...await orig<typeof Kit>(), askOn: () => true }));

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
  it('a running program has Restart and a Logs link before hover, with Stop and Logs in ⋯', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const row = await rowOf('web');
    expect(within(row).getByRole('link', { name: 'Logs of web' })).toHaveAttribute('href', expect.stringContaining('program=1'));
    expect(rowActions(row)).toEqual(['Restart web']);
    const items = await menuOf(row);
    expect(items.some((n) => n.startsWith('Stop web'))).toBe(true);
    expect(items.some((n) => n.startsWith('Logs of web'))).toBe(true);
  });

  it('a stopped program offers Start before hover', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const row = await rowOf('docs-preview');
    expect(rowActions(row)).toEqual(['Start docs-preview']);
  });

  it('a temporary run keeps its kind, Logs link and Stop and Logs menu items', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const row = await rowOf('http-server');
    expect(row).toHaveTextContent(strings['kind.temporary']);
    expect(within(row).getByRole('link', { name: 'Logs of http-server' })).toBeInTheDocument();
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

  it('problems precede addresses and other programs without intervening group buttons', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    await rowOf('docs-preview');
    const names = screen.getAllByRole('article').map((a) => a.querySelector('bdi')?.textContent);
    for (const name of ['worker', 'web', 'docs-preview']) expect(names).toContain(name);
    expect(names.indexOf('worker')).toBeLessThan(names.indexOf('web'));
    expect(names.indexOf('web')).toBeLessThan(names.indexOf('docs-preview'));
    for (const label of [run['group.web'], strings['group.attention'], run['group.quiet'], strings['group.temporary']])
      expect(screen.queryByRole('button', { name: new RegExp(label) })).toBeNull();
    expect(screen.getByRole('button', { name: new RegExp(strings['group.system']) })).toHaveAttribute('aria-expanded', 'false');
  });

  it('only a problem offers quiet repair beside the lifecycle button and error log', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    const worker = await rowOf('worker');
    const repair = new RegExp(`${strings['fix.agent']}|${strings['fix.agentShort']}`);
    expect(within(worker).getByRole('button', { name: repair })).toHaveAttribute('data-variant', 'ghost');
    expect(within(worker).getByRole('button', { name: 'Start worker' })).toHaveAttribute('data-variant', 'secondary');
    expect(within(worker).getByRole('link', { name: 'Logs of worker' })).toHaveAttribute('href', expect.stringContaining('chan=err'));
    expect(within(await rowOf('web')).queryByRole('button', { name: repair })).toBeNull();
  });

  it('no row keeps the old Actions column: one lifecycle button at most per row', async () => {
    await renderPage(page, { state: 'many', path: '/programs' });
    await rowOf('web');
    expect(screen.queryByRole('columnheader', { name: 'Actions' })).toBeNull();
    for (const r of screen.getAllByRole('row').filter((x) => x.querySelector('td'))) expect(rowActions(r).length).toBeLessThanOrEqual(1);
  });
});
