// Scripts of a computer whose Scripts program is too old: the list, one script and its tabs offer the restart of that computer.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, chooseComputer, computerHandle, computerLifecycleRoute, reply, resetRestarts, type FixtureAnswer } from '@core';
import { interpolate, type ShellData } from '@kit';
import restart from '@kit/states/RestartComputer.strings.en.json';
import { afterEach, beforeEach, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

// The only computer of the fixture state oldKit. The page shows the top bar's computer, so it is chosen there too.
const borealis = { id: 'c0a7150000000000000000b2', name: 'borealis' };
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ ...borealis, running: true }] };
const slow = { timeout: 15_000 };
const says = (key: keyof typeof restart): string => restart[key].replaceAll('{{name}}', borealis.name);

let sent: string[];
let answer: FixtureAnswer;
const open = async (path: string): Promise<void> => {
  await renderPage(page, { state: 'oldKit', path, shell, rules: [reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answer; })] });
  act(() => { chooseComputer({ id: borealis.id, project_id: 'b'.repeat(24), server_name: 'fra-7' }); });
};
const script = (tab: string): string => `/scripts?sel=${computerHandle(borealis)}~weather.ts&tab=${tab}`;
/** The list's line names its computer: no group header stands above it. */
const inList = `${borealis.name}: ${strings['group.problem.old']}`;
/** The line with these words and what stands behind them: one script has more than one such place on the screen. */
const placeOf = async (own: string): Promise<HTMLElement> => (await screen.findByText(`${own} ${says('brings')}`, undefined, slow)).parentElement!;
const restarts = (at: HTMLElement): (string | null)[] => within(at).queryAllByRole('button', { name: /^Restart/ }).map((b) => b.textContent);
const ask = async (at: HTMLElement): Promise<HTMLElement> => {
  await userEvent.click(within(at).getByRole('button', { name: 'Restart borealis' }));
  return screen.findByRole('alertdialog', { name: 'Restart borealis?' });
};
const press = async (box: HTMLElement, name: string): Promise<void> => { await userEvent.click(within(box).getByRole('button', { name })); };

beforeEach(() => {
  sent = [];
  answer = answers.ok({ status: 'success', data: {} });
});
afterEach(() => resetRestarts());

it('the list: "Not now" sends nothing, "Restart" restarts borealis once', async () => {
  await open('/scripts');
  const line = await placeOf(inList);
  expect(restarts(document.body)).toEqual(['Restart borealis']);
  await press(await ask(line), 'Not now');
  expect(sent).toEqual([]);
  await press(await ask(line), 'Restart');
  expect(await screen.findByText(says('now.restarting'))).toBeVisible();
  await waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]).toMatch(new RegExp(`/${borealis.id}/restart$`));
}, 60_000);

it('the list, refused: who can restart it, or that nothing changed; "Check again" each time and no success', async () => {
  await open('/scripts');
  const own = inList;
  for (const [refusal, words] of [[answers.refused(403, 'FORBIDDEN'), says('noRight')], [answers.refused(400, 'BAD_REQUEST'), says('refused')]] as const) {
    answer = refusal;
    await press(await ask(await placeOf(own)), 'Restart');
    expect(await screen.findByText(`${own} ${words}`)).toBeVisible();
    expect(screen.queryByText(/Restarting|has restarted/)).toBeNull();
    expect(restarts(document.body)).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: says('again') }));
  }
  expect(sent).toHaveLength(2);
}, 60_000);

it.each([
  ['the notice above every tab', 'overview', strings['notice.old']],
  ['Overview: no call counts', 'overview', strings['overview.noUsageBody']],
  ['the same notice, above Settings', 'settings', strings['notice.old']],
])('one script, %s: "Restart borealis" once in its line, with the question', async (_place, tab, own) => {
  await open(script(tab));
  const line = await placeOf(own);
  if (own === strings['overview.noUsageBody']) expect(screen.getByText(interpolate(strings['overview.noUsage'], { computer: 'borealis' }))).toBeVisible();
  expect(restarts(line)).toEqual(['Restart borealis']);
  await press(await ask(line), 'Not now');
  expect(sent).toEqual([]);
  expect(line).toBeVisible();
}, 60_000);

it('Settings of one script: the notice and its Restart stand once, above the tabs; the tab says only what is missing there', async () => {
  await open(script('settings'));
  await placeOf(strings['notice.old']);
  // The secret values still say that they need a newer program, without the same button again.
  expect(await screen.findByText(strings['secrets.oldKitBody'], undefined, slow)).toBeVisible();
  expect(restarts(document.body)).toEqual(['Restart borealis']);
  expect(screen.queryByText(new RegExp(`^${strings['code.oldKit']}\\.`))).toBeNull();
}, 60_000);

it('Code of one script: the notice and its Restart stand once, above the tabs, and the code is there to read', async () => {
  await open(script('code'));
  await placeOf(strings['notice.old']);
  expect(await screen.findByRole('textbox', { name: strings['code.label'] }, slow)).toBeVisible();
  expect(restarts(document.body)).toEqual(['Restart borealis']);
  expect(screen.queryByText(new RegExp(`^${strings['code.oldKit']}\\.`))).toBeNull();
}, 60_000);
