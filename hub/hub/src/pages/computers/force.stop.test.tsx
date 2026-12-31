// A computer that does not shut down in time: the API then names a forced stop, so the page offers one, and only then. It asks
// first, frees the unanswered Stop it follows, and is sent once.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { answers, computerLifecycleRoute, containersRoute, reply, resetSettling, type FixtureRule } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import { canForceStop } from './logic';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 15_000 };
const FORCE = strings['menu.force-stop'];
const atlas = computers.find((c) => c.name === 'atlas')!;
let sent: string[] = [];
let shown = 'running';
const rules = (status: number, code: string): FixtureRule[] => [
  reply(computerLifecycleRoute, (r) => {
    const op = r.path.split('/').at(-1) ?? '';
    sent.push(op);
    if (op !== 'force-stop') return answers.refused(status, code);
    shown = 'stopped';
    return answers.ok({ data: {} });
  }),
  reply(containersRoute, () => answers.ok({ data: { computers: computers.map((c) => (c.id === atlas.id ? { ...c, status: shown } : c)) } }), { when: (r) => r.query.include_expired !== 'true' }),
];
beforeEach(() => { sent = []; shown = 'running'; resetSettling(); });
afterEach(() => resetSettling());

const pressStop = async () => {
  await userEvent.click((await screen.findAllByRole('button', { name: strings['menu.actions'].replace('{{name}}', 'atlas') }, WAIT))[0]!);
  expect(screen.queryByRole('menuitem', { name: FORCE })).toBeNull();
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.stop'] }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['menu.stop'] }));
};

describe('Force stop', () => {
  it.each([
    ['never answered for certain', 502, 'COMPUTER_HOST_COMMAND_FAILED'],
    ['refused', 409, 'COMPUTER_OPERATION_IN_PROGRESS'],
  ] as const)('stands beside a Stop that was %s, asks first and is sent once', async (_, status, code) => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1', rules: rules(status, code) });
    await pressStop();
    await userEvent.click(await screen.findByRole('button', { name: FORCE }, WAIT));
    const asks = await screen.findByRole('alertdialog');
    expect(asks).toHaveTextContent(strings['confirm.force-stop.body']);
    expect(sent).toEqual(['stop']);
    await userEvent.click(within(asks).getByRole('button', { name: FORCE }));
    await waitFor(() => expect(sent).toEqual(['stop', 'force-stop']), WAIT);
    await waitFor(() => expect(screen.queryByRole('button', { name: FORCE })).toBeNull(), WAIT);
    await screen.findAllByText('Stopped', undefined, WAIT);
  }, 40_000);

  it('is never offered without such a try, on a computer that is off, or without the right to stop', () => {
    const c = { status: 'running' };
    expect(canForceStop(c, 'all', undefined)).toBe(false);
    expect(canForceStop(c, 'all', 'start')).toBe(false);
    expect(canForceStop(c, 'all', 'stop')).toBe(true);
    expect(canForceStop(c, 'all', 'restart')).toBe(true);
    expect(canForceStop({ status: 'stopped' }, 'all', 'stop')).toBe(false);
    expect(canForceStop({ status: 'running', server_expired: true }, 'all', 'stop')).toBe(false);
    expect(canForceStop(c, new Set<string>(), 'stop')).toBe(false);
  });
});
