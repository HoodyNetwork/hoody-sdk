// The translations on disk, for the build (vite.config.mts hubLanguages) and the tests that gate them.
//
// A translation of src/<path>/<name>strings.en.json is the file strings.<tag>.json beside it, same name otherwise. A
// language is in the build when src/kit/strings.<tag>.json exists. The terminal Hub (src/term) and the dev-only kit
// gallery are not translated: their files are left out.
import fs from 'node:fs';
import path from 'node:path';

const TABLE = /strings\.([A-Za-z]+(?:-[A-Za-z0-9]+)*)\.json$/;
// kit/theme/designer/: the AI theme designer, off in every build (__HUB_DESIGNER__); its text stays out of the
// language chunks until it ships (its {} translation files keep the on-disk check whole).
const SKIP = [/^term\//, /^kit\/gallery\//, /^kit\/theme\/designer\//];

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

/** Whether an English strings file (relative to src) is translated at all. */
export const translated = (enFile: string): boolean => !SKIP.some((re) => re.test(enFile));

/** One language's tables, keyed by the English file's path: what the page loads as that language's chunk. */
export function languageTables(src: string, tag: string): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const file of tableFiles(src, tag)) {
    const en = englishOf(file, tag);
    if (!translated(en) || !fs.existsSync(path.join(src, en))) continue;
    out[en] = JSON.parse(fs.readFileSync(path.join(src, file), 'utf8')) as Record<string, string>;
  }
  return out;
}
