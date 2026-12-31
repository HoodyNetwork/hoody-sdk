// The terminal's menu: the areas of the web's left menu (shell/areas.ts), in the same order and with the same words. An area's own
// line opens its first page; its other pages stand below it. A page the table does not name still gets a line (areaOf), so a new
// page is never without a way to it.
import { FIRST_PAGE } from '@kit/firstPage';
import type { PageManifest } from '@kit/page';
import { AREAS, areaOf, SERVERS, type AreaId } from '../../shell/areas';
import { OWN_SERVERS } from '../../shell/serversOpen';

export interface MenuLine {
  readonly id: string;
  readonly area: AreaId;
  readonly to: string;
  /** Its page; none for Servers, a view of the Computers page. */
  readonly page?: PageManifest;
  /** The area's own line: it has the area's name. */
  readonly head: boolean;
}

/** The page an area's own line opens. The web shows some of them as a list beside the page; a terminal has one list. */
const LEAD: Readonly<Record<AreaId, string>> = {
  work: FIRST_PAGE, computers: 'computers', apps: 'apps', browsers: 'browsers', files: 'files', notes: 'notes', mail: 'mail', web: 'domains', account: 'account', board: 'board',
};
/** The bell stands in the web's top bar. A terminal has none: Notifications is a line of the account, where people look for it. */
const HOME_OF: Readonly<Record<string, AreaId>> = { notifications: 'account' };
/** In the order of the web, the account last. */
const ORDER: readonly AreaId[] = ['work', 'computers', 'apps', 'browsers', 'files', 'notes', 'mail', 'web', 'board', 'account'];
/** The area's own things stand first below its line. */
const FIRST: readonly string[] = ['bots', 'ai'];

const RANK = new Map<string, number>([...FIRST, ...AREAS.flatMap((a) => a.groups.flatMap((g) => g.ids))].map((id, i) => [id, i]));
const rank = (p: PageManifest) => RANK.get(p.id) ?? 1000 + (p.nav?.order ?? 0);
const placeOf = (p: PageManifest): AreaId => HOME_OF[p.id] ?? areaOf(p);

/** Every line of the menu, from the top. A page that works on the web alone has none. */
export function menuLines(pages: readonly PageManifest[]): readonly MenuLine[] {
  const shown = pages.filter((p) => p.nav && !p.nav.webOnly);
  return ORDER.flatMap((area): MenuLine[] => {
    const own = shown.filter((p) => placeOf(p) === area)
      .sort((a, b) => Number(b.id === LEAD[area]) - Number(a.id === LEAD[area]) || rank(a) - rank(b) || a.id.localeCompare(b.id));
    const lines = own.map((page): MenuLine => ({ id: page.id, area, to: page.path, page, head: page.id === LEAD[area] }));
    if (area === 'computers' && lines[0]?.head) lines.splice(1, 0, { id: SERVERS, area, to: OWN_SERVERS, head: false });
    return lines;
  });
}

/** The line that is marked while page `current` is open: its own, or its area's when it has none (a realm's page, All tools).
 *  Plans and Rent servers have lines of their own at the foot. */
export function lineNow(lines: readonly MenuLine[], pages: readonly PageManifest[], current: string | undefined): string | undefined {
  if (current === undefined || current === 'plans' || current === 'market' || lines.some((l) => l.id === current)) return current;
  const page = pages.find((p) => p.id === current);
  return page && lines.find((l) => l.head && l.area === placeOf(page))?.id;
}
