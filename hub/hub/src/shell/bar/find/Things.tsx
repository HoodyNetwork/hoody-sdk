// Collects what the search window lists besides pages and settings. It draws nothing. First come the lists the shell already
// holds (Bots, chats, computers, files last used): they stand in the window's first frame and ask for nothing. What only a
// page can look up (notes, emails) comes from that page's found.ts, is asked for after a short pause, and is added later.
import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { computerHandle, computerHref, computerSel, useCore } from '@core';
import { maskId } from '@kit';
import { readChooserMemory } from '@kit/pickers/fileChooser';
import { useComputerStateWord } from '@kit/data/ComputerRow';
import { formatRelative } from '@kit/format';
import { translated } from '@kit/lang';
import { usePagesOf } from '@kit/pick/usePagesOf';
import { useStrings } from '@kit/strings';
import { shownStateOf, useShellData } from '../../context';
import { botHref, useAllMenuChats, useMenuBots } from '../../menuWork';
import { usePageLink } from '../../pageLinks';
import type { DeepRef } from '../../search/types';
import { useMoreChats, type MoreChats } from '../../waitingChats';
import { useWork } from '../WorkPart';
import strings from '../strings.en.json';
import { inScope, type FindReader, type Group, type Mark, type PageFound, type Scope, type Thing, type Tone } from './find.pure';
import { useLastPlaces } from '../../way/way';

/** One that waits for the person. `to` is missing for the AI panel, which opens beside the page. */
export interface Waiting { id: string; name: string; note: string; act: string; mark: Mark; to?: string }
export interface Held { things: readonly Thing[]; /** The places of each Bot and each computer: `line` is whose they are. Only for typed words, and made when first read: an account
 *  with hundreds of computers has thousands. */ readonly places: readonly Thing[]; waiting: readonly Waiting[]; visits: readonly string[]; /** Running computers whose chats are not among `things` yet. */ more?: MoreChats }
export const NOTHING: Held = { things: [], places: [], waiting: [], visits: [] };

const TONE: Readonly<Record<string, Tone>> = { running: 'ok', failed: 'bad', expired: 'bad', starting: 'off', unknown: 'off' };
const FILES_KEPT = 30;
/** The row of places on a Bot's page, as its addresses say them. Messages is the Bot's own row; whether it has a Feed only its page knows. */
const BOT_PLACES = { work: '&tab=work', files: '&tab=files', apps: '&tab=apps', link: '&tab=link', settings: '&settings=model' } as const;
/** What people say for a place besides its name. */
export const SAYS: Readonly<Record<string, string>> = {
  work: 'work todo doing', files: 'folder document', apps: 'telegram discord whatsapp slack channel', link: 'token url address share', settings: 'model setup change configure',
  terminal: 'shell console command line', desktop: 'screen display', programs: 'app process service running', storage: 'disk space full', connect: 'ssh login connect', logs: 'history activity error',
};

/** Where the pages themselves keep the names of these places: they are translated there. */
export const PLACE_TEXT = {
  'find.on.terminal': ['pages/computers/strings.en.json', 'program.terminal'], 'find.on.desktop': ['pages/computers/strings.en.json', 'tab.desktop'],
  'find.on.files': ['pages/computers/strings.en.json', 'goto.files'], 'find.on.programs': ['pages/computers/strings.en.json', 'tab.programs'],
  'find.on.storage': ['pages/computers/strings.en.json', 'tab.storage'], 'find.on.connect': ['pages/computers/strings.en.json', 'access.title'],
  'find.on.logs': ['pages/computers/strings.en.json', 'goto.logs'], 'find.on.settings': ['pages/bots/strings.en.json', 'bot.settings'],
  'find.bot.work': ['pages/bots/strings.en.json', 'tab.work'], 'find.bot.files': ['pages/bots/strings.en.json', 'files.title'],
  'find.bot.apps': ['pages/bots/strings.en.json', 'tab.apps'], 'find.bot.link': ['pages/bots/strings.en.json', 'tab.link'],
  'find.bot.settings': ['pages/bots/strings.en.json', 'bot.settings'],
} as const satisfies Partial<Record<keyof typeof strings, DeepRef>>;
type PlaceKey = keyof typeof PLACE_TEXT;
/** "on {{computer}}": the word before the name is the language's "on". A language that puts it after the name has none here. */
export const ON_TEXT = ['pages/ai/strings.en.json', 'connect.planNote'] as const;

/** A place's name in the language the Hub is shown in, and its English name to be found by where that is another. */
export function placeName(key: PlaceKey): { name: string; also: string } {
  const [file, own] = PLACE_TEXT[key];
  const name = translated(file, own);
  return name === undefined ? { name: strings[key], also: '' } : { name, also: strings[key] };
}
export const onWord = (): string => (translated(...ON_TEXT) ?? '').split('{{')[0]!.trim();

function useHeld(allChats: number): Held {
  const t = useStrings(strings);
  const data = useShellData();
  const core = useCore();
  const word = useComputerStateWord();
  const bots = usePageLink('bots'), ai = usePageLink('ai'), computers = usePageLink('computers'), files = usePageLink('files'), board = usePageLink('board'), logs = usePageLink('logs');
  const menuBots = useMenuBots();
  // Of every running computer, also those a Bot started: whoever is named in the menu is found here.
  const menuChats = useAllMenuChats(true);
  const more = useMoreChats(data.chatHosts, allChats);
  const { waiting } = useWork();
  const visits = useLastPlaces();
  const last = (at: number | null) => (at ? [{ label: t('find.f.last'), value: formatRelative(at) }] : []);
  const pages = usePagesOf();
  const on = (name: string, id?: string) => (name ? [{ label: t('work.computer'), value: name, href: pages.computer({ id, name }) }] : []);
  const now = (waits: boolean, works: boolean): Pick<Thing, 'state'> =>
    waits ? { state: { tone: 'wait', word: t('tip.waiting') } } : works ? { state: { tone: 'ok', word: t('tip.working') } } : {};
  const things: Thing[] = [], placesOf: (() => Thing[])[] = [];
  if (bots) for (const b of menuBots) {
    const name = data.computers.find((c) => c.id === b.computer)?.name ?? '';
    const report = data.reports?.rows.find((r) => r.key === b.key)?.report;
    const says = b.ask || (report ? [report.title, report.firstLine].filter(Boolean).join(': ') : '');
    things.push({
      id: `bot:${b.key}`, group: 'bots', name: b.name, to: botHref(bots.href, b.key, b.realm, data.realmId),
      mark: { kind: 'bot', name: b.name, state: b.waiting ? 'needs' : b.running ? 'working' : 'rest' },
      line: name ? t('find.botOn', { name }) : t('work.bot'), ...now(b.waiting, b.running), ...(says ? { text: says } : {}),
      facts: [...on(name, b.computer), ...last(b.at)],
    });
    placesOf.push(() => (Object.keys(BOT_PLACES) as (keyof typeof BOT_PLACES)[]).map((k) => {
      const place = placeName(`find.bot.${k}`);
      return {
        id: `bot:${b.key}:${k}`, group: 'bots', name: place.name, to: botHref(bots.href, b.key, b.realm, data.realmId) + BOT_PLACES[k],
        mark: { kind: 'bot', name: b.name, state: 'rest' }, line: b.name, facts: on(name, b.computer), says: `${SAYS[k]!} ${place.also}`.trim(),
      };
    }));
  }
  if (ai) for (const c of menuChats) {
    things.push({
      id: `chat:${c.tail}`, group: 'bots', name: c.title, to: ai.href + c.tail,
      mark: { kind: 'agent', state: c.waiting ? 'needs' : c.active ? 'working' : 'rest' },
      line: c.computer.name ? t('find.chatOn', { name: c.computer.name }) : t('work.chat'), ...now(c.waiting, c.active), facts: [...on(c.computer.name, c.computer.id), ...last(c.at)],
    });
  }
  if (computers) for (const c of data.computers) {
    // One that is being deleted has no page to go to any more.
    if (!c.name || c.lifecycle === 'gone') continue;
    const state = shownStateOf(c);
    const city = (c.location ?? '').split(' · ')[0];
    things.push({
      id: `computer:${c.id}`, group: 'computers', name: c.name, to: computerHref(computerSel(c)), computer: c.id,
      mark: { kind: 'computer', name: c.name, color: c.color }, ...(city ? { line: city } : {}), ...(c.flag ? { flag: c.flag } : {}),
      ...(state ? { state: { tone: TONE[state] ?? 'off', word: word(state) } } : {}),
    });
    placesOf.push(() => {
      const at = computerHref(computerSel(c)), handle = computerHandle(c), runs = state === 'running';
      const ways: Readonly<Record<string, string | false | null | undefined>> = {
        terminal: runs && board && `${board.href}/open/${encodeURIComponent(handle)}/terminal-1`,
        desktop: runs && `${at}&tab=desktop`,
        files: runs && files && `${files.href}?${new URLSearchParams({ a: handle, ap: '~/', acid: c.id }).toString()}`,
        programs: `${at}&tab=programs`, storage: `${at}&tab=storage`, connect: `${at}&tab=connect`,
        logs: logs && `${logs.href}?computer=${encodeURIComponent(computerSel(c))}`,
        settings: `${at}&tab=settings`,
      };
      return Object.entries(ways).flatMap(([k, to]): Thing[] => {
        if (!to) return [];
        const place = placeName(`find.on.${k as 'terminal'}`);
        return [{ id: `computer:${c.id}:${k}`, group: 'computers', name: place.name, to, computer: c.id, mark: { kind: 'computer', name: c.name, color: c.color }, line: c.name, says: `${SAYS[k]!} ${place.also}`.trim() }];
      });
    });
  }
  // The files last given to a chat or a Bot: the Hub keeps no list of all files, and searches no computer while one types.
  if (files && core.account && !core.loggingOut) {
    const seen = new Set<string>();
    for (const { computer, path } of [...readChooserMemory('ai-attach').files, ...readChooserMemory('bot-attach').files].slice(0, FILES_KEPT)) {
      const c = data.computers.find((row) => row.id === computer?.id);
      const cut = path.lastIndexOf('/');
      const file = path.slice(cut + 1);
      if (!c || !file || /[\uD800-\uDFFF]/u.test(path)) continue;
      const folder = cut > 0 ? '/' + path.slice(0, cut) : '/';
      const to = `${files.href}?${new URLSearchParams({ computer: computerHandle(c), cid: c.id, path: folder, select: file, open: 'preview' }).toString()}`;
      if (seen.has(to)) continue;
      seen.add(to);
      things.push({
        id: `file:${to}`, group: 'files', name: file.replace(/[0-9a-f]{24}/gi, maskId), to, mark: { kind: 'sign', sign: 'folder' },
        line: t('find.fileOn', { folder, name: c.name }), facts: [{ label: t('find.f.folder'), value: folder }, ...on(c.name, c.id)],
      });
    }
  }
  let places: readonly Thing[] | undefined;
  return {
    things, get places() { return (places ??= placesOf.flatMap((make) => make())); }, visits, ...(ai && more.left > 0 ? { more } : {}),
    waiting: waiting.map((w) => ({ id: `wait:${w.key}`, name: w.name, note: w.note, act: w.act, mark: w.mark, ...(w.href ? { to: w.href } : {}) })),
  };
}

/** Hands the shell's lists over before the window is painted, and again only when something in them changed. */
export function HeldProbe({ onHeld, allChats = 0 }: { onHeld: (h: Held, /** Says the same as long as nothing in them changed. */ text: string) => void; /** How often it was asked for the chats the shell does not read by itself. */ allChats?: number }) {
  const held = useHeld(allChats);
  // The places follow from the Bots and computers themselves: they are not compared.
  const text = JSON.stringify([held.things, held.waiting, held.visits, held.more]);
  const now = useRef(held);
  useLayoutEffect(() => { now.current = held; });
  useLayoutEffect(() => { onHeld(now.current, text); }, [onHeld, text]);
  return null;
}

// What a page looks up.

const PAUSE_MS = 200;
/** Notes and emails are looked up from this many typed letters on. */
const FROM = 2;
type OnFound = (group: Group, found: readonly PageFound[] | null) => void;
interface Finder { useFound: FindReader }

const files = import.meta.glob<Finder>(['../../../pages/notes/found.ts', '../../../pages/mail/found.ts']);
const READERS = (['notes', 'mail'] as const).flatMap((page) => {
  const load = files[`../../../pages/${page}/found.ts`];
  if (!load) return [];
  const Read = lazy(async () => {
    const finder = await load().catch(() => null);
    const useFound: FindReader = finder?.useFound ?? (() => null);
    return {
      default: function PageRead({ query, onFound }: { query: string; onFound: OnFound }) {
        const text = JSON.stringify(useFound(query));
        useEffect(() => { onFound(page, JSON.parse(text) as PageFound[] | null); }, [onFound, text]);
        useEffect(() => () => onFound(page, null), [onFound]);
        return null;
      },
    };
  });
  return [{ page, Read }];
});

function One({ at: { page, Read }, query, onFound }: { at: (typeof READERS)[number]; query: string; onFound: OnFound }) {
  const served = usePageLink(page);
  return served ? <Suspense fallback={null}><Read query={query} onFound={onFound} /></Suspense> : null;
}

/** Asks the pages once typing pauses. Nothing typed: only the page whose things are being looked through. */
export function PageProbes({ query, scope, onFound }: { query: string; scope: Scope; onFound: OnFound }) {
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setAsked(query), PAUSE_MS);
    return () => clearTimeout(id);
  }, [query]);
  const on = useMemo(() => READERS.filter((r) => inScope(scope, r.page) && (scope !== 'all' || asked.length >= FROM)), [scope, asked]);
  return on.map((r) => <One key={r.page} at={r} query={asked} onFound={onFound} />);
}
