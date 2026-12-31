// Vitest: "Run a program" (?win=run), the one window that starts something on a computer, through the real page: its four
// ways in, its address, what each way sends, and what it says when it can't.
// drawn: the window is a form with pictures; its four cards and tiles are drawn for the web
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { chooseComputer, fixtureWorld } from '@core';
import page from '../page';
import np from '../sandbox/strings.en.json';

const SLOW = { timeout: 15000 };
const win = () => screen.findByRole('dialog', { name: 'Run a program' }, SLOW);
const gone = () => waitFor(() => expect(screen.queryByRole('dialog', { name: 'Run a program' })).toBeNull(), SLOW);
const keep = () => screen.findByRole('dialog', { name: 'Keep a program running' }, SLOW);
/** Nothing typed is lost, so nothing is asked. */
const noQuestion = () => expect(screen.queryByRole('alertdialog')).toBeNull();
const MORE = 'More settings in Keep';
const BACK = 'Back to Run a program';
/** A row of the launcher's list, by its id, once it is drawn. */
const row = (dlg: HTMLElement, is: (id: string) => boolean) => waitFor(() => {
  const all = [...dlg.querySelectorAll<HTMLElement>('[data-row-id]')];
  const r = all.find((x) => is(x.dataset.rowId ?? ''));
  if (!r) throw new Error(`no such row: ${all.map((x) => x.dataset.rowId).join(', ')}`);
  return r;
}, SLOW);
const way = (dlg: HTMLElement, name: string) => within(dlg).getByRole('radio', { name });

describe('Run a program: its address', () => {
  it('win=run opens it on An app; the way stands in the address, and closing takes both out', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { path: '/programs?win=run' });
    const dlg = await win();
    expect(way(dlg, 'An app')).toBeChecked();
    await user.click(way(dlg, 'A command'));
    await waitFor(() => expect(router.state.location.search).toMatchObject({ win: 'run', way: 'command' }));
    await user.click(within(dlg).getByRole('button', { name: 'Cancel' }));
    await gone();
    expect(router.state.location.search).not.toHaveProperty('win');
    expect(router.state.location.search).not.toHaveProperty('way');
  }, 60000);

  it('an address of the launcher before it opens it too, and its words leave the address', async () => {
    const { router } = await renderPage(page, { path: '/programs?tab=apps&launch=1&launchq=fire' });
    const dlg = await win();
    await waitFor(() => expect(within(dlg).getByRole('searchbox', { name: 'Which app?' })).toHaveValue('fire'));
    await waitFor(() => expect(router.state.location.search).toEqual({ win: 'run' }));
  }, 60000);

  it('gh= opens it on that GitHub project', async () => {
    await renderPage(page, { path: '/programs?win=run&gh=octo%2Fdemo' });
    const dlg = await win();
    expect(way(dlg, 'GitHub project')).toBeChecked();
    expect(within(dlg).getByRole('searchbox', { name: 'Which project?' })).toHaveValue('github.com/octo/demo');
  }, 60000);
});

describe('Run a program: an app', () => {
  it('nothing chosen: the grey button says why once it is pressed; one press on a tile and one on the button opens it', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { path: '/programs?win=run' });
    const dlg = await win();
    // The button's reason is always there for a screen reader; the line in the foot comes with the press.
    const before = within(dlg).queryAllByText('Choose an app.').length;
    await user.click(within(dlg).getByRole('button', { name: 'Open' }));
    await waitFor(() => expect(within(dlg).queryAllByText('Choose an app.').length).toBeGreaterThan(before));
    await user.click(await within(dlg).findByRole('button', { name: 'Firefox' }, SLOW));
    await user.click(await within(dlg).findByRole('button', { name: 'Open Firefox' }));
    // The opened app, on the Apps page.
    await waitFor(() => expect(router.state.location).toMatchObject({ pathname: '/apps', search: { app: expect.stringMatching(/^run:./) } }), SLOW);
    await gone();
  }, 60000);

  it('the first letter opens the list over the whole window, and the rest is typed into the same field', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/programs?win=run' });
    const dlg = await win();
    const field = within(dlg).getByRole('searchbox', { name: 'Which app?' });
    await user.click(field);
    await user.keyboard('fire');
    expect(within(dlg).getByRole('searchbox', { name: 'Which app?' })).toBe(field);
    expect(field).toHaveFocus();
    expect(field).toHaveValue('fire');
    await waitFor(() => expect(dlg.querySelector('[data-window-broad][data-whole]')).not.toBeNull());
  }, 60000);

  it('a GitHub address typed there moves to GitHub project whole, not after its first letter', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/programs?win=run' });
    const dlg = await win();
    await user.type(within(dlg).getByRole('searchbox', { name: 'Which app?' }), 'https://github.com/octo/demo');
    await waitFor(() => expect(way(dlg, 'GitHub project')).toBeChecked(), SLOW);
    expect(within(dlg).getByRole('searchbox', { name: 'Which project?' })).toHaveValue('github.com/octo/demo');
  }, 60000);

  it('See all: a press on a row chooses it and starts nothing; Open starts it', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { path: '/programs?win=run' });
    const dlg = await win();
    await user.click(within(dlg).getByRole('button', { name: 'See all' }));
    await user.click(await row(dlg, (id) => id === 'starter:jupyterlab'));
    expect(await within(dlg).findByRole('button', { name: 'Open JupyterLab' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/programs');
    await user.click(within(dlg).getByRole('button', { name: 'Open JupyterLab' }));
    // The opened app, on the Apps page.
    await waitFor(() => expect(router.state.location).toMatchObject({ pathname: '/apps', search: { app: expect.stringMatching(/^run:./) } }), SLOW);
  }, 60000);

  it('what was found on one computer is not chosen on the next; an app every computer has stays chosen', async () => {
    const user = userEvent.setup();
    const other = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
    const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
    await renderPage(page, { path: '/programs?win=run' });
    const dlg = await win();
    await user.type(within(dlg).getByRole('searchbox', { name: 'Which app?' }), 'jupyter');
    await user.click(await row(dlg, (id) => !id.startsWith('starter:') && !id.startsWith('agent:')));
    await waitFor(() => expect(within(dlg).getByRole('button', { name: /^Open ./ })).toBeInTheDocument());
    act(() => void chooseComputer(other));
    await waitFor(() => expect(within(dlg).queryByRole('button', { name: /^Open ./ })).toBeNull());
    expect(within(dlg).getByRole('button', { name: 'Open' })).toHaveAttribute('aria-disabled', 'true');
    act(() => void chooseComputer(atlas));
    await user.click(await within(dlg).findByRole('button', { name: 'Firefox' }, SLOW));
    act(() => void chooseComputer(other));
    expect(await within(dlg).findByRole('button', { name: 'Open Firefox' })).toBeInTheDocument();
  }, 90000);
});

describe('Run a program: a command', () => {
  it('needs only the command: it is kept running under a name made from it', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { path: '/programs?win=run&way=command' });
    const dlg = await win();
    await user.type(within(dlg).getByRole('textbox', { name: 'Which command?' }), 'node server.js');
    expect(within(dlg).getByRole('radio', { name: /^Keep it running/ })).toBeChecked();
    await user.click(within(dlg).getByRole('button', { name: 'Run it' }));
    await gone();
    // The program opens, under that name.
    await waitFor(() => expect(router.state.location.search).toMatchObject({ sel: expect.stringMatching(/^prog:/) }), SLOW);
    expect(await screen.findByRole('heading', { name: /^server(-\d+)?$/ }, SLOW)).toBeInTheDocument();
  }, 60000);

  it('only this once keeps the folder in sight, and the button says it', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/programs?win=run&way=command' });
    const dlg = await win();
    await user.type(within(dlg).getByRole('textbox', { name: 'Which command?' }), 'df -h');
    await user.click(within(dlg).getByRole('radio', { name: /^Only this once/ }));
    expect(within(dlg).getByRole('button', { name: /Folder$/ })).toBeEnabled();
    expect(within(dlg).getByRole('button', { name: 'Run it once' })).toBeInTheDocument();
  }, 60000);

  it('More settings in Keep takes everything typed there, and Back brings all of it back', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { path: '/programs?win=run&way=command' });
    let dlg = await win();
    await user.type(within(dlg).getByRole('textbox', { name: 'Which command?' }), 'node server.js');
    await user.click(within(dlg).getByRole('button', { name: MORE }));
    let kept = await keep();
    await gone();
    noQuestion();
    expect(router.state.location.search).toEqual({ win: 'keep' });
    expect(within(kept).getByRole('textbox', { name: np['np.command'] })).toHaveValue('node server.js');
    await user.click(within(kept).getByRole('button', { name: /^More settings/ }));
    await user.type(within(kept).getByRole('textbox', { name: np['np.name'] }), 'my-site');
    await user.click(within(kept).getByRole('button', { name: new RegExp(`^${np['np.env']}`) }));
    await user.click(within(kept).getByRole('button', { name: np['np.envAdd'] }));
    await user.type(within(kept).getByRole('textbox', { name: np['np.envKey'].replace('{{n}}', '1') }), 'MODE');
    await user.click(within(kept).getByRole('button', { name: BACK }));
    dlg = await win();
    noQuestion();
    await waitFor(() => expect(router.state.location.search).toEqual({ win: 'run', way: 'command' }));
    expect(within(dlg).getByRole('textbox', { name: 'Which command?' })).toHaveValue('node server.js');
    expect(within(dlg).getByText('Also set: Name my-site · Variables (1)')).toBeInTheDocument();
    // What was typed goes nowhere near the address.
    expect(JSON.stringify(router.state.location)).not.toMatch(/my-site|server\.js|MODE/);
    await user.click(within(dlg).getByRole('button', { name: MORE }));
    // Its parts stand as they were left.
    kept = await keep();
    expect(within(kept).getByRole('textbox', { name: np['np.name'] })).toHaveValue('my-site');
  }, 90000);

  it('Keep opened by itself offers no way back to a window nobody came from', async () => {
    await renderPage(page, { path: '/programs?win=keep' });
    expect(within(await keep()).queryByRole('button', { name: BACK })).toBeNull();
  }, 60000);

  it('a wrong setting made in Keep: Run sends nothing, says where it is, and Keep shows it marked', async () => {
    const user = userEvent.setup();
    const { router } = await renderPage(page, { path: '/programs?win=run&way=command' });
    let dlg = await win();
    await user.type(within(dlg).getByRole('textbox', { name: 'Which command?' }), 'node server.js');
    await user.click(within(dlg).getByRole('button', { name: MORE }));
    let kept = await keep();
    await user.click(within(kept).getByRole('button', { name: /^More settings/ }));
    await user.type(within(kept).getByRole('textbox', { name: np['np.name'] }), 'not a name');
    await user.click(within(kept).getByRole('button', { name: BACK }));
    dlg = await win();
    await user.click(within(dlg).getByRole('button', { name: 'Run it' }));
    expect(await within(dlg).findByText('A setting in Keep needs a look first.')).toBeInTheDocument();
    expect(router.state.location.search).toEqual({ win: 'run', way: 'command' });
    await user.click(within(dlg).getByRole('button', { name: MORE }));
    kept = await keep();
    const wrong = await within(kept).findByRole('textbox', { name: np['np.name'] });
    expect(wrong).toBeInvalid();
    await waitFor(() => expect(wrong).toHaveFocus());
  }, 90000);
});
