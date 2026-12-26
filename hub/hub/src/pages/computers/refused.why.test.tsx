// A change the API refuses says why inside the dialog it was sent from. Rename, Colour and Delete never say only
// "This didn't go through" where the API's answer names the reason (another change is running on the computer, the name is
// taken, the project is being deleted). The words are the kit's for the code (kit/states/errorWords.ts), with Details;
// a delete refused for the page's own two codes keeps the page's words (default.delete.test.tsx).
import { answers, fixtureWorld, reply } from '@core';
import { interpolate } from '@kit';
import { beforeEach, describe, expect, it } from 'vitest';
import kitStates from '@kit/states/strings.en.json';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

beforeEach(() => resetFixtureServer());

const BUSY = kitStates['err.computerBusy'];
const says = (d: HTMLElement, words: string) => waitFor(() => expect(d).toHaveTextContent(words), { timeout: 8000 });
const hasDetails = (d: HTMLElement) => expect(within(d).getByRole('button', { name: kitStates['err.details'] })).toBeInTheDocument();
const menuOf = async (item: string) => {
  await userEvent.click(await screen.findByRole('button', { name: interpolate(strings['menu.actions'], { name: 'atlas' }) }, { timeout: 8000 }));
  await userEvent.click(await screen.findByRole('menuitem', { name: item }));
  return screen.findByRole('alertdialog');
};

describe('computers: a refused change says why in its dialog', () => {
  it.each([
    ['COMPUTER_NAME_IN_USE', kitStates['err.computerNameInUse']],
    ['COMPUTER_OPERATION_IN_PROGRESS', BUSY],
  ] as const)('rename refused with %s', async (code, words) => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=ports', rules: [reply(routes.rename, answers.refused(409, code))] });
    const d = await menuOf(strings['menu.rename']);
    const field = within(d).getByRole('textbox', { name: strings['rename.label'] });
    await userEvent.clear(field);
    await userEvent.type(field, 'borealis');
    await userEvent.click(within(d).getByRole('button', { name: strings['rename.go'] }));
    await says(d, words);
    hasDetails(d);
    // Refused for certain: the form stays with what was typed, to change and send again.
    expect(field).toHaveValue('borealis');
    expect(within(d).getByRole('button', { name: strings['rename.go'] })).toBeEnabled();
  }, 40000);

  it('delete refused while the computer restarts', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=ports', rules: [reply(routes.remove, answers.refused(409, 'COMPUTER_OPERATION_IN_PROGRESS'))] });
    const d = await menuOf(strings['menu.delete']);
    await userEvent.type(within(d).getByRole('textbox', { name: 'Type atlas to confirm' }), 'atlas');
    await userEvent.click(within(d).getByRole('button', { name: strings['delete.go'] }));
    await says(d, BUSY);
    hasDetails(d);
  }, 40000);

  it('colour refused', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1', rules: [reply(routes.setColour, answers.refused(409, 'COMPUTER_OPERATION_IN_PROGRESS'))] });
    const [open] = await screen.findAllByRole('button', { name: new RegExp(interpolate(strings['colour.change'], { name: 'atlas', colour: '#' })) }, { timeout: 20000 });
    await userEvent.click(open!);
    const d = await screen.findByRole('alertdialog');
    const other = within(d).getAllByRole('radio').find((r) => !(r as HTMLInputElement).checked)!;
    await userEvent.click(other);
    await userEvent.click(within(d).getByRole('button', { name: strings['colour.go'] }));
    await says(d, BUSY);
    hasDetails(d);
  }, 40000);

  it('project delete refused because it is already being deleted', async () => {
    // The fixture state's one project without computers (projects.test.tsx).
    const lab = fixtureWorld.projects[2]!;
    await renderPage(page, { path: '/computers/projects', state: 'projectEmpty', rules: [reply(routes.projectRemove, answers.refused(409, 'PROJECT_DELETION_IN_PROGRESS'))] });
    const row = (await screen.findByText(lab.name, { selector: 'strong' }, { timeout: 8000 })).closest('[data-row-id]') as HTMLElement;
    await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
    await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(strings['proj.delete']) }));
    const d = await screen.findByRole('alertdialog');
    const go = within(d).getByRole('button', { name: strings['projx.go'] });
    await waitFor(() => expect(go).toBeEnabled(), { timeout: 8000 });
    await userEvent.click(go);
    await says(d, kitStates['err.projectDeleting']);
    hasDetails(d);
  }, 40000);
});
