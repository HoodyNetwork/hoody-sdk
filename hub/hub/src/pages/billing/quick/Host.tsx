// What the "..." of a server opens, wherever its row stands: the same steps as on its line in "Your servers" (parts/have), read
// for that server by its key. The shell draws this the first time such a menu is asked for (shell/rowActions).
import { routingNode, useComputersAll, useCore } from '@core';
import { ActionMenu, useGo, useStrings, type MenuEntry } from '@kit';
import { quick, type RowMenuAsk } from '@kit/quick/ask';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { links as computersLinks } from '../../computers/links';
import { links } from '../links';
import { useHave, useServerMenu, type HaveRead } from '../parts/have/Have';
import type { Machine } from '../parts/have/room.pure';
import haveStrings from '../parts/have/strings.en.json';
import strings from './strings.en.json';

export function ServerHost() {
  const menu = useSyncExternalStore(quick.subscribe, quick.menu, quick.menu);
  return menu?.of?.kind === 'server' ? <ServerMenu key={menu.n} about={menu} id={menu.of.id} holds={menu.of.holds} /> : null;
}

/** Drawn only while it is open, so nothing is read for servers in between. */
function ServerMenu({ about, id, holds }: { about: RowMenuAsk; id: string; holds: string | undefined }) {
  const have = useHave();
  // A row of the left list knows the host, and several servers of one account can stand on one host. So the computer the row is named
  // by says which server is meant; without one, the host does only when everything on it is one server's.
  const all = useComputersAll();
  const rows = (all.rows ?? []) as readonly { id: string; server_id?: unknown; server_name?: unknown }[];
  const said = new Set((holds ? rows.filter((c) => c.id === holds) : all.complete ? rows.filter((c) => routingNode(c) === id) : []).map((c) => c.server_id));
  const [only] = said.size === 1 ? said : [];
  const serverId = typeof only === 'string' && only ? only : undefined;
  const m = have.machines.find((x) => x.serverId === id)
    ?? (holds ? have.machines.find((x) => x.computers.some((c) => c.id === holds)) : undefined)
    ?? (serverId ? have.machines.find((x) => x.serverId === serverId) : undefined);
  const [steps, setSteps] = useState<MenuEntry[] | null>(null);
  const waiting = useWaiting(id, have, !serverId && (all.loading || all.more || (rows.length > 0 && !have.anyComputer)), !!m);
  // Known as the menu opens: it starts with the steps, which come before anything is painted, and never with a line that waits.
  const [knownAtOnce] = useState(!!m);
  // One menu from the first moment to the last: another in its place would take the keyboard away from the row.
  return <>{m && <Steps m={m} onSteps={setSteps} />}{(steps || !knownAtOnce) && <Menu about={about} items={m && steps ? steps : waiting} />}</>;
}

/** Draws nothing: tells the menu what one can do with the server. */
function Steps({ m, onSteps }: { m: Machine; onSteps: (items: MenuEntry[]) => void }) {
  const t = useStrings(strings);
  const banned = !!useCore().identity?.banned;
  // Here the server is named above the entries, and its page is one of several places to go.
  const items = useServerMenu(m, banned, links.plans).map((x) => (typeof x !== 'object' || !('id' in x) ? x : x.id === 'open' ? { ...x, label: t('page') } : x.id === 'computer' ? { ...x, label: t('computer') } : x));
  // An entry goes where the newest read says, also when its words stayed the same.
  const newest = useRef(items);
  useLayoutEffect(() => { newest.current = items; });
  const press = (id: string) => { for (const x of newest.current) if (typeof x === 'object' && 'id' in x && x.id === id) x.onAction?.(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- told again when an entry reads otherwise or the server is another one
  useLayoutEffect(() => onSteps(items.map((x) => (typeof x === 'object' && 'id' in x ? { ...x, onAction: () => press(x.id) } : x))), [JSON.stringify(items), m.row.id]);
  return null;
}

/** Its page needs no answer about money; the rest says why it is not there. */
function useWaiting(id: string, have: HaveRead, reading: boolean, known: boolean): MenuEntry[] {
  const t = useStrings(strings), w = useStrings(haveStrings);
  const go = useGo();
  const failed = have.trouble !== null && have.trouble !== 'stale';
  // Which computers are on it is a read of its own: until it is there, a server is not said to be missing.
  // Known, with its steps not told yet, it is "reading" too: said to be missing or unread, that line would stay in the open menu.
  const note = known ? 'reading' : failed ? 'unread' : have.pending || reading ? 'reading' : 'gone';
  // Alone, and with an id of its own: an open menu gives way to its real list only when the two share no entry (kit/overlays/Menu.still.ts).
  // With the page beside it this line stayed, greyed, above the steps that came in.
  if (note === 'reading') return [{ id: 'reading', label: t(note), isDisabled: true, onAction: () => undefined }];
  return [
    { id: 'open', label: t('page'), icon: 'server', onAction: () => go(computersLinks.server(id)) },
    // Pressed, the line reads again, and what was read takes its place; where this sign-in may not read them it only says so.
    failed && have.retry ? { id: 'note', label: t(note), icon: 'reload', stays: true, relists: true, onAction: have.retry } : { id: 'note', label: failed ? w('unread') : t(note), isDisabled: true, onAction: () => undefined },
  ];
}

function Menu({ about, items }: { about: RowMenuAsk; items: MenuEntry[] }) {
  const t = useStrings(strings);
  const anchor = useRef<Element | null>(about.at);
  return <ActionMenu trigger={null} anchor={anchor} placement={about.at.closest('[data-hub-sidebar]') ? 'end top' : 'bottom end'} isOpen onOpenChange={(o) => { if (!o) quick.closeMenu(); }}
    label={t('actions', { name: about.name })} about={{ name: about.name, ...(about.mark ? { mark: about.mark } : {}) }} items={items} />;
}
