// The menu's area "Computers": one list of all computers under the servers they run on. A server's name leads to it, its arrow
// folds it; a computer opens in place. With one server there is nothing to group, so the computers stand alone.
import { useMemo, useState } from 'react';
import { useGo } from '@kit/nav';
import { computerHandle, computerHref, computerSel, computersMeant, useKnownVersion, useRooms, whatHere, type ServerRoom } from '@core';
import { PixelSign } from '@kit';
import { RoomMark } from '@kit/chat/RoomMark';
import { ServerHover } from '@kit/controls/ServerHover';
import { AreaGroup } from '@kit/layouts/AreaGroup';
import { AlikeName } from '@kit/data/AlikeName';
import { useComputerStateSays, type ComputerLight } from '@kit/data/ComputerRow.pure';
import { ComputerSign } from '@kit/data/ComputerSign';
import versionStrings from '@kit/states/RestartComputer.strings.en.json';
import { useStrings } from '@kit/strings';
import { useMake } from './AreasMake';
import { PanelHead } from './AreasNew';
import { Group, Quiet, Row, useMenu, useOpenHere, type RowState } from './AreasRow';
import { ComputerPlaces } from './computerPlaces/ComputerPlaces';
import { shownStateOf, useComputerLight, useShellData, type ShellComputer } from './context';
import { useComputerProgram } from './openedFrom';
import { usePageLink } from './pageLinks';
import { PickedBar } from './rowActions/Picked';
import { useServerDots } from './rowActions/useDots';
import { useGetComputerLink } from './Switchers';
import own from './areas.strings.en.json';
import s from './AreasMenu.module.css';

/** A computer in the menu; `pinned`: as large as the signs of the other pinned things. */
export function Square({ color, pinned, off }: { color?: string; pinned?: boolean; off?: boolean }) {
  return <ComputerSign color={color} size={pinned ? 24 : 20} off={off} />;
}

const STATE: Readonly<Record<string, RowState>> = { running: 'running', silent: 'unsure', failed: 'failed', expired: 'failed', reinstalled: 'stopped', paused: 'paused', starting: 'soon', unknown: 'unsure' };
/** A computer's state as a row of the menu shows it; none while it is not known. `light`: what its dot says (useComputerLight),
 *  where the row can be of one that gives no answer. */
export const rowStateOf = (c: ShellComputer, light: ComputerLight | undefined = shownStateOf(c)): RowState | undefined => light && (STATE[light] ?? 'stopped');
export const isFailed = (c: ShellComputer) => rowStateOf(c) === 'failed';

/** The computer's own row opens its overview; what stands below it is in computerPlaces/. */
function ComputerRow({ computer: c, flag }: { computer: ShellComputer; flag: boolean }) {
  const a = useStrings(own);
  const v = useStrings(versionStrings);
  const says = useComputerStateSays();
  const data = useShellData();
  const { path, search } = useMenu();
  const shown = shownStateOf(c), light = useComputerLight()(shown, c.id);
  const sel = computerSel(c);
  // A running one that waits for its restart carries the "!"; any other sign says more and stays. Only what a page has read already.
  const newer = useKnownVersion(c.id, (f) => f?.programs?.ready === true) && rowStateOf(c, light) === 'running';
  return (
    <Row id={'computer/' + c.id} computer={c.id} several={data.computers.length >= SEVERAL} name={c.name} shown={<AlikeName name={c.name} all={data.computers.map((x) => x.name)} holds={data.computerId === c.id ? 10 : 15} />} href={'/computers?sel=' + encodeURIComponent(sel)} face={<Square color={c.color} off={!!shown && shown !== 'running'} />} flag={flag ? c.flag : undefined} place={c.place} used={data.computerId === c.id ? a('inUse') : undefined} pin
      state={newer ? 'waits' : rowStateOf(c, light)} word={light && (newer ? `${says(light)}. ${v('version.ready')}` : says(light))} current={path === '/computers' && search.sel === sel}>
      <ComputerPlaces computer={c} />
    </Row>
  );
}

/** From this many computers on several can be chosen, to do one thing with all of them. */
const SEVERAL = 10;
/** From this many computers on there is a search. With more, only the server with the computer in use is open; a folded one
 *  names the computer that needs the person. */
const MANY = 8;
/** Up to this many, the computer in use shows its parts from the start. */
const FEW = 3;
/** As many computers as the shell reads at once (live.tsx containersQuery). */
const LIST_PAGE = 100;

/** `at`: the server as its page, a new computer and its menu are told which one is meant; none where the list only has a name. */
interface Rack { id: string; name: string; at?: string; flag?: string; place?: string; computers: ShellComputer[] }
/** The computers by server, by its id: Free, Plus and Pro servers share machines, so two of one account can have the same exact name
 *  (`host`), which only stands in where there is no id. Both in the order of their names, so nothing moves while states change. */
function racksOf(computers: readonly ShellComputer[], unknown: string): Rack[] {
  const racks = new Map<string, Rack>();
  for (const c of [...computers].sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true }))) {
    const at = c.server?.id ?? c.server?.host, id = at ?? c.server?.name ?? '';
    const rack = racks.get(id) ?? { id, name: c.server?.name ?? unknown, at, flag: c.server ? c.flag : undefined, place: c.server ? c.place : undefined, computers: [] };
    rack.computers.push(c);
    racks.set(id, rack);
  }
  // Those whose server the list does not tell stand last.
  return [...racks.values()].sort((x, y) => Number(!x.id) - Number(!y.id) || x.name.localeCompare(y.name, undefined, { numeric: true }));
}

function ServerGroup({ rack, many, typed, page, holds }: { rack: Rack; many: boolean; typed: boolean; page: string; holds?: string }) {
  const a = useStrings(own);
  const data = useShellData();
  const menu = useMenu();
  // The menu's own `go` only marks what was pressed: a link then opens by itself, a button has to be sent there.
  const go = useGo();
  const get = useGetComputerLink();
  const failed = rack.computers.filter(isFailed);
  const first = !many || rack.computers.some((c) => c.id === data.computerId);
  const add = get && rack.at ? get.href + '&server=' + encodeURIComponent(rack.at) : undefined;
  const dots = useServerDots(rack.at, rack.computers[0]?.id, rack.name, <PixelSign name="server" size={20} />);
  const says = failed.length ? (failed.length > 1 ? a('needsMore', { name: failed[0]?.name ?? '', count: failed.length - 1 }) : failed[0]?.name) : undefined;
  const levelHere = (r: ServerRoom) => rack.computers.some((c) => r.computers.includes(c.id)) && r.level;
  const here = useRooms(levelHere).map(levelHere);
  const room = here.includes('full') ? 'full' : here.includes('low') ? 'low' : undefined;
  // The card is made from a computer of the very server the head names, one that still stands on it; the card says the place, so
  // the flag does not say it too.
  const card = rack.computers.filter((c) => c.serverFacts && c.lifecycle !== 'gone' && c.server?.id === rack.computers[0]?.server?.id);
  const on = card.find((c) => !c.serverFacts?.ended) ?? card[0];
  return (
    <AreaGroup id={'computers.' + (rack.id || 'unknown')} name={rack.name} face={<PixelSign name="server" size={20} />} flag={rack.flag} place={on ? undefined : rack.place} count={String(rack.computers.length)}
      around={(head) => <ServerHover computer={on?.id}>{head}</ServerHover>}
      lamp={room === 'full' ? 'failed' : failed.length ? 'needs' : undefined} lampLabel={[room && a(room === 'full' ? 'diskFull' : 'diskLow'), says && a('needs', { name: says })].filter(Boolean).join('. ') || undefined} mark={room === 'low' ? <RoomMark level={room} label={a('diskLow')} /> : undefined} who={says} first={first} force={typed} holds={holds} asList
      link={rack.at ? { href: page + '/servers?server=' + encodeURIComponent(rack.at), onPress: (e) => menu.go(page + '/servers?server=' + encodeURIComponent(rack.at ?? ''), e), arrow: a('foldServer', { name: rack.name }), current: (menu.path === page || menu.path === page + '/servers') && menu.search.win === 'server-' + rack.name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') } : undefined}
      dots={dots} add={add ? { label: a('newComputer'), onPress: (e) => { menu.go(add, e); go(add); } } : undefined}>
      {rack.computers.map((c) => <ComputerRow key={c.id} computer={c} flag={false} />)}
    </AreaGroup>
  );
}

export function ComputersArea({ current, server }: { /** The page with all of them is the open one. */ current: boolean; server?: string }) {
  const a = useStrings(own);
  const data = useShellData();
  const make = useMake('computers', server);
  const page = usePageLink('computers');
  const [query, setQuery] = useState('');
  const { path, search, follow } = useMenu();
  const all = data.computers;
  const program = useComputerProgram(path);
  const open = all.find((c) => program ? computerHandle(c) === program.handle : path === '/computers' && computerSel(c) === search.sel);
  const used = all.find((c) => c.id === data.computerId);
  const first = all.length <= FEW ? all.find(isFailed)?.id ?? used?.id ?? all[0]?.id : undefined;
  useOpenHere(open && 'computer/' + open.id, first && 'computer/' + first);
  const go = useGo();
  const typed = query.trim();
  // A name, a place, a server or a project, any id of these, and whole links and SSH commands (core whatText).
  const meant = useMemo(() => whatHere(typed), [typed]);
  const found = useMemo(() => (typed ? computersMeant(meant, all) : all), [typed, meant, all]);
  const shownRealm = data.realmId === 'all' ? undefined : data.realms.find((r) => r.id === data.realmId)?.name;
  // Words may be a name; a link or an id is told what it is, and why it may not be here.
  const none = data.computersRead ? a(data.computersRead === 'loading' ? 'find.reading' : 'find.unread')
    : meant.sure && meant.kind !== 'words' ? a(meant.kind === 'id' ? 'find.noId' : 'find.noLink') : a('noComputer');
  const toFirst = () => {
    const to = typed ? (single ? found[0] : racks[0]?.computers[0]) : undefined;
    if (to) { go(computerHref(computerSel(to))); follow(); }
  };
  const racks = racksOf(found, a('otherServer'));
  const single = racksOf(all, '').length < 2;
  // Only a full first page can be part of a longer list: then the realm's own count says how many there are. Otherwise the list
  // is the whole truth, and a count read earlier would still hold computers that are deleted by now.
  const total = all.length < LIST_PAGE ? all.length : Math.max(all.length, data.realms.find((r) => r.id === data.realmId)?.computers ?? 0);
  // Whether another realm has any. How many more is not known: a computer can be in several realms, this one among them.
  const elsewhere = data.realmId !== 'all' && data.realms.some((r) => r.id !== data.realmId && !!r.computers);
  if (!page) return null;
  return (
    <>
      <PanelHead items={make} find={(all.length >= MANY || !!typed) && { label: a('findComputer'), hint: a('find.hint'), value: query, onChange: setQuery, onEnter: toFirst }} />
      <Group><Row id="computers" name={a('allComputers')} tip={a('for.computers')} href={page.href} face={<PixelSign name="computer" size={20} />} count={total || undefined} current={current} pin /></Group>
      <div className={s.tree} data-one={single || undefined}>
        {typed && !found.length ? <div role="status">
          <p className={s.none}>{none}</p>
          {!data.computersRead && <p className={s.none}>{data.computersMore ? a('find.some', { count: all.length }) : shownRealm ? a('find.inRealm', { name: shownRealm }) : meant.sure && meant.kind !== 'words' ? a('find.why') : null}</p>}
        </div>
          : single ? <ul className={s.rows}>{found.map((c) => <ComputerRow key={c.id} computer={c} flag />)}</ul>
            : racks.map((r) => <ServerGroup key={r.id} rack={r} many={all.length > MANY} typed={!!typed} page={page.href} holds={open && r.computers.includes(open) ? open.id : undefined} />)}
      </div>
      {all.length >= SEVERAL && <PickedBar computers={all} />}
      {(!typed || !found.length) && elsewhere && data.setRealm && <ul className={s.rows}><Quiet icon="dots" name={a(typed ? 'find.everywhere' : 'elsewhere')} onPress={() => data.setRealm?.('all')} /></ul>}
    </>
  );
}
