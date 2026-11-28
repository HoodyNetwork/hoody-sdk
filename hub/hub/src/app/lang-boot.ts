// The language of this page, decided once: every strings.en.json import waits on this module (vite.config.mts
// hubLanguages), so the choice is made and its translation is in memory before any text is read. English needs no
// request. A translation that does not arrive (offline, a chunk a deploy removed, a slow link past the wait) leaves
// the page in English: nothing is shown about it, and the next load tries again.
import languages from 'virtual:hub-languages';
import { HUB_SOURCE_LANGUAGE, resolveLanguage, type LanguageTables } from '@kit/lang';
import { languageSources, startLanguage } from './lang-start';

export { localized } from '@kit/lang';

/** How long the page waits for a translation before it draws in English. */
const WAIT_MS = 8000;

async function load(tag: string): Promise<LanguageTables | null> {
  const loader = languages[tag];
  if (!loader) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), WAIT_MS);
    });
    return await Promise.race([loader().then((m) => m.default), late]);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

const built = Object.keys(languages);
// No window: a worker or a test without a DOM reads English.
const wanted = typeof window === 'undefined' ? HUB_SOURCE_LANGUAGE : resolveLanguage(languageSources(), [HUB_SOURCE_LANGUAGE, ...built]);
startLanguage(wanted, wanted === HUB_SOURCE_LANGUAGE ? null : await load(wanted), built);
