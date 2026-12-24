// layout.explain / layout.explainGap on a page template's theme props (kit/layouts/annotate.ts): `arrangement` (a theme's
// arrangement of the screen) and `blocks` (the block id each slot prop carries) are ids and data, never words, on the
// six templates that take them. The same props on any other component are read like a prop the rule has never heard of
// (a gap when unreadable), and the slot props beside them stay measured: the mutant (rule off) loses its hit.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

type Hit = { rule: string; file: string; scope: string; line: number; msg: string };
type Detector = { scan(files: Record<string, string>, opts?: { disabled?: string[] }): { hits: Hit[] } };
const A = createRequire(import.meta.url)('../../scripts/lint/anatomy.cjs') as Detector;

const TEMPLATES = ['DetailPage', 'ListDetailPage', 'TablePage', 'SettingsPage', 'WizardPage', 'RailPane'] as const;
const KIT: Record<string, string> = {
  'kit/index.ts': ["export * from './layouts/Layouts';", "export * from './overlays/Overlays';", "export * from './strings';"].join('\n'),
  'kit/strings.ts': 'export function useStrings(table: any) { return (k: string, v?: any) => k; }',
  'kit/layouts/Layouts.tsx': TEMPLATES.map((n) => `export function ${n}(p: any) { return <main>{p.children}</main>; }`).join('\n'),
  'kit/overlays/Overlays.tsx': 'export function Drawer(p: any) { return <aside>{p.children}</aside>; }',
};
const chars = (n: number) => 'abcdefghi '.repeat(Math.ceil(n / 10)).slice(0, n - 1) + 'z';
const L = { long: chars(300) };
const HEAD = `import { ${TEMPLATES.join(', ')}, Drawer, useStrings } from '@kit';\nimport strings from './strings.en.json';\n`;
const view = (body: string) => `${HEAD}export function V({ arr, c }: any) { const t = useStrings(strings);\n ${body} }`;

function scan(page: string, disabled: string[] = []) {
  const files = { ...KIT, 'pages/x/strings.en.json': JSON.stringify(L), 'pages/x/view.tsx': page };
  return A.scan(files, { disabled }).hits.filter((h) => h.file.startsWith('pages/'));
}
const explain = (hits: Hit[]) => hits.filter((h) => h.rule === 'layout.explain');
const gaps = (hits: Hit[]) => hits.filter((h) => h.rule === 'layout.explainGap');
const THEME = `arrangement={arr} blocks={{ notice: 'x.notice', faq: c ? 'x.faq' : 'x.questions' }}`;

describe('a template\'s arrangement and blocks', () => {
  for (const name of TEMPLATES) {
    it(`${name}: arrangement and blocks are never a gap or a hit`, () => {
      const hits = scan(view(`return <${name} header={{ title: 'D' }} ${THEME} />;`));
      expect([...explain(hits), ...gaps(hits)]).toEqual([]);
      // labels by kind on these templates: even a value the walk would measure or could not read counts for nothing
      const any = scan(view(`return <${name} header={{ title: 'D' }} arrangement={t('long')} blocks={screen(c)} />;`));
      expect([...explain(any), ...gaps(any)]).toEqual([]);
    });
    it(`${name}: the slot props beside them stay measured (and the mutant with the rule off loses the hit)`, () => {
      const page = view(`return <${name} header={{ title: 'D' }} ${THEME} footNote={t('long')} />;`);
      expect(explain(scan(page))).toHaveLength(2);
      expect(explain(scan(page, ['layout.explain']))).toEqual([]);
    });
  }
  it('on another component the same props are read like an unknown one (vista): text there is a gap', () => {
    const of = (an: string, value: string) => {
      const h = scan(view(`return <Drawer overlayId="d" isOpen title="D" ${an}={${value}} />;`));
      return [explain(h).length, gaps(h).length];
    };
    for (const an of ['arrangement', 'blocks']) {
      for (const value of ["t('long')", 'screen(c)', 'arr']) expect(of(an, value), `${an}=${value}`).toEqual(of('vista', value));
      expect(of(an, "t('long')")[1], an).toBe(1);
    }
  });
});

// A call around a template's list prop (an ordering helper over the arrangement, a .filter) once turned every entry's
// measured text into one gap: a page that wrapped its tabs lost 18 hits for 1. The entries written into the call are
// still measured now; the gap for what the call returns stays. The mutant (entries not read) is the old reading.
describe('a call around a template list prop', () => {
  const LIST = "[{ id: 'a', label: 'A', content: <p>{t('long')}</p> }, { id: 'b', label: 'B', content: <div><p>{t('long')}</p></div> }]";
  const HEAD2 = `${HEAD}import { inOrder } from './order';\n`;
  const page2 = (body: string) => `${HEAD2}const keep = (x: any) => x;\nexport function V({ arr, c }: any) { const t = useStrings(strings);\n ${body} }`;
  const scan2 = (page: string) =>
    A.scan({ ...KIT, 'pages/x/strings.en.json': JSON.stringify(L), 'pages/x/order.ts': 'export function inOrder(a: any, s: string, x: any) { return x; }', 'pages/x/view.tsx': page }).hits.filter((h) => h.file === 'pages/x/view.tsx');
  const measured = (hits: Hit[]) => explain(hits).map((h) => h.msg).sort();
  for (const [tpl, prop] of [['DetailPage', 'tabs'], ['SettingsPage', 'sections'], ['WizardPage', 'steps']] as const) {
    const of = (value: string) => scan2(page2(`return <${tpl} header={{ title: 'D' }} ${prop}={${value}} />;`));
    it(`${tpl} ${prop}: an imported call, a local call and a .filter measure the entries they are given, beside one gap`, () => {
      const lit = of(LIST);
      expect(gaps(lit)).toEqual([]);
      expect(explain(lit).length).toBeGreaterThan(0);
      for (const v of [`inOrder(arr, '${prop}', ${LIST})`, `keep(${LIST})`, `${LIST}.filter(Boolean)`, `${LIST}.slice(0, 1)`]) {
        const h = of(v);
        expect(measured(h), v).toEqual(measured(lit));
        expect(gaps(h).map((g) => g.msg), v).toEqual([expect.stringContaining(`the ${prop} list cannot be read`)]);
      }
    });
    it(`${tpl} ${prop}: a .map's receiver is data, not entries (a gap only), and a call given no list is a gap only`, () => {
      const rows = `[{ id: 'a', label: t('long') }]`;
      for (const v of [`${rows}.map((r) => ({ id: r.id, label: 'x', content: <p /> }))`, 'inOrder(arr, c, c)']) {
        const h = of(v);
        expect(explain(h), v).toEqual([]);
        expect(gaps(h), v).toHaveLength(1);
      }
    });
  }
});
