// All realms: one card each with its computers and how many get in, a press away from the list of them; then what is the same in
// every realm. Many realms are a list with a filter. A realm's name opens it; the realm in use is chosen in the top bar.
import { useRealmCap } from '@core';
import { Band, Button, followPageLink, Icon, Link, Skeleton, useDataView, useGo, usePageLink, useSearchParam, useStrings } from '@kit';
import { ListSearch } from '@kit/data/ListSearch';
import { Area, EmptyScene, LookPage, PageLead, Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import { links as vaultLinks } from '../../vault/links';
import { links } from '../links';
import strings from '../strings.en.json';
import type { RealmWorld, Room } from '../account';
import { realmStyle, RealmSquare } from './ColourSquares';
import { botWords, ComputerLine, whoCount } from './rows';
import { WhoWindow } from './WhoWindow';
import s from './realms.module.css';

const NO_COLUMNS: readonly never[] = [];
/** In the address in place of a realm: those that reach every one. */
const EVERY = 'every';
/** Computers a card names before it says how many more there are. */
const SHOWN = 4;
/** From here on the realms are rows with a filter. */
const MANY = 10;

function Card({ room, inUse, unread, count, onWho }: { room: Room; inUse: boolean; unread: boolean; /** Who gets in now; undefined: not read. */ count: number | undefined; onWho: () => void }) {
  const t = useStrings(strings);
  const list = room.computers;
  const more = (list?.length ?? 0) - SHOWN;
  const bots = botWords(t, room.bots);
  return (
    <li style={realmStyle(room.tint)}>
      <Area
        className={s.room}
        title={room.name}
        action={<span className={s.head}>
          {inUse && <span className={s.now}>{t('all.inUse')}</span>}
          <Link variant="nav" href={links.item(room.id)} aria-label={t('all.openNamed', { name: room.name })}>{t('all.open')}</Link>
        </span>}
        foot={<>
          <Button size="sm" chip={false} aria-label={count === undefined ? t('who.of', { name: room.name }) : t('all.whoNamed', { name: room.name, count })} onPress={onWho}>
            {count === undefined ? t('all.who') : t('all.whoCount', { count })}
          </Button>
          {bots && <span className={s.bots}>{bots}</span>}
        </>}
      >
        {!list ? (unread ? <p className={s.quiet}>{t('all.unread')}</p> : <Skeleton variant="list" rows={2} />) : list.length === 0 ? <p className={s.quiet}>{t(unread ? 'all.unread' : 'all.nothing')}</p> : (
          <Rows label={t('all.computersIn', { name: room.name })}>
            {list.slice(0, more === 1 ? SHOWN + 1 : SHOWN).map((c) => <ComputerLine key={c.id} c={c} realm={room.id} />)}
          </Rows>
        )}
        {more > 1 && <Link variant="nav" href={links.item(room.id)}>{t('all.more', { count: more })}</Link>}
      </Area>
    </li>
  );
}

function List({ rooms, selected }: { rooms: readonly Room[]; selected: string }) {
  const t = useStrings(strings);
  const view = useDataView<Room>({ rows: rooms, columns: NO_COLUMNS, getRowId: (r) => r.id, search: (r) => [r.name, ...(r.computers ?? []).map((c) => c.name)], param: 'all' });
  const hits = view.matchedRows;
  return (
    <Area title={t('all.list')} count={rooms.length} tools={<ListSearch view={view} label={t('all.find')} size="md" />}>
      {hits.length === 0 ? <p className={s.quiet}>{t('all.noHit')}</p> : (
        <Rows label={t('all.list')}>
          {hits.map((r) => (
            <ThingRow
              key={r.id}
              mark={<RealmSquare tint={r.tint} />}
              name={r.name}
              line={r.computers?.length ? r.computers.map((c) => c.name).join(', ') : t('all.nothing')}
              {...(r.id === selected ? { end: <span className={s.now}>{t('all.inUse')}</span> } : { end: r.computers ? t('summary.count', { count: r.computers.length }) : '' })}
              href={links.item(r.id)}
            />
          ))}
        </Rows>
      )}
    </Area>
  );
}

export function AllRealms({ world, questions }: { world: RealmWorld; questions: ReactNode }) {
  const t = useStrings(strings);
  const go = useGo();
  const cap = useRealmCap();
  const billing = usePageLink('billing');
  const { rooms, picker, selected } = world;
  // Who gets in is a window with a link of its own: ?win=who&of=<realm>, or of=every for those that reach all of them.
  const [asked, setAsked] = useSearchParam('win');
  const [of, setOf] = useSearchParam('of');
  const room = rooms?.find((r) => r.id === of);
  const who = (id: string) => { setOf(id); setAsked('who', { replace: true }); };
  const everyone = whoCount(world);
  const make = <Button variant="primary" icon="plus" onPress={() => go(links.create)}>{t('title')}</Button>;
  const loose = picker.rows?.filter((c) => c.realms.length === 0) ?? [];
  const full = cap.k !== 'none' && cap.reached;
  return (
    <LookPage>
      <PageLead
        title={t('all.title')}
        why={cap.k === 'use' ? `${t('all.why')} ${t('all.used', { used: cap.used, max: cap.max })}` : t('all.why')}
        sign="office"
        {...(rooms?.length === 0 ? {} : { action: make })}
      />
      {full && (
        <Band tone="warn" /* noDetails: the realm list's own answer about the limit; nothing was sent or refused */ actions={cap.upgrade && billing ? <Button size="sm" onPress={() => followPageLink(billing, go)}>{t('limit.upgrade')}</Button> : undefined}>
          {t('limit.band')}
        </Band>
      )}
      {picker.error ? <Band tone="warn" error={picker.error} actions={<Button size="sm" onPress={world.again}>{t('names.retry')}</Button>}>{t('all.errorBand')}</Band> : null}
      {rooms === null ? <Skeleton variant="cards" /> : rooms.length === 0 ? (
        <Area title={t('all.list')} flush><EmptyScene scene="computers" title={t('all.emptyTitle')} why={t('all.emptyWhy')} action={make} /></Area>
      ) : rooms.length >= MANY ? <List rooms={rooms} selected={selected} /> : (
        <ul className={s.cards} aria-label={t('all.list')}>{rooms.map((r) => <Card key={r.id} room={r} inUse={r.id === selected} unread={!!picker.error || picker.partial} count={whoCount(world, r)} onWho={() => who(r.id)} />)}</ul>
      )}
      {loose.length > 0 && (
        <Area title={t('all.loose')} count={loose.length} note={t('all.looseWhy')}>
          <Rows label={t('all.loose')}>{loose.map((c) => <ComputerLine key={c.id} c={c} place />)}</Rows>
        </Area>
      )}
      <Area title={t('every.title')}>
        <Rows label={t('every.title')}>
          <ThingRow sign="key" name={t('who.everywhere')} line={everyone === undefined ? t('every.whoLine') : everyone === 1 ? t('every.whoYou') : t('every.whoKeys', { count: everyone - 1 })} onPress={() => who(EVERY)} end={<Icon name="chevron-right" size="sm" />} />
          <ThingRow sign="lock" name={t('every.vault')} line={t('every.vaultLine')} href={vaultLinks.list} end={<Icon name="chevron-right" size="sm" />} />
        </Rows>
      </Area>
      {questions}
      {asked === 'who' && (of === EVERY || room) && <WhoWindow world={world} room={room} onClose={() => { setAsked(undefined); setOf(undefined, { replace: true }); }} />}
    </LookPage>
  );
}
