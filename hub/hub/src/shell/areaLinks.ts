// Where the sign of an area leads: to the place one last had open there in this tab, else to the area's start page. From inside the
// area it leads to the start page; AI & Bots always leads to its overview, the first page. The places come from the way back's own trail (way/way.ts), which leaves out windows and
// unfinished forms and forgets them with the account; nothing is stored here.
import { computerHandle, computersByHandle } from '@core';
import { FIRST_PAGE } from '@kit/firstPage';
import type { PageManifest } from '@kit/page';
import { areaOf, type AreaId } from './areas';
import { useShellData } from './context';
import { useLatestWork } from './lastChat';
import { openedProgram } from './openedFrom';
import { isPlans } from './serversOpen';
import { useLastPlaces } from './way/way';

const pageAt = (pages: readonly PageManifest[], path: string) => pages.find((p) => path === p.path || path.startsWith(p.path + '/'));

/** The area an address belongs to. null for a computer's program shown alone: it stands under the Board or under Computers, and its
 *  address does not say which (openedFrom.ts), so no sign leads back to one. */
export function areaOfAddress(pages: readonly PageManifest[], address: string): AreaId | null {
  const path = address.split(/[?#]/)[0] ?? '';
  // Plans has a tile of its own and belongs to no sign.
  if (openedProgram(path) || isPlans(path)) return null;
  const page = pageAt(pages, path);
  return page ? areaOf(page) : null;
}

/** The address of an area's sign. `here` is the area of the open page. */
export function useAreaLinks(pages: readonly PageManifest[], here: AreaId): (id: AreaId) => string | undefined {
  const data = useShellData();
  const visits = useLastPlaces();
  const work = useLatestWork();
  const path = (id: string) => pages.find((p) => p.id === id)?.path;
  const start = (id: AreaId): string | undefined => {
    if (id === 'files') {
      const files = path('files'), c = data.computers.find((x) => x.id === data.computerId);
      return files && c ? files + '?' + new URLSearchParams({ a: computerHandle(c), ap: '~/', acid: c.id }).toString() : files;
    }
    return path(id === 'web' ? 'domains' : id) ?? pages.find((p) => p.nav && areaOf(p) === id)?.path;
  };
  /** Its computer was deleted since: the area opens its start page then, never an error. */
  const gone = (address: string): boolean => {
    const [at = '', query = ''] = address.split('?');
    const q = new URLSearchParams(query);
    const sel = q.get('sel');
    if (!data.computers.length) return false;
    const ids = [q.get('cid'), q.get('acid')].filter((x) => x !== null);
    if (ids.length) return !ids.every((x) => data.computers.some((c) => c.id === x));
    const names = [q.get('computer'), q.get('a'), at === path('computers') ? sel : null].filter((x) => !!x);
    return names.some((x) => !computersByHandle(data.computers, x).length);
  };
  return (id) => {
    // AI & Bots opens the first page, its overview, from inside a chat too. A load without that page opens a chat.
    if (id === 'work') return path(FIRST_PAGE) ?? (path('ai') || path('bots') ? work ?? path('ai') ?? path('bots') : undefined);
    if (id === here) return start(id);
    const last = visits.find((x) => areaOfAddress(pages, x) === id);
    return last && !gone(last) ? last : start(id);
  };
}
