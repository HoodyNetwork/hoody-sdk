// Test-only helpers for SSH keys on the web: one list with a row for each computer. The view is opened by its address (the
// menu lists it; only a narrow window has tabs), and a change starts from the computer's row. (The terminal keeps one
// computer at a time: its tests press the buttons themselves.)
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import strings from './strings.en.json';

/** The address of the view. */
export const SSH_PATH = '/keys/ssh';

const SLOW = { timeout: 8000 };
const named = (key: 'ssh.list.setOf' | 'ssh.list.replaceOf', name: string) => strings[key].replace('{{name}}', name);

/** The row's button that opens the window of its key: Add a key, or Change where the computer has one. */
export const findSshSet = (name = 'atlas') => screen.findByRole('button', { name: named('ssh.list.setOf', name) }, SLOW);
export const findSshReplace = (name = 'atlas') => screen.findByRole('button', { name: named('ssh.list.replaceOf', name) }, SLOW);

/** Presses Add a key or Change in the row and waits for the field in the window. */
export async function openSshField(what: 'set' | 'replace', name = 'atlas'): Promise<HTMLElement> {
  await userEvent.click(await (what === 'set' ? findSshSet(name) : findSshReplace(name)));
  return screen.findByLabelText(strings['ssh.field'], {}, SLOW);
}

/** Presses Remove in the window of the computer's key; the question is open after it. */
export async function askSshRemove(name = 'atlas'): Promise<HTMLElement> {
  await openSshField('replace', name);
  await userEvent.click(await screen.findByRole('button', { name: strings['ssh.remove'] }));
  return screen.findByRole('alertdialog', {}, SLOW);
}
