// The one-file Hub's languages. The file carries every translation as data blocks the browser never runs
// (scripts/build-single-assemble.ts languageBlocks), keys written once and values per language:
//   <script type="application/json" data-hub-language-keys data-hub-encoding="gzip">…</script>
//   <script type="application/json" data-hub-language="fr" data-hub-encoding="gzip">…</script>
// Only the keys and the chosen language's block are decoded; the others are never read. All of them are then taken out
// of the page, so their text does not stay in memory. English has no block, and reads none.
// The choice is made as in the served Hub (app/lang-start.ts): a block that is missing, broken or does not decode
// leaves the page in English, and nothing is shown about it.
//
// entry.tsx awaits this before it loads the first-run screen or the Hub, so every strings table they read is already
// in the chosen language (the one-file build's strings modules read kit/lang.ts directly; nothing else waits).
import { HUB_SOURCE_LANGUAGE, resolveLanguage, type LanguageTables } from '@kit/lang';
import { languageSources, startLanguage } from '../app/lang-start';

export const LANGUAGE_BLOCK = 'script[type="application/json"][data-hub-language]';
export const LANGUAGE_KEYS_BLOCK = 'script[type="application/json"][data-hub-language-keys]';

/** A block's text as the JSON value it holds: plain JSON, or gzip + base64 of it. Throws on anything else. */
export async function decodeBlock(text: string, encoding: string | null): Promise<unknown> {
  let json = text;
  if (encoding === 'gzip') {
    const bytes = Uint8Array.from(atob(text.trim()), (c) => c.charCodeAt(0));
    json = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  } else if (encoding) {
    throw new Error('unknown encoding');
  }
  return JSON.parse(json) as unknown;
}

/**
 * One language's tables from the keys block's value (`{ file: [key, …] }`) and its own (`[[value | null, …] | null, …]`
 * in the same file order). Throws when the two do not fit each other: a file's values are exactly as many as its keys.
 */
export function joinLanguage(keys: unknown, values: unknown): LanguageTables {
  if (!keys || typeof keys !== 'object' || Array.isArray(keys) || !Array.isArray(values)) throw new Error('not a table set');
  const files = Object.entries(keys as Record<string, unknown>);
  if (files.length !== values.length) throw new Error('files and values differ');
  const tables: Record<string, Record<string, string>> = {};
  files.forEach(([file, names], at) => {
    const its: unknown = values[at];
    if (its === null) return;
    if (!Array.isArray(names) || !Array.isArray(its) || names.length !== its.length) throw new Error('keys and values differ');
    const table: Record<string, string> = {};
    names.forEach((name: unknown, i) => {
      const value: unknown = its[i];
      if (typeof name !== 'string') throw new Error('not a key');
      if (typeof value === 'string') table[name] = value;
      else if (value !== null) throw new Error('not a text');
    });
    tables[file] = table;
  });
  return tables;
}

/** Settles the page's language from its blocks. Never rejects. */
export async function bootPageLanguage(doc: Document = document): Promise<void> {
  const blocks = new Map<string, Element>();
  for (const el of Array.from(doc.querySelectorAll(LANGUAGE_BLOCK))) {
    const tag = el.getAttribute('data-hub-language');
    if (tag && !blocks.has(tag)) blocks.set(tag, el);
  }
  const built = [...blocks.keys()];
  let wanted: string = HUB_SOURCE_LANGUAGE;
  let tables: LanguageTables | null = null;
  try {
    wanted = resolveLanguage(languageSources(), [HUB_SOURCE_LANGUAGE, ...built]);
    const block = wanted === HUB_SOURCE_LANGUAGE ? undefined : blocks.get(wanted);
    const keys = block ? doc.querySelector(LANGUAGE_KEYS_BLOCK) : null;
    if (block && keys) {
      const [names, values] = await Promise.all([keys, block].map((el) => decodeBlock(el.textContent ?? '', el.getAttribute('data-hub-encoding'))));
      tables = joinLanguage(names, values);
      // A block that holds no text at all is no translation: the page would say French and read English.
      if (!Object.values(tables).some((table) => Object.keys(table).length > 0)) tables = null;
    }
  } catch {
    tables = null;
  }
  startLanguage(wanted, tables, built);
  for (const el of Array.from(doc.querySelectorAll(`${LANGUAGE_BLOCK}, ${LANGUAGE_KEYS_BLOCK}`))) el.remove();
}
