// The words the minifier must not use as a variable's name (kept-names.ts): in a bundle large enough that it runs through
// every three-letter name, none is one of them, and the branch that keeps them out is in no bundle.
import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { KEPT_NAMES, KEPT_NAMES_SOURCE, TERM_KEPT_NAMES } from './kept-names';
import { newLedger, STYLE_TABLES_MODULE, termBuildPlugin } from './plugin';
import { transformContext } from '../loader';
import { termResolver } from '../resolve';

const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kept-names-test-')));
afterAll(() => { fs.rmSync(TMP, { recursive: true, force: true }); });

/** Functions enough for every three-letter name: 54 + 54*64 + 54*64*64 = 224,694. */
const MANY = 230_000;
const alone = new RegExp(`(?<![A-Za-z0-9])(?:${KEPT_NAMES.join('|')})(?![A-Za-z0-9])`, 'gi');

/** The minified text of a bundle whose entry has MANY functions and imports the style tables as ship-entry.ts does. */
async function bundle(name: string, plugin: boolean): Promise<string> {
  const entry = path.join(TMP, `${name}.js`);
  const tables = path.join(TMP, 'css-tables.json');
  fs.writeFileSync(tables, '{}');
  fs.writeFileSync(entry, `import tables from '${plugin ? STYLE_TABLES_MODULE : './plain.js'}';\nglobalThis.tables = tables;\n`
    + Array.from({ length: MANY }, (_, i) => `function f${i}(){return globalThis.k(${i}${i ? `,f${i - 1}` : ''})}`).join('\n') + `\nglobalThis.last = f${MANY - 1};\n`);
  fs.writeFileSync(path.join(TMP, 'plain.js'), 'export default 1;\n');
  const ctx = transformContext({ flavour: 'strict', fixtures: false, mode: 'production' });
  const r = await Bun.build({
    entrypoints: [entry], target: 'node', format: 'esm', sourcemap: 'none', throw: false,
    minify: { identifiers: true, syntax: true, whitespace: false },
    plugins: plugin ? [termBuildPlugin({ ctx, resolver: termResolver, ledger: newLedger(), absent: [], styleTables: tables })] : [],
  });
  expect(r.logs.map(String)).toEqual([]);
  return r.outputs.find((o) => o.kind === 'entry-point')!.text();
}

describe('names kept from the minifier', () => {
  test('the branch reads every word in every mix of upper and lower case', () => {
    for (const w of KEPT_NAMES) expect(KEPT_NAMES_SOURCE.match(new RegExp(`\\b${w}\\b`, 'gi'))!.length).toBe(2 ** w.length);
  });

  test('none is handed out in the ship build, and the branch is not in the bundle', async () => {
    // The control: without the build's own module the same program has them.
    const short = new RegExp(`(?<![\\w$])(?:${TERM_KEPT_NAMES.join('|')})(?![\\w$])`);
    const control = await bundle('control', false);
    expect(control.match(alone)).not.toBeNull();
    expect(control).toMatch(short);
    const text = await bundle('kept', true);
    expect(text.length).toBeGreaterThan(MANY * 20);
    expect(text.match(alone)).toBeNull();
    expect(text).not.toMatch(short);
  }, 180_000);
});
