// A strict section's data state: AnatomySection and SubSection draw `state` through the kit's
// StateBody, which shows notHere as an EmptyState, so an inline state={{ kind: 'notHere', title, body, action }} on them is read
// like the same state on DetailPage and ListDetailPage: its body counts as an EmptyState's does, its title and action are labels.
// Neither reports "authored text in the state prop, which the rule does not know" (layout.explainGap).
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

type Hit = { rule: string; file: string; msg: string };
const A = createRequire(import.meta.url)('../../scripts/lint/anatomy.cjs') as {
  scan(files: Record<string, string>, opts?: { disabled?: string[] }): { hits: Hit[] };
};

const KIT: Record<string, string> = {
  'kit/index.ts': ["export * from './layouts/anatomy/Section';", "export * from './misc/Misc';", "export * from './strings';"].join('\n'),
  'kit/strings.ts': 'export function useStrings(table: any) { return (k: string, v?: any) => k; }',
  'kit/layouts/anatomy/Section.tsx': [
    'export function AnatomySection(p: any) { return <section>{p.children}</section>; }',
    'export function SubSection(p: any) { return <section>{p.children}</section>; }',
  ].join('\n'),
  'kit/misc/Misc.tsx': [
    'export function Stack(p: any) { return <div>{p.children}</div>; }',
    'export function ComputerReads(p: any) { return <div />; }',
    'export function ItemList(p: any) { return <ul />; }',
  ].join('\n'),
};
const HEAD = "import { AnatomySection, SubSection, Stack, useStrings } from '@kit';\nimport strings from './strings.en.json';\n";
const T = 'const t = useStrings(strings);\n';
/** `n` characters of text (one word per 10, so normalization keeps the length) */
const chars = (n: number) => 'abcdefghi '.repeat(Math.ceil(n / 10)).slice(0, n - 1) + 'z';
const table = { title: chars(300), short: chars(100), long: chars(300), go: chars(40), s: 'Section' };

function run(inner: string, pre = '') {
  const files = { ...KIT, 'pages/x/strings.en.json': JSON.stringify(table), 'pages/x/view.tsx': `${HEAD}export function V(p: any) { ${T} ${pre} return ${inner}; }\n` };
  const hits = A.scan(files).hits.filter((h) => h.file.startsWith('pages/'));
  return { e: hits.filter((h) => h.rule === 'layout.explain').length, g: hits.filter((h) => h.rule === 'layout.explainGap').length };
}

describe('a strict section state: state={{ kind, title, body }} on AnatomySection and SubSection', () => {
  for (const name of ['AnatomySection', 'SubSection'] as const) {
    const open = `<${name} id="x" title={t('s')} `;
    const close = ` />`;
    it(`${name}: a short body and a long title are clean, with no gap`, () => {
      expect(run(`${open}state={{ kind: 'notHere', title: t('title'), body: t('short') }}${close}`)).toEqual({ e: 0, g: 0 });
    });
    it(`${name}: an action is a label, not a gap`, () => {
      expect(run(`${open}state={{ kind: 'notHere', icon: 'computer', title: t('short'), body: t('short'), action: { id: 'a', label: t('go'), onPress: () => {} } }}${close}`)).toEqual({ e: 0, g: 0 });
    });
    it(`mutant: ${name} with a 300 character body is over budget, as an EmptyState's would be`, () => {
      expect(run(`${open}state={{ kind: 'notHere', title: t('short'), body: t('long') }}${close}`)).toEqual({ e: 2, g: 0 });
    });
    it(`control: ${name} with a spread in its state is a gap`, () => {
      expect(run(`${open}state={{ ...p, body: t('short') }}${close}`).g).toBe(1);
    });
    it(`control: ${name} with its state in a variable is a gap`, () => {
      expect(run(`${open}state={s}${close}`, "const s = { kind: 'notHere' as const, title: t('title'), body: t('short') };").g).toBe(1);
    });
  }
  it('control: the same inline state on another component keeps the gap', () => {
    expect(run(`<Stack state={{ kind: 'notHere', title: t('short'), body: t('short') }} />`).g).toBe(1);
  });
});

// The read-failure notice (kit ComputerReads) is a notice above rows that still work. As the whole body of an anatomy section it
// is the section's failed state: layout.state, fixed with state={{ kind: 'readFailed', failures }} (the kit draws the same notice).
describe('layout.state: ComputerReads as the whole body of an anatomy section', () => {
  const states = (inner: string, pre = '') => {
    const files = { ...KIT, 'pages/x/strings.en.json': JSON.stringify(table), 'pages/x/view.tsx': `${HEAD.replace('Stack,', 'Stack, ComputerReads, ItemList,')}${pre}export function V(p: any) { ${T} return ${inner}; }\n` };
    return A.scan(files).hits.filter((h) => h.file === 'pages/x/view.tsx' && h.rule === 'layout.state').map((h) => h.msg.split(':')[0]);
  };
  const reads = "<ComputerReads failures={[{ id: 'a', error: p.e }]} />";
  for (const name of ['AnatomySection', 'SubSection'] as const) {
    it(`mutant: the only child of ${name}, directly or as a branch of a condition or &&, is a hit`, () => {
      const hit = [`ComputerReads as the whole body of <${name}>`];
      expect(states(`<${name} id="x" title="s">${reads}</${name}>`)).toEqual(hit);
      expect(states(`<${name} id="x" title="s">{p.failed ? (${reads}) : <ItemList />}</${name}>`)).toEqual(hit);
      expect(states(`<${name} id="x" title="s">{p.failed && ${reads}}</${name}>`)).toEqual(hit);
    });
    it(`control: ${name} with its readFailed state, or the notice above rows that still show, is clean`, () => {
      expect(states(`<${name} id="x" title="s" state={{ kind: 'readFailed', failures: [{ id: 'a', error: p.e }] }}><ItemList /></${name}>`)).toEqual([]);
      expect(states(`<${name} id="x" title="s">${reads}<ItemList /></${name}>`)).toEqual([]);
      expect(states(`<${name} id="x" title="s"><Stack>${reads}</Stack></${name}>`)).toEqual([]);
    });
  }
  it('mutant: through a local wrapper that hands its children to a section', () => {
    const wrap = "function Sec({ children }: any) { return <AnatomySection id=\"x\" title=\"s\">{children}</AnatomySection>; }\n";
    expect(states(`<Sec>${reads}</Sec>`, wrap)).toEqual(['ComputerReads as the whole body of <Sec> (an anatomy section)']);
    const other = 'function Box({ children }: any) { return <Stack>{children}</Stack>; }\n';
    expect(states(`<Box>${reads}</Box>`, other)).toEqual([]);
  });
  it('control: the notice on its own, outside any section (a page notice), is not a state', () => {
    expect(states(reads)).toEqual([]);
  });
});

// Where no section holds it: the notice as one alternative of what a part shows, beside a kit state (EmptyState, ErrorState,
// Skeleton) the rule already counts, replaces the content like them. It is the same debt (layout.state) until a kit holder with a
// `state` takes it; above rows that still show it is a notice.
describe('layout.state: ComputerReads replacing the content beside kit states', () => {
  const KS = { ...KIT, 'kit/misc/Misc.tsx': `${KIT['kit/misc/Misc.tsx']}\nexport function ErrorState(p: any) { return <div />; }\nexport function Skeleton(p: any) { return <div />; }\nexport function Widget(p: any) { return <div>{p.children}</div>; }` };
  const states = (body: string) => {
    const files = { ...KS, 'pages/x/view.tsx': `import { ComputerReads, ErrorState, Skeleton, ItemList, Stack, Widget } from '@kit';\nexport function V(p: any) { ${body} }\n` };
    return A.scan(files).hits.filter((h) => h.file === 'pages/x/view.tsx' && h.rule === 'layout.state').map((h) => h.msg.split(':')[0]);
  };
  const reads = "<ComputerReads failures={[{ id: 'a', error: p.e }]} />";
  const notice = 'ComputerReads replaces the content beside kit states (EmptyState, ErrorState, Skeleton)';
  const err = 'ErrorState outside a Widget or a Section\'s state';
  it('mutant: a return beside a return of a kit state (Tools), also in a fragment with another part', () => {
    expect(states(`if (p.failed) return ${reads}; if (p.bad) return <ErrorState error={p.e} />; return <ItemList />;`)).toEqual([notice, err]);
    expect(states(`if (p.failed) return <>{p.dialogs}${reads}</>; if (p.loading) return <div><Skeleton /></div>; return <ItemList />;`)).toEqual([notice, 'Skeleton outside a Widget or a Section\'s state']);
  });
  it('mutant: a value of a name another assignment sets to a kit state (Find)', () => {
    expect(states(`let body; if (p.loading) body = <Skeleton />; else if (p.failed) { body = ${reads}; } else body = <ItemList />; return <Stack>{body}</Stack>;`)).toEqual(['Skeleton outside a Widget or a Section\'s state', notice]);
  });
  it('mutant: a condition whose other branch is a kit state (scripts), wherever the condition sits', () => {
    expect(states(`return <Stack>{p.silent ? ${reads} : <ErrorState error={p.e} />}</Stack>;`)).toEqual([notice, err]);
    expect(states(`return p.failed ? ${reads} : <ErrorState error={p.e} />;`)).toEqual([notice, err]);
    expect(states(`const shown = p.failed ? <ErrorState error={p.e} /> : ${reads}; return <Stack>{shown}</Stack>;`)).toEqual([err, notice]);
  });
  it('control: in a fragment that also draws content, it is a notice above that content (a fragment with only other parts is climbed)', () => {
    expect(states(`if (p.loading) return <Skeleton />; return <>{p.failed && ${reads}}<ItemList /></>;`)).toEqual(['Skeleton outside a Widget or a Section\'s state']);
    expect(states(`if (p.loading) return <Skeleton />; return <>${reads}<ItemList /></>;`)).toEqual(['Skeleton outside a Widget or a Section\'s state']);
    expect(states(`if (p.loading) return <Skeleton />; return <>{p.dialogs}${reads}</>;`)).toEqual(['Skeleton outside a Widget or a Section\'s state', notice]);
  });
  it('control: a state a Widget holds is not a state beside it', () => {
    expect(states(`if (p.loading) return <Widget><Skeleton /></Widget>; if (p.failed) return ${reads}; return <ItemList />;`)).toEqual([]);
    expect(states(`return <Stack>{p.failed ? ${reads} : <Widget><ErrorState error={p.e} /></Widget>}</Stack>;`)).toEqual([]);
  });
  it('control: beside no kit state, above rows that still show, or inside a Widget, it is a notice', () => {
    expect(states(`if (p.failed) return ${reads}; return <ItemList />;`)).toEqual([]);
    expect(states(`if (p.bad) return <ErrorState error={p.e} />; return <Stack>${reads}<ItemList /></Stack>;`)).toEqual([err]);
    expect(states(`return <Widget>{p.failed ? ${reads} : <ErrorState error={p.e} />}</Widget>;`)).toEqual([]);
    expect(states(`if (p.bad) return <Widget><ErrorState error={p.e} /></Widget>; return <Widget>${reads}</Widget>;`)).toEqual([]);
  });
});
