// @vitest-environment node
// Vitest: the words the one-file Hub's minifier must not use as a variable's name (scripts/term/build/kept-names.ts). A
// package check refuses such a word standing alone anywhere in the file, and one chunk holds so many names that the
// minifier comes past the three-letter ones. A program large enough to run through all of them is built twice: as vite does
// by default, which hands a word out, and with the setting of vite.single.config.mts, which does not.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build, type Rolldown, type UserConfigFnPromise } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';
import { KEPT_NAMES } from '../../scripts/term/build/kept-names';

const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'single-names-test-')));
afterAll(() => { fs.rmSync(TMP, { recursive: true, force: true }); });

/** Functions enough for every three-letter name: 54 + 54*64 + 54*64*64 = 224,694. */
const MANY = 230_000;
const alone = new RegExp(`(?<![A-Za-z0-9])(?:${KEPT_NAMES.join('|')})(?![A-Za-z0-9])`, 'gi');

/** The program as one chunk of the one-file Hub's bundler, with this `minify`. */
async function oneFile(name: string, minify: Rolldown.OutputOptions['minify']): Promise<string> {
  const entry = path.join(TMP, `${name}.js`);
  fs.writeFileSync(entry, Array.from({ length: MANY }, (_, i) => `function f${i}(){return globalThis.k(${i}${i ? `,f${i - 1}` : ''})}`).join('\n') + `\nglobalThis.last = f${MANY - 1};\n`);
  const r = await build({
    configFile: false, root: TMP, logLevel: 'error',
    build: { write: false, modulePreload: false, rolldownOptions: { input: entry, output: { codeSplitting: false, ...(minify === undefined ? {} : { minify }) } } },
  });
  return ([r].flat()[0] as Rolldown.RolldownOutput).output.find((o) => o.type === 'chunk')!.code;
}

describe('names kept from the one-file Hub\'s minifier', () => {
  it('none is handed out, and the program is minified as much as by default', async () => {
    // Loaded by its path: these types don't cover the web's build settings, whose imports name their endings.
    const settings = path.resolve(__dirname, '../../vite.single.config.mts');
    const made = ((await import(/* @vite-ignore */ settings)) as { default: UserConfigFnPromise }).default;
    const config = await made({ command: 'build', mode: 'production' });
    const output = [config.build!.rolldownOptions!.output!].flat()[0]!;
    const control = await oneFile('control', undefined);
    expect(control.match(alone)).not.toBeNull();
    const text = await oneFile('kept', output.minify);
    expect(text.match(alone)).toBeNull();
    // Still renamed and packed: the program's own long names are gone, and the size is the default's.
    expect(text).not.toContain(`f${MANY - 1}`);
    expect(Math.abs(text.length - control.length)).toBeLessThan(control.length / 1000);
  }, 180_000);
});
