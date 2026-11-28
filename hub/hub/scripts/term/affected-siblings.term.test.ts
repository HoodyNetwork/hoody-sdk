// --affected / --changed (goldens.ts affectedPages): a page is re-run when a `.term` sibling appears beside a base file
// its last run loaded (the resolver now loads the sibling instead, though no recorded file changed), and a private
// CSS module is no global input (only the pages that import it re-run).
import { afterAll, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { globalInputFiles, isGlobalStylesheet, recordedClosure, runChanges, siblingsAdded } from './goldens';
import { HUB, existingSibling } from './resolve';
import { pageScopeOf } from './page-scope';

const root = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'affected-siblings-'));
afterAll(() => { fs.rmSync(root, { recursive: true, force: true }); });

test('a sibling added beside a loaded base file is named; a loaded or absent one is not', () => {
  fs.mkdirSync(path.join(root, 'src/pages/notes/parts'), { recursive: true });
  const base = 'src/pages/notes/parts/Row.tsx';
  fs.writeFileSync(path.join(root, base), 'export const Row = 1;');
  const rec = [base, 'src/pages/notes/view.tsx', 'scripts/term/loader.ts'];
  expect(siblingsAdded(rec, root)).toEqual([]);
  fs.writeFileSync(path.join(root, 'src/pages/notes/parts/Row.term.tsx'), 'export const Row = 2;');
  expect(siblingsAdded(rec, root)).toEqual(['src/pages/notes/parts/Row.term.tsx']);
  // A .term.ts sibling of a .ts base is found too.
  fs.writeFileSync(path.join(root, 'src/pages/notes/keys.ts'), '');
  fs.writeFileSync(path.join(root, 'src/pages/notes/keys.term.ts'), '');
  expect(siblingsAdded(['src/pages/notes/keys.ts'], root)).toEqual(['src/pages/notes/keys.term.ts']);
  // Already loaded at the last run (its hash is recorded): not "added".
  expect(siblingsAdded([base, 'src/pages/notes/parts/Row.term.tsx'], root)).toEqual([]);
});

test('a .term.tsx added beside a loaded .term.ts wins the resolver, so both entry points select the page', () => {
  const dir = path.join(root, 'src/pages/files/parts');
  fs.mkdirSync(dir, { recursive: true });
  const ts = 'src/pages/files/parts/Cell.term.ts';
  fs.writeFileSync(path.join(root, 'src/pages/files/parts/Cell.tsx'), 'export const C = 0;');
  fs.writeFileSync(path.join(root, ts), 'export const C = 1;');
  const files = { [ts]: Bun.hash(fs.readFileSync(path.join(root, ts))).toString(36), 'src/pages/files/view.tsx': 'missing' };
  expect(runChanges(files, root)).toEqual([]);
  expect(recordedClosure(files, root)).not.toContain('src/pages/files/parts/Cell.term.tsx');
  fs.writeFileSync(path.join(root, 'src/pages/files/parts/Cell.term.tsx'), 'export const C = 2;');
  // --affected (affectedPages -> runChanges) and --page (pageClosure -> recordedClosure) both see it.
  expect(runChanges(files, root)).toEqual(['src/pages/files/parts/Cell.term.tsx (added)']);
  expect(recordedClosure(files, root)).toContain('src/pages/files/parts/Cell.term.tsx');
  // A .term.ts appearing beside a loaded .term.tsx ranks below it: nothing changes.
  const tsx = { 'src/pages/files/parts/Cell.term.tsx': Bun.hash(fs.readFileSync(path.join(root, 'src/pages/files/parts/Cell.term.tsx'))).toString(36) };
  expect(runChanges(tsx, root)).toEqual([]);
});

// siblingsAdded once kept its own copy of the extension order and asked only whether the path existed, and stopped at
// the recorded file before looking at the disk.
test('the winning sibling is the resolver\'s: a directory at the preferred path hides nothing, and a deleted .term.tsx gives way to its .term.ts', () => {
  const dir = path.join(root, 'src/kit/widgets');
  fs.mkdirSync(dir, { recursive: true });
  const hash = (f: string): string => Bun.hash(fs.readFileSync(path.join(root, f))).toString(36);
  // A directory named Dial.term.tsx beside a real Dial.term.ts: the resolver loads the file (existingSibling).
  fs.writeFileSync(path.join(dir, 'Dial.tsx'), 'export const D = 0;');
  fs.writeFileSync(path.join(dir, 'Dial.term.ts'), 'export const D = 1;');
  fs.mkdirSync(path.join(dir, 'Dial.term.tsx'));
  expect(existingSibling(path.join(dir, 'Dial'))).toBe(path.join(dir, 'Dial.term.ts'));
  expect(siblingsAdded(['src/kit/widgets/Dial.tsx'], root)).toEqual(['src/kit/widgets/Dial.term.ts']);
  expect(siblingsAdded(['src/kit/widgets/Dial.term.ts'], root)).toEqual([]);
  // A recorded shared Knob.term.tsx is deleted; Knob.term.ts remains and is what the resolver loads now.
  fs.writeFileSync(path.join(dir, 'Knob.tsx'), 'export const K = 0;');
  fs.writeFileSync(path.join(dir, 'Knob.term.tsx'), 'export const K = 2;');
  fs.writeFileSync(path.join(dir, 'Knob.term.ts'), 'export const K = 1;');
  const files = { 'src/kit/widgets/Knob.term.tsx': hash('src/kit/widgets/Knob.term.tsx'), 'src/pages/files/view.tsx': 'missing' };
  expect(runChanges(files, root)).toEqual([]);
  fs.unlinkSync(path.join(dir, 'Knob.term.tsx'));
  expect(runChanges(files, root)).toEqual(['src/kit/widgets/Knob.term.tsx', 'src/kit/widgets/Knob.term.ts (added)']);
  const closure = recordedClosure(files, root);
  expect(closure).toContain('src/kit/widgets/Knob.term.ts');
  // check --page: the surviving implementation is a typecheck root, the deleted file is not.
  const roots = pageScopeOf(root, 'files', closure).roots;
  expect(roots).toContain('src/kit/widgets/Knob.term.ts');
  expect(roots).not.toContain('src/kit/widgets/Knob.term.tsx');
});

test('a private CSS module is not a global input; the list names only global stylesheets', () => {
  const priv = 'src/kit/controls/Link.module.css';
  expect(isGlobalStylesheet(path.join(HUB, priv))).toBe(false);
  const keys = Object.keys(globalInputFiles());
  expect(keys).not.toContain(priv);
  for (const k of keys) if (/\.module\.(css|scss)$/.test(k)) expect(isGlobalStylesheet(path.join(HUB, k)), k).toBe(true);
});
