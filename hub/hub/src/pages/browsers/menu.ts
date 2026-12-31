import { useStrings } from '@kit/hooks';
import { usePathname, useSearch } from '@kit/nav';
import { useGo, type MenuEntry } from '@kit';
import { useStoredBoards } from '../board/data';
import { links as boardLinks, useBoardAddEntry } from '../board/links';
import { isProgramTile } from '../board/model/boards';
import { useShelf } from './data';
import { useBrowserEntries } from './entries';
import { useDoing, useTitle } from './farm';
import { browserLink } from './links';
import { byDoing, doingOf, selection, targetOf, type Address } from './logic';
import { useVia } from './Via';
import strings from './strings.en.json';

/** How many browsers run, all of them: useBrowserRows gives only the first few. */
export function useBrowserCount() {
  return [...useShelf().values()].filter(entry => entry.session && !entry.session.attached && doingOf({ available: entry.computer.status === 'running', entry }) !== 'off').length;
}

/** The browsers for the left menu, in the order of the page: up to 8 that run, then up to 8 that are stopped. Asks nothing
 *  itself. `name`: what is open there. `computer`: the name to group by. `words`: what it does now. `state`: waiting (for the
 *  person), running (something works in it), stopped, or none for a free one. */
export function useBrowserRows() {
  const shelf = useShelf();
  const t = useStrings(strings);
  const doing = useDoing();
  const title = useTitle();
  const via = useVia();
  const entries = useBrowserEntries();
  const go = useGo();
  const toBoard = useBoardAddEntry();
  const boards = useStoredBoards()?.boards ?? [];
  // One that stands on a Board already leads there, as on the page.
  const boardOf = (row: Address): MenuEntry[] => {
    const on = boards.find(board => Object.values(board.tiles).some(tile => isProgramTile(tile) && tile.program === 'browser' && tile.computer === row.computer.id && tile.session === row.index));
    return on ? [{ id: 'board', label: t('openBoard'), icon: 'board', onAction: () => go(boardLinks.boardById(on.id)) }] : toBoard(targetOf(row), { program: 'browser', session: row.index });
  };
  const path = usePathname();
  const search = useSearch();
  const sel = path === '/browsers' ? search.sel : undefined;
  const all = [...shelf.values()].map(entry => ({ computer: entry.computer, index: entry.index, available: entry.computer.status === 'running', entry }))
    .filter(row => row.available && row.entry.session && !row.entry.session.attached).sort(byDoing);
  const live = all.filter(row => doingOf(row) !== 'off').slice(0, 8);
  // Any number can be asked and most were never used: of the stopped ones only the first of a computer is a row.
  const stopped = all.filter(row => doingOf(row) === 'off' && row.index === 1).slice(0, 8);
  return [...live, ...stopped].map(row => {
    const key = selection(row);
    const now = doing(row);
    const tip = t('address', { computer: row.computer.name, n: row.index });
    const proxy = via(row);
    // Nothing is open in a stopped one: its computer tells it from the others.
    return { key, name: now.doing === 'off' ? tip : title(row), computer: row.computer.name, tip,
      // One with a proxy has a sign of its own; pointing at the row says which, or that it is not known.
      words: proxy ? now.words + ' \u00b7 ' + proxy.words : now.words, ...(proxy?.known ? { sign: 'tunnel' as const } : {}),
      href: browserLink(key), current: sel === key,
      // Its windows have an address on the page, which asks before it restarts or stops one.
      menu: entries(row, { openWindow: name => go(browserLink(key) + '&win=' + name), board: boardOf(row) }),
      ...(now.doing === 'free' ? {} : { state: now.doing === 'waits' ? 'waiting' as const : now.doing === 'off' ? 'stopped' as const : now.doing === 'failed' ? 'failed' as const : 'running' as const }) };
  });
}
