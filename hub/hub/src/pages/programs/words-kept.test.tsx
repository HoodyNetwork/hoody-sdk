// Vitest: Edit and Edit sandbox over an open program ask before an address of this page without the program takes what was
// typed; an untouched one goes at once.
import { afterEach, beforeEach } from 'vitest';
import { keepsWords, press, typed, WAIT } from '@app/testing.kept';
import { cleanup, screen, userEvent, within } from '@app/testing';
import { resetChanges } from '@core/changes';
import page from './page';
import { editStore } from './parts/edit';
import { resetSandboxNotesForTests } from './sandbox/SandboxPanel';
import sandbox from './sandbox/strings.en.json';
import strings from './strings.en.json';

const reset = () => {
  resetChanges();
  editStore.reset();
  resetSandboxNotesForTests();
};
beforeEach(reset);
afterEach(() => {
  cleanup();
  reset();
});

const web = (s: string) => s.replace('{{name}}', 'web');
const OPEN = { at: '/programs?sel=prog%3A1', without: '/programs', open: { state: 'many' } };
/** Edit in the open program's own menu, not in its row's. */
const edit = async () => {
  const pane = await screen.findByRole('region', { name: 'Details' }, WAIT);
  await within(pane).findAllByText('web', undefined, WAIT);
  await userEvent.click(within(pane.querySelector('header') as HTMLElement).getByRole('button', { name: 'More actions' }));
  await press('menuitem', new RegExp(`^${web(strings['action.editName'])}`));
};
/** The limits stand in a fold of their own. */
const sandboxForm = async () => {
  await press('button', new RegExp(`^(${sandbox['sb.add']}|${sandbox['sb.edit']})$`));
  await press('button', new RegExp(`^${sandbox['sb.ed.resources']}`), await screen.findByRole('dialog', undefined, WAIT));
};

keepsWords(page, [
  { what: "a program's name and command", ...OPEN, title: web(strings['ed.title']), enter: edit, ...typed(new RegExp(`^${sandbox['np.command']}`), ' --kept') },
  { what: "a program's sandbox", ...OPEN, title: web(sandbox['sb.ed.title']), enter: sandboxForm, ...typed(new RegExp(`^${sandbox['sb.ed.maxMemory']}`), '64M') },
]);
