// The owner, 30 December 2026: a picture went with a message, and from the press until the Bot's log had it the message stood there
// without it. A message is whole from the press on: its words and its files, the same ones until its own row names them.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { lineOf, type ActivityFacts } from './activityState';
import { LINE_NONE, drawnLine, stepLine } from './activityTiming';
import type { LogRow } from './data';
import { LogItem } from './parts/ActivityTab';
import { PASSING_NONE, passing, type PassingState } from './parts/passingRows';
import type { Leaving } from './parts/Say';
import strings from './strings.en.json';

const FILES = [{ name: 'server-ready.webp', size: 259_000, image: true as const }, { name: 'plan.md', size: 996 }];
const row = (seq: number, text: string, files?: LogRow['files']): LogRow => ({ seq, kind: 'user', text, at: '2026-12-30T10:59:00Z', raw: null, delegateTitle: null, sender: null, ...(files ? { files } : {}) });
const out = (o: Partial<Leaving> = {}): Leaving => ({ id: 7, text: 'What is in this?', files: FILES, after: 2, at: '2026-12-30T10:59:00Z', state: 'out', ...o });
const step = (was: PassingState, rows: LogRow[], leaving: Leaving[]) => passing(was, { rows, leaving, tail: null, done: false, now: '2026-12-30T10:59:01Z' });
const REFS = [{ id: 'f1', ref: 'r1', name: 'server-ready.webp', kind: 'image', state: 'bound', size: 259_000 }] as unknown as LogRow['files'];

describe('the files of a message on its way', () => {
  it('stand at it from the press on, stay when its row comes without them, and give way to the row\'s own', () => {
    const a = step(PASSING_NONE, [row(1, 'One')], [out()]);
    expect(a.markOf(a.rows.at(-1)!).files).toBe(FILES);
    const bare = [row(1, 'One'), row(3, 'What is in this?')];
    const b = step(a.next, bare, [out({ state: 'in' })]);
    expect(b.rows).toHaveLength(2);
    expect(b.markOf(b.rows[1]!)).toMatchObject({ key: 'out:7', files: FILES });
    // Also when nothing is said of the message any more.
    expect(step(b.next, bare, []).markOf(bare[1]!).files).toBe(FILES);
    const named = [bare[0]!, row(3, 'What is in this?', REFS)], c = step(b.next, named, []);
    expect(c.markOf(named[1]!)).toMatchObject({ key: 'out:7' });
    expect(c.markOf(named[1]!).files).toBeUndefined();
  });
  it('files alone, without words, are found again too', () => {
    const a = step(PASSING_NONE, [row(1, 'One')], [out({ text: '' })]);
    const b = step(a.next, [row(1, 'One'), row(3, '', REFS)], [out({ text: '', state: 'in' })]);
    expect(b.rows).toHaveLength(2);
    expect(b.markOf(b.rows[1]!).key).toBe('out:7');
  });
  it('are drawn at once, and so is that it is being sent', () => {
    render(<ul><LogItem row={row(2.1, 'What is in this?')} reading leaving={out()} sentFiles={FILES} /></ul>);
    expect(screen.getByText('server-ready.webp')).toBeTruthy();
    expect(screen.getByText('plan.md')).toBeTruthy();
    expect(screen.getByText(strings['say.sending'])).toBeTruthy();
  });
  it('words alone say it only when it lasts', () => {
    render(<ul><LogItem row={row(2.1, 'Hello')} reading leaving={out({ files: undefined })} /></ul>);
    expect(screen.queryByText(strings['say.sending'])).toBeNull();
  });
});

describe('the Bot has it', () => {
  const f: ActivityFacts = { conn: 'ok', turnRunning: true, writing: false, gate: false, stopping: false, queued: 0, tasksBusy: false };
  it('is said at once, and stays long enough to be read', () => {
    const reads = lineOf({ ...f, reading: true })!, works = lineOf(f)!;
    const a = stepLine(LINE_NONE, reads, 1000).s;
    expect(drawnLine(a, reads)?.reading).toBe(true);
    const b = stepLine(a, works, 1050).s;
    expect(drawnLine(b, works)?.reading).toBe(true);
    const c = stepLine(b, works, 60_000).s;
    expect(drawnLine(c, works)).toEqual(works);
  });
  it('gives way to the reply, a Stop and a question', () => {
    expect(lineOf({ ...f, reading: true, writing: true })?.reading).toBeUndefined();
    expect(lineOf({ ...f, reading: true, stopping: true })?.k).toBe('stopping');
    expect(lineOf({ ...f, reading: true, gate: true })?.k).toBe('waiting');
  });
});
