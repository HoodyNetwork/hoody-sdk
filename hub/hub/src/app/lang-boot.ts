// The language of this page, decided once: every strings.en.json import waits on this module (vite.config.mts
// hubLanguages), so the choice is made and its translation is in memory before any text is read. English needs no
// request. A translation that does not arrive (offline, a chunk a deploy removed, a slow link past the wait) leaves
// the page in English: nothing is shown about it, and the next load tries again.
//
// In a built Hub a translation comes in two parts, asked for together: what the first drawing reads, which this module
// waits for, and the other pages' texts, which only the modules that read them wait for (app/lang-later.ts). One wait counts
// for both. Where only the second does not arrive, those pages read in English until the next load, or until the person
// chooses their language again (kit/chooseLanguage.ts).
import languages from 'virtual:hub-languages';
import pageLanguages from 'virtual:hub-languages/pages';
import { HUB_SOURCE_LANGUAGE, hubLanguage, layTables, resolveLanguage, type LanguageTables } from '@kit/lang';
import { languageSources, startLanguage } from './lang-start';

export { localized } from '@kit/lang';

/** How long the page waits for a translation before it draws in English. */
const WAIT_MS = 8000;

async function load(tables: Promise<{ default: LanguageTables }> | undefined): Promise<LanguageTables | null> {
  if (!tables) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), WAIT_MS);
    });
    return await Promise.race([tables.then((m) => m.default), late]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const built = Object.keys(languages);
// No window: a worker or a test without a DOM reads English.
const wanted = typeof window === 'undefined' ? HUB_SOURCE_LANGUAGE : resolveLanguage(languageSources(), [HUB_SOURCE_LANGUAGE, ...built]);
const [first, second] = wanted === HUB_SOURCE_LANGUAGE ? [] : [languages[wanted]?.(), pageLanguages[wanted]?.()];
// Both waits start here: a page never waits longer for its texts than the start would have.
const [start, rest] = [load(first), load(second)];
startLanguage(wanted, await start, built);

/** Settles once the other pages' texts are laid over the first ones, or will not come. Never rejects. A page in English waits for none. */
export const pageTables: Promise<void> = second && hubLanguage() === wanted ? rest.then((its) => layTables(wanted, its)) : Promise.resolve();
