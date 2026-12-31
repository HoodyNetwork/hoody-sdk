// What sits between the toolbar and the list: a band for each warning (a failed read, a held or paused Live, a capped read, scripts to update), quiet live/filter
// notes, and frame-aligned empty/error states.
// Nothing here suggests loosening a computer's access rules: where they keep this Hub out, the kit's notice says it (ShutOutState).
import { servedHubUrl } from '@core';
import { Band, Button, EmptyState, ErrorState, ComputerReads, RestartFrame, RestartLine, RowNote, ShutOutBand, ShutOutState, TextButton, formatNumber, openOutside, useSignInAction } from '@kit';
import { useState } from 'react';
import type { Snapshot } from '../controller';
import { errKey, isKit, liveFiltered, waitText, type ErrState } from '../logic';
import s from './Logs.module.css';
import { asTx, shortClock, type T } from './words';

/** True when a failed logs read fell back to showing only Hub-recorded computer changes. */
export function isOnlyChanges(snap: Snapshot): boolean {
  const data = snap.items.filter((x) => x.kind !== 'div');
  return isKit(snap.v.source) && data.length > 0 && data.every((x) => x.kind === 'changes');
}

/** Shows a band for each warning above the list (each with its own action), and Live / filtered changes as a quiet note. */
export function Notes({ t, computer, snap, shut, onRetry, onGuide, onResume, onNewest, onVisits }: { t: T; computer?: string; snap: Snapshot; /** The computer's id, while its access rules keep this Hub out. */ shut?: string | undefined; onRetry: () => void; /** Opens the Guide (where it can be opened from here). */ onGuide?: (() => void) | undefined; onResume: () => void; onNewest: () => void; onVisits: () => void }) {
  // A band's buttons carry the key of their words; the band draws them through t().
  type Act = { key: 'act.retry' | 'act.guide' | 'act.servedHub' | 'act.newest' | 'act.resume' | 'act.visits'; run: () => void };
  const items: { key: string; tone: 'warn' | 'info'; text: string; action?: Act; first?: Act; /** The computer is too old: its restart stands behind the words. */ old?: boolean }[] = [];
  const retry: Act = { key: 'act.retry', run: onRetry };
  const onlyChanges = isOnlyChanges(snap) ? ' ' + t('st.changesOnly') : '';
  const wait = waitText(snap.err?.retryAfterMs, asTx(t));
  const served = snap.err?.code === 'servedOnly' ? servedHubUrl(snap.err.route ?? '/logs') : '';
  const progs = snap.v.source === 'programs' ? snap.programs : null;
  const where = { computer: computer?.trim() || t('explain.judge.thisComputer') };
  if (snap.err && progs) {
    const kept = !!progs.snap && 'text' in progs.snap;
    items.push({ key: 'err', tone: 'warn', text: t(errKey(snap.err.code) as never, where) + (kept ? ' ' + t('st.outputKept') : ''), ...(snap.err.code === 'update' ? { old: true } : {}), ...(snap.err.code !== 'private' ? { action: { key: 'act.retry', run: onRetry } } : {}) });
  } else if (snap.err && snap.err.code !== 'scriptUpdate' && snap.items.some((x) => x.kind !== 'div')) {
    items.push(snap.err.code === 'servedOnly'
      ? { key: 'err', tone: 'info', text: t('st.servedOnly'), ...(served ? { action: { key: 'act.servedHub', run: () => { openOutside(served); } } } : {}) }
      : snap.err.code === 'private'
        ? { key: 'err', tone: 'warn', text: t(errKey(snap.err.code) as never) + (onlyChanges || ' ' + t('st.restShown')) }
        : snap.err.code === 'quota' && wait
          ? { key: 'err', tone: 'warn', text: t('st.quotaIn', { when: wait }) + onlyChanges, action: retry }
          : snap.err.code === 'update'
            ? { key: 'err', tone: 'warn', text: t('st.updateSome') + onlyChanges, old: true, action: retry, ...(onGuide ? { first: { key: 'act.guide', run: onGuide } } : {}) }
            : { key: 'err', tone: 'warn', text: t((errKey(snap.err.code) === 'st.failed' ? 'st.failedSome' : errKey(snap.err.code)) as never, where) + onlyChanges, action: retry });
  }
  if (typeof snap.waitUntil === 'number') items.push({ key: 'wait', tone: 'warn', text: t('st.rateUntil', { time: shortClock(snap.waitUntil) }) + onlyChanges, action: retry });
  if (snap.waiting) items.push({ key: 'waiting', tone: 'info', text: t('st.rateWait', where) });
  if (snap.starting) items.push({ key: 'starting', tone: 'info', text: t('st.comesUp', { computer: computer?.trim() || t('lk.computer') }) });
  // Kept out by the access rules, with nothing to list: the page's one notice says why.
  if (snap.chgFailed && !(shut && !snap.items.some((x) => x.kind !== 'div'))) items.push({ key: 'chg', tone: 'warn', text: t('st.partChanges'), action: { key: 'act.retry', run: onRetry } });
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
      ) : band.key === 'err' && shut && snap.err?.code === 'private' ? (
        // The computer's access rules: the kit's words for it, with the way out.
        <ShutOutBand key={band.key} size="table" computer={shut} />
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
export function StateBox({ t, computer, err, shut, onRetry, onHome, onScripts, onGuide, tooLong }: {
  computer?: string;
  /** The computer's id, while its access rules keep this Hub out. */
  shut?: string | undefined;
  t: T; err: ErrState; onRetry: () => void; onHome?: (() => void) | undefined; onScripts?: (() => void) | undefined; /** Opens the Guide, for the update state. */ onGuide?: (() => void) | undefined; tooLong?: boolean;
}) {
  const [why, setWhy] = useState(false);
  const c = err.code;
  const asks = useSignInAction(err.loginAt, onRetry);
  const signIn = c === 'stopped' ? null : asks;
  const wait = waitText(err.retryAfterMs, asTx(t));
  if (c === 'stopped' || signIn) return <EmptyState place="frame" icon={signIn ? 'lock' : 'stop'} title={signIn ? signIn.title : t('st.stopped')} action={signIn ? <Button variant="primary" icon="key" onPress={signIn.press}>{signIn.label}</Button> : onHome ? <Button variant="primary" onPress={onHome}>{t('act.computers')}</Button> : undefined} />;
  if (c === 'private' && shut) return <ShutOutState place="frame" computers={[{ computer: shut }]} />;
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
  if (c === 'noPrograms') return <EmptyState place="frame" icon="programs" title={t('st.noPrograms', { computer: computer?.trim() || t('explain.judge.thisComputer') })} />;
  if (c === 'update') return <RestartFrame icon="info" title={t('st.update')} onReady={onRetry} secondary={() => <>{onGuide ? <TextButton onPress={onGuide}>{t('act.guide')}</TextButton> : null} <TextButton onPress={onRetry}>{t('act.retry')}</TextButton></>} />;
  if (c === 'offline' || c === 'tooLong' || tooLong) return <EmptyState place="frame" icon="info" title={t(errKey(c) as never)} action={c === 'offline' ? <Button variant="secondary" onPress={onRetry}>{t('act.retry')}</Button> : undefined} />;
  if (err.readError) return <ComputerReads failures={[{ id: 'logs', error: err.readError, context: t('st.failed'), retry: onRetry }]} />;
  return <ErrorState place="frame" title={t(errKey(c) as never)} {...(wait ? { body: t('st.retryIn', { when: wait }) } : {})} onRetry={onRetry} />;
}
