// ready-bots-gen.ts: writes the data of the ready-made Bots into hub/src/pages/bots/ready/.
//
//   bun hub/scripts/ready-bots-gen.ts <folder with catalogue.json>
//
// The folder holds catalogue.json, one <slug>.json per entry (everything that Bot is made with) and shared.json (the
// texts several Bots have in common, by name). In <slug>.json a file is its text, or { shared: name }.
// Writes:
//   catalogue.gen.json  what the list, the search and the page of one Bot need; loaded with the screen
//   made/<slug>.json    copied byte for byte; loaded on demand (Details, Add)
//   made/shared.json    copied byte for byte; loaded with the first of them
// The programs are .ts files. They stay text in a JSON file, so they are never part of the Hub's program, types or lint.
// Nothing is written unless everything fits: a wrong checksum, a missing field, file or shared text, another version than
// the catalogue's, or an id that is there twice stops it. The folder made/ is this script's own: a .json file in it that
// belongs to no entry any more is removed.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'pages', 'bots', 'ready');

/** Something in the folder does not fit. The message names the entry and what is wrong. */
export class ReadyBotsError extends Error {}

type Fields = Record<string, unknown>;
type Kind = 'string' | 'number' | 'boolean' | 'list' | 'object' | 'any';

/** The fields of an entry the Hub reads. `any` only has to be there (measured is null until somebody measured). */
const ENTRY_FIELDS: Readonly<Record<string, Kind>> = {
  id: 'string', slug: 'string', version: 'string', author: 'object', title: 'string', line: 'string', kind: 'string',
  tags: 'list', also_asked_as: 'list', ask: 'list', needs: 'object', permissions: 'list', timers: 'list', limits: 'object',
  ai_when_quiet: 'string', asks_before: 'list', told_not_to: 'list', any_file_type: 'boolean', model: 'object',
  measured: 'any', example: 'string',
};
/** The fields of <slug>.json: what Details shows and what Add makes the Bot with. */
const MADE_FIELDS: Readonly<Record<string, Kind>> = {
  template: 'string', version: 'string', name: 'string', role: 'string', instructions: 'string', guardrails: 'string', guardrail_check: 'string',
  auto_approve: 'boolean', any_file_type: 'boolean', first_message: 'string', ask: 'list', programs: 'list', files: 'object',
};
const GUARDRAIL_CHECKS: readonly unknown[] = ['strict', 'lenient', 'off'];

export interface ReadyBotsData {
  catalogue: { schema: 1; permissions: Record<string, string>; no_lock: string; templates: Fields[] };
  /** The files of made/, by name, with the very bytes that were read. */
  made: Map<string, Buffer>;
}

const isObject = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
const fits = (v: unknown, kind: Kind): boolean =>
  kind === 'any' ? true : kind === 'list' ? Array.isArray(v) : kind === 'object' ? isObject(v) : typeof v === kind && (kind !== 'string' || (v as string).trim() !== '');

/** A JSON file of the folder: its bytes, and what they say. */
function readJson(folder: string, name: string): { bytes: Buffer; value: unknown } {
  const path = join(folder, name);
  if (!existsSync(path)) throw new ReadyBotsError(`${name} is not there.`);
  const bytes = readFileSync(path);
  try {
    return { bytes, value: JSON.parse(bytes.toString('utf8')) as unknown };
  } catch (e) {
    throw new ReadyBotsError(`${name} is not JSON: ${e instanceof Error ? e.message : String(e)}`);
  }
}

function checked(source: unknown, fields: Readonly<Record<string, Kind>>, where: string): Fields {
  if (!isObject(source)) throw new ReadyBotsError(`${where}: not an object.`);
  const out: Fields = {};
  for (const [name, kind] of Object.entries(fields)) {
    if (!Object.hasOwn(source, name)) throw new ReadyBotsError(`${where}: the field ${name} is missing.`);
    if (!fits(source[name], kind)) throw new ReadyBotsError(`${where}: the field ${name} is empty or not a ${kind}.`);
    out[name] = source[name];
  }
  return out;
}

const PLAIN_SLUG = /^[a-z0-9][a-z0-9-]*$/;
const PLAIN_FILE = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/;
const SHARED = 'shared.json';

/** Every file the catalogue names is in <slug>.json with the text of that checksum, and no other file is. */
function checkFiles(id: string, sums: unknown, files: Fields, shared: Fields): void {
  if (!isObject(sums) || Object.keys(sums).length === 0) throw new ReadyBotsError(`${id}: the field files is missing.`);
  for (const [file, sum] of Object.entries(sums)) {
    if (!PLAIN_FILE.test(file)) throw new ReadyBotsError(`${id}: ${file} is not a plain file name.`);
    if (!Object.hasOwn(files, file)) throw new ReadyBotsError(`${id}: the file ${file} is not there.`);
    const given = files[file];
    let text = given;
    if (isObject(given)) {
      const name = given.shared;
      if (typeof name !== 'string') throw new ReadyBotsError(`${id}: ${file} is neither a text nor a shared text.`);
      if (!Object.hasOwn(shared, name)) throw new ReadyBotsError(`${id}: the shared text ${name} (for ${file}) is not in ${SHARED}.`);
      text = shared[name];
    }
    if (typeof text !== 'string') throw new ReadyBotsError(`${id}: ${file} is not text.`);
    if (sum !== `sha256:${createHash('sha256').update(text, 'utf8').digest('hex')}`) throw new ReadyBotsError(`${id}: the checksum of ${file} does not fit.`);
  }
  for (const file of Object.keys(files)) if (!Object.hasOwn(sums, file)) throw new ReadyBotsError(`${id}: ${file} has no checksum in the catalogue.`);
}

/** Everything that is written, read from the folder and checked. Throws ReadyBotsError; writes nothing. */
export function buildReadyBots(folder: string): ReadyBotsData {
  const top = readJson(folder, 'catalogue.json').value;
  if (!isObject(top)) throw new ReadyBotsError('catalogue.json: not an object.');
  if (top.schema !== 1) throw new ReadyBotsError(`catalogue.json: schema ${String(top.schema)}, this script knows 1.`);
  const { permissions, no_lock: noLock, templates } = checked(top, { permissions: 'object', no_lock: 'string', templates: 'list' }, 'catalogue.json') as { permissions: Fields; no_lock: string; templates: unknown[] };
  for (const [id, sentence] of Object.entries(permissions)) if (!fits(sentence, 'string')) throw new ReadyBotsError(`catalogue.json: the permission ${id} has no sentence.`);

  const shared = readJson(folder, SHARED);
  if (!isObject(shared.value)) throw new ReadyBotsError(`${SHARED}: not an object.`);

  const entries: Fields[] = [];
  const made = new Map<string, Buffer>([[SHARED, shared.bytes]]);
  const ids = new Set<string>();
  for (const [i, raw] of templates.entries()) {
    const at = isObject(raw) && typeof raw.id === 'string' ? raw.id : `entry ${i + 1}`;
    const entry = checked(raw, ENTRY_FIELDS, at);
    const id = entry.id as string;
    const slug = entry.slug as string;
    if (ids.has(id)) throw new ReadyBotsError(`${id}: this id is there twice.`);
    ids.add(id);
    const [publisher, name, ...rest] = id.split('/');
    if (!PLAIN_SLUG.test(slug) || !PLAIN_SLUG.test(publisher ?? '') || name !== slug || rest.length > 0) throw new ReadyBotsError(`${id}: the id has to be publisher/slug, and the slug is ${slug}.`);
    const file = `${slug}.json`;
    // shared.json and catalogue.json are no Bots, and two publishers' Bots of one slug would have one file.
    if (made.has(file) || slug === 'catalogue') throw new ReadyBotsError(`${id}: the slug ${slug} can not be used, ${file} is another file already.`);
    for (const p of entry.permissions as unknown[]) if (typeof p !== 'string' || !Object.hasOwn(permissions, p)) throw new ReadyBotsError(`${id}: the permission ${String(p)} has no sentence in catalogue.json.`);

    const source = readJson(folder, file);
    if (isObject(source.value) && source.value.schema !== 1) throw new ReadyBotsError(`${file}: schema ${String(source.value.schema)}, this script knows 1.`);
    const bot = checked(source.value, MADE_FIELDS, file);
    if (bot.template !== id || bot.version !== entry.version) throw new ReadyBotsError(`${file} is ${String(bot.template)} ${String(bot.version)}, the catalogue says ${id} ${String(entry.version)}.`);
    if (!GUARDRAIL_CHECKS.includes(bot.guardrail_check)) throw new ReadyBotsError(`${file}: guardrail_check is ${String(bot.guardrail_check)}, not strict, lenient or off.`);
    checkFiles(id, (raw as Fields).files, bot.files as Fields, shared.value);

    entries.push({ ...entry, role: bot.role, auto_approve: bot.auto_approve });
    made.set(file, source.bytes);
  }
  return { catalogue: { schema: 1, permissions: permissions as Record<string, string>, no_lock: noLock, templates: entries }, made };
}

/** Writes the files into `out`, after everything was read and checked. */
export function writeReadyBots(folder: string, out: string = OUT): ReadyBotsData {
  const data = buildReadyBots(folder);
  const dir = join(out, 'made');
  mkdirSync(dir, { recursive: true });
  for (const old of readdirSync(dir)) if (old.endsWith('.json') && !data.made.has(old)) rmSync(join(dir, old));
  for (const [name, bytes] of data.made) writeFileSync(join(dir, name), bytes);
  writeFileSync(join(out, 'catalogue.gen.json'), `${JSON.stringify(data.catalogue, null, 1)}\n`);
  return data;
}

if (process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1]) {
  const folder = process.argv[2];
  if (!folder) {
    console.error('Use: bun hub/scripts/ready-bots-gen.ts <folder with catalogue.json>');
    process.exit(2);
  }
  try {
    console.log(`${writeReadyBots(folder).catalogue.templates.length} ready-made Bots written.`);
  } catch (e) {
    if (!(e instanceof ReadyBotsError)) throw e;
    console.error(`Nothing written. ${e.message}`);
    process.exit(1);
  }
}
