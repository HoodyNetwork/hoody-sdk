// A domain's Transfer tab: moving it to another provider. The transfer lock (on: nobody can move it; off: anyone with
// its transfer code can), and the transfer code itself, shown once (Hoody keeps no copy). Leaving costs nothing.
//
// Unlocking asks first and says a security email goes out; locking never asks. The transfer code needs the account
// password (when the account has one) and, with two-step sign-in on, a code (core's prompt asks for it on OTP_REQUIRED):
// the answer is scrubbed at the boundary and only the kit's SecretField shows it, once, for the screen that asked.
// With Hoody's nameservers, Hoody's DNS stops when the transfer completes: the tab says so, with the way to export.
// The terminal sends no lock change (its money rule refuses "transfer" routes): it says where to change it.
//
// A domain whose code is got on request (transfer_out.method by_request): the lock is on and kept by Hoody (no button),
// and "Request your transfer code" asks Hoody to get the code and email it to the owner's address, with the same proof as
// the code itself. The request's state comes from the domain read, so it shows again after a reload or an answer that
// never came; it can be withdrawn while the API says so (can_cancel).
import {
  Band, Button, CellLines, ConfirmDialog, Drawer, Facts, Form, HeldBand, RowNote, SecretField, SecretInput, SettingGroup, SettingRow, Stack, StatusPill, SubSection, Track, TrackStep,
  formatDate, useDrawerParam, useGo, useStrings, useWipeOn,
} from '@kit';
import type { HeldSecret, Ctx } from '@core';
import { useCallback, useState } from 'react';
import { getAuthCode, invalidate, useMe, useWrite, type LockVars, type TransferCodeCancelVars, type TransferCodeRequestVars } from '../data';
import { links } from '../links';
import { abuseHeld, codeByRequest, requestPending, type Domain, type LockAnswer, type TransferRequest } from '../logic';
import strings from '../strings.en.json';
import { RefusalBand, heldFor, ofDomain, useRefusal, type Refused, type T } from './common';
import { LockElsewhere, lockHere } from './money';

export function TransferTab({ d }: { d: Domain }) {
  const t = useStrings(strings);
  const go = useGo();
  const lock = useWrite<LockVars, LockAnswer | null>('transferLock');
  const [asking, setAsking] = useState(false);
  const [prohibitedUntil, setProhibitedUntil] = useState<string | null>(null);
  const [pickedStep, setPickedStep] = useState<string | null>(null);
  const [codeOpen, openCode, closeCode] = useDrawerParam('code');
  const refusal = useRefusal();
  const held = heldFor(lock as never, ofDomain(d.name));
  // A registered domain, also in its grace period after expiry: it can be unlocked and moved away then too (the API
  // still checks holds, the 60-day lock and the proof).
  const live = d.status === 'active' || d.status === 'expired';
  const locked = d.transferLock;
  const here = lockHere();
  const byRequest = codeByRequest(d);
  const off = !live ? t('transfer.off.status') : held.length > 0 ? t('transfer.off.held') : undefined;
  const prohibitedReason = locked && prohibitedUntil ? t('transfer.prohibitedUntil', { date: formatDate(prohibitedUntil) }) : undefined;
  // While the refusal band says the day, the row's help keeps its usual note (the day is said once).
  const dayShown = refusal.shown?.r.code === 'DOMAIN_TRANSFER_PROHIBITED';
  const setLock = async (on: boolean) => {
    setAsking(false);
    const r = await lock.run({ domain: d.name, lock: on, domainId: d.id });
    // Locked for 60 days after an owner change: the refusal band names the day (with its Details), and Unlock is off.
    const until = r.outcome === 'failed' && r.code === 'DOMAIN_TRANSFER_PROHIBITED' ? r.refusalData?.until?.[0] : undefined;
    if (until) {
      setProhibitedUntil(until);
      return refusal.show({ title: t('transfer.unlockFailed'), r, text: t('transfer.prohibitedUntil', { date: formatDate(until) }) });
    }
    if (r.outcome === 'done') setProhibitedUntil(null);
    refusal.settle(on ? t('transfer.lockFailed') : t('transfer.unlockFailed'), r);
  };
  if (byRequest) return <ByRequestTab d={d} live={live} />;
  const hoodyDns = d.nameservers?.mode === 'hoody';
  const unlockOff = off ?? (prohibitedReason ? t('transfer.prohibitedReason') : undefined);
  return (
    <>
      <SubSection title={t('transfer.lockTitle')} state={{ kind: 'ready' }}>
        {!here ? <LockElsewhere path={`${links.domain(d.name)}?tab=transfer`} /> : null}
        {held.map((h) => (
          <HeldBand
            key={h.hold}
            text={t('held.lock', { name: d.name })}
            readOnly={false}
            onCheck={() => lock.check(h)}
            onDismiss={() => lock.stop(h)}
            overlayId="domains-lock-held-stop"
            inFlight={lock.checking || lock.running}
            attempt={h.hold}
          />
        ))}
        <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
        <SettingGroup>
          <SettingRow
            label={t('ov.lock')}
            help={(dayShown ? undefined : prohibitedReason) ?? t('transfer.lockNote')}
            actions={
              locked === null || !here ? undefined : locked ? (
                <Button variant="secondary" size="sm" icon="lock" busy={lock.running} isDisabled={Boolean(unlockOff)} disabledReason={unlockOff} onPress={() => setAsking(true)}>
                  {t('transfer.unlock')}
                </Button>
              ) : (
                <Button variant="secondary" size="sm" icon="lock" busy={lock.running} isDisabled={Boolean(off)} disabledReason={off} onPress={() => void setLock(true)}>
                  {t('transfer.lock')}
                </Button>
              )
            }
          >
            {locked === null ? t('notYet') : <StatusPill plain dot tone={locked ? 'ok' : 'warn'}>{locked ? t('lock.on') : t('transfer.lockOff')}</StatusPill>}
          </SettingRow>
        </SettingGroup>
      </SubSection>
      {/* A domain no longer the account's (moved away, ended) has nothing to move: no steps, no DNS warning. */}
      {live ? (
      <SubSection
        title={t('transfer.moveTitle')}
        state={{ kind: 'ready' }}
        description={t('transfer.moveNote')}
        actions={{ secondary: [{ id: 'code', label: t('transfer.getCode'), icon: 'key', opens: 'dialog', ...(abuseHeld(d) ? { disabledReason: t('transfer.off.paused') } : {}), onPress: () => openCode('1') }] }}
      >
        <Track label={t('transfer.moveTitle')} open={pickedStep ?? (locked === false ? 'code' : 'unlock')} onOpen={setPickedStep}>
          <TrackStep
            id="unlock"
            state={locked === false ? 'done' : 'now'}
            name={t('transfer.step1')}
            result={locked === false ? t('transfer.step1Done') : undefined}
            why={locked === false ? t('transfer.step1Done') : t('transfer.step1Todo')}
            foot={{
              say: hoodyDns ? t('transfer.dnsStops') : undefined,
              secondary: hoodyDns ? <Button size="sm" variant="secondary" icon="arrow-right" onPress={() => go(`${links.domain(d.name)}?tab=dns`)}>{t('transfer.toDns')}</Button> : undefined,
            }}
          />
          <TrackStep
            id="code"
            state={locked === false ? 'now' : 'later'}
            name={t('transfer.step2')}
            why={t('transfer.step2Text')}
            foot={{
              say: hoodyDns ? t('transfer.dnsStops') : undefined,
              secondary: hoodyDns ? <Button size="sm" variant="secondary" icon="arrow-right" onPress={() => go(`${links.domain(d.name)}?tab=dns`)}>{t('transfer.toDns')}</Button> : undefined,
            }}
          />
          <TrackStep
            id="provider"
            state="later"
            name={t('transfer.step3')}
            why={t('transfer.step3Text')}
          />
        </Track>
      </SubSection>
      ) : null}
      <ConfirmDialog
        overlayId="domains-unlock"
        isOpen={asking}
        onOpenChange={(o) => (o ? undefined : setAsking(false))}
        title={t('transfer.unlockTitle', { name: d.name })}
        body={t('transfer.unlockBody', { name: d.name })}
        confirmLabel={t('transfer.unlock')}
        busy={lock.running}
        onConfirm={() => void setLock(false)}
      />
      {codeOpen && live ? <AuthCodeDrawer d={d} onClose={closeCode} /> : null}
    </>
  );
}

/** The transfer code of one domain: the password (when the account has one), then the code, shown once. */
function AuthCodeDrawer({ d, onClose }: { d: Domain; onClose: () => void }) {
  const t = useStrings(strings);
  const me = useMe();
  const ask = me.data?.hasPassword !== false;
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState<{ held: HeldSecret; ctx: Ctx } | null>(null);
  const [refused, setRefused] = useState<Refused | null>(null);
  const [lost, setLost] = useState(false);
  const wipe = useCallback(() => setPassword(''), []);
  useWipeOn(wipe);
  const press = async () => {
    if (busy) return;
    setBusy(true);
    setRefused(null);
    setLost(false);
    try {
      const r = await getAuthCode(d.name, ask ? password : '');
      setPassword('');
      if (r.outcome === 'done' && r.held) return setShown({ held: r.held, ctx: r.ctx });
      if (r.cancelled) return;
      // The answer was lost: a code may have been released (it counts toward the day's three); asking again is safe.
      if (r.outcome === 'pending') return setLost(true);
      // This domain's code is got on request: the domain is read again, so the tab offers the request.
      if (r.code === 'DOMAIN_ACTION_NOT_OFFERED') void invalidate(['domain']);
      setRefused({
        title: t('code.failed'),
        r: { outcome: r.outcome, ...(r.code ? { code: r.code } : {}), ...(r.status !== undefined ? { status: r.status } : {}), ...(r.retryAfter !== undefined ? { retryAfter: r.retryAfter } : {}), ...(r.traceId ? { traceId: r.traceId } : {}) },
        ...(r.code && CODE_TEXT[r.code] ? { text: t(CODE_TEXT[r.code] as never) } : {}),
      });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Drawer
      resizeKey="domains-code"
      overlayId="domains-code"
      size="sm"
      height="fit"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={t('code.title', { name: d.name })}
      subtitle={shown ? t('code.subtitle', { name: d.name }) : t('code.subtitleAsk', { name: d.name })}
      busy={busy}
      // Once the code shows, Done is the one way out (it drops the code); there is nothing to cancel.
      cancel={shown ? false : undefined}
      primary={
        shown ? (
          <Button variant="primary" onPress={onClose}>{t('code.done')}</Button>
        ) : (
          <Button variant="primary" busy={busy} icon="key" onPress={() => void press()}>{t('code.show')}</Button>
        )
      }
    >
      <Form layout="bare" busy={busy} onSubmit={() => void press()}>
        <Stack gap={4}>
          <RefusalBand refused={refused} onDismiss={() => setRefused(null)} />
          {lost ? (
            <Band tone="warn" icon="warn" onDismiss={() => setLost(false)} /* noDetails: an answer that never came */>{t('code.lost')}</Band>
          ) : null}
          {shown ? (
            <SecretField label={t('code.label')} held={shown.held} ctx={shown.ctx} description={t('code.once')} onWipe={() => setShown(null)} />
          ) : ask ? (
            <SecretInput
              kind="current-password"
              label={t('code.password')}
              description={me.data?.hasPassword === true ? undefined : t('code.passwordMaybe')}
              reveal={false}
              value={password}
              onChange={setPassword}
            />
          ) : null}
        </Stack>
      </Form>
    </Drawer>
  );
}

/** Where an open request stands, in one sentence (the dates and the masked owner address from the read). */
export function requestLine(t: T, r: TransferRequest): string {
  const to = r.maskedRecipient;
  // Over without the code: a short line, never the reason the server keeps for it.
  if (r.status === 'refused') return t('request.refusedLine');
  // Sent while a hold keeps the domain locked: the code works once the hold is resolved and the domain unlocked (never
  // "shortly").
  if (r.status === 'sent' && r.codeWorksAfterUnlock && r.unlockBlocked) return to ? t('request.sentUnlockBlocked', { email: to }) : t('request.sentUnlockBlockedPlain');
  if (r.status === 'sent' && r.codeWorksAfterUnlock) return to ? t('request.sentAfterUnlock', { email: to }) : t('request.sentAfterUnlockPlain');
  if (r.status === 'sent' || r.status === 'completed') {
    if (r.sentAt) return t('request.sentOn', { date: formatDate(r.sentAt) });
    return to ? t('request.sent', { email: to }) : t('request.sentPlain');
  }
  const on = r.requestedAt ? formatDate(r.requestedAt) : null;
  const by = r.dueAt ? formatDate(r.dueAt) : null;
  return on && by && to ? t('request.requested', { date: on, email: to, due: by }) : t('request.requestedPlain');
}

/** The lock of a domain whose lock Hoody keeps, in words: unlocked for a transfer once its code was sent with the domain
 *  unlocked, else managed by Hoody (the read reports no lock state for it). */
export function managedLockWords(t: T, d: Pick<Domain, 'transferOut'>): string {
  return unlockedNow(d.transferOut?.request) ? t('lock.unlockedForTransfer') : t('lock.managed');
}
/** The domain is unlocked for a request now: Hoody unlocked it (the code then works at once), whether or not the code has
 *  been sent yet. The unlock and the code's delivery are separate steps, done in either order. */
export const unlockedNow = (r: TransferRequest | null | undefined): boolean =>
  !!r && (r.status === 'requested' || r.status === 'in_progress' || r.status === 'sent') && !r.codeWorksAfterUnlock;

/** The Transfer tab of a domain whose code Hoody gets for the owner: the lock (kept by Hoody), and the request. */
function ByRequestTab({ d, live }: { d: Domain; live: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  const [codeOpen, openCode, closeCode] = useDrawerParam('code');
  const [pickedStep, setPickedStep] = useState<string | null>(null);
  const ask = useWrite<TransferCodeRequestVars, TransferRequest | null>('transferCodeRequest');
  const cancel = useWrite<TransferCodeCancelVars>('transferCodeCancel');
  const refusal = useRefusal();
  const here = lockHere();
  const mine = ofDomain(d.name);
  const heldAsk = heldFor(ask as never, mine);
  const heldCancel = heldFor(cancel as never, mine);
  const r = d.transferOut?.request ?? null;
  // Being worked on (the one open request): its line, and Cancel while offered. Anything else (the code sent, refused,
  // completed) is the last request: its line, and a new request can be asked.
  const pending = requestPending(r);
  const last = r !== null && !pending ? r : null;
  const unlocked = unlockedNow(r);
  const waits = heldAsk.length > 0 || heldCancel.length > 0;
  const off = !live ? t('transfer.off.status') : abuseHeld(d) ? t('transfer.off.paused') : waits ? t('transfer.off.held') : undefined;
  const doCancel = async () => {
    if (!r) return;
    const a = await cancel.run({ domain: d.name, request: r.id, domainId: d.id });
    // No open request any more (withdrawn elsewhere): nothing to say, the domain is read again.
    if (a.outcome === 'failed' && !a.cancelled && a.code === 'DOMAIN_NOT_FOUND') return void invalidate(['domain']);
    // Another request is open now than the one this page showed: nothing was cancelled; the latest is read and shown.
    if (a.outcome === 'failed' && !a.cancelled && a.code === 'DOMAIN_OPERATION_IN_PROGRESS' && a.refusalData?.reason?.[0] === 'request_changed') {
      void invalidate(['domain']);
      return refusal.show({ title: t('request.cancelFailed'), r: a, text: t('request.cancelChanged') });
    }
    // Too late here (support can help): the code is being sent (request_state), or the domain was unlocked for it.
    if (a.outcome === 'failed' && !a.cancelled && a.code === 'DOMAIN_OPERATION_IN_PROGRESS') {
      void invalidate(['domain']);
      return refusal.show({ title: t('request.cancelFailed'), r: a, text: a.refusalData?.reason?.[0] === 'request_state' ? t('request.cancelSending') : t('request.cancelLate') });
    }
    refusal.settle(t('request.cancelFailed'), a);
  };
  // One action: request the code (also again after one whose code was sent), or withdraw the open one while the API offers
  // it (can_cancel).
  const action = !live || !here ? undefined
    : !pending ? { secondary: [{ id: 'request', label: t('request.action'), icon: 'key' as const, opens: 'dialog' as const, ...(off ? { disabledReason: off } : {}), onPress: () => openCode('request') }] as const }
      : r?.canCancel ? { secondary: [{ id: 'cancel', label: t('request.cancel'), icon: 'x' as const, busy: cancel.running, ...(waits ? { disabledReason: t('transfer.off.held') } : {}), onPress: () => void doCancel() }] as const }
        : undefined;
  const hoodyDns = d.nameservers?.mode === 'hoody';
  return (
    <>
      <SubSection title={t('transfer.lockTitle')} state={{ kind: 'ready' }}>
        <SettingGroup>
          <SettingRow label={t('ov.lock')} help={unlocked ? t('transfer.lockNoteUnlocked') : t('transfer.lockNoteManaged')}>
            {live ? <StatusPill plain dot tone={unlocked ? 'warn' : 'ok'}>{managedLockWords(t, d)}</StatusPill> : t('notYet')}
          </SettingRow>
        </SettingGroup>
      </SubSection>
      <SubSection title={t('transfer.moveTitle')} state={{ kind: 'ready' }} description={t('transfer.moveNote')} actions={action}>
        {!here && live ? <LockElsewhere what="code" path={`${links.domain(d.name)}?tab=transfer`} /> : null}
        {heldAsk.map((h) => (
          <HeldBand
            key={h.hold}
            text={t('held.codeRequest', { name: d.name })}
            readOnly={false}
            onCheck={() => ask.check(h)}
            onDismiss={() => ask.stop(h)}
            overlayId="domains-code-request-held-stop"
            inFlight={ask.checking || ask.running}
            attempt={h.hold}
          />
        ))}
        {heldCancel.map((h) => (
          <HeldBand
            key={h.hold}
            text={t('held.codeCancel', { name: d.name })}
            readOnly={false}
            onCheck={() => cancel.check(h)}
            onDismiss={() => cancel.stop(h)}
            overlayId="domains-code-cancel-held-stop"
            inFlight={cancel.checking || cancel.running}
            attempt={h.hold}
          />
        ))}
        <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
        {/* Request status right under the heading (open request, or what happened to the last one). */}
        {pending && r ? (
          <Facts
            layout="spec"
            label={t('request.status')}
            items={[
              {
                label: t('request.status'),
                value: unlocked && !r.canCancel ? (
                  <CellLines>
                    {requestLine(t, r)}
                    <RowNote>{t('request.noCancelUnlocked')}</RowNote>
                  </CellLines>
                ) : (
                  requestLine(t, r)
                ),
              },
            ]}
          />
        ) : last ? (
          <Facts
            layout="spec"
            label={t('request.lastStatus')}
            items={[{ label: t('request.lastStatus'), value: requestLine(t, last) }]}
          />
        ) : null}
        {/* A domain no longer the account's (moved away, ended): only what happened to its last request. */}
        {live ? (
          <Track label={t('transfer.moveTitle')} open={pickedStep ?? (pending ? 'code' : last?.status === 'sent' ? 'provider' : 'ask')} onOpen={setPickedStep}>
            <TrackStep
              id="ask"
              state={pending || last?.status === 'sent' ? 'done' : 'now'}
              name={t('request.step1')}
              result={pending ? t('request.step1Done') : last?.status === 'sent' ? t('request.step1Sent') : undefined}
              why={pending ? t('request.step1Done') : last?.status === 'sent' ? t('request.step1Sent') : t('request.step1Todo')}
              foot={{
                say: hoodyDns ? t('transfer.dnsStops') : undefined,
                secondary: hoodyDns ? <Button size="sm" variant="secondary" icon="arrow-right" onPress={() => go(`${links.domain(d.name)}?tab=dns`)}>{t('transfer.toDns')}</Button> : undefined,
              }}
            />
            <TrackStep
              id="code"
              state={last?.status === 'sent' ? 'done' : pending ? 'now' : 'later'}
              name={t('request.step2')}
              result={last?.status === 'sent' ? t('request.step2Sent') : undefined}
              why={t('request.step2Text')}
              foot={{
                say: hoodyDns ? t('transfer.dnsStops') : undefined,
                secondary: hoodyDns ? <Button size="sm" variant="secondary" icon="arrow-right" onPress={() => go(`${links.domain(d.name)}?tab=dns`)}>{t('transfer.toDns')}</Button> : undefined,
              }}
            />
            <TrackStep
              id="provider"
              state={last?.status === 'sent' ? 'now' : 'later'}
              name={t('transfer.step3')}
              why={t('transfer.step3Text')}
              foot={{
                say: hoodyDns ? t('transfer.dnsStops') : undefined,
                secondary: hoodyDns ? <Button size="sm" variant="secondary" icon="arrow-right" onPress={() => go(`${links.domain(d.name)}?tab=dns`)}>{t('transfer.toDns')}</Button> : undefined,
              }}
            />
          </Track>
        ) : null}
      </SubSection>
      {codeOpen === 'request' && live && here && !pending ? <RequestCodeDrawer d={d} prior={last?.id ?? null} write={ask} onClose={closeCode} /> : null}
    </>
  );
}

/** Ask Hoody for the transfer code: the password (when the account has one); the two-factor code is asked by core's
 *  prompt. The request shows on the tab once made (or once a read shows it, after an answer that never came). */
function RequestCodeDrawer({ d, prior, write, onClose }: {
  d: Domain; prior: string | null; write: ReturnType<typeof useWrite<TransferCodeRequestVars, TransferRequest | null>>; onClose: () => void;
}) {
  const t = useStrings(strings);
  const me = useMe();
  const ask = me.data?.hasPassword !== false;
  const [password, setPassword] = useState('');
  const refusal = useRefusal();
  const wipe = useCallback(() => setPassword(''), []);
  useWipeOn(wipe);
  const press = async () => {
    if (write.running) return;
    const r = await write.run({ domain: d.name, password: ask ? password : '', prior, domainId: d.id });
    setPassword('');
    if (r.outcome === 'done' || r.outcome === 'pending') return onClose();
    if (r.cancelled) return;
    // Locked for 60 days after an owner change: the refusal names the day.
    const until = r.outcome === 'failed' && r.code === 'DOMAIN_TRANSFER_PROHIBITED' ? r.refusalData?.until?.[0] : undefined;
    if (until) return refusal.show({ title: t('request.failed'), r, text: t('transfer.prohibitedUntil', { date: formatDate(until) }) });
    // This domain's code is shown here after all (the page read it as by request before): read it again, the tab then
    // offers the code itself; the shared sentence says it isn't offered.
    if (r.outcome === 'failed' && r.code === 'DOMAIN_ACTION_NOT_OFFERED') {
      void invalidate(['domain']);
      return refusal.settle(t('request.failed'), r);
    }
    const key = r.code ? CODE_TEXT[r.code] : undefined;
    if (r.outcome === 'failed' && key) return refusal.show({ title: t('request.failed'), r, text: t(key as never) });
    refusal.settle(t('request.failed'), r);
  };
  return (
    <Drawer
      resizeKey="domains-code-request"
      overlayId="domains-code-request"
      size="sm"
      height="fit"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={t('request.title', { name: d.name })}
      subtitle={t('request.body')}
      busy={write.running}
      primary={<Button variant="primary" busy={write.running} icon="key" onPress={() => void press()}>{t('request.send')}</Button>}
    >
      <Form layout="bare" busy={write.running} onSubmit={() => void press()}>
        <Stack gap={4}>
          <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
          {ask ? (
            <SecretInput
              kind="current-password"
              label={t('code.password')}
              description={me.data?.hasPassword === true ? undefined : t('code.passwordMaybe')}
              reveal={false}
              value={password}
              onChange={setPassword}
            />
          ) : null}
        </Stack>
      </Form>
    </Drawer>
  );
}

/** The page's own sentences for the transfer code's refusals (the shared ones speak of other changes). */
const CODE_TEXT: Readonly<Record<string, string>> = {
  CURRENT_PASSWORD_INCORRECT: 'code.refusal.password',
  DOMAIN_TWO_FACTOR_REQUIRED: 'code.refusal.factor',
  DOMAIN_TRANSFER_PROHIBITED: 'refusal.DOMAIN_TRANSFER_PROHIBITED',
  DOMAIN_LIMIT_REACHED: 'code.refusal.limit',
  DOMAIN_HOLD_ACTIVE: 'code.refusal.hold',
  ACCOUNT_CHANGED: 'code.refusal.changed',
  // The code of this domain is got on request (the page read it as shown here before): the tab has the request.
  DOMAIN_ACTION_NOT_OFFERED: 'code.refusal.byRequest',
};

