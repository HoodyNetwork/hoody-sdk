// Vitest: See all in Run a program > An app. A press on a row, Enter or Space chooses the app, and the window's one button
// opens it: nothing starts from the list. An app that cannot be opened here stays picked in the list and the foot says why;
// one opened recently opens its own place, or the foot names what its row menu has. No row draws Open.
import { beforeEach, describe, expect, it } from 'vitest';
import { act, screen, userEvent, waitFor, within, renderPage as renderAny } from '@app/testing';
import { onMany } from './launch/renderMany';

const renderPage = onMany(renderAny);
import { harness as page } from './launch/harness';
import { ops } from './parts/ops';
import strings from './strings.en.json';
import run from './launch/run/strings.en.json';

const fill = (text: string, v: Record<string, string>): string => Object.entries(v).reduce((acc, [k, x]) => acc.replace(`{{${k}}}`, x), text);
const drawer = (): HTMLElement => screen.getByRole('dialog', { name: run['run.title'] });
const button = (name: string): HTMLElement => within(drawer()).getByRole('button', { name });
/** The list, by See all. */
async function seeAll(path = '/apps?launch=1') {
  const r = await renderPage(page, { path });
  if (!path.includes('launchq')) await userEvent.click(await screen.findByRole('button', { name: run['run.all'] }));
  return r;
}
async function findRow(name: RegExp): Promise<HTMLElement> {
  const table = await screen.findByRole('table', { name: strings['tab.find'] });
  return within(table).findByRole('row', { name });
}
/** The foot says it: once in sight, and once as what the button that is off is described by. */
const says = async (text: string): Promise<void> => void expect((await within(drawer()).findAllByText(text)).length).toBeGreaterThan(0);
const launched = (): string[] => ops.get().launches.map((l) => l.app ?? l.name);
/** Space on a row: picks it, opens nothing. */
async function pick(row: HTMLElement): Promise<void> {
  act(() => row.focus());
  await userEvent.keyboard(' ');
}

describe('Run a program, See all: a row chooses, the button opens', () => {
  beforeEach(() => ops.reset());

  it('an app that cannot be opened here is picked, and the foot says why; nothing opens', async () => {
    await seeAll();
    const webui = await findRow(/Open WebUI/);
    await userEvent.click(webui);
    expect(webui).toHaveAttribute('aria-selected', 'true');
    await says(fill(strings['pick.cant'], { name: 'Open WebUI' }));
    expect(button(run['run.open'])).toHaveAttribute('aria-disabled', 'true');
    // New words start with nothing picked.
    await userEvent.type(within(drawer()).getByRole('searchbox', { name: run['run.app.which'] }), 'h');
    await waitFor(() => expect(within(drawer()).queryAllByText(fill(strings['pick.cant'], { name: 'Open WebUI' }))).toEqual([]));
    expect(launched()).toEqual([]);
  });

  it('Space chooses as Enter does and sends nothing; the button opens it and the window closes', async () => {
    const { router } = await seeAll();
    await pick(await findRow(/htop/));
    const open = await within(drawer()).findByRole('button', { name: fill(run['run.openName'], { name: 'htop' }) });
    expect(screen.queryByRole('table', { name: strings['tab.find'] })).toBeNull();
    // The list is gone: its tile has the focus, not the window's Close, which the next Enter would press.
    expect(within(drawer()).getByRole('button', { name: 'htop', pressed: true })).toHaveFocus();
    expect(launched()).toEqual([]);
    expect(router.state.location.search).toMatchObject({ launch: '1' });
    await userEvent.click(open);
    await waitFor(() => expect(router.state.location.search).not.toHaveProperty('launch'));
    expect(launched()).toEqual(['htop']);
    const key = (router.state.location.search as Record<string, unknown>).appsel;
    expect(ops.get().launches.find((l) => l.key === key)?.app).toBe('htop');
  });

  it('no row draws Open; Options in the row menu chooses the app, whose settings stand in the window', async () => {
    await seeAll('/apps?launch=1&launchq=jupyter');
    const row = await findRow(/jupyter\/base-notebook/);
    const table = screen.getByRole('table', { name: strings['tab.find'] });
    expect(within(table).queryAllByRole('button', { name: strings['act.open'] })).toEqual([]);
    expect(within(table).queryAllByRole('link', { name: new RegExp(`^${strings['act.open']}`) })).toEqual([]);
    await userEvent.click(within(row).getByRole('button', { name: /^(Row actions|More actions for )/ }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['act.options']}`) }));
    expect(await within(drawer()).findByRole('button', { name: fill(run['run.openName'], { name: 'jupyter/base-notebook' }) })).toBeInTheDocument();
    expect(launched()).toEqual([]);
  });

  it('an app opened recently: one that is ready opens its place, another says what its row menu has', async () => {
    await seeAll();
    const recent = await within(drawer()).findByRole('table', { name: fill(strings['launch.recent'], { computer: 'atlas' }) });
    await pick(await within(recent).findByRole('row', { name: /JupyterLab/ }));
    expect(await within(drawer()).findByText(fill(strings['pick.picked'], { name: 'JupyterLab' }))).toBeInTheDocument();
    expect(button(run['run.open'])).not.toHaveAttribute('aria-disabled', 'true');
    const sqlite = within(recent).getByRole('row', { name: /sqlite-web/ });
    await userEvent.click(sqlite);
    await says(fill(strings['pick.inMenu'], { action: strings['act.check'] }));
    expect(button(run['run.open'])).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(within(sqlite).getByRole('button', { name: /^(Row actions|More actions for )/ }));
    expect(await screen.findByRole('menuitem', { name: strings['act.check'] })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(within(recent).getByRole('row', { name: /VS Code/ }));
    await says(fill(strings['pick.notYet'], { name: 'VS Code' }));
    expect(launched()).toEqual([]);
  });
});
