// A person's own plan on a computer whose agent is too old for it: the sentence, and the restart of the computer the Bot is on.
import { act, render, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, bootFixtureCore, computerLifecycleRoute, fixtureWorld, reply, resetRestarts, restartView, versionRoute, type FixtureAnswer, type Target } from '@core';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellData } from '../../shell/context';
import restart from '../states/RestartComputer.strings.en.json';
import { PlanWindow } from './ConnectWindow';
import { PlanSignIn } from './PlanSignIn';
import strings from './PlanSignIn.strings.en.json';

// The top bar shows atlas; the plan is for granite.
const granite = fixtureWorld.computer('granite');
const target: Target = { project: { id: granite.project_id }, container: { id: granite.id, server_name: granite.server_name } };
const shell: ShellData = { realms: [], realmId: 'r1', computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name, running: true })) };
const says = (key: keyof typeof restart): string => restart[key].replaceAll('{{name}}', 'granite');
const own = (member: 'claude' | 'antigravity'): string => strings['why.agentOld'].replace('{{computer}}', 'granite').replace('{{name}}', strings[`name.${member}`]);

let sent: string[];
let answer: FixtureAnswer;
let onReady: () => void;
const show = (member: 'claude' | 'antigravity', needs?: string, Line: typeof PlanSignIn | typeof PlanWindow = PlanSignIn) => render(<ShellDataProvider value={shell}><Line member={member} target={target} realm="global" computer="granite" tooOld needs={needs} onReady={onReady} /></ShellDataProvider>);
const restarts = (): (string | null)[] => screen.queryAllByRole('button', { name: /^Restart/ }).map((b) => b.textContent);
const ask = async (): Promise<HTMLElement> => {
  await userEvent.click(screen.getByRole('button', { name: 'Restart granite' }));
  return screen.findByRole('alertdialog', { name: 'Restart granite?' });
};
const press = async (box: HTMLElement, name: string): Promise<void> => { await userEvent.click(within(box).getByRole('button', { name })); };

/** What granite's agent lists: it runs Bots on a plan. How often it was asked. */
let asked: number;
const lists = answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [{ name: 'bot_backend', supported: true, available: true }] });

beforeEach(() => {
  sent = [];
  asked = 0;
  onReady = vi.fn<() => void>();
  answer = answers.ok({ status: 'success', data: {} });
  bootFixtureCore({ rules: [reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answer; }), reply(versionRoute, () => { asked++; return lists; })] });
});
afterEach(() => resetRestarts());

it.each(['claude', 'antigravity'] as const)('%s: "Restart granite" in place of the sign-in, and it asks first', async (member) => {
  show(member);
  expect(screen.getByText(`${own(member)} ${says('brings')}`)).toBeVisible();
  expect(restarts()).toEqual(['Restart granite']);
  expect(screen.queryByRole('button', { name: strings[`sign.${member}`] })).toBeNull();
  await press(await ask(), 'Not now');
  expect(sent).toEqual([]);
});

it('"Restart" restarts granite once, never the top bar\'s computer', async () => {
  show('claude');
  await press(await ask(), 'Restart');
  expect(await screen.findByText(says('now.restarting'))).toBeVisible();
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatch(new RegExp(`/${granite.id}/restart$`));
});

// The agent runs Bots on a plan and has no Antigravity: the caller judged by its list of plans, not by a capability.
it('no capability named by the caller: none is taken for it, the restart stays offered, and the press sends it', async () => {
  show('antigravity');
  await act(async () => { await new Promise((done) => { setTimeout(done, 300); }); });
  expect(asked).toBe(0);
  expect(restartView(granite.id)).toEqual({ at: 'idle' });
  expect(screen.getByText(`${own('antigravity')} ${says('brings')}`)).toBeVisible();
  await press(await ask(), 'Restart');
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(screen.queryByText(says('old'))).toBeNull();
});

it.each([['the line itself', PlanSignIn], ['the page of the connect window', PlanWindow]] as const)('the capability named by the caller is there by now (%s): nothing is restarted, and the caller reads again', async (_, Line) => {
  show('claude', 'bot_backend', Line);
  await waitFor(() => expect(onReady).toHaveBeenCalled(), { timeout: 10_000 });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(asked).toBeGreaterThan(0);
  expect(sent).toEqual([]);
});

it('refused: who can restart it, or that nothing changed; "Check again" each time and no success', async () => {
  show('claude');
  for (const [refusal, words] of [[answers.refused(403, 'FORBIDDEN'), says('noRight')], [answers.refused(400, 'BAD_REQUEST'), says('refused')]] as const) {
    answer = refusal;
    await screen.findByText(`${own('claude')} ${says('brings')}`);
    await press(await ask(), 'Restart');
    expect(await screen.findByText(`${own('claude')} ${words}`)).toBeVisible();
    expect(screen.queryByText(/Restarting|has restarted/)).toBeNull();
    expect(restarts()).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: says('again') }));
  }
  expect(sent).toHaveLength(2);
});
