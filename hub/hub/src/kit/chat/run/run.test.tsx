// The one line of a command, and the list of a chat's commands.
// drawn: which command stays open and what a press shows lie between two drawings of the same list, which only a drawn list has
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { StepView } from '../../agent/source';
import { findRuns, firstLine, foldText, runOf, sameSteps, tookOf, type Run, type RunGroup } from './run.pure';
import { PathText } from './LineRow';
import { RunList } from './RunList';

afterEach(cleanup);
const run = (id: string, o: Partial<Run> = {}): Run => ({ id, state: 'ok', command: `cmd ${id}`, known: true, ...o });
const group = (runs: Run[], key = 'g', title = 'Do it'): RunGroup => ({ key, title, runs });
const row = (name: RegExp) => screen.getByRole('button', { name });

describe('what a line says', () => {
  it('a command on one line from its first line that is no comment', () => {
    expect(firstLine("\n# why\nnode <<'JS'\n  const a = 1\nJS")).toBe("node <<'JS' const a = 1 JS");
    expect(firstLine('# only a comment')).toBe('# only a comment');
    expect(firstLine('')).toBe('');
  });
  it('how long it took', () => {
    expect(tookOf(12)).toEqual({ k: 'sec', n: '0.1' });
    expect(tookOf(2000)).toEqual({ k: 'sec', n: '2' });
    expect(tookOf(6240)).toEqual({ k: 'sec', n: '6.2' });
    expect(tookOf(59_700)).toEqual({ k: 'min', m: 1, n: '0' });
    expect(tookOf(74_300)).toEqual({ k: 'min', m: 1, n: '14' });
    expect(tookOf(3_660_000)).toEqual({ k: 'hour', h: 1, m: 1 });
    expect(tookOf(1900, true)).toEqual({ k: 'sec', n: '1' });
  });
  it('a step is a run only when it is a command; a shortened summary gives way to the whole command', () => {
    expect(runOf({ id: 'a', state: 'ok', verb: 'Read file', summary: '/a' })).toBeNull();
    expect(runOf({ id: 'a', state: 'ok', verb: 'Run', summary: '$ x...', cut: true })).toMatchObject({ command: 'x...', cut: true });
    expect(runOf({ id: 'a', state: 'ok', verb: 'Run', summary: '[bg] $ x...', cut: true, ran: { command: 'x y z' } })).toMatchObject({ command: 'x y z', cut: false, background: true });
  });
  it('a fold keeps the start of a command and the end of an output', () => {
    expect(foldText('1\n2\n3', 2, 99, false)).toEqual({ text: '1\n2', folded: true });
    expect(foldText('1\n2\n3', 2, 99, true)).toEqual({ text: '2\n3', folded: true });
    expect(foldText('1\n2', 2, 99, true)).toEqual({ text: '1\n2', folded: false });
  });
  it('a path gives way in its folders, never in the name of its file', () => {
    const { container } = render(<><PathText text="/a/b/c/events.jsonl:1-20" /><PathText text="onclose|flush" /></>);
    expect(container.querySelector('b')?.textContent).toBe('/events.jsonl:1-20');
    expect(container.querySelectorAll('b')).toHaveLength(1);
  });
});

it('equal steps in a row are one line; a command, a failure and another purpose are not', () => {
  const read = (id: string, o: Partial<StepView> = {}): StepView => ({ id, state: 'ok', verb: 'Read file', summary: `/a/log.txt:${id}00-${id}99`, ...o });
  expect(sameSteps([read('1'), read('2'), read('3')]).map((x) => x.all.length)).toEqual([3]);
  expect(sameSteps([read('1'), read('2', { state: 'failed' }), read('3', { ran: { purpose: 'x' } })])).toHaveLength(3);
  const cmd = (id: string): StepView => ({ id, state: 'ok', verb: 'Run', summary: '$ ls' });
  expect(sameSteps([cmd('1'), cmd('2')])).toHaveLength(2);
});

describe('the list', () => {
  it('opens with the newest open, the others closed; a press opens and closes in place', () => {
    render(<RunList groups={[group([run('1', { purpose: 'Look around', output: 'one' }), run('2', { output: 'two' })])]} />);
    expect(row(/Look around/).getAttribute('aria-expanded')).toBe('false');
    expect(row(/cmd 2/).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('figure', { name: 'Output' }).textContent).toBe('two');
    fireEvent.click(row(/Look around/));
    expect(screen.getAllByRole('figure', { name: 'Output' }).map((x) => x.textContent)).toEqual(['one', 'two']);
    fireEvent.click(row(/cmd 2/));
    expect(row(/cmd 2/).getAttribute('aria-expanded')).toBe('false');
  });
  it('the command being read stays open, with all it showed, when the next one starts', () => {
    const long = run('1', { output: Array.from({ length: 40 }, (_, i) => `l${i}`).join('\n') });
    const { rerender } = render(<RunList groups={[group([long])]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 40 lines' }));
    rerender(<RunList groups={[group([{ ...long }, run('2', { state: 'running', at: Date.now() })])]} />);
    expect(row(/cmd 1/).getAttribute('aria-expanded')).toBe('true');
    expect(row(/cmd 2/).getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByRole('figure', { name: 'Output' }).textContent?.startsWith('l0\n')).toBe(true);
  });
  it('a time known only in words is shown, and the press reaches the host\'s latest act', () => {
    const old = vi.fn(), now = vi.fn();
    const { rerender } = render(<RunList groups={[group([run('1', { time: '3 s' })])]} onShow={old} />);
    expect(row(/cmd 1/).textContent).toContain('3 s');
    rerender(<RunList groups={[group([run('1', { time: '3 s' })])]} onShow={now} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show in the chat' }));
    expect(old).not.toHaveBeenCalled();
    expect(now).toHaveBeenCalledWith('1');
  });
  it('a running command is the open one, and says where its output will be', () => {
    render(<RunList groups={[group([run('1', { state: 'running', known: false, at: Date.now() }), run('2')])]} />);
    expect(row(/cmd 1/).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByText('What it writes shows here when it ends.')).toBeTruthy();
  });
  it('an exit code is said as a fact and counts as no failure; a failure says its reason where nothing else says it', () => {
    render(<RunList groups={[group([run('1', { exit: 2, output: 'no' }), run('2', { state: 'failed', known: false, note: 'The computer did not answer.' }), run('3')])]} />);
    expect(row(/cmd 1/).textContent).toContain('Ended with code 2');
    expect(row(/cmd 1/).textContent).not.toContain('Failed');
    expect(screen.getByText('The computer did not answer.')).toBeTruthy();
  });
  it('a long output shows its end first, and all of it on a press', () => {
    render(<RunList groups={[group([run('1', { output: Array.from({ length: 40 }, (_, i) => `l${i}`).join('\n') })])]} />);
    const out = () => screen.getByRole('figure', { name: 'Output' }).textContent ?? '';
    expect(out().startsWith('l16')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Show all 40 lines' }));
    expect(out().startsWith('l0\n')).toBe(true);
  });
  it('a command of which only the start is known has no Copy and is never handed to a terminal', () => {
    const again = vi.fn();
    render(<RunList groups={[group([run('1', { cut: true })])]} onAgain={again} />);
    expect(screen.queryByRole('button', { name: 'Copy the command' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Put in your terminal' })).toBeNull();
  });
  it('stands under the requests, and is searched from nine commands on', () => {
    const many = Array.from({ length: 9 }, (_, i) => run(String(i), i === 3 ? { exit: 1, output: 'port 80 is taken' } : i === 4 ? { state: 'failed', note: 'Out of time.' } : {}));
    const { rerender } = render(<RunList groups={[group(many.slice(0, 2), 'a', 'First'), group(many.slice(2, 8), 'b', 'Second')]} />);
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getAllByRole('heading').map((x) => x.textContent)).toEqual(['First', 'Second']);
    rerender(<RunList groups={[group(many.slice(0, 2), 'a', 'First'), group(many.slice(2), 'b', 'Second')]} />);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'PORT 80' } });
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'nothing like it' } });
    expect(screen.getByText('No command has these words.')).toBeTruthy();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /^Failed/, pressed: false }));
    expect(screen.getByRole('listitem').textContent).toContain('cmd 4');
  });
  it('shows a command in the chat by its step', () => {
    const show = vi.fn();
    render(<RunList groups={[group([run('step-7')])]} onShow={show} />);
    fireEvent.click(screen.getByRole('button', { name: 'Show in the chat' }));
    expect(show).toHaveBeenCalledWith('step-7');
  });
  it('findRuns drops a request with nothing found', () => {
    expect(findRuns([group([run('1')], 'a'), group([run('2')], 'b')], 'cmd 2', false).map((g) => g.key)).toEqual(['b']);
  });
});
