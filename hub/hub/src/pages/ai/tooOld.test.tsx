// The AI page on a computer whose agent is too old: Claude Code, Antigravity, the safety checker and New agent each offer its restart.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { answers, computerLifecycleRoute, fixtureWorld, reply, resetRestarts, type FixtureAnswer } from '@core';
import type { ShellData } from '@kit';
import restart from '@kit/states/RestartComputer.strings.en.json';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import agentWords from './agents/strings.en.json';
import calm from './calm.strings.en.json';
import { links } from './links';
import page from './page';
import strings from './strings.en.json';

// What this computer's agent answers instead of the fixture state's own.
const T = vi.hoisted(() => ({ says: {} as Record<string, unknown> }));
vi.mock('@app/fixtures', async (orig) => {
  const real = await orig<typeof Fixtures>();
  return {
    ...real,
    fixtureSource: (id: string) => {
      const src = real.fixtureSource(id);
      return { ...src, useQuery: <R,>(key: string) => { const q = src.useQuery<R>(key); return q.data !== undefined && key in T.says ? { ...q, data: T.says[key] as R } : q; } };
    },
  };
});

const atlas = fixtureWorld.current;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };
const slow = { timeout: 20_000 };
const says = (key: keyof typeof restart): string => restart[key].replaceAll('{{name}}', 'atlas');

let sent: string[];
let answer: FixtureAnswer;
const open = async (path: string, state?: string): Promise<void> => {
  await renderPage(page, { path, ...(state ? { state } : {}), shell, rules: [reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answer; })] });
};
/** The line with these words and what stands behind them: Models & keys has a place for each program. */
const placeOf = async (own: string): Promise<HTMLElement> => (await screen.findByText(`${own} ${says('brings')}`, undefined, slow)).parentElement!;
const restarts = (at: HTMLElement): (string | null)[] => within(at).queryAllByRole('button', { name: /^Restart/ }).map((b) => b.textContent);
const ask = async (at: HTMLElement): Promise<HTMLElement> => {
  await userEvent.click(within(at).getByRole('button', { name: 'Restart atlas' }));
  return screen.findByRole('alertdialog', { name: 'Restart atlas?' });
};
const press = async (box: HTMLElement, name: string): Promise<void> => { await userEvent.click(within(box).getByRole('button', { name })); };
const old = (name: string) => ({ name, installed: false, install_state: 'missing_launcher', logged_in: 'unknown', enabled: false, startable: false });

beforeEach(() => {
  sent = [];
  answer = answers.ok({ status: 'success', data: {} });
  T.says = {};
});
afterEach(() => resetRestarts());

it.each([
  ['claude', `${strings['cc.agent_update']}.`],
  ['antigravity', `${strings['agy.agent_update']}.`],
])('%s, its settings open: the state says so with "Restart atlas" once, and asks first', async (section, own) => {
  T.says = { acp: { status: 'ok', report: { agents: [old('claude'), old('antigravity')] } } };
  await open(`${links.list}?section=${section}`);
  const line = await placeOf(own);
  expect(restarts(line)).toEqual(['Restart atlas']);
  await press(await ask(line), 'Not now');
  expect(sent).toEqual([]);
  expect(line).toBeVisible();
}, 60_000);

it('Advanced, the safety checker of a realm: "Restart atlas" once, and asks first', async () => {
  T.says = { version: { session_protocol_version: 3, capabilities: [] } };
  await open(links.list);
  await screen.findByRole('button', { name: strings['sec.advanced'], expanded: false }, slow);
  // A press right after the page opened can come to nothing: pressed again then.
  const line = await waitFor(async () => {
    const closed = screen.queryByRole('button', { name: strings['sec.advanced'], expanded: false });
    if (closed) await userEvent.click(closed);
    const words = screen.getByText((text) => text.includes(strings['adv.checkerOld']) && text.endsWith(says('brings')));
    expect(words).toBeVisible();
    return words.parentElement!;
  }, { ...slow, interval: 500 });
  expect(restarts(line)).toEqual(['Restart atlas']);
  await press(await ask(line), 'Not now');
  expect(sent).toEqual([]);
}, 60_000);

const create = async (): Promise<HTMLElement> => {
  await open(links.agents, 'agentCreateUnavailable');
  await screen.findByRole('button', { name: agentWords['create.open'] }, slow);
  // A press right after the page opened can come to nothing: pressed again then.
  const form = await waitFor(async () => {
    const button = screen.queryByRole('button', { name: agentWords['create.open'] });
    if (button) await userEvent.click(button);
    return screen.getByRole('dialog', { name: agentWords['create.open'] });
  }, { ...slow, interval: 500 });
  await userEvent.type(within(form).getByRole('textbox', { name: new RegExp(`^${agentWords['create.name']}`) }), 'team-notes');
  await userEvent.type(within(form).getByRole('textbox', { name: new RegExp(`^${calm.what}`) }), 'Write the notes of the week');
  await press(form, agentWords['create.submit']);
  return form;
};

it('New agent is refused: the drawer asks first, then restarts atlas once, and what was typed stays', async () => {
  const form = await create();
  const line = await placeOf(agentWords['create.unsupported']);
  expect(restarts(form)).toEqual(['Restart atlas']);
  await press(await ask(line), 'Not now');
  expect(sent).toEqual([]);
  await press(await ask(line), 'Restart');
  expect(await within(form).findByText(says('now.restarting'))).toBeVisible();
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatch(new RegExp(`/${atlas.id}/restart$`));
  expect(within(form).getByDisplayValue('team-notes')).toBeVisible();
}, 60_000);

it('New agent, the restart refused: who can restart it, or that nothing changed; "Check again" each time and no success', async () => {
  const form = await create();
  const own = agentWords['create.unsupported'];
  for (const [refusal, words] of [[answers.refused(403, 'FORBIDDEN'), says('noRight')], [answers.refused(400, 'BAD_REQUEST'), says('refused')]] as const) {
    answer = refusal;
    await press(await ask(await placeOf(own)), 'Restart');
    expect(await within(form).findByText(`${own} ${words}`)).toBeVisible();
    expect(screen.queryByText(/Restarting|has restarted/)).toBeNull();
    expect(restarts(form)).toEqual([]);
    await press(form, says('again'));
  }
  expect(sent).toHaveLength(2);
}, 60_000);
