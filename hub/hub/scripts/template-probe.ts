// Template probes judged as the pages they become (check-templates.ts). A template filled in for layout L becomes
// src/pages/<templatePageId(L)>/ once scaffolded; the checks here give each probe file that path WITHOUT writing it
// there (a shared checkout's src/pages is never touched):
//   - lintAsPages: ESLint's Node API on each filled file's text, with its would-be page path as the file path, so the
//     page-scoped rules (page boundaries, restricted globals and imports, the per-file exceptions of data.ts,
//     fixtures.ts, tests, specs and shots.ts, retired aliases) apply exactly as to a scaffolded page. Warnings count.
//     Only hub/anatomy and its three layout aliases are off: they re-run the detector from disk per file, and
//     anatomyHits below is that detector on the probes.
//   - anatomyHits: the page-anatomy detector over the kit plus the filled probes at their page paths. A hit of a
//     manifest rule (MANIFEST_RULES: no screens, a retired layout) fails; every other hit is judged against
//     template-anatomy-baseline.json (anatomyDebt), a count per (file, rule, scope) that may only shrink.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { templatePageId } from '../src/app/search-proofs-run';
import { HUB } from './lib';
import { fillTemplate } from './template-fill';

const SRC = path.join(HUB, 'src');

/** The files of template `layout` (e.g. 'page-table') filled in as hub:new-page would, title "Probe": name -> text. */
export function probeFiles(layout: string): Record<string, string> {
  const id = templatePageId(layout);
  const dir = path.join(HUB, 'templates', layout);
  const out: Record<string, string> = {};
  for (const f of fs.readdirSync(dir)) out[f] = fillTemplate(fs.readFileSync(path.join(dir, f), 'utf8'), f, { id, title: 'Probe', pascal: 'Probe' });
  return out;
}

/** Where a probe file of `layout` will live once scaffolded (absolute). */
export const pagePathOf = (layout: string, file: string): string => path.join(SRC, 'pages', templatePageId(layout), file);

/** ESLint on each probe as the page file it becomes: one line per error or warning, [] when clean. */
export async function lintAsPages(probes: Readonly<Record<string, Readonly<Record<string, string>>>>): Promise<string[]> {
  const { ESLint } = await import('eslint');
  // Every page rule applies (hub/no-text-literal included: template copy lives in strings.en.json, as a page's does),
  // except the detector-backed ones: they re-run the anatomy detector over the whole tree from disk for every file
  // (where a probe is not), and anatomyHits below runs that detector on the probes once, with a shrink-only baseline.
  const off = ['hub/anatomy', 'hub/no-loose-faqlink', 'hub/one-band-per-section', 'hub/no-drawer-ol'];
  const eslint = new ESLint({ cwd: HUB, overrideConfig: { rules: Object.fromEntries(off.map((r) => [r, 'off'])) } });
  const out: string[] = [];
  for (const [layout, files] of Object.entries(probes)) {
    for (const [f, text] of Object.entries(files)) {
      if (!/\.(ts|tsx)$/.test(f)) continue;
      const filePath = pagePathOf(layout, f);
      for (const r of await eslint.lintText(text, { filePath, warnIgnored: true })) {
        for (const m of r.messages) out.push(`templates/${layout}/${f}:${m.line}:${m.column} ${m.severity === 2 ? 'error' : 'warning'} ${m.message} (${m.ruleId ?? 'parse'})`);
      }
    }
  }
  return out;
}

interface AnatomyHit { readonly file: string; readonly rule: string; readonly scope: string; readonly line?: number; readonly msg?: string }
interface Anatomy {
  readTree(srcDir: string): Record<string, string>;
  loadRegistry(dir: string, exceptions: string): unknown;
  scan(files: Record<string, string>, o: { registry: unknown; only?: readonly string[] }): { hits: AnatomyHit[] };
}

/** The manifest rules a scaffolded page meets from its first line: a probe hit of one of them fails the check. */
export const MANIFEST_RULES: readonly string[] = ['layout.screens', 'layout.manifest'];

export interface TemplateHit { readonly rule: string; readonly file: string; readonly scope: string; readonly line: string }

/** The anatomy hits of the probes, scanned with the kit at their page paths: `file` is the template file
 *  (templates/<layout>/<f>), `line` a readable line, the rule first. */
export function anatomyHits(probes: Readonly<Record<string, Readonly<Record<string, string>>>>): TemplateHit[] {
  const A = createRequire(import.meta.url)('./lint/anatomy.cjs') as Anatomy;
  // What a probe's tags resolve through (the kit barrel and what it re-exports, app and core): other pages, the shell
  // and Ask are not read (scanning the whole tree takes gigabytes), and only the probes' own hits are kept.
  const files = Object.fromEntries(Object.entries(A.readTree(SRC)).filter(([f]) => /^(kit|core|app)\//.test(f)));
  const mine = new Map<string, string>();
  for (const [layout, fs2] of Object.entries(probes)) {
    for (const [f, text] of Object.entries(fs2)) {
      const rel = `pages/${templatePageId(layout)}/${f}`;
      files[rel] = text;
      mine.set(rel, `templates/${layout}/${f}`);
    }
  }
  const { hits } = A.scan(files, { registry: A.loadRegistry(path.join(SRC, 'kit/layouts/anatomy'), path.join(SRC, 'app/conformance/exceptions.ts')), only: [...mine.keys()] });
  return hits.filter((h) => mine.has(h.file)).map((h) => ({ rule: h.rule, file: mine.get(h.file)!, scope: h.scope, line: `${mine.get(h.file)}${h.line !== undefined ? `:${h.line}` : ''} ${h.rule}${h.scope !== 'main' ? ` (${h.scope})` : ''}${h.msg && h.msg !== h.rule ? `: ${h.msg}` : ''}` }));
}

/** The shrink-only record of the templates' layout debt: "<file> <rule> <scope>" -> hit count. */
export const BASELINE_FILE = path.join(HUB, 'scripts', 'template-anatomy-baseline.json');
export const debtKey = (h: Pick<TemplateHit, 'file' | 'rule' | 'scope'>): string => `${h.file} ${h.rule} ${h.scope}`;

/** The non-manifest hits judged against the baseline: `grew` names every key above its count (a new violation,
 *  failing), `stale` every key below it (a fixed site: lower the row, also failing, so the record only shrinks). */
export function anatomyDebt(hits: readonly TemplateHit[], baseline: Readonly<Record<string, number>>): { grew: string[]; stale: string[]; counts: Record<string, number> } {
  const counts: Record<string, number> = {};
  for (const h of hits) if (!MANIFEST_RULES.includes(h.rule)) counts[debtKey(h)] = (counts[debtKey(h)] ?? 0) + 1;
  const grew: string[] = [];
  const stale: string[] = [];
  for (const [k, n] of Object.entries(counts)) {
    const allowed = baseline[k] ?? 0;
    if (n > allowed) grew.push(`${k}: ${n} hit(s), baseline allows ${allowed}: ${hits.filter((h) => debtKey(h) === k).map((h) => h.line).join(' | ')}`);
  }
  for (const [k, allowed] of Object.entries(baseline)) if ((counts[k] ?? 0) < allowed) stale.push(`${k}: ${counts[k] ?? 0} hit(s), baseline says ${allowed}: lower the row in ${path.relative(HUB, BASELINE_FILE)}`);
  return { grew, stale, counts };
}

/** What --write-anatomy-baseline may write: the record only shrinks. A row is lowered to what is found now and dropped
 *  at zero; no row is raised and none is added, so a new violation is never recorded as prior debt (it still fails as
 *  "new layout debt" against the record written). A row that must grow is a reviewed hand edit of the file. */
export function shrunkBaseline(prev: Readonly<Record<string, number>>, counts: Readonly<Record<string, number>>): Record<string, number> {
  const next: Record<string, number> = {};
  for (const k of Object.keys(prev).sort()) {
    const n = Math.min(prev[k]!, counts[k] ?? 0);
    if (n > 0) next[k] = n;
  }
  return next;
}

export function readBaseline(): Record<string, number> {
  return fs.existsSync(BASELINE_FILE) ? (JSON.parse(fs.readFileSync(BASELINE_FILE, 'utf8')) as Record<string, number>) : {};
}
