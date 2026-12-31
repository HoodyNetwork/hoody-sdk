// Vitest: the computer list says "Needs attention" only over what failed or isn't known; stopped, paused and starting computers
// stand above it with the others. The field reads its value and its label as separate words.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { LIFECYCLE, noteSending } from '@core';
import { quick } from '../quick/ask';
import { ComputerPick, type PickComputer } from './ComputerPick';
import strings from './strings.en.json';

const ROWS: PickComputer[] = [
  { id: 'e', name: 'ember', running: false, state: 'Failed', stateKind: 'attention', shown: 'failed' },
  { id: 'c', name: 'cedar', running: false, state: 'Stopped', stateKind: 'stopped', shown: 'stopped' },
  { id: 'a', name: 'atlas', running: true, state: 'Running', stateKind: 'running', shown: 'running' },
];

it('puts "Needs attention" over the failed one alone, below the stopped one', async () => {
  render(<ComputerPick label="Right pane" computers={ROWS} value="a" onChange={vi.fn()} />);
  await userEvent.click(screen.getByRole('button', { name: /^atlas.* Right pane$/ }));
  const said = (await screen.findByRole('dialog')).textContent ?? '';
  const at = ['cedar', strings['computer.attention'], 'ember'].map((w) => said.indexOf(w));
  expect(at.every((x) => x >= 0), said).toBe(true);
  expect(at).toEqual([...at].sort((x, y) => x - y));
  expect(said).not.toContain('Not running');
});

it('starts and stops the computer itself, also where the row is a handle of it, and says what goes on', async () => {
  quick.hosted();
  const rows: PickComputer[] = [
    { id: 'atlas.0a', computer: 'a1', name: 'atlas', running: true, shown: 'running', place: 'Singapore' },
    { id: 'cedar.0c', computer: 'c1', name: 'cedar', running: false, state: 'Stopped', shown: 'stopped', disabledReason: 'Stopped' },
    { id: 'dune.0d', computer: 'd1', name: 'dune', running: false, state: 'Stopped', shown: 'stopped', disabledReason: 'Takes no scripts' },
  ];
  const onChange = vi.fn();
  render(<ComputerPick label="Right pane" computers={rows} value="atlas.0a" onChange={onChange} />);
  await userEvent.click(screen.getByRole('button', { name: /Right pane$/ }));
  const atlas = await screen.findByRole('option', { name: /atlas/ });
  expect(atlas.querySelector('[data-one-line]')).toHaveTextContent('Singapore');
  // One that is off for another reason is not started from its row.
  expect(within(screen.getByRole('option', { name: /dune/ })).queryByText(strings['power.start'])).toBeNull();
  await userEvent.click(within(screen.getByRole('option', { name: /cedar/ })).getByText(strings['power.start']));
  expect(quick.todo().map((x) => [x.act, ...x.ids])).toEqual([['start', 'c1']]);
  expect(onChange).not.toHaveBeenCalled();
  let answered = () => {};
  act(() => { answered = noteSending('a1', LIFECYCLE, 'restart'); });
  expect(atlas).toHaveTextContent(strings['power.restart.now']);
  expect(atlas).not.toHaveTextContent('Running');
  act(() => { answered(); quick.clear(); });
});

it('keeps a space between the empty field and its label', () => {
  render(<ComputerPick label="Right pane" computers={ROWS} value={undefined} onChange={vi.fn()} />);
  expect(screen.getByRole('button').textContent).toBe(`${strings['computer.pick']} Right pane`);
});
