// A token without the alias right is offered no way to make an alias on Ports & addresses: neither the section's button
// nor a listening web port's row action. With the right, both are there.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const gate = vi.hoisted(() => ({ aliases: true }));
vi.mock('@core', async (orig) => {
  const core = await orig<Record<string, unknown>>();
  const can = core.useCan as (cap: string) => boolean;
  return { ...core, useCan: (cap: string) => (cap === 'resources.proxy_aliases' ? gate.aliases : can(cap)) };
});
afterEach(() => {
  gate.aliases = true;
});

const SEL = '/computers?sel=atlas.00a1&tab=ports';
const rowOf = (table: HTMLElement, cell: string) => {
  const row = within(table).getByText(cell, { selector: 'td, td *' }).closest('tr');
  if (!row) throw new Error(`no row ${cell}`);
  return row as HTMLElement;
};

describe('Ports: making an alias needs the alias right', () => {
  it('with the right, the web port row and the section both offer Make alias', async () => {
    await renderPage(page, { path: SEL });
    const table = await screen.findByRole('table', { name: strings['ports.title'] }, { timeout: 8000 });
    await waitFor(() => expect(within(table).getByText('3000')).toBeInTheDocument());
    expect(within(rowOf(table, '3000')).getByRole('button', { name: strings['alias.make'] })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: strings['alias.make'] }).length).toBeGreaterThan(1);
  });

  it('without the right, no Make alias anywhere, the web port row included', async () => {
    gate.aliases = false;
    await renderPage(page, { path: SEL });
    const table = await screen.findByRole('table', { name: strings['ports.title'] }, { timeout: 8000 });
    await waitFor(() => expect(within(table).getByText('3000')).toBeInTheDocument());
    expect(within(rowOf(table, '3000')).queryByRole('button', { name: strings['alias.make'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['alias.make'] })).toBeNull();
  });
});
