'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { examples, disabledButton, lineFor, readParts, inspect } = require('./page-rules.cjs');
const inputs = `
declare const on: boolean, setOn: (next: boolean) => void;
declare const openComputer: () => void, addKey: () => void, centre: () => void;
declare const pick: (key: string) => void, move: (step: number) => void;
declare const keys: string[], computers: string[], updates: string[], actions: string[], fields: string[], options: string[];
declare const saveModel: () => { kind: 'done' };
declare const model: string, level: string, search: string;
`;

module.exports = function check(hub, tmp) {
  const ts = require(require.resolve('typescript', { paths: [hub] }));
  const config = ts.readConfigFile(path.join(hub, 'tsconfig.json'), ts.sys.readFile);
  if (config.error) throw Error(config.error.messageText);
  const { options, errors } = ts.convertCompilerOptionsFromJson(config.config.compilerOptions, hub);
  const parts = readParts(hub);
  const names = Object.keys(examples);
  const current = names.filter(n => parts[n] === n);
  const rows = path.join(hub, 'src/kit');
  const preview = ['ListRow', 'GroupHead'].filter(n => !current.includes(n) && fs.existsSync(path.join(rows, 'data', n + '.tsx')));
  function verify(list, split = false) {
    if (!list.length) return;
    const lines = list.map(n => lineFor(n).split('\n'));
    const imports = new Set(lines.flatMap(([imp]) => imp.split('{ ')[1].split(' }')[0].split(', ')));
    const code = `import { ${[...imports].join(', ')} } from '@kit';\n` + inputs + lines.map(([, tag]) => tag + ';').join('\n') + (list.includes('Button') ? '\n' + disabledButton + ';' : '');
    // The heads are shown for their use; that a page hands its head to its layout is a rule of its own.
    const findings = inspect('src/pages/check/examples.tsx', code, parts).filter((f) => f.rule !== 'page.ownHead');
    // Today's disabled Button deliberately illustrates the hint it triggers.
    if (list.includes('Button')) {
      const hint = findings.pop();
      if (hint?.rule !== 'part.offNoWay' || hint.level !== 'hint' || hint.line !== code.split('\n').length) throw Error('Expected the disabled Button hint');
    }
    if (findings.length) throw Error(JSON.stringify(findings));
    const file = path.join(tmp, split ? 'rows.tsx' : 'today.tsx');
    fs.writeFileSync(file, code);
    // Resolve the local fixture as a Hub source file. All compiler inputs are read-only.
    // The lazyPanel example loads Account’s real generic CodeSheet.
    const entry = path.join(hub, 'src', list.includes('lazyPanel') ? 'pages/account' : '', path.basename(file));
    const barrel = path.join(rows, 'examples.ts');
    const opts = { ...options, noEmit: true };
    if (split) opts.paths = { ...options.paths, '@kit': [barrel] };
    const host = ts.createCompilerHost(opts);
    host.getCurrentDirectory = () => hub;
    const read = host.readFile, exists = host.fileExists;
    // The isolated barrel contains only the two real re-exports.
    host.fileExists = f => split && f === barrel || exists(f);
    host.readFile = f => {
      if (f === entry) return fs.readFileSync(file, 'utf8');
      if (split && f === barrel) return list.map(n => `export { ${n} } from './data/${n}';`).join('\n');
      return read(f);
    };
    const program = ts.createProgram([entry, path.join(hub, 'src/app/env.d.ts'), path.join(hub, 'src/shell/search/virtual.d.ts')], opts, host);
    const diagnostics = [...errors, ...ts.getPreEmitDiagnostics(program)];
    if (diagnostics.length) throw Error(ts.formatDiagnostics(diagnostics, host));
  }
  verify(preview, true);
  verify(current);
  const pending = names.filter(n => !current.includes(n) && !preview.includes(n));
  console.log('Hub examples checked:', current.join(', '));
  console.log('Row files checked:', preview.join(', '));
  console.log('Examples awaiting exports:', pending.join(', '));
  return { current, preview, pending };
};
