// Two-step sign-in as setting rows: its state and action, the backup codes left, then the "ask for a code when API keys
// change" switch. On the web they are lines of the Security tab (view.tsx puts them in the tab's SettingGroup). An
// unreadable status is one failure block with one Try again; it never guesses "off". A change whose outcome is unknown replaces the actions with a banner above the row that names the change and offers
// Check again, until the status is read back. An account with no password is told to set one first: turning two-step
// sign-in on asks for it.
import { Button, OutcomeBanner, Row, SettingRow, SettingSwitch, Skeleton, Spinner, StatusPill, useStrings } from '@kit';
import { type HeldRow, hostEnv } from '@core';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { pressContext, provenBy, type ShownHold, useNewCodes, useProfile, useSetGate, useStartSetup, useTurnOff, useTwoFactor, useVerifySetup } from '../data';
import { errorKey, limitWords, refusal } from '../logic';
import strings from '../strings.en.json';
import { DismissNote } from './DismissNote';
import { type OpName, locks, releaseOp, useAnyPending, useOpLock } from './locks';
import m from './Mono.module.css';
import row from './SignInRow.module.css';

export interface TwoFactorSectionProps {
  onOpen: (sheet: 'setup' | 'codes' | 'off' | 'gate-off') => void;
  /** Web: no security read answered. The summary says so with one Try again for all of them, so this line only
   *  shows that its state is not known. */
  allUnread?: boolean;
}

/** Two-step sign-in status, backup code count, and API-key code gate rows. */
export function TwoFactorSection({ onOpen, allUnread = false }: TwoFactorSectionProps) {
  const t = useStrings(strings);
  const web = hostEnv().browserPage === true;
  // The line's name describes its button to a screen reader: "Turn off" alone does not say what.
  const nameId = useId();
  const status = useTwoFactor();
  // Only a profile that says so counts (one that could not be read, or does not report it, keeps the usual words).
  const noPassword = useProfile().data?.hasPassword === false;
  const gate = useSetGate();
  const anyLock = useAnyPending();
  const start = useStartSetup();
  const verify = useVerifySetup();
  const turnOff = useTurnOff();
  const newCodes = useNewCodes();
  const held: Record<'setup' | 'codes' | 'off' | 'gate', boolean> = {
    // Step 2 of the setup is held by core's own lock for it, which no drawer need be open to show.
    // Core's own holds count too: after a reload or in another tab the page locks are empty while core still holds them.
    setup: useOpLock('setup') === 'pending' || start.pending || verify.pending,
    codes: useOpLock('codes') === 'pending' || newCodes.pending,
    off: useOpLock('off') === 'pending' || turnOff.pending,
    gate: useOpLock('gate') === 'pending' || gate.pending,
  };
  const [checking, setChecking] = useState(false);
  // A check that could not tell: the person may then stop tracking the changes it read.
  const [unsure, setUnsure] = useState(false);
  // The last Stop tracking found a hold already replaced or freed: that one was not dismissed, and the banner says so.
  const [nothing, setNothing] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  // What the warning was shown over, set when a Check again could not tell: which changes it named and each one's
  // holds, as they were before its reads (a change made while they were out was read by no check). Start over frees
  // exactly those; a change that became pending after it (another tab, the drawer) is not named here, so it stays held,
  // and a send that replaced a shown hold is not freed either.
  // The page-lock versions are taken with them: Start over settles only the page lock the warning was shown over, never
  // one a newer send of the same change put in its place.
  // `verify` is the set-up's last step, held by core under its own lock beside the start's.
  const shown = useRef<{
    codes: readonly ShownHold[] | null;
    setup: readonly ShownHold[] | null;
    verify: readonly HeldRow[] | null;
    off: readonly HeldRow[] | null;
    gate: readonly HeldRow[] | null;
    v: Record<'setup' | 'codes' | 'off' | 'gate', number>;
  } | null>(null);
  // Codes that may have been made already (core holds the send, a reload or another tab): the next new-codes send asks
  // for the repeat tick, as after this tab's own unknown send (CodeSheet repeatRisk).
  useEffect(() => {
    if (newCodes.pending) locks.markMaybe('codes');
  }, [newCodes.pending]);

  const pending = anyLock || held.setup || held.codes || held.off || held.gate;
  // Each waiting change reads back through its own core lock; the status is read once after them.
  const readers: Record<OpName, () => Promise<boolean>> = {
    setup: async () => (await Promise.all([start.readBack(), verify.readBack()])).every(Boolean),
    codes: newCodes.readBack,
    off: turnOff.readBack,
    gate: gate.readBack,
    password: async () => false,
    name: async () => false,
    email: async () => false,
    emailCancel: async () => false,
  };
  const readBack = async () => {
    setChecking(true);
    setNothing(false);
    const waiting = (['setup', 'codes', 'off', 'gate'] as const).filter((op) => held[op]);
    // The versions and the holds are taken before the read-backs: a send made meanwhile is neither freed by this
    // answer nor offered to Stop tracking.
    const versions = waiting.map((op) => locks.version(op));
    const v = { setup: locks.version('setup'), codes: locks.version('codes'), off: locks.version('off'), gate: locks.version('gate') };
    const before = { codes: newCodes.heldNow(), setup: start.heldNow(), verify: verify.heldNow(), off: turnOff.heldNow(), gate: gate.heldNow() };
    // One after another: they all read the same status, and a read another one cancelled proves nothing.
    const owns: boolean[] = [];
    for (const op of waiting) owns.push(await readers[op]());
    const r = await status.refetch();
    setChecking(false);
    const unproven = new Set<(typeof waiting)[number]>();
    waiting.forEach((op, i) => {
      if (provenBy(owns[i] ?? false, r)) {
        releaseOp(op, versions[i] ?? -1);
        if (op === 'gate') setGateError(null);
      } else unproven.add(op);
    });
    const left = unproven.size > 0;
    // An inconclusive Check again is the person's refresh: the warning is shown over the changes it read and could not
    // prove (one this read proved and released is not part of it), with the holds they had before the reads and still
    // have. One whose holds were all replaced meanwhile is not named: it waits for a Check again of its own.
    if (left) {
      const kept = <H extends ShownHold>(op: (typeof waiting)[number], rows: readonly H[], now: readonly ShownHold[]): readonly H[] | null => {
        if (!unproven.has(op)) return null;
        const still = rows.filter((r) => now.some((x) => x.hold === r.hold));
        // Empty before and after: only this page's own lock is held, and its version tells one send from the next.
        return still.length === 0 && rows.length + now.length > 0 ? null : still;
      };
      const verifyRows = kept('setup', before.verify, verify.heldNow());
      shown.current = {
        codes: kept('codes', before.codes, newCodes.heldNow()),
        setup: kept('setup', before.setup, start.heldNow()),
        verify: verifyRows !== null && verifyRows.length > 0 ? verifyRows : null,
        off: kept('off', before.off, turnOff.heldNow()),
        gate: kept('gate', before.gate, gate.heldNow()),
        v,
      };
    }
    setUnsure(left);
  };
  // Any of them can stay stuck with the drawer closed: new codes and a set-up start because no read proves them, the others
  // because an unchanged status never says "not applied" (the request may still be running), so a send that never arrived
  // is not settled by any Check again. The warned Stop tracking is the way out for all four.
  // The warning and its Stop tracking follow the same targets: the changes the last inconclusive Check again captured. A
  // hold that arrived after it gets Check again only, until a Check again reads it too.
  const snap = shown.current;
  const codesShown = held.codes && snap?.codes != null;
  const setupShown = held.setup && snap?.setup != null && (!verify.pending || snap.verify !== null);
  const forgettable = codesShown || setupShown || (held.off && snap?.off != null) || (held.gate && snap?.gate != null);
  // With one of these among them Check again cannot confirm it; the others' state shows in the status it reads.
  const noProof = codesShown || (setupShown && !verify.pending);
  // The banner names the change it is about when exactly one is held; with several, or one held by another part of the
  // page, it keeps the kit's own title.
  const heldOps = (['off', 'codes', 'setup', 'gate'] as const).filter((op) => held[op]);
  // A held setup names its step: the last one turns two-step sign-in on, the first only starts the setup.
  const heldKey = (op: (typeof heldOps)[number]) => (op === 'setup' && !verify.pending ? '2fa.held.start' : (`2fa.held.${op}` as const));
  const heldTitle = heldOps.length === 1 && heldOps[0] ? t(heldKey(heldOps[0])) : undefined;
  const banner = (
    <OutcomeBanner
      kind="pending"
      title={heldTitle}
      known={unsure && forgettable ? t('check.unknown') : undefined}
      checkLine={unsure && forgettable ? t(noProof ? 'check.checkLineNoProof' : 'check.checkLine') : undefined}
      stopLine={unsure && forgettable ? t('check.stopLine') : undefined}
      onCheck={() => void readBack()}
      checking={checking}
      // The warned Stop tracking (the kit asks first) over the snapshot the warning was shown for. Each page lock
      // settles only once core stored its free, in the context it was confirmed in, and only the lock version the
      // snapshot took; a refused one keeps its hold and the warning.
      attempt={snap}
      onDismiss={
        unsure && forgettable && snap
          ? () => {
              const at = pressContext();
              // The set-up's last step first, then its start, and only while the confirm still holds (as the set-up drawer).
              const freeSetup = async (): Promise<boolean> => {
                if (snap.setup === null) return true;
                if (snap.verify !== null && !((await verify.dismissRows(snap.verify)) && at.still() && locks.version('setup') === snap.v.setup)) return false;
                return start.dismissRows(snap.setup);
              };
              void Promise.all([
                snap.codes ? newCodes.dismissRows(snap.codes) : true,
                freeSetup(),
                snap.off ? turnOff.dismissRows(snap.off) : true,
                snap.gate ? gate.dismissRows(snap.gate) : true,
              ]).then(([codes, setup, off, gateFreed]) => {
                if (!at.still()) return;
                const freed = { codes, setup, off, gate: gateFreed };
                // Only core held one (a reload, another tab): no page lock to settle, that part is done.
                const settled = (['codes', 'setup', 'off', 'gate'] as const).map(
                  (op) => snap[op] === null || (freed[op] && (releaseOp(op, snap.v[op]) || locks.snapshot().get(op) === undefined)),
                );
                const all = settled.every(Boolean);
                setNothing(!all);
                if (all) setUnsure(false);
              });
            }
          : undefined
      }
    />
  );

  // On the web these are lines of the Security tab: what is no line (a banner) takes the group's whole width between them.
  // data-place names the first thing drawn here; a link to two-step sign-in lands on that row.
  const place = 'two-step';
  const wide = (node: ReactNode, at?: string) => (web ? <div className={m.wide} data-place={at}>{node}</div> : node);
  const heldBanner = pending
    ? wide(
        <>
          {banner}
          <DismissNote show={nothing && unsure && forgettable} />
        </>,
        place,
      )
    : null;
  const rowPlace = pending ? undefined : place;

  // A held change keeps its banner while the status is still being read: its Check again needs no status first.
  if (status.isPending)
    return (
      <>
        {heldBanner}
        {web ? (
          <SettingRow label={t('2fa.title')} data-place={rowPlace}>
            <Spinner />
          </SettingRow>
        ) : (
          <Skeleton variant="rows" rows={3} />
        )}
      </>
    );
  const f = status.error ? null : status.data;

  // A pending change shows its banner whether or not the status can be read (the status row follows it).
  if (f === null || f === undefined) {
    if (web && allUnread)
      return (
        <>
          {heldBanner}
          <SettingRow label={t('2fa.title')} data-place={rowPlace} help={t('2fa.unreadHelp')}>
            <StatusPill tone="neutral">{t('state.unknown')}</StatusPill>
          </SettingRow>
        </>
      );
    return (
      <>
        {heldBanner}
        {/* One failure block (its mark, the words, one Try again), never a setting row with the title as its label. */}
        {wide(
          <OutcomeBanner
            kind="failed"
            title={t('2fa.unreadLine')}
            body={t('2fa.unreadHelp')}
            error={status.error}
            actions={
              <Button size="sm" busy={status.isFetching} onPress={() => void status.refetch()}>
                {t('sum.tryAgain')}
              </Button>
            }
          />,
          rowPlace,
        )}
      </>
    );
  }

  const label = f.enabled ? t('2fa.on') : f.setupUnfinished ? t('2fa.unfinished') : t('2fa.off');
  const statePill = (
    <StatusPill tone={f.enabled ? 'ok' : f.setupUnfinished ? 'warn' : 'neutral'} dot={web || f.enabled}>
      {label}
    </StatusPill>
  );
  const codes = f.enabled && f.codesLeft !== null ? t('2fa.codesLeft', { n: f.codesLeft }) : null;
  // A number is no state: only when few codes are left does it ask for the person.
  const fewCodes = f.codesLeft !== null && f.codesLeft <= 2;
  const statusActions = pending ? undefined : f.enabled ? (
    <>
      {!web && <Button onPress={() => onOpen('codes')}>{t('2fa.newCodes')}</Button>}
      {/* Quiet in the group, where all is well; the drawer it opens asks for the password and carries the red. */}
      <Button {...(web ? { size: 'sm' as const, chip: false } : {})} tone={web ? 'default' : 'danger'} aria-describedby={web ? nameId : undefined} onPress={() => onOpen('off')}>
        {t('2fa.turnOff')}
      </Button>
    </>
  ) : (
    // With no password the first step is Set a password (the Password row): Turn on is not the next thing to press.
    <Button {...(web ? { size: 'sm' as const, chip: false } : {})} variant={web || noPassword ? 'secondary' : 'primary'} aria-describedby={web ? nameId : undefined} onPress={() => onOpen('setup')}>
      {t(f.setupUnfinished ? '2fa.restart' : '2fa.turnOn')}
    </Button>
  );
  // On the web the app and its backup codes are two lines of the group, each with its state and its one action; the
  // terminal keeps both in one compact row.
  const statusRow = web ? (
    <SettingRow
      label={t('2fa.title')}
      labelId={nameId}
      data-place={rowPlace}
      // On, the state is all there is to read. Off, what it does for the person stands there too.
      help={f.enabled ? statePill : <>{statePill} {t(noPassword ? '2fa.leadOffNoPassword' : '2fa.leadOff')}</>}
      info={f.enabled ? t('2fa.leadOn') : undefined}
      // While a change may have gone through its banner takes the actions' place: nothing is offered twice.
      actions={statusActions}
    />
  ) : (
    <SettingRow
      label={t('2fa.title')}
      help={t(f.enabled ? '2fa.leadOn' : noPassword ? '2fa.leadOffNoPassword' : '2fa.leadOff')}
      actions={statusActions}
    >
      <Row gap={2} wrap>
        {statePill}
        {codes && (fewCodes ? <StatusPill tone="accent">{codes}</StatusPill> : <span>{codes}</span>)}
      </Row>
    </SettingRow>
  );
  const codesRow = web && f.enabled ? (
    <SettingRow
      className={row.short}
      label={t('2fa.codes')}
      help={f.codesLeft === null ? undefined : fewCodes ? <StatusPill tone="accent">{t('2fa.left', { n: f.codesLeft })}</StatusPill> : t('2fa.left', { n: f.codesLeft })}
      info={t('2fa.codesHelp')}
      actions={pending ? undefined : <Button size="sm" chip={false} onPress={() => onOpen('codes')}>{t('2fa.newCodes')}</Button>}
    />
  ) : null;
  const gateRow = f.enabled ? (
    <SettingSwitch
      label={t('2fa.gate')}
      help={t('2fa.gateHelp')}
      isSelected={f.gate}
      isDisabled={gate.running || pending || locks.get('gate') !== undefined}
      onChange={(on) => {
        setGateError(null);
        if (!on) {
          onOpen('gate-off');
          return;
        }
        // One send at a time, here or from a page this one replaced: nothing goes while one is out.
        if (gate.running || locks.get('gate') !== undefined) return;
        const ep = locks.sent('gate');
        void gate.run({ enabled: true }).then((r) => {
          // BUSY: the send that is still out is this mount's own, and settles its own lock. READ_BACK_FIRST: an earlier send of
          // the change (an earlier mount, another tab) is still out and has no lock here: it is pending here too (the banner above
          // offers Check again), never a failure and never a press that silently does nothing.
          if (r.outcome === 'not_sent' && r.code === 'BUSY') return;
          if (r.outcome === 'not_sent' && r.code === 'READ_BACK_FIRST') {
            locks.settle('gate', true, ep);
            return;
          }
          // An unknown outcome locks the switch (the banner above offers Check again); it is never shown as failed.
          locks.settle('gate', r.outcome === 'pending', ep);
          if (r.outcome === 'done') void status.refetch();
          else if (r.outcome === 'failed' || r.outcome === 'not_sent') {
            const key = errorKey(refusal(r), 'none');
            // Too many tries says the wait when the answer named one.
            const wait = limitWords(refusal(r));
            setGateError(key !== 'err.tooMany' ? t(key) : wait.key === 'err.tooManyWait' ? t(wait.key, wait.vars) : t(wait.key));
          }
        });
      }}
    />
  ) : null;
  return (
    <>
      {/* Above the row and as wide as the group: the banner never squeezes into the value column. */}
      {heldBanner}
      {statusRow}
      {codesRow}
      {gateRow}
      {f.enabled && gateError && wide(<OutcomeBanner kind="failed" body={gateError} onDismiss={() => setGateError(null)} />)}
    </>
  );
}
