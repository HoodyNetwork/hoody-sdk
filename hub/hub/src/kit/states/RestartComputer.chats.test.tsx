// The question before a restart names the chats that work there, by the words the chat list has for them: a chat without a
// name of its own is called by its first message, and one without either is still named.
// drawn: the names come from the chat list's own reads through the question's hooks, and are read off the open question
import { cleanup, render, screen, userEvent, within } from '@app/testing';
import { bootFixtureCore, capture, chatListReads, queryClient, resetRestarts, type Target } from '@core';
import { afterEach, expect, it } from 'vitest';
import { ShellDataProvider } from '../../shell/context';
import listWords from '../../pages/ai/parts/Pane.strings.en.json';
import { useRestartComputer } from './RestartComputer';
import words from './RestartComputer.strings.en.json';

const ID = '2'.repeat(24);
const target: Target = { project: { id: '1'.repeat(24) }, container: { id: ID, server_name: 'sg-1' } };

function Page() {
  return <p>{useRestartComputer({ computer: { id: ID, name: 'atlas' }, target, look: 'text' }).action}</p>;
}

/** The question, with this chat in the list as the computer answers it (the list's own reading of that answer). */
async function question(more: object): Promise<HTMLElement> {
  await bootFixtureCore();
  const { account, realm, gen } = capture();
  const raw = { items: [{ id: 'a1', realm, state: 'running', ...more }], meta: { total: 1 } };
  queryClient.setQueryData(['hub', account, realm, gen, 'src', 'ai', 'chats.sessions', null, [target.project.id, ID], null], chatListReads['chats.sessions'].select(raw));
  render(
    <ShellDataProvider value={{ realms: [], realmId: 'r1', computers: [{ id: ID, name: 'atlas', running: true, lifecycle: 'running' }] }}><Page /></ShellDataProvider>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Restart atlas' }));
  return screen.findByRole('alertdialog', { name: 'Restart atlas?' });
}
const works = (what: string) => words['ask.works'].replace('{{what}}', what);

afterEach(() => { cleanup(); resetRestarts(); });

it('a chat with a name', async () => {
  expect(within(await question({ name: 'Release notes', first_message: 'Write them' })).getByText(works('Release notes'))).toBeVisible();
});

it('a chat without a name: its first message', async () => {
  expect(within(await question({ first_message: 'Fix the failing sign-up tests\nand tell me why' })).getByText(works('Fix the failing sign-up tests'))).toBeVisible();
});

it('a chat without a name and without a first message: the list’s own word for it', async () => {
  expect(within(await question({})).getByText(works(listWords['row.untitled']))).toBeVisible();
  expect(words['ask.untitled']).toBe(listWords['row.untitled']);
});

it('a very long first message is cut, so the question stays one', async () => {
  const line = within(await question({ first_message: 'word '.repeat(200) })).getByText(/word word.*…/);
  expect(line.textContent!.length).toBeLessThan(140);
});

it('a chat that is not working is not named', async () => {
  expect(within(await question({ first_message: 'Done long ago', state: 'idle' })).queryByText(works('Done long ago'))).toBeNull();
});
