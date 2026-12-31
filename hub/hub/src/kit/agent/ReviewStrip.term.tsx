// ReviewStrip.term: the automatic review of a turn's work in a terminal, under the turn's reply. The same words as the web strip
// (ReviewStrip.pure): while it runs, what it does, the round, the reviewer and how long since this view saw it start; then the
// report with its reason, counts and notes, and the findings behind a ▸ row (owner-facing). A review a person asked for has its own
// Stop (the task's cancel through the active source); a lost answer says "This may have gone through" and offers only Check again.
import { useContext, useMemo, useState, type ReactElement } from 'react';
import type * as Web from './ReviewStrip';
import { Box, Text } from '@term/prim';
import { Pressable, focusInk } from '@term/kit';
import { Button } from '../controls/Button';
import { useStrings } from '../strings';
import { useNow } from '../useNow';
import { useElapsedWords } from './elapsed';
import { FINDING_STATUS_KEY, SEVERITY_KEY, countLines, elapsedMs, headline, noteKeys, reasonKey, reportTone, roundLine, runningKey, shownReport, spentLine, unfinished, usedUp } from './ReviewStrip.pure';
import { rateLimitResetText } from './RateLimitChip';
import { ReviewDoors } from './reviewDoors';
import { isActive, type ConversationSource } from './source';
import { useWhy } from './why';
import type { agent } from '@core';
import strings from './SessionView.strings.en.json';

export type ReviewBlock = Web.ReviewBlock;

const TONE_MARK = { ok: '✓', warn: '!', muted: 'i' } as const;
/** The terminal's marks and separators (never words: the words are the strings file's). */
const RUN_MARK = '◌ ', UNKNOWN_MARK = '? ', OPEN = '[', CLOSE = '] ', LABEL = ': ', PROMPT = '$ ';
const TONE_COLOUR = { ok: 'ok', warn: 'warn', muted: 'muted' } as const;

export const ReviewStrip: typeof Web.ReviewStrip = ({ b, source }) =>
  b.review.state === 'done' ? <Report r={b.review} /> : <Running b={b} r={b.review} source={source} />;

function Running({ b, r, source }: { b: ReviewBlock; r: agent.ReviewProgress; source?: ConversationSource }): ReactElement {
  const t = useStrings(strings);
  const time = useElapsedWords();
  const now = useNow(b.since !== undefined && !b.lost);
  if (b.lost) {
    const check = r.requested && source && isActive(source) ? source.checkReview : undefined;
    return (
      <Box dir="column" shrink={0} border={['left']} borderColour="faint" pad={{ left: 1 }}>
        <Text colour="muted">{t(r.requested ? 'review.lostRequested' : 'review.lost')}</Text>
        {check ? <Box dir="row" shrink={0}><Button variant="secondary" size="sm" onPress={() => check()}>{t('sv.checkAgain')}</Button></Box> : null}
      </Box>
    );
  }
  const round = roundLine(r);
  const ms = elapsedMs(b.since, now);
  const meta = [
    ...(round ? [t(round.key, round.vars)] : []),
    ...(r.reviewer ? [t('review.reviewer', { name: r.reviewer })] : []),
    ...(ms !== null ? [t('review.elapsed', { time: time(ms) })] : []),
  ];
  return (
    <Box dir="column" shrink={0} border={['left']} borderColour="blueText" pad={{ left: 1 }}>
      <Text>
        <Text colour="blueText">{RUN_MARK}</Text>
        <Text bold>{t(runningKey(r))}</Text>
        {meta.length > 0 ? <Text colour="muted">{' · ' + meta.join(' · ')}</Text> : null}
      </Text>
      {r.requested ? <StopRow taskId={r.taskId} stop={b.stop} source={source} /> : <Text colour="muted">{t('sv.underReview')}</Text>}
    </Box>
  );
}

/** The requested review's Stop, or what this view's Stop came to. */
function StopRow({ taskId, stop, source }: { taskId: string | null; stop: ReviewBlock['stop']; source?: ConversationSource }): ReactElement | null {
  const t = useStrings(strings);
  const why = useWhy();
  const active = source && isActive(source) ? source : null;
  if (stop === 'sent') return <Text colour="muted">{t('review.stopping')}</Text>;
  if (stop === 'unknown') {
    const check = active?.checkReview;
    return (
      <Box dir="column" shrink={0}>
        <Text colour="warn">{UNKNOWN_MARK + t('review.stopUnknown')}</Text>
        {check ? <Box dir="row" shrink={0}><Button variant="secondary" size="sm" onPress={() => check()}>{t('sv.checkAgain')}</Button></Box> : null}
      </Box>
    );
  }
  const refused = stop === 'refused' ? <Text colour="muted">{t('review.stopRefused')}</Text> : null;
  if (!active?.stopReview || !taskId) return refused;
  const cap = active.can('stopReview');
  const press = () => {
    if (!active.can('stopReview').ok || stop === 'sending') return;
    void active.stopReview?.(taskId);
  };
  return (
    <Box dir="column" shrink={0}>
      {refused}
      <Box dir="row" gap={1} shrink={0} wrap>
        <Button variant="secondary" size="sm" busy={stop === 'sending'} isDisabled={!cap.ok} onPress={press}>{t('review.stop')}</Button>
        {!cap.ok ? <Text colour="muted">{why(cap)}</Text> : null}
      </Box>
    </Box>
  );
}

function Report({ r: parsed }: { r: agent.ReviewReport }): ReactElement {
  const t = useStrings(strings);
  // A model's words are shown as a reply's are: keys hidden, controls and direction overrides out.
  const r = useMemo(() => shownReport(parsed), [parsed]);
  const time = useElapsedWords();
  const [open, setOpen] = useState(false);
  const head = headline(r);
  const reason = reasonKey(r);
  const tone = reportTone(r);
  const used = spentLine(r);
  const doors = useContext(ReviewDoors);
  const now = useNow(r.retryAt !== undefined && r.retryAt > Date.now());
  const limit = usedUp(r, now);
  const facts = [
    ...(r.round > 0 ? [t('review.rounds', { count: r.round })] : []),
    ...countLines(r).map((c) => t(c.key, c.vars)),
  ];
  const meta = [
    ...(r.reviewer ? [t('review.reviewer', { name: r.reviewer })] : []),
    ...(r.verifier ? [t('review.verifier', { name: r.verifier })] : []),
    ...(used ? [t(used.key, used.vars)] : []),
    ...(r.spent.wallMs > 0 ? [t('review.took', { time: time(r.spent.wallMs) })] : []),
  ];
  const foldable = r.findings.length > 0 || !!r.summary;
  const title = t('review.findings', { n: r.findings.length });
  return (
    <Box dir="column" shrink={0} border={['left']} borderColour={tone === 'ok' ? 'ok' : 'faint'} pad={{ left: 1 }}>
      <Text>
        <Text colour={TONE_COLOUR[tone]}>{TONE_MARK[tone] + ' '}</Text>
        <Text bold>{t(head.key, head.vars)}</Text>
        {facts.length > 0 ? <Text colour="muted">{' · ' + facts.join(' · ')}</Text> : null}
      </Text>
      {limit ? <Text colour="muted">{t('review.usedUp', { name: limit.name || t('review.usedUp.model'), time: rateLimitResetText(limit.until / 1000, now) })}</Text> : null}
      {reason ? <Text colour="muted">{t(reason)}</Text> : null}
      {noteKeys(r, limit !== null).map((k) => <Text key={k} colour="muted">{t(k)}</Text>)}
      {meta.length > 0 ? <Text colour="faint">{meta.join(' · ')}</Text> : null}
      {foldable ? (
        <Pressable onPress={() => setOpen((v) => !v)} sem={{ role: 'button', name: title, expanded: open }}>
          {({ focused }) => <Text colour="muted" {...focusInk(focused)}>{(open ? '▾ ' : '▸ ') + title}</Text>}
        </Pressable>
      ) : null}
      {open ? (
        <Box dir="column" shrink={0} pad={{ left: 2 }}>
          <Text colour="faint">{t('review.f.models')}</Text>
          {r.findings.map((f) => (
            <Box key={f.id} dir="column" shrink={0}>
              <Text>
                <Text colour={f.severity === 'high' || f.severity === 'critical' ? 'warn' : 'muted'}>{OPEN + t(SEVERITY_KEY[f.severity]) + CLOSE}</Text>
                <Text colour="muted">{OPEN + t(FINDING_STATUS_KEY[f.status]) + CLOSE}</Text>
                {f.title ? <Text bold>{f.title}</Text> : <Text colour="muted">{t(f.status === 'withheld' ? 'review.f.withheld' : 'review.f.noText')}</Text>}
              </Text>
              {f.file ? <Text colour="faint">{f.line !== null ? t('review.f.at', { file: f.file, line: f.line }) : f.file}</Text> : null}
              {f.detail ? <Text>{f.detail}</Text> : null}
              {f.probe ? <Text colour="muted">{t('review.f.probe') + LABEL + PROMPT + f.probe}</Text> : null}
              {f.verifierReason ? <Text colour="muted">{t('review.f.checker') + LABEL + f.verifierReason}</Text> : null}
            </Box>
          ))}
          {r.summary ? <Text colour="muted">{t('review.summary') + LABEL + r.summary}</Text> : null}
        </Box>
      ) : null}
      {doors && doors.turnId === r.turnId && unfinished(r) ? (
        <Box dir="row" gap={1} shrink={0} wrap>
          {r.cause === 'rate_limit' ? <Button variant="secondary" size="sm" onPress={doors.other}>{t('review.other')}</Button> : null}
          <Button variant={r.cause === 'rate_limit' ? 'ghost' : 'secondary'} size="sm" onPress={doors.again}>{t('review.again')}</Button>
          {r.cause !== 'rate_limit' ? <Button variant="ghost" size="sm" onPress={doors.settings}>{t('review.settings')}</Button> : null}
        </Box>
      ) : null}
    </Box>
  );
}
