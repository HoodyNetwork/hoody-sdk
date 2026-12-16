// The held operation of one schedule: working, "may have gone through" with a read-back
// action, or a definite failure. Compact in a table cell, a single status row naming the action in the inspector.
import { ConfirmDialog, InfoTip, Outcome, Row, RowNote, Stack, StatusPill, TextButton, useStopQuestion, useStrings, type StringKey } from '@kit';
import strings from '../strings.en.json';
import type { Op } from './ops';
import { WorkingMark } from './WorkingMark';

type Key = StringKey<typeof strings>;

const NO_CODES = ['exists', 'disabled', 'expired', 'invalid', 'inProgress', 'tooMany', 'didntStart', 'changed', 'gone'] as const;

// A run leaves nothing a read of the list can show: only the person's Stop tracking frees it, knowingly.
const RAN: ReadonlySet<string> = new Set(['run', 'exec.run', 'loop.run']);
const DEL: ReadonlySet<string> = new Set(['del', 'curl.del', 'loop.del']);
const PAUSE: ReadonlySet<string> = new Set(['pause', 'curl.pause', 'loop.pause']);

const UNKNOWN: Record<string, Key> = {
  save: 'u.saved', create: 'u.saved', edit: 'u.saved', del: 'u.deleted', 'curl.del': 'u.deleted', 'loop.del': 'u.deleted',
  run: 'u.ran', 'exec.run': 'u.ran', 'loop.run': 'u.ranLoop', pause: 'u.saved', 'curl.pause': 'u.saved', 'curl.edit': 'u.saved', 'loop.pause': 'u.saved',
};

export interface OpNoteProps {
  op: Op;
  compact?: boolean;
  /** Compact only: a list row's line 2 (one fixed line beside the row menu), so a held change says it in fewer words. */
  narrow?: boolean;
  onCheck: () => void;
  onDismiss: () => void;
}

/** One schedule's in-flight, unconfirmed or failed operation status. */
export function OpNote({ op, compact, narrow, onCheck, onDismiss }: OpNoteProps) {
  const t = useStrings(strings);
  const unknownText = t(UNKNOWN[op.act] ?? 'u.saved');
  // The held attempt's identity: an open Stop tracking question closes when another attempt takes this note's place.
  const attempt = `${op.act}:${op.hold ?? ''}:${op.earlier ? 'earlier' : ''}`;
  const warnStop = !compact && op.status === 'unknown' && (!!op.earlier || !!op.stuck);
  const question = useStopQuestion(attempt, warnStop);
  const code = op.code ?? '';
  const failText = (NO_CODES as readonly string[]).includes(code) ? t(`no.${code}` as Key) : t('no.generic');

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

  if (compact) {
    // The kit's Outcome line: one row at button height, Check again on a pending one.
    if (op.status === 'unknown') {
      // An earlier send (READ_BACK_FIRST): no read can confirm it, so no Check; the detail offers the warned Stop tracking.
      const short = narrow ? { title: t('op.pendingShort') } : {};
      if (op.earlier) return <Outcome outcome={{ kind: 'pending' }} {...short} />;
      return <Outcome outcome={{ kind: 'pending' }} onCheck={onCheck} checking={op.checking} {...short} />;
    }
    return <Outcome outcome={{ kind: op.status === 'refused' ? 'not_sent' : 'failed' }} title={op.status === 'refused' ? t('op.refusedShort') : t('op.failedShort')} onDismiss={onDismiss} />;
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
            {!op.earlier && (
              <TextButton onPress={onCheck} isDisabled={op.checking}>
                {op.checking ? t('u.checking') : t('u.check')}
              </TextButton>
            )}
            {warnStop && (
              <TextButton onPress={() => question.ask(onDismiss)}>{t('op.stopTracking')}</TextButton>
            )}
            {!detail && <InfoTip text={unknownText} subject={t('op.details')} />}
          </Row>
          {detail && <RowNote>{detail}</RowNote>}
          {warnStop && (
            <ConfirmDialog
              overlayId="schedules-op-stop"
              isOpen={question.open}
              onOpenChange={(o) => !o && question.close()}
              title={t('op.stopTitle')}
              body={t('op.stopBody')}
              confirmLabel={t('op.stopConfirm')}
              tone="danger"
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
        <TextButton onPress={onDismiss}>{t('op.dismiss')}</TextButton>
      </Row>
    </div>
  );
}
