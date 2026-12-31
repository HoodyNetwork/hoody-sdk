import { createRequire } from 'node:module';
import { expect, it } from 'vitest';

type Table = Record<string, Record<string, Record<string, number>>>;
type Site = { rule: string; kind: string; level: string; message: string };
const R = createRequire(import.meta.url)('../../scripts/lint/page-rules.cjs') as {
  inspect(file: string, code: string): Site[];
  count(sites: Site[]): Table;
  judge(now: Table, rows: Table, files?: Set<string>, against?: boolean): { errors: string[]; falls: string[]; lower: Table };
  validate(rows: unknown): Table;
  remap(rows: Table, paths: Map<string, string>): Table;
};
const css = 'src/pages/p/a.css', tsx = 'src/pages/p/a.tsx', rule = 'page.ownLayout';
const counts = (declarations: string, path = css) => R.count(R.inspect(path, '.x{' + declarations + '}'));
const growth = (before: string, after: string) => R.judge(counts(after), counts(before)).errors.join('\n');
const jsx = (code: string) => R.inspect(tsx, 'import {Button as B, Facts, SettingRow, EmptyState, type ActionSpec} from "@kit"; ' + code);

it('blocks swapping gap for padding at the same total', () => {
  expect(growth('gap:1em', 'padding:1em')).toMatch(/padding.*0.*1.*does not/i);
});
it('blocks replacing two gaps with one margin', () => {
  expect(growth('gap:1em;gap:2em', 'margin:1em')).toMatch(/margin.*0.*1/);
});
it('counts renamed variables in one kind', () => {
  expect(counts('--New:1em')[rule]?.[css]).toEqual({ '--*': 1 });
  expect(growth('--old:1em', '--New:1em')).toBe('');
});
it.each([
  ['padding-left', 'padding-inline-start'], ['margin-bottom', 'margin-block-end'],
  ['width', 'inline-size'], ['max-height', 'max-block-size'], ['right', 'inset-inline-end'],
  ['border-left-width', 'border-inline-start-width'], ['border-bottom-right-radius', 'border-end-end-radius'],
])('pairs %s only with %s', (physical, logical) => {
  expect(counts(physical + ':1em')[rule]?.[css]).toEqual({ [logical]: 1 });
  expect(growth(physical + ':1em', logical + ':1em')).toBe('');
  expect(growth(logical + ':1em', physical + ':1em')).toBe('');
});
it('keeps shorthands and different edges separate', () => {
  expect(growth('padding:1em', 'padding-block:1em;padding-inline:1em')).toMatch(/padding-inline.*0.*1/);
  expect(growth('padding-left:1em', 'padding-right:1em')).toMatch(/padding-inline-end.*0.*1/);
});
it('lowers only the falling kind and stops a later rise', () => {
  const old = counts('gap:1em;gap:2em;padding:3em'), now = counts('gap:1em;padding:3em');
  const { lower } = R.judge(now, old);
  expect(lower[rule]?.[css]).toEqual({ gap: 1, padding: 1 });
  expect(R.judge(now, lower).errors).toEqual([]);
  expect(R.judge(old, lower).errors.join()).toMatch(/gap.*1.*2/);
  expect(R.judge(now, old, undefined, true).errors).toEqual([]);
});
it('says that a number fell, without stopping whoever took the site out', () => {
  const { errors, falls } = R.judge(counts('gap:1em'), counts('gap:1em;gap:2em;padding:3em'));
  expect(errors).toEqual([]);
  expect(falls.join('\n')).toMatch(/gap fell from 2 to 1, and --pages --lower writes the new number\.\n.*padding fell from 1 to 0/);
});
it('carries all kinds through a move and checks new kinds against live', () => {
  const path = 'src/pages/p/b.css';
  const live = R.remap(counts('gap:1em;padding:1em'), new Map([[css, path]]));
  expect(R.judge(counts('gap:1em;padding:1em', path), live).errors).toEqual([]);
  expect(R.judge(counts('gap:1em;margin:1em', path), live, undefined, true).errors.join()).toMatch(/margin.*0.*1/);
});
it('rejects numeric file rows with a migration message', () => {
  expect(() => R.validate({ [rule]: { [css]: 1 } })).toThrow(/old baseline.*seed\.cjs/i);
});
it('uses CSS names, resolved parts and action descriptors', () => {
  const sites = jsx('const a:ActionSpec={disabledReason:why}; <><B className={c} isDisabled/><i style={{paddingLeft:2}}/><SettingRow label="x"><Facts label="x" items={[x]}/></SettingRow></>');
  const table = R.count(sites);
  expect(table['page.inlineLayout']?.[tsx]).toEqual({ 'padding-inline-start': 1 });
  expect(table['page.partClass']?.[tsx]).toEqual({ Button: 1 });
  expect(table['part.factsInRow']?.[tsx]).toEqual({ Facts: 1 });
  expect(table['part.labelTwice']?.[tsx]).toEqual({ Facts: 1 });
  expect(table['part.offNoWay']?.[tsx]).toEqual({ action: 1, Button: 1 });
});
it('never gates kit growth, including submitted counts', () => {
  const kit = { 'kit.rawLayout': { 'src/kit/a.css': { gap: 3 } } };
  expect(R.judge(kit, {}, undefined, true).errors).toEqual([]);
});
it('distinguishes missing reasons and reasons that need a next step', () => {
  const missing = jsx('<B isDisabled/>')[0]!.message;
  const given = jsx('<B isDisabled disabledReason={why}/>')[0]!.message;
  expect(missing).toMatch(/missing/i);
  expect(given).toMatch(/next.*press/i);
  for (const message of [missing, given]) {
    expect(message).toContain('<Button isDisabled disabledReason="Choose a computer first"');
    expect(message).not.toContain('Show it when ready');
  }
});
it('uses a labelled kit field inside FieldRow', () => {
  const message = jsx('import {TextField} from "@kit"; <SettingRow label="x"><TextField label="x"/></SettingRow>')[0]!.message;
  expect(message).toContain('import { FieldRow, TextField }');
  expect(message).toContain('<FieldRow><TextField label=');
});

it('distinguishes conditional sets of shared parts without charging for swapping branch order', () => {
  const kind = (choice: string) => jsx('const C = ok ? ' + choice + '; <C className={c}/>')[0]!.kind;
  expect(kind('B : Facts')).toEqual(kind('Facts : B'));
  expect(kind('B : Facts')).not.toEqual(kind('B : SettingRow'));
});
