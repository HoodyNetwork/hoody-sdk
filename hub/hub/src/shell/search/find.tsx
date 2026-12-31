// Jump to finds things by the typed words that only a page can look up (the apps of the computer shown). Each such page
// names its reader in its manifest (searchFind); the shell loads it on its own, never the page, and boxes it as it does
// a navCount (lazyReader): while it loads, if its load fails or it throws, and while it answers null, it adds no row.
import { use, useLayoutEffect } from 'react';
import type { PageManifest, SearchFound } from '@kit/page';
import { lazyReaders, ReaderBox } from '../lazyReader';

type Reader = (query: string) => readonly SearchFound[] | null;
// One load per page. A load that failed stays failed until the Hub reloads (as a navCount's does).
const readerOf = lazyReaders<Reader>();

type OnFound = (page: string, found: readonly SearchFound[] | null) => void;

/** The finds that can be shown: an id, a label and a Hub path. Where they lead is checked by the palette (servesPath). */
function usable(found: unknown): SearchFound[] {
  if (!Array.isArray(found)) return [];
  return found.flatMap((x: unknown) => {
    const { id, label, to, icon, where, words } =(x ?? {}) as Partial<Record<keyof SearchFound, unknown>>;
    if (typeof id !== 'string' || typeof label !== 'string' || typeof to !== 'string' || !id || !label.trim() || !/^\/(?!\/)/.test(to)) return [];
    return [{ id, label, to, ...(typeof icon === 'string' ? { icon: icon as NonNullable<SearchFound['icon']> } : {}), ...(typeof where === 'string' && where ? { where } : {}), ...(typeof words === 'string' && words ? { words } : {}) }];
  });
}

function Probe({ page, load, query, onFound }: { page: PageManifest; load: () => Promise<{ default: Reader }>; query: string; onFound: OnFound }) {
  const useFound = use(readerOf(page, load));
  const found = usable(useFound(query));
  // By value: a reader that builds a new list each render reports once.
  const key = found.length > 0 ? JSON.stringify(found) : '';
  const id = page.id;
  useLayoutEffect(() => {
    onFound(id, key ? (JSON.parse(key) as SearchFound[]) : null);
    // Gone (the field emptied, the palette closed, a failure): the page finds nothing.
    return () => onFound(id, null);
  }, [onFound, id, key]);
  return null;
}

/** Asks each page with a searchFind for the typed words and hands what it finds to `onFound` (null: nothing). It renders
 *  nothing. `onFound` must be stable. */
export function SearchFindProbes({ pages, query, onFound }: { pages: readonly PageManifest[]; query: string; onFound: OnFound }) {
  return pages.map((page) => {
    const load = page.searchFind?.load;
    if (!load) return null;
    return (
      <ReaderBox key={page.id}>
        <Probe page={page} load={load} query={query} onFound={onFound} />
      </ReaderBox>
    );
  });
}
