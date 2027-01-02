// The menu's area "AI & Bots": New, the search, and the one list of Bots and agents.
// Everything here is read from what the shell already holds; no row is drawn for something that has no address.
import { useEffect, useMemo, useState } from 'react';
import { Button, Link } from 'react-aria-components';
import { useCore } from '@core';
import { PixelSign } from '@kit';
import { Face } from '@kit/chat/Face';
import { formatRelative } from '@kit/format';
import { Tooltip } from '@kit/overlays/Popover';
import { useStrings } from '@kit/strings';
import { useBotThing } from '@kit/thing/botThing';
import { PanelHead } from './AreasNew';
import { Group, Row, useMenu, useOpenHere } from './AreasRow';
import { ChatsMenuSlot } from './ChatsMenuSlot';
import { useShellData } from './context';
import { botHref, useBotsRead, useMenuBots } from './menuWork';
import { newsLine, useNewBots } from './news';
import { usePageLink } from './pageLinks';
import { useShellPrefs } from './prefs';
import own from './areasThings.strings.en.json';
import s from './AreasWork.module.css';

const BOTS = '/bots';
const AI = '/ai';

export type MenuBot = ReturnType<typeof useMenuBots>[number];

/** One Bot. Its places (Messages, Tasks, Files ...) stand in a row on top of its page, so its row is marked on all of them. */
export function BotRow({ bot, news }: { bot: MenuBot; /** The first words of a message nobody has seen. */ news?: string | undefined }) {
  const a = useStrings(own);
  const { path, search } = useMenu();
  const { realmId } = useShellData();
  const thing = useBotThing();
  const href = botHref(BOTS, bot.key, bot.realm, realmId);
  const word = bot.waiting ? a('bot.waits') : bot.running ? a('bot.works') : undefined;
  // What it does now, or when it last did something.
  const sub = (bot.ask && a('bot.asks', { what: bot.ask })) || word || news || (bot.at === null ? a('bot.idle') : a('bot.last', { when: formatRelative(bot.at) }));
  return (
    <Row id={'bot/' + bot.key} name={bot.name} href={href} face={<Face kind="bot" name={bot.name} state={bot.waiting ? 'needs' : bot.running ? 'working' : 'rest'} />} lit pin
      state={bot.waiting ? 'waits' : bot.running ? 'running' : undefined} word={word} fresh={news !== undefined} sub={sub} card={thing(bot.key) ?? { kind: 'bot', name: bot.name }} current={path === BOTS && search.sel === bot.key} />
  );
}

const rank = (b: MenuBot) => (b.waiting ? 0 : b.running ? 1 : 2);

const says = (text: string, query: string) => query.toLowerCase().split(/\s+/).every((w) => text.toLowerCase().includes(w));

const SHOWS = ['all', 'bots', 'agents'] as const;

/** Everyone one can talk to: New, the search, which kind to show, then the one list of Bots and agents. */
export function WorkThings() {
  const a = useStrings(own);
  const menu = useMenu();
  const { path, search } = menu;
  const owner = useCore().account ?? '';
  const prefs = useShellPrefs();
  const [query, setQuery] = useState('');
  const ai = usePageLink('ai');
  const page = usePageLink('bots');
  const { computers, realmId } = useShellData();
  const all = useMenuBots().sort((x, y) => rank(x) - rank(y));
  const bots = page ? all : [];
  // Bots that this list leaves out count as not read.
  const botsRead = useBotsRead() && bots.length === all.length;
  const fresh = new Map(useNewBots().map((r) => [r.key, newsLine(r)]));
  const listed = bots.map((b) => ({ ...b, news: fresh.get(b.key), href: botHref(BOTS, b.key, b.realm, realmId), computerName: computers.find((c) => c.id === b.computer)?.name || b.computerName || '' }));
  const open = bots.find((b) => path === BOTS && search.sel === b.key);
  const waits = bots.find((b) => b.waiting);
  useOpenHere(open && 'bot/' + open.key, waits && 'bot/' + waits.key);
  const saved = prefs.branches?.[owner];
  const { toggleBranch } = prefs;
  const flags = useMemo(() => ({ has: (id: string) => saved?.includes(id) ?? false, toggle: (id: string) => toggleBranch(owner, id) }), [saved, owner]); // eslint-disable-line react-hooks/exhaustive-deps -- toggleBranch is new on each render and reads nothing from it
  const rows = (which: (b: MenuBot) => boolean) => bots.filter(which).map((b) => <BotRow key={b.key} bot={b} news={fresh.get(b.key)} />);
  // An older address of the chat list with its search and folder: the search over title and folder says the same.
  const asked = path === AI ? [search.q, search.folder].filter(Boolean).join(' ') : '';
  useEffect(() => { if (asked) setQuery(asked); }, [asked]);
  const typed = query.trim();
  const newBot = path === BOTS + '/ready' || path.startsWith(BOTS + '/ready/') || (path === BOTS && search.drawer === 'new');
  const isNew = path === AI + '/new' || newBot;
  // The new page opens at what was made last (pages/ai/links.ts startLast).
  const newHref = ai ? AI + '/new?make=last' :BOTS + '?drawer=new';
  const show = SHOWS.find((x) => flags.has('show:' + x)) ?? 'all';
  const pick = (next: (typeof SHOWS)[number]) => {
    if (next === show) return;
    if (show !== 'all') flags.toggle('show:' + show);
    if (next !== 'all') flags.toggle('show:' + next);
  };
  return (
    <>
      {/* The page behind New offers all of it: a chat ready to type, a Bot, and the rest under More. */}
      <PanelHead items={[{ id: 'new', label: a('new'), href: newHref, current: isNew }]} find={{ label: a('search'), value: query, onChange: setQuery }}>
        {ai && page && <div className={s.shows} role="group" aria-label={a('show')}>
          {SHOWS.map((id) => (
            <Tooltip key={id} content={id === 'all' ? '' : a(`show.${id}.tip`)} placement="top" isDisabled={id === 'all' || menu.touch}>
              <Button aria-pressed={show === id} onPress={() => pick(id)}>{a(`show.${id}`)}</Button>
            </Tooltip>))}
          <Link href={BOTS + '?view=all'} aria-label={a('bots.all')} data-row="" aria-current={path === BOTS && !open && !newBot ? 'page' : undefined} onPress={(e) => menu.go(BOTS + '?view=all', e)}>{a('bots.see')}</Link>
        </div>}
      </PanelHead>
      {ai
        ? <ChatsMenuSlot query={query} path={path} search={search} go={menu.go} follow={menu.follow} flags={flags} touch={menu.touch} bots={listed} botsRead={botsRead} show={page ? show : 'agents'} />
        : <Group none={bots.length ? undefined : a('bots.none')}>{rows((b) => !typed || says(b.name, typed))}</Group>}
      {page && !ai && !typed && <Group>
        <Row id="bots" name={a('bots.all')} href={BOTS + '?view=all'} face={<PixelSign name="list" size={20} />} current={path === BOTS && !open && !newBot} />
      </Group>}
    </>
  );
}

