// Vitest: in a list of computers each one can be started, stopped and restarted. What stands there goes by its state and by what the
// person may do; the row itself still picks the computer; and a press that did not work says why at the computer.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LIFECYCLE, noteSending, type ComputerShownState } from '@core';
import { ShellDataProvider } from '../../shell/context';
import { quick } from '../quick/ask';
import { ComputerPower } from './ComputerPower';
import line from './OneLine.module.css';
import { Pick } from './Pick';
import strings from './strings.en.json';
import { useComputerPower } from './useComputerPower';
import { useStateBits } from './useStateBits';

const may = vi.hoisted(() => ({ not: '' }));
vi.mock('@core', async (load) => ({ ...(await load<object>()), useCan: (cap: string) => cap !== may.not }));

const ROWS: { id: string; name: string; shown: ComputerShownState }[] = [
  { id: 'a', name: 'atlas', shown: 'running' },
  { id: 'c', name: 'cedar', shown: 'stopped' },
  { id: 'g', name: 'granite', shown: 'paused' },
  { id: 'e', name: 'ember', shown: 'failed' },
  { id: 'x', name: 'exile', shown: 'expired' },
];
const asked = () => quick.todo().map((x) => [x.act, ...x.ids, x.alone ? 'alone' : '']);
const onChange = vi.fn();

/** As the bar makes its rows (shell/bar/ComputerPart). */
function List() {
  const power = useComputerPower();
  const bitsOf = useStateBits();
  return <Pick label="Where" value={undefined} onChange={onChange} rows={ROWS.map(({ id, name, shown }) => {
    const way = power.way(id, shown);
    return { id, name, bits: bitsOf(id, shown), flat: true, acts: <ComputerPower id={id} name={name} shown={shown} />, busy: !!power.going(id, shown), more: <p>Now</p>, ...(way ? { way } : {}) };
  })} />;
}

/** The list open, with the pointer on this computer: its row, and its half. */
async function at(name: string, silent: readonly string[] = []) {
  render(<ShellDataProvider value={{ realms: [], realmId: 'all', computers: [] }} silent={silent}><List /></ShellDataProvider>);
  await userEvent.click(screen.getByRole('button', { name: /Where$/ }));
  const row = await screen.findByRole('option', { name: new RegExp(name) });
  // Straight down on to it: a move that goes sideways waits a moment before it counts.
  await userEvent.pointer({ target: row, coords: { clientX: 5, clientY: 50 } });
  const half = screen.getByRole('complementary');
  expect(half).toHaveTextContent(name);
  return { row, half, buttons: () => within(half).queryAllByRole('button').map((b) => b.textContent).filter((w) => Object.values(strings).includes(w ?? '')) };
}
beforeEach(() => { quick.hosted(); may.not = ''; onChange.mockReset(); });
afterEach(() => act(() => quick.clear()));

it.each([
  ['atlas', ['Restart', 'Stop']],
  ['cedar', ['Start']],
  ['granite', ['Resume']],
  ['ember', ['Restart']],
  ['exile', []],
])('%s offers %j', async (name, buttons) => {
  expect((await at(name)).buttons()).toEqual(buttons);
});

it('one that runs and gives no answer says so, and can still be restarted and stopped', async () => {
  const { row, buttons } = await at('atlas', ['a']);
  expect(within(row).getByText('No answer')).not.toHaveClass(line.srOnly!);
  expect(row).not.toHaveTextContent('Running');
  expect(buttons()).toEqual(['Restart', 'Stop']);
});

it('the tip over the dot names the computer, also while it changes', async () => {
  const { row } = await at('atlas');
  expect(row.querySelector('[data-tip="Computer is running"]')).not.toBeNull();
  let answered = () => {};
  act(() => { answered = noteSending('a', LIFECYCLE, 'stop'); });
  expect(row.querySelector('[data-tip="Computer is stopping"]')).not.toBeNull();
  act(() => answered());
});

it('leaves out what the person may not do', async () => {
  may.not = 'computers.actions.stop';
  expect((await at('atlas')).buttons()).toEqual(['Restart']);
});

it('a press asks for that computer and leaves the list open', async () => {
  const { half } = await at('atlas');
  await userEvent.click(within(half).getByRole('button', { name: 'Stop' }));
  expect(asked()).toEqual([['stop', 'a', 'alone']]);
  expect(screen.getByRole('listbox')).toBeInTheDocument();
});

it('Start at the end of a row starts it, and the row beside it still picks it', async () => {
  const { row } = await at('cedar');
  await userEvent.click(within(row).getByText('Start'));
  expect(asked()).toEqual([['start', 'c', '']]);
  expect(onChange).not.toHaveBeenCalled();
  await userEvent.click(within(row).getByText('cedar'));
  expect(onChange).toHaveBeenCalledWith('c');
});

it('a paused one is resumed, in its row and while it goes on', async () => {
  const { row, half } = await at('granite');
  await userEvent.click(within(half).getByRole('button', { name: 'Resume' }));
  expect(asked()).toEqual([['start', 'g', '']]);
  expect(row).toHaveTextContent('Resume');
  act(() => { noteSending('g', LIFECYCLE, 'resume'); });
  expect(within(half).getByRole('status')).toHaveTextContent('Resuming');
});

it('pressed twice before the host is there, it is asked once', () => {
  act(() => { quick.one('start', 'c'); quick.one('resume', 'c'); quick.one('stop', 'a'); quick.one('stop', 'a'); });
  expect(asked()).toEqual([['start', 'c', ''], ['stop', 'a', 'alone']]);
});

it('while a change is under way the word for it stands there, and no button', async () => {
  const { row, half, buttons } = await at('atlas');
  let answered = () => {};
  act(() => { answered = noteSending('a', LIFECYCLE, 'stop'); });
  expect(within(half).getByRole('status')).toHaveTextContent('Stopping');
  expect(row).toHaveTextContent('Stopping');
  expect(buttons()).toEqual([]);
  act(() => answered());
  expect(buttons()).toEqual(['Restart', 'Stop']);
});

it('why it did not work is said at the computer, until the next press', async () => {
  const { half } = await at('atlas');
  act(() => { expect(quick.fail('a', 'The server is busy.')).toBe(true); });
  expect(within(half).getByRole('alert')).toHaveTextContent('The server is busy.');
  await userEvent.click(within(half).getByRole('button', { name: 'Restart' }));
  expect(within(half).queryByRole('alert')).toBeNull();
  // No list shows this one: it needs a message.
  expect(quick.fail('c', 'The server is busy.')).toBe(false);
});
