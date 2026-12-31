// The vault's held changes: one status row (in detail) or banner (at page level) per change that may have gone
// through, in every partition. A held PUT has Check again (a fresh read of its own partition, by its write id);
// a held DELETE or Clear has only the warned Stop tracking (a read cannot prove them).
import { Button, ConfirmDialog, OutcomeBanner, Row, RowNote, Stack, StatusPill, useStrings, useWindow } from '@kit';
import { useState } from 'react';
import { checkHold, dismissHold, type CheckResult, type VaultHold } from '../data';
import strings from '../strings.en.json';

export interface HoldsProps {
  holds: readonly VaultHold[];
  nameOf: (partition: string) => string;
  /** Compact single-row status form for the entry detail pane. */
  compact?: boolean;
}

/** Render every held change tracked for the vault. */
export function Holds({ holds, nameOf, compact = false }: HoldsProps) {
  if (holds.length === 0) return null;
  return (
    <>
      {holds.map((h) => (
        <HoldItem key={h.change.hold ?? `${h.change.seq}`} hold={h} nameOf={nameOf} compact={compact} />
      ))}
    </>
  );
}

function HoldItem({ hold, nameOf, compact }: { hold: VaultHold; nameOf: (partition: string) => string; compact: boolean }) {
  const t = useStrings(strings);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<CheckResult | null>(null);
  // A page-local sequence distinguishes simultaneous holds without putting a hold ticket in the address.
  const [asking, setAsking] = useWindow(`vault-stop-${hold.change.seq}`);
  const { id } = hold;
  const partition = nameOf(id.partition);
  const title = id.op === 'clear' ? t('hold.title.clear', { partition }) : t(`hold.title.${id.op}`, { key: id.key, partition });
  const base = id.op === 'put' ? t('hold.bodyPut') : id.op === 'delete' ? t('hold.bodyDelete') : t('hold.bodyClear');
  const extra = note === 'unproven' && id.op === 'put' ? t('hold.unproven') : note === 'unread' ? t('hold.unread') : null;

  const check = async () => {
    setChecking(true);
    try {
      setNote(await checkHold(hold));
    } finally {
      setChecking(false);
    }
  };

  // Stop tracking asks first; both forms open this one dialog.
  const stopDialog = (
    <ConfirmDialog
      overlayId="vault-hold-stop"
      sign="lock"
      why={title}
      isOpen={asking}
      onOpenChange={setAsking}
      title={t('hold.dismissTitle')}
      body={t('hold.dismissBody')}
      confirmLabel={t('hold.dismissConfirm')}
      tone="danger"
      onConfirm={() => {
        setAsking(false);
        void dismissHold(hold);
      }}
    />
  );

  if (compact) {
    return (
      <div role="alert" /* role: compact inline held-delete status row under entry header */ data-outcome="pending">
        <Stack gap={1}>
          <Row gap={2} wrap align="center">
            <StatusPill tone="warn">{title}</StatusPill>
            {hold.own && id.op === 'put' && (
              <Button variant="ghost" size="sm" onPress={() => void check()} isDisabled={checking}>
                {checking ? t('hold.checking') : t('hold.checkAgain')}
              </Button>
            )}
            {hold.own && <Button variant="ghost" size="sm" onPress={() => setAsking(true)}>{t('hold.stopTracking')}</Button>}
          </Row>
          {/* What the held change means stays on screen (never behind a tip): its body, or that another tab holds it. */}
          <RowNote>{hold.own ? (extra ? `${base} ${extra}` : base) : t('hold.elsewhere')}</RowNote>
          {hold.own && stopDialog}
        </Stack>
      </div>
    );
  }

  if (!hold.own) {
    return (
      <OutcomeBanner
        kind="pending"
        title={title}
        body={t('hold.elsewhere')}
      />
    );
  }

  return (
    <>
      <OutcomeBanner
        kind="pending"
        title={title}
        body={extra ? `${base} ${extra}` : base}
        {...(id.op === 'put' ? { onCheck: () => void check(), checking } : {})}
        onDismiss={() => setAsking(true)}
        dismissWarned
      />
      {stopDialog}
    </>
  );
}
