// Which proxy a running browser goes through, in words: host and port, never a user name or password. Without one nothing is
// said; where the browser has not said it yet, that is said, never "no proxy". Signs.tsx draws it, the left menu says it on hover.
import { useStrings } from '@kit';
import { proxyOf, type Item } from './logic';
import strings from './strings.en.json';

/** Undefined without a proxy, and for a browser that does not run. `short`: beside the proxy's own sign, which says "proxy". */
export function useVia() {
  const t = useStrings(strings);
  return (row: Pick<Item, 'available' | 'entry'>): { words: string; short: string; known: boolean } | undefined => {
    const proxy = proxyOf(row);
    if (proxy === null) return undefined;
    if (proxy === undefined) return { words: t('proxy.unknown'), short: t('proxy.unknown'), known: false };
    return proxy.at ? { words: t('proxy.at', { address: proxy.at }), short: proxy.at, known: true }
      : { words: t('proxy.some'), short: t('proxy.some'), known: true };
  };
}
