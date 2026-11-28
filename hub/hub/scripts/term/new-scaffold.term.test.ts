// scripts/term/new.ts, driven through its exported scaffold() on a throwaway tree (terminal tests may not spawn):
//   - a fresh page component gets its three files; the sibling imports the prims by @term/prim and the scenario file
//     imports the scenario API as the page conformance scan allows (never a deep @kit/… path), judged at its real
//     page path with that scan's own rule;
//   - an existing sibling of either kind is kept untouched, while the scenario and the test are still written;
//   - --print writes nothing.
// new-page.ts prints a scaffold command that names the file relative to hub/, where new.ts resolves it.
import { afterAll, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { HUB, existingSibling } from './resolve';
import { scaffold } from './new';
// eslint-disable-next-line @typescript-eslint/no-require-imports -- the lint rule module is CommonJS
const { termImport } = require('../lint/term-imports.cjs') as { termImport: (file: string, spec: string) => { ok: boolean; messageId?: string } | null };

const top = fs.mkdtempSync(path.join(process.env.TMPDIR || os.tmpdir(), 'term-new-'));
afterAll(() => { fs.rmSync(top, { recursive: true, force: true }); });

const WEB = 'export function Zed(p: { title: string; onPick: () => void }) { void p; return null; }\n';
function page(name: string): { dir: string; web: string } {
  const dir = path.join(top, name, 'src', 'pages', 'zed', 'parts');
  fs.mkdirSync(dir, { recursive: true });
  const web = path.join(dir, 'Zed.tsx');
  fs.writeFileSync(web, WEB);
  return { dir, web };
}
const run = (args: string[]): { code: number; out: string[] } => {
  const out: string[] = [];
  const code = scaffold(args, (s) => out.push(s), (s) => out.push(s));
  return { code, out };
};
const importsOf = (src: string): string[] => [...src.matchAll(/^import [^;]*? from '([^']+)';/gm)].map((m) => m[1]!);

test('a fresh page component gets its sibling, scenario and test; imports go through the aliases', () => {
  const { dir, web } = page('fresh');
  const r = run([web]);
  expect(r.code).toBe(0);
  for (const f of ['Zed.term.tsx', 'Zed.scenario.ts', 'Zed.term.test.tsx']) expect(fs.existsSync(path.join(dir, f)), f).toBe(true);
  const sib = fs.readFileSync(path.join(dir, 'Zed.term.tsx'), 'utf8');
  expect(importsOf(sib).sort()).toEqual(['./Zed', '@term/prim', 'react']);
  expect(sib).toContain('// term-stub: Zed');
  const scen = fs.readFileSync(path.join(dir, 'Zed.scenario.ts'), 'utf8');
  // Under a real page path the scaffold's scenario import is the one existing page scenarios use…
  expect(importsOf(scen)).toEqual([path.relative(dir, path.join(HUB, 'src/kit/scenario-types')).split(path.sep).join('/'), './Zed']);
  expect(scen).toMatch(/behavioural \(each needs a case, or an `unsupported` reason\): onPick/);
  // The sibling's prim import is one the terminal import rule accepts in a page folder; a relative one is refused.
  const at = path.join(HUB, 'src/pages/zz/Thing.term.tsx');
  expect(termImport(at, '@term/prim')).toEqual({ ok: true });
  expect(termImport(at, '../../term/prim')).toMatchObject({ ok: false, messageId: 'termRelative' });
}, 120_000);

test('an existing .term.ts is kept as it is; the missing scenario and test are still written', () => {
  const { dir, web } = page('partial');
  const impl = 'export const Zed = () => null; // the real port\n';
  fs.writeFileSync(path.join(dir, 'Zed.term.ts'), impl);
  expect(existingSibling(path.join(dir, 'Zed'))).toBe(path.join(dir, 'Zed.term.ts'));
  const r = run([web]);
  expect(r.code).toBe(0);
  expect(fs.readFileSync(path.join(dir, 'Zed.term.ts'), 'utf8')).toBe(impl);
  expect(fs.existsSync(path.join(dir, 'Zed.term.tsx'))).toBe(false);
  expect(fs.existsSync(path.join(dir, 'Zed.scenario.ts'))).toBe(true);
  expect(fs.existsSync(path.join(dir, 'Zed.term.test.tsx'))).toBe(true);
  expect(r.out.some((l) => l.startsWith('kept') && l.includes('Zed.term.ts'))).toBe(true);
  // A second run writes nothing more and keeps everything.
  const again = run([web]);
  expect(again.out.filter((l) => l.startsWith('wrote'))).toEqual([]);
}, 120_000);

test('--print writes nothing and prints the files it would write (no stub beside an existing sibling)', () => {
  const { dir, web } = page('print');
  fs.writeFileSync(path.join(dir, 'Zed.term.tsx'), 'export const Zed = () => null;\n');
  const before = fs.readdirSync(dir).sort();
  const r = run([web, '--print']);
  expect(r.code).toBe(0);
  expect(fs.readdirSync(dir).sort()).toEqual(before);
  const heads = r.out.filter((l) => l.startsWith('--- ')).map((l) => l.split('\n')[0]!);
  expect(heads.some((h) => h.endsWith('Zed.scenario.ts'))).toBe(true);
  expect(heads.some((h) => h.endsWith('Zed.term.tsx'))).toBe(false);
}, 120_000);

test('a .term file or a missing file is refused with exit 2', () => {
  const { dir } = page('refuse');
  expect(run([path.join(dir, 'Zed.term.tsx')]).code).toBe(2);
  expect(run([path.join(dir, 'Nope.tsx')]).code).toBe(2);
});

test('new-page prints the scaffold path relative to hub/', () => {
  const src = fs.readFileSync(path.join(HUB, 'scripts/new-page.ts'), 'utf8');
  expect(src).toContain('cd hub && NODE_ENV=test bun scripts/term/new.ts src/pages/${id}/<file>');
  expect(src).not.toContain('scripts/term/new.ts hub/src/');
});

// The scaffold once emitted `@kit/scenario-types` for a page: a deep kit import, which the page conformance scan
// refuses in every page source, scenario files included, so a freshly scaffolded page failed conformance.
test('a page scenario from the scaffold passes the page conformance rule on deep kit imports, at its real page path', () => {
  // The rule as the conformance test states it (src/app/conformance.std.test.ts): pinned, so a change there is seen here.
  const std = fs.readFileSync(path.join(HUB, 'src/app/conformance.std.test.ts'), 'utf8');
  const DEEP = String.raw`/\bfrom\s*['"]@(?:core|kit)\/([^'"]+)['"]/g`;
  const KEEP = String.raw`(m) => !/\.strings\.en\.json$/.test(m[1] ?? '') && !/['"]@(?:kit\/(?:pure|hooks)|core\/pure)['"]$/.test(m[0])`;
  expect(std).toContain(DEEP);
  expect(std).toContain(KEEP);
  // Its scan covers every non-test source under pages/, so a .scenario.ts is judged.
  expect(std).toContain(String.raw`const isSource = (f: string) => /\.tsx?$/.test(f) && !/\.(test|spec)\.tsx?$/.test(f)`);
  const deepHits = (text: string): string[] => [...text.matchAll(/\bfrom\s*['"]@(?:core|kit)\/([^'"]+)['"]/g)]
    .filter((m) => !/\.strings\.en\.json$/.test(m[1] ?? '') && !/['"]@(?:kit\/(?:pure|hooks)|core\/pure)['"]$/.test(m[0])).map((m) => m[0]);
  expect(deepHits("import { scenarios } from '@kit/scenario-types';")).toEqual(["from '@kit/scenario-types'"]);
  // A real page folder of this Hub (nothing is written: --print), so the import is the one that page would get.
  const real = fs.readdirSync(path.join(HUB, 'src/pages')).map((id) => path.join(HUB, 'src/pages', id, 'view.tsx')).find((f) => fs.existsSync(f) && !fs.existsSync(f.replace(/\.tsx$/, '.scenario.ts')))!;
  const r = run([real, '--print']);
  expect(r.code).toBe(0);
  const scen = r.out.find((l) => l.startsWith('--- ') && l.split('\n')[0]!.endsWith('.scenario.ts'));
  expect(scen).toContain("import { scenarios } from '../../kit/scenario-types';");
  const { dir, web } = page('conformance');
  expect(run([web]).code).toBe(0);
  for (const text of [scen ?? '', fs.readFileSync(path.join(dir, 'Zed.scenario.ts'), 'utf8')]) expect(deepHits(text)).toEqual([]);
  // The same import the existing page scenarios carry (they pass the scan today).
  const existing = fs.readFileSync(path.join(HUB, 'src/pages/account/parts/LockSection.scenario.ts'), 'utf8');
  expect(existing).toContain("from '../../../kit/scenario-types'");
  expect(fs.readFileSync(path.join(dir, 'Zed.scenario.ts'), 'utf8')).toContain(`from '${path.relative(dir, path.join(HUB, 'src/kit/scenario-types')).split(path.sep).join('/')}'`);
}, 120_000);
