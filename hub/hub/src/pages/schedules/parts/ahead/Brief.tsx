// What the page opens with, told in sentences: what comes next, what went wrong and why, and who does the work. The table with its
// search, filters and columns is one press away (view=all).
import { ActionMenu, BotMark, Button, ComputerMark, ComputerNames, CountryFlag, Icon, IconButton, PixelSign, type RowActionEntry, TextButton, hubLocale, rowKeys, useStringParts, useStrings } from '@kit';
import { Area, Areas, ThingTiles } from '@kit/look';
import { ThingLink } from '@kit/thing';
import type { UnseenReport } from '@core';
import { type ReactNode, useMemo } from 'react';
import { type HistoryRun, useHistory } from '../../data';
import { type SchedRow, clock } from '../../logic';
import strings from '../../strings.en.json';
import { OpNote } from '../OpNote';
import { firstOutputLine, newestFailed } from '../failLine';
import { type Op, isHeld } from '../ops';
import { agoText, labelText, lastShort, relText, ruleClock, ruleTip, scheduleText, whenText } from '../words';
import { type Listed, type Place, dueAt, signOf } from './rows';
import s from './Brief.module.css';

export interface BriefProps {
  rows: readonly Listed[];
  /** How many there are: under the head of What's next. */
  counted: ReactNode;
  /** Every computer, source and Bot list has answered: only then it can be said that nothing went wrong. Null: still being read. */
  heard: boolean | null;
  /** What stands under "What went wrong" while it is still being read. */
  waits: ReactNode;
  now: number;
  mine: string;
  /** More than one computer is listed: each sentence names its own. */
  many: boolean;
  narrow: boolean;
  /** A schedule is open beside it: one area below the other. */
  beside: boolean;
  reports: readonly UnseenReport[];
  /** Computers that do not run now: nothing scheduled on them happens. */
  off: readonly { id: string; name: string }[];
  opOf: (r: Listed) => Op | undefined;
  entries: (r: Listed) => RowActionEntry[];
  onOpen: (r: Listed) => void;
  onRun: (r: Listed) => void;
  onCheck: (r: Listed) => void;
  onDismiss: (r: Listed) => void;
  onAgain: (r: Listed) => void;
  onReload: () => void;
  /** The table, whole or with one of its filters set. */
  onAll: (filter?: { status?: 'attention' | 'paused'; kind?: SchedRow['kind'] }) => void;
  onReport?: (key: string) => void;
  /** The addresses of what a sentence names, each only where it is known for certain: its script, its chat. Never Logs: it lists calls, and a run by schedule is none. */
  hrefsOf: (r: Listed) => { script?: string; chat?: string };
  placeHref: (place: Place) => string | undefined;
  historyTick: number;
}

const KINDS = ['loops', 'scripts', 'commands', 'web'] as const;
const KIND_SIGN = { loops: 'ai', scripts: 'scripts', commands: 'terminal', web: 'web' } as const;

/** `bare`: without the flag, where a line has no room for it. */
export function PlaceName({ place, bare }: { place: Place; bare?: boolean }) {
  return <span className={s.place}><ComputerMark color={place.color} /><bdi>{place.name}</bdi>{!bare && place.flag && <CountryFlag code={place.flag} computer={place.id} />}</span>;
}

/** The computer a sentence is about, as a link to itself. */
function At({ r: { place }, p }: { r: Listed; p: BriefProps }) {
  if (!p.many) return null;
  const href = p.placeHref(place);
  return <span className={`${s.place} ${s.way}`}><ComputerMark color={place.color} /><ThingLink kind="computer" name={place.name} colour={place.color ?? null} sign={false} {...(href ? { href } : {})} />{place.flag && <CountryFlag code={place.flag} computer={place.id} />}</span>;
}

/** The name in the sentence is the press, and it covers the whole row; what stands on the row keeps its own. `keys`: the row's actions,
 *  whose letters run from here as on a row of the table. */
const Press = ({ name, onPress, keys }: { name: string; onPress: () => void; keys?: () => RowActionEntry[] }) => <button type="button" className={s.press} onClick={onPress} onKeyDown={keys && rowKeys(keys)}><bdi>{name}</bdi></button>;

function useSays(p: BriefProps) {
  const t = useStrings(strings);
  return {
    t,
    name: (r: SchedRow) => labelText(t, r.label),
    rule: (r: Listed) => scheduleText(t, r, ruleClock(r.place.zone, r, p.now)),
    tip: (r: Listed) => ruleTip(t, r, ruleClock(r.place.zone, r, p.now)),
    does: (r: SchedRow) => t(`bf.do.${r.src}`),
    last: (r: Listed) => lastShort(t, r.last, (at) => whenText(t, at, p.now, r.place.zone, r.sched.zone)),
    // One whose time has come has not run yet: never "a minute ago".
    when: (r: Listed) => ('k' in r.next && r.next.k === 'due' ? t('bf.due') : relText(dueAt(r)!, p.now, p.mine)),
    ago: (r: Listed) => (r.last.at != null ? agoText(r.last.at, p.now) : ''),
    wrong: (r: SchedRow) => t(r.last.k === 'lost' ? 'bf.bad.lost' : r.last.k === 'timeout' ? 'bf.bad.timeout' : 'k' in r.next && r.next.k === 'invalid' ? 'bf.bad.invalid' : 'bf.bad.failed'),
  };
}

/** One sentence of an area: a face, the words, one line under them, and what can be done at its end. The first one is large. */
function Told({ big, face, children, line, end, note }: { big?: boolean; face: ReactNode; children: ReactNode; line?: ReactNode; end?: ReactNode; note?: ReactNode }) {
  return (
    <li className={s.told} data-big={big ? '' : undefined}>
      <span className={s.face}>{face}</span>
      <div className={s.words}>
        <p className={s.sentence}>{children}</p>
        {line && <div className={s.line}>{line}</div>}
        {note}
      </div>
      {end && <span className={s.end}>{end}</span>}
    </li>
  );
}

const Note = ({ r, p }: { r: Listed; p: BriefProps }) => {
  const op = p.opOf(r);
  return op ? <div className={s.own}><OpNote op={op} compact narrow can={r.can} onCheck={() => p.onCheck(r)} onDismiss={() => p.onDismiss(r)} onAgain={() => p.onAgain(r)} /></div> : null;
};

function Next({ r, big, p }: { r: Listed; big?: boolean; p: BriefProps }) {
  const { t, name, rule, tip, does, when, last } = useSays(p);
  const items = p.entries(r);
  const to = p.hrefsOf(r);
  const href = to.script ?? to.chat;
  return (
    <Told
      {...(big ? { big } : {})}
      face={<PixelSign name={signOf(r.src)} size={big ? 44 : 22} />}
      line={<><span title={tip(r)}>{rule(r)}{r.src === 'loop' ? `, ${t('loop.until')}` : ''}</span><At r={r} p={p} /></>}
      note={<Note r={r} p={p} />}
      end={items.length > 0 && <ActionMenu label={t('ah.rowMenu', { name: name(r) })} about={{ name: name(r), sign: 'clock' }} items={items} plain />}
    >
      <Press name={name(r)} onPress={() => p.onOpen(r)} keys={() => p.entries(r)} /> {href ? <span className={s.way}><ThingLink inText sign={false} kind={to.script ? 'script' : 'agent'} name={name(r)} href={href} facts={[{ label: t('col.schedule'), value: rule(r) }, last(r) ? { label: t('col.last'), value: last(r) } : null]}>{does(r)}</ThingLink></span> : does(r)} <time dateTime={new Date(dueAt(r)!).toISOString()} title={clock(dueAt(r)!, p.mine, hubLocale(), true) ?? undefined}>{when(r)}</time>
    </Told>
  );
}

const good = (r: HistoryRun['result']) => (r === 'ok' ? 'ok' : r === 'running' || r === 'skipped' ? 'none' : 'bad');

function Wrong({ r, big, p }: { r: Listed; big?: boolean; p: BriefProps }) {
  const { t, name, wrong, ago } = useSays(p);
  const op = p.opOf(r);
  // Only the shown computer's runs are read here; another's are read once it is opened.
  const reads = r.place.here && !!r.can.history && r.src !== 'curl';
  const history = useHistory(reads ? r : { ...r, can: {} }, p.historyTick);
  const runs = reads ? history.data?.runs ?? [] : [];
  const bad = newestFailed(runs);
  const why = !bad ? '' : bad.needsSignIn ? t('d.needsSignIn') : firstOutputLine(bad.output);
  const ten = runs.slice(0, 10).reverse();
  const place = <At r={r} p={p} />;
  const to = p.hrefsOf(r);
  // The bars say in words what they count.
  const marks = ten.length > 1 && <span className={s.tenLine}><span className={s.ten} aria-hidden="true">{ten.map((x) => <i key={x.id} data-run={good(x.result)} />)}</span>{t('ah.ten', { count: ten.length, bad: ten.filter((x) => good(x.result) === 'bad').length })}</span>;
  return (
    <Told
      {...(big ? { big } : {})}
      face={<PixelSign name={signOf(r.src)} size={big ? 44 : 22} />}
      line={big ? <>{place}{marks}</> : p.narrow ? <><span className={s.whole}>{ago(r)}</span>{place}</> : <span className={s.one}>{place}{why && <span className={s.cut} data-tip={why}>{why}</span>}</span>}
      note={<>{big && why && <code className={s.why}>{why}</code>}{!big && p.narrow && why && <span className={s.reason} data-tip={why}>{why}</span>}<Note r={r} p={p} /></>}
      end={r.can.run ? <Button size="sm" variant="secondary" isDisabled={isHeld(op)} onPress={() => p.onRun(r)}>{t('u.againShort')}</Button>
        : <Button size="sm" variant="secondary" onPress={() => p.onOpen(r)}>{t('ah.look')}</Button>}
    >
      <Press name={name(r)} onPress={() => p.onOpen(r)} keys={() => p.entries(r)} /> <span className={`${s.bad} ${s.way}`}>{to.script ? <ThingLink inText sign={false} kind="script" name={name(r)} href={to.script} state={{ tone: 'failed', label: wrong(r) }}>{wrong(r)}</ThingLink> : wrong(r)}</span>{(big || !p.narrow) && <> <span className={s.whole}>{ago(r)}</span></>}
    </Told>
  );
}

/** A Bot whose own timer failed, with its face. */
function Report({ x, p }: { x: UnseenReport; p: BriefProps }) {
  const t = useStrings(strings);
  return (
    <Told
      face={<BotMark name={x.name} size="rail" />}
      line={<span className={s.cut} data-tip={x.report.firstLine || x.report.title}>{x.report.firstLine || x.report.title}</span>}
      end={p.onReport && <Button size="sm" variant="secondary" onPress={() => p.onReport!(x.key)}>{t('ah.read')}</Button>}
    >
      {p.onReport ? <Press name={x.name} onPress={() => p.onReport!(x.key)} /> : <strong><bdi>{x.name}</bdi></strong>} <span className={s.bad}>{t('bf.bad.failed')}</span> {agoText(x.report.at, p.now)}
    </Told>
  );
}

/** Nothing went wrong: the last ones that ran, so the area still says what happened. */
function Ran({ r, p }: { r: Listed; p: BriefProps }) {
  const { t, name, rule, ago } = useSays(p);
  return (
    <Told face={<PixelSign name={signOf(r.src)} size={22} />} line={<><span>{rule(r)}</span><At r={r} p={p} /></>}>
      <Press name={name(r)} onPress={() => p.onOpen(r)} keys={() => p.entries(r)} /> {t('bf.ran')} {ago(r)}
    </Told>
  );
}

/** `one`: only one of the two areas is there, in the same element. */
const Halves = ({ one, children }: { one: boolean; children: ReactNode }) => <Areas split={one ? '1' : '1-1'}>{children}</Areas>;
const Stack = ({ children }: { one: boolean; children: ReactNode }) => <div className={s.stack}>{children}</div>;

export function Brief(p: BriefProps) {
  const { t, when } = useSays(p);
  const tp = useStringParts(strings);
  const { rows } = p;
  const coming = useMemo(() => rows.filter((r) => dueAt(r) !== null).sort((a, b) => dueAt(a)! - dueAt(b)!), [rows]);
  const wrong = useMemo(() => rows.filter((r) => r.attention).sort((a, b) => (b.last.at ?? 0) - (a.last.at ?? 0)), [rows]);
  const ran = useMemo(() => rows.filter((r) => !r.attention && r.last.at != null && r.last.k !== 'started').sort((a, b) => b.last.at! - a.last.at!), [rows]);
  const paused = rows.filter((r) => r.paused).length;
  // A Bot's failed report stands with what went wrong; one that only wants to be read stands with its Bot, on Bots.
  const reports = p.reports.filter((x) => x.report.failed).slice(0, 1);
  // On a phone the next run alone.
  const after = p.narrow ? 0 : 4;
  const others = (p.narrow ? 2 : 4) - reports.length;
  const who = KINDS.map((kind) => ({ kind, all: rows.filter((r) => r.kind === kind), next: coming.find((r) => r.kind === kind) })).filter((x) => x.all.length);
  const none = !wrong.length && !reports.length;
  // What worked stands under these words only: without them it would read as what went wrong.
  const fine = none && p.heard === true;
  // Not all is known (the page's notices name each computer whose schedules are missing): the area is left out. What's next takes its place and stays the same element.
  const alone = none && p.heard === false;
  const Pair = p.beside ? Stack : Halves;
  const next = (
        <Area key="next" sign="clock" title={t('ah.next')} note={p.counted} tools={<IconButton icon="reload" size="toolbar" label={t('ah.reload')} onPress={p.onReload} />} {...(coming.length > after + 1 ? { foot: <TextButton onPress={() => p.onAll()}>{t('bf.more', { count: coming.length - after - 1 })}</TextButton> } : {})}>
          {coming.length > 0
            ? <ul className={s.list}>{coming.slice(0, after + 1).map((r, i) => <Next key={r.key} r={r} big={i === 0} p={p} />)}</ul>
            : <p className={s.calm}>{t('ah.none')}</p>}
        </Area>
  );
  const failed = !alone && (
        <Area key="wrong" sign="pulse" title={t('bf.wrong')} {...(wrong.length ? { count: wrong.length } : {})} {...(wrong.length > others + 1 ? { foot: <TextButton onPress={() => p.onAll({ status: 'attention' })}>{t('bf.moreWrong', { count: wrong.length - others - 1 })}</TextButton> } : {})}>
          {fine && <p className={s.calm} data-good=""><Icon name="check" />{t('ah.fine')}</p>}
          {none && p.heard === null && p.waits}
          <ul className={s.list}>
            {wrong.slice(0, others + 1).map((r, i) => <Wrong key={r.key} r={r} big={i === 0} p={p} />)}
            {fine && ran.slice(0, others + 1).map((r) => <Ran key={r.key} r={r} p={p} />)}
            {reports.map((x) => <Report key={x.key} x={x} p={p} />)}
          </ul>
        </Area>
  );
  return (
    <>
      {/* One under the other, what failed comes first: it is what somebody has to act on. */}
      <Pair one={alone}>{p.narrow && wrong.length ? [failed, next] : [next, failed]}</Pair>
      <Area
        sign="list"
        title={t('bf.who')}
        {...(paused ? { action: <TextButton onPress={() => p.onAll({ status: 'paused' })}>{t('bf.paused', { count: paused })}</TextButton> } : {})}
        {...(p.off.length ? { foot: <span className={s.off}>{p.off.length > 3 ? t('bf.offMany', { count: p.off.length }) : tp('ah.off', { count: p.off.length, names: <ComputerNames computers={p.off} underlined /> })}</span> } : {})}
      >
        <ThingTiles
          label={t('bf.who')}
          items={who.map(({ kind, all, next }) => ({
            id: kind,
            sign: KIND_SIGN[kind],
            name: t(`bf.who.${kind}`, { count: all.length }),
            words: next ? t('bf.nextIn', { when: when(next) }) : t('ah.still'),
            onPress: () => p.onAll({ kind }),
          }))}
        />
      </Area>
    </>
  );
}
