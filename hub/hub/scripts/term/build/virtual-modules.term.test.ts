// Modules only a build step makes (`virtual:…`), in the ship build: the palette's page index is made by the web's own
// generator and is in the bundle, and any other one is refused by name. Bun keeps an import() it cannot resolve without a
// word, so the shipped Hub carried an import of the index that always failed, and Ctrl K found nothing inside the pages.
import { afterAll, describe, expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import type { DeepEntry } from '../../../src/shell/search/types';
import termWords from '../../../src/term/app/termWords.json';
import { FLAGS_OFF, pageFiles, readSrc, SEARCH_INDEX, searchIndex } from '../../search-index-gen';
import { shipBuild } from '../build';
import { HUB } from '../resolve';

const TMP = path.join(HUB, '.term-cache', 'tmp', `virtual-modules-${process.pid}`);
fs.mkdirSync(TMP, { recursive: true });
afterAll(() => { fs.rmSync(TMP, { recursive: true, force: true }); });

const build = (name: string, body: string) => {
  const entry = path.join(TMP, `${name}.ts`);
  fs.writeFileSync(entry, body);
  return shipBuild({ outdir: path.join(TMP, `out-${name}`), entry, fixtureGraph: false });
};

describe('modules a build step makes', () => {
  test('the page index is in the bundle: the generator\'s own entries, in the terminal\'s words', async () => {
    const r = await build('index', `export const load = () => import(${JSON.stringify(SEARCH_INDEX)});\n`);
    expect(r.refusals).toEqual([]);
    const file = path.join(r.outdir, 'hub-term.js');
    expect(fs.readFileSync(file, 'utf8')).not.toMatch(/import\(\s*["']virtual:/);
    const { DEEP } = await ((await import(file)) as { load(): Promise<{ DEEP: readonly DeepEntry[] }> }).load();
    const web = searchIndex(pageFiles(), readSrc, undefined, FLAGS_OFF);
    expect(web.length).toBeGreaterThan(100);
    expect(DEEP.map((e) => [e.page, e.kind, e.to])).toEqual(web.map((e) => [e.page, e.kind, e.to]));
    const words = termWords as Record<string, Record<string, string>>;
    DEEP.forEach((e, i) => expect(e.label).toBe(words[e.refs!.label[0]]?.[e.refs!.label[1]] ?? web[i]!.label));
    expect(DEEP.some((e, i) => e.label !== web[i]!.label)).toBe(true);
  }, 120_000);

  test('any other one fails the build, named with its importer, also when its failure would be caught', async () => {
    const r = await build('other', "export const load = () => import('virtual:nobody-makes-this').catch(() => null);\n");
    expect(r.ok).toBe(false);
    expect(r.refusals.map((x) => x.code)).toEqual(['TERM_VIRTUAL_MODULE']);
    expect(r.refusals[0]!.message).toContain('other.ts imports virtual:nobody-makes-this');
  }, 120_000);
});
