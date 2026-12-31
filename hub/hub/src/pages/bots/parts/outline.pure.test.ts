import { describe, expect, it } from 'vitest';
import type { LogRow } from '../data';
import { outlineOf, resultsOf } from './outline.pure';

const row = (seq: number, kind: LogRow['kind'], text: string, more: Partial<LogRow> = {}): LogRow =>
  ({ seq, kind, text, at: `2026-12-29T10:0${seq}:00Z`, raw: null, delegateTitle: null, sender: null, ...more });
const same = (x: string) => x;
const IDLE = { open: null, queued: null };

const rows = [
  row(1, 'bot', 'Hello.'),
  row(2, 'user', 'Why is the build red since this morning?'),
  row(3, 'bot', 'I am looking.'),
  row(4, 'report', 'Task done'),
  row(5, 'bot', 'A type error in cache.ts.'),
  row(6, 'user', 'Fix it.'),
  row(7, 'error', 'The model did not answer.'),
  row(8, 'user', 'Again.'),
];

describe('outlineOf', () => {
  it('names each message of the person with where it stands', () => {
    expect(outlineOf(rows, { open: 'running', queued: null }, same).map((x) => [x.key, x.state])).toEqual([['2', 'done'], ['6', 'failed'], ['8', 'running']]);
  });
  it('says how the answer starts only beside a short message', () => {
    const items = outlineOf([row(1, 'user', 'Yes.'), row(2, 'bot', 'Done, **deployed**.'), row(3, 'user', 'Why is the build red since this morning?'), row(4, 'bot', 'A type error.')], IDLE, same);
    expect(items.map((x) => x.answer)).toEqual(['Done, deployed.', '']);
  });
  it('leaves a message of another Bot out, and names a message of files by them', () => {
    const peer = row(1, 'user', 'From a Bot', { peer: {} as NonNullable<LogRow['peer']> });
    const files = row(2, 'user', '', { files: [{ name: 'log.txt' }] as unknown as NonNullable<LogRow['files']> });
    expect(outlineOf([peer, files], IDLE, same).map((x) => x.text)).toEqual(['log.txt']);
  });
  it('says that an answer was stopped, without the line the agent closes it with', () => {
    const of = (said: string) => outlineOf([row(1, 'user', 'Count.'), row(2, 'bot', said)], IDLE, same).map((x) => [x.answer, x.state]);
    // Right under the words: in one paragraph with them it would be quoted.
    expect(of('One, two\n[response interrupted: cancelled by the user]')).toEqual([['One, two', 'stopped']]);
    expect(of('[response interrupted: cancelled by the user]')).toEqual([['', 'stopped']]);
    expect(of('One, two')).toEqual([['One, two', 'done']]);
  });
  it('says that the newest one waits its turn', () => {
    expect(outlineOf(rows, { open: 'running', queued: 8 }, same).at(-1)?.state).toBe('queued');
  });
});

describe('resultsOf', () => {
  it('keeps each message and its last answer, or what ended it', () => {
    expect(resultsOf(rows).map((r) => r.seq)).toEqual([2, 5, 6, 7, 8]);
  });
});
