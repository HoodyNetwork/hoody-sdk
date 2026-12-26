// The work beside the question on a wide page: the beginning of the newest draft, and below it the part of the Map the question
// belongs to; or, when the card is about a draft, that draft alone. This is the one place where what is decided stands, each
// with its Change. A phone has the draft's beginning and one line below the card (Below). What it shows is decided in
// stage.ts; here it is only drawn, in as many whole lines as fit.
import { Button, Drawing, Heading, Skeleton, artDrafts, useStrings, type Translate } from '@kit';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { refreshFeeds, refreshMade, useContent, useSeen } from '../data';
import type { Press } from '../deck';
import { useBox, useFits, useHeights, useRoom } from '../room';
import { fitAreas, fitRows, type MapPart, type OtherArea, type PartRow, type StageShows } from '../stage';
import { MADE } from '../words';
import type { Made, Working } from '../types';
import strings from '../strings.en.json';
import s from '../feed.module.css';
import { DecidedLine } from './Lines';
import { WritingList } from './OwnCard';
import { Said } from './Said';
import { Shown } from './MadeSheet';

export interface StageProps {
  feed: string;
  shows: StageShows | null;
  /** What came out of the answers last; undefined: nothing is finished yet. */
  newest: Made | undefined;
  /** The first cards are on their way: lines stand here meanwhile. */
  coming?: boolean;
  /** What was pressed a moment ago, while its card still stands: its words land in the question's row. */
  pressed: Press | null;
  /** The answer the mouse moves over: a faint look at what the row would say. It decides nothing. */
  peek?: string | null | undefined;
  /** The place that got a new value a moment ago, and which press it was: its row lights up once. */
  fresh?: { place: string; key: string } | null | undefined;
  working: readonly Working[];
  onMap: () => void;
  /** Decide this place anew. */
  onChange: (place: string) => void;
  onOpen: (made: string) => void;
}

export function Stage({ feed, shows, newest, coming, pressed, peek, fresh, working, onMap, onChange, onOpen }: StageProps) {
  if (!shows) return <div className={s.part}>{coming && <Skeleton variant="rows" rows={4} />}</div>;
  if (shows.type === 'draft') return <Draft key={shows.made.id} feed={feed} made={shows.made} onOpen={onOpen} />;
  return (
    <>
      {newest && <Draft key={newest.id} feed={feed} made={newest} beginning onOpen={onOpen} />}
      {/* "Nothing is made yet" never stands below something that is made. */}
      {shows.type === 'writing' ? (working.length > 0 || !newest) && <Writing working={working} /> : <Part part={shows.part} pressed={pressed} peek={peek ?? null} fresh={fresh ?? null} onMap={onMap} onChange={onChange} />}
    </>
  );
}

type T = Translate<typeof strings>;

/** The last line, "All on the Map". */
const ALL_LINE = 44;
/** The space between two of the other areas, and above the first one. */
const BETWEEN = 20;
/** An area that keeps only its number: one row. */
const COUNT_LINE = 44;

interface PartProps {
  part: MapPart;
  pressed: Press | null;
  peek: string | null;
  fresh: { place: string; key: string } | null;
  onMap: () => void;
  onChange: (place: string) => void;
}

/** The card ends with its content, so its room is measured around it. */
function Part({ part, pressed, peek, fresh, onMap, onChange }: PartProps) {
  const t = useStrings(strings);
  const room = useRoom();
  const around = useRef<HTMLElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const outer = useBox(around);
  const inner = useBox(body);
  /** What the card needs above and below its rows. */
  const [frame, setFrame] = useState(0);
  // A row is as high as its words, up to two lines. All of them stand once unseen, to know their heights.
  const probe = useRef<HTMLUListElement>(null);
  const heights = useHeights(probe, part, inner.w);
  const otherProbe = useRef<HTMLUListElement>(null);
  const others = useHeights(otherProbe, part, inner.w);
  useLayoutEffect(() => {
    if (card.current && body.current) setFrame(body.current.offsetTop + 2 * card.current.clientTop + (parseFloat(getComputedStyle(card.current).paddingBottom) || 0));
  }, [part, inner.w, outer.h]);
  const h = outer.h - frame;
  const at = part.rows.findIndex((r) => r.now);
  const known = room.real && h > 0 && heights.length === part.rows.length;
  const fit = known ? fitRows(heights, at, h, ALL_LINE) : { from: 0, to: part.rows.length, used: 0 };
  const rows = part.rows.slice(fit.from, fit.to);
  const cut = rows.length < part.rows.length;
  // How many of the other areas stand there with their places: all of them until the heights are known. -1: not even their
  // numbers have room.
  const whole = cut ? -1
    : known && others.length === part.others.length ? fitAreas(others, h - fit.used - BETWEEN, BETWEEN, COUNT_LINE)
    : part.others.length;
  const lit = (r: PartRow): string | undefined => (fresh && r.id !== '' && r.id === fresh.place ? fresh.key : undefined);
  const name = part.area || t('map.noArea');
  return (
    <section ref={around} className={s.partRoom} data-feed-part="" aria-label={name}>
      <div ref={card} className={s.part} data-ends="">
        <div className={s.partHead}>
          <span className={s.partName} data-literal=""><Heading>{name}</Heading></span>
          <span className={s.partCount}>{t('part.decided', { decided: part.decided, count: part.rows.length })}</span>
        </div>
        <div ref={body} className={s.partBody}>
          {room.real && <ul ref={probe} className={`${s.rows} ${s.probe}`} aria-hidden="true" inert>{part.rows.map((r) => <Row key={r.id || 'now'} row={r} pressed={null} peek={null} onChange={onChange} t={t} />)}</ul>}
          {room.real && <ul ref={otherProbe} className={`${s.areas} ${s.probe}`} aria-hidden="true" inert>{part.others.map((o) => <Other key={o.area} area={o} onChange={onChange} t={t} />)}</ul>}
          <ul className={s.rows}>
            {rows.map((r) => <Row key={`${r.id || 'now'}${lit(r) ?? ''}`} row={r} pressed={r.now ? pressed : null} peek={r.now ? peek : null} fresh={lit(r) !== undefined} onChange={onChange} t={t} />)}
            {cut && <Line look={s.rowAll} press={{ words: 'part.all', run: onMap }} t={t} />}
          </ul>
          {part.others.length > 0 && whole >= 0 && (
            <div role="group" aria-label={t('part.others')}>
              {whole > 0 && <ul className={s.areas}>{part.others.slice(0, whole).map((o) => <Other key={o.area} area={o} onChange={onChange} t={t} />)}</ul>}
              {whole < part.others.length && <ul className={s.others}>{part.others.slice(whole).map((o) => <li key={o.area} className={s.other}><OtherHead area={o} t={t} /></li>)}</ul>}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/** An area and how far it is. */
function OtherHead({ area: o, t }: { area: Pick<OtherArea, 'area' | 'decided' | 'total'>; t: T }) {
  return (
    <>
      <span className={s.otherName} data-literal="">{o.area || t('map.noArea')}</span>
      <span>{t('part.decided', { decided: o.decided, count: o.total })}</span>
    </>
  );
}

/** Another area with all its places, in the same rows as those above. */
function Other({ area: o, onChange, t }: { area: OtherArea; onChange: (place: string) => void; t: T }) {
  return (
    <li>
      <div className={s.otherLine}><OtherHead area={o} t={t} /></div>
      <ul className={s.rows}>{o.rows.map((r) => <Row key={r.id} row={r} pressed={null} peek={null} onChange={onChange} t={t} />)}</ul>
    </li>
  );
}

const saidBy = (p: Press): string => p.value ?? p.text ?? '';

function wordOf(row: PartRow, t: T): string {
  if (row.state === 'decided') return row.short;
  if (row.state === 'made') return row.short || t('map.made');
  if (row.now) return t('part.now');
  return t(row.state === 'inWork' ? 'part.inWork' : 'part.open');
}

/** The first words of a long answer; who hears the page hears all of it. */
function Value({ row, t }: { row: PartRow; t: T }) {
  const word = wordOf(row, t);
  const whole = (row.state === 'decided' || row.state === 'made') && row.value !== '' && row.value !== word;
  return (
    <span className={s.rowValue} data-literal="" data-set={row.state === 'decided' ? '' : undefined}>
      {whole ? <><span aria-hidden="true"><bdi>{word}</bdi></span><span className={s.srOnly}>{row.value}</span></> : <Said>{word}</Said>}
      {row.forYou && <span className={s.rowNote}>{t('map.forYou')}</span>}
    </span>
  );
}

interface LineProps {
  look: string | undefined;
  /** What can be pressed at its end, and what a screen reader hears for it. */
  press: { words: 'part.all' | 'back.change'; say?: string; run: () => void } | null;
  t: T;
  'data-now'?: '' | undefined;
  'data-fresh'?: '' | undefined;
  children?: ReactNode;
}

/** A line of the list, with the same small framed button at its end as below the card. */
const Line = ({ look, press, t, children, ...marks }: LineProps) => <li className={look} {...marks}>{children}{press && <Button size="sm" chip={false} aria-label={press.say} onPress={press.run}>{t(press.words)}</Button>}</li>;

function Row({ row, pressed, peek, fresh, onChange, t }: { row: PartRow; pressed: Press | null; peek: string | null; fresh?: boolean; onChange: (place: string) => void; t: T }) {
  const lands = pressed !== null && (pressed.kind === 'choice' || pressed.kind === 'own');
  // Not on the question itself: its answers stand beside it.
  const change: LineProps['press'] = row.state === 'decided' && !row.now ? { words: 'back.change', say: t('map.changeWhat', { question: row.question }), run: () => onChange(row.id) } : null;
  return (
    <Line look={s.row} press={change} t={t} data-now={row.now ? '' : undefined} data-fresh={fresh || lands ? '' : undefined}>
      <i className={s.ring} data-full={lands || row.state === 'decided' || row.state === 'made' ? '' : undefined} aria-hidden="true" />
      <span className={s.rowName} data-literal=""><Said>{row.question}</Said></span>
      {lands ? <span className={s.rowValue} data-literal="" data-set=""><Said>{saidBy(pressed)}</Said></span>
        : peek !== null && row.state === 'open' ? <span className={s.rowValue} data-literal="" data-peek="" aria-hidden="true"><Said>{peek}</Said></span>
        : <Value row={row} t={t} />}
    </Line>
  );
}

/** A finished draft: alone and large, or only its `beginning`, which opens it. Its text on the screen counts as seen on the
 *  agent, as opening it does; so it is read only while somebody has the page before them, and there is room for it (`hasRoom`). */
export function Draft({ feed, made, beginning = false, hasRoom = true, onOpen }: { feed: string; made: Made; beginning?: boolean; hasRoom?: boolean; onOpen: (made: string) => void }) {
  const t = useStrings(strings);
  const { visible } = useSeen();
  const read = useContent(feed, made.id, visible && hasRoom);
  const seen = read.data !== undefined && !made.seen;
  useEffect(() => {
    if (!seen) return;
    refreshMade();
    refreshFeeds();
  }, [seen]);
  return (
    <section className={s.part} data-draft="" data-beginning={beginning ? '' : undefined} data-feed-part="" aria-label={made.title}>
      <div className={s.partHead}>
        <span className={s.partName} data-literal=""><Heading>{made.title}</Heading></span>
        <span className={s.partCount}>{made.stale && made.madeFor ? t('made.stale', { value: made.madeFor }) : t(MADE[made.state])}</span>
        <Button size="sm" chip={false} aria-label={t('made.openWhat', { title: made.title })} onPress={() => onOpen(made.id)}>{t('made.open')}</Button>
      </div>
      <div className={s.draftBody}>{read.data && <Shown made={read.data.made} content={read.data.content} fill />}{read.isError && !read.data && <span>{t('made.contentFailed')}</span>}</div>
    </section>
  );
}

function Writing({ working }: { working: readonly Working[] }) {
  const t = useStrings(strings);
  const { low } = useRoom();
  const title = t(working.length > 0 ? 'own.writingList' : 'stage.empty');
  return (
    <section className={s.part} data-ends="" data-feed-part="" aria-label={title}>
      {working.length === 0 && !low &&<div className={s.partArt}><Drawing art={artDrafts} /></div>}
      <div className={s.partHead}><span className={s.partName}><Heading>{title}</Heading></span></div>
      {working.length > 0 && <WritingList working={working} />}
      <span className={s.sentence}>{t('stage.emptyBody')}</span>
    </section>
  );
}

/** From this height on the strip shows words of the draft; below it feed.module.css leaves only its name (@container feedstrip). */
const TEXT_FROM = 176;

/** What stands below the card on a phone, where the question comes first: what stands still (`children`), how much of the whole
 *  Map is decided as one line that opens it (one number that every answer moves, whatever area it belongs to), and the beginning
 *  of the newest draft where there is height for it. It has the room the card leaves, so nothing of it moves the card. */
export function Below({ feed, newest, part, onMap, onOpen, children }: { feed: string; newest: Made | undefined; part: MapPart | null; onMap: () => void; onOpen: (made: string) => void; children: ReactNode }) {
  const t = useStrings(strings);
  const { low } = useRoom();
  const strip = useRef<HTMLDivElement>(null);
  const hasRoom = useFits(strip, TEXT_FROM);
  return (
    <div ref={strip} className={s.strip} data-feed-strip="">
      {children}
      {part && !(children && low) && (
        <DecidedLine onMap={onMap}>{t('part.decided', { decided: part.others.reduce((n, o) => n + o.decided, part.decided), count: part.others.reduce((n, o) => n + o.total, part.rows.length) })}</DecidedLine>
      )}
      {!children && newest && !low && <Draft key={newest.id} feed={feed} made={newest} beginning hasRoom={hasRoom} onOpen={onOpen} />}
    </div>
  );
}
