// An account with no computer: what it can do next depends on why. With no server at all (a code asked for, on the list
// for a free server, none free, on hold, under review, in the check) the page shows where that stands and the two paid
// offers (NoServer.tsx). Else: a create of this browser still under way, nothing here yet, unknown, its server expired
// or reinstalled, or a paid server on its way. On the list nothing is to be done: a free server comes by itself and an
// email says so (never a claim). The web offers no check-again there either: a return to the page reads the setup again
// by itself. A terminal hears no return, so there (ZeroBits.term.tsx) the list and the free-server check states offer
// Check again: it only reads the setup again, never a claim.
// Each state has one main action. "Being prepared" shows only with positive evidence (useZeroState).
// A paid plan bought and still being set up says so, and that the first computer can be made once it is ready; it has
// nothing to press (it moves on to Get a computer by itself), and never names a free server.
// When the state moves on by itself (a read again after the browser check, the free server added), the computer list is
// read again too, so a computer that came is shown.
import { Band, Button, ConfirmDialog, Drawing, EmptyState, ErrorState, FreePlanAvailability, NotifyHint, artComputerNone, artComputerStarting, useGo, useStrings, useWindow } from '@kit';
import { reinstalledOffers, useRealms } from '@core';
import { useEffect, useRef, useState } from 'react';
import { useCreate, useZeroState, type ZeroKind } from '../data';
import { links } from '../links';
import { availabilityLinks } from '../../billing/links';
import { useOut } from './useOut';
import strings from '../strings.en.json';
import { ComputerPitch } from './ComputerPitch';
import { NoServer, isInLine, isNoServer, useInviteCode } from './NoServer';
import { ZeroLoading } from './ZeroBits';
import s from './parts.module.css';

/** Where nothing is under way for a free server: no computer can have come when the state moves on. */
const START: readonly ZeroKind[] = ['invite', 'unavailable', 'mailbox'];

/** onCreate: opens the Create drawer (absent when this session may not create). onImport: opens the picker of a
 *  computer from another realm (absent when this session may not change a computer's realms). realmCount: the realms
 *  this login sees (the import offer needs several). */
export function ZeroState({ onDone, onCreate, onImport, realmCount }: { onDone: () => void; onCreate?: () => void; onImport?: () => void; realmCount: number }) {
  const t = useStrings(strings);
  const zero = useZeroState();
  const { pinned, selected } = useRealms();
  const create = useCreate();
  // The unclaimed holds the person was asked about (null: no question open). Only those are freed.
  const [asked, setAsked] = useState<typeof zero.unclaimed | null>(null);
  const [dismissOpen, setDismissOpen] = useWindow(`dismiss-create.${selected}`);
  useEffect(() => {
    if (!dismissOpen) setAsked(null);
    else if (zero.kind === 'unknown' && zero.unclaimed.length) setAsked((current) => current ?? zero.unclaimed);
  }, [dismissOpen, zero.kind, zero.unclaimed]);
  const out = useOut();
  const go = useGo();
  const kind = zero.kind;
  const offers = reinstalledOffers(zero.room, zero.reserved, zero.reservedUnread);
  // Check again: the setup and the computer list read again (a computer may have come). Never a claim or a send.
  const again = () => { void zero.refetch(); onDone(); };
  const invite = useInviteCode(again);
  const receipt = invite.redeemed && <Band tone="neutral">{t('zero.redeemed')}</Band>;
  // A free server's state moved on (read again on a return, a timer or Check again): the list is read again too, so its
  // computer shows once it is there.
  const done = useRef(onDone);
  done.current = onDone;
  const was = useRef(kind);
  useEffect(() => {
    const before = was.current;
    was.current = kind;
    if (kind !== undefined && before !== kind && isNoServer(before) && !START.includes(before)) done.current();
  }, [kind]);

  // An account the Free plan is closed to may still have a server on its way: said by the line below.
  if (isNoServer(kind) && !(kind === 'unavailable' && zero.preparing)) {
    const own = <NoServer kind={kind} releaseAt={zero.releaseAt} busy={zero.isFetching} again={again} invite={invite} out={out} />;
    // Who is in line already asked for a server: the place in line, the star and the paid servers, in every realm. The pitch is for the rest.
    return <div className={s.stack}>{receipt}{isInLine(kind) ? own : <ComputerPitch before={own} />}</div>;
  }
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
          icon="hourglass"
          // A held create does not move on by itself: no lights that take turns.
          picture={zero.held ? undefined : <Drawing art={artComputerStarting} />}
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
          icon="not-found"
          title={t('zero.unknown.title')}
          body={t(old.length > 0 ? 'zero.unknown.oldBody' : 'zero.unknown.body')}
          action={
            <>
              <Button variant="secondary" busy={zero.isFetching} onPress={again}>{t('zero.retry')}</Button>
              {old.length > 0 ? <Button variant="ghost" onPress={() => { setAsked(old); setDismissOpen(true); }}>{t('zero.unknown.dismiss')}</Button> : null}
            </>
          }
        />
        <ConfirmDialog sign="computer" overlayId="computers-zero-state-held-dismiss"
          isOpen={dismissOpen && asked !== null}
          onOpenChange={setDismissOpen}
          title={t('held.dismissTitle')}
          body={<p>{t('held.dismissBody')}</p>}
          confirmIcon="x"
          confirmLabel={t('held.dismissGo')}
          onConfirm={() => {
            const shown = asked ?? [];
            setDismissOpen(false);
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
    // Every server is full, or waits for a payment: the window could make none, so the reason stands here at once. A computer
    // the account has can still be added to this realm.
    const add = elsewhere && onImport ? <Button variant="secondary" onPress={onImport}>{t('zero.empty.import')}</Button> : undefined;
    if (zero.blocked === 'full') return <FreePlanAvailability mode="full" title={t('zero.empty.title')} destinations={availabilityLinks} also={add} />;
    if (zero.blocked) {
      return <EmptyState icon="server" title={t('zero.empty.title')} body={t('zero.expired.body')} secondary={add}
        action={out.has.buy ? <Button variant="primary" onPress={() => out.billing()}>{t('zero.expired.renew')}</Button> : undefined} />;
    }
    return (
      <div className={s.stack}>
        <EmptyState
          // A login that may not get computers: its one hint is the login that can.
          icon={onCreate ? 'computer' : 'info'}
          picture={onCreate ? <Drawing art={artComputerNone} /> : undefined}
          title={t('zero.empty.title')}
          body={elsewhere ? t('zero.empty.bodyElsewhere') : onCreate ? t('zero.empty.body') : t('zero.empty.bodyNoCreate')}
          // Not the first computer when the account has one in another realm.
          action={onCreate ? <Button variant="primary" icon="plus" onPress={onCreate}>{t(elsewhere ? 'action.get' : 'zero.empty.create')}</Button> : undefined}
          secondary={add}
        />
      </div>
    );
  }

  // Three are left. A plan bought and still being set up: the page reads it again by itself (core useSetupState and the
  // placement read), so nothing is to be pressed. Access ended: Renew. The server its computers ran on was reinstalled:
  // nothing to renew, they are deleted in Projects (each project's Computers tab). Its room could not be read: said, with
  // a read again; Rent stays (core reinstalledOffers), so the account is never stuck. A new machine that is reserved is
  // said beside either, with the way to it, and after a reinstall no second one is offered. So are reservations that could
  // not be read: one may be there.
  const setting = kind === 'paidSetup';
  const ended = kind === 'expired';
  const gone = !setting && !ended;
  const roomUnknown = gone && zero.room === null;
  // Beside it a new computer: Create when there is a server or slice to create on, Rent unless one is known to have room.
  const getOne = gone && offers.create && onCreate ? <Button variant="secondary" icon="plus" onPress={onCreate}>{t('action.get')}</Button> : null;
  const rent = gone && offers.rent && out.has.market ? <Button variant="secondary" onPress={() => out.market()}>{t('zero.capacity.rent')}</Button> : null;
  const projects = gone ? <Button variant="primary" onPress={() => go(links.projects)}>{t('zero.reinstalled.projects')}</Button> : null;
  const renew = ended && out.has.buy ? <Button variant="primary" onPress={() => out.billing()}>{t('zero.expired.renew')}</Button> : null;
  const says = (
    <>
      {!setting && (offers.reserved || offers.unread) ? <FreePlanAvailability
        mode={offers.reserved ? 'paidReserved' : 'reservedUnread'}
        icon={ended ? 'error' : 'warn'}
        title={t(ended ? 'zero.expired.title' : 'zero.reinstalled.title')}
        body={t(ended ? 'zero.expired.body' : offers.create ? 'zero.reinstalled.body' : 'zero.reinstalled.bodyUnknown')}
        action={projects || renew ? <>{projects}{getOne}{renew}</> : undefined}
        destinations={availabilityLinks}
        // Room unknown: the band under the card has the read again.
        onRefresh={roomUnknown ? undefined : again}
      /> : <EmptyState
        icon={setting ? 'computer' : ended ? 'error' : 'warn'}
        picture={setting ? <Drawing art={artComputerStarting} /> : undefined}
        title={t(setting ? 'zero.paidSetup.title' : ended ? 'zero.expired.title' : 'zero.reinstalled.title')}
        // No server left to make a computer on: the new one comes from a rented server. Room unknown (the server list could
        // not be read): no Create is offered, so the body promises none; the band says why.
        body={t(setting ? 'zero.paidSetup.body' : ended ? 'zero.expired.body'
          : zero.room === 'none' ? 'zero.reinstalled.bodyRent' : roomUnknown ? 'zero.reinstalled.bodyUnknown' : 'zero.reinstalled.body')}
        hint={setting ? t('zero.paidSetup.hint') : undefined}
        action={projects ?? renew ?? undefined}
        secondary={getOne || rent ? <>{getOne}{rent}</> : undefined}
      />}
    </>
  );
  return (
    <div className={s.stack}>
      {/* An ended server with none reserved: on the web the page's own part says it, with the plans and Your servers. */}
      {ended ? <ComputerPitch before={says} /> : says}
      {roomUnknown ? <Band tone="warn" /* noDetails: the setup answers only that the server list could not be read (room unknown); no rejection reaches this page */ actions={<Button variant="secondary" size="sm" icon="reload" busy={zero.isFetching} onPress={again}>{t('zero.retry')}</Button>}>{t('zero.reinstalled.serversDown')}</Band> : null}
      {receipt}
    </div>
  );
}
