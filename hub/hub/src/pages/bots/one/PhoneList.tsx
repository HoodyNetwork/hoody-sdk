// AI & Bots on a phone: everyone one can talk to, in the menu's own list, under one page head and one quiet row. An open Bot or
// agent has the whole screen, so this page is where the person comes back to.
import { ActionMenu, AnatomySection, Button, Link, SearchField, SegmentedControl, useShellData, useStrings } from '@kit';
import { useCore } from '@core';
import { EmptyScene, LookPage, PageLead } from '@kit/look';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChatsMenu, type MenuFlags } from '../../ai/menu';
import { links as aiLinks } from '../../ai/links';
import { useAllChats } from '../../ai/parts/AllReads';
import type { ChatsAt } from '../../ai/parts/data';
import type { BotRow } from '../data';
import { botLinks } from '../links';
import pageStrings from '../strings.en.json';
import strings from './one.strings.en.json';
import s from './one.module.css';

type Show = 'all' | 'bots' | 'agents';
const SHOWS: readonly Show[] = ['all', 'bots', 'agents'];

/** What the person folded or chose here, for as long as this page of the browser lives: a chat in between changes nothing. */
let folded: ReadonlySet<string> = new Set();
let shown: Show = 'all';

const nothing = () => undefined;
const NO_SEARCH = {};

export interface PhoneListProps {
  rows: readonly BotRow[];
  computerName: (id: string) => string;
  /** What the page has to say (a sign-in, a computer that gives no answer). */
  notices?: ReactNode;
  /** The Bots are being read, or some could not be: no Bot here does not mean there is none. */
  unsure: boolean;
  /** The Bots are being read. */
  reading?: boolean;
}

/** The Bots stand on top of the list: those that come after the chats would push every row away. So long the chats wait for them. */
const TOGETHER_MS = 1_000;

export function PhoneList({ rows, computerName, notices, unsure, reading = false }: PhoneListProps) {
  const t = useStrings(strings);
  const page = useStrings(pageStrings);
  const { realm } = useCore();
  const chats = useAllChats(useMemo<ChatsAt>(() => ({ target: { project: { id: '' }, container: { id: '' } }, realm }), [realm]));
  // Nothing to list, and nothing the list would have to say (a read that runs or failed). A stopped computer may hold more: the words
  // under the picture claim nothing about it, and the notices name it.
  const none = !unsure && rows.length === 0 && !chats.isPending && !chats.error && chats.rows?.length === 0
    && (chats.followed ?? []).every((c) => !chats.errorOf?.(c.id) && !chats.busyOf?.(c.id));
  const [query, setQuery] = useState('');
  const [show, setShow] = useState(shown);
  const [shut, setShut] = useState(folded);
  const flags = useMemo<MenuFlags>(() => ({
    has: (id) => shut.has(id),
    toggle: (id) => setShut((was) => {
      const next = new Set(was);
      if (!next.delete(id)) next.add(id);
      folded = next;
      return next;
    }),
  }), [shut]);
  // The shell's own reading of the Bots, the same one the menu, the bell and the search show.
  const bots = (useShellData().menuBots ?? []).map((b) => ({ ...b, href: botLinks.item(b.key), computerName: computerName(b.computer) }));
  const [alone, setAlone] = useState(false);
  const waits = bots.length === 0 && (reading || rows.length > 0) && !alone;
  const chatsHere = !chats.isPending;
  useEffect(() => {
    if (!waits || !chatsHere) return undefined;
    const timer = setTimeout(() => setAlone(true), TOGETHER_MS);
    return () => clearTimeout(timer);
  }, [waits, chatsHere]);
  return (
    <LookPage className={s.phone}>
      <PageLead
        title={t('list.title')} sign="bot"
        // Behind the "?": the list itself starts at once.
        why={page('subtitle')}
        action={(
          <ActionMenu label={t('list.new')} placement="bottom end" trigger={<Button variant="primary" icon="plus">{t('list.new')}</Button>} items={[
            { id: 'chat', label: t('list.newChat'), description: t('list.newChatSays'), href: aiLinks.newChat, onAction: nothing },
            { id: 'bot', label: t('list.newBot'), description: t('list.newBotSays'), href: botLinks.newBot(), onAction: nothing },
          ]} />
        )}
      />
      {chats.readers}      {!none && (
        <div className={s.find}>
          <SearchField label={t('list.search')} placeholder={t('list.search')} value={query} onChange={setQuery} width="full" />
          <SegmentedControl label={t('list.show')} value={show} onChange={(v) => { shown = v; setShow(v); }} items={SHOWS.map((id) => ({ id, label: t(`list.show.${id}`) }))} />
        </div>
      )}
      {/* Its room is there from the first drawing on, so the list does not move when the page's own reading is done. */}
      <div className={s.notices}>{notices}</div>
      {none ? <EmptyScene scene="bots" title={t('list.none')} why={t('list.noneSays')} /> : (
        <div className={s.people} data-areas="">
          {waits ? <AnatomySection id="bots-people" title={t('list.title')} headless flush state={{ kind: 'loading', rows: 6 }}>{null}</AnatomySection> : <ChatsMenu query={query} path={botLinks.list} search={NO_SEARCH} go={nothing} follow={nothing} flags={flags} touch bots={bots} show={show} />}
        </div>
      )}
      {/* Under "All" the list itself has this way, among the figures. */}
      {(none || (show === 'bots' && !query.trim())) && <Link href={`${botLinks.list}?view=all`} variant="nav" className={s.all}>{t('list.all')}</Link>}
    </LookPage>
  );
}
