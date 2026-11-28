// goldens-identity.ts runs both sides through runGoldenPages: every page child is the strict run the CLI accepts. The
// old caller asked `strict: false`, which became `--no-strict`, which the child refuses with exit 2 (no frame drawn).
import { expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { pageRunCommand } from './goldens';
import { identityVerdict } from './identity-verdict';

test('a page child is never asked for --no-strict', () => {
  for (const o of [{}, { update: true }, { framesOut: '/x/ref' }, { strict: false } as never]) {
    const cmd = pageRunCommand('notes', o);
    expect(cmd).not.toContain('--no-strict');
    expect(cmd.slice(cmd.indexOf('--page'), cmd.indexOf('--page') + 2)).toEqual(['--page', 'notes']);
  }
  expect(pageRunCommand('notes', { framesOut: '/x/cand' }).slice(-2)).toEqual(['--frames-out', '/x/cand']);
});

test('the identity checker passes no strict option to either run', () => {
  const src = fs.readFileSync(path.join(import.meta.dir, 'goldens-identity.ts'), 'utf8');
  expect(src).not.toMatch(/strict\s*:/);
});

// identity-verdict.ts, the checker's verdict, on hand-made runs (no page is drawn here).

// One frame file per case here (`<case>@120x40.txt` or `<case>.txt`, as each test names them): `files` is what the run
// had to judge (PageResult.frameFiles), by default exactly the frames the side holds for the page.
const res = (page: string, cases: string[], crashes: Record<string, string> = {}, more: { frameFiles?: string[]; unstored?: Record<string, string>; skipped?: Record<string, string> } = {}) => ({ page, cases, crashes, ...more }) as never;
const side = (results: unknown[], frames: string[], died: { file: string }[] = []) => ({
  run: { results: (results as Array<{ page: string; frameFiles?: string[] }>).map((r) => ({ ...r, frameFiles: r.frameFiles ?? frames.filter((f) => f.startsWith(`${r.page}/`)).map((f) => f.slice(r.page.length + 1)) })) as never, died: died as never },
  frames,
});
const same = () => 'frame';

test('identical runs that drew every page pass', () => {
  const v = identityVerdict(['notes'], side([res('notes', ['a', 'b'])], ['notes/a@120x40.txt', 'notes/b@120x40.txt']), side([res('notes', ['a', 'b'])], ['notes/a@120x40.txt', 'notes/b@120x40.txt']), same);
  expect(v.ok).toBe(true);
});

test('the same case crashing on both sides fails, though both trees omit it alike', () => {
  const crash = { b: 'threw: boom' };
  const v = identityVerdict(['notes'], side([res('notes', ['a', 'b'], crash)], ['notes/a@120x40.txt']), side([res('notes', ['a', 'b'], crash)], ['notes/a@120x40.txt']), same);
  expect(v.ok).toBe(false);
  expect(v.lines.some((l) => l.startsWith('crashed: reference: notes case "b"'))).toBe(true);
});

test('a selected page with no result or no frame on one side fails; different text fails', () => {
  expect(identityVerdict(['notes', 'keys'], side([res('notes', ['a'])], ['notes/a.txt']), side([res('notes', ['a'])], ['notes/a.txt']), same).ok).toBe(false);
  expect(identityVerdict(['notes'], side([res('notes', ['a'])], ['notes/a.txt']), side([res('notes', ['a'])], []), same).ok).toBe(false);
  expect(identityVerdict(['notes'], side([res('notes', ['a'])], ['notes/a.txt']), side([res('notes', ['a'])], ['notes/a.txt']), (s) => s).ok).toBe(false);
  expect(identityVerdict(['notes'], side([res('notes', ['a'])], ['notes/a.txt'], [{ file: 'src/pages/notes' }]), side([res('notes', ['a'])], ['notes/a.txt']), same).ok).toBe(false);
});

// Both runs leaving out the SAME frame once compared equal: the verdict asked for one frame per page and compared the
// scheduled case names, which a run reports whether or not it drew them.
test('both runs missing the same required frame fail (its wait text never came); a reveal frame may be absent on both', () => {
  const frames = ['notes/a.120x40.txt'];
  const judged = ['a.120x40.txt', 'b.120x40.txt'];
  const miss = (unstored: Record<string, string>) => side([res('notes', ['a', 'b'], {}, { frameFiles: judged, unstored })], frames);
  const v = identityVerdict(['notes'], miss({ 'b.120x40.txt': 'wait-text' }), miss({ 'b.120x40.txt': 'wait-text' }), same);
  expect(v.ok).toBe(false);
  expect(v.lines).toContain('not covered: reference: notes/b.120x40.txt was not drawn (wait-text)');
  expect(v.lines).toContain('not covered: candidate: notes/b.120x40.txt was not drawn (wait-text)');
  // No reason at all (a frame silently not written), or a frame that showed a secret: not covered either.
  expect(identityVerdict(['notes'], miss({}), miss({}), same).ok).toBe(false);
  expect(identityVerdict(['notes'], miss({ 'b.120x40.txt': 'secret' }), miss({ 'b.120x40.txt': 'secret' }), same).ok).toBe(false);
  // The one omission a clean run has: a reveal case, never on disk on either side.
  expect(identityVerdict(['notes'], miss({ 'b.120x40.txt': 'reveal' }), miss({ 'b.120x40.txt': 'reveal' }), same).ok).toBe(true);
  // A result that names no frame list (an older child) covers nothing.
  const old = { run: { results: [{ page: 'notes', cases: ['a'], crashes: {} }] as never, died: [] as never }, frames };
  expect(identityVerdict(['notes'], old, old, same).ok).toBe(false);
});

test('skipped shots must agree on both sides, and a shot skipped because its replay threw is not covered', () => {
  const frames = ['notes/a.120x40.txt'];
  const s = (skipped: Record<string, string>) => side([res('notes', ['a', 'shot-x'], {}, { skipped })], frames);
  const cannot = { 'shot-x': '120x40: no node for hover' };
  expect(identityVerdict(['notes'], s(cannot), s(cannot), same).ok).toBe(true);
  expect(identityVerdict(['notes'], s(cannot), s({}), same).ok).toBe(false);
  expect(identityVerdict(['notes'], s(cannot), s({ 'shot-x': '80x24: no node for hover' }), same).ok).toBe(false);
  const threw = { 'shot-x': '120x40: replay threw: boom' };
  expect(identityVerdict(['notes'], s(threw), s(threw), same).ok).toBe(false);
});
