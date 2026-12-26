// The kit's StateBody draws a `state` where no Section holds it. layout.state counts it like the
// EmptyState, ErrorState or Skeleton it draws, unless it is proven to be all that a drawer, a detail pane, a tab or a page
// shows: else any counted state could be renamed into it and the count would fall with nothing repaired.
// Every proven shape has a control beside it that keeps the hit.
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

type Hit = { rule: string; file: string; msg: string };
const A = createRequire(import.meta.url)('../../scripts/lint/anatomy.cjs') as {
  scan(files: Record<string, string>, opts?: { disabled?: string[] }): { hits: Hit[] };
};

const box = (name: string) => `export function ${name}(p: any) { return <div>{p.children}</div>; }`;
const KIT: Record<string, string> = {
  'kit/index.ts': "export * from './layouts/anatomy/Section';\nexport * from './layouts/anatomy/StateBody';\nexport * from './misc/Misc';",
  'kit/layouts/anatomy/Section.tsx': [box('AnatomySection'), box('SubSection')].join('\n'),
  'kit/layouts/anatomy/StateBody.tsx': 'export function StateBody(p: any) { return <div />; }',
  'kit/misc/Misc.tsx': ['Drawer', 'ConfirmDialog', 'PageFrame', 'PageHeader', 'DetailHeader', 'ListDetailPage', 'DetailPage', 'DataTable', 'Widget', 'Stack', 'Facts', 'Band'].map(box).join('\n'),
};
const HEAD = "import { AnatomySection, SubSection, StateBody, Drawer, ConfirmDialog, PageFrame, PageHeader, DetailHeader, ListDetailPage, DetailPage, DataTable, Widget, Stack, Facts, Band } from '@kit';\n";
const S = "<StateBody state={{ kind: 'notHere' }} />";
/** How many StateBody of a page's files are counted; `src` is view.tsx, `more` other files of the page. */
const counted = (src: string, more: Record<string, string> = {}) =>
  A.scan({ ...KIT, 'pages/x/view.tsx': HEAD + src, ...Object.fromEntries(Object.entries(more).map(([f, t]) => [`pages/x/${f}`, HEAD + t])) })
    .hits.filter((h) => h.rule === 'layout.state' && h.msg.startsWith('StateBody') && h.file.startsWith('pages/')).length;
const V = (jsx: string, pre = '') => `export function V(p: any) { ${pre} return ${jsx}; }\n`;

describe('layout.state: a StateBody that is a whole body is in place', () => {
  it.each([
    ['a drawer', `<Drawer>${S}</Drawer>`],
    ['one way of a condition, in parentheses', `<Drawer>{p.no ? (${S}) : <Facts />}</Drawer>`],
    ['the right side of &&, in a plain box or a Stack', `<Drawer><div>{p.no && <Stack>${S}</Stack>}</div></Drawer>`],
    ['a page frame under its header', `<PageFrame><PageHeader />${S}</PageFrame>`],
    ["a list page's detail pane", `<ListDetailPage detail={p.no ? ${S} : null} />`],
    ["a detail page's tab", `<DetailPage tabs={[{ id: 'a', content: ${S} }]} />`],
    ['beside a dialog', `<Drawer>${S}<ConfirmDialog /></Drawer>`],
    ['a widget', `<Widget>${S}</Widget>`],
  ])('%s', (_name, jsx) => {
    expect(counted(V(jsx))).toBe(0);
  });
  it('beside parts that show for another value of the same name', () => {
    expect(counted(V(`<PageFrame>{p.l.k === 'a' ? ${S} : null}{p.l.k === 'b' && <Facts />}</PageFrame>`))).toBe(0);
  });
  it('through a const, a function called on the spot and a component, in this file or another', () => {
    expect(counted(V('<Drawer>{body}</Drawer>', `const body = p.no ? ${S} : <Facts />;`))).toBe(0);
    expect(counted(V('<Drawer>{body}</Drawer>', `const body = (() => { if (p.no) return ${S}; return <Facts />; })();`))).toBe(0);
    expect(counted(`function Gone() { return ${S}; }\n${V('<Drawer><Gone /></Drawer>')}`)).toBe(0);
    const pane = { 'Pane.tsx': `export function Pane() { return <><DetailHeader />${S}</>; }` };
    expect(counted(`import { Pane } from './Pane';\n${V('<ListDetailPage detail={d} />', 'const d = p.id ? <Pane /> : null;')}`, pane)).toBe(0);
  });
});

describe('layout.state: controls, a StateBody that is not proven a whole body counts', () => {
  it.each([
    ["a table's empty slot", `<Drawer><DataTable empty={${S}} /></Drawer>`],
    ['beside other content', `<Drawer><Facts />${S}</Drawer>`],
    ['beside a notice that may show with it', `<Drawer>{p.warn ? <Band /> : null}{p.no ? ${S} : null}</Drawer>`],
    ['beside text', `<Drawer>Note ${S}</Drawer>`],
    ['in a Section, which takes the state itself', `<AnatomySection title="a">${S}</AnatomySection>`],
    ['in a Section of a drawer', `<Drawer><SubSection title="a">${S}</SubSection></Drawer>`],
    ["a detail page's own body, which takes the state itself", `<DetailPage>${S}</DetailPage>`],
    ['another prop of a list page', `<ListDetailPage list={${S}} />`],
    ['another entry of a tab', `<DetailPage tabs={[{ id: 'a', note: ${S} }]} />`],
    ['a page component with nothing around it', S],
  ])('%s', (_name, jsx) => {
    expect(counted(V(jsx))).toBe(1);
  });
  it('beside parts that may show at the same time: another name, the same value, or something for every other value', () => {
    expect(counted(V(`<PageFrame>{p.a.k === 'a' ? ${S} : null}{p.b.k === 'b' && <Facts />}</PageFrame>`))).toBe(1);
    expect(counted(V(`<PageFrame>{p.l.k === 'a' ? ${S} : null}{p.l.k === 'a' && <Facts />}</PageFrame>`))).toBe(1);
    expect(counted(V(`<PageFrame>{p.l.k === 'a' ? ${S} : null}{p.l.k === 'b' ? null : <Facts />}</PageFrame>`))).toBe(1);
  });
  it('a const or component with one use that is not a whole body, or a use the check cannot read', () => {
    const G = `function Gone() { return ${S}; }\n`;
    expect(counted(V('<><Drawer>{body}</Drawer><Stack><Facts />{body}</Stack></>', `const body = ${S};`))).toBe(1);
    expect(counted(`${G}${V('<><Drawer><Gone /></Drawer><Stack><Facts /><Gone /></Stack></>')}`)).toBe(1);
    expect(counted(`${G}${V('<Drawer><Gone /></Drawer>')}export const again = Gone;\n`)).toBe(1);
    expect(counted(G)).toBe(1);
    const pane = { 'Pane.tsx': `export function Pane() { return ${S}; }` };
    const use = `import { Pane } from './Pane';\n${V('<Drawer><Pane /></Drawer>')}`;
    expect(counted(use, pane)).toBe(0);
    expect(counted(use, { ...pane, 'other.tsx': `import { Pane } from './Pane';\nexport function O() { return <Stack><Facts /><Pane /></Stack>; }` })).toBe(1);
    expect(counted(use, { ...pane, 'other.tsx': `import { Pane as P } from './Pane';\nexport function O() { return <Stack><Facts /><P /></Stack>; }` })).toBe(1);
    // Taken once more by a lazy import, by its name, as the default, or under a name the check cannot read.
    const lazily = (call: string) => ({ ...pane, 'other.tsx': `const Later = ${call};\nexport function O() { return <Stack><Facts /><Later /></Stack>; }` });
    expect(counted(use, lazily("lazyPanel(() => import('./Pane'), 'Pane')"))).toBe(1);
    expect(counted(use, lazily("lazy(() => import('./Pane').then((m) => ({ default: m.Pane })))"))).toBe(1);
    expect(counted(use, lazily("lazyPanel(load, 'Pane');\nconst load = () => import('./Pane')"))).toBe(1);
    expect(counted(use, lazily("lazyPanel(() => import('./Pane'), 'Other')"))).toBe(0);
    const whole = { 'Pane.tsx': `export default function Pane() { return ${S}; }` };
    expect(counted(`import Pane from './Pane';\n${V('<Drawer><Pane /></Drawer>')}`, { ...whole, 'other.tsx': "export const Later = lazyPanel(() => import('./Pane'), 'default');" })).toBe(1);
  });
  it('in a box that draws a frame of its own, or one whose look cannot be read', () => {
    const css = { 'x.module.css': '.col { display: flex; border-radius: 4px; border: 0; }\n.card { border: 1px solid var(--line); }\n.on { &:hover { background: red; } }\n.as { composes: card; }' };
    const boxed = (attrs: string) => counted(`import s from './x.module.css';\n${V(`<Drawer><div ${attrs}>${S}</div></Drawer>`)}`, css);
    expect(boxed('className={s.col}')).toBe(0);
    expect(boxed('className={cx(s.col, p.big && s.col)} data-a=""')).toBe(0);
    for (const attrs of ['className={s.card}', 'className={cx(s.col, p.on && s.on)}', 'className={s.as}', 'className="card"', 'className={p.look}', 'className={s[p.look]}', 'style={{ border: 1 }}', '{...p}']) expect([attrs, boxed(attrs)]).toEqual([attrs, 1]);
    // A Stack with a class of its own is read the same way.
    const stacked = (attrs: string) => counted(`import s from './x.module.css';\n${V(`<Drawer><Stack ${attrs}>${S}</Stack></Drawer>`)}`, css);
    expect(stacked('gap={2}')).toBe(0);
    expect(stacked('className={s.col}')).toBe(0);
    for (const attrs of ['className={s.card}', 'className={p.look}', '{...p}']) expect([attrs, stacked(attrs)]).toEqual([attrs, 1]);
  });
});

describe('layout.state: an empty state written by hand', () => {
  const hand = (jsx: string) =>
    A.scan({ ...KIT, 'kit/misc/Misc.tsx': `${KIT['kit/misc/Misc.tsx']}\n${box('Icon')}\n${box('RowNote')}`, 'pages/x/view.tsx': `import { Icon, RowNote, Facts } from '@kit';\n${V(jsx)}` })
      .hits.filter((h) => h.rule === 'layout.state').length;
  it('a large Icon beside a RowNote in a plain box counts, also with the note behind a condition', () => {
    expect(hand('<div><Icon name="a" size="lg" /><RowNote>x</RowNote></div>')).toBe(1);
    expect(hand('<div className={p.s}><Icon name="a" size="xl" />{p.a ? <RowNote>x</RowNote> : null}</div>')).toBe(1);
    expect(hand('<div><Icon name="a" size="lg" />{p.a && (<RowNote>x</RowNote>)}</div>')).toBe(1);
  });
  it('controls: a small mark before a note, and a large mark with no note beside it', () => {
    expect(hand('<div><Icon name="a" size="sm" /><RowNote>x</RowNote></div>')).toBe(0);
    expect(hand('<div><Icon name="a" /><RowNote>x</RowNote></div>')).toBe(0);
    expect(hand('<div><Icon name="a" size="lg" /><Facts /></div>')).toBe(0);
  });
});
