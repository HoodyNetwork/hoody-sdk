// The counted list of the page-look check (scripts/lint/page-look.cjs, held in the browser by kit/layouts/pagelook.spec.ts):
// a new place is an error, a place that got better lowers the list, a place that was not measured is left alone, and
// every view the list names is still a state of its page.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const HUB = [path.resolve('hub'), path.resolve('.')].find((d) => fs.existsSync(path.join(d, 'scripts', 'lint', 'page-look.cjs')))!;
const LINT = path.join(HUB, 'scripts', 'lint');
type Rows = Record<string, Record<string, number>>;
interface RowFacts { cause: string; region: string; names: string[] }
interface Fault { kind: string; cause: string; px: number; note: string; text: string; region: string; n: number }
const look = createRequire(path.join(LINT, 'page-look.cjs'))('./page-look.cjs') as {
  RULES: Record<string, [string, string[]]>;
  count: (list: { place: string; measured: { faults: Fault[]; frame?: boolean } }[]) => Rows;
  samples: (list: { place: string; measured: { facts: { rows: RowFacts[] } } }[]) => Record<string, string>;
  judge: (now: Rows, baseline: Record<string, Record<string, number | string> | undefined>, places: string[], drawn?: Record<string, string>) => { errors: string[]; lower: Rows & { samples?: Record<string, string> } };
  readBaseline: () => Rows;
};
const fault = (over: Partial<Fault> = {}): Fault => ({ kind: 'list-end-off-bar', cause: 'src-kit-data-DataTable .tr', px: 10, note: 'rows end at 587, the bar above at 577', text: 'Ledger', region: 'pane', n: 1, ...over });
const on = (place: string, ...faults: Fault[]) => ({ place, measured: { faults } });

describe('the counted list', () => {
  it('a new place is an error that names the view, the rule and the part', () => {
    const { errors } = look.judge(look.count([on('bots/list@1440', fault())]), {}, ['bots/list@1440']);
    expect(errors).toEqual(['bots/list@1440 DataTable .tr: look.endOffBar 1, allowed 0 (the rows end on another line than the bar above them)']);
  });

  it('as many as listed pass, one more does not, and fewer lower the list', () => {
    const base: Rows = { 'look.endOffBar': { 'bots/list@1440 DataTable .tr': 2, 'keys/list@1440 DataTable .tr': 1 } };
    const judged = (n: number) => look.judge(look.count([on('bots/list@1440', fault({ n }))]), base, ['bots/list@1440']);
    expect(judged(2).errors).toEqual([]);
    expect(judged(3).errors).toHaveLength(1);
    expect(judged(1).lower['look.endOffBar']).toEqual({ 'bots/list@1440 DataTable .tr': 1, 'keys/list@1440 DataTable .tr': 1 });
    const gone = look.judge(look.count([on('bots/list@1440')]), base, ['bots/list@1440']);
    expect(gone.lower['look.endOffBar'], 'the view that was not measured keeps its place').toEqual({ 'keys/list@1440 DataTable .tr': 1 });
  });

  it("the menu and a frame's own line are not the page's", () => {
    const rows = look.count([on('bots/list@1440', fault({ region: 'menu' }), fault({ kind: 'near-left', px: 1 }))]);
    expect(Object.values(rows).flatMap((r) => Object.keys(r))).toEqual([]);
  });

  it('says when a view over its limit shows other samples than the counted one', () => {
    const at = 'scripts/many@1440';
    const named = (...names: string[]) => look.samples([{ place: at, measured: { facts: { rows: [{ cause: 'DataTable .tr', region: 'page', names }, { cause: 'Sidebar .item', region: 'menu', names: ['Home'] }] } } }]);
    const counted = named('Order status', 'Daily digest');
    const said = (drawn: Record<string, string>, samples?: Record<string, string>) => look.judge(look.count([on(at, fault({ n: 2 }))]), { 'look.endOffBar': { [`${at} DataTable .tr`]: 1 }, ...(samples ? { samples } : {}) }, [at], drawn);
    expect(said(counted, counted).errors[0]).not.toContain('sample');
    expect(said(named('Daily digest', 'Order status'), counted).errors[0], 'another order').toContain('its sample rows are others than when it was counted');
    expect(said(named('Build status', 'Daily digest'), counted).errors).toHaveLength(1);
    expect(said(named('Build status', 'Daily digest')).errors[0], 'nothing noted yet').not.toContain('sample');
    const now = named('Build status', 'Daily digest');
    expect(said(now, counted).lower.samples, 'a lowered list notes the samples it was counted with').toEqual(now);
    expect(look.samples([{ place: at, measured: { facts: { rows: [{ cause: 'Sidebar .item', region: 'menu', names: ['Home'] }] } } }]), 'the menu is no sample').toEqual({});
  });

  it('every kind the measuring script reports has its rule', () => {
    const script = fs.readFileSync(path.join(LINT, 'page-look.measure.js'), 'utf8');
    const kinds = new Set([...[...script.matchAll(/add\('([a-z-]+)'/g)].map((m) => m[1]!), 'near-left', 'near-right']);
    const ruled = new Set(Object.values(look.RULES).flatMap(([, k]) => k));
    expect([...kinds].filter((k) => !ruled.has(k))).toEqual([]);
    expect([...ruled].filter((k) => !kinds.has(k))).toEqual([]);
  });

  it('names only views that are still states of their page', async () => {
    const views = JSON.parse(fs.readFileSync(path.join(LINT, 'page-look.views.json'), 'utf8')) as Record<string, string[]>;
    const shots = import.meta.glob<{ default: readonly { name: string }[] }>('../pages/*/shots.ts');
    for (const [page, names] of Object.entries(views)) {
      const has = new Set((await shots[`../pages/${page}/shots.ts`]!()).default.map((s) => s.name));
      expect(names.filter((n) => !has.has(n)), page).toEqual([]);
    }
  });

  it('allows nothing for a view that is no longer measured', () => {
    const views = JSON.parse(fs.readFileSync(path.join(LINT, 'page-look.views.json'), 'utf8')) as Record<string, string[]>;
    const measured = new Set(['_frame/menu', ...Object.entries(views).flatMap(([page, names]) => names.map((n) => `${page}/${n}`))]);
    const allowed = Object.values(look.readBaseline()).flatMap((at) => Object.keys(at));
    expect(allowed.length).toBeGreaterThan(0);
    expect(allowed.filter((place) => !measured.has(place.slice(0, place.indexOf('@'))))).toEqual([]);
  });
});
