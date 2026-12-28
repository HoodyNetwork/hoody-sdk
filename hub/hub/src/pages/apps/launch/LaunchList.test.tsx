import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { ops } from '../parts/ops';
import strings from '../strings.en.json';
import { harness } from './harness';

async function launcher() {
  await renderPage(harness, { path: '/apps?launch=1' });
  const panel = await screen.findByRole('dialog', { name: strings['launch.title'] });
  const catalog = await within(panel).findByRole('table', { name: strings['tab.find'] });
  const row = await within(catalog).findByRole('row', { name: /htop/ });
  const primary = () => within(panel).queryByRole('button', { name: strings['pick.open'] });
  expect(primary()).toBeNull();
  return { panel, catalog, row, primary };
}

describe('Launcher list', () => {
  beforeEach(() => ops.reset());

  it('shows only catalogue exceptions and keeps the sharing explanation in Details', async () => {
    const { catalog } = await launcher();
    expect(within(catalog).queryByText(strings['src.catalogue'])).toBeNull();
    const unavailable = within(catalog).getByRole('row', { name: /VLC/ });
    expect(within(unavailable).getByText(strings['row.unavailable'])).toBeInTheDocument();
    const shared = within(catalog).getByRole('row', { name: /Shared folder/ });
    expect(shared).toHaveTextContent(strings['chip.shares']);
    await userEvent.click(within(shared).getByRole('button', { name: /More actions/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['act.details']}`) }));
    expect(await screen.findByText(strings['chip.sharesTip'])).toBeInTheDocument();
  });

  it('gives an app one mark: the same in the recent, catalogue and opened lists, another app another one', async () => {
    const { panel, catalog } = await launcher();
    const mark = (row: HTMLElement) => row.querySelector('svg')?.innerHTML;
    const copies = within(panel).getAllByRole('row', { name: /Firefox/ });
    expect(copies).toHaveLength(2);
    const firefox = mark(copies[0]!);
    expect(firefox).toBeTruthy();
    expect(mark(copies[1]!)).toBe(firefox);
    // The Apps tab behind the drawer (hidden from assistive tech while the drawer is open).
    const opened = screen.getByRole('table', { name: strings['tab.open'], hidden: true });
    expect(mark(within(opened).getByRole('row', { name: /Firefox/, hidden: true }))).toBe(firefox);
    const jupyter = mark(within(catalog).getByRole('row', { name: /JupyterLab/ }));
    expect(jupyter).toBeTruthy();
    expect(jupyter).not.toBe(firefox);
  });

  it('lets the search headings identify installed and catalogue items, keeping other providers visible', async () => {
    const { panel } = await launcher();
    await userEvent.type(within(panel).getByRole('searchbox'), 'jupyter');
    const source = await within(panel).findByRole('row', { name: /jupyter\/base-notebook/ }, { timeout: 8000 });
    expect(source).toHaveTextContent('Docker');
    const installed = within(panel).getByRole('row', { name: /jupyter-notebook/ });
    expect(within(installed).queryByText(strings['avail.installed'])).toBeNull();
    const ready = within(panel).getByRole('row', { name: /JupyterLab/ });
    expect(within(ready).queryByText(strings['src.catalogue'])).toBeNull();
  });

  it('moves one choice across groups and clears it when the chosen group folds', async () => {
    const { panel, catalog, row, primary } = await launcher();
    const agent = within(panel).getByRole('row', { name: /Claude Code/ });
    agent.focus();
    await userEvent.keyboard(' ');
    expect(agent).toHaveAttribute('aria-selected', 'true');
    row.focus();
    await userEvent.keyboard(' ');
    expect(row).toHaveAttribute('aria-selected', 'true');
    expect(agent).not.toHaveAttribute('aria-selected', 'true');
    expect(primary()).not.toBeNull();
    expect(primary()).not.toHaveAttribute('aria-disabled');
    await userEvent.click(within(catalog).getByRole('button', { name: /System monitors/ }));
    await waitFor(() => expect(primary()).toBeNull());
    expect(within(catalog).queryByRole('row', { name: /htop/ })).toBeNull();
    expect(ops.get().launches).toHaveLength(0);
  });

  it('keeps the recovery menu independent of the choice', async () => {
    const { panel, row } = await launcher();
    row.focus();
    await userEvent.keyboard(' ');
    const held = within(panel).getByRole('row', { name: /sqlite-web/ });
    held.focus();
    await userEvent.keyboard('.');
    expect(await screen.findByRole('menuitem', { name: strings['act.check'] })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(row).toHaveAttribute('aria-selected', 'true');
    expect(ops.get().launches).toHaveLength(0);
  });

  it.each(['a press', 'Enter', 'double click', 'Space, then Open app'])('starts the chosen app once with %s', async (gesture) => {
    const { row, primary } = await launcher();
    if (gesture === 'a press') {
      await userEvent.click(row);
    } else if (gesture === 'Enter') {
      row.focus();
      await userEvent.keyboard('{Enter}');
    } else if (gesture === 'double click') {
      await userEvent.dblClick(row);
    } else {
      row.focus();
      await userEvent.keyboard(' ');
      expect(ops.get().launches).toHaveLength(0);
      await userEvent.click(primary()!);
    }
    await waitFor(() => expect(ops.get().launches.map((app) => app.app)).toEqual(['htop']));
  });
});
