// @vitest-environment node
// Kit-ways ratchet: code that does by hand what a kit or core helper already does. A list option made in render and
// handed to useDataView, a raw setInterval, a locale left to the browser, a page's own copy of SignOutAction,
// protectedPath or the computer-state folding (the rules and what fixes each: conformance/kitWaysScan.ts). Today's sites
// are counted per file in conformance/kitways.allow.json; a file may not gain a hit and no new file may join. A row never
// rises: fix the site with the way its rule names. Heartbeats that must run while the tab is hidden (a held write's
// restamp, a lock) keep their setInterval as a row.
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KITWAYS_FIX, KITWAYS_RULES, kitWaysCounts, kitWaysScan, kitWaysScanFile, kitWaysScope, type KitWaysRule } from './conformance/kitWaysScan';
import { judge, lowerOnDisk, readTable, strict } from './conformance/ratchet';

const SRC = join(import.meta.dirname, '..');
const TABLE = join(import.meta.dirname, 'conformance', 'kitways.allow.json');
/** Every file the rules read, keyed by its path under src/ (forward slashes). Read from disk, so a key is never a path
 *  relative to this test (an import.meta.glob key can be `../pages.ts`, which no row names). */
const tree = (): Record<string, string> =>
  Object.fromEntries(
    readdirSync(SRC, { recursive: true, encoding: 'utf8' })
      .map((f) => f.split(sep).join('/'))
      .filter(kitWaysScope)
      .map((f) => [f, read(f)]),
  );
/** A file another process removed between the listing and the read reads as empty; any other read error fails the
 *  run (an unreadable file must never count as clean). */
function read(f: string): string {
  try {
    return readFileSync(join(SRC, f), 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return '';
    throw e;
  }
}

describe('kit-ways ratchet', () => {
  const files = tree();
  const hits = kitWaysScan(files);
  const counts = kitWaysCounts(hits);
  const rows = readTable(TABLE);
  const where = (rule: string, file: string) =>
    '\n' + hits.filter((h) => h.rule === rule && h.file === file).slice(0, 6).map((h) => `      hub/src/${h.file}:${h.line}  ${h.what}`).join('\n') + `\n      fix: ${KITWAYS_FIX[rule as KitWaysRule]}`;
  const verdict = judge(counts, rows, where);

  it('reads the whole Hub source, keyed by the path under src/', () => {
    expect(Object.keys(files).length).toBeGreaterThan(1000);
    for (const f of ['app/pages.ts', 'kit/data/DataTableView.ts', 'pages/computers/parts/ComputersList.tsx']) expect(files[f], f).toBeDefined();
    expect(Object.keys(files).filter((f) => /^[./]|\\|(?:^|\/)\.\.\//.test(f))).toEqual([]);
  });

  it('no file gained a hit (each line names the shared way that replaces it)', () => {
    expect(verdict.grew, 'a new site of a kit-ways rule. Fix it with the way named under it; rows in hub/src/app/conformance/kitways.allow.json never rise').toEqual([]);
  });

  it('the table names only known rules and files that exist', () => {
    expect(Object.keys(rows).filter((r) => !(KITWAYS_RULES as readonly string[]).includes(r))).toEqual([]);
    expect(Object.values(rows).flatMap((r) => Object.keys(r)).filter((f) => !(f in files)), 'rows of files that are gone: delete them (HUB_RATCHET_LOWER=1 does it)').toEqual([]);
  });

  it.runIf(strict() || process.env.HUB_RATCHET_LOWER === '1')('no row is stale (integration gate): a fixed site lowers its row', () => {
    if (lowerOnDisk(TABLE, counts, rows)) return;
    expect(verdict.stale, 'rows above what is left: run this test once with HUB_RATCHET_LOWER=1 (it only lowers)').toEqual([]);
  });
});

// The rules against fixtures: each mutant hits, each control stays clean.
describe('kit-ways rules (fixtures)', () => {
  const scan = (src: string, file = 'pages/x/view.tsx') => kitWaysScanFile(file, src).map((h) => `${h.rule}:${h.line}`);
  const rules = (src: string, file = 'pages/x/view.tsx') => kitWaysScanFile(file, src).map((h) => h.rule);

  it('view options: a search, filter list or group written in the call is a hit; a module constant or a memo is not', () => {
    const page = (opts: string, before = '') => `${before}\nexport function V() {\n  const view = useDataView({ rows, columns: COLS, getRowId, ${opts} });\n  return null;\n}`;
    expect(rules(page("search: (r) => [r.name]"))).toEqual(['view.inlineSearch']);
    expect(rules(page("search: ['name', 'id']"))).toEqual(['view.inlineSearch']);
    expect(rules(page("search(r) { return [r.name]; }"))).toEqual(['view.inlineSearch']);
    expect(rules(page("filters: [{ id: 'a', label: 'A', value: (r) => r.a }]"))).toEqual(['view.inlineFilters']);
    expect(rules(page("filters: on ? [F] : []"))).toEqual(['view.inlineFilters']);
    expect(rules(page("filters: [F, G].filter(Boolean)"))).toEqual(['view.inlineFilters']);
    expect(rules(page("group: { key: (r) => r.kind, order: ORDER }"))).toEqual(['view.inlineGroup']);
    expect(rules(page('search: SEARCH, filters: FILTERS, group: GROUP', 'const SEARCH = ["name"]; const FILTERS = []; const GROUP = { key: (r) => r.k };'))).toEqual([]);
    expect(rules(page('search: false, filters: props.filters'))).toEqual([]);
    const memo = "export function V() {\n  const search = useCallback((r) => [r.a], []);\n  const filters = useMemo(() => [{ id: 'a' }], []);\n  return useDataView({ rows, columns: COLS, getRowId, search, filters });\n}";
    expect(rules(memo)).toEqual([]);
  });

  it('view options: a local made in render counts at the option, a shorthand included', () => {
    const src = "export function V() {\n  const search = (r) => [r.a];\n  const filters = [{ id: 'a' }];\n  return useDataView({ rows, columns: COLS, getRowId, search, filters: filters });\n}";
    expect(scan(src)).toEqual(['view.inlineFilters:4', 'view.inlineSearch:4']);
    // an options object made in render is read the same way
    expect(rules("export function V() {\n  const o = { rows, columns: COLS, getRowId, search: (r) => [r.a] };\n  return useDataView(o);\n}")).toEqual(['view.inlineSearch']);
  });

  it('view options: a spread option and a function declared in the body are read too', () => {
    // Inbox's shape: an optional group handed over by a spread; made in render it is a hit, memoized it is not.
    const spread = (group: string) =>
      `export function V() {\n  ${group}\n  return useDataView({ rows, columns: COLS, getRowId, ...(multi ? { group } : {}), ...(on && { filters: [F] }) });\n}`;
    expect(rules(spread('const group = { key: (n) => n.kind, order: ORDER, label: (k) => k };'))).toEqual(['view.inlineFilters', 'view.inlineGroup']);
    expect(rules(spread('const group = useMemo(() => ({ key: (n) => n.kind, order: ORDER, label: (k) => k }), []);'))).toEqual(['view.inlineFilters']);
    expect(rules("export function V() {\n  const base = { search: ['name'] };\n  return useDataView({ rows, columns: COLS, getRowId, ...base });\n}")).toEqual(['view.inlineSearch']);
    // an option a later property sets again never reaches the hook: only the later one is read
    expect(rules("export function V() {\n  const base = { search: ['name'] };\n  return useDataView({ rows, columns: COLS, getRowId, ...base, search: SEARCH });\n}")).toEqual([]);
    expect(rules("export function V() {\n  const base = { search: ['name'], filters: [F] };\n  return useDataView({ rows, columns: COLS, getRowId, ...base, search: SEARCH });\n}")).toEqual(['view.inlineFilters']);
    // the later property may hand back the spread's own value: that value is read through it
    expect(rules("export function V() {\n  const base = { search: ['name'] };\n  return useDataView({ rows, columns: COLS, getRowId, ...base, search: customSearch ?? base.search });\n}")).toEqual(['view.inlineSearch']);
    expect(rules("const base = { search: ['name'] };\nexport function V() {\n  return useDataView({ rows, columns: COLS, getRowId, ...base, search: customSearch ?? base.search });\n}")).toEqual([]);
    expect(rules("export function V() {\n  const base = useMemo(() => ({ search: ['name'] }), []);\n  return useDataView({ rows, columns: COLS, getRowId, ...base, search: customSearch ?? base.search });\n}")).toEqual([]);
    // a property before the spread may still be replaced by it: both are read
    expect(rules("export function V() {\n  const base = { search: ['name'] };\n  return useDataView({ rows, columns: COLS, getRowId, search: SEARCH, ...base });\n}")).toEqual(['view.inlineSearch']);
    expect(rules('export function V() {\n  function searchOf(r) { return [r.a]; }\n  return useDataView({ rows, columns: COLS, getRowId, search: searchOf });\n}')).toEqual(['view.inlineSearch']);
    // a function declared at module level is made once
    expect(rules('function searchOf(r) { return [r.a]; }\nexport function V() { return useDataView({ rows, columns: COLS, getRowId, search: searchOf }); }')).toEqual([]);
  });

  it('view options: a type argument holding parentheses or nested generics does not hide the call', () => {
    const generic = "export function V() {\n  return useDataView<(typeof rows)[number]>({\n    rows,\n    columns,\n    getRowId: (r) => r.id,\n    search: (r) => [r.made, r.ends ?? ''],\n  });\n}";
    expect(scan(generic)).toEqual(['view.inlineSearch:6']);
    expect(rules("export function V() { return useDataView<Row<Map<string, number>>>({ rows, columns, getRowId, filters: [F] }); }")).toEqual(['view.inlineFilters']);
  });

  it('columns: a list in the call or made in a body is a hit; one inside useMemo, at module level or on a StaticTable is not', () => {
    expect(rules("export function V() { return useDataView({ rows, columns: [col.accessor('a')], getRowId }); }")).toEqual(['view.inlineColumns']);
    const body = "export function V() {\n  const columns = [\n    col.accessor('a'),\n  ];\n  const view = useDataView({ rows, columns, getRowId });\n  return <DataTable view={view} columns={columns} />;\n}";
    expect(scan(body)).toEqual(['view.renderColumns:2']);
    expect(scan("export function V() {\n  return <DataTable view={view} columns={[col.accessor('a')]} />;\n}")).toEqual(['view.renderColumns:2']);
    const memoized = "export function V() {\n  const cols = useMemo(() => {\n    const columns = [col.accessor('a')];\n    return columns;\n  }, []);\n  const columns = useMemo(() => [col.accessor('b')], []);\n  const view = useDataView({ rows, columns, getRowId });\n  return <DataTable view={view} columns={cols} />;\n}";
    expect(rules(memoized)).toEqual([]);
    expect(rules("const columns = [col.accessor('a')];\nexport function V() { return useDataView({ rows, columns, getRowId }); }")).toEqual([]);
    expect(rules("export function V() { return <StaticTable columns={[{ id: 'a', label: t('a') }]} rows={rows} />; }")).toEqual([]);
    // a local of the same name that never reaches a table is not a column list
    expect(rules("export function V() { const columns = [1, 2]; return <Grid columns={columns} />; }")).toEqual([]);
    // a table drawn inside useMemo: its inline list is made only when the memo runs
    expect(rules("export function V() {\n  const table = useMemo(() => <DataTable view={view} columns={[col.accessor('a')]} />, [view]);\n  return table;\n}")).toEqual([]);
    // at any depth inside a memo callback (a .map in it), and with parentheses or a cast around the callback
    expect(rules("export function V() {\n  const tables = useMemo(() => groups.map((g) => <DataTable key={g} columns={[col.accessor('a')]} />), [groups]);\n  return tables;\n}")).toEqual([]);
    expect(rules("export function V() {\n  const table = useMemo((() => <DataTable view={view} columns={[col.accessor('a')]} />), [view]);\n  return table;\n}")).toEqual([]);
    expect(rules("export function V() {\n  const columns = useMemo(((() => [col.accessor('a')]) as () => Col[]), []);\n  return useDataView({ rows, columns, getRowId });\n}")).toEqual([]);
    // the same .map outside a memo still is one
    expect(rules("export function V() {\n  return groups.map((g) => <DataTable key={g} columns={[col.accessor('a')]} />);\n}")).toEqual(['view.renderColumns']);
    // a function the memo makes and hands out runs when it is called (each render here): what it makes is new each call
    expect(rules("export function V() {\n  const draw = useMemo(() => () => <DataTable view={view} columns={[col.accessor('a')]} />, [view]);\n  return draw();\n}")).toEqual(['view.renderColumns']);
    expect(rules("export function V() {\n  const draw = useCallback(() => <DataTable view={view} columns={[col.accessor('a')]} />, [view]);\n  return draw();\n}")).toEqual(['view.renderColumns']);
    // a function made in the memo that is only called or passed to a call there runs while the memo runs
    expect(rules("export function V() {\n  const tables = useMemo(() => {\n    const draw = (g) => <DataTable key={g} columns={[col.accessor('a')]} />;\n    return groups.map(draw);\n  }, [groups]);\n  return tables;\n}")).toEqual([]);
    expect(rules("export function V() {\n  const table = useMemo(() => {\n    function draw() { return <DataTable view={view} columns={[col.accessor('a')]} />; }\n    return draw();\n  }, [view]);\n  return table;\n}")).toEqual([]);
    // one that leaves in the memo's result (returned, or held in what it returns) runs when it is called
    expect(rules("export function V() {\n  const draw = useMemo(() => {\n    const d = () => <DataTable view={view} columns={[col.accessor('a')]} />;\n    return d;\n  }, [view]);\n  return draw();\n}")).toEqual(['view.renderColumns']);
    expect(rules("export function V() {\n  const api = useMemo(() => {\n    const draw = () => <DataTable view={view} columns={[col.accessor('a')]} />;\n    return { draw };\n  }, [view]);\n  return api.draw();\n}")).toEqual(['view.renderColumns']);
    // one list made in render, reached through `...base` and as `base.columns`, is one site
    expect(rules("export function V() {\n  const columns = [col.accessor('a')];\n  const base = { columns };\n  const view = useDataView({ rows, getRowId, ...base });\n  return <DataTable view={view} columns={base.columns} />;\n}")).toEqual(['view.renderColumns']);
    expect(rules("export function V() {\n  const base = { columns: [col.accessor('a')] };\n  const view = useDataView({ rows, getRowId, ...base });\n  return <DataTable view={view} columns={base.columns} />;\n}")).toEqual(['view.inlineColumns']);
    // a lazy initial state runs once
    expect(rules("export function V() {\n  const [columns] = useState(() => [col.accessor('a')]);\n  return <DataTable view={view} columns={columns} />;\n}")).toEqual([]);
  });

  it('poll.interval: a setInterval call on any receiver; a mention in a comment, a string or a type is not', () => {
    expect(scan('const id = setInterval(read, 5000);', 'core/x.ts')).toEqual(['poll.interval:1']);
    expect(rules('const t = win.setInterval(fn, ms);', 'core/x.ts')).toEqual(['poll.interval']);
    expect(rules('const t = window.setInterval(fn, ms);', 'core/x.ts')).toEqual(['poll.interval']);
    expect(rules("// setInterval(read, 5000)\nconst s = 'setInterval(read)';\nconst beats = new Set<ReturnType<typeof setInterval>>();\nclearInterval(id);", 'core/x.ts')).toEqual([]);
    expect(rules('const id = setInterval(tick, 1000);', 'kit/useNow.ts')).toEqual([]);
    expect(rules('const id = setInterval(tick, 1000);', 'pages/x/view.test.ts')).toEqual([]);
  });

  it('locale.intl: the browser language or a formatter made at load is a hit; hubLocale(), a fixed or passed locale in a function, and byLocale are not', () => {
    expect(rules('export const f = (n: number) => new Intl.NumberFormat().format(n);', 'core/x.ts')).toEqual(['locale.intl']);
    expect(rules("export const s = (x: string) => new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(x);", 'core/x.ts')).toEqual(['locale.intl']);
    expect(rules('export const f = (n: number) => new Intl.NumberFormat([]).format(n);', 'core/x.ts')).toEqual(['locale.intl']);
    expect(rules('export const f = (n: number) => new Intl.NumberFormat(navigator.language).format(n);', 'core/x.ts')).toEqual(['locale.intl', 'locale.navigator']);
    expect(rules("const F = new Intl.NumberFormat('en');", 'core/x.ts')).toEqual(['locale.intl']);
    expect(rules('export const f = (n: number) => new Intl.NumberFormat(hubLocale()).format(n);', 'core/x.ts')).toEqual([]);
    expect(rules("export const f = (n: number, locale: string) => new Intl.NumberFormat(locale, { style: 'percent' }).format(n);", 'core/x.ts')).toEqual([]);
    // byLocale's maker, its `new Intl` on a later line than the call
    expect(rules('const fmt = byLocale(\n  (locale) =>\n\n    new Intl.DateTimeFormat(locale, {\n      dateStyle: "medium",\n    }),\n);', 'core/x.ts')).toEqual([]);
    expect(rules('const fmt = byLocale<Intl.Collator>((locale) => new Intl.Collator(locale));', 'core/x.ts')).toEqual([]);
    // byLocale's maker that drops its locale still asks the browser
    expect(rules('const fmt = byLocale(() => new Intl.NumberFormat());', 'core/x.ts')).toEqual(['locale.intl']);
    expect(rules('const fmt = byLocale((l) => new Intl.NumberFormat(undefined, { style: "percent" }));', 'core/x.ts')).toEqual(['locale.intl']);
    // called without `new`, a formatter is made all the same
    expect(rules('export const f = (n: number) => Intl.NumberFormat().format(n);', 'core/x.ts')).toEqual(['locale.intl']);
    expect(rules("const F = Intl.DateTimeFormat('en');", 'core/x.ts')).toEqual(['locale.intl']);
    expect(rules('export const f = (n: number) => Intl.NumberFormat(hubLocale()).format(n);', 'core/x.ts')).toEqual([]);
    // the zone alone: no locale changes it
    expect(rules('export const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;', 'core/x.ts')).toEqual([]);
    expect(rules('export const loc = () => Intl.DateTimeFormat().resolvedOptions().locale;', 'core/x.ts')).toEqual(['locale.intl']);
    expect(rules('const ok = typeof Intl.Segmenter === "function";', 'core/x.ts')).toEqual([]);
  });

  it('locale.compare and locale.toLocale: the browser language is a hit; a locale on the next line is not', () => {
    expect(rules('xs.sort((a, b) => a.name.localeCompare(b.name));', 'core/x.ts')).toEqual(['locale.compare']);
    expect(rules('xs.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));', 'core/x.ts')).toEqual(['locale.compare']);
    expect(rules('xs.sort((a, b) =>\n  a.name.localeCompare(\n    b.name,\n    hubLocale(),\n  ));', 'core/x.ts')).toEqual([]);
    expect(rules("xs.sort((a, b) => a.localeCompare(b, 'en'));", 'core/x.ts')).toEqual([]);
    expect(rules('const s = d.toLocaleTimeString([]);', 'core/x.ts')).toEqual(['locale.toLocale']);
    expect(rules('const s = n.toLocaleString();', 'core/x.ts')).toEqual(['locale.toLocale']);
    expect(rules("const s = d.toLocaleDateString(\n  hubLocale(),\n  { month: 'short' },\n);", 'core/x.ts')).toEqual([]);
    expect(rules('const s = d.toLocaleString(lang);', 'core/x.ts')).toEqual([]);
  });

  it('fork rules: a function declared under the shared name or a lifecycle regex; a call, an import or a plain value of that name is not', () => {
    expect(rules('export function SignOutAction() { return null; }')).toEqual(['fork.signOutAction']);
    expect(rules('export const SignOutAction = memo(() => null);')).toEqual(['fork.signOutAction']);
    expect(rules('export const protectedPath = (p: string) => p;', 'pages/files/plan.ts')).toEqual(['fork.protectedPath']);
    expect(rules("const stateOf = (s: string) => (/^(starting|creating|provisioning)$/.test(s) ? 'starting' : 'other');", 'pages/vms/parts/KvmTab.tsx')).toEqual(['fork.computerState']);
    // a deployment's or a job's statuses are not a computer's
    expect(rules("const busy = (s: string) => /^(pending|creating|starting|building)$/.test(s);", 'pages/scripts/data.ts')).toEqual([]);
    expect(rules("import { protectedPath, computerState } from '@core';\nconst p = protectedPath(real, roots);\nconst computerState2 = computerState(x);\nconst computerState = computerStateOf(c);", 'pages/files/plan.ts')).toEqual([]);
    expect(rules('export function protectedPath(p: string) { return p; }', 'core/files-path.ts')).toEqual([]);
    expect(rules('export function SignOutAction() { return null; }', 'kit/states/Recipes.term.tsx')).toEqual([]);
  });

  it('reads only app source', () => {
    for (const f of ['pages/x/view.tsx', 'core/x.ts', 'term/shell/Prompts.tsx', 'pages/ai/parts/Claude.tsx']) expect(kitWaysScope(f), f).toBe(true);
    for (const f of ['pages/x/view.test.tsx', 'pages/x/x.spec.ts', 'pages/x/fixtures.ts', 'pages/ai/parts/fixtures.chats.ts', 'pages/x/shots.ts', 'kit/gallery/x.tsx', 'app/e2e.ts', 'app/e2e-live/x.ts', 'pages/x/x.d.ts', 'kit/tokens.css',
      'core/test/commerce-env.ts', 'term/test/compat-sample.tsx', 'term/scenario/web-driver.ts'])
      expect(kitWaysScope(f), f).toBe(false);
  });
});
