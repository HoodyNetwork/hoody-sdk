// whatHere.ts: whatText.ts with this Hub's own addresses, so its links and its computers' addresses are known.
import { hostEnv } from './host-env';
import { proxyDomain } from './hosts';
import { idIs, placeMeant, whatText, type Meant } from './whatText';

/** What a text typed or pasted into this Hub means. Reads no list and asks nothing. */
export function whatHere(text: string): Meant {
  let origin = '';
  try { origin = hostEnv().pageAddress?.origin ?? ''; } catch { origin = ''; }
  return whatText(text, { origin, proxy: proxyDomain() });
}

/** The host of an address, lower case; '' for none. */
export const hostOfUrl = (url: string | null | undefined): string => { try { return url ? new URL(url).hostname.toLowerCase() : ''; } catch { return ''; } };

/** What a row of a list can be named by, beside its words: its place in the Hub, its web address, the computer it is on. */
export interface Named { readonly to?: string; readonly host?: string; readonly computer?: string | null | undefined }

/** The `means` of a list (kit useDataView): the rows a typed id or a pasted link names, null where the text is words. */
export const rowMeans = <T>(of: (row: T) => Named) => (q: string): ((row: T) => boolean) | null => {
  const m = whatHere(q);
  if (m.kind === 'words') return null;
  return (row) => {
    const x = of(row);
    if (m.kind === 'host') return !!x.host && x.host === m.host;
    if (m.kind === 'program') return !!x.computer && idIs(x.computer, m.computer);
    if (m.kind === 'id' && x.computer && m.start === x.computer) return true;
    return !!x.to && placeMeant(x.to, m);
  };
};
