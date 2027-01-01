import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

type Table = Record<string, Record<string, Record<string, number>>>;
type Hit = { kind: string; file: string; line: number; rule: string; level: string; message: string };
const hub = join(import.meta.dirname, '../..');
const root = existsSync(join(hub, 'src/pages')) ? hub : process.env.HUB_PAGE_RULES_SOURCE || hub;
const rules = createRequire(import.meta.url)('../../scripts/lint/page-rules.cjs') as {
  scan(dir: string, files?: Set<string>): { hits: Hit[] };
  filesIn(dir: string, folder: string): string[];
  readParts(dir: string): Record<string, string>;
  disabledButton: string;
  lineFor(name: string, code?: string): string;
  count(hits: Hit[]): Table;
  judge(now: Table, baseline: Table, files?: Set<string>): { errors: string[]; falls: string[] };
  validate(rows: unknown, rules?: string[]): Table;
  readList(file: string): Table;
  readRaises(file: string): unknown[];
  allowed(rows: Table, raises: unknown[]): Table;
  includeMissing(files: Set<string>, rows: Table, raises: unknown[], page: string): void;
  checkUsage(counts: Table, rows: Table, raises: unknown[], files?: Set<string>): void;
  kitRules: string[];
};
const read = (name: string) => JSON.parse(readFileSync(join(hub, 'scripts/lint', name), 'utf8')) as unknown;

// `hub:check --page <id>` (HUB_CHECK_PAGE) judges only that page; the whole Hub judges every page.
const only = process.env.HUB_CHECK_PAGE;

it('keeps the page ceilings exact and checks every exception', () => {
  const files = only ? new Set(rules.filesIn(root, 'src/pages/' + only)) : undefined;
  const { hits } = rules.scan(root, files);
  const parts = rules.readParts(root);
  const incomplete = hits.filter(({ rule, message }) => {
    if (rule === 'load.reactLazy' && message.endsWith("lazyPanel needs the part's name. If it cannot serve here, add this file and rule to the exceptions with a reason.")) return false;
    if (message.endsWith('No direct use found. Check computed uses, then delete it.')) return false;
    if (message.endsWith('No page uses this class. Delete it.')) return false;
    if (rule === 'page.ownHead') return !message.endsWith('or use ColumnHead for a list column.');
    if (message.endsWith('HUB-GUIDE.md, “How a page is built”.')) return false;
    const name = message.match(/ Use (\w+):\n/)?.[1];
    return !name || parts[name] !== name || message.split('\n').length !== 3 ||
      // A part without an example of its own is shown with its props left open.
      ![rules.lineFor(name), rules.lineFor(name, rules.disabledButton), rules.lineFor(name, `<${name} {...props} />`)].some(code => message.endsWith(code));
  });
  expect(incomplete.slice(0, 5)).toEqual([]);
  const raises = rules.readRaises(join(hub, 'scripts/lint/page-rules.raises.json'));
  const rows = rules.allowed(rules.readList(join(hub, 'scripts/lint/page-rules.baseline.json')), raises);
  rules.validate(read('page-rules.kit.baseline.json'), rules.kitRules);
  const counts = rules.count(hits);
  if (files && only) rules.includeMissing(files, rows, raises, only);
  rules.checkUsage(counts, rows, raises, files);
  const { errors, falls } = rules.judge(counts, rows, files);
  if (only) for (const fall of falls) process.stdout.write(fall + '\n');
  else errors.push(...falls);
  const sites = hits.filter(h => h.level === 'stop' && (counts[h.rule]?.[h.file]?.[h.kind] ?? 0) > (rows[h.rule]?.[h.file]?.[h.kind] ?? 0));
  expect(errors, sites.map(h => `${h.file}:${h.line} ${h.rule} ${h.message}`).join('\n')).toEqual([]);
}, 60000);
