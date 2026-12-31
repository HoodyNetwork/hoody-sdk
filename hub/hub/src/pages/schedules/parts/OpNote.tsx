// The held operation of one schedule: working, "may have gone through" with a read-back
// action, or a definite failure. Compact in a table cell, a single status row naming the action in the inspector.
import { ConfirmDialog, InfoTip, Outcome, Row, RowNote, Stack, StatusPill, TextButton, useStopQuestion, useStrings, type StringKey } from '@kit';
import { useEffect, useRef } from 'react';
import strings from '../strings.en.json';
import type { Can } from '../logic';
import type { Op } from './ops';
import s from './SummaryLine.module.css';
import { WorkingMark } from './WorkingMark';

type Key = StringKey<typeof strings>;

const NO_CODES = ['exists', 'disabled', 'expired', 'invalid', 'inProgress', 'tooMany', 'didntStart', 'changed', 'gone'] as const;

/** Their sentences speak of a run ("so it can't run now"): under a Turn off or a Delete they would explain nothing. */
const RUN_CODES: ReadonlySet<string> = new Set(['disabled', 'tooMany', 'didntStart']);

// A run leaves nothing a read of the list can show: only the person's Stop tracking frees it, knowingly.
const RAN: ReadonlySet<string> = new Set(['run', 'exec.run', 'loop.run']);
const DEL: ReadonlySet<string> = new Set(['del', 'curl.del', 'loop.del']);
const PAUSE: ReadonlySet<string> = new Set(['pause', 'curl.pause', 'loop.pause']);

const UNKNOWN: Record<string, Key> = {
  save: 'u.saved', create: 'u.saved', edit: 'u.saved', del: 'u.deleted', 'curl.del': 'u.deleted', 'loop.del': 'u.deleted',
  run: 'u.ran', 'exec.run': 'u.ran', 'loop.run': 'u.ranLoop', pause: 'u.saved', 'curl.pause': 'u.saved', 'curl.edit': 'u.saved', 'loop.pause': 'u.saved',
};

export interface OpNoteProps {
  askStop?: boolean;
  op: Op;
  compact?: boolean;
  /** Compact only: a list row's line 2 (one fixed line beside the row menu), so a held change says it in fewer words. */
  narrow?: boolean;
  onCheck: () => void;
  onDismiss: () => void;
  /** Presses the same action again, for one that did not happen. Not offered where a second try can only end the same way. */
  onAgain?: () => void;
  /** What the schedule offers now: the note may outlive it (it ended, or was paused elsewhere). */
  can?: Can;
}

/** Whether the schedule still offers the action the note is about. */
export const stillOffered = (act: Op['act'], can: Can): boolean => !!(RAN.has(act) ? can.run : DEL.has(act) ? can.del : PAUSE.has(act) && can.pause);

/** A second press cannot end otherwise (it is gone, or has ended), or may double a change that is still held. */
const NO_AGAIN: ReadonlySet<string> = new Set(['exists', 'expired', 'invalid', 'gone', 'HELD_BY_OTHER', 'BAD_ROW', 'BAD_ARGS', 'BAD_ACTION']);

/** One schedule's in-flight, unconfirmed or failed operation status. */
export function OpNote({ op, askStop, compact, narrow, onCheck, onDismiss, onAgain, can }: OpNoteProps) {
  const t = useStrings(strings);
  const unknownText = t(UNKNOWN[op.act] ?? 'u.saved');
  // The held attempt's identity: an open Stop tracking question closes when another attempt takes this note's place.
  const attempt = `${op.act}:${op.hold ?? ''}:${op.earlier ? 'earlier' : ''}`;
  const warnStop = !compact && op.status === 'unknown' && (!!op.earlier || !!op.stuck);
  const question = useStopQuestion(attempt, warnStop);
  const requested = useRef(false);
  useEffect(() => {
    const first = askStop && !requested.current;
    requested.current = !!askStop;
    if (first && warnStop) question.ask(onDismiss);
  }, [askStop, warnStop, question, onDismiss]);
  const code = op.code ?? '';
  const failText = (NO_CODES as readonly string[]).includes(code) && (RAN.has(op.act) || !RUN_CODES.has(code)) ? t(`no.${code}` as Key) : t('no.generic');

  const isPause = PAUSE.has(op.act);
  const actName = RAN.has(op.act)
    ? t('op.act.run')
    : DEL.has(op.act)
      ? t('op.act.del')
      : isPause
        ? t(op.enabled === false ? 'op.act.off' : 'op.act.on')
        : t('op.act.save');

  // The change under way, in words ("Starting the run…", "Turning it off…").
  const working = RAN.has(op.act) ? t('u.working.run')
    : DEL.has(op.act) ? t('u.working.del')
    : isPause ? (op.enabled === undefined ? t('u.working') : op.enabled ? t('u.working.on') : t('u.working.off'))
    : t('u.working.save');

  if (op.status === 'working') {
    return (
      <span role="status" /* role: one-line note for a send under way; the kit Outcome has no working kind */ data-op="working">
        <WorkingMark /> {working}
      </span>
    );
  }

  // A paused schedule does not run on a second press either; its switch still turns. One that was changed meanwhile runs
  // or is deleted again only where the note can say so (the open schedule), not from a row.
  const unsaid = (RAN.has(op.act) && code === 'disabled') || (!!compact && code === 'changed' && !isPause);
  const again = onAgain && !NO_AGAIN.has(code) && !unsaid && (!can || stillOffered(op.act, can)) ? onAgain : undefined;

  if (compact) {
    // The kit's Outcome line: one row at button height, Check again on a pending one.
    if (op.status === 'unknown') {
      // An earlier send (READ_BACK_FIRST): no read can confirm it, so no Check; the detail offers the warned Stop tracking.
      const short = narrow ? { title: t('op.pendingShort') } : {};
      if (op.earlier) return <Outcome outcome={{ kind: 'pending' }} {...short} />;
      return <Outcome outcome={{ kind: 'pending' }} onCheck={onCheck} checking={op.checking} {...short} />;
    }
    // It names what did not happen: the row holds other actions, and its state stands beside this.
    const said = <Outcome wrap outcome={{ kind: op.status === 'refused' ? 'not_sent' : 'failed' }} title={t(op.status === 'refused' ? 'op.refusedLine' : 'op.failedLine', { act: actName })} onDismiss={onDismiss} {...(again ? { onRetry: again } : {})} />;
    return narrow ? <div className={s.happened}>{said}</div> : said;
  }

  if (op.status === 'unknown') {
    const label = t(RAN.has(op.act) ? 'op.pendingRunLine' : 'op.pendingLine', { act: actName });
    const detail = op.earlier
      ? `${unknownText} ${t(op.act === 'pause' ? 'op.earlierShared' : 'op.earlier')}`
      : op.stuck
        ? `${unknownText} ${RAN.has(op.act) ? t('op.stuck.run') : t('op.stuck')}`
        : undefined;
    return (
      <div data-outcome="pending" role="alert" /* role: compact inline status row for an unconfirmed schedule op */>
        <Stack gap={1}>
          <Row gap={2} wrap align="center">
            <StatusPill tone="warn">{label}</StatusPill>
            {!detail && <InfoTip text={unknownText} subject={t('op.details')} />}
            {!op.earlier && (
              <TextButton onPress={onCheck} isDisabled={op.checking}>
                {op.checking ? t('u.checking') : t('u.check')}
              </TextButton>
            )}
            {warnStop && (
              <TextButton onPress={() => question.ask(onDismiss)}>{t('op.stopTracking')}</TextButton>
            )}
          </Row>
          {detail && <RowNote>{detail}</RowNote>}
          {warnStop && (
            <ConfirmDialog sign="schedule"
              overlayId="schedules-op-stop"
              isOpen={question.open}
              onOpenChange={(o) => !o && question.close()}
              title={t('op.stopTitle')}
              body={t('op.stopBody')}
              confirmLabel={t('op.stopConfirm')}
              onConfirm={question.confirm}
            />
          )}
        </Stack>
      </div>
    );
  }

  if (op.status === 'refused') {
    return (
      <div role="status" /* role: compact inline status row for a refused schedule op */ data-outcome="not_sent">
        <Row gap={2} wrap align="center">
          <StatusPill tone="neutral">{t('op.refusedLine', { act: actName })}</StatusPill>
          <RowNote>{t(op.code === 'HELD_BY_OTHER' ? 'op.heldOther' : 'op.refused')}</RowNote>
          {again && <TextButton onPress={again}>{t('op.try')}</TextButton>}
          <TextButton onPress={onDismiss}>{t('op.dismiss')}</TextButton>
        </Row>
      </div>
    );
  }

  return (
    <div role="alert" /* role: compact inline status row for a failed schedule op */ data-outcome="failed">
      <Row gap={2} wrap align="center">
        <StatusPill tone="danger">{t('op.failedLine', { act: actName })}</StatusPill>
        <RowNote>{failText}</RowNote>
        {again && <TextButton onPress={again}>{t('op.try')}</TextButton>}
        <TextButton onPress={onDismiss}>{t('op.dismiss')}</TextButton>
      </Row>
    </div>
  );
}
