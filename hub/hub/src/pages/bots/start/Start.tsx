// The start of AI & Bots: what opens while no Bot and no chat is chosen. What waits is answered on the spot, what runs stands beside
// it with its time and Stop, what finished since the person was last here says its result. No list: the Hub's menu has it. An area
// with nothing in it is not drawn.
import { Button, ComputerLink, formatRelative, ShutOutState, Skeleton, useNow, useStrings } from '@kit';
import { Steady } from '@kit/hold';
import { Area, EmptyScene, LookPage, Rows, ThingRow, ThingTiles } from '@kit/look';
import { sentence } from '@kit/thing';
import { Fragment, useState, type ReactNode } from 'react';
import { Answer } from './Answer';
import { StartHead } from './Field';
import { useResult } from './result';
import { StopIt } from './Stop';
import { useWork, type Work, type WorkItem } from './useWork';
import strings from './start.strings.en.json';
import s from './start.module.css';

const TILES = 6;
const ROWS = 6;

const markOf = (x: WorkItem) => (x.bot ? { bot: x.bot.name } : x.chat?.bot ? { bot: x.chat.bot } : { sign: 'terminal' as const });
/** The whole row or tile is pressed, so the computer is no link of its own here. */
const withPlace = (x: WorkItem, more = '') => (x.computer ? sentence(`${x.line}, `, <ComputerLink plain name={x.computer} id={x.chat?.computer ?? x.bot?.computerId} />, more) : x.line + more);

export interface StartProps {
  /** What the page has to say (a sign-in, a computer that gives no answer). It comes after what waits for the person, unless `noticesFirst`. */
  notices?: ReactNode;
  /** Bots stand still until the person presses Resume, or a Resume has no sure answer; both stand among the notices: under the head then. */
  noticesFirst?: boolean;
}

export function Start({ notices, noticesFirst = false }: StartProps) {
  const t = useStrings(strings);
  const work = useWork();
  // The answered one stays, with what was decided, until the person goes on: the area stays with it.
  const [picked, setPicked] = useState<WorkItem | null>(null);
  // The first one is the page's own pick until the person presses something in it: while the lists still come in, another may take
  // its place in the row, and then the question shown must go with it.
  const [own, setOwn] = useState(true);
  // What is only a word and a button has nothing left to say once it is gone: the next one takes its place, pressed or not.
  const word = picked?.bot && picked.bot.status !== 'waiting';
  if (picked === null && work.waits[0]) { setPicked(work.waits[0]); setOwn(true); }
  else if (picked !== null && (own || word) && !work.waits.some((x) => x.id === picked.id)) { setPicked(work.waits[0] ?? null); setOwn(true); }
  const pick = (x: WorkItem | null) => { setPicked(x); setOwn(x === null); };
  const waits = picked !== null, runs = work.runs.length > 0, done = work.done.length > 0;
  const first = work.reading && !waits && !runs && !done;
  // Both keep their key where they stand: a notice that moves keeps its open question and what it is doing.
  const said = <Fragment key="notices">{notices && <div className={s.notices}>{notices}</div>}</Fragment>;
  const areas = (
    <Fragment key="work">
      {first ? (
        <div className={s.start} data-two=""><Area title={t('waits.title')}><Skeleton rows={5} /></Area><Area title={t('runs.title')}><Skeleton rows={5} /></Area></div>
      ) : waits || runs || done ? (
        // Each area has one place whatever comes or goes: a typed answer, an opened list and the keyboard stay where they are.
        <Steady><div className={s.start}>
          {(waits || runs) && <div className={s.start} data-two={waits && runs ? '' : undefined}>
            {waits && <Waits work={work} picked={picked} onPick={pick} onUse={() => setOwn(false)} />}
            {runs && <Runs work={work} />}
          </div>}
          {done && <Done work={work} />}
        </div></Steady>
      ) : work.shut.length > 0 ? <ShutOutState computers={work.shut} /> : <EmptyScene scene="bots" title={t('none.title')} why={t('none.why')} />}
    </Fragment>
  );
  return (
    <LookPage>
      <StartHead work={work} />
      {work.readers}
      {noticesFirst ? [said, areas] : [areas, said]}
    </LookPage>
  );
}

/** "Show all 20" and back, where a list is longer than what is drawn. */
function More({ all, count, onChange }: { all: boolean; count: number; onChange: (all: boolean) => void }) {
  const t = useStrings(strings);
  return <Button variant="ghost" size="sm" onPress={() => onChange(!all)}>{all ? t('waits.less') : t('waits.more', { count })}</Button>;
}

/** `onUse`: the person pressed or typed something in the answer. */
function Waits({ work, picked, onPick, onUse }: { work: Work; picked: WorkItem; onPick: (x: WorkItem | null) => void; onUse: () => void }) {
  const t = useStrings(strings);
  const { waits } = work;
  const [all, setAll] = useState(false);
  const now = waits.find((x) => x.id === picked.id);
  const shown = now ?? picked;
  const list = all ? waits : waits.slice(0, TILES);
  return (
    <Area title={t('waits.title')} tone={waits.length > 0 ? 'needs' : undefined} count={waits.length > 0 ? waits.length : undefined}
      action={waits.length > TILES ? <More all={all} count={waits.length} onChange={setAll} /> : undefined}>
      {(waits.length > 1 || (!now && waits.length > 0)) && (
        <div className={s.queue}>
          <ThingTiles label={t('waits.title')} items={list.map((x) => ({ id: x.id, name: x.name, words: withPlace(x), selected: x.id === shown.id, onPress: () => onPick(x), ...markOf(x) }))} />
        </div>
      )}
      <div className={s.answer} key={shown.id} role="group" aria-label={shown.name} onPointerDownCapture={onUse} onKeyDownCapture={onUse}>
        {/* A Bot's own request says whose it is; everything else says it here, an agent with the Bot it works for. */}
        {shown.bot?.status !== 'waiting' && <p className={s.whose}>{shown.name}{shown.chat?.bot && <span className={s.of}>{t('runs.forBot', { bot: shown.chat.bot })}</span>}</p>}
        <Answer item={shown} here={!!now} work={work} />
      </div>
      {!now && waits[0] && <div><Button variant="secondary" onPress={() => onPick(waits[0]!)}>{t('waits.next')}</Button></div>}
    </Area>
  );
}

function Runs({ work }: { work: Work }) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  const now = useNow(true, 20_000);
  const { runs } = work;
  const long = (from: number) => {
    const mins = Math.floor((now - from) / 60_000);
    return mins < 1 ? t('runs.justNow') : mins < 60 ? t('runs.mins', { count: mins }) : t('runs.hours', { hours: Math.floor(mins / 60), mins: mins % 60 });
  };
  return (
    <Area title={t('runs.title')} tone="runs" count={runs.length} action={runs.length > ROWS ? <More all={all} count={runs.length} onChange={setAll} /> : undefined}>
      <Rows label={t('runs.title')}>
        {(all ? runs : runs.slice(0, ROWS)).map((x) => (
          <ThingRow key={x.id} name={x.name} line={x.bot?.status === 'working' ? x.line : withPlace(x, x.at > 0 ? `, ${long(x.at)}` : '')} href={x.href} actions={<StopIt item={x} work={work} />} {...markOf(x)} />
        ))}
      </Rows>
    </Area>
  );
}

function Done({ work }: { work: Work }) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  const { done } = work;
  return (
    <Area title={t(work.today ? 'done.today' : 'done.since')} count={done.length}
      action={done.length > ROWS ? <More all={all} count={done.length} onChange={setAll} /> : undefined}>
      <Rows label={t(work.today ? 'done.today' : 'done.since')}>{(all ? done : done.slice(0, ROWS)).map((x) => <DoneRow key={x.id} item={x} work={work} />)}</Rows>
    </Area>
  );
}

function DoneRow({ item, work }: { item: WorkItem; work: Work }) {
  const t = useStrings(strings);
  const result = useResult(item, work);
  return (
    <ThingRow
      name={item.name} href={item.href} end={item.at > 0 ? formatRelative(item.at) : undefined} {...markOf(item)}
      line={<bdi className={s.result} data-tip={result ?? undefined} data-bad={item.bad ? '' : undefined}>{result ?? t('done.reading')}</bdi>}
    />
  );
}
