// Everyone one can talk to, in the left menu: Bots and agents in one list. Loaded, and read, only while the menu shows its area for them.
// Reads, coverage and actions are the chat list's own (useChats, useAllChats, useRowChat): here is only the order and the look.
import { Activity, memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { Button as Press, Link, type PressEvent } from 'react-aria-components';
import { botKeyOf, capture, computerHandle, rowMeans, usePatience, useRealms } from '@core';
import { useNewChats } from '@kit/atWork';
import { useAnswersHeard } from '@kit/heard';
import { HeardLine } from '@kit/states/HeardLine';
import type { Heard } from '@kit/states/heardWords';
import { ActionMenu, agentLogin, agentSignedOut, endHoverCard, errorSentence, maskId, noServerYet, PixelSign, RowNote, ThingHover, UnreadComputers, useAgentThing, useBotThing, useCopyEntry, useErrorInfo, useNow, useServerStep, useShellData, useStrings, type MenuEntry, type ThingCardProps } from '@kit';
import { AgentSignIn, useAgentSignIn, type SignInComp } from '@app/AgentSignIn';
import { Face } from '@kit/chat/Face';
import { Figure } from '@kit/chat/Figure';
import { NewDot, newName } from '@kit/data/Marks';
import { SR_ONLY } from '@kit/controls/SrOnly';
import { FIRST_PAGE, pageIdOf } from '@kit/firstPage';
import { AreaGroup } from '@kit/layouts/AreaGroup';
import { Branch } from '@kit/layouts/Branch';
import { Icon } from '@kit/icons';
import { PointFace } from '@kit/PointSign';
import { botCopies } from '../bots/links';
import { links as homeLinks } from '../home/links';
import { pageFaq } from './faq';
import { links as botLinks } from '../bots/links';
import { chatLink, folderLink, links } from './links';
import { aboutOf, ageOf, allRest, fewOf, matches, mix, nameOf, newsOf, placeOf, providerOf, sortChats, stay, stayFolders, talkState, type Folder, type MenuBot, type MenuChat, type Mixed, type Show, type Talk } from './menu/list.logic';
import { AgentsControl } from './menu/Foot';
import { Group, GROUP_MAX } from './menu/Group';
import { setMenuScope, useMenuScope } from './menu/menuScope';
import { useAsPressed, useHold } from '@kit/hold';
import { useKeptScroll } from '@kit/keptScroll';
import { useNear } from './menu/near';
import { useChatPins } from './menu/pins';
import { useTellPlaces, useTellShown } from './menu/shown';
import { Team, type TeamTile } from './menu/Team';
import { useAllChats } from './parts/AllReads';
import { chatChanged, onChatChanged } from './parts/chatChanged';
import type { ChatRow } from './parts/chats.logic';
import { ComputerNotice } from './parts/ComputerBand';
import { coverage, settled, wholeNow, type Source } from './parts/coverage.logic';
import { useChats, useChatsAt, type ChatsAt } from './parts/data';
import { ForkList } from './parts/ForkList';
import { listShows, useRowChat, type RowChat, type RowChatWhere } from './parts/RowChat';
import { useStoppedHere } from './parts/stoppedHere';
import { mayWork, useUnreadChats } from './parts/unread';
import aiStrings from './strings.en.json';
import paneStrings from './parts/Pane.strings.en.json';
import strings from './menu/menu.strings.en.json';
import s from './menu/ChatsMenu.module.css';

export interface MenuFlags { has: (id: string) => boolean; toggle: (id: string) => void }
export interface ChatsMenuProps {
  query: string;
  path: string;
  search: Readonly<Record<string, string>>;
  go: (href: string, event: PressEvent) => void;
  follow: () => void;
  /** What the person folded here, remembered by the menu. */
  flags: MenuFlags;
  touch: boolean;
  /** The Bots of the running computers, from the shell's own read. */
  bots: readonly MenuBot[];
  /** `bots` are all there are: every running computer told its own. Left out, a Bot may work that is not in the list. */
  botsRead?: boolean;
  show: Show;
  /** A click in the list, before its row has it: for a place that opens the rows itself. It comes after the hold, so it never sees a
   *  click that landed on another row than the pressed one. */
  onPick?: (event: MouseEvent) => void;
}

/** Coverage that is only a read in flight says nothing for this long, so a quick read never flashes the words. */
const GRACE_MS = 1500;
const BY_FOLDER = 'by:folder';
const CHAT_MEANS = rowMeans<MenuChat>((c) => ({ to: c.href || c.id, computer: c.computer }));
const BOT_MEANS = rowMeans<MenuBot>((b) => ({ to: '/bots?sel=' + encodeURIComponent(b.key), computer: b.computer }));

function useLate(gap: boolean, known: boolean, read: string): boolean {
  const [late, setLate] = useState('');
  useEffect(() => {
    if (!gap) { setLate(''); return undefined; }
    if (known) { setLate(read); return undefined; }
    const id = setTimeout(() => setLate(read), GRACE_MS);
    return () => clearTimeout(id);
  }, [gap, known, read]);
  return gap && (known || late === read);
}

/** wholeNow, kept while the same places are only read again: neither the words nor a button come and go with each reading. */
function useWhole(sources: readonly Source[], places: string): boolean {
  const last = useRef({ places: '', whole: false });
  const whole = wholeNow(sources) ?? (last.current.places === places && last.current.whole);
  useEffect(() => { last.current = { places, whole }; });
  return whole;
}

const ALL_HEARD: Heard = { reading: false, unread: [] };
/** `waiting`: the computers whose first answer is still out. Each is waited for, then named. */
function useFirstAnswers(waiting: readonly { id: string; name: string }[]): Heard {
  const over = usePatience(waiting.map((c) => c.id));
  return { reading: waiting.some((c) => !over(c.id)), unread: waiting.filter((c) => over(c.id)).map((c) => c.name) };
}

/** The computers that have not said once which chats they hold. One that did and is only read again is not among them; one whose read
 *  failed has said nothing. */
function useUnheard(all: ReturnType<typeof useAllChats>, places: string): readonly { id: string; name: string }[] {
  const said = useRef<{ places: string; ids: ReadonlySet<string> }>({ places: '', ids: new Set() });
  const out = (id: string) => all.sources.some((x) => x.computer === id && (x.kind === 'computer' || x.kind === 'sessions') && x.state === 'pending');
  const says = (id: string) => all.sources.some((x) => x.computer === id && x.kind === 'sessions' && (x.state === 'complete' || x.state === 'more'));
  const once = (id: string) => said.current.places === places && said.current.ids.has(id);
  const followed = all.followed ?? [];
  useEffect(() => { said.current = { places, ids: new Set(followed.filter((c) => once(c.id) || says(c.id)).map((c) => c.id)) }; });
  return followed.filter((c) => out(c.id) && !once(c.id) && !all.rows?.some((r) => r.computer === c.id));
}

interface ListProps extends ChatsMenuProps {
  chats: MenuChat[] | undefined;
  rowChat: RowChat;
  all: boolean;
  refresh: () => void;
  more?: (() => void) | undefined;
  loadingMore?: boolean;
  /** In place of the chats: the sign-in, or the computer that does not run. */
  place?: ReactNode;
  notes?: ReactNode;
  /** Why no chat could be read: then nothing says that there are none. */
  failed?: unknown;
  /** Some computers could not be read and `notes` says so: an empty list does not mean there is none. */
  partly?: boolean;
  /** A computer that runs could not be read, or not whole: an agent may be at work there that nobody sees here. */
  unseen?: boolean;
  /** Every chat of every realm was read: an empty list means that there is none yet. */
  whole: boolean;
  /** Whether each computer has given its first answer: until then an empty list says nothing about chats. */
  heard?: Heard;
  /** Every computer that runs was read whole: what the list does not show does not work either. */
  seen?: boolean;
  /** Stays mounted whatever the list shows: the readers of the other computers, and who of them does not answer. */
  always?: ReactNode;
  canScope: boolean;
  /** The top bar's computer; '' for none. */
  home: string;
}

function useRowMenu(o: ListProps) {
  const t = useStrings(strings);
  const { pinned, togglePin } = useChatPins();
  return (c: MenuChat): MenuEntry[] => {
    const on = pinned(c.id);
    // One of another realm is only led to: what can be done with it is offered there.
    if (c.elsewhere) return c.href ? [{ id: 'model', label: t('model'), href: chatLink({ computer: c.row.handle ?? '', realm: c.row.realm, sid: c.row.sid, id: c.computer, elsewhere: c.elsewhere }, 'model'), onAction: o.follow }] : [];
    const actions = o.rowChat.actions(c.row) as MenuEntry[];
    const model = c.href && chatLink({ computer: c.row.handle ?? '', realm: c.row.realm, sid: c.row.sid, id: c.computer }, 'model');
    return [
      { id: 'pin', label: t(on ? 'unpin' : 'pin'), onAction: () => togglePin(c.id) },
      ...(model ? [{ id: 'model', label: t('model'), href: model, onAction: o.follow }] : []),
      ...actions,
    ];
  };
}

/** So long after the person's own change to a chat the list shows it at once, also under the hand. */
const OWN_MS = 5000;

/** The face carries it as a lamp; the row says it in words for those who do not see it. */
type State = 'needs' | 'working' | 'rest';

/** The one row form: a face, a name and the time of the last word, on one line. Where it works (`sub`) stands in its card, which the
 *  pointer or the keyboard opens, and at the head of its "...". */
function TalkRow({ face, kind, name, sub, card, note, fresh, state, at, href, current, held, now, menu, fold, o }: {
  /** Beside a Bot's short name: what it does or waits for. */ note?: string | undefined;
  /** Something in it nobody has seen: the dot, and its name in strong type. */ fresh?: boolean;
  /** Its card, as every page shows it (kit/thing). */ card: ThingCardProps;
  face: ReactElement; kind: string; name: string; sub: string; state: State; at: number | null; href: string; current: boolean; /** A place below carries the mark. */ held?: boolean;
  now: number; menu: () => MenuEntry[]; fold?: { open: boolean; toggle: () => void } | undefined; o: ListProps;
}) {
  const t = useStrings(strings);
  const p = useStrings(paneStrings);
  const { near: hot, on } = useNear();
  const [open, setOpen] = useState(false);
  const turn = (on: boolean) => { if (on) endHoverCard(); setOpen(on); };
  const age = ageOf(at, now);
  const shown = hot || open || o.touch;
  const marked = current && !held;
  return (
    <div className={`${s.item}${shown ? ' ' + s.hot : ''}${fold ? ' ' + s.folds : ''}`} data-line="" data-menu-open={open ? '' : undefined} {...on}>
      <ThingHover thing={card}>
        <Link className={`${s.go}${marked ? ' ' + s.current : ''}`} href={href} isDisabled={!href} aria-current={marked ? 'page' : undefined} data-row=""
          onPress={(event) => o.go(href, event)}>
          <span className={s.lead}>{fresh && <NewDot at="row" />}<PointFace face={face} /></span>
          <bdi className={`${note ? s.short : s.title} ${newName(fresh)}`}>{name}</bdi>
          <span className={SR_ONLY}>{fresh && `, ${t('fresh')}`}, {kind}, {sub}{state !== 'rest' && `, ${p(state === 'needs' ? 'mark.needs' : 'mark.running')}`}</span>
          {note && <span className={s.sub} aria-hidden="true">{note}</span>}
          {/* Also without a time: the "..." stands in this place, never on the words. */}
          {' '}<span className={s.age}>{age}</span>
        </Link>
      </ThingHover>
      <span className={s.more} data-more=""><ActionMenu label={t('actions', { name })} about={{ name, mark: face, fact: sub }} size="sm" items={menu()} isOpen={open} onOpenChange={turn} /></span>
      {fold && <Press className={s.turn} aria-label={t('under', { name })} aria-expanded={fold.open} onPress={fold.toggle}><Icon name="chevron-right" size="sm" /></Press>}
    </div>
  );
}

/** An agent below its Bot. `stop`: the address where the Bot's page Tasks asks whether to stop it and stops it; the menu only leads there. */
function Below({ chat, now, current, stop, o }: { chat: MenuChat; now: number; current: boolean; stop: string; o: ListProps }) {
  const t = useStrings(strings);
  const p = useStrings(paneStrings);
  const { row, href } = chat;
  const age = ageOf(row.at, now);
  const card = useChatCard();
  const says = row.mark === 'ended' || row.mark === 'closed' || row.mark === 'notDecided' ? p(`mark.${row.mark}`) : t(`kid.${stateOf(chat)}`);
  const { near: hot, on } = useNear();
  const [open, setOpen] = useState(false);
  const turn = (on: boolean) => { if (on) endHoverCard(); setOpen(on); };
  // One that rests has nothing to stop, so its row has no menu.
  const stops = stateOf(chat) !== 'rest';
  const shown = stops && (hot || open || o.touch);
  const name = row.title || p('row.untitled');
  return (
    <li className={`${stops ? s.acts : ''}${shown ? ' ' + s.hot : ''}`} data-line="" {...on}>
      <ThingHover thing={card(chat)}>
        <Link className={`${s.below}${current ? ' ' + s.current : ''}`} href={href} isDisabled={!href} aria-current={current ? 'page' : undefined} data-row="" onPress={(e) => o.go(href, e)}>
          <span className={s.lead}><PointFace face={<AgentFace row={row} />} /></span>
          <bdi className={s.title}>{name}</bdi><span className={SR_ONLY}>, {says}</span>
          {' '}{(age || stops) && <span className={s.age}>{age}</span>}
        </Link>
      </ThingHover>
      {stops && <span className={s.more} data-more=""><ActionMenu label={t('actions', { name })} about={{ name, mark: <AgentFace row={row} />, fact: says }} size="sm" isOpen={open} onOpenChange={turn}
        items={[{ id: 'stop', label: t('kid.stop'), href: stop, onAction: o.follow }]} /></span>}
    </li>
  );
}

const stateOf = (c: MenuChat): State => (c.row.group === 'needs' ? 'needs' : c.row.mark === 'running' ? 'working' : 'rest');

/** Whose agent it is, and in which way it is over; '' while it is not. */
function useWho() {
  const t = useStrings(strings);
  const p = useStrings(paneStrings);
  return (row: ChatRow) => ({
    who: row.bot !== undefined ? (row.bot ? p('tag.bot', { name: row.bot }) : p('tag.botUnnamed'))
      : row.claude ? t('agent.claude') : row.agy ? t('agent.google')
        : row.agent && row.agent !== 'chat' && row.agent !== 'general' ? (/^[0-9a-f]{24}$/i.test(row.agent) ? maskId(row.agent) : row.agent) : t('agent.plain'),
    ended: row.mark === 'ended' || row.mark === 'closed' || row.mark === 'notDecided' ? p(`mark.${row.mark}`) : '',
  });
}

/** An agent's card, the same in every place of the menu: all that its row has no room for. */
function useChatCard(): (chat: MenuChat) => ThingCardProps {
  const p = useStrings(paneStrings);
  const thing = useAgentThing();
  const who = useWho();
  return (chat) => {
    const { row } = chat;
    const is = who(row);
    return thing({
      name: row.title || p('row.untitled'), provider: providerOf(row), word: is.who, state: stateOf(chat), stateWord: is.ended, folder: row.cwd, computer: chat.computerName, computerId: chat.computer, at: row.at,
      href: chat.href, folderHref: row.handle && row.cwd ? folderLink({ computer: row.handle, realm: row.realm, path: row.cwd }) : '',
    });
  };
}

/** An agent's face: a folder with the mark of whose program it is. */
function AgentFace({ row }: { row: ChatRow }) {
  return <Face kind="agent" provider={providerOf(row)} state={row.group === 'needs' ? 'needs' : row.mark === 'running' ? 'working' : 'rest'} />;
}

/** What "..." offers for a Bot, on its row and on its figure alike. */
const botMenu = (bot: MenuBot, on: boolean, toggle: () => void, follow: () => void, t: ReturnType<typeof useStrings<typeof strings>>, copyEntry: ReturnType<typeof useCopyEntry>): MenuEntry[] => [
  { id: 'pin', label: t(on ? 'unpin' : 'pin'), onAction: toggle },
  { id: 'settings', label: t('place.settings'), href: bot.href + '&settings=model', onAction: follow },
  ...(bot.running || bot.waiting ? [{ id: 'stop', label: t('bot.stop'), href: bot.href + '&do=stop', onAction: follow }] : []),
  // Its key is `<computer>~<realm>~<id>`; the UID stands in the menus of the Bots page, which reads it.
  ...copyEntry(botCopies({ id: bot.key.split('~')[2], name: bot.name, computerId: bot.computer })),
  '-',
  { id: 'delete', label: t('bot.delete'), tone: 'danger', href: bot.href + '&do=delete', onAction: follow },
];

const isHere = (bot: MenuBot, o: ListProps) => o.path === '/bots' && o.search.sel === bot.key;
/** The Bot's agent that is open, as its own page or on the Bot's page Tasks. */
const openKid = (bot: MenuBot, kids: readonly MenuChat[], openChat: string | undefined, o: ListProps) =>
  kids.find((c) => (openChat ? c.id === openChat : isHere(bot, o) && !!o.search.wsel && c.row.sid === o.search.wsel))?.id;

/** Which of a Bot's agents stand in the menu, and how many it has. The Bot's own places (Messages, Tasks, Files …) stand in a row on top
 *  of its page; here are only a few of its agents, and one row that leads to all of them on that page. `still`: the pointer is on the
 *  list, so no agent moves away under it. */
function useKids(bot: MenuBot, kids: readonly MenuChat[], openChat: string | undefined, still: boolean, o: ListProps) {
  const opened = openKid(bot, kids, openChat, o);
  const before = useRef<readonly MenuChat[] | undefined>(undefined);
  const few = fewOf(kids, opened, still ? before.current : undefined);
  useEffect(() => { before.current = few; });
  // How many it has it says itself, as its page Tasks counts them. An older one does not: then the chats read so far say it, unless
  // there are more of those to read (0: not known).
  const count = bot.open ?? (o.more ? 0 : kids.length);
  const waiting = Math.max(bot.needs ?? 0, kids.filter((c) => stateOf(c) === 'needs').length);
  const more = count > few.length || kids.length > few.length || (!!o.more && bot.open === undefined && few.length > 0);
  // The row to all of them neither comes nor goes under the pointer.
  const had = useRef(more);
  const rest = still ? had.current : more;
  useEffect(() => { had.current = rest; });
  return { opened, few, count, waiting, rest, any: few.length > 0 || rest };
}

function KidRows({ bot, kids: { opened, few, count, waiting, rest }, now, o }: { bot: MenuBot; kids: ReturnType<typeof useKids>; now: number; o: ListProps }) {
  const t = useStrings(strings);
  const all = bot.href + '&tab=work';
  return <>
    {few.map((c) => <Below key={c.id} chat={c} now={now} current={c.id === opened} o={o} stop={`${all}&win=${encodeURIComponent('bot-stop-task:' + c.row.sid)}`} />)}
    {rest && <li><Link className={`${s.quiet} ${s.rest}`} href={all} data-row="" onPress={(e) => o.go(all, e)}>
      {/* Without a number where it is not known: some languages have no form of their own for one. */}
      <span>{count > 1 ? t('kids.all', { count }) : t('kids.allTasks')}</span>
      {/* How many need the person, when not all of those stand above. */}
      {waiting > few.filter((c) => stateOf(c) === 'needs').length && <span className={s.waits}>{t('kids.allNeed', { count: waiting })}</span>}
      <Icon name="chevron-right" size="sm" />
    </Link></li>}
  </>;
}

/** The agents of the open Bot, right under the figures: the one that is open needs no unfolding. */
function OpenTasks({ bot, kids, openChat, now, still, o }: { bot: MenuBot; kids: readonly MenuChat[]; openChat: string | undefined; now: number; still: boolean; o: ListProps }) {
  const t = useStrings(strings);
  const shown = useKids(bot, kids, openChat, still, o);
  if (!shown.any) return null;
  const title = t('kids.of', { name: bot.name });
  return <section className={`${s.group} ${s.tasks}`} aria-label={title}>
    <div className={s.head} data-menu-title=""><h3>{title}</h3></div>
    <ul className={s.list} aria-label={title}><KidRows bot={bot} kids={shown} now={now} o={o} /></ul>
  </section>;
}

/** A Bot's own row, where no figures stand on top: under "Bots", and among what a search found. */
function BotLine({ talk, bot, openChat, now, still, o }: { talk: Talk; bot: MenuBot; openChat: string | undefined; now: number; still: boolean; o: ListProps }) {
  const t = useStrings(strings);
  const { pinned, togglePin } = useChatPins();
  const copyEntry = useCopyEntry();
  const card = useBotThing();
  const inside = isHere(bot, o) || talk.kids.some((c) => c.id === openChat);
  // Opens with the Bot or one of its agents; the arrow opens and closes it at any time.
  const [turned, setTurned] = useState<boolean | null>(null);
  useEffect(() => setTurned(null), [inside]);
  const kids = useKids(bot, talk.kids, openChat, still, o);
  const { opened, count, waiting } = kids;
  const open = kids.any && (turned ?? inside);
  const working = talk.kids.filter((c) => stateOf(c) === 'working').length;
  const state: State = talkState(talk);
  const place = placeOf(bot, o.bots);
  const where = place || (bot.computerName && (o.all || bot.computer !== o.home) ? bot.computerName : '');
  // Of all its tasks, as "All 3 tasks" below it and its page count them.
  const asks = waiting ? (count > 1 && count >= waiting ? t('kids.waitOf', { count: waiting, of: count }) : t('kids.wait', { count: waiting })) : '';
  // Closed, it says what waits below it; open, that stands there by itself. A bare command would not say that it waits for a yes.
  const says = (!open && asks) || (bot.ask && t('asks', { what: bot.ask })) || (asks || (bot.why ? t(`why.${bot.why}`) : working || bot.tasks ? t('kids.work', { count: Math.max(working, bot.tasks ?? 0) }) : aboutOf(bot) || (bot.running ? t('bot.works') : talk.at === null ? t('bot.new') : t('bot.idle'))));
  const on = pinned(talk.id);
  return (
    <li>
      <TalkRow face={<Figure name={bot.name} state={state} />} kind={t('kind.bot')} name={bot.name} sub={place ? `${place}, ${says}` : where ? `${says}, ${where}` : says} card={{ kind: 'bot', name: bot.name, ...card(bot.key), ...(state !== 'rest' ? { state: { tone: state, label: t(state) } } : {}), line: bot.ask || (says === t('bot.works') ? undefined : says) }} note={place ? `${place}, ${says}` : says} href={bot.href} at={talk.at} now={now} o={o}
        state={state} fresh={bot.news !== undefined} current={inside} held={open && opened !== undefined}
        fold={kids.any ? { open, toggle: () => setTurned(!open) } : undefined}
        menu={() => botMenu(bot, on, () => togglePin(talk.id), o.follow, t, copyEntry)} />
      {open && <Branch label={t('kids.of', { name: bot.name })}><KidRows bot={bot} kids={kids} now={now} o={o} /></Branch>}
    </li>
  );
}

function ChatLine({ chat, place, current, now, menu, o }: { chat: MenuChat; place: 'top' | 'folder'; current: boolean; now: number; menu: (c: MenuChat) => MenuEntry[]; o: ListProps }) {
  const t = useStrings(strings);
  const p = useStrings(paneStrings);
  const { row } = chat;
  const { who, ended } = useWho()(row);
  const card = useChatCard();
  const fresh = useNewChats().has(chat.id) && !current;
  const folder = row.cwd && nameOf(row.cwd, false, t('home'));
  // The group and the dot say that it waits or works; this line says where or by whom.
  const sub = ended || row.bot || (row.bot !== undefined && who) || (place === 'top' && folder) || who;
  return (
    <li><TalkRow face={<AgentFace row={row} />} kind={t('kind.agent')} name={row.title || p('row.untitled')} card={card(chat)} note={chat.elsewhere} sub={(o.all || chat.computer !== o.home) && place === 'top' && chat.computerName ? `${sub}, ${chat.computerName}` : sub}
      state={stateOf(chat)} fresh={fresh} at={row.at} href={chat.href} current={current} now={now} menu={() => menu(chat)} o={o} /></li>
  );
}

/** The door to the older ones: a row in the list's own columns, with an arrow where the others have their face. */
function Older({ open, words, toggle }: { open: boolean; words: string; toggle: () => void }) {
  const t = useStrings(strings);
  return <Press className={s.older} data-row="" aria-expanded={open} onPress={toggle}><span className={s.lead}><Icon name="chevron-down" size="sm" /></span><span>{open ? t('less') : words}</span></Press>;
}

/** `whole`: the only folder shown, open with all its chats. */
function FolderBlock({ folder, whole, line, o, openId }: { folder: Folder; whole: boolean; line: (c: MenuChat) => ReactNode; o: ListProps; openId: string | undefined }) {
  const t = useStrings(strings);
  const [older, setOlder] = useState(false);
  const hides = whole || folder.older.some((c) => c.id === openId);
  // The open chat is never behind a fold.
  const holds = [...folder.recent, ...folder.older].some((c) => c.id === openId) ? openId : undefined;
  const first = folder.recent[0]?.row;
  const page = first?.handle && folder.path ? folderLink({ computer: first.handle, realm: first.realm, path: folder.path }) : '';
  return (
    <li>
      {/* Its name leads to the folder's page, the arrow folds it. */}
      <AreaGroup id={'ai.' + folder.key} name={o.all && folder.computerName ? `${folder.name}, ${folder.computerName}` : folder.name} face={<PixelSign name={folder.path ? 'folder' : 'home'} size={20} />}
        link={page ? { href: page, onPress: (e) => o.go(page, e), arrow: t('under', { name: folder.name }) } : undefined} holds={holds} force={whole} asList>
        {folder.recent.map(line)}
        {(older || hides) && folder.older.map(line)}
        {folder.older.length > 0 && !hides && <li><Older open={older} words={t('older', { count: folder.older.length })} toggle={() => setOlder(!older)} /></li>}
      </AreaGroup>
    </li>
  );
}

const RANK: readonly State[] = ['needs', 'working', 'rest'];

/** Every Bot as a figure above the list: those that need the person first, then those at work, then the pinned ones. The open one
 *  carries the mark of the open page, unless one of its agents below does. `still`: the pointer is here, so none changes its place. */
function BotTeam({ o, openChat, kidsOf, still }: { o: ListProps; openChat: string | undefined; /** Its agents read so far. */ kidsOf: (key: string) => MenuChat[]; still: boolean }) {
  const t = useStrings(strings);
  const { pinned, togglePin } = useChatPins();
  const copyEntry = useCopyEntry();
  const order = useRef<readonly string[]>([]);
  const fresh = o.bots.map((bot): TeamTile => {
    const id = 'bot/' + bot.key;
    const kids = kidsOf(bot.key), kid = openKid(bot, kids, openChat, o);
    const state: State = talkState({ bot, kids });
    const opened = isHere(bot, o) || kid !== undefined;
    const why = bot.why === 'tasks' ? undefined : bot.why;
    const asking = Math.max(bot.needs ?? 0, kids.filter((c) => stateOf(c) === 'needs').length);
    return {
      id: bot.key, bot, state, opened, current: opened && !kid, place: placeOf(bot, o.bots),
      fresh: bot.news !== undefined,
      short: state !== 'needs' ? (state === 'rest' ? newsOf(bot) : '') : why ? t(`short.${why}`) : t('short.tasks', { count: asking || 1 }),
      // Its card says the state by itself, so here only what that word leaves open.
      says: state === 'needs' ? bot.ask || (why ? t(`why.${why}`) : t('kids.wait', { count: asking || 1 })) : aboutOf(bot) || (state === 'rest' ? t(bot.at === null ? 'bot.new' : 'bot.idle') : ''),
      menu: () => botMenu(bot, pinned(id), () => togglePin(id), o.follow, t, copyEntry),
    };
  });
  const place = (x: TeamTile) => (still ? order.current.indexOf(x.bot.key) + 1 || order.current.length + 1 : 0);
  // One that is gone keeps its place until the hand leaves, as in the list below: the others would move up under a press.
  const last = useRef<readonly TeamTile[]>([]);
  const gone = still ? last.current.filter((x) => !fresh.some((y) => y.id === x.id)) : [];
  useEffect(() => { last.current = tiles; });
  const tiles = [...fresh, ...gone].sort((a, b) => place(a) - place(b) || RANK.indexOf(a.state) - RANK.indexOf(b.state) || Number(pinned('bot/' + b.bot.key)) - Number(pinned('bot/' + a.bot.key)));
  useEffect(() => { order.current = tiles.map((x) => x.bot.key); });
  return <Team tiles={tiles} still={still} go={o.go} touch={o.touch} />;
}

/** The Bots and chats that wait in another realm, from the shell's own read: the menu's number counts them, so they stand in its list. */
function useElsewhere(): { bots: MenuBot[]; chats: MenuChat[] } {
  const { waitingChats, botsNeedingYou, computers } = useShellData();
  const bots = useMemo(() => (botsNeedingYou ?? []).flatMap((b): MenuBot[] => {
    const key = botKeyOf(b.computerId, b.realm, b.id);
    return b.elsewhere ? [{ key, name: b.name, href: botLinks.elsewhere(key, b.realm), computer: b.computerId, computerName: b.computerName, role: '', ask: b.elsewhere.ask, why: b.elsewhere.why, at: null, waiting: true, running: false, elsewhere: b.elsewhere.realm }] : [];
  }), [botsNeedingYou]);
  const chats = useMemo(() => (waitingChats ?? []).flatMap((c): MenuChat[] => (c.elsewhere ? [{
    id: `${c.id}|${c.realm}/${c.sid}`, computer: c.id, computerName: computers.find((x) => x.id === c.id)?.name ?? '', elsewhere: c.elsewhere,
    href: chatLink(c), row: { key: `${c.realm}/${c.sid}`, sid: c.sid, realm: c.realm, title: c.title, cwd: '', at: null, claude: false, group: 'needs', mark: 'needs', rowState: true, computer: c.id, handle: c.computer },
  }] : [])), [waitingChats, computers]);
  return { bots, chats };
}

const KINDS: readonly Show[] = ['all', 'bots', 'agents'];

/** All, Bots and Agents are three lists. The ones that were open stay drawn out of sight, each with its folds and its place, so going
 *  from one to another builds nothing anew. Where something else stands in place of the chats (a sign-in) there is only the shown one:
 *  that part is never there twice. */
function List({ always, ...given }: ListProps) {
  const { bots, chats } = useElsewhere();
  const o = { ...given, bots: bots.length ? [...bots, ...given.bots] : given.bots, chats: given.chats && chats.length ? [...chats, ...given.chats] : given.chats };
  const [seen, setSeen] = useState<readonly Show[]>([o.show]);
  if (!seen.includes(o.show)) setSeen([...seen, o.show]);
  return <>
    {KINDS.filter((kind) => kind === o.show || (!o.place && seen.includes(kind))).map((kind) => (
      <Activity key={kind} mode={kind === o.show ? 'visible' : 'hidden'}><Rows {...o} show={kind} /></Activity>
    ))}
    {o.rowChat.dialogs}
    {always}
  </>;
}

function Rows(o: ListProps) {
  const t = useStrings(strings);
  const p = useStrings(paneStrings);
  const { computers, computersMore: cut } = useShellData();
  const computer = computers.find((c) => c.id === o.home)?.name;
  // With no server nothing can work, be stopped or be read again: one sentence stands in place of the groups.
  const none = noServerYet(useServerStep()?.mode) && !o.bots.length && !o.chats?.length;
  // The page beside the menu leaves out what stands here.
  useTellPlaces();
  useTellShown(o.path === '/bots' && o.bots.some((b) => b.key === o.search.sel) ? o.search.sel ?? null : null);
  const now = useNow(true, 30_000);
  const menu = useRowMenu(o);
  const query = o.query.trim();
  const { pinned } = useChatPins();
  const [older, setOlder] = useState(false);
  const botOf = (c: MenuChat) => (c.row.origin && c.row.bot ? botKeyOf(c.computer, c.row.origin.realm, c.row.origin.botId) : '');
  // The open chat, by its computer, its realm and its id, as its address says them.
  const sid = /^\/ai\/c\/([^/]+)/.exec(o.path)?.[1];
  const open = sid ? o.chats?.find((c) => encodeURIComponent(c.row.sid) === sid && c.row.realm === o.search.realm && c.row.handle === o.search.computer &&
    (!o.search.idend || c.computer.endsWith(o.search.idend)))?.id : undefined;
  // All kinds: the Bots stand on top as figures, each with why it needs the person, the agents of the open one right under them, and
  // below only agents. "Bots" alone is the whole list of them, with what each says.
  const team = o.show === 'all';
  const kidsOf = (key: string) => (o.chats ?? []).filter((c) => botOf(c) === key);
  const openBot = team && !query ? o.bots.find((b) => isHere(b, o)) ?? (open ? o.bots.find((b) => kidsOf(b.key).some((c) => c.id === open)) : undefined) : undefined;
  // No row moves away under the mouse; what the person changes here (a pin, which kind to show) counts at once.
  const { still, pressed, on } = useHold();
  // A chat the person renamed, closed or deleted here: that counts at once.
  const own = useRef(0);
  useEffect(() => onChatChanged(() => { own.current = Date.now(); }), []);
  const over = still && Date.now() - own.current > OWN_MS;
  const kept = useRef<{ all: Mixed; pinned: typeof pinned; show: Show } | null>(null);
  const held = over && kept.current?.pinned === pinned && kept.current.show === o.show ? kept.current.all : undefined;
  const fresh = mix(o.chats ?? [], o.bots, { pinned, show: o.show, botOf, now, ...(team ? { onTop: (x: Talk) => !!x.bot } : {}) });
  // The open one is never behind a fold.
  const isOpen = (x: Talk) => (x.bot ? isHere(x.bot, o) : x.id === open) || x.kids.some((c) => c.id === open);
  const all = held ? stay(held, fresh, (x) => (x.bot ? x.kids.some((c) => c.id === open) : isOpen(x))) : fresh;
  useEffect(() => { kept.current = { all, pinned, show: o.show }; });
  const byFolder = o.flags.has(BY_FOLDER);
  // The folders hold the agents that stand neither above nor under a Bot.
  const loose = [...all.recent, ...all.older];
  const were = useRef<readonly Folder[]>([]);
  const sorted = sortChats(loose.flatMap((x) => x.chat ?? []), () => false, t('home')).folders;
  const folders = held && all !== fresh && were.current.length ? stayFolders(were.current, o.chats ?? [], sorted) : sorted;
  useEffect(() => { were.current = folders; });
  const heard = o.heard ?? ALL_HEARD;
  const answers = useAnswersHeard();
  // The one folder the person picked, while it still has chats. What waits, works or is pinned stands above it as before.
  const [picked, setPicked] = useState('');
  const only = folders.find((f) => f.key === picked);
  const line = (place: 'top' | 'folder') => (c: MenuChat) => <ChatLine key={c.id} chat={c} place={place} current={c.id === open} now={now} menu={menu} o={o} />;
  const oldBots = all.older.filter((x) => x.bot && !isOpen(x)).length;
  const talk = (x: Talk) => (x.bot ? <BotLine key={x.id} talk={x} bot={x.bot} openChat={open} now={now} still={over} o={o} /> : x.chat ? line('top')(x.chat) : null);
  const rowsOf = (list: readonly Talk[]) => list.map((x) => ({ open: isOpen(x), row: talk(x) }));
  const block = (title: string, rows: readonly Talk[]) => rows.length > 0 && (
    <section className={s.group} aria-label={title}><div className={s.head} data-menu-title=""><h3>{title}</h3></div><ul className={s.list}>{rows.map(talk)}</ul></section>
  );
  const hits = useRef<{ query: string; found: readonly Talk[] }>({ query: '', found: [] });
  const looked: { query: string; found: readonly Talk[] } = { query, found: [] };
  useEffect(() => { hits.current = looked; });
  const searched = () => {
    // A search goes through the agents of a Bot too: each stands by itself.
    // A pasted link or id finds what it names: that chat or Bot, or all on that computer.
    const chatMeans = CHAT_MEANS(query), botMeans = BOT_MEANS(query);
    const agents = o.show === 'bots' ? [] : (o.chats ?? []).filter((c) => matches(query, c.row.title, c.row.bot, c.row.cwd, c.computerName) || chatMeans?.(c)).map((chat): Talk => ({ id: chat.id, at: chat.row.at, chat, kids: [] }));
    const bots = o.show === 'agents' ? [] : o.bots.filter((b) => matches(query, b.name, b.role, b.computerName) || botMeans?.(b)).map((bot): Talk => ({ id: 'bot/' + bot.key, at: bot.at, bot, kids: [] }));
    const now = [...bots, ...agents].sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
    // Under the hand each stays where it stands, one that is gone too; what is new joins at the end.
    const stand = over && hits.current.query === query ? hits.current.found : [];
    const found = stand.length ? [...stand.map((x) => now.find((n) => n.id === x.id) ?? x), ...now.filter((n) => !stand.some((x) => x.id === n.id))] : now;
    looked.found = found;
    return <>
      {block(t('found'), found)}
      {!found.length && <p className={s.note}>{t('noneFound')}</p>}
      {o.more && <Press className={s.quiet} data-row="" isDisabled={o.loadingMore} onPress={o.more}>{p('all.showMore')}</Press>}
    </>;
  };
  // Said only of chats that were read: before the first answer the head is the plain one, and where a running computer could not be
  // read it says no more than what was seen. With the figures on top the Bots and their agents are not in this group: where one of
  // them works, the line says that. The person's own agents, left out of a list of Bots alone, are no Bots at work.
  const idle = !all.working.length && !!o.chats && o.failed == null && !o.place;
  const botsWork = idle && o.bots.some((b) => b.running || !!b.tasks || kidsOf(b.key).some((c) => c.row.mark === 'running'));
  // Nothing to stop: by all that was read, also what this list leaves out ("Bots" alone, what stands under a figure).
  // Without a computer there is no Bot to read.
  const nothing = idle && !!o.seen && !cut && (!!o.botsRead || !computers.length) && allRest(o.chats ?? [], o.bots);
  // The first page itself lists who needs the person and who works, with the way to stop them: beside it only what it does not show.
  const onPage = pageIdOf(o.path) === FIRST_PAGE;
  // The overview shows both what waits and what works: their titles open it.
  const first = { href: homeLinks.home, go: o.go };
  const cutLine = cut && <div className={s.place}><RowNote>{t('team.cut')}</RowNote></div>;
  const picture = query ? searched() : none ? <>{team && <BotTeam o={o} openChat={open} kidsOf={kidsOf} still={over} />}<p className={s.note}>{t('noServer')}</p></> : <>
    {team && <BotTeam o={o} openChat={open} kidsOf={kidsOf} still={over} />}
    {/* The chats come from every computer, the Bots only from the first page of them. */}
    {team && cutLine}
    {openBot && <OpenTasks key={openBot.key} bot={openBot} kids={kidsOf(openBot.key)} openChat={open} now={now} still={over} o={o} />}
    {/* Each number counts the rows under it. With the figures on top the words say that these are the agents: the Bots that need the
        person are marked above, and both together are the number on AI & Bots. */}
    {!onPage && all.needs.length > 0 && <Group id="ai.needs" title={t(team ? 'needs.agents' : 'needs')} to={first} rows={rowsOf(all.needs)} flags={o.flags} calls max={GROUP_MAX} />}
    {/* Always there: the way to pause and to stop, also what works under a Bot. */}
    {!onPage && <Group id="ai.working" to={first} title={t(!idle ? (team ? 'working.agents' : 'working') : botsWork ? 'working.bots' : o.unseen ? 'working.none.seen' : team ? 'working.none.agents' : 'working.none')} {...(idle ? { idle: botsWork ? 'bot' as const : 'moon' as const } : {})} rows={rowsOf(all.working)} flags={o.flags} folded max={GROUP_MAX} end={<AgentsControl nothing={nothing} />} />}
    {all.pinned.length > 0 && <Group id="ai.pinned" title={t('pinned')} rows={rowsOf(all.pinned)} flags={o.flags} />}
    <Group id="ai.recent" title={t('recent')} rows={rowsOf(loose.filter((x) => isOpen(x) && (!only || [...only.recent, ...only.older].some((c) => c.id === x.id))))} flags={o.flags}
      count={only ? only.recent.length + only.older.length : o.show !== 'bots' && (o.more || !o.chats) ? null : loose.length} end={<ActionMenu label={t('options')} size="sm" items={[
          { id: 'sort', select: 'one' as const, current: byFolder ? 'folder' : 'time', label: t('sort'), items: [
            { id: 'time', label: t('sort.time'), onAction: () => { if (byFolder) o.flags.toggle(BY_FOLDER); setPicked(''); } },
            { id: 'folder', label: t('sort.folder'), onAction: () => { if (!byFolder) o.flags.toggle(BY_FOLDER); } },
          ] },
          ...(o.canScope ? [{ id: 'scope', select: 'one' as const, current: o.all ? 'all' : 'here', label: p('scope.label'), items: [
            { id: 'here', label: p('scope.here', { computer: computer?.trim() || p('computer.thisStart') }), onAction: () => setMenuScope('here') },
            { id: 'all', label: p('scope.all'), onAction: () => setMenuScope('all') },
          ] }] : []),
          ...(folders.length > 1 ? [{ id: 'folder', select: 'one' as const, current: only?.key ?? '', label: p('list.folder'), items: [
            { id: '', label: t('folders.all'), onAction: () => setPicked('') },
            ...folders.map((f) => ({ id: f.key, label: o.all ? `${f.name}, ${f.computerName}` : f.name, onAction: () => setPicked(f.key) })),
          ] }] : []),
          { id: 'refresh', label: p('list.refresh'), icon: 'reload', onAction: o.refresh },
        ]} />}
      always={<>
        {o.show !== 'bots' && (o.place ? <div className={s.place}>{o.place}</div> : <>
          {!o.chats && <p className={s.note}>{heard.unread.length > 0 && !heard.reading ? <HeardLine heard={heard}>{null}</HeardLine> : <span role="status" /* reason: a few words where the first chat will stand; nothing of the list is there yet */>{t('loading')}</span>}</p>}
          {o.failed != null && <NotRead error={o.failed} again={o.refresh} />}
          {o.failed == null && !o.partly && o.chats?.length === 0 && <p className={s.note}>
            {heard.reading ? <span role="status" /* reason: no chats so far, but a computer may still answer; the sentence beside New chat takes its place */>{t('loading')}</span> : <HeardLine heard={heard}>{!o.whole ? p('empty.none') : o.all || !computer ? t('none.yet') : t('none.here', { computer })}</HeardLine>}
            {o.path !== links.newChat && <Link href={links.newChat} onPress={(e) => o.go(links.newChat, e)}>{p('pane.newChat')}</Link>}
          </p>}
          {o.notes}
        </>)}
        {o.show === 'bots' && !o.bots.length && <p className={s.note}><HeardLine heard={{ ...answers, unsure: o.botsRead === false }}>{t('noBots')}</HeardLine></p>}
        {o.show === 'bots' && cutLine}
      </>}>
      {(loose.length > 0 || (o.show !== 'bots' && !o.place && !!o.more)) && <>{only || byFolder ? <ul className={s.list}>
        {!only && [...all.recent, ...all.older.filter((x) => older || isOpen(x))].filter((x) => x.bot).map(talk)}
        {!only && oldBots > 0 && <li><Older open={older} words={t('olderBots', { count: oldBots })} toggle={() => setOlder(!older)} /></li>}
        {(only ? [only] : folders).map((f) => <FolderBlock key={f.key} folder={f} whole={!!only} line={line('folder')} o={o} openId={open} />)}
      </ul> : <>
        <ul className={s.list}>{[...all.recent, ...all.older.filter((x) => older || isOpen(x))].map(talk)}</ul>
        {all.older.some((x) => !isOpen(x)) && <Older open={older} words={t('older', { count: all.older.filter((x) => !isOpen(x)).length })} toggle={() => setOlder(!older)} />}
      </>}
      {only && <Press className={s.quiet} data-row="" onPress={() => setPicked('')}>{t('folders.show')}</Press>}
      {o.show !== 'bots' && !o.place && o.more && <Press className={s.quiet} data-row="" isDisabled={o.loadingMore} onPress={o.more}>{p('all.showMore')}</Press>}</>}
    </Group>
  </>;
  const box = useRef<HTMLDivElement>(null);
  useKeptScroll(box, '[data-menu-list]');
  const list = useAsPressed(picture, pressed);
  // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the links inside take the keyboard; Enter on one is a click here
  return <div ref={box} {...on}>{o.onPick ? <div onClickCapture={o.onPick}>{list}</div> : list}</div>;
}

/** The chats could not be read: that, why, and the way to try it again. */
function NotRead({ error, again }: { error: unknown; again: () => void }) {
  const t = useStrings(strings);
  const info = useErrorInfo(error);
  return <p className={s.note} role="alert" /* reason: one line of the narrow menu with its own Try again; ErrorState is a block for a page */><span>{t('notRead')} {info && errorSentence(info)}</span><Press onPress={again}>{t('notRead.again')}</Press></p>;
}

function useFaq() {
  const tp = useStrings(aiStrings);
  return { faqItem: pageFaq(tp).byId.settle, faqLabel: tp('settle.link') };
}

/** The first reading of the other computers' chats waits for a quiet moment of the browser, so long at most: the page that was pressed is
 *  drawn first. */
const QUIET_MS = 1000;
const began = new Set<string>();
/** Once an account's chats of a realm were asked for, a list that comes back asks at once: it shows what was read before. */
function useQuietStart(realm: string): boolean {
  const { account, gen } = capture();
  const place = `${account} ${gen} ${realm}`;
  const [, look] = useState('');
  const waits = !began.has(place) && typeof requestIdleCallback === 'function';
  useEffect(() => {
    if (!waits) { began.add(place); return undefined; }
    const id = requestIdleCallback(() => { began.add(place); look(place); }, { timeout: QUIET_MS });
    return () => cancelIdleCallback(id);
  }, [waits, place]);
  return !waits;
}

/** The chats of the top bar's computer. */
function Here({ at, ...o }: ChatsMenuProps & { at: ChatsAt }) {
  const p = useStrings(paneStrings);
  const id = at.target.container.id;
  const { computers } = useShellData();
  const name = computers.find((c) => c.id === id)?.name ?? '';
  const handle = name ? computerHandle({ id, name }) : '';
  const chats = useChats(at);
  // What waits or works stands here from every running computer; the rest is this computer's alone.
  const all = useAllChats(at, id);
  const quiet = useQuietStart(at.realm);
  const computerOf = (cid: string | undefined) => all.followed?.find((f) => f.id === cid)?.name ?? '';
  const refetchOf = useRef(all.refetchOf);
  refetchOf.current = all.refetchOf;
  useEffect(() => onChatChanged((chat) => { if (chat.target !== id && listShows(at.realm, chat.target, chat)) refetchOf.current(chat.target); }), [at.realm, id]);
  const unsure = agentLogin(chats.error) === 'unsure';
  const comp = useMemo<SignInComp>(() => ({ id, name, agent: { writer: false, writerWhy: 'login', signIn: 'offer', unsure } }), [id, name, unsure]);
  const signIn = useAgentSignIn(comp, null, () => chats.reread());
  const has = !!chats.rows?.length;
  const off = useStoppedHere(id, name, handle, { error: has ? null : chats.error, reading: chats.isPending, refetch: chats.refetch });
  const out = agentSignedOut(chats.error) && !has;
  const done = (chat: Parameters<typeof chatChanged>[0]) => { if (listShows(at.realm, id, chat)) chats.refetch(); chatChanged(chat); };
  const rowChat = useRowChat({
    ...useFaq(),
    where: (r): RowChatWhere | null => {
      if (!r.computer || r.computer === id) return handle ? { target: at.target, handle, scope: at.realm, name } : null;
      const target = all.targetOf(r.computer);
      return target && r.handle ? { target, handle: r.handle, scope: at.realm, name: computerOf(r.computer) } : null;
    },
    onRenamed: (_n, chat) => done(chat), onClosed: done, onDeleted: done,
  });
  const list = useMemo(() => chats.rows?.map((row: ChatRow): MenuChat => ({
    id: id + '|' + row.key, row: { ...row, handle }, computer: id, computerName: name,
    href: handle ? chatLink({ computer: handle, realm: row.realm, sid: row.sid, id }) : '',
  })), [chats.rows, id, handle, name]);
  const names = all.followed?.map((f) => f.id + f.name).join() ?? '';
  const others = useMemo(() => (all.rows ?? []).filter((r) => r.computer !== id && (r.group === 'needs' || r.mark === 'running')).map((row): MenuChat => ({
    id: row.key, row, computer: row.computer ?? '', computerName: computerOf(row.computer),
    href: row.handle ? chatLink({ computer: row.handle, realm: row.realm, sid: row.sid, ...(row.computer ? { id: row.computer } : {}) }) : '',
  })), [all.rows, names, id]); // eslint-disable-line react-hooks/exhaustive-deps -- `names` is what the lookup reads
  // A running computer that could not be read is left out: what waits there is not here.
  const silent = useUnreadChats(all, (cid, gap) => cid !== id && (gap.kind === 'refused' || (gap.kind === 'notRead' && gap.why === 'cap') || (gap.kind === 'partial' && !!all.errorOf?.(cid))));
  const own = off || out ? [] : list ?? (chats.error ? [] : undefined);
  const partial = useLate(!coverage(chats.sources), settled(chats.sources), id + '|' + at.realm);
  const proven = useWhole(chats.sources, id + '|' + at.realm);
  const failed = !!chats.error && !out && !off;
  const heard = useFirstAnswers(own ? [] : [{ id, name }]);
  return <List {...o} heard={heard} chats={own && [...own, ...others]} rowChat={rowChat} all={false} home={id} unseen={(partial && !proven) || silent.length > 0} whole={proven && at.realm === 'all'} failed={failed && !has ? chats.error : undefined} canScope={computers.length > 1} refresh={chats.refetch} more={chats.loadMore} loadingMore={chats.loadingMore}
    // On New the page has the sign-in itself, above the message box: here one line without a button, so it is asked for once.
    place={off ? <ComputerNotice state={off} /> : !out ? undefined
      : o.path === links.newChat ? <p className={s.note}><span>{p(unsure ? 'list.agentUnsure' : 'list.agentOut')}</span></p>
        : <AgentSignIn comp={comp} state={signIn} place="own" />}
    always={<>
      {quiet && all.readers}
      <UnreadComputers computers={silent} place="menu" />
    </>}
    notes={<>
      <ForkList at={at} handle={handle} computerName={name} />
      {!off && !out && (has ? partial || failed : !failed && chats.sources.some((x) => x.state === 'failed')) && <p className={s.note} role="status" /* reason: the list's one line about what it could not read, Refresh beside it */>
        <span>{chats.gatesError ? p('group.needsUnknown') : chats.gatesMore ? p('group.needsMore') : ''}{p('list.partial')}</span>
        {!chats.gatesError && chats.moreGates && <Press onPress={chats.moreGates}>{p('group.needsMoreShow')}</Press>}
        <Press onPress={chats.refetch}>{p('list.refresh')}</Press>
      </p>}
    </>} />;
}

/** The chats of every computer of the realm; each row's requests go to its own computer. */
function All({ at, canScope, ...o }: ChatsMenuProps & { at: ChatsAt; canScope: boolean }) {
  const all = useAllChats(at);
  const quiet = useQuietStart(at.realm);
  const nameOf = (id: string | undefined) => all.followed?.find((f) => f.id === id)?.name ?? '';
  const rowChat = useRowChat({
    ...useFaq(),
    where: (r): RowChatWhere | null => {
      const target = r.computer ? all.targetOf(r.computer) : null;
      return target && r.handle ? { target, handle: r.handle, scope: at.realm, name: nameOf(r.computer) } : null;
    },
    onRenamed: (_n, chat) => chatChanged(chat), onClosed: (chat) => chatChanged(chat), onDeleted: (chat) => chatChanged(chat),
  });
  const refetchOf = useRef(all.refetchOf);
  refetchOf.current = all.refetchOf;
  useEffect(() => onChatChanged((chat) => { if (listShows(at.realm, chat.target, chat)) refetchOf.current(chat.target); }), [at.realm]);
  const names = all.followed?.map((f) => f.id + f.name).join() ?? '';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `names` is what the lookup reads
  const list = useMemo(() => all.rows?.map((row): MenuChat => ({
    // Under All computers a row's key already names its computer.
    id: row.key, row, computer: row.computer ?? '', computerName: nameOf(row.computer),
    href: row.handle ? chatLink({ computer: row.handle, realm: row.realm, sid: row.sid, ...(row.computer ? { id: row.computer } : {}) }) : '',
  })), [all.rows, names]);
  const unread = useUnreadChats(all);
  // One whose first answer is still out has shown nothing yet, neither chats nor a fault.
  const awaited = (all.followed ?? []).some((c) => all.gapOf(c.id)?.kind === 'reading' && !all.rows?.some((r) => r.computer === c.id));
  const places = at.realm + '|' + (all.followed?.map((f) => f.id).join() ?? '');
  const heard = useFirstAnswers(useUnheard(all, places));
  const whole = useWhole(all.sources, places) && at.realm === 'all';
  // On a computer that does not run nothing can work; one that starts to run is a new place to read.
  const off = unread.filter((c) => !mayWork(c)).map((c) => c.id);
  const seen = useWhole(all.sources.filter((x) => !off.includes(x.computer)), places + '|' + off.join());
  return <List {...o} chats={all.rows ? list : all.error ? [] : undefined} rowChat={rowChat} all home={at.target.container.id} failed={all.rows?.length ? undefined : all.error ?? undefined} canScope={canScope} refresh={all.refetch} more={all.loadMore} loadingMore={all.loadingMore}
    always={quiet && all.readers} partly={unread.some((c) => c.reason !== 'off')} unseen={!seen && (awaited || unread.some(mayWork))} whole={whole} seen={seen} heard={heard}
    notes={<UnreadComputers computers={unread} place="menu" />} />;
}

const NOWHERE: ChatsAt['target'] = { project: { id: '' }, container: { id: '' } };

/** The former value while the new one says the same. */
function useSame<T>(next: T): T {
  const had = useRef(next);
  const same = had.current === next || JSON.stringify(had.current) === JSON.stringify(next);
  useEffect(() => { if (!same) had.current = next; });
  return same ? had.current : next;
}

/** The menu around it is drawn anew for much that says nothing of a chat. The list is drawn only when something it shows changed: what the
 *  menu hands it to call stays the same function and calls the latest one. */
export function ChatsMenu({ go, follow, onPick, bots, search, ...rest }: ChatsMenuProps) {
  const latest = useRef({ go, follow, onPick });
  useLayoutEffect(() => { latest.current = { go, follow, onPick }; });
  const [call] = useState(() => ({
    go: (href: string, event: PressEvent) => latest.current.go(href, event),
    follow: () => latest.current.follow(),
    pick: (event: MouseEvent) => latest.current.onPick?.(event),
  }));
  return <Chats {...rest} bots={useSame(bots)} search={useSame(search)} go={call.go} follow={call.follow} {...(onPick ? { onPick: call.pick } : {})} />;
}

const Chats = memo(function Chats(props: ChatsMenuProps) {
  const at = useChatsAt();
  const realm = useRealms().selected;
  const scope = useMenuScope();
  const anywhere = useMemo<ChatsAt | null>(() => (realm ? { target: NOWHERE, realm } : null), [realm]);
  // The only computer: its own list, with its Start and its agent's sign-in in place of the chats.
  const only = useShellData().computers.length === 1;
  // Every computer's, whatever the top bar shows: opening a chat there changes no row here (menu/menuScope.ts).
  if (at && (only || scope === 'here')) return <Here key={at.target.container.id + at.realm} at={at} {...props} />;
  const where = at ?? anywhere;
  return where ? <All key={where.realm} at={where} canScope={!!at} {...props} /> : null;
});
