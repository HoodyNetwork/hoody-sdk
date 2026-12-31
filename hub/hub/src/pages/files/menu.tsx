// The places of Files for the left menu: the same list, order and words as the page's own (places/usePlaces.ts). Loaded,
// and read, only while the person is in Files. The menu draws the rows; this says which there are.
import type { ReactNode } from 'react';
import { computerHandle, computerSel, rememberedComputerId, useCurrentComputer } from '@core';
import { lazyPanel, useGo, useStrings } from '@kit';
import { hasAddress, stateOf, useFilesComputers, type FilesComputer, type FilesComputers } from './data';
import { usePathAsk } from './pathAsk';
import { PlaceRoots, rootOf } from './places/frame';
import { useActivePane } from './places/jumps';
import { LIST, pageHref, placeHref, searchAt, startAt, tabHref, WAITING, type Place } from './places/places.pure';
import { portal } from './places/portal';
import { usePlaces, type PlacesRead } from './places/usePlaces';
import { useBrowse } from './reach/reach';
import { sharesUiOn } from './shares/flag';
import { HOME_ITSELF, HOME_PATH, paneGiven, paneHref, paneNamed, panesOf } from './logic';
import { panesMode, usePanesChoice } from './viewmode';
import pcStrings from './pc/pc.strings.en.json';
import strings from './places/strings.en.json';
import transferStrings from './transfers/transfers.strings.en.json';

export interface MenuPlace {
  key: string;
  name: string;
  href: string;
  /** What stands behind the name's sign. */
  kind: 'home' | 'top' | 'storage' | 'shared' | 'computer' | 'page' | 'add' | 'transfers' | 'pc';
  /** A connected storage's service (the picker's value), for its own mark. */
  service?: string;
  current: boolean;
  /** What needs the person there, in words. */
  loud?: string;
  /** What it is, for those who point at it. */
  note?: string;
  /** Its three dots: the menu its folder has in a list (PathMenu.tsx). None where its files can't be opened now. */
  more?: { readonly open: boolean; readonly onNear: () => void; readonly onPress: (at: Element) => void } | undefined;
}
export interface FilePlacesProps {
  search: Readonly<Record<string, string>>;
  /** The id of a computer other than the open one: only its own places then, each opened as if the person went to
   *  that computer first. Marked only where the right one of two folders is on it and in use. */
  other?: string;
  /** `computer`: the name of the one the places are on, `id` its id. */
  draw: (places: readonly MenuPlace[], computer: string, id: string) => ReactNode;
}

/** Of two folders side by side the mark stands where the active one is, and a press opens the place in it. `beside`: the computer
 *  of the right one, while that is the active one. */
function useRight(search: FilePlacesProps['search'], computers: FilesComputers) {
  const both = panesOf(search);
  const [remembered] = usePanesChoice();
  const right = useActivePane() === 'b' && !search.place && !search.tab && panesMode(search, remembered) === 'two';
  return { both, right, beside: right ? paneNamed(computers, both.b) : undefined, inRight: (x: FilesComputer, path: string) => paneHref(search, 'b', paneGiven(computers, x, path)) };
}

const PathMenu = lazyPanel(() => import('./PathMenu'), 'PathMenu', { failed: 'nothing' });
const NOWHERE: readonly string[] = [];

/** The dots of the places of one computer, and the one menu they open. */
function usePlaceDots(c: FilesComputer, computers: FilesComputers, read: PlacesRead, at: FilePlacesProps['search'], { right, inRight }: ReturnType<typeof useRight>) {
  const { ask, open, close } = usePathAsk();
  const browse = useBrowse();
  const go = useGo();
  // While it does not run there is nothing a menu could do: its page says how to start it.
  const runs = stateOf(c) === 'running' && hasAddress(c);
  return {
    more: (p: Place): MenuPlace['more'] => (!runs || p.path === null || p.why ? undefined : {
      open: !!ask?.isOpen && ask.path === p.path,
      onNear: () => void PathMenu.preload(),
      onPress: (el) => open({ at: el, path: p.path!, name: p.name, place: p.kind === 'storage' || p.kind === 'shared' ? { manage: pageHref(at, p.key) } : {} }),
    }),
    // Outside the list it is asked from: the menu's rows are list items. Open goes where a press on the row goes.
    menu: ask ? portal(<PlaceRoots value={read.roots}><PathMenu c={c} computers={computers} ask={ask} onScreen={NOWHERE} onClose={close} onMove={(path) => (right ? go(inRight(c, path)) : browse(c, path))} /></PlaceRoots>, document.body) : null,
  };
}

/** The places of a computer the menu shows beside the open one. */
function OtherPlaces({ c, computers, search, draw }: FilePlacesProps & { c: FilesComputer; computers: FilesComputers }) {
  const read = usePlaces(c, computers);
  const side = useRight(search, computers);
  const { both: { b }, right, beside, inRight } = side;
  const at = searchAt(search, '', c);
  const folder = beside?.id === c.id ? (b.path && !b.home ? rootOf(read.roots, c.id, b.path)?.key : 'home') : undefined;
  const dots = usePlaceDots(c, computers, read, at, side);
  return <>{draw(read.here.map((p): MenuPlace => ({
    more: dots.more(p),
    key: p.key, kind: p.kind, name: p.name, href: right && p.path !== null && !p.why ? inRight(c, p.kind === 'home' ? HOME_ITSELF : p.path) : placeHref(at, c, p), current: folder === p.key,
    ...(p.kind === 'storage' && p.backend ? { service: p.backend.type } : {}), ...(p.loud ? { loud: p.loud } : {}), ...(p.why || p.note ? { note: p.why || p.note } : {}),
  })), c.name, c.id)}{dots.menu}</>;
}

function Places({ c, computers, search, draw }: FilePlacesProps & { c: FilesComputer; computers: FilesComputers }) {
  const t = useStrings(strings);
  const words = useStrings(transferStrings);
  const pc = useStrings(pcStrings);
  const read = usePlaces(c, computers);
  const side = useRight(search, computers);
  const { both, right, beside, inRight } = side;
  const pane = beside ? both.b : both.a;
  const away = !!beside && beside.id !== c.id;
  const at = searchAt(search, c.id, c);
  // The address of the page's older Storage tab opens a place too (as PlacesPage says): the folders to share, a storage, or Add a place.
  const page = search.place === LIST ? undefined
    : search.place ?? (search.tab === 'storage' ? (search.share !== undefined ? 'shared' : read.here.find((p) => p.kind === 'storage')?.key ?? 'add') : undefined);
  const folder = !page && !search.tab && !away ? (pane.path && !pane.home ? rootOf(read.roots, c.id, pane.path)?.key : 'home') : undefined;
  const on = (key: string) => page === key || folder === key;
  const dots = usePlaceDots(c, computers, read, at, side);
  const rows = read.here.map((p): MenuPlace => ({
    more: dots.more(p),
    key: p.key, kind: p.kind, name: p.name, href: right && p.path !== null && !p.why ? inRight(c, p.kind === 'home' ? HOME_ITSELF : p.path) : placeHref(at, c, p), current: on(p.key) || (!!p.backend && page === 'b:' + p.backend.id),
    ...(p.kind === 'storage' && p.backend ? { service: p.backend.type } : {}), ...(p.loud ? { loud: p.loud } : {}), ...(p.why || p.note ? { note: p.why || p.note } : {}),
  }));
  if (sharesUiOn()) rows.push({ key: 'shared', kind: 'page', name: t('shared'), href: pageHref(at, 'shared'), current: on('shared') });
  if (read.storage !== 'reading') rows.push({ key: 'add', kind: 'add', name: t('add'), href: pageHref(at, 'add'), current: on('add') });
  rows.push({ key: 'transfers', kind: 'transfers', name: words('tab.transfers'), href: tabHref(at, 'transfers'), current: page === WAITING || (!page && search.tab === 'transfers') },
    { key: 'pc', kind: 'pc', name: pc('tab.pc'), href: tabHref(at, 'pc'), current: !page && search.tab === 'pc' });
  const others =(computers.rows ?? []).filter((x) => x.id !== c.id).map((x): MenuPlace => ({ key: 'c:' + x.id, kind: 'computer', name: x.name, href: right ? inRight(x, HOME_PATH) : startAt(search, x), current: away && beside?.id === x.id }));
  return <>{draw([...rows, ...others], c.name, c.id)}{dots.menu}</>;
}

const NO_ADDRESS: Readonly<Record<string, string>> = {};
/** The computer whose files are open: the address's, else the top bar's or the one remembered, else one that runs. */
export function FilePlaces(props: FilePlacesProps) {
  const computers = useFilesComputers();
  const theirs = useCurrentComputer()?.container.id ?? rememberedComputerId();
  const rows = computers.rows ?? [];
  const { a } = panesOf(props.search);
  const other = props.other && rows.find((x) => x.id === props.other);
  if (props.other) return other ? <OtherPlaces key={other.id} c={other} computers={computers} {...props} /> : null;
  const usual = rows.find((x) => x.id === theirs) ?? rows.find((x) => x.status === 'running') ?? rows[0];
  const c = a.id ? rows.find((x) => x.id === a.id) : a.handle ? rows.find((x) => a.handle === computerHandle({ id: x.id, name: x.name }) || a.handle === computerSel({ id: x.id, name: x.name }))
    : usual;
  // No key: the whole list is drawn in here, and stands while another computer is opened. Every read is by the computer's id.
  if (c) return <Places c={c} computers={computers} {...props} />;
  // The address names a computer that is not in the list (another realm's, or gone): the listed ones stay in reach, none marked.
  // Transfers and Use from your PC belong to no computer: open, they stay marked.
  const open = props.search.place ? undefined : props.search.tab;
  return usual ? <Places c={usual} computers={computers} search={NO_ADDRESS} draw={(places, name, id) => props.draw(places.map((p) => ({ ...p, current: (p.kind === 'transfers' || p.kind === 'pc') && p.kind === open })), name, id)} /> : null;
}
