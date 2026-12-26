// What sits between the toolbar and the list: the problem summary list (with any spike folded in),
// a band for each warning (a failed read, a held or paused Live, a capped read, scripts to update), quiet live/filter
// notes, and frame-aligned empty/error states.
// Nothing here suggests loosening a computer's access rules.
import { servedHubUrl } from '@core';
import { Band, Button, EmptyState, ErrorState, ComputerReads, InlineActions, ItemList, RestartFrame, RestartLine, RowNote, TextButton, formatNumber, openOutside, useSignInAction, type ItemProps } from '@kit';
import { useState } from 'react';
import type { Snapshot } from '../controller';
import { errKey, isKit, liveFiltered, waitText, type ErrState } from '../logic';
import type * as R from '../rules';
import s from './Logs.module.css';
import { asTx, shortClock, type T } from './words';

/** True when a failed logs read fell back to showing only Hub-recorded computer changes. */
export function isOnlyChanges(snap: Snapshot): boolean {
  const data = snap.items.filter((x) => x.kind !== 'div');
  return isKit(snap.v.source) && data.length > 0 && data.every((x) => x.kind === 'changes');
}

/** Highlights a burst of problems when no problem-group list is shown to hold it. */
export function SpikeBand({ t, snap, onAround, problems }: {
  t: T;
  snap: Snapshot;
  /** Absent while the computer's log reads are stopped: the band then only tells. */
  onAround?: (ms: number) => void;
  /** When the problem strip is folded alongside a spike, the band carries the strip's toggle (the strip draws no line then). */
  problems?: { count: number; onOpen: () => void };
}) {
  const sp = snap.spike;
  if (!sp || (snap.err && isOnlyChanges(snap))) return null;
  const actions = problems || onAround ? (
    <>
      {problems ? (
        <Button size="sm" variant="ghost" icon="chevron-right" onPress={problems.onOpen} aria-expanded={false}>
          {t('kinds.btn', { count: problems.count, n: formatNumber(problems.count) })}
        </Button>
      ) : null}
      {onAround ? <Button size="sm" variant="secondary" onPress={() => onAround(sp.ms)}>{t('act.around')}</Button> : null}
    </>
  ) : undefined;
  return (
    <Band size="table" tone="warn" /* noDetails: a burst of log lines, not a failed request */ actions={actions}>
      {t('spike', { time: shortClock(sp.ms), n: formatNumber(sp.count) })}
    </Band>
  );
}

export interface StripProps {
  t: T;
  groups: R.Groups;
  closed: boolean;
  onToggle: (closed: boolean) => void;
  onGroup: (g: R.ProblemGroup) => void;
  onAround: (g: R.ProblemGroup) => void;
  onExplain: (g: R.ProblemGroup) => void;
  /** A problem burst, drawn as the first row of the open summary list. */
  spike?: { ms: number; count: number } | null;
  /** Jump to the spike moment; omitted when log reads are stopped. */
  onSpikeAround?: (ms: number) => void;
}

/** How many problem kinds the open summary list shows before its "N more". */
export const STRIP_KINDS = 3;

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** Summarizes recurring problem groups (and any burst) as a collapsible row list above the stream. */
export function ProblemStrip({ t, groups, closed, onToggle, onGroup, onAround, onExplain, spike, onSpikeAround }: StripProps) {
  const [all, setAll] = useState(false);
  if (!groups.groups.length && !spike) return null;
  // The first STRIP_KINDS kinds show; "N more" reveals the rest, so the list keeps the pane's height for the log rows.
  const top = all ? groups.groups : groups.groups.slice(0, STRIP_KINDS);
  const hidden = groups.groups.length - top.length;
  const rows: ItemProps[] = [];
  if (spike) {
    rows.push({
      id: 'spike',
      title: t('spike', { time: shortClock(spike.ms), n: formatNumber(spike.count) }),
      ...(onSpikeAround ? { onOpen: () => onSpikeAround(spike.ms) } : {}),
      status: { tone: 'warn', label: t('out.problem') },
      ...(onSpikeAround ? { actions: { inline: [{ id: 'around', label: t('act.around'), onPress: () => onSpikeAround(spike.ms) }] } } : {}),
    });
  }
  for (const g of top) {
    const failed = g.cls === '5xx';
    const who = g.program ? cap(g.program) : t('row.web');
    const title = failed
      ? t('g.rowFailed', { who, times: t('times', { count: g.count, n: formatNumber(g.count) }) })
      : t('g.rowProblem', { count: g.count, who, n: formatNumber(g.count) });
    rows.push({
      id: g.key,
      title,
      onOpen: () => onGroup(g),
      status: { tone: failed ? 'danger' : 'warn', label: t(failed ? 'out.failed' : 'out.problem') },
      actions: {
        menu: [
          { id: 'around', label: t('act.around'), onAction: () => onAround(g) },
          { id: 'explain', label: t('act.explain'), icon: 'sparkle', onAction: () => onExplain(g) },
        ],
      },
    });
  }
  return (
    <div className={s.strip}>
      <div className={s.stripHead}>
        <Button variant="ghost" size="sm" icon={closed ? 'chevron-right' : 'chevron-down'} onPress={() => onToggle(!closed)} aria-expanded={!closed}>
          {closed && groups.groups.length ? t('kinds.btn', { count: groups.groups.length, n: formatNumber(groups.groups.length) }) : t('g.title')}
        </Button>
        {!closed && !groups.exact && groups.groups.length > 0 && (
          <RowNote>{groups.unfinished ? t('g.sampleNewest') : t('g.sample', { read: formatNumber(groups.read), total: formatNumber(groups.total) })}</RowNote>
        )}
      </div>
      {!closed && <ItemList label={t('g.title')} items={rows} />}
      {!closed && hidden > 0 && (
        <InlineActions actions={[{ id: 'more', label: t('g.more', { count: hidden, n: formatNumber(hidden) }), onPress: () => setAll(true) }]} />
      )}
    </div>
  );
}

/** Shows a band for each warning above the list (each with its own action), and Live / filtered changes as a quiet note. */
export function Notes({ t, snap, onRetry, onGuide, onResume, onNewest, onVisits }: { t: T; snap: Snapshot; onRetry: () => void; /** Opens the Guide (where it can be opened from here). */ onGuide?: (() => void) | undefined; onResume: () => void; onNewest: () => void; onVisits: () => void }) {
  // A band's buttons carry the key of their words; the band draws them through t().
  type Act = { key: 'act.retry' | 'act.guide' | 'act.servedHub' | 'act.newest' | 'act.resume' | 'act.visits'; run: () => void };
  const items: { key: string; tone: 'warn' | 'info'; text: string; action?: Act; first?: Act; /** The computer is too old: its restart stands behind the words. */ old?: boolean }[] = [];
  const retry: Act = { key: 'act.retry', run: onRetry };
  const onlyChanges = isOnlyChanges(snap) ? ' ' + t('st.changesOnly') : '';
  const wait = waitText(snap.err?.retryAfterMs, asTx(t));
  const served = snap.err?.code === 'servedOnly' ? servedHubUrl(snap.err.route ?? '/logs') : '';
  const progs = snap.v.source === 'programs' ? snap.programs : null;
  if (snap.err && progs) {
    const kept = !!progs.snap && 'text' in progs.snap;
    items.push({ key: 'err', tone: 'warn', text: t(errKey(snap.err.code) as never) + (kept ? ' ' + t('st.outputKept') : ''), ...(snap.err.code === 'update' ? { old: true } : {}), ...(snap.err.code !== 'private' ? { action: { key: 'act.retry', run: onRetry } } : {}) });
  } else if (snap.err && snap.err.code !== 'scriptUpdate' && snap.items.some((x) => x.kind !== 'div')) {
    items.push(snap.err.code === 'servedOnly'
      ? { key: 'err', tone: 'info', text: t('st.servedOnly'), ...(served ? { action: { key: 'act.servedHub', run: () => { openOutside(served); } } } : {}) }
      : snap.err.code === 'private'
        ? { key: 'err', tone: 'warn', text: t(errKey(snap.err.code) as never) + (onlyChanges || ' ' + t('st.restShown')) }
        : snap.err.code === 'quota' && wait
          ? { key: 'err', tone: 'warn', text: t('st.quotaIn', { when: wait }) + onlyChanges, action: retry }
          : snap.err.code === 'update'
            ? { key: 'err', tone: 'warn', text: t('st.updateSome') + onlyChanges, old: true, action: retry, ...(onGuide ? { first: { key: 'act.guide', run: onGuide } } : {}) }
            : { key: 'err', tone: 'warn', text: t((errKey(snap.err.code) === 'st.failed' ? 'st.failedSome' : errKey(snap.err.code)) as never) + onlyChanges, action: retry });
  }
  if (typeof snap.waitUntil === 'number') items.push({ key: 'wait', tone: 'warn', text: t('st.rateUntil', { time: shortClock(snap.waitUntil) }) + onlyChanges, action: retry });
  if (snap.waiting) items.push({ key: 'waiting', tone: 'info', text: t('st.rateWait') });
  if (snap.chgFailed) items.push({ key: 'chg', tone: 'warn', text: t('st.partChanges'), action: { key: 'act.retry', run: onRetry } });
  if (snap.held) items.push({ key: 'held', tone: 'info', text: t('live.held'), action: { key: 'act.newest', run: onNewest } });
  if (snap.liveNote && snap.liveNote !== 'private') items.push({ key: 'ln', tone: 'info', text: t(`live.${snap.liveNote}`), action: { key: 'act.resume', run: onResume } });
  if (snap.asOf) items.push({ key: 'asof', tone: 'warn', text: t('live.asOf', { time: shortClock(snap.asOf) }) });
  if (snap.err?.code === 'scriptUpdate') items.push({ key: 'ex4', tone: 'warn', text: t('lbl.scripts_need_update'), old: true, action: { key: 'act.visits', run: onVisits } });
  if (snap.note) items.push({ key: 'note', tone: 'warn', text: t(snap.note as never) });
  if (snap.tooBig) items.push({ key: 'big', tone: 'warn', text: t('st.tooLarge') });
  // Said with no rows too: a filter without a match was tried on the newest entries only.
  if (typeof snap.newestOnly === 'number') items.push({ key: 'newest', tone: 'info', text: t('st.newestOnly', { n: formatNumber(snap.newestOnly), choice: t('win.around') }) });

  // Every band shows, so a failed read never hides Live paused, Jump to newest or a capped read; quiet status cues (Live,
  // changes hidden while filtered) sit as muted notes.
  const quietNotes: string[] = [];
  if (snap.liveOn) quietNotes.push(t(liveFiltered(snap.v) ? 'note.liveFiltered' : 'note.live'));
  if (snap.skippedChanges) quietNotes.push(t('note.skipChanges'));
  // With no rows the empty state says it (view.tsx).
  if (snap.unfinished && snap.rows > 0) quietNotes.push(t('note.unfinished'));
  if (snap.dataOmitted) quietNotes.push(t('note.dataOmitted'));
  if (!items.length && !quietNotes.length) return null;
  return (
    <div className={s.notes}>
      {items.map((band) => band.key === 'err' && !band.old && snap.err?.readError && (progs || isKit(snap.v.source)) ? (
        <ComputerReads key={band.key} failures={[{ id: 'logs', error: snap.err.readError, context: band.text, retry: onRetry }]} />
      ) : (
        <Band key={band.key} size="table" tone={band.tone === 'info' ? 'neutral' : 'warn'} /* noDetails: notes on partial data and Live; the failed changes read keeps only that it failed (controller chgFailed) */ actions={band.action ? <>{band.first ? <Button size="sm" variant="secondary" onPress={band.first.run}>{t(band.first.key)}</Button> : null}<Button size="sm" variant="secondary" onPress={band.action.run}>{t(band.action.key)}</Button></> : undefined}>
          {band.old ? <RestartLine onReady={onRetry}>{band.text}</RestartLine> : band.text}
        </Band>
      ))}
      {quietNotes.length > 0 && <RowNote>{quietNotes.join(' · ')}</RowNote>}
    </div>
  );
}

/** The list area when it cannot show rows: what happened, and the one thing to do about it. */
export function StateBox({ t, err, onRetry, onHome, onScripts, onGuide, tooLong }: {
  t: T; err: ErrState; onRetry: () => void; onHome?: (() => void) | undefined; onScripts?: (() => void) | undefined; /** Opens the Guide, for the update state. */ onGuide?: (() => void) | undefined; tooLong?: boolean;
}) {
  const [why, setWhy] = useState(false);
  const c = err.code;
  const asks = useSignInAction(err.loginAt, onRetry);
  const signIn = c === 'stopped' ? null : asks;
  const wait = waitText(err.retryAfterMs, asTx(t));
  if (c === 'stopped' || signIn) return <EmptyState place="frame" icon={signIn ? 'lock' : 'computer'} title={signIn ? signIn.title : t('st.stopped')} action={signIn ? <Button variant="primary" icon="key" onPress={signIn.press}>{signIn.label}</Button> : onHome ? <Button variant="primary" onPress={onHome}>{t('act.computers')}</Button> : undefined} />;
  if (c === 'private' || c === 'blocked' || c === 'servedOnly') {
    const served = c === 'servedOnly' ? servedHubUrl(err.route ?? '/logs') : '';
    return (
      <EmptyState
        place="frame"
        icon={c === 'servedOnly' ? 'info' : 'lock'}
        title={t(c === 'private' ? 'st.private' : c === 'blocked' ? 'st.blocked' : 'st.servedOnly')}
        body={c === 'servedOnly' || why ? t(c === 'private' ? 'st.privateWhy' : c === 'blocked' ? 'st.blockedWhy' : 'st.servedOnlyWhy') : undefined}
        action={served ? <Button variant="primary" onPress={() => openOutside(served)}>{t('act.servedHub')}</Button> : undefined}
        secondary={c === 'servedOnly' ? undefined : <TextButton onPress={() => setWhy(!why)} aria-expanded={why}>{t('st.why')}</TextButton>}
      />
    );
  }
  if (c === 'scriptPick') return <EmptyState place="frame" icon="scripts" title={t('sc.pickTitle')} body={t('sc.pick')} action={onScripts ? <Button variant="primary" onPress={onScripts}>{t('act.scripts')}</Button> : undefined} />;
  if (c === 'noPrograms') return <EmptyState place="frame" icon="programs" title={t('st.noPrograms')} />;
  if (c === 'update') return <RestartFrame icon="info" title={t('st.update')} onReady={onRetry} secondary={() => <>{onGuide ? <TextButton onPress={onGuide}>{t('act.guide')}</TextButton> : null} <TextButton onPress={onRetry}>{t('act.retry')}</TextButton></>} />;
  if (c === 'offline' || c === 'tooLong' || tooLong) return <EmptyState place="frame" icon="info" title={t(errKey(c) as never)} action={c === 'offline' ? <Button variant="secondary" onPress={onRetry}>{t('act.retry')}</Button> : undefined} />;
  if (err.readError) return <ComputerReads failures={[{ id: 'logs', error: err.readError, context: t('st.failed'), retry: onRetry }]} />;
  return <ErrorState place="frame" title={t(errKey(c) as never)} {...(wait ? { body: t('st.retryIn', { when: wait }) } : {})} onRetry={onRetry} />;
}
