// How a change ended when it did not simply work: refused (with the reason), or nobody knows. Nothing is sent again here.
import { OutcomeBanner, useStrings } from '@kit';
import { useState, type ReactNode } from 'react';
import type { Change } from '../data';
import strings from '../strings.en.json';
import s from '../feed.module.css';

/** `action`: the way on, where the refusal is mended somewhere else. */
export function ChangeOutcome({ change, words, action }: { change: Omit<Change<never>, 'run'>; words?: string | undefined; action?: ReactNode }) {
  const t = useStrings(strings);
  const [checking, setChecking] = useState(false);
  if (change.outcome === null) return null;
  if (change.outcome === 'failed') return <div className={s.refused}><OutcomeBanner kind="failed" title={t('change.failed')} {...(words ? { body: words } : {})} {...(action ? { actions: action } : {})} error={change.error} attempt={change.attempt} onDismiss={change.dismiss} /></div>;
  const check = (): void => {
    setChecking(true);
    void change.check().finally(() => setChecking(false));
  };
  return (
    <div className={s.refused}>
      <OutcomeBanner
        kind="pending"
        title={t('change.pending')}
        known={t('change.pendingKnown')}
        checkLine={t('change.checkLine')}
        stopLine={t('change.stopLine')}
        checking={checking}
        onCheck={check}
        attempt={change.attempt}
        onDismiss={change.dismiss}
        error={change.error}
      />
    </div>
  );
}
