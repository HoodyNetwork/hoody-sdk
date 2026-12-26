// @vitest-environment node
// The script that writes this folder's data (hub/scripts/ready-bots-gen.ts), on a small folder made for the test, and on
// the real entries of material/bots where that folder is there (it is no part of the Hub).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseCatalogue } from './catalogue';
import { parseTexts } from './texts';

// The script is no part of the page, so it is loaded as the tool it is (as app's tests load hub/scripts/lint).
const { writeReadyBots } = createRequire(import.meta.url)('../../../../scripts/ready-bots-gen.ts') as { writeReadyBots: (folder: string, out: string) => unknown };

type Entry = Record<string, unknown>;
const PROGRAM = 'export const one: number = 1; // \u2028 \n';
const PLAYBOOK = '# One\nLook.\n';
const sum = (text: string) => `sha256:${createHash('sha256').update(text).digest('hex')}`;
const entry = (slug: string): Entry => ({
  schema: 1, id: `hoody/${slug}`, slug, version: '1.0.0', author: { name: 'Hoody', kind: 'hoody' }, title: slug, line: 'A line.', kind: 'website', tags: [], also_asked_as: [], ask: [],
  needs: { computers: 1, programs: ['bun'], sign_ins: [] }, permissions: ['own_folder'], timers: [], limits: { messages_per_day: 1 }, ai_when_quiet: 'none', asks_before: [], told_not_to: [],
  any_file_type: false, model: { proposed: 'm' }, measured: null, example: 'Hello.', files: { 'PLAYBOOK.md': sum(PLAYBOOK), 'look.ts': sum(PROGRAM) },
});
const madeOf = (slug: string): Entry => ({
  schema: 1, template: `hoody/${slug}`, version: '1.0.0', name: slug, role: 'Watches.', instructions: 'Do.', guardrails: 'Do not.', guardrail_check: 'lenient', auto_approve: true, any_file_type: false,
  first_message: 'Start.', ask: [], programs: ['bun'], files: { 'PLAYBOOK.md': PLAYBOOK, 'look.ts': { shared: 'look.ts' } },
});

let folder = '';
let out = '';
const put = (name: string, value: unknown) => writeFileSync(join(folder, name), JSON.stringify(value));
const catalogue = (templates: Entry[]) => put('catalogue.json', { schema: 1, permissions: { own_folder: 'keeps files' }, no_lock: 'No locks.', templates });
const written = (name: string): unknown => JSON.parse(readFileSync(join(out, name), 'utf8'));
const run = () => writeReadyBots(folder, out);
const refuses = (why: string) => {
  expect(run).toThrow(why);
  // Refused means that nothing at all was written.
  expect(readdirSync(out)).toEqual([]);
};

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'ready-bots-'));
  out = join(folder, 'out');
  mkdirSync(out);
  catalogue([entry('one'), entry('two')]);
  put('one.json', madeOf('one'));
  put('two.json', madeOf('two'));
  put('shared.json', { 'look.ts': PROGRAM });
});
afterEach(() => rmSync(folder, { recursive: true, force: true }));

describe('ready-bots-gen', () => {
  it('writes what the readers read, and copies the texts as they are', () => {
    run();
    expect(parseCatalogue(written('catalogue.gen.json')).map((b) => [b.id, b.role, b.autoApprove])).toEqual([['hoody/one', 'Watches.', true], ['hoody/two', 'Watches.', true]]);
    expect(readdirSync(join(out, 'made')).sort()).toEqual(['one.json', 'shared.json', 'two.json']);
    for (const name of ['one.json', 'two.json', 'shared.json']) expect(readFileSync(join(out, 'made', name)).equals(readFileSync(join(folder, name)))).toBe(true);
    expect(parseTexts(written('made/two.json'), written('made/shared.json'), 'hoody/two')).toEqual({
      instructions: 'Do.', limits: 'Do not.', firstMessage: 'Start.', files: [{ name: 'PLAYBOOK.md', text: PLAYBOOK }, { name: 'look.ts', text: PROGRAM }],
    });
  });

  it('passes over a field it does not know, and takes away the file of an entry that is gone', () => {
    run();
    catalogue([{ ...entry('one'), source: 'elsewhere' }]);
    put('one.json', { ...madeOf('one'), translations: {} });
    run();
    expect(readdirSync(join(out, 'made')).sort()).toEqual(['one.json', 'shared.json']);
  });

  it('refuses a wrong checksum, of a text of its own and of a shared one', () => {
    put('one.json', { ...madeOf('one'), files: { 'PLAYBOOK.md': `${PLAYBOOK}more`, 'look.ts': { shared: 'look.ts' } } });
    refuses('hoody/one: the checksum of PLAYBOOK.md does not fit.');
    put('one.json', madeOf('one'));
    put('shared.json', { 'look.ts': `${PROGRAM}// changed` });
    refuses('hoody/one: the checksum of look.ts does not fit.');
  });

  it('refuses a missing file, a missing shared text and a file without a checksum', () => {
    put('two.json', { ...madeOf('two'), files: { 'PLAYBOOK.md': PLAYBOOK } });
    refuses('hoody/two: the file look.ts is not there.');
    put('two.json', { ...madeOf('two'), files: { 'PLAYBOOK.md': PLAYBOOK, 'look.ts': { shared: 'gone.ts' } } });
    refuses('hoody/two: the shared text gone.ts (for look.ts) is not in shared.json.');
    put('two.json', { ...madeOf('two'), files: { ...(madeOf('two').files as Entry), 'extra.ts': 'x' } });
    refuses('hoody/two: extra.ts has no checksum in the catalogue.');
    rmSync(join(folder, 'two.json'));
    refuses('two.json is not there.');
    put('two.json', madeOf('two'));
    rmSync(join(folder, 'shared.json'));
    refuses('shared.json is not there.');
  });

  it('refuses a file made from another version or another ready-made Bot', () => {
    put('one.json', { ...madeOf('one'), version: '1.0.1' });
    refuses('one.json is hoody/one 1.0.1, the catalogue says hoody/one 1.0.0.');
    put('one.json', { ...madeOf('one'), template: 'hoody/two' });
    refuses('one.json is hoody/two 1.0.0, the catalogue says hoody/one 1.0.0.');
  });

  it('refuses an id that is there twice, and a slug whose file is another one', () => {
    catalogue([entry('one'), entry('one')]);
    refuses('hoody/one: this id is there twice.');
    catalogue([{ ...entry('one'), id: 'else/one' }, entry('one')]);
    put('one.json', { ...madeOf('one'), template: 'else/one' });
    refuses('hoody/one: the slug one can not be used, one.json is another file already.');
    catalogue([entry('shared')]);
    refuses('hoody/shared: the slug shared can not be used, shared.json is another file already.');
  });

  it('refuses a missing field, in the catalogue and in the file of a Bot, and a permission without a sentence', () => {
    const { told_not_to: _gone, ...rest } = entry('one');
    catalogue([rest]);
    refuses('hoody/one: the field told_not_to is missing.');
    catalogue([{ ...entry('one'), permissions: ['flies'] }]);
    refuses('hoody/one: the permission flies has no sentence in catalogue.json.');
    catalogue([entry('one')]);
    const { any_file_type: _too, ...made } = madeOf('one');
    put('one.json', made);
    refuses('one.json: the field any_file_type is missing.');
    put('one.json', { ...madeOf('one'), guardrail_check: 'loud' });
    refuses('one.json: guardrail_check is loud, not strict, lenient or off.');
  });
});

/** The real entries, in their older form (<slug>/bot.json and <slug>/files/). */
const REAL = join(import.meta.dirname, '../../../../../material/bots');

/** Writes them into `folder` in the form the script reads. A program that is the same in several Bots is a shared text;
 *  one that is not, and every playbook, stands in the Bot's own file. */
function rebuild(): string[] {
  const all = JSON.parse(readFileSync(join(REAL, 'catalogue.json'), 'utf8')) as { templates: { slug: string; ask: unknown; needs: { programs: unknown }; files: Record<string, string> }[] };
  const sums = new Map<string, string[]>();
  for (const one of all.templates) for (const [name, s] of Object.entries(one.files)) sums.set(name, [...(sums.get(name) ?? []), s]);
  const isShared = (name: string): boolean => { const s = sums.get(name) ?? []; return s.length > 1 && new Set(s).size === 1; };
  const shared: Record<string, string> = {};
  for (const one of all.templates) {
    const { limits_note: _note, ...bot } = JSON.parse(readFileSync(join(REAL, one.slug, 'bot.json'), 'utf8')) as Entry;
    const files: Record<string, unknown> = {};
    for (const name of Object.keys(one.files)) {
      const text = readFileSync(join(REAL, one.slug, 'files', name), 'utf8');
      if (isShared(name)) shared[name] = text;
      files[name] = isShared(name) ? { shared: name } : text;
    }
    put(`${one.slug}.json`, { schema: 1, ...bot, ask: one.ask, programs: one.needs.programs, files });
  }
  put('shared.json', shared);
  put('catalogue.json', all);
  return Object.keys(shared);
}

describe.skipIf(!existsSync(REAL))('ready-bots-gen on the real entries', () => {
  it('writes all of them, and each file reads as it lies in material/', () => {
    expect(rebuild().length).toBeGreaterThan(0);
    run();
    const bots = parseCatalogue(written('catalogue.gen.json'));
    expect(bots.map((b) => b.slug).sort()).toEqual(readdirSync(REAL).filter((name) => existsSync(join(REAL, name, 'bot.json'))).sort());
    for (const bot of bots) {
      const texts = parseTexts(written(`made/${bot.slug}.json`), written('made/shared.json'), bot.id);
      expect(texts?.files.map((f) => f.name).sort()).toEqual(readdirSync(join(REAL, bot.slug, 'files')).sort());
      for (const f of texts?.files ?? []) expect(f.text).toBe(readFileSync(join(REAL, bot.slug, 'files', f.name), 'utf8'));
    }
  });
});
