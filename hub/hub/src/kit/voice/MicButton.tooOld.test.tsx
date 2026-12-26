// Talk with a Bot whose computer's agent cannot talk yet: a press says why, with the restart of the computer the Bot is on.
import { render, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, bootFixtureCore, computerLifecycleRoute, fixtureWorld, reply, resetRestarts, type FixtureAnswer, type Target } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import restart from '../states/RestartComputer.strings.en.json';
import { MicButton } from './MicButton';
import strings from './Voice.strings.en.json';

// The top bar shows atlas; the Bot is on granite. Its name comes from the top bar's list, as on the Bots page.
const granite = fixtureWorld.computer('granite');
const target: Target = { project: { id: granite.project_id }, container: { id: granite.id, server_name: granite.server_name } };
const shell: ShellData = { realms: [], realmId: 'r1', computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name, running: true })) };
const says = (key: keyof typeof restart): string => restart[key].replaceAll('{{name}}', 'granite');
const own = strings['mic.why.agentOld'];

let sent: string[];
let answer: FixtureAnswer;
const talk = vi.fn();
const show = () => render(<ShellDataProvider value={shell}><MicButton reason="agentOld" restart={{ target }} onPress={talk} /></ShellDataProvider>);
/** Why Talk cannot start: it still stands there after the question, or a press on Talk opens it. */
const why = async (): Promise<HTMLElement> => {
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  const open = screen.queryByRole('dialog', { name: strings['mic.label'] });
  if (open) return open;
  await userEvent.click(screen.getByRole('button', { name: strings['mic.label'] }));
  return screen.findByRole('dialog', { name: strings['mic.label'] });
};
const press = async (box: HTMLElement, name: string): Promise<void> => { await userEvent.click(within(box).getByRole('button', { name })); };
const ask = async (): Promise<HTMLElement> => {
  await press(await why(), 'Restart granite');
  return screen.findByRole('alertdialog', { name: 'Restart granite?' });
};

beforeEach(() => {
  sent = [];
  answer = answers.ok({ status: 'success', data: {} });
  talk.mockClear();
  bootFixtureCore({ rules: [reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answer; })] });
});
afterEach(() => resetRestarts());

it('the reason has "Restart granite" once; "Not now" sends nothing, "Restart" restarts granite once, and Talk never starts', async () => {
  show();
  const reason = await why();
  expect(within(reason).getByText(`${own} ${says('brings')}`)).toBeVisible();
  expect(within(reason).getAllByRole('button', { name: /^Restart/ }).map((b) => b.textContent)).toEqual(['Restart granite']);
  await press(reason, 'Restart granite');
  await press(await screen.findByRole('alertdialog', { name: 'Restart granite?' }), 'Not now');
  expect(sent).toEqual([]);
  await press(await ask(), 'Restart');
  expect(await within(await why()).findByText(says('now.restarting'))).toBeVisible();
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatch(new RegExp(`/${granite.id}/restart$`));
  expect(talk).not.toHaveBeenCalled();
});

it('refused: who can restart it, or that nothing changed; "Check again" each time and no success', async () => {
  show();
  for (const [refusal, words] of [[answers.refused(403, 'FORBIDDEN'), says('noRight')], [answers.refused(400, 'BAD_REQUEST'), says('refused')]] as const) {
    answer = refusal;
    await press(await ask(), 'Restart');
    const reason = await why();
    expect(await within(reason).findByText(`${own} ${words}`)).toBeVisible();
    expect(screen.queryByText(/Restarting|has restarted/)).toBeNull();
    expect(within(reason).queryByRole('button', { name: /^Restart/ })).toBeNull();
    await press(reason, says('again'));
    await within(reason).findByText(`${own} ${says('brings')}`);
    await userEvent.keyboard('{Escape}');
  }
  expect(sent).toHaveLength(2);
});
