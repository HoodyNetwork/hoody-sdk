// Passcode lock: one setting row, a line of the web's Security tab (view.tsx puts it in the tab's SettingGroup; the
// terminal draws LockSection.term.tsx as a section of its own). Off: Set a passcode. On: the timer line, Lock now,
// Change and Remove, and what the lock protects. The record belongs to core's engine (core/applock.ts): this section
// only reads it (lockSettings) and opens the sheet; it re-reads on this tab's lock changes and on another tab's write.
import { IDLE_LABEL } from './LockSection.pure';
export { IDLE_LABEL } from './LockSection.pure';
import { hostEnv, lockNow, lockSettings, lockSupport, lockView, useLockVersion } from '@core';
import { ActionMenu, Button, SettingRow, StatusPill, Why, useStrings } from '@kit';
import { useEffect, useState } from 'react';
import { pageFaq } from '../faq';
import type { LockSheetMode } from '../logic';
import strings from '../strings.en.json';
import row from './SignInRow.module.css';

/** Re-render when another tab sets, changes or removes a passcode: on every storage event, since the record's key
 *  belongs to the engine alone; lockSettings() re-reads it. */
function useRecordVersion(): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    // hostEnv's external-change hook is the window 'storage' event on the web; absent (a no-op) where the host has none.
    return hostEnv().onExternalChange(() => setV((n) => n + 1));
  }, []);
  return v;
}

/** Passcode lock setting row: off offers Set a passcode; on offers Lock now and a menu for Change and Remove. */
export function LockSection({ onOpen }: { onOpen: (mode: LockSheetMode) => void }) {
  const t = useStrings(strings);
  useLockVersion();
  useRecordVersion();
  const supported = lockSupport();
  const on = lockSettings();
  if (!on && lockView().record === 'malformed') {
    // A record this browser cannot read: no verifier, so nothing here can change or remove it (only Forget).
    return (
      <SettingRow label={t('lock.title')} data-place="passcode" help={t('lock.err.noVerifier')} actions={<Button onPress={() => void lockNow()}>{t('lock.now')}</Button>}>
        <StatusPill tone="warn">{t('lock.stateOn')}</StatusPill>
      </SettingRow>
    );
  }
  if (!on) {
    return (
      <SettingRow
        className={row.short}
        label={t('lock.title')}
        data-place="passcode"
        help={supported ? <StatusPill tone="neutral">{t('lock.stateNone')}</StatusPill> : t('lock.err.unsupported')}
        info={supported ? t('lock.offBody') : undefined}
        actions={
          <Button size="sm" chip={false} isDisabled={!supported} onPress={() => onOpen('lock-set')}>
            {t('lock.set')}
          </Button>
        }
      />
    );
  }
  const time = t(IDLE_LABEL[on.idleMin]).toLowerCase();
  return (
    <>
      <SettingRow
        className={row.short}
        label={t('lock.title')}
        data-place="passcode"
        help={<StatusPill tone="ok">{t('lock.stateOn')}</StatusPill>}
        info={t(on.onLeave ? 'lock.onBodyLeave' : 'lock.onBody', { time })}
        actions={
          <>
            <Button size="sm" chip={false} onPress={() => void lockNow()}>{t('lock.now')}</Button>
            <ActionMenu
              size="sm"
              label={t('lock.moreActions')}
              items={[
                { id: 'change', label: t('lock.change'), opens: true, onAction: () => onOpen('lock-change') },
                { id: 'remove', label: t('lock.remove'), tone: 'danger', opens: true, onAction: () => onOpen('lock-remove') },
              ]}
            />
          </>
        }
      />
      <Why question={t('lock.protects')} faq={{ item: pageFaq(t).byId.lockProtects, label: t('lock.more') }}>
        {t('lock.limit')}
      </Why>
    </>
  );
}
