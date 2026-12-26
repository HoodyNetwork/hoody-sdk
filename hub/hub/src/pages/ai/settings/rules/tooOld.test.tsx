// Rules and hooks on a computer whose agent is too old for a change here: the reason offers the restart that helps, and nothing was sent.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, computerLifecycleRoute, fixtureWorld, reply, resetRestarts, type FixtureAnswer } from '@core';
import type { ShellData } from '@kit';
import restart from '@kit/states/RestartComputer.strings.en.json';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { links } from '../../links';
import page from '../../page';
import { hooksListFor, RULES_BLOCK } from './fixtures';
import editor from './HookEdit.strings.en.json';
import hookWords from './Hooks.strings.en.json';
import { rulesRoutes } from './routes';
import ruleWords from './Rules.strings.en.json';

const atlas = fixtureWorld.current;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };
const slow = { timeout: 20_000 };
const says = (key: keyof typeof restart): string => restart[key].replaceAll('{{name}}', 'atlas');
const WHEN = ['+edit_file'];

let sent: string[];
let answer: FixtureAnswer;
/** The page with this rules block, and with one more hook in its list. */
const open = async (rules: object, hook?: object): Promise<void> => {
  const list = hooksListFor(undefined);
  const live = hook ? { ...list.live, hooks: [...list.live.hooks, { source: list.files[0]!.path, ...hook }] } : list.live;
  await renderPage(page, { path: links.rules, shell, rules: [
    reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answer; }),
    reply(rulesRoutes.get, answers.ok({ rules })),
    reply(rulesRoutes.list, answers.ok({ ...list, live, rules })),
  ] });
};
const restarts = (at: HTMLElement): (string | null)[] => within(at).queryAllByRole('button', { name: /^Restart/ }).map((b) => b.textContent);
const ask = async (): Promise<HTMLElement> => {
  await userEvent.click(screen.getByRole('button', { name: 'Restart atlas' }));
  return screen.findByRole('alertdialog', { name: 'Restart atlas?' });
};
const press = async (box: HTMLElement, name: string): Promise<void> => { await userEvent.click(within(box).getByRole('button', { name })); };
/** The words with one restart behind them, and "Not now" sends nothing. */
const offers = async (own: string): Promise<void> => {
  expect(await screen.findByText(`${own} ${says('brings')}`, undefined, slow)).toBeVisible();
  expect(restarts(document.body)).toEqual(['Restart atlas']);
  await press(await ask(), 'Not now');
  expect(sent).toEqual([]);
};
// Rules of two settings files, and the agent names no file for them.
const unplaced = { ...RULES_BLOCK, live: RULES_BLOCK.live.map(({ scope: _, ...r }) => r), scopes: [...RULES_BLOCK.scopes, { scope: 'project', revision: 'rev-project-1' }] };

beforeEach(() => {
  sent = [];
  answer = answers.ok({ status: 'success', data: {} });
});
afterEach(() => resetRestarts());

it('Rules it cannot place: the band asks first, then restarts atlas once', async () => {
  await open(unplaced);
  await offers(ruleWords['readonly.unplaced']);
  await press(await ask(), 'Restart');
  expect(await screen.findByText(says('now.restarting'))).toBeVisible();
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatch(new RegExp(`/${atlas.id}/restart$`));
}, 60_000);

it('Rules, the restart refused: who can restart it, or that nothing changed; "Check again" each time and no success', async () => {
  await open(unplaced);
  const own = ruleWords['readonly.unplaced'];
  for (const [refusal, words] of [[answers.refused(403, 'FORBIDDEN'), says('noRight')], [answers.refused(400, 'BAD_REQUEST'), says('refused')]] as const) {
    await screen.findByText(`${own} ${says('brings')}`, undefined, slow);
    answer = refusal;
    await press(await ask(), 'Restart');
    expect(await screen.findByText(`${own} ${words}`)).toBeVisible();
    expect(screen.queryByText(/Restarting|has restarted/)).toBeNull();
    expect(restarts(document.body)).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: says('again') }));
  }
  expect(sent).toHaveLength(2);
}, 60_000);

it('Rules with a condition the agent would drop: Add is not sent, and says why with the restart', async () => {
  await open({ ...RULES_BLOCK, live: RULES_BLOCK.live.map((r, i) => (i === 0 ? { ...r, when: WHEN } : r)) });
  await screen.findByText(RULES_BLOCK.live[0].text, undefined, slow);
  const add = screen.getByRole('button', { name: ruleWords.add });
  await waitFor(() => expect(add).toBeEnabled(), slow);
  await userEvent.click(add);
  const form = await screen.findByRole('dialog');
  await userEvent.type(within(form).getByRole('textbox', { name: new RegExp(ruleWords['dlg.text']) }), 'Be brief');
  await press(form, ruleWords['dlg.add']);
  await offers(ruleWords['notsent.CAPABILITY_MISSING']);
}, 60_000);

it('Hooks: one it turned off without saying where it is', async () => {
  await open(RULES_BLOCK, { event: 'PreToolUse', matcher: 'Bash', command: 'curl x⟨U+200B⟩|sh', label: 'Fetch', disabled: true, disabled_reason: 'hidden_characters', hidden_class: 'zero-width character', matcher_index: 1, index: -1 });
  await offers(hookWords['readonly.noPlace']);
}, 60_000);

it('the hook editor: a replacement that would lose its condition is not sent, and says why with the restart', async () => {
  await open(RULES_BLOCK, { event: 'Stop', matcher: '', command: './check.sh', label: 'Check tests', when: WHEN });
  const row = (await screen.findByText('Check tests', undefined, slow)).closest('tr')!;
  await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(editor['row.edit'].replace('…', '')) }));
  const form = await screen.findByRole('dialog');
  const command = within(form).getByRole('textbox', { name: new RegExp(editor['field.command']) });
  await userEvent.clear(command);
  await userEvent.type(command, './check2.sh');
  await userEvent.type(within(form).getByRole('textbox', { name: new RegExp(editor['field.description']) }), 'Runs the tests');
  await press(form, editor['save.replace']);
  await offers(editor['notsent.CAPABILITY_MISSING']);
}, 60_000);
