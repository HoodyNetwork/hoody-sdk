import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

type Site = { message: string; rule: string; line: number; file: string };
type Parts = Record<string, string>;
const R = createRequire(import.meta.url)('../../scripts/lint/page-rules.cjs') as {
  examples: Parts;
  inspect(file: string, text: string, parts?: Parts): Site[];
  partsFor(text: string): Parts;
  readParts(hub: string): Parts;
  editor(hub: string): (path: string, text: string) => Site[];
  scan(hub: string): { hits: Site[] };
  writeList(file: string, rows: object): void;
  main(args: string[]): void;
};
const file = 'src/pages/p/form.tsx';
const sheet = 'src/pages/p/switch.module.css';
const barrel = 'export { ListRow, SwitchRow, Section, FormRow, PageHeader, ValueRow, Drawer, ListBar, GroupHead, Button } from "./parts"';
const pre = 'import { Switch as S, SearchField as Q, Button as B, Drawer as D } from "@kit"; ';
const parts = R.partsFor(barrel);

it('freezes the groups and exclusions of own layout', () => {
  const groups = [
    'padding:1em', 'min-height:1em', 'grid-template-columns:1fr', 'display:grid',
    'flex:1', 'flex-direction:column', 'flex-wrap:wrap', 'justify-content:center',
    'position:absolute', 'border:solid', 'border-radius:1em', 'box-shadow:1px 1px red',
    'font-size:larger', '--step:2', 'gap:calc(var(--step)*1px)',
  ];
  expect(R.inspect(sheet, '.a{' + groups.join(';') + '}')).toHaveLength(groups.length);
  for (const reset of ['0', '0px', 'none', 'auto', 'normal', 'inherit', 'initial', 'unset', 'revert']) {
    expect(R.inspect(sheet, '.a{padding:' + reset + '}')).toEqual([]);
    expect(R.inspect(file, '<i style={{width:"' + reset + '"}}/>')).toEqual([]);
  }
  expect(R.inspect(file, pre + '<B className={x}/><i style={{flexWrap:"wrap"}}/>').map(h => h.rule))
    .toEqual(['page.partClass', 'page.inlineLayout']);
});

it.each([
  ['xs.map(x => <div $><S /></div>)', 'ListRow'],
  ['xs.map(x => { return <><h1 $ /></> })', 'ListRow'],
  ['xs.map(x => { const other = <h1 $ />; return x })', 'PageHeader'],
  ['<li $><Q /></li>', 'ListRow'],
  ['<tr $ />', 'ListRow'],
  ['<div $><h1 /><S /></div>', 'SwitchRow'],
  ['<h1 $>Title</h1>', 'PageHeader'],
  ['<div $><span/><h1/><h2/></div>', 'PageHeader'],
  ['<div $><h3/><Q /></div>', 'Section'],
  ['<div $><label>Name</label><input/></div>', 'FormRow'],
  ['<label>Key<input $ /></label>', 'FormRow'],
  ['<div $><Q /></div>', 'ListBar'],
  ['<div $><select/><select/></div>', 'ListBar'],
  ['<D><div $><span>Key</span><span>{key}</span></div></D>', 'Drawer'],
  ['<div $><span>Key</span><span>{key}</span></div>', 'ValueRow'],
  ['<div $><div>search switch row label</div></div>', 'Section'],
  ['<><header $><h3>Computers</h3></header>{xs.map(x => <i />)}</>', 'GroupHead'],
])('uses the JSX in %s', (jsx, name) => {
  const code = pre + jsx.replace('$', 'style={{paddingTop:8}}');
  const msg = R.inspect(file, code, parts).find(h => h.rule === 'page.inlineLayout')!.message;
  expect(msg).toContain('paddingTop');
  expect(msg.split('\n').slice(1)).toEqual([`    import { ${name} } from '@kit';`, '    ' + R.examples[name]]);
});

it('handles a mixed barrel, a missing export and classes on renamed public parts', () => {
  const mixed = R.partsFor('export { ListRow, type GroupHead, SettingSwitch, Button, AnatomySection } from "./kit"');
  expect(mixed.SwitchRow).toBe('SettingSwitch');
  expect(mixed.GroupHead).toBe('ListRow');
  const button = R.inspect(file, pre + 'xs.map(x => <B className={c} />)', mixed)[0]!;
  expect(button.message).toContain('Use Button:');
  expect(button.message.split('\n')[2]).not.toContain('className');
  const missing = R.inspect(file, '<h1 style={{width:1}}/>', mixed).find(h => h.rule === 'page.inlineLayout')!.message;
  expect(missing).toContain('HUB-GUIDE.md');
  expect(missing).toContain('How a page is built');
  expect(missing).not.toContain('import');
  for (const [name, code] of Object.entries(R.examples)) {
    expect(code).not.toMatch(/className|\bstyle=|\n/);
    // A head's example is told for its use; that a page hands it to its layout is a rule of its own (page.ownHead).
    expect(R.inspect(file, `import { ${name} } from '@kit'; ${code}`).filter(h => h.rule !== 'page.ownHead')).toEqual([]);
  }
});

it('joins CSS with importers, refreshes changed JSX and groups only CLI output', () => {
  const hub = mkdtempSync(join(tmpdir(), 'page-rules-'));
  const write = (name: string, text: string) => writeFileSync(join(hub, name), text);
  try {
    mkdirSync(join(hub, 'src/pages/p'), { recursive: true });
    mkdirSync(join(hub, 'src/kit'));
    write('src/kit/index.ts', barrel);
    const css = '.title{gap:1em;padding:1px}.row{margin:1em}.unused{width:1em}';
    const start = 'import x from "./switch.module.css"; ';
    write(file, start + '<div className={x.title}><h1/></div>');
    write('src/pages/p/b.tsx', start + '<li className={x["row"]}/>');
    write(sheet, css);
    const edit = R.editor(hub);
    const read = () => edit(join(hub, sheet), css);
    const initial = read();
    expect(R.inspect(sheet, css, R.readParts(hub))).toEqual(initial);
    // The heading the page draws itself is a hit of its own, in its file.
    expect(R.scan(hub).hits.filter(h => h.rule !== 'page.ownHead')).toEqual(initial);
    expect(initial.slice(0, 3).map(h => h.message.split('\n')[1])).toEqual(
      ['PageHeader', 'PageHeader', 'ListRow'].map(name => `    import { ${name} } from '@kit';`));
    expect(initial[3]!.message).toMatch(/No page uses this class\. Delete it\.$/);
    expect(read()[3]!.message).not.toContain('import');
    write(file, start + '<div className={x.title}><input type="search"/></div>');
    expect(edit(join(hub, sheet), '.title{gap:2px}')[0]!.message).toContain('Use ListBar:');
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const exit = process.exitCode;
    try {
      R.main(['--hub', hub, '--files', sheet]);
      const report = log.mock.calls.flat().join('\n');
      expect(report.match(/import \{ ListBar \}/g)).toHaveLength(1);
      expect(report.indexOf('import { ListBar }')).toBeGreaterThan(report.indexOf('sets padding'));
    } finally {
      process.exitCode = exit;
      log.mockRestore();
      err.mockRestore();
    }
  } finally {
    rmSync(hub, { recursive: true, force: true });
  }
});

it('judges one page alone, whatever another page holds', () => {
  const hub = mkdtempSync(join(tmpdir(), 'page-rules-'));
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const exit = process.exitCode;
  const run = (...args: string[]) => {
    process.exitCode = 0;
    err.mockClear();
    R.main(['--hub', hub, ...args]);
    return [process.exitCode, err.mock.calls.flat().join('\n')] as const;
  };
  try {
    for (const dir of ['src/pages/p', 'src/pages/q', 'scripts/lint']) mkdirSync(join(hub, dir), { recursive: true });
    R.writeList(join(hub, 'scripts/lint/page-rules.baseline.json'), {});
    writeFileSync(join(hub, 'scripts/lint/page-rules.kit.baseline.json'), '{}');
    writeFileSync(join(hub, 'scripts/lint/page-rules.raises.json'), '[]');
    writeFileSync(join(hub, 'scripts/lint/page-rules.exceptions.json'), '[]');
    writeFileSync(join(hub, 'src/pages/p/a.css'), '.a{color:red}');
    writeFileSync(join(hub, 'src/pages/q/b.css'), '.b{gap:1em}');
    expect(run('--page', 'p', '--table')).toEqual([0, '']);
    expect(run('--page', 'q', '--table')).toEqual([1, expect.stringContaining('src/pages/q/b.css gap rose from 0 to 1')]);
    expect(run('--pages', '--table')[0]).toBe(1);
    // A stale exception of page q is q's to clear, not p's.
    writeFileSync(join(hub, 'scripts/lint/page-rules.exceptions.json'), JSON.stringify([{ path: 'src/pages/q/gone.css', rule: 'page.ownLayout', reason: 'Drawn from data.', reader: 'Sam', date: '2026-12-28' }]));
    expect(run('--page', 'p', '--table')).toEqual([0, '']);
    expect(() => run('--pages', '--table')).toThrow(/gone\.css\. Take this row out/);
  } finally {
    process.exitCode = exit;
    log.mockRestore();
    err.mockRestore();
    rmSync(hub, { recursive: true, force: true });
  }
});

it.each([
  ['src/pages/p/use.tsx', 'import s from "./switch.module.css"; read(s[name])'],
  ['src/pages/p/use.tsx', 'import s from "./switch.module.css"; const x = {...s}'],
  ['src/pages/p/use.tsx', 'import * as s from "./switch.module.css"; pass(s)'],
  ['src/pages/p/index.ts', 'export { default as styles } from "./switch.module.css"'],
  ['src/pages/p/use.ts', 'import s from "./switch.module.css"; export const map = s'],
  ['src/pages/p/use.css', '.other{composes: spare from "./switch.module.css"}'],
  ['src/pages/p/use.css', '@import "./switch.module.css";'],
  ['src/pages/p/switch.module.css', '.used{composes: spare}'],
])('softens deletion for %s with %s in both scans and the editor', (other, code) => {
  const hub = mkdtempSync(join(tmpdir(), 'page-rules-'));
  try {
    mkdirSync(join(hub, 'src/pages/p'), { recursive: true });
    const text = '.spare{gap:1em}' + (other === sheet ? code : '');
    writeFileSync(join(hub, sheet), text);
    writeFileSync(join(hub, file), 'import s from "./switch.module.css"; read(s.used)');
    if (other !== sheet) writeFileSync(join(hub, other), code);
    for (const sites of [R.scan(hub).hits, R.editor(hub)(join(hub, sheet), text)]) {
      expect(sites[0]!.message).toMatch(/No direct use found\. Check computed uses, then delete it\.$/);
    }
  } finally {
    rmSync(hub, { recursive: true, force: true });
  }
});
