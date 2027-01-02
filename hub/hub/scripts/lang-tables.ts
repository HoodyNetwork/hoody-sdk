// The translations on disk, for the build (vite.config.mts hubLanguages) and the tests that gate them.
//
// A translation of src/<path>/<name>strings.en.json is the file strings.<tag>.json beside it, same name otherwise. A
// language is in the build when src/kit/strings.<tag>.json exists. The terminal Hub (src/term) and the dev-only kit
// gallery are not translated: their files are left out.
import fs from 'node:fs';
import path from 'node:path';

const TABLE = /strings\.([A-Za-z]+(?:-[A-Za-z0-9]+)*)\.json$/;
const SKIP = [/^term\//, /^kit\/gallery\//];
// The AI theme designer, the list of the person's own themes, and their dashboards with their tiles. Their text joins the language chunks
// exactly when their flag is on (__HUB_DESIGNER__, vite.modes.ts hubDesignerFor); with it off (every build today) not one of its words ships.
const DESIGNER = /^(?:kit\/theme\/designer\/|pages\/account\/parts\/myThemes\.|pages\/dashboards\/|kit\/tiles\/|core\/dashboardSources\.|kit\/widgets\/(?:Chart|WebFrame)\.)/;

/** Which optional parts are in this build. */
export interface Parts { designer?: boolean }

/** The tags that have a translation: one readdir of src/kit. */
export function languageTags(src: string): string[] {
  const out: string[] = [];
  for (const name of fs.readdirSync(path.join(src, 'kit'))) {
    const tag = /^strings\.(.+)\.json$/.exec(name)?.[1];
    if (tag && tag !== 'en' && TABLE.test(name)) out.push(tag);
  }
  return out.sort();
}

/** Every strings file of one tag under src, as paths relative to src with forward slashes, sorted. */
export function tableFiles(src: string, tag: string): string[] {
  const out: string[] = [];
  const end = `strings.${tag}.json`;
  const walk = (dir: string): void => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(end)) out.push(path.relative(src, p).split(path.sep).join('/'));
    }
  };
  walk(src);
  return out.sort();
}

/** The English file a translated file belongs to ('pages/home/strings.fr.json' → 'pages/home/strings.en.json'). */
export const englishOf = (file: string, tag: string): string => file.slice(0, -`strings.${tag}.json`.length) + 'strings.en.json';

/** Whether an English strings file (relative to src) is translated in a build with these parts. */
export const translatedIn = (enFile: string, parts: Parts): boolean =>
  !SKIP.some((re) => re.test(enFile)) && (parts.designer === true || !DESIGNER.test(enFile));

/** Whether an English strings file (relative to src) is translated in a build with no optional part (every build
 *  today). One argument, so it can be passed to `filter` as it is. */
export const translated = (enFile: string): boolean => translatedIn(enFile, {});

/** The pages' tables the first drawing needs: the two pages a sign-in lands on (AI & Bots, Plans), and what the start of the Hub and these two
 *  take from other pages. The build says when one is missing here (vite.config.mts hubLanguages): the text is right all the same, but whoever
 *  reads a translation then waits for every page's texts before these pages stand. */
const START_PAGES = [
  /^pages\/(?:home|plans|billing|onboarding)\//,
  /^pages\/(?:guide\/strings|bots\/reports\.strings|computers\/beside\.strings|computers\/linkWho\/strings|computers\/parts\/inside\/all\/card\/strings|domains\/aliasRoom\.strings|domains\/addresses\/strings)\.en\.json$/,
  // AI & Bots without a server: its two pictures load on their own, so the build cannot say that they belong here.
  /^pages\/(?:bots\/parts|noserver)\/pitch\.strings\.en\.json$/,
];

/** Whether a table is in a language's first part, which the Hub waits for before it draws anything. Every other table is a page's own
 *  (or a window's in it) and comes in the second part, which only the code that reads it waits for (app/lang-later.ts). */
export const inStart = (enFile: string): boolean => !enFile.startsWith('pages/') || START_PAGES.some((re) => re.test(enFile));

/** Files of the shell that read a page's text straight from the language (kit/lang.ts translated) and not through a strings import. Nothing makes
 *  them wait for the second part, so the texts they name stand in the first. app/lang-later.test.ts finds a reader that is missing here. */
export const DIRECT_READERS: readonly string[] = ['shell/bar/find/Things.tsx'];

/** The texts these files name, read from the pairs they write: ['pages/bots/strings.en.json', 'tab.work']. */
export function directTexts(src: string): [file: string, key: string][] {
  return DIRECT_READERS.flatMap((f) => [...fs.readFileSync(path.join(src, f), 'utf8').matchAll(/\['(pages\/[^']+strings\.en\.json)', '([^']+)'\]/g)].map((m): [string, string] => [m[1]!, m[2]!]));
}

/** One language in its two parts. A page's own table is in both: the first part has the few texts its page.ts names (menu, title, commands)
 *  and those the shell reads directly (directTexts). `named` picks the page.ts ones (scripts/page-boot-strings.ts bootStrings: handed in, as the
 *  build and the tests load this file in different ways). */
export function languageParts(src: string, tag: string, named: (page: string, table: Readonly<Record<string, string>>) => Record<string, string>, parts: Parts = {}): { start: Record<string, Record<string, string>>; pages: Record<string, Record<string, string>> } {
  const start: Record<string, Record<string, string>> = {};
  const pages: Record<string, Record<string, string>> = {};
  for (const [en, table] of Object.entries(languageTables(src, tag, parts))) {
    if (inStart(en)) {
      start[en] = table;
      continue;
    }
    pages[en] = table;
    const manifest = /^pages\/[^/]+\/strings\.en\.json$/.test(en) ? path.join(src, path.dirname(en), 'page.ts') : '';
    if (manifest && fs.existsSync(manifest)) start[en] = named(fs.readFileSync(manifest, 'utf8'), table);
  }
  for (const [en, key] of directTexts(src)) {
    const text = pages[en]?.[key];
    if (text !== undefined) start[en] = { ...start[en], [key]: text };
  }
  return { start, pages };
}

/** One language's tables, keyed by the English file's path. */
export function languageTables(src: string, tag: string, parts: Parts = {}): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const file of tableFiles(src, tag)) {
    const en = englishOf(file, tag);
    if (!translatedIn(en, parts) || !fs.existsSync(path.join(src, en))) continue;
    out[en] = JSON.parse(fs.readFileSync(path.join(src, file), 'utf8')) as Record<string, string>;
  }
  return out;
}
