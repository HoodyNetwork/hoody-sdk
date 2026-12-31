// One file's diff as numbered lines, and the two reads as one list of files: nothing lost, nothing twice.
import { describe, expect, it } from 'vitest';
import { STAGED_DIFF, UNSTAGED_DIFF } from '../fixtures';
import type { FileDiff } from '../logic';
import { filesOf, nameAndPlace, piecesOf } from './patch.pure';

const diff = (over: Partial<FileDiff> & { path: string }): FileDiff => ({ from: null, kind: 'M', added: 1, removed: 1, binary: false, text: '', ...over }) as FileDiff;

describe('piecesOf', () => {
  it('numbers kept and added lines as in the new file, removed ones as in the old', () => {
    const [piece, ...more] = piecesOf(UNSTAGED_DIFF.split('\ndiff --git')[0]!);
    expect(more).toEqual([]);
    expect(piece!.from).toBe(1);
    expect(piece!.lines.map((l) => [l.n, l.t])).toEqual([[1, '='], [2, '-'], [2, '+'], [3, '+'], [4, '=']]);
    expect(piece!.lines[1]!.text).toBe('start(8080);');
  });
  it('a deleted file counts by its old lines; the words behind the second @@ are kept', () => {
    const [piece] = piecesOf('--- a/x\n+++ /dev/null\n@@ -7,2 +0,0 @@ function stop() {\n-one\n-two');
    expect([piece!.from, piece!.within]).toEqual([7, 'function stop() {']);
    expect(piece!.lines.map((l) => l.n)).toEqual([7, 8]);
  });
  it('each @@ starts a piece of its own, with its own numbers', () => {
    const pieces = piecesOf('@@ -1 +1 @@\n-a\n+b\n@@ -20,2 +20,2 @@\n c\n-d\n+e');
    expect(pieces.map((p) => p.lines.map((l) => l.n))).toEqual([[1, 1], [20, 21, 21]]);
  });
  it('git’s remark on a missing last line break is no line', () => {
    const [piece] = piecesOf('@@ -1 +1 @@\n-a\n\\ No newline at end of file\n+b\n\\ No newline at end of file');
    expect(piece!.lines.map((l) => l.text)).toEqual(['a', 'b']);
  });
  it('a merge conflict has one column of signs for each side', () => {
    const [piece] = piecesOf('@@@ -1 -1 +1,3 @@@\n++<<<<<<< HEAD\n +ours\n- theirs');
    expect(piece!.lines).toEqual([{ n: 1, text: '<<<<<<< HEAD', t: '+' }, { n: 2, text: 'ours', t: '+' }, { n: null, text: 'theirs', t: '-' }]);
  });
  it('a binary file has no pieces', () => {
    expect(piecesOf(STAGED_DIFF.slice(STAGED_DIFF.indexOf('diff --git a/assets')))).toEqual([]);
  });
});

describe('filesOf', () => {
  it('a file staged and changed again stands there once, with both parts and their lines added up', () => {
    const files = filesOf([diff({ path: 'a.ts', added: 2, removed: 0 })], [diff({ path: 'a.ts', added: 1, removed: 3 })]);
    expect(files).toHaveLength(1);
    expect([files[0]!.added, files[0]!.removed]).toEqual([3, 3]);
    expect(files[0]!.staged).not.toBeNull();
    expect(files[0]!.open).not.toBeNull();
  });
  it('a new file changed after it was staged is still an added one; deleted after that it is deleted', () => {
    expect(filesOf([diff({ path: 'a.ts' })], [diff({ path: 'a.ts', kind: 'A' })])[0]!.kind).toBe('A');
    expect(filesOf([diff({ path: 'a.ts', kind: 'D' })], [diff({ path: 'a.ts', kind: 'M' })])[0]!.kind).toBe('D');
  });
  it('conflicts come first, then the paths in order', () => {
    const files = filesOf([diff({ path: 'z.ts', kind: 'U' }), diff({ path: 'b.ts' })], [diff({ path: 'a.ts' })]);
    expect(files.map((f) => f.path)).toEqual(['z.ts', 'a.ts', 'b.ts']);
  });
});

it('nameAndPlace: the name and its folder; at the top there is none', () => {
  expect(nameAndPlace('src/lib/app.ts')).toEqual({ name: 'app.ts', place: 'src/lib' });
  expect(nameAndPlace('README.md')).toEqual({ name: 'README.md', place: '' });
});
