// Two-step sign-in as setting rows: its state and action, the backup codes left, then the "ask for a code when API keys
// change" switch. On the web they are lines of the Security card (view.tsx puts them in the card's SettingGroup). An
// unreadable status is one failure block with one Try again; it never guesses "off". A change whose outcome is unknown replaces the actions with a banner above the row that names the change and offers
// Check again, until the status is read back. An account with no password is told to set one first: turning two-step
// sign-in on asks for it.
import { Button, OutcomeBanner, Row, SettingRow, SettingSwitch, Skeleton, Spinner, StatusPill, useStrings } from '@kit';
import { hostEnv } from '@core';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { pressContext, provenBy, type ShownHold, useNewCodes, useProfile, useSetGate, useStartSetup, useTurnOff, useTwoFactor, useVerifySetup } from '../data';
import { errorKey, limitWords, refusal } from '../logic';
import strings from '../strings.en.json';
import { type OpName, locks, releaseOp, useAnyPending, useOpLock } from './locks';
import m from './Mono.module.css';

export interface TwoFactorSectionProps {
  onOpen: (sheet: 'setup' | 'codes' | 'off' | 'gate-off') => void;
}

/** Two-step sign-in status, backup code count, and API-key code gate rows. */
export function TwoFactorSection({ onOpen }: TwoFactorSectionProps) {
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
  const startOnly = held.setup && !verify.pending;
  const [checking, setChecking] = useState(false);
  // A check that could not tell: the person may then forget a change no read can prove (new codes, a set-up start).
  const [unsure, setUnsure] = useState(false);
  const [gateError, setGateError] = useState<string | null>(null);
  // What the warning was shown over, taken when a Check again could not tell: which changes it named and each one's
  // holds. Start over frees exactly those; a change that became pending after it (another tab, the drawer) is not named
  // here, so it stays held, and a send that replaced a shown hold is not freed either.
  // The page-lock versions are taken with them: Start over settles only the page lock the warning was shown over, never
  // one a newer send of the same change put in its place.
  const shown = useRef<{ codes: readonly ShownHold[] | null; setup: readonly ShownHold[] | null; vc: number; vs: number } | null>(null);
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
    const waiting = (['setup', 'codes', 'off', 'gate'] as const).filter((op) => held[op]);
    // The versions are read before the read-backs: a send made meanwhile is not freed by this answer.
    const versions = waiting.map((op) => locks.version(op));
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
    // prove (one this read proved and released is not part of it) and the holds they hold now.
    if (left)
      shown.current = {
        codes: unproven.has('codes') ? newCodes.heldNow() : null,
        setup: unproven.has('setup') && !verify.pending ? start.heldNow() : null,
        vc: locks.version('codes'),
        vs: locks.version('setup'),
      };
    setUnsure(left);
  };
  // Only a change with no proves can be stuck for good with the drawer closed: this is its way out (a warned Stop tracking).
  // The warning and its Stop tracking follow the same targets: the changes the last inconclusive Check again captured. A
  // hold that arrived after it gets Check again only, until a Check again reads it too.
  const snap = shown.current;
  const forgettable = (held.codes && snap?.codes != null) || (startOnly && snap?.setup != null);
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
      checkLine={unsure && forgettable ? t('check.checkLineNoProof') : undefined}
      stopLine={unsure && forgettable ? t('check.stopLine') : undefined}
      onCheck={() => void readBack()}
      checking={checking}
      // The warned Stop tracking (the kit asks first) over the snapshot the warning was shown for. Each page lock
      // settles only once core stored its free, in the context it was confirmed in, and only the lock version the
      // snapshot took; a refused one keeps its hold and the warning.
      attempt={snap}
      onDismiss={
        unsure && forgettable
          ? () => {
              const codes = snap?.codes != null, setup = snap?.setup != null;
              const at = pressContext(), vc = snap?.vc ?? -1, vs = snap?.vs ?? -1;
              void Promise.all([snap?.codes ? newCodes.dismissRows(snap.codes) : true, snap?.setup ? start.dismissRows(snap.setup) : true]).then(([c, s]) => {
                if (!at.still()) return;
                // Only core held one (a reload, another tab): no page lock to settle, that part is done.
                const rc = codes && c ? releaseOp('codes', vc) || locks.snapshot().get('codes') === undefined : !codes;
                const rs = setup && s ? releaseOp('setup', vs) || locks.snapshot().get('setup') === undefined : !setup;
                if (rc && rs) setUnsure(false);
              });
            }
          : undefined
      }
    />
  );

  // On the web these are lines of the Security card: what is no line (a banner) takes the card's whole width between them.
  // data-place names the first thing drawn here; a link to two-step sign-in opens the card (SettingsPage `also`).
  const place = 'two-step';
  const wide = (node: ReactNode, at?: string) => (web ? <div className={m.wide} data-place={at}>{node}</div> : node);
  const heldBanner = pending ? wide(banner, place) : null;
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
  const codeTone = f.codesLeft !== null && f.codesLeft <= 2 ? 'warn' : 'neutral';
  const statusActions = pending ? undefined : f.enabled ? (
    <>
      {!web && <Button onPress={() => onOpen('codes')}>{t('2fa.newCodes')}</Button>}
      <Button tone="danger" aria-describedby={web ? nameId : undefined} onPress={() => onOpen('off')}>
        {t('2fa.turnOff')}
      </Button>
    </>
  ) : (
    // With no password the first step is Set a password (the Password row): Turn on is not the next thing to press.
    <Button variant={noPassword ? 'secondary' : 'primary'} aria-describedby={web ? nameId : undefined} onPress={() => onOpen('setup')}>
      {t(f.setupUnfinished ? '2fa.restart' : '2fa.turnOn')}
    </Button>
  );
  // On the web the app and its backup codes are two lines of the card, each with its state and its one action; the
  // terminal keeps both in one compact row.
  const statusRow = web ? (
    <SettingRow
      label={t('2fa.title')}
      labelId={nameId}
      data-place={rowPlace}
      help={t(f.enabled ? '2fa.leadOn' : noPassword ? '2fa.leadOffNoPassword' : '2fa.leadOff')}
      // While a change may have gone through its banner takes the actions' place: nothing is offered twice.
      actions={statusActions}
    >
      {statePill}
    </SettingRow>
  ) : (
    <SettingRow
      label={t('2fa.title')}
      help={t(f.enabled ? '2fa.leadOn' : noPassword ? '2fa.leadOffNoPassword' : '2fa.leadOff')}
      actions={statusActions}
    >
      <Row gap={2} wrap>
        {statePill}
        {codes && <StatusPill tone={codeTone}>{codes}</StatusPill>}
      </Row>
    </SettingRow>
  );
  const codesRow = web && f.enabled ? (
    <SettingRow
      label={t('2fa.codes')}
      help={t('2fa.codesHelp')}
      actions={pending ? undefined : <Button onPress={() => onOpen('codes')}>{t('2fa.newCodes')}</Button>}
    >
      {f.codesLeft === null ? null : <StatusPill tone={codeTone}>{t('2fa.left', { n: f.codesLeft })}</StatusPill>}
    </SettingRow>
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
      {/* Above the row and as wide as the card: the banner never squeezes into the value column. */}
      {heldBanner}
      {statusRow}
      {codesRow}
      {gateRow}
      {f.enabled && gateError && wide(<OutcomeBanner kind="failed" body={gateError} onDismiss={() => setGateError(null)} />)}
    </>
  );
}
