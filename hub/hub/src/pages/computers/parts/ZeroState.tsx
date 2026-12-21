import { FreePlanAvailability, ErrorState } from '@kit';
import { policyChanged, redeemedWithoutServer } from '@core';
import { availabilityLinks } from '../../billing/links';
// An account with no computer: what it can do next depends on why (a create of this browser still under way,
// nothing here yet, unknown, invite needed, on the list for a free server, free servers full, free tier already used,
// its free server on hold, under review or waiting on a recent email change (Home holds what each can do),
// or its server expired). On the list nothing is to be done: a free server comes by itself and an email says so, so
// the state offers only the Guide and, where this session may buy, the paid plans (never a claim). The web offers no
// check-again there either: a return to the page reads the setup again by itself. A terminal hears no return, so
// there (ZeroBits.term.tsx) the list and the free-server check states offer Check again: it only reads the setup again,
// never a claim. A state the person waits out where Home's web panel offers to read again (no room on the free servers,
// on hold, under review, an email change) offers it here too, in both.
// Each state says what it is with its mark (the icon: a refusal or an end, a hold or a loss, a pass, a login's limit)
// and has one main action. "Being prepared" shows only with positive evidence (useZeroState).
// A paid plan bought and still being set up says so, and that the first computer can be made once it is ready; it has
// nothing to press (it moves on to Get a computer by itself), and never names a free server.
// When the state moves on by itself (a read again after the browser check, the free server added), the computer list is
// read again too, so a computer that came is shown.
import { Band, Button, ConfirmDialog, EmptyState, NotifyHint, OutcomeBanner, SecretInput, formatDateTime, useGo, useStrings, type IconName } from '@kit';
import { reinstalledOffers, useRealms } from '@core';
import { useEffect, useRef, useState } from 'react';
import { useCreate, useRedeem, useZeroState, type ZeroKind } from '../data';
import { links } from '../links';
import { useOut } from './useOut';
import strings from '../strings.en.json';
import { useRunner } from './runner';
import { CheckHandoff, HomeWay, InviteCard, Reread, ZeroLoading } from './ZeroBits';
import s from './parts.module.css';

/** onCreate: opens the Create drawer (absent when this session may not create). onImport: opens the picker of a
 *  computer from another realm (absent when this session may not change a computer's realms). realmCount: the realms
 *  this login sees (the import offer needs several). */
const CHECK: readonly ZeroKind[] = ['checkWaiting', 'checkRequired', 'checkAhead', 'checkPhone', 'checkPassed', 'checkReview', 'checkRefused'];
/** The states Home holds the next step of: Go to Home. */
const HOME: readonly ZeroKind[] = ['review', 'reviewDenied', 'held', 'heldClaim', 'emailChange', ...CHECK];
/** Home is the main way: the check is the next step, or a claim waits there. */
const HOME_MAIN: readonly ZeroKind[] = ['heldClaim', 'checkRequired', 'checkAhead', 'checkPhone'];
/** Waited out, with a read again in both (as Home's web panel): no room on the free servers, on hold, an email change. */
const AGAIN: readonly ZeroKind[] = ['capacity', 'held', 'emailChange'];
/** Ending away from the page (the list, the free-server check): a read again only where no return to it is heard. */
const AWAY: readonly ZeroKind[] = ['waiting', 'checkWaiting', 'checkRequired', 'checkAhead', 'checkPhone', 'checkPassed', 'checkReview'];
/** The mark of each state that is more than "nothing here yet": an end or a refusal, a hold or a loss, a pass. */
const MARK: Partial<Record<ZeroKind, IconName>> = {
  expired: 'error', checkRefused: 'error', reviewDenied: 'error',
  held: 'warn', reinstalled: 'warn', emailChange: 'warn',
  checkPassed: 'check-circle',
};

export function ZeroState({ onDone, onCreate, onImport, realmCount }: { onDone: () => void; onCreate?: () => void; onImport?: () => void; realmCount: number }) {
  const t = useStrings(strings);
  const zero = useZeroState();
  const pinned = useRealms().pinned;
  const redeem = useRunner(useRedeem(), { lock: 'invite.redeem', change: 'redeem', vars: () => ({ code: '' }) });
  const create = useCreate();
  const [code, setCode] = useState('');
  const [redeemed, setRedeemed] = useState(false);
  const receipt = redeemed && <Band tone="neutral">{t('zero.redeemed')}</Band>;
  // The unclaimed holds the person was asked about (null: no question open). Only those are freed.
  const [asked, setAsked] = useState<typeof zero.unclaimed | null>(null);
  const out = useOut();
  const go = useGo();
  const kind = zero.kind;
  const offers = reinstalledOffers(zero.room);
  // A lost redeem cannot be checked: no read the API gives ties an unlocked account to this code (data.ts redeem).
  // Its band (HeldRedeem) is the page's, above every layout; while it is held the code field is not offered. The
  // outcome banner of this press re-reads the setup for display.
  const checkRedeem = async () => {
    await redeem.check().catch(() => false);
  };
  // Check again: the setup and the computer list read again (a computer may have come). Never a claim or a send.
  const again = () => { void zero.refetch(); onDone(); };
  // A state that ends away from the page moved on (read again on a return, a timer or Check again): the list is read
  // again too, so a free server's computer shows once it is there.
  const done = useRef(onDone);
  done.current = onDone;
  const was = useRef(kind);
  useEffect(() => {
    const before = was.current;
    was.current = kind;
    if (before !== undefined && kind !== undefined && before !== kind && (AWAY.includes(before) || AGAIN.includes(before) || HOME.includes(before))) done.current();
  }, [kind]);

  if (kind === 'unavailable' || kind === 'replacing' || kind === 'paidReserved' || kind === 'owned') {
    return <>{receipt}<FreePlanAvailability mode={zero.preparing ? 'preparing' : kind === 'owned' && zero.room === 'none' ? 'full' : kind} destinations={availabilityLinks} onRefresh={again} /></>;
  }
  if (!kind) return <ZeroLoading />;
  if (kind === 'provisioning') {
    return (
      <div className={s.stack}>
        {/* A held create (outcome unknown) never updates by itself: its check and Dismiss live in the Create drawer's
            Held band. Never shown as failed. */}
        <EmptyState
          icon="computer"
          title={t('zero.provisioning.title')}
          /* A login that may not create cannot open the drawer that checks it: say who can, and where. */
          body={t(!zero.held ? 'zero.provisioning.body' : onCreate ? 'zero.provisioning.heldBody' : 'zero.provisioning.heldNoCreate')}
          action={zero.held && onCreate ? <Button variant="secondary" onPress={onCreate}>{t('zero.provisioning.check')}</Button> : undefined}
        />
        <NotifyHint kind="computer" />
      </div>
    );
  }
  if (kind === 'unknown') {
    // A held create that records no sender (an older build's, converted on load) can be neither checked nor shown
    // in the Create drawer: its one way out is the person's warned Dismiss, which frees only the holds
    // shown when it was asked (core dismissHeld refuses a hold that moved or another account's). Never "failed".
    const old = zero.unclaimed;
    // The setup read itself failed: the read's error, with its Details, and a read again.
    if (zero.error && old.length === 0) {
      return <>
        {receipt}
        <ErrorState title={t('zero.unknown.title')} error={zero.error} onRetry={again} retrying={zero.isFetching} />
        <FreePlanAvailability compact mode="unknown" destinations={availabilityLinks} />
      </>;
    }
    return (
      <div className={s.stack}>
        <EmptyState
          icon="computer"
          title={t('zero.unknown.title')}
          body={t(old.length > 0 ? 'zero.unknown.oldBody' : 'zero.unknown.body')}
          action={
            <>
              <Button variant="secondary" busy={zero.isFetching} onPress={again}>{t('zero.retry')}</Button>
              {old.length > 0 ? <Button variant="ghost" onPress={() => setAsked(old)}>{t('zero.unknown.dismiss')}</Button> : null}
            </>
          }
        />
        <ConfirmDialog overlayId="computers-zero-state-held-dismiss"
          isOpen={asked !== null}
          onOpenChange={(open) => !open && setAsked(null)}
          title={t('held.dismissTitle')}
          body={<p>{t('held.dismissBody')}</p>}
          confirmIcon="x"
          confirmLabel={t('held.dismissGo')}
          onConfirm={() => {
            const shown = asked ?? [];
            setAsked(null);
            void Promise.all(shown.map((row) => create.dismissHeld(row))).finally(onDone);
          }}
        />
      </div>
    );
  }
  if (kind === 'empty') {
    // Only as a fact (the account has a computer this realm does not hold, this login sees a realm and is not pinned
    // to one): the words point at the realm menu, and the import action adds one of those computers to this realm.
    // One realm is enough: a computer in no realm (a new account's first one) is outside it too.
    // A page never switches the realm.
    const elsewhere = zero.accountComputers === true && realmCount >= 1 && pinned === null;
    return (
      <div className={s.stack}>
        <EmptyState
          // A login that may not get computers: its one hint is the login that can.
          icon={onCreate ? 'computer' : 'info'}
          title={t('zero.empty.title')}
          body={elsewhere ? t('zero.empty.bodyElsewhere') : onCreate ? t('zero.empty.body') : t('zero.empty.bodyNoCreate')}
          // Not the first computer when the account has one in another realm.
          action={onCreate ? <Button variant="primary" icon="plus" onPress={onCreate}>{t(elsewhere ? 'action.get' : 'zero.empty.create')}</Button> : undefined}
          secondary={elsewhere && onImport ? <Button variant="secondary" onPress={onImport}>{t('zero.empty.import')}</Button> : undefined}
        />
      </div>
    );
  }

  const home = HOME.includes(kind) && out.has.home ? () => out.home() : undefined;
  const reread = AWAY.includes(kind) ? <Reread key="reread" onPress={again} busy={zero.isFetching} /> : null;
  const check = AGAIN.includes(kind) ? <Button key="again" variant="secondary" icon="reload" busy={zero.isFetching} onPress={again}>{t('zero.retry')}</Button> : null;
  // A refusal of the check, a review: questions go to Support.
  const support = (kind === 'checkRefused' || kind === 'review') && out.has.support ? <Button key="support" variant="secondary" onPress={() => out.support()}>{t('zero.support')}</Button> : null;
  // The reinstalled server's room could not be read: said, with a read again; Rent stays (core reinstalledOffers), so
  // the account is never stuck.
  const roomUnknown = kind === 'reinstalled' && zero.room === null;
  const body = kind === 'invite' ? t('zero.invite.optional') : kind === 'waiting' ? <>{t('zero.waiting.body')} {t('zero.waiting.email')}</>
    // No server left to make a computer on: the new one comes from a rented server.
    : kind === 'reinstalled' && zero.room === 'none' ? t('zero.reinstalled.bodyRent')
    // Room unknown (the server list could not be read): no Create is offered, so the body promises none; the band says why.
    : roomUnknown ? t('zero.reinstalled.bodyUnknown')
    : t(`zero.${kind}.body`);
  // Beside the main action: a new computer when reinstalled (Create when there is a server or slice to create on, Rent
  // unless one is known to have room: core reinstalledOffers, so an account with no server is never stuck), the paid
  // plans on the list, a rented server when the review was declined, Support, and a read again.
  const plans = kind === 'waiting' && out.has.buy ? <Button key="plans" variant="secondary" onPress={() => out.plans()}>{t('zero.waiting.plans')}</Button> : null;
  const getOne = kind === 'reinstalled' && offers.create && onCreate ? <Button key="create" variant="secondary" icon="plus" onPress={onCreate}>{t('action.get')}</Button> : null;
  const rent = (kind === 'reinstalled' && offers.rent || kind === 'reviewDenied') && out.has.market ? <Button key="rent" variant="secondary" onPress={() => out.market()}>{t('zero.capacity.rent')}</Button> : null;
  const besides = [plans, getOne, rent, support, check, reread].some((x) => x !== null);
  return (
    <div className={s.stack}>
      <EmptyState
        icon={MARK[kind] ?? 'computer'}
        title={t(`zero.${kind}.title`)}
        // On the list for a free server: the email line follows the body.
        body={body}
        // On hold: when it ends, when the server says.
        // A plan being set up: the page reads it again by itself (core useSetupState and the placement read), so
        // nothing is to be pressed.
        hint={kind === 'held' && zero.releaseAt ? t('zero.held.until', { time: formatDateTime(zero.releaseAt) }) : kind === 'paidSetup' ? t('zero.paidSetup.hint') : undefined}
        // The invite card below is the one card: the empty state above it is the plain small look, never a second card
        // stacked over it.
        {...(kind === 'invite' ? { size: 'sm' as const } : {})}
        action={
          // On the list for a free server: the Guide while it comes (never a claim).
          kind === 'waiting' ? (
            out.has.guide ? <Button variant="primary" icon="guide" onPress={() => out.guide()}>{t('zero.waiting.guide')}</Button> : undefined
          ) : // Where a computer can come from instead: a rented server when the free ones are full, a renewal when access ended.
          kind === 'capacity' && out.has.market ? (
            <span className={s.row}>
              <Button variant="primary" onPress={() => out.market()}>{t('zero.capacity.rent')}</Button>
              {out.has.buy ? <Button variant="ghost" onPress={() => out.plans()}>{t('zero.plans')}</Button> : null}
            </span>
          ) : // The free server is on hold, under review or waiting on an email change, or in the check: Home says what
          // happens next and holds the claim, the code field and the check (started there on the web).
          HOME.includes(kind) ? (
            <HomeWay kind={kind} primary={HOME_MAIN.includes(kind)} onHome={home} />
          ) : kind === 'expired' && out.has.buy ? (
            <Button variant="primary" onPress={() => out.billing()}>{t('zero.expired.renew')}</Button>
          ) : kind === 'reinstalled' ? (
            // The server its computers ran on was reinstalled: nothing to renew. They are deleted in Projects (each
            // project's Computers tab).
            <Button variant="primary" onPress={() => go(links.projects)}>{t('zero.reinstalled.projects')}</Button>
          ) : undefined
        }
        secondary={besides ? <>{plans}{getOne}{rent}{support}{check}{reread}</> : undefined}
      />
      {roomUnknown ? <Band tone="warn" /* noDetails: the setup answers only that the server list could not be read (room unknown); no rejection reaches this page */ actions={<Button variant="secondary" size="sm" icon="reload" busy={zero.isFetching} onPress={again}>{t('zero.retry')}</Button>}>{t('zero.reinstalled.serversDown')}</Band> : null}
      <CheckHandoff kind={kind} />
      {receipt}
      {(kind === 'invite' || kind === 'mailbox' || kind === 'emailChange') && <FreePlanAvailability compact mode="choices" destinations={availabilityLinks} />}
      {kind === 'invite' && !redeem.held ? (
        <InviteCard>
          <SecretInput label={t('zero.invite.label')} value={code} onChange={(v) => setCode(v.toUpperCase())} reveal />
          <div className={s.row}>
            <Button
              variant="primary"
              busy={redeem.busy}
              isDisabled={!code.trim()}
              onPress={() => void redeem.run({ code: code.trim() }).then((r) => {
                if (r.outcome === 'done' || policyChanged(r)) {
                  setCode('');
                  if (r.outcome === 'done' && redeemedWithoutServer(r.data)) setRedeemed(true);
                  if (policyChanged(r)) redeem.reset();
                  again();
                }
              })}
            >
              {t('zero.invite.go')}
            </Button>
          </div>
          {redeem.outcome && redeem.outcome.kind !== 'done' ? <OutcomeBanner kind={redeem.outcome.kind} onCheck={() => void checkRedeem()} /> : null}
        </InviteCard>
      ) : null}
    </div>
  );
}
