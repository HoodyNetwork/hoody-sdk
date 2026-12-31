// ReviewStrip: the automatic review of a turn's work, drawn under the turn's reply, from the typed review the host passes (core's
// parser; never the agent's own words about it). While it runs: what it does, the round ("of M" only when the agent says M), the
// reviewer by its public name, and how long since this page saw it start. Then the report: how it ended and why, the findings
// counted, the facts that matter (partial coverage, effects, unchecked findings), and the findings themselves, folded (owner-facing).
// Stop: a turn's own review stops with the turn's Stop (the working bar); a review a person asked for has its own, the cancel of the
// task that records it, sent once through the active source. Its answer says only that the agent took the request; a lost answer
// reads "This may have gone through" and offers only Check again, which reads the review's report.
import { useContext, useId, useMemo } from 'react';
import { Button } from '../controls/Button';
import { TextButton } from '../controls/Link';
import { Disclosure } from '../controls/Disclosure';
import { CodeBlock } from '../data/Ids';
import { Tag } from '../data/Display';
import { Icon } from '../icons';
import { Spinner } from '../states/States';
import { useStrings } from '../strings';
import { useNow } from '../useNow';
import { useElapsedWords } from './elapsed';
import { FINDING_STATUS_KEY, SEVERITY_KEY, countLines, elapsedMs, headline, noteKeys, reasonKey, reportTone, roundLine, runningKey, shownReport, spentLine, unfinished, usedUp } from './ReviewStrip.pure';
import { rateLimitResetText } from './RateLimitChip';
import { ReviewDoors } from './reviewDoors';
import { isActive, type ConvBlock, type ConversationSource } from './source';
import { useWhy } from './why';
import type { agent } from '@core';
import strings from './SessionView.strings.en.json';
import s from './ReviewStrip.module.css';

export type ReviewBlock = Extract<ConvBlock, { k: 'review' }>;

/** One review block. `source`: the conversation's (a Stop and a Check go through it, checked at the press). */
export function ReviewStrip({ b, source }: { b: ReviewBlock; source?: ConversationSource }) {
  return b.review.state === 'done' ? <Report r={b.review} /> : <Running b={b} r={b.review} source={source} />;
}

function Running({ b, r, source }: { b: ReviewBlock; r: agent.ReviewProgress; source?: ConversationSource }) {
  const t = useStrings(strings);
  const time = useElapsedWords();
  const now = useNow(b.since !== undefined && !b.lost);
  if (b.lost) return (
    <div className={s.strip} data-review="lost" role="group" aria-label={t(r.requested ? 'review.labelRequested' : 'review.label')}>
      <span className={s.mark}><Icon name="info" size="sm" /></span>
      <div className={s.body}>
        <div className={s.head}><span className={s.words}>{t(r.requested ? 'review.lostRequested' : 'review.lost')}</span></div>
        {r.requested && source && isActive(source) && source.checkReview && <TextButton onPress={() => source.checkReview?.()}>{t('sv.checkAgain')}</TextButton>}
      </div>
    </div>
  );
  const round = roundLine(r);
  const ms = elapsedMs(b.since, now);
  return (
    <div className={s.strip} data-review={r.state} data-requested={r.requested ? '' : undefined} role="group" aria-label={t(r.requested ? 'review.labelRequested' : 'review.label')}>
      <span className={s.mark}><Spinner /></span>
      <div className={s.body}>
        <div className={s.head}>
          <span className={s.words} role="status">{t(runningKey(r))}</span>
          {(round || r.reviewer || ms !== null) && (
            <span className={s.meta}>
              {round && <span>{t(round.key, round.vars)}</span>}
              {r.reviewer && <span translate="no">{t('review.reviewer', { name: r.reviewer })}</span>}
              {ms !== null && <span data-review-elapsed="">{t('review.elapsed', { time: time(ms) })}</span>}
            </span>
          )}
        </div>
        {r.requested ? <StopWords stop={b.stop} source={source} /> : <p className={s.stopNote}>{t('sv.underReview')}</p>}
      </div>
      {r.requested && r.taskId && <span className={s.end}><StopReview taskId={r.taskId} stop={b.stop} source={source} /></span>}
    </div>
  );
}

/** What this page's Stop of a requested review came to, in words. A lost answer offers only Check again (a read). */
function StopWords({ stop, source }: { stop: ReviewBlock['stop']; source?: ConversationSource }) {
  const t = useStrings(strings);
  if (stop === 'sent') return <p className={s.stopNote} role="status">{t('review.stopping')}</p>;
  if (stop === 'unknown') {
    const check = source && isActive(source) ? source.checkReview : undefined;
    return (
      <p className={s.stopNote} role="status">
        {t('review.stopUnknown')}{' '}
        {check && <TextButton onPress={() => check()}>{t('sv.checkAgain')}</TextButton>}
      </p>
    );
  }
  // noDetails: the source returns a refusal code only; the review's own report (or its next step) says what became of it.
  if (stop === 'refused') return <p className={s.stopNote}>{t('review.stopRefused')}</p>;
  return null;
}

/** Stop review: drawn while nothing of this page's Stop is out (on its way, forwarded, or of unknown outcome). */
function StopReview({ taskId, stop, source }: { taskId: string; stop: ReviewBlock['stop']; source?: ConversationSource }) {
  const t = useStrings(strings);
  const why = useWhy();
  if (!source || !isActive(source) || !source.stopReview || stop === 'sent' || stop === 'unknown') return null;
  const cap = source.can('stopReview');
  const press = () => {
    // Checked again at the press: the facts may have changed since the button was drawn.
    if (!source.can('stopReview').ok || stop === 'sending') return;
    void source.stopReview?.(taskId);
  };
  return (
    <>
      <Button variant="secondary" size="sm" chip={false} icon="stop" busy={stop === 'sending'} isDisabled={!cap.ok} onPress={press}>{t('review.stop')}</Button>
      {!cap.ok && <span className={s.note}>{why(cap)}</span>}
    </>
  );
}

function Report({ r: parsed }: { r: agent.ReviewReport }) {
  const t = useStrings(strings);
  // A model's words are shown as a reply's are: keys hidden, controls and direction overrides out.
  const r = useMemo(() => shownReport(parsed), [parsed]);
  const time = useElapsedWords();
  const head = headline(r);
  const reason = reasonKey(r);
  const tone = reportTone(r);
  const counts = countLines(r);
  const used = spentLine(r);
  const doors = useContext(ReviewDoors);
  const id = useId();
  const now = useNow(r.retryAt !== undefined && r.retryAt > Date.now());
  const limit = usedUp(r, now);
  const facts = [
    ...(r.round > 0 ? [t('review.rounds', { count: r.round })] : []),
    ...counts.map((c) => t(c.key, c.vars)),
  ];
  const who = [
    ...(r.reviewer ? [t('review.reviewer', { name: r.reviewer })] : []),
    ...(r.verifier ? [t('review.verifier', { name: r.verifier })] : []),
  ];
  const spent = [
    ...(used ? [t(used.key, used.vars)] : []),
    ...(r.spent.wallMs > 0 ? [t('review.took', { time: time(r.spent.wallMs) })] : []),
  ];
  return (
    <div id={id} className={s.strip} data-review="done" data-status={r.status} data-tone={tone} data-requested={r.requested ? '' : undefined} role="group" aria-label={t(r.requested ? 'review.labelRequested' : 'review.label')}>
      <span className={tone === 'ok' ? `${s.mark} ${s.markOk}` : tone === 'warn' ? `${s.mark} ${s.markWarn}` : s.mark}><Icon name={tone === 'ok' ? 'check' : 'info'} size="sm" /></span>
      <div className={s.body}>
        <div className={s.head}>
          <span className={s.words}>{t(head.key, head.vars)}</span>
          {facts.length > 0 && <span className={s.meta}>{facts.map((f) => <span key={f}>{f}</span>)}</span>}
        </div>
        {limit && <p className={s.note}>{t('review.usedUp', { name: limit.name || t('review.usedUp.model'), time: rateLimitResetText(limit.until / 1000, now) })}</p>}
        {reason && <p className={s.note}>{t(reason)}</p>}
        {noteKeys(r, limit !== null).map((k) => <p key={k} className={s.note}>{t(k)}</p>)}
        {(who.length > 0 || spent.length > 0) && (
          <span className={s.meta}>
            {who.map((w) => <span key={w} translate="no">{w}</span>)}
            {spent.map((w) => <span key={w}>{w}</span>)}
          </span>
        )}
        {(r.findings.length > 0 || r.summary) && (
          <Disclosure heading={false} title={t('review.findings', { n: r.findings.length })}>
            <Findings r={r} />
          </Disclosure>
        )}
        {doors && doors.turnId === r.turnId && unfinished(r) && (
          <span className={s.doors}>
            {/* At its limit the same model can't review again: another one comes first, chosen where the review is also turned off. */}
            {r.cause === 'rate_limit' && <Button variant="secondary" size="sm" onPress={doors.other}>{t('review.other')}</Button>}
            <Button variant={r.cause === 'rate_limit' ? 'ghost' : 'secondary'} size="sm" onPress={doors.again}>{t('review.again')}</Button>
            {r.cause !== 'rate_limit' && <Button variant="ghost" size="sm" aria-describedby={id} onPress={doors.settings}>{t('review.settings')}</Button>}
          </span>
        )}
      </div>
    </div>
  );
}

const SEVERITY_TONE: Record<agent.ReviewSeverity, 'neutral' | 'warn'> = { low: 'neutral', medium: 'neutral', high: 'warn', critical: 'warn' };

/** The findings in the order they were raised, then the reviewer's summary. Their words are a model's, shown as text. */
function Findings({ r }: { r: agent.ReviewReport }) {
  const t = useStrings(strings);
  return (
    <div className={s.body}>
      <p className={s.note}>{t('review.f.models')}</p>
      {r.findings.length > 0 && (
        <ul className={s.findings}>
          {r.findings.map((f) => (
            <li key={f.id} className={s.finding} data-finding={f.id} data-status={f.status}>
              <span className={s.findingHead}>
                <Tag tone={SEVERITY_TONE[f.severity]}>{t(SEVERITY_KEY[f.severity])}</Tag>
                <Tag>{t(FINDING_STATUS_KEY[f.status])}</Tag>
                {f.title
                  ? <span className={s.findingTitle}>{f.title}</span>
                  : <span className={s.label}>{t(f.status === 'withheld' ? 'review.f.withheld' : 'review.f.noText')}</span>}
              </span>
              {f.file && <span className={s.where} translate="no">{f.line !== null ? t('review.f.at', { file: f.file, line: f.line }) : f.file}</span>}
              {f.detail && <p className={s.text}>{f.detail}</p>}
              {f.probe && <CodeBlock code={f.probe} lang="shell" header={t('review.f.probe')} wrap />}
              {f.verifierReason && (
                <p className={s.text}><span className={s.label}>{t('review.f.checker')}</span>{' '}{f.verifierReason}</p>
              )}
            </li>
          ))}
        </ul>
      )}
      {r.summary && (
        <>
          <span className={s.label}>{t('review.summary')}</span>
          <p className={s.summary}>{r.summary}</p>
        </>
      )}
    </div>
  );
}
