// The inspector: one schedule's facts, next runs, history and Advanced (the masked command). Its Edit and Run now are
// the pane's sticky footer (RowActions ScheduleFooter, passed by the page as `detailFooter`); the rest is the header's ⋯.
import {
  Band, Button, CodeBlock, CodeLine, CopyButton, SignText, IdChip, useIsPhone, useWipeOn, DataTable, DetailBody, DetailHeader, ErrorState, Facts, NotifyHint, PixelSign, Row, RowNote, SettingRow, Skeleton, Stack, SubSection, Switch, TextButton, When, createColumnHelper, type CallRun, type ColumnDef, useStrings, WebCallRuns,
} from '@kit';
import { onceTime } from '@kit/pure';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type HistoryRun, useHistory, useReveal, useWebCallReads } from '../data';
import { mask, type SchedRow } from '../logic';
import strings from '../strings.en.json';
import { firstOutputLine, newestFailed, opensOutput } from './failLine';
import { signOf } from './ahead/rows';
import { LastPill } from './LastPill';
import { termNameCell } from './NameCell';
import { OpNote } from './OpNote';
import { headerParts, type Handlers } from './RowActions';
import { FACT_LINES, SWITCH_SAYS_STATE } from './detailLook';
import { type Op, isHeld, onOffUnknown } from './ops';
import w from './Window.module.css';
import { type Zone, exprText, kindText, labelText, lastText, lastTone, listedRun, nextText, ruleZone, scheduleText, tookText, whenText, type T } from './words';

export interface DetailProps {
  askStop?: boolean;
  row: SchedRow;
  now: number;
  zone: Zone;
  op: Op | undefined;
  /** Run now and Edit live in the pane's footer (RowActions ScheduleFooter); the inspector itself does not draw them. */
  onRun: (row: SchedRow) => void;
  onPause: (row: SchedRow, on: boolean) => void;
  onEdit: (row: SchedRow) => void;
  onDelete: (row: SchedRow) => void;
  onCheck: (row: SchedRow) => void;
  onDismiss: (row: SchedRow) => void;
  onAgain: (row: SchedRow) => void;
  onScripts?: (row: SchedRow) => void;
  /** The chat a loop runs in, else its computer's Bots (RowActions Handlers): one of the two, or neither. */
  onChat?: () => void;
  onBots?: () => void;
  /** Opens the computer's time zone, where it can be changed. */
  onZone?: () => void;
  /** Its entry "Logs" (RowActions Handlers). */
  logs?: Handlers['logs'];
  /** The page's Refresh count: a new value reads the history again. */
  historyTick?: number;
}

const hist = createColumnHelper<HistoryRun>();
const SHOWN = 10;

/** When a past run was: the same column over a schedule's history and over the runs of a web request. */
const timeColumn = <R extends { at: number }>(t: T, now: number, zone: Zone, source: SchedRow['sched']['zone']): ColumnDef<R, number> => ({
  id: 'at',
  accessorFn: (r) => r.at,
  header: t('hist.time'),
  cell: (c) => <When at={c.getValue()} text={whenText(t, c.getValue(), now, zone, source)} />,
  meta: { width: '176px', list: 'primary' },
});

/** An agent timer's run that ended well only ran: it may have found nothing to tell, been skipped, or not reached the agent
 *  (logic.ts cronRow). As in the list, never Worked. */
const onlyRan = (r: HistoryRun, src: SchedRow['src']) => src === 'timer' && r.result === 'ok';
const histTone = (r: HistoryRun['result']) => (r === 'ok' ? 'ok' : r === 'failed' || r === 'lost' || r === 'timeout' ? 'danger' : r === 'running' ? 'info' : 'neutral');

function histWord(t: T, r: HistoryRun): string {
  return r.result === 'failed' && r.exit != null ? t('hist.exit', { n: r.exit }) : t(`hist.${r.result}`);
}

/** A login is kept per user, and a terminal opens as `user`: a schedule of another one (root) says whose login is missing. */
function signInText(t: T, row: SchedRow): string {
  const user = row.ref.user;
  return typeof user === 'string' && user !== 'user' ? t('d.needsSignInAs', { user }) : t('d.needsSignIn');
}

type HistoryRead = ReturnType<typeof useHistory>;

/** `history`: the inspector's one read of this row's runs (the failed-run line uses the same answer). `open`: a run to
 *  open and scroll to (See output); it waits until the runs are shown, and `onOpened` hands it back once handled, so
 *  the parent drops it (a remount, such as coming back to this row, never repeats it). The parent keys this component
 *  by the row, so Show more never carries over to another row. */
function History({ row, now, zone, history, open, onOpened }: { row: SchedRow; now: number; zone: Zone; history: HistoryRead; open?: { id: string; seq: number }; onOpened: (seq: number) => void }) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  const handled = useRef(0);
  // The run the table is asked to open (DataTable openRow): passed on once the runs are shown, handed back by the table.
  const [ask, setAsk] = useState<{ id: string; seq: number } | undefined>(undefined);
  const loaded = history.isPending || history.error ? undefined : history.data?.runs;
  useEffect(() => {
    if (!open || handled.current === open.seq || !loaded) return;
    const at = loaded.findIndex((r) => r.id === open.id);
    if (at < 0) {
      handled.current = open.seq;
      onOpened(open.seq);
      return;
    }
    // A run past the first ten: show them all, then open it once that render is in.
    if (at >= SHOWN && !all) {
      setAll(true);
      return;
    }
    // The table expands the run, brings it to the top and focuses its toggle (web and terminal alike).
    setAsk((a) => (a?.seq === open.seq ? a : { id: open.id, seq: open.seq }));
  }, [open, loaded, all, onOpened]);
  const opened = useCallback(
    (seq: number) => {
      handled.current = seq;
      setAsk(undefined);
      onOpened(seq);
    },
    [onOpened],
  );
  const columns = useMemo(
    () => [
      timeColumn<HistoryRun>(t, now, zone, row.sched.zone),
      hist.display({
        id: 'result',
        header: t('hist.result'),
        meta: { list: 'status' },
        cell: (c) => (onlyRan(c.row.original, row.src)
          ? <LastPill tone="neutral">{t('last.chatShort')}</LastPill>
          : <LastPill tone={histTone(c.row.original.result)}>{histWord(t, c.row.original)}</LastPill>),
      }),
      hist.display({
        id: 'took',
        header: t('hist.took'),
        meta: { align: 'end', width: '120px', list: 'meta' },
        cell: (c) => (c.row.original.tookMs == null ? null : tookText(t, c.row.original.tookMs)),
      }),
    ],
    [t, now, zone, row.sched.zone, row.src],
  );
  if (!row.can.history) return <RowNote>{t('d.noHistory')}</RowNote>;
  if (history.isPending) return <Skeleton rows={3} variant="text" />;
  if (history.error) return <ErrorState size="compact" title={t('d.histFailed')} error={history.error} onRetry={() => void history.refetch()} />;
  const runs = history.data?.runs ?? [];
  if (!runs.length) return <RowNote>{t('d.noRuns')}</RowNote>;
  const shown = all ? runs : runs.slice(0, SHOWN);
  return (
    <Stack gap={2}>
      <DataTable
        label={t('detail.history')}
        density="compact"
        data={shown}
        columns={columns}
        presentation={termNameCell ? 'auto' : 'list'}
        getRowId={(r) => r.id}
        bare
        fill={false}
        canExpand={opensOutput}
        renderExpanded={(r) => (r.output?.trim() ? <CodeBlock code={mask(r.output)} label={t('hist.output')} wrap lang="ansi" /> : <RowNote>{r.needsSignIn ? signInText(t, row) : t('hist.noOutput')}</RowNote>)}
        {...(ask ? { openRow: ask } : {})}
        onRowOpened={opened}
      />
      {!all && runs.length > SHOWN && (
        <Row>
          <Button variant="ghost" size="sm" onPress={() => setAll(true)}>
            {t('detail.showMore')}
          </Button>
        </Row>
      )}
    </Stack>
  );
}

/** A web request's runs with what came back. The page's Refresh and the list read them again: a newer last run, and one that ended
 *  (its time stays the moment it started). */
function Answers({ row, now, zone, tick }: { row: SchedRow; now: number; zone: Zone; tick: number }) {
  const t = useStrings(strings);
  const reads = useWebCallReads();
  const columns = useMemo(() => [timeColumn<CallRun>(t, now, zone, row.sched.zone)], [t, now, zone, row.sched.zone]);
  return <WebCallRuns schedule={String(row.ref.job)} reads={reads} columns={columns} tick={`${tick}|${row.last.at ?? ''}|${row.last.k}`} />;
}

/** `on`: the clock the rule's hour is kept on, when that is not the reader's (words.ts ruleZone). */
function Advanced({ row, on }: { row: SchedRow; on: string }) {
  // One reveal belongs to one row: the parent keys this component by the row, and an answer that lands
  // after the row changed is dropped.
  const live = useRef(row.key);
  live.current = row.key;
  const t = useStrings(strings);
  const reveal = useReveal();
  const [text, setText] = useState<string | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');
  // Focus follows the swap: Show gives way to Hide and back, so the pressed button's place is not lost.
  const [backToShow, setBackToShow] = useState(false);
  // The revealed command is a secret: any context end (route, realm, sign-out, page hide) masks it again.
  useWipeOn(() => {
    setText(null);
    setState('idle');
    setBackToShow(false);
  });
  const show = async () => {
    setState('busy');
    const asked = row.key;
    const res = await reveal(row);
    if (asked !== live.current) return;
    if (res) {
      setText(res.text);
      setState('idle');
    } else setState('failed');
  };
  const what = row.src === 'loop' ? t('a.showPrompt') : row.src === 'curl' ? t('a.showRequest') : t('a.show');
  const kit = row.src === 'curl' ? 'curl' : 'cron';
  // A timer whose line names more than its one time: the line is said as it stands, its meaning by the timer's own.
  const meant = row.sched.every === undefined && !row.sched.unsure ? row.sched.rule ?? row.sched.expr : undefined;
  const exprMeaning = meant ? exprText(t, kit, meant, on) : null;
  return (
    <Stack gap={2}>
      <Facts
        layout="spec"
        columns={1}
        items={[
          ...(row.sched.expr ? [{
            label: t('e.expr'),
            value: (
              <Stack gap={1} align={FACT_LINES}>
                <CodeLine value={row.sched.expr} copyLabel={t('a.copyExpr')} />
                {exprMeaning ? <RowNote>{exprMeaning}</RowNote> : null}
              </Stack>
            ),
          }] : []),
          ...(row.ref.script ? [{ label: t('a.script'), value: String(row.ref.script) }] : []),
          ...(row.ref.sid ? [{ label: t('a.session'), value: <IdChip id={String(row.ref.sid)} /> }] : []),
          ...(row.ref.loop ? [{ label: t('a.id'), value: <IdChip id={String(row.ref.loop)} /> }] : []),
        ]}
      />
      {text === null ? (
        <Row gap={2} align="center">
          {/* eslint-disable-next-line jsx-a11y/no-autofocus -- only after Hide was pressed: focus returns to the button that replaced it */}
          <Button variant="ghost" autoFocus={backToShow} size="sm" busy={state === 'busy'} onPress={() => void show()}>
            {what}
          </Button>
          {state === 'failed' && <RowNote>{t('a.failed')}</RowNote>}
        </Row>
      ) : (
        <Stack gap={2}>
          {text === '' ? (
            <RowNote>{t('a.none')}</RowNote>
          ) : (
            <CodeBlock // reason: a loop's saved prompt is English for the agent, not code; a schedule's is the command it runs
              code={mask(text)} label={what} wrap lang={row.src === 'loop' ? 'plain' : 'shell'} />
          )}
          <RowNote>{t('a.caveat')}</RowNote>
          <Row gap={2}>
            <CopyButton text={mask(text)} label={t('a.copyMasked')} withLabel />
            {/* The command as it is: a secret, so the terminal copies it only where its screen takes a secret copy. */}
            <CopyButton getValue={() => text} secret label={t('a.copyExact')} withLabel />
            {/* eslint-disable-next-line jsx-a11y/no-autofocus -- Hide mounts only after Show was pressed: focus moves to the button that replaced it */}
            <Button autoFocus variant="ghost" size="sm" onPress={() => {
              setBackToShow(true);
              setText(null);
            }}>
              {t('adv.hide')}
            </Button>
          </Row>
        </Stack>
      )}
    </Stack>
  );
}

/** Inspector for a single schedule: facts, upcoming runs, history, and masked command/prompt reveal. */
export function Detail({ row, now, zone, op, askStop, onPause, onDelete, onCheck, onDismiss, onAgain, onScripts, onChat, onBots, onZone, logs, historyTick = 0 }: DetailProps) {
  const t = useStrings(strings);
  const phone = useIsPhone();
  const held = isHeld(op);
  const name = labelText(t, row.label);
  const head = headerParts(t, row, held, { onDelete: () => onDelete(row), ...(onScripts ? { onScripts: () => onScripts(row) } : {}), ...(onChat ? { onChat } : {}), ...(onBots ? { onBots } : {}), ...(logs ? { logs } : {}) });
  // Where a schedule comes from is part of the header meta, above the facts.
  const metaParts: string[] = [kindText(t, row)];
  if (row.src === 'raw') metaParts.push(t('detail.readOnly').toLowerCase());
  else if (row.src === 'timer') metaParts.push(t('d.timerShort'));
  // Said once: where the button of that name stands, the line does not repeat it.
  else if (row.src === 'exec' && !(row.can.change && onScripts)) metaParts.push(t('d.scriptShort'));
  else if (row.src === 'loop') metaParts.push(t('d.loopShort'));
  const metaText = metaParts.join(' · ');

  // Only show a quiet body note when a schedule needs a concrete reason note (crontab location or why Run now is off).
  const notes: string[] = [];
  if (row.last.k === 'once_missed') notes.push(t('once.missed'));
  if (row.last.k === 'once_cut') notes.push(t('once.cut'));
  if (row.goes !== undefined) notes.push(t('once.goes', { at: onceTime(row.goes) }));
  if (row.src === 'raw') notes.push(t('d.rawWhere'));
  if (row.runWhy === 'needs_cron') notes.push(t('d.runNeeds'));
  if (row.runWhy === 'ended' || row.runWhy === 'expired' || row.runWhy === 'stopped') notes.push(t(`d.loopNoRun.${row.runWhy}`));

  // Every schedule that can be paused (agent timers too) has its on/off switch here; an unknown outcome shows a clock.
  const status = !row.can.pause ? null : onOffUnknown(op) ? (
    <SignText sign={{ icon: 'hourglass' }}>{t('on.unknown')}</SignText>
  ) : (
    <Switch
      label={SWITCH_SAYS_STATE ? (row.paused ? t('fact.paused') : t('fact.on')) : ''}
      aria-label={row.paused ? t('action.resumeName', { name }) : t('action.pauseName', { name })}
      isSelected={!row.paused}
      isDisabled={held}
      onChange={(on) => onPause(row, on)}
    />
  );

  // Why the last run failed: newest failed run's first output line (masked), and See output opens that run in History.
  const history = useHistory(row, historyTick);
  // What stands under the runs comes with them, or they push it away as they arrive. A slow answer keeps nothing back: after a
  // second it is there without them. Once there it stays, also while runs that could not be read are asked for again.
  const runsAwaited = !!row.can.history && history.isPending;
  // A one-time timer whose entry rings on after its time (kit/onceTimer.ts): those runs are not its history.
  const ringsOn = row.sched.once !== undefined && !row.can.history;
  const [underRuns, setUnderRuns] = useState('');
  useEffect(() => {
    if (!runsAwaited) { setUnderRuns(row.key); return undefined; }
    const late = setTimeout(() => setUnderRuns(row.key), 1000);
    return () => clearTimeout(late);
  }, [runsAwaited, row.key]);
  const failedRun = row.can.history && !history.isPending && !history.error ? newestFailed(history.data?.runs) : null;
  const failLine = !failedRun ? '' : failedRun.needsSignIn ? signInText(t, row) : firstOutputLine(failedRun.output);
  const [openAsk, setOpenAsk] = useState<{ id: string; row: string; seq: number } | undefined>(undefined);
  const openRun = openAsk?.row === row.key ? { id: openAsk.id, seq: openAsk.seq } : undefined;
  useEffect(() => {
    setOpenAsk((o) => (o && o.row !== row.key ? undefined : o));
  }, [row.key]);
  const onOpened = useCallback((seq: number) => setOpenAsk((o) => (o && o.seq === seq ? undefined : o)), []);
  const askSeq = useRef(0);
  const lastWhen = (at: number) => whenText(t, at, now, zone, row.sched.zone);
  // Without a History to say when, its time stands beside its result.
  const lastWord = ringsOn && row.last.at != null ? `${lastText(t, row.last, lastWhen)} · ${lastWhen(row.last.at)}` : lastText(t, row.last, lastWhen);
  // A one-time timer's time is on the reader's own clock: nothing to say of it.
  const zoneWords = row.sched.zone === 'mine' ? '' : row.sched.zone === 'utc' ? t('tip.zoneUtc') : zone.offset !== null ? t('tip.zoneSystem') : t('d.zoneUnknown');
  // Only beside times that move with the computer's zone: a command on its clock, not one with a zone of its own, nor a timer of an
  // agent, which keeps the moment it was set for.
  const zoneActions = onZone && row.sched.zone === 'system' && zone.offset !== null && !row.sched.own && row.src !== 'timer'
    ? { actions: { secondary: [{ id: 'zone', label: t('d.zoneChange'), name: t('d.zoneChangeName'), onPress: onZone }] as const } } : {};
  // Header and History say of a timer only that it ran; that it may not have reached the chat is said over those runs, also
  // when the newest one failed, was lost or is still running.
  const saysRan = row.last.k === 'chat' || (row.can.history && !history.isPending && !history.error && !!history.data?.runs.some((r) => onlyRan(r, row.src)));
  // Whose clock the times are on is said once: over the next runs where they have a part of their own, else over History.
  const historyHelp = [...(saysRan ? [t('last.chat')] : []), ...(row.can.history && row.upcoming.length <= 1 ? [zoneWords] : [])].join(' ');
  const advancedHelp = row.src === 'loop' ? t('d.advancedHelp.loop') : row.src === 'curl' ? t('d.advancedHelp.curl') : row.src === 'exec' ? undefined : t('d.advancedHelp');
  const on = ruleZone(zone, row, now);
  const facts = [
    { label: t('fact.schedule'), value: scheduleText(t, row, { own: on }) },
    ...(row.target && row.label.k !== 'web' ? [{ label: kindText(t, row), value: t('label.webHost', row.target) }] : []),
    // Several known runs have a part of their own below; one is a line here. Whose clock it is written on is said beside it
    // where History, which says it otherwise, has no runs to show.
    ...(row.upcoming.length <= 1 ? [{ label: t('d.next'), value: nextText(t, row, now, zone), ...(row.upcoming.length === 1 && !row.can.history ? { note: zoneWords } : {}) }] : []),
  ].filter((f) => f.value !== '').map(({ note, ...f }: { label: string; value: string; note?: string }) => (note
    ? { label: f.label, value: <Stack gap={1} align={FACT_LINES}><span>{f.value}</span><RowNote>{note}</RowNote></Stack> }
    : f));

  // Show failure notification setup only where runs and failures are actually reported.
  const showNotifyHint = row.can.history && row.src !== 'raw' && row.src !== 'loop' && !history.isPending && !history.error && (history.data?.runs.length ?? 0) > 0;
  // The title keeps its line on a phone and beside a button in words: the result stands under it.
  const under = phone || (!termNameCell && ((row.can.change && !!onScripts) || (!!row.can.open && !!(onChat || onBots))));
  const lastPill = <LastPill tone={lastTone(row.last)}>{lastWord}</LastPill>;
  const workingMeta = op?.status === 'working' ? <OpNote op={op} compact onCheck={() => onCheck(row)} onDismiss={() => onDismiss(row)} /> : null;

  return (
    <div>
      <DetailHeader
        {...(termNameCell || phone ? {} : { leading: <PixelSign name={signOf(row.src)} size={32} /> })}
        title={name}
        {...(under ? {} : { status: lastPill })}
        meta={workingMeta ? <>{under && lastPill}{metaText}{' · '}{workingMeta}</> : under ? <>{lastPill}{metaText}</> : metaText}
        actions={row.can.change && onScripts ? (
          <Button icon="scripts" onPress={() => onScripts(row)}>{t('action.scripts')}</Button>
        ) : row.can.open && onChat ? (
          <Button icon="agent" onPress={onChat}>{t('action.chat')}</Button>
        ) : row.can.open && onBots ? (
          <Button icon="agent" onPress={onBots}>{t('action.bots')}</Button>
        ) : undefined}
        menu={head.menu}
      />
      <DetailBody>
        <Stack gap={4}>
          {op && op.status !== 'working' && <OpNote askStop={!!askStop} op={op} can={row.can} onCheck={() => onCheck(row)} onDismiss={() => onDismiss(row)} onAgain={() => onAgain(row)} />}
          {failedRun && failLine && (
            <Band
              tone="danger"
              size="table" /* noDetails: how a finished run ended, as its own output says it; no request of the Hub failed */
              live="off"
              // No output to see when the line already says all there is.
              actions={failedRun.needsSignIn ? undefined : <TextButton onPress={() => setOpenAsk({ id: failedRun.id, row: row.key, seq: (askSeq.current += 1) })}>{t('hist.seeOutput')}</TextButton>}
            >
              {/* What History says of this run (the row's last result may be from an earlier read, e.g. "Worked"), and the time
                  as History writes it (the schedule's clock and zone), so the notice and the run's row agree. Why it failed
                  has a line of its own: a " · " before it was left at the line's end when the words wrapped. */}
              <Stack gap={1}>
                {failedRun.at != null ? <When at={failedRun.at} text={`${histWord(t, failedRun)} · ${lastWhen(failedRun.at)}`} /> : <span>{histWord(t, failedRun)}</span>}
                <span>{failLine}</span>
              </Stack>
            </Band>
          )}
          {notes.map((n) => (
            <RowNote key={n}>{n}</RowNote>
          ))}
          <Stack gap={1}>
            <Facts layout="spec" columns={1} items={facts} />
            {status ? <SettingRow fact label={t('fact.enabled')}>{status}</SettingRow> : null}
          </Stack>
          {/* What comes next stands before what was. */}
          {row.upcoming.length > 1 && (
            <SubSection title={t('detail.nextRuns', { count: Math.min(5, row.upcoming.length) })} description={zoneWords} {...zoneActions}>
              {termNameCell ? (
                <Facts
                  layout="spec"
                  columns={1}
                  items={row.upcoming.slice(0, 5).map((at) => {
                    const r = listedRun(at, now, zone, row.sched.zone);
                    return { label: r.label, value: <When at={at} text={r.value} /> };
                  })}
                />
              ) : (
                <ul className={w.runs}>
                  {row.upcoming.slice(0, 5).map((at) => {
                    const r = listedRun(at, now, zone, row.sched.zone);
                    return <li key={at}><strong><When at={at} text={r.value} /></strong><span>{r.label}</span></li>;
                  })}
                </ul>
              )}
            </SubSection>
          )}
          {!ringsOn && (
            <SubSection title={t('detail.history')} {...(historyHelp ? { description: historyHelp } : {})} {...(row.can.history && row.upcoming.length <= 1 ? zoneActions : {})}>
              {row.src === 'curl'
                ? <Answers key={row.key} row={row} now={now} zone={zone} tick={historyTick} />
                : <History key={row.key} row={row} now={now} zone={zone} history={history} onOpened={onOpened} {...(openRun ? { open: openRun } : {})} />}
              {showNotifyHint && <NotifyHint kind="schedule" />}
            </SubSection>
          )}
          {(!runsAwaited || underRuns === row.key) && (
            <SubSection title={t('detail.advanced')} {...(advancedHelp ? { description: advancedHelp } : {})}>
              <Advanced key={row.key} row={row} on={on} />
            </SubSection>
          )}
        </Stack>
      </DetailBody>
    </div>
  );
}
