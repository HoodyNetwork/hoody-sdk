// What the Hub's shell knows of a computer, as a thing's card: its state, its server, its places and its menu. Everything comes
// from the computers the shell has listed, so naming one never sends a request. Every place and every action is made from
// this computer's own id, never from the computer the Hub works with now.
import { useCallback } from 'react';
import { computerHandle, computerHref, computerSel, useKnownVersion, useRooms, useServerFacts, useServerPlans } from '@core';
import { shownStateOf, useComputerLight, useShellData, type ShellComputer } from '../../shell/context';
import { usePageLink } from '../../shell/pageLinks';
import { ComputerLetter, useComputerStateWord } from '../data/ComputerRow';
import { formatBinaryBytes, formatElapsed, formatMoment } from '../format';
import { usePagesOf } from '../pick/usePagesOf';
import { quick } from '../quick/ask';
import { useStrings } from '../strings';
import { sizeWords } from './serverThing';
import strings from './strings.en.json';
import { ThingDots, ThingFacts, type ThingAction, type ThingCardProps, type ThingState } from './Thing';

const TONE: Readonly<Record<string, ThingState['tone']>> = { running: 'working', silent: 'unsure', failed: 'failed', expired: 'failed' };

/** Opens the one menu of a computer at `at`. */
export function openComputerMenu(c: Pick<ShellComputer, 'id' | 'name' | 'color'>, at: Element): void {
  quick.openMenu({ at, name: c.name, computer: c.id, mark: <ComputerLetter name={c.name} color={c.color} /> });
}

export interface ComputerPlace extends ThingAction { id: 'terminal' | 'desktop' | 'files' | 'start' | 'settings' }

/** Where one gets to from a computer's name, at most four. One that does not run has no terminal, desktop or files: it can be
 *  started. */
export function useComputerPlaces(): (c: ShellComputer) => readonly ComputerPlace[] {
  const t = useStrings(strings);
  const board = usePageLink('board');
  const files = usePageLink('files');
  return useCallback((c) => {
    const state = shownStateOf(c);
    const at = computerHref(computerSel(c));
    const handle = computerHandle(c);
    const settings: ComputerPlace = { id: 'settings', label: t('place.settings'), sign: 'settings', href: `${at}&tab=settings` };
    if ((state === 'stopped' || state === 'paused') && quick.has()) return [{ id: 'start', label: t(state === 'paused' ? 'place.resume' : 'place.start'), sign: 'bolt', onPress: () => quick.ask('start', [c.id]) }, settings];
    if (state !== 'running') return [settings];
    return [
      ...(board ? [{ id: 'terminal' as const, label: t('place.terminal'), sign: 'terminal' as const, href: `${board.href}/open/${encodeURIComponent(handle)}/terminal-1` }] : []),
      { id: 'desktop', label: t('place.desktop'), sign: 'screen', href: `${at}&tab=desktop` },
      ...(files ? [{ id: 'files' as const, label: t('place.files'), sign: 'folder' as const, href: `${files.href}?${new URLSearchParams({ a: handle, ap: '~/', acid: c.id }).toString()}` }] : []),
      settings,
    ];
  }, [t, board, files]);
}

/** At most this many Bots by name, then a number. */
const NAMED = 2;

/** What goes on there now: for how long it runs, its server's disk, its Bots, the chats that wait. It is drawn only while the card is
 *  open, from what the Hub has read already; what is not known, or none, is left out. */
function ComputerNow({ id, running }: { id: string; running: boolean }) {
  const t = useStrings(strings);
  const { menuBots = [], waitingChats = [], chatsAtLeast } = useShellData();
  // Only a figure that is whole and new: a computer never read, or read long ago, would make it a guess.
  const room = useRooms().find((r) => r.computers.includes(id) && (r.exact || (r.sure && r.old === undefined)));
  const bots = menuBots.filter((b) => b.computer === id).map((b) => b.name);
  const chats = waitingChats.filter((c) => c.id === id).length;
  const free = room && { free: formatBinaryBytes(room.free), total: formatBinaryBytes(room.total) };
  // Only a start the computer itself reported exactly.
  const since = useKnownVersion(id, (f) => f?.started);
  const up = running && since ? Math.max(0, Math.floor((Date.now() - Date.parse(since)) / 1000)) : undefined;
  // Three lines at most: the disk gives way first, the server's own card says it too.
  const full = up !== undefined && bots.length > 0 && chats > 0;
  return <ThingFacts facts={[
    ...(up !== undefined && since ? [{ label: t('fact.up'), value: formatElapsed(up), hint: formatMoment(since), sign: 'clock' as const }] : []),
    ...(room && free && !full ? [{ label: t('fact.disk'), value: t(room.exact ? 'disk.exact' : 'disk.most', free), sign: 'disk' as const }] : []),
    ...(bots.length ? [{ label: t('fact.bots'), value: bots.slice(0, NAMED).join(', ') + (bots.length > NAMED ? ` +${bots.length - NAMED}` : ''), sign: 'bot' as const }] : []),
    ...(chats ? [{ label: t('fact.chats'), value: chatsAtLeast ? t('chats.waitMin', { count: chats }) : t('chats.wait', { count: chats }), sign: 'chat' as const }] : []),
  ]} />;
}

/** The card of a listed computer; undefined for one the list does not hold or that is gone. */
export function useComputerThing(): (c: ShellComputer | undefined) => ThingCardProps | undefined {
  const t = useStrings(strings);
  const word = useComputerStateWord();
  const lightOf = useComputerLight();
  const places = useComputerPlaces();
  const planFor = useServerPlans();
  const own = useServerFacts();
  const pages = usePagesOf();
  return useCallback((c) => {
    if (!c || c.lifecycle === 'gone') return undefined;
    const state = shownStateOf(c), light = lightOf(state, c.id);
    const { server } = c;
    const place = c.place ?? server?.city;
    // The size the server's own card says: its plan counts where the Hub has read it, and right after an upgrade none is said.
    const f = c.serverFacts && own(c.serverFacts);
    const size = f && server ? sizeWords(f, f.kind === 'free' ? undefined : planFor(f.id), server.name) : '';
    return {
      kind: 'computer', name: c.name, colour: c.color,
      state: light ? { tone: TONE[light] ?? 'rest', label: word(light) } : undefined,
      line: place, flag: place ? c.flag : undefined,
      // The exact name stands on the server's own page; here only under the pointer, where a person gave the server another.
      facts: [server ? { sign: 'server', label: t('fact.server'), value: server.name, href: pages.server(c.id), ...(server.saved && server.host && server.host !== server.name ? { hint: server.host } : {}) } : null, size ? { sign: 'pulse', label: t('fact.size'), value: size } : null],
      extra: <ComputerNow id={c.id} running={state === 'running'} />,
      places: places(c),
      onMenu: quick.has() ? (at) => openComputerMenu(c, at) : undefined,
    };
  }, [t, word, lightOf, places, planFor, own, pages]);
}

/** The dots alone, for a place that is about one computer and does not name it (its ways in a Bot's head). */
export function ComputerDots({ id }: { id: string }) {
  const c = useShellData().computers.find((x) => x.id === id);
  return c && c.lifecycle !== 'gone' && quick.has() ? <ThingDots name={c.name} onMenu={(at) => openComputerMenu(c, at)} /> : null;
}
