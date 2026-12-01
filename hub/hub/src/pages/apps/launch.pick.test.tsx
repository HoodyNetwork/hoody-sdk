// Vitest: Launch an app (Programs' drawer) as a picker. A press on a row picks it and sends nothing; the footer's one
// primary, Open app, opens the pick and the reason line names it; with nothing picked (or a pick that cannot open here)
// the primary is off and the reason says why. Enter or a double click on a row opens it at once. No row draws Open.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { harness as page } from './launch/harness';
import { ops } from './parts/ops';
import strings from './strings.en.json';

const fill = (text: string, v: Record<string, string>): string => Object.entries(v).reduce((acc, [k, x]) => acc.replace(`{{${k}}}`, x), text);
const drawer = (): HTMLElement => screen.getByRole('dialog', { name: strings['launch.title'] });
const primary = (): HTMLElement => within(drawer()).getByRole('button', { name: strings['pick.open'] });
async function findRow(name: RegExp): Promise<HTMLElement> {
  const table = await screen.findByRole('table', { name: strings['tab.find'] });
  return within(table).findByRole('row', { name });
}
const launched = (): string[] => ops.get().launches.map((l) => l.app ?? l.name);

describe('Launch an app: pick a row, then open it', () => {
  beforeEach(() => ops.reset());

  it('the primary is off with a reason until a row is picked, then names the pick', async () => {
    await renderPage(page, { path: '/apps?launch=1' });
    await findRow(/htop/);
    expect(primary()).toHaveAttribute('aria-disabled', 'true');
    expect(primary()).toHaveAccessibleDescription(strings['pick.none']);
    expect(within(drawer()).getAllByText(strings['pick.none']).length).toBeGreaterThan(0);
    await userEvent.click(within(await findRow(/htop/)).getByRole('radio'));
    expect(primary()).not.toHaveAttribute('aria-disabled');
    expect(within(drawer()).getByText(fill(strings['pick.picked'], { name: 'htop' }))).toBeInTheDocument();
    // A row that cannot be opened here can be picked: the primary stays off and says why.
    await userEvent.click(within(await findRow(/Open WebUI/)).getByRole('radio'));
    const cant = fill(strings['pick.cant'], { name: 'Open WebUI' });
    expect(primary()).toHaveAttribute('aria-disabled', 'true');
    expect(primary()).toHaveAccessibleDescription(cant);
    expect(within(drawer()).getAllByText(cant).length).toBeGreaterThan(0);
    expect(launched()).toEqual([]);
  });

  it('a press on a row only picks it; Open app opens the pick, closes the drawer and selects the new row', async () => {
    const { router } = await renderPage(page, { path: '/apps?launch=1' });
    const row = await findRow(/htop/);
    await userEvent.click(row);
    expect(row).toHaveAttribute('aria-selected', 'true');
    expect(within(row).getByRole('radio')).toBeChecked();
    // Picked, nothing sent: the drawer stays.
    expect(launched()).toEqual([]);
    expect(router.state.location.search).toMatchObject({ launch: '1' });
    await userEvent.click(primary());
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('launch'));
    expect(launched()).toEqual(['htop']);
    const key = (router.state.location.search as Record<string, unknown>).appsel;
    expect(ops.get().launches.find((l) => l.key === key)?.app).toBe('htop');
  });

  it('Enter on a row opens it at once', async () => {
    const { router } = await renderPage(page, { path: '/apps?launch=1' });
    const row = await findRow(/htop/);
    // A picker row (its radio), not picked yet: Enter picks it and opens it in one step.
    expect(within(row).getByRole('radio')).not.toBeChecked();
    row.focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('launch'));
    expect(launched()).toEqual(['htop']);
  });

  it('a double click on a row opens it at once', async () => {
    const { router } = await renderPage(page, { path: '/apps?launch=1' });
    const row = await findRow(/htop/);
    expect(within(row).getByRole('radio')).not.toBeChecked();
    await userEvent.dblClick(row);
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('launch'));
    expect(launched()).toEqual(['htop']);
  });

  it('no row draws Open: Options stays in the row menu, and the results are picked the same way', async () => {
    await renderPage(page, { path: '/apps?launch=1&launchq=jupyter' });
    const table = await screen.findByRole('table', { name: strings['tab.find'] });
    await within(table).findByText('jupyter/base-notebook');
    expect(within(drawer()).queryAllByRole('button', { name: strings['act.open'] })).toEqual([]);
    expect(within(drawer()).queryAllByRole('link', { name: new RegExp(`^${strings['act.open']}`) })).toEqual([]);
    const row = await within(table).findByRole('row', { name: /jupyter\/base-notebook/ });
    await userEvent.click(within(row).getByRole('button', { name: /^(Row actions|More actions for )/ }));
    expect(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['act.options']}`) })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    // New words start with no pick.
    await userEvent.click(within(row).getByRole('radio'));
    expect(within(drawer()).getByText(fill(strings['pick.picked'], { name: 'jupyter/base-notebook' }))).toBeInTheDocument();
    await userEvent.type(within(drawer()).getByRole('searchbox', { name: strings['launch.search'] }), 'x');
    await waitFor(() => expect(within(drawer()).getAllByText(strings['pick.none']).length).toBeGreaterThan(0));
  });

  it('an app opened recently is picked too: Open app opens its place; another next step is in its row menu', async () => {
    await renderPage(page, { path: '/apps?launch=1' });
    const recent = await within(drawer()).findByRole('table', { name: fill(strings['launch.recent'], { computer: 'atlas' }) });
    // A ready app: its place opens.
    await userEvent.click(within(await within(recent).findByRole('row', { name: /JupyterLab/ })).getByRole('radio'));
    expect(primary()).not.toHaveAttribute('aria-disabled');
    expect(within(drawer()).getByText(fill(strings['pick.picked'], { name: 'JupyterLab' }))).toBeInTheDocument();
    // One that needs a check: the primary is off and points at the row menu, which holds Check again.
    const sqlite = within(recent).getByRole('row', { name: /sqlite-web/ });
    await userEvent.click(within(sqlite).getByRole('radio'));
    const inMenu = fill(strings['pick.inMenu'], { action: strings['act.check'] });
    expect(primary()).toHaveAttribute('aria-disabled', 'true');
    expect(primary()).toHaveAccessibleDescription(inMenu);
    await userEvent.click(within(sqlite).getByRole('button', { name: /^(Row actions|More actions for )/ }));
    expect(await screen.findByRole('menuitem', { name: strings['act.check'] })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    // One that is still starting has nothing to open yet.
    await userEvent.click(within(within(recent).getByRole('row', { name: /VS Code/ })).getByRole('radio'));
    expect(primary()).toHaveAttribute('aria-disabled', 'true');
    expect(primary()).toHaveAccessibleDescription(fill(strings['pick.notYet'], { name: 'VS Code' }));
    expect(launched()).toEqual([]);
  });
});
