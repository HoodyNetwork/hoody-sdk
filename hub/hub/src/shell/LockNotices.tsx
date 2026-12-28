// The lifecycle panels the lock host shows while this tab is locked. The shell's
// CoreNotices renders inside the hidden app root, so a sign-out whose purge failed, or a suspension, would be invisible
// behind the lock. These are the same messages, sanitised: no page links, no page content, no kept-send counts.
// - purge-failed (a sign-out's, a token session's, or the one a live boot ended in): the purge message and Try again,
//   which runs the same retry as CoreNotices (logout() again, or the token session's end with its own reason).
// - suspended (mid-session or at boot): the title and body only; its links and Sign out are on the app's screen,
//   reached after unlock (a sign-out here would skip the shell's kept-sends warning, which renders in the app root).
// - maintenance (core/maintenance.ts, the Hoody's status read): its title, body and the Hoody's public reason (plain
//   text, dir="auto"), first; it is the same text for everyone, so it shows while locked. Try again is on the app's
//   panel (the status is read by itself every 30 s meanwhile).
// A boot panel reaches this module through setLockBootPanel (app/core-boot.ts, beside showBootPanel), so a page that
// boots both locked and purge-failed shows it at once.
import { useEffect, useState } from 'react';
import { Button } from '@kit/controls/Button';
import { useStrings } from '@kit/strings';
import { useCore } from '@core';
import { endTokenSession, logout, onLifecycle, useLocked, useMaintenance, type LifecycleEvent, type TokenPanel } from '@core/shell';
import strings from './strings.en.json';
import s from './LockScreen.module.css';

type TokenAgain = Extract<TokenPanel, { panel: 'purgeFailed' }>['again'];
/** `ended`: nobody signed out, the session ended by itself (notices.tsx says the same). */
type Panel = { kind: 'suspended' } | { kind: 'purge-failed'; again?: TokenAgain; ended?: true } | null;

let bootPanel: Panel = null;
const bootListeners = new Set<() => void>();

/** For app/core-boot.ts: the purge-failed result a live boot ended in (other results show nothing here). */
export function setLockBootPanel(result: { state: string; again?: TokenAgain; ended?: true }): void {
  if (result.state !== 'purge-failed') return;
  bootPanel = { kind: 'purge-failed', ...(result.again ? { again: result.again } : {}), ...(result.ended ? { ended: true } : {}) };
  for (const l of [...bootListeners]) l();
}

/** Tests. */
export function resetLockNoticesForTests(): void {
  bootPanel = null;
}

/** Follows core's lifecycle from module load on: a panel sent while the host root is not mounted yet is kept. */
let lastPanel: Panel = null;
const panelListeners = new Set<() => void>();
onLifecycle((e: LifecycleEvent) => {
  let next: Panel | undefined;
  if (e.kind === 'suspended') next = { kind: 'suspended' };
  else if (e.kind === 'purge-failed') next = e.ended ? { kind: 'purge-failed', ended: true } : { kind: 'purge-failed' };
  else if (e.kind === 'token-panel' && e.panel === 'purgeFailed') next = { kind: 'purge-failed', again: e.again };
  if (next === undefined) return;
  lastPanel = next;
  for (const l of [...panelListeners]) l();
});

/** Offers recovery actions that are safe to show over the lock screen. */
export function LockNotices() {
  const t = useStrings(strings);
  const locked = useLocked();
  const [, render] = useState(0);
  useEffect(() => {
    const l = () => render((n) => n + 1);
    bootListeners.add(l);
    panelListeners.add(l);
    return () => {
      bootListeners.delete(l);
      panelListeners.delete(l);
    };
  }, []);
  const banned = useCore().identity?.banned === true;
  const maintenance = useMaintenance();
  const shown: Panel = lastPanel ?? bootPanel ?? (banned ? { kind: 'suspended' } : null);
  if (!locked || (!shown && !maintenance.on)) return null;
  const suspended = shown?.kind === 'suspended';
  const ended = shown?.kind === 'purge-failed' && (shown.ended === true || (shown.again !== undefined && shown.again !== 'leave'));
  // Maintenance comes first (no account data: the same words for everyone; the Hoody's reason as plain text, isolated
  // in a <bdi>). The panel below shows again once the work is done.
  const words = maintenance.on || !shown
    ? { kind: 'maintenance', title: t('notice.maintenanceTitle'), body: t('notice.maintenanceBody') }
    : ended
      ? { kind: shown.kind, title: t('notice.endedTitle'), body: t('notice.endedBody') }
      : { kind: shown.kind, title: suspended ? t('notice.suspendedTitle') : t('notice.purgeTitle'), body: suspended ? t('notice.suspendedBody') : t('notice.purgeBody') };
  return (
    <div className={s.notice} role="alert" data-hub-lock-notice={words.kind}>
      <p className={s.noticeTitle}>{words.title}</p>
      <p className={s.body}>{words.body}</p>
      {maintenance.on && maintenance.reason !== null && (
        <bdi className={s.body} dir="auto" data-hub-maintenance-reason="">
          {maintenance.reason}
        </bdi>
      )}
      {words.kind === 'purge-failed' && shown?.kind === 'purge-failed' && (
        <Button variant="secondary" size="sm" onPress={() => (shown.again ? endTokenSession(shown.again) : logout())}>
          {t('notice.tryAgain')}
        </Button>
      )}
    </div>
  );
}
