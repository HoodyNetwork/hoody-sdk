import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

type Site = { rule: string; level: 'stop' | 'hint'; message: string; file: string; line: number; column: number };
type Table = Record<string, Record<string, Record<string, number>>>;
type Parts = Record<string, string>;
const R = createRequire(import.meta.url)('../../scripts/lint/page-rules.cjs') as {
  inspect(file: string, code: string, parts?: Parts, measures?: unknown[]): Site[];
  partsFor(text: string): Parts;
  repeated(measures: unknown[]): { hits: Site[] };
  judge(now: Table, rows: Table, selected?: Set<string>, against?: boolean): { errors: string[]; falls: string[]; lower: Table };
  similar(a: string, b: string): boolean;
  applyExceptions(sites: Site[], list: unknown[]): Site[];
};

const pre = `import { Section, SettingRow as R, SettingSwitch as S, Button as B, Facts as F,
  ValueRow, SwitchRow, TextField, EmptyState as E, DataTable, type ActionSpec as A } from '@kit';
`;
const css = 'src/pages/p/a.css';
const tsx = 'src/pages/p/a.tsx';
const section = (child: string) => `<Section><S isSelected={on} />${child}</Section>`;
const mutants: Record<string, [string[], string[]]> = {
  'page.ownLayout': [
    ['.a { min-inline-size: 9ch }', '.a { --u: calc(1ch + var(--x)) }', '.a { @media (width > 1px) { display:inline-grid } }',
      '.a { padding-block: var(--sp-2) }', '.a { border: 1px solid red }'],
    ['.a { width:auto; margin:0 0px; gap:initial; border:none; flex:unset }', '.a { min-inline-size:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }',
      '.a { --c: rgb(50% 0% 10%); display:block; color:var(--c) }',
      '.a { border-color:var(--line); border-top-color:red; border-inline-start-color:red }',
      '.a { position:static; letter-spacing:normal; font-weight:normal; flex-wrap:nowrap; align-items:normal; border:revert }'],
  ],
  'page.inlineLayout': [
    ['<i style={{paddingTop: 4}}/>', 'const s = {columnGap: "1em"}; <i style={s}/>', '<i style={ok ? {"max-width": 9} : {}}/>',
      'const s = {display:"inline-flex"}; <i style={{...s}}/>', '<i style={{["--x" as string]: "8ch"}}/>',
      'const w = 8; <i style={{padding: `${w}px`}}/>', '<i style={{marginTop: -4}}/>', '<i style={{width: open ? 9 : w}}/>'],
    ['<i style={{width:0, flex:"none"}}/>', 'const s = {margin: 5}; <i data-s={s}/>', '<i style={{color:"red", overflow:"hidden"}}/>',
      // Worked out while the page runs: a tile's place, a bar's length, a frame's height.
      '<i style={{height: h, top: y, left: x}}/>', '<i style={{width: `${pct}%`, "--pct": `${pct}%`}}/>', '<i style={{height: rows.length * 8}}/>'],
  ],
  'page.partClass': [
    ['const C=ok ? B : ValueRow; <C className={s.x}/>', '<B className={s.x}/>', 'const Alias = B; <Alias style={s}/>', '<B {...(x ? {className:s.x} : {})}/>',
      'import * as K from "@kit"; <K.Drawer style={{}}/>'],
    ['<button className={s}/>', 'function f(B: any) {return <B className={s}/>}', 'import { Button } from "elsewhere"; <Button style={s}/>',
      '<B className={undefined}/>'],
  ],
  'part.factsInRow': [
    ['<R><F items={ok ? [x] : []}/></R>', '<R><F items={[x]}/></R>', 'const items = [x] as const; <R><F items={items}/></R>', 'const f = <F items={[x]}/>; <R>{ok ? f : null}</R>'],
    ['<R><F items={[x,y]}/></R>', '<R><F items={[...xs]}/></R>', '<><R/><F items={[x]}/></>'],
  ],
  'part.labelTwice': [
    ['<R label={t("a")}><F items={[{label:t(\'a\')}]} /></R>', 'const x = t("a"); const y = x; <ValueRow label={x}><TextField label={y}/></ValueRow>',
      '<S label="a">{ok ? <TextField label="a"/> : null}</S>', '<SwitchRow name="a"><TextField label={"a"}/></SwitchRow>'],
    ['<><Section><R label="a"/></Section><Section><TextField label="a"/></Section></>', '<R label="a"><TextField label="b"/></R>',
      '<R label="a"><F items={[{label:"a"}, {label:"b"}]}/></R>', 'const x="a"; <R label={x}>{(x) => <TextField label={x}/>}</R>'],
  ],
  'part.offButShown': [
    [section('<B disabledReason={!on ? why : undefined}/>'), 'const live=on; const reason=!live && why; ' + section('<B disabledReason={reason}/>'),
      '<Section><SwitchRow isOn={on}/>{ready ? <DataTable empty={<E/>}/> : null}</Section>', section('<E/>'),
      'const a:A={disabledReason:on ? undefined : why}; <Section actions={{primary:a}}><S isSelected={on}/></Section>',
      '<Section><S isSelected={on || justOn}/>{ready && <DataTable empty={<E/>}/>}</Section>',
      '<Section><S isSelected={on ?? false}/>{(ready === false) && <E/>}</Section>'],
    ['on && <Section><SwitchRow isOn={on}/><E/></Section>', section('{on && <E/>}'), section('<B disabledReason={busy ? why : undefined}/>'), '<><Section><S isSelected={on}/></Section><Section><E/></Section></>',
      'const ready = on && ok; ' + section('{ready ? <DataTable empty={<E/>}/> : null}'), section('<SwitchRow isOn={other}><E/></SwitchRow>'),
      section('<B isDisabled={on}/>'), section('<Section><E/></Section>'), section('{on && <B isDisabled={!on}/>}'),
      // The switch also shows a value that is just being set; the rows are in sight when there are some, else only while it is on.
      '<Section><S isSelected={on || justOn}/>{(rows.length > 0 || (on && read)) && <DataTable empty={<E/>}/>}</Section>',
      '<Section><S isSelected={next ?? on}/>{on && <E/>}</Section>'],
  ],
  'part.offNoWay': [
    [section('<B isDisabled={!on}/>'), 'const why=on ? undefined : t("off"); ' + section('<B disabledReason={why}/>'),
      'const a:A={...(!on ? {disabledReason:t("off")} : {})}; <Section actions={{secondary:[a]}}><S isSelected={on}/></Section>'],
    ['<B isDisabled={false}/>', '<B isDisabled={busy} disabledReason={why} waitsFor="work"/>', '<B/>',
      '<B disabledReason={why} waitsFor={{label:t("go"),href:next}}/>', '<S isDisabled={busy}/>'],
  ],
  'kit.rawLayout': [
    ['.a{width:12px}', '.b{margin:var(--gap) 1em}', '.c{font-size:var(--size, 9pt)}'],
    ['.a{gap:var(--sp-1)}', '.b{width:calc(2 * var(--size))}', '.b{margin:0}'],
  ],
};
for (const [rule, [red, green]] of Object.entries(mutants)) {
  const matches = (example: string) => {
    const file = rule === 'kit.rawLayout' ? 'src/kit/a.css' : rule === 'page.ownLayout' ? css : tsx;
    return R.inspect(file, file === tsx ? pre + example : example).filter(s => s.rule === rule);
  };
  describe(rule, () => {
    it.each(red)('finds %s', example => {
      expect(matches(example)).toHaveLength(1);
    });
    it.each(green)('leaves %s alone', example => expect(matches(example)).toEqual([]));
  });
}

it.each(['<B disabledReason={why}/>', '<B isDisabled/>', 'const a:A={disabledReason:why};'])('only hints for %s', example => {
  expect(R.inspect(tsx, pre + example).map(h => [h.rule, h.level])).toEqual([['part.offNoWay', 'hint']]);
});
// The code alone can't tell whether these really wait for the switch. They may only stop a page once all of them stay unmarked.
it.each([
  '<B isDisabled={!on && !saved} disabledReason={why}/>',
  '<B isDisabled={busy} disabledReason={on ? "Recording" : "Saving"}/>',
  '{items.length === 0 ? <E/> : items}',
])('never stops a page for %s beside a switch', example => {
  expect(R.inspect(tsx, pre + section(example)).filter(h => h.level === 'stop')).toEqual([]);
});
it('follows both custom properties behind a measurement', () => {
  expect(R.inspect(css, '.a{--n:9; --w:calc(var(--n)*1ch); width:var(--w)}').map(h => h.column)).toEqual([4, 11, 35]);
});
it('names value exports only', () => {
  const parts = R.partsFor('export { SettingRow, type ValueRow, SwitchRow, type FormRow, FieldRow } from "./kit"');
  expect(parts.ValueRow).toBe('SettingRow');
  expect(parts.FormRow).toBe('FieldRow');
  expect(R.inspect(tsx, pre + section('<B isDisabled={!on}/>'), parts)[0]?.message).toContain('<SwitchRow name=');
});

describe('kit.repeatedLayout', () => {
  const shared = (a: string, b: string, sameFile = false) => {
    const values: unknown[] = [];
    R.inspect('src/kit/a.css', a, undefined, values);
    R.inspect(sameFile ? 'src/kit/a.css' : 'src/kit/b.css', b, undefined, values);
    return R.repeated(values).hits;
  };
  it.each(['.row{gap:2px}', '.row{padding:var(--sp-1)}', '.row{max-width:50%}'])('groups %s', s => {
    expect(shared(s, s).map(h => h.level)).toEqual(['hint', 'hint']);
  });
  it.each(['.line{gap:2px}', '.row{gap:3px}', '.row{width:2px}'])('distinguishes %s', s => {
    expect(shared('.row{gap:2px}', s)).toEqual([]);
  });
  it('needs two files', () => expect(shared('.a{gap:2px}', '.a{gap:2px}', true)).toEqual([]));
});

it('lowers only old rows and compares the submitted table independently', () => {
  const old = { 'page.ownLayout': { [css]: { gap: 2 } } };
  const now = { 'page.ownLayout': { [css]: { gap: 1 }, 'src/pages/p/b.css': { margin: 3 } } };
  // The new file's margin, and who moves the numbers if it is an old file under a new name.
  expect(R.judge(now, old).errors).toEqual([
    expect.stringContaining('b.css margin rose from 0 to 3'),
    expect.stringMatching(/b\.css is not in the list yet.*renamed or split.*whoever joins the changes moves its numbers/),
  ]);
  expect(R.judge(now, old).falls).toHaveLength(1);
  expect(R.judge(now, old).lower).toEqual({ 'page.ownLayout': { [css]: { gap: 1 } } });
  expect(R.judge(now, old, undefined, true).errors).toHaveLength(1);
  // Hints never stop, against live neither.
  expect(R.judge({ 'part.labelTwice': { [tsx]: { Facts: 4 } } }, {}).errors).toEqual([]);
  expect(R.judge({ 'part.labelTwice': { [tsx]: { Facts: 4 } } }, {}, undefined, true).errors).toEqual([]);
});
it('allows small edits in a move and rejects a replacement', () => {
  const a = Array.from({length: 24}, (_, i) => `.c${i} { padding: ${i}px }`).join('\n');
  expect(R.similar(a, a.replace('12px', '13px'))).toBe(true);
  expect(R.similar(a, a.replaceAll('padding', 'gap'))).toBe(false);
});
it('requires a real reason, file and match for every exception', () => {
  const hits = R.inspect(css, '.x { gap:2px }');
  const entry = { path: css, rule: 'page.ownLayout', reason: 'The map projects points to screen coordinates.' };
  expect(R.applyExceptions(hits, [entry])).toEqual([]);
  for (const change of [{ reason: '  ' }, { path: tsx }, { rule: 'page.inlineLayout' }]) {
    expect(() => R.applyExceptions(hits, [{ ...entry, ...change }])).toThrow();
  }
});
