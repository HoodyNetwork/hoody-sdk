// The question over all tools and settings, on the web and in a terminal. ?q= is the typed text; the views read the answers for it.
import { SearchField, useSearchParam, useStrings } from '@kit';
import strings from './strings.en.json';

export function Question() {
  const t = useStrings(strings);
  const [q = '', setQ] = useSearchParam('q');
  return <SearchField width="full" label={t('search')} placeholder={t('search')} value={q} onChange={(v) => setQ(v || undefined, { replace: true, keepScroll: true })} />;
}
