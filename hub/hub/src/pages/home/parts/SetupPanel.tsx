// SetupPanel owns every setup send. The web and the tour share the same card, and its milestones too unless the Start
// here card stands over it: that card's steps are the page's one row of steps then.
// The terminal keeps the text panel with its own handoff. Only a hold explicitly marked claimable offers Claim.
// When the latest read of the state failed (or answered something this page does not know) the panel is read-only:
// it says the state could not be checked and offers only to read again; nothing is sent from a state that may be gone.
// The controls of a send already out (its pending banner) stay.
// The free-server check: an invited account starts a short check in a new tab (core claim-check); while it runs the
// panel shows the code the check page shows and opens the tab again on a press; a try that did not go through, a
// wait, an expired check and a check that cannot start now each have one line, with the one press that helps. A pass,
// a review and a refusal are read from the setup state. Where no check can be started here (a terminal, a framed page)
// the press is replaced by a line that says where to do it; in a terminal that line is a hand-off with the web Hub's address.
// A paid plan bought and still being set up says so with a moving bar, and that the first computer can be made once it
// is ready; it names no free server and offers nothing to press (core reads it again by itself, and the panel gives way
// to Get a computer once the plan is ready).
// Retry and redeem are sends whose outcome can be unknown: a pending answer says "may have gone
// through" and is never resent blind; its band (HeldSetup) is the page's, shown here and in every other view.
import { Band, Button, Facts, FieldRow, LinkButton, Meter, RowNote, OutcomeBanner, Row, Stack, StatusPill, TextButton, TextField, Widget, WidgetActions, WorldArt, followPageLink, formatDateTime, formatTime, useContainerNarrow, useGo, usePageLink, useStrings, Why } from '@kit';
import { hostEnv, isFramed, openClaimCheck, reinstalledOffers, reportNoPhone, resetClaimCheck, startClaimCheck, useClaimCheck, type ClaimCheckView, type SetupRoom } from '@core';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import strings from '../strings.en.json';
import { useRedeemInvite, useRetrySetup, type Overview, type SetupKind } from '../data';
import { links as billing } from '../../billing/links';
import { links as computers } from '../../computers/links';
import { Arrival, DetailLine, Offers, Opportunities, OrInvite, WaitDetails, sceneFor, useFirstOffer, useOfferWays, useOfferWords, useOnSale, type Stage } from '../../onboarding/links';
import { links as guide } from '../../guide/links';
import { CheckElsewhere } from './CheckElsewhere';
import { policyChanged } from '@core';
import { FreePlanAvailability, useWipeOn } from '@kit';
import { links as support } from '../../support/links';
import { pageFaq } from '../faq';
import { calmSetup, POLL_MS } from '../logic';
import { HeldSetup } from './HeldSetup';
import { Picture } from './Picture';
import { startHidden } from './start';
import { StartHere } from './StartHere';
import { usePageTarget } from './usePageTarget';
import { claimOf, useStart, type PanelKind } from './useStart';
import { useWidgetPrefs } from './useWidgetPrefs';
import s from './parts.module.css';

interface Props {
  /** What Home read (the Start here card's facts). */
  ov: Overview;
  kind: PanelKind;
  canStart?: boolean;
  onRedeemed?: () => void;
  inviteAllowed?: boolean;
  /** 'reinstalled' only: the server list's room (core reinstalledOffers: Get a computer and/or Rent). */
  room?: SetupRoom | null;
  /** 'held' only: when the hold ends (ISO time), when the server said. */
  releaseAt?: string;
  /** 'reviewDenied' only: why, in the Hoody team's words (plain text). */
  deniedReason?: string;
  /** 'checkRefused' only: the message written for the person (plain text). */
  refusedMessage?: string;
  /** The latest setup read failed and `kind` is an earlier answer: no new send, only Check again. */
  unknown?: boolean;
  unknownError?: unknown;
  /** Seconds in setup when the page loaded. */
  ageSec: number;
  polls: number;
  /** A computer on its way: when its claim was seen (ms since the epoch). "Checking for N min" counts from it. */
  since?: number;
  /** The page stopped checking by itself (a read failed, or the checks' time is over): Check again is offered. */
  stopped?: boolean;
  onReread: () => Promise<boolean>;
  /** An action succeeded: bounded polling starts again. */
  onRestart: () => void;
  /** Whether the account waits for a free server (logic calmSetup) and all is calm: nothing on the panel is a refusal, a
   *  problem or a send without its answer (Home's star button). False again when the panel goes. */
  onCalm?: (calm: boolean) => void;
}

/** What already works before a computer is there, and the Hub's own app: the web's setup page ends with them. Both load
 *  after the page is drawn, so nothing stands below them: whatever did was pushed down as they came. */
export function AfterSetup({ kind, unknown = false }: { kind: PanelKind; unknown?: boolean | undefined }) {
  if (hostEnv().browserPage !== true || unknown || kind === 'expired' || kind === 'reinstalled') return null;
  return <Opportunities />;
}

/** Render the account setup panel for free-server checks, invites, holds, waiting, and provisioning. */
export function SetupPanel({ ov, onRedeemed, canStart, inviteAllowed, kind: shownKind, room = null, releaseAt, deniedReason, refusedMessage, unknown = false, unknownError, ageSec, polls, since, stopped = false, onReread, onRestart, onCalm }: Props) {
  const t = useStrings(strings);
  const go = useGo();
  const check = useClaimCheck();
  // A check whose poll said the phone step is asked shows the phone state at once, and keeps it after the check ends
  // (failed or expired: I don't have a phone stays offered).
  const kind: SetupKind = shownKind === 'checkRequired' || shownKind === 'checkAhead' ? (check.phone === true ? 'checkPhone' : shownKind) : shownKind;
  const startable = canStart !== false && (kind === 'checkRequired' || kind === 'checkAhead' || kind === 'checkPhone');
  // Where a check can start: a web page, not framed. Elsewhere a line says where to do it.
  const checkWhere: 'here' | 'framed' | 'terminal' = hostEnv().browserPage !== true ? 'terminal' : isFramed() ? 'framed' : 'here';
  // On the phone step the step's own words stay and the running check's code shows under them.
  const phoneRunning = kind === 'checkPhone' && check.phase === 'running';
  const checkLine = startable && !unknown && checkWhere === 'here' && !phoneRunning ? checkLineOf(check, t) : null;
  const marketLink = usePageLink('billing');
  // Get a computer opens the create form when this load serves Computers; usePageTarget gives nothing otherwise.
  const get = usePageTarget('computers', computers.create);
  const guideTarget = usePageTarget('guide', guide.guide);
  const supportTarget = usePageTarget('support', support.list);
  // The two ways to a paid server (onboarding Offers), wherever no server is there and this session may buy one here: a
  // checkout that would be refused is left out. They are what the card is about for an account asked for an invite code.
  const ways = useOfferWays();
  const offerWords = useOfferWords();
  const narrow = useContainerNarrow(640);
  const codeField = useRef<HTMLInputElement>(null);
  const offers = reinstalledOffers(room, ov.reserved, ov.reservedUnread);
  const toMarket = () => marketLink && (marketLink.kind === 'hub' ? go(billing.servers()) : followPageLink(marketLink, go));
  const [code, setCode] = useState('');
  // The page stays loaded behind the next one: a code typed and not taken goes as the person leaves.
  useWipeOn(() => { setCode(''); setEmptyTried(false); });
  const afterAction = useCallback(() => {
    setCode('');
    void onReread();
    onRestart();
  }, [onReread, onRestart]);
  const reread = useCallback(() => void onReread(), [onReread]);
  // Check again after the page stopped checking: busy while its read is out, so the press shows it checked. A check that
  // was switched off, or whose wait is over, is forgotten first: the setup read does not carry that answer, so Start the
  // check comes back only this way, and its next answer says whether it can start now.
  const [checking, setChecking] = useState(false);
  const checkNow = useCallback(() => {
    if (check.phase === 'off' || (check.phase === 'limited' && !(check.retryAt && Date.parse(check.retryAt) > Date.now()))) resetClaimCheck();
    setChecking(true);
    void onReread().finally(() => { setChecking(false); });
  }, [onReread, check.phase, check.retryAt]);
  const retry = useRetrySetup(afterAction, reread);
  const redeem = useRedeemInvite(afterAction, onRedeemed);
  // The Start here card stands over the panel and says this state as its first step (unless the person hid it). A server
  // that can be claimed is claimed there: the same press, lock and answer as the panel's own button, which then goes.
  const claim = claimOf(retry);
  const { prefs } = useWidgetPrefs();
  const [emptyTried, setEmptyTried] = useState(false);
  const [editedAfterFail, setEditedAfterFail] = useState(false);
  // An error takes the focus to the field only after a press here. A code refused earlier stands beside its field when the
  // page opens, and the page opens at its top: the field is under the offers, and the focus would scroll past them.
  const [triedHere, setTriedHere] = useState(false);
  const computersLink = usePageLink('computers');
  const pending = retry.locked || redeem.locked;
  // A pending answer is the whole story: an earlier refusal does not stay as the headline over it. Only a refused
  // code is "that code did not work"; a refusal that is not about the code (429, 5xx that did answer) says so
  // and keeps the title neutral. A 5xx that may have gone through is pending, shown by the lock.
  const moving = redeem.data?.outcome === 'failed' && policyChanged(redeem.data);
  const refused = !moving && redeem.data?.outcome === 'failed' && [400, 404, 409, 422].includes(redeem.data.status ?? 0);
  const serverTrouble = !moving && !pending && redeem.data?.outcome === 'failed' && !refused;
  const failedCode = !moving && !pending && !serverTrouble && (kind === 'inviteFailed' || refused);
  // A claim that was refused (the hold has not ended for this account yet, or no free server came): try again later.
  // A lost answer is pending, shown by the lock; the cooldown and the support stop have their own lines.
  const claimFailed = !unknown && kind === 'heldClaim' && !pending && retry.data?.outcome === 'failed' && !policyChanged(retry.data) && retry.data.code !== 'COOLDOWN';

  // A press that sent nothing for a reason of this browser (its storage or its tabs could not keep the change safe):
  // say so, with the way to try again. The cooldown, a held change has its own; a cancelled prompt (no code) says nothing.
  const QUIET = ['COOLDOWN', 'BUSY', 'READ_BACK_FIRST', 'HELD_BY_OTHER', 'EMPTY_CODE'];
  const unsent = [retry, redeem].find((x) => x.data?.outcome === 'not_sent' && !!x.data.code && !QUIET.includes(x.data.code));
  const calm = calmSetup(kind) && !unknown && !pending && !moving && !failedCode && !serverTrouble && !retry.blocked && !redeem.blocked && !unsent;
  // Before the paint, so the header never shows the button for a moment beside a problem.
  useLayoutEffect(() => {
    onCalm?.(calm);
    return () => onCalm?.(false);
  }, [onCalm, calm]);
  const head = failedCode ? 'inviteFailed' : kind === 'inviteFailed' ? 'invite' : kind;
  // From the clock when the claim time is known (the checks slow down, so their count is not the time); else the
  // checks at their fixed interval.
  const seconds = since !== undefined ? Math.max(0, Math.round((Date.now() - since) / 1000)) : ageSec + Math.round((polls * POLL_MS) / 1000);
  const time = seconds < 60 ? t('setup.time.seconds', { count: seconds }) : t('setup.time.minutes', { count: Math.floor(seconds / 60) });
  const progress = kind === 'provisioning' || kind === 'stalled';
  // The text and its controls. A picture stands beside them (decorative), but none beside a warning, a declined review
  // or a state that could not be read: a lit computer would say the wrong thing there.
  const web = hostEnv().browserPage === true;
  const webSetup = web && !unknown;
  const inLine = kind === 'waiting' || kind === 'checkWaiting' || kind === 'checkPassed';
  const noServer = !unknown && !progress && kind !== 'paidSetup' && kind !== 'reinstalled' && kind !== 'expired';
  const sells = noServer && ways.any;
  // An account asked for an invite code: the offers are the card's subject and the code is the quiet way under them,
  // where a refused one says so beside its field. With nothing on sale right now the code is what the card is about.
  const onSale = useOnSale(sells);
  // The paid servers hold the page's accent unless the state's own next step does (a check, a claim). On a web page it
  // stands at the offers alone, and the Start here card's first step has no button to buy. A terminal has that button in
  // the first step, and the one at the offers is plain.
  const paid = sells && !startable && kind !== 'heldClaim';
  const card = useStart({ ov, mode: 'setup', setup: kind, claim, buy: useFirstOffer(paid && !web), stopped });
  const start = card && !startHidden(prefs) ? <StartHere card={card} /> : null;
  const asked = kind === 'invite' || kind === 'inviteFailed';
  const offered = sells && onSale && asked;
  const asksCode = asked || (kind === 'reviewDenied' && inviteAllowed !== false) || !!inviteAllowed;
  // The old server is gone and a new machine is reserved, or may be (the reservations could not be read): that is what
  // comes next, so nothing here speaks of renting one.
  const coming = kind !== 'expired' && kind !== 'reinstalled' ? null : offers.reserved ? 'paidReserved' : offers.unread ? 'reservedUnread' : null;
  const cardTitle = offered ? offerWords.title : t(`setup.${head}.title`);
  const description = checkLine ?? (offered ? offerWords.body : kind === 'invite' && !failedCode ? (onSale ? t('setup.invite.optional') : offerWords.code) : kind === 'provisioning' && stopped ? t('setup.provisioning.bodyStopped')
    : kind === 'expired' && coming ? t('setup.expired.bodyReserved') : t(`setup.${head}.body`));
  const until = kind === 'held' && releaseAt ? t('setup.held.until', { time: formatDateTime(releaseAt) }) : undefined;
  const noEstimate = kind === 'held' || kind === 'review' || kind === 'checkReview' || kind === 'paidSetup' || inLine;
  // On a phone the two offers stand under each other, over the code: one press under the card's line goes to its field.
  const toCode = web && narrow && offered;
  // Beside something to buy the code is the other way in, under a title of its own (OrInvite) that stands for its label.
  const alternative = sells && onSale;
  // The field and its button stay one row on a phone too: the field gives way (a code is short), the button does not.
  const inviteRow = asksCode && (
    <FieldRow gap={2} wrap={!(web && narrow)}>
      <TextField
        {...(alternative ? { 'aria-label': t('setup.invite.field') } : { label: t('setup.invite.field') })}
        width="md"
        value={code}
        onChange={(v) => {
          setCode(v);
          setEmptyTried(false);
          setEditedAfterFail(true);
        }}
        errorMessage={emptyTried ? t('setup.invite.typeFirst') : failedCode && !editedAfterFail ? t('setup.inviteFailed.fieldError') : undefined}
        focusOnError={triedHere}
        inputRef={codeField}
      />
      <Button
        variant={alternative ? 'secondary' : 'primary'}
        busy={redeem.isPending}
        isDisabled={redeem.locked || (moving && !code.trim())}
        onPress={() => {
          setTriedHere(true);
          const trimmed = code.trim();
          if (!trimmed) {
            setEmptyTried(true);
            return;
          }
          setEmptyTried(false);
          setEditedAfterFail(false);
          // It stays in the field until it was taken (afterAction): refused or unanswered, it can be corrected or sent again.
          redeem.mutate({ code: trimmed });
        }}>
        {t('setup.invite.redeem')}
      </Button>
    </FieldRow>
  );
  // The buttons under a server that is gone. Ended: Rent, unless a new machine is reserved or may be. A reinstalled server's
  // computers are deleted in Computers' Projects view (nothing renews them). Beside it: Get a computer when there is a
  // server or slice to create on, Rent unless one is known to have room or a new machine is reserved (core
  // reinstalledOffers), so an account with no server is never stuck.
  const gone = kind === 'expired' ? (marketLink && !coming ? <Button variant="primary" onPress={toMarket}>{t('setup.rent')}</Button> : null)
    : kind === 'reinstalled' && (computersLink || (offers.create && get) || (offers.rent && marketLink)) ? (
      <>
        {computersLink && (
          <Button variant="primary" onPress={() => (computersLink.kind === 'hub' ? go(computers.projects) : followPageLink(computersLink, go))}>
            {t('setup.reinstalled.go')}
          </Button>
        )}
        {offers.create && get && <LinkButton variant="secondary" icon="plus" href={get.href}>{t('action.getComputer')}</LinkButton>}
        {offers.rent && marketLink && <Button variant="secondary" onPress={toMarket}>{t('setup.rentFirst')}</Button>}
      </>
    ) : null;
  // The state's one next step. On a web page it stands beside the card's words (Arrival), in a terminal under them.
  const again = (variant: 'primary' | 'secondary' = 'secondary') => <Button variant={variant} busy={checking} onPress={checkNow}>{t('setup.capacity.again')}</Button>;
  const step = kind === 'provisioning' ? stopped && <Row>{again()}</Row>
    : kind === 'stalled' ? (
      <Row>
        <Button variant="primary" busy={retry.isPending} isDisabled={retry.locked} onPress={() => retry.mutate()}>
          {t('setup.retry')}
        </Button>
      </Row>
    )
    // Waiting: the Guide to spend the wait with; the paid servers stand below, as in every state without a server.
    : inLine ? (web || kind === 'waiting') && guideTarget && (
      <Row>
        <LinkButton variant={sells ? 'secondary' : 'primary'} icon="guide" href={guideTarget.href}>{t('setup.waiting.guide')}</LinkButton>
      </Row>
    )
    // Refused: questions go to Support.
    : kind === 'checkRefused' ? supportTarget && (
      <WidgetActions>
        <LinkButton variant="secondary" href={supportTarget.href}>{t('setup.review.openSupport')}</LinkButton>
      </WidgetActions>
    )
    : kind === 'review' ? (
      <Row gap={3} wrap>
        {again()}
        {supportTarget && <LinkButton variant="ghost" href={supportTarget.href}>{t('setup.review.openSupport')}</LinkButton>}
      </Row>
    )
    // The hold has ended: the claim (the same send as Retry setup; one a minute, never resent blind).
    : kind === 'heldClaim' ? (
      <WidgetActions>
        {/* With the Start here card above, its first step holds this very press. */}
        {!start && (
          <Button variant="primary" busy={claim.busy} isDisabled={claim.isDisabled} onPress={claim.press}>
            {t('setup.heldClaim.claim')}
          </Button>
        )}
        <Button variant="secondary" onPress={reread}>{t('setup.capacity.again')}</Button>
      </WidgetActions>
    )
    : kind === 'paidSetup' || kind === 'capacity' || kind === 'held' || kind === 'heldEnded' || kind === 'emailChange' ? <Row>{again(kind === 'capacity' && !sells ? 'primary' : 'secondary')}</Row>
    : null;
  // How long it has run; once the page stopped checking by itself the line says so, beside the press that checks now.
  const ran = kind === 'provisioning' && <RowNote>{stopped ? t('setup.provisioning.stopped') : seconds < 10 ? t('setup.provisioning.justNow') : t('setup.provisioning.elapsed', { time })}</RowNote>;
  // The short facts of the state, beside its words on a web page.
  const mail = inLine ? t(kind === 'checkWaiting' ? 'setup.checkWaiting.email' : 'setup.waiting.email') : undefined;
  const when = until ?? (noEstimate ? t('setup.waiting.when') : undefined);
  const facts = ran || (mail || when ? (
    <>
      <WaitDetails mail={mail} time={when} />
      {/* Under review: details for it go to Support, said before the button that leads there. */}
      {kind === 'review' && <DetailLine icon="info">{t('setup.review.support')}</DetailLine>}
    </>
  ) : undefined);
  // Refused, with a message for the person: they read it first, so the way to Support stands under it.
  const stepUnder = !web || (kind === 'checkRefused' && !!refusedMessage);
  const body = (
      <div className={sells ? `${s.setup} ${s.selling}` : s.setup} data-setup={webSetup ? undefined : kind} data-setup-unknown={unknown ? '' : undefined}>
        {unknown ? (
          <Band tone="warn" error={unknownError} actions={<TextButton onPress={reread}>{t('setup.capacity.again')}</TextButton>}>
            {t('setupFailed.body')}
          </Band>
        ) : !web && (
          <>
            {/* Waiting: the state at a glance, as words with a live dot. */}
            {kind === 'waiting' && <Row gap={2}><StatusPill tone="accent" dot live>{t('setup.waiting.status')}</StatusPill></Row>}
            {/* A check's own line stands in for the state's body while it says more (running, a wait, a refusal). */}
            {/* Once the page stops checking by itself, the body does not say that it checks on its own. */}
            <RowNote>{description}</RowNote>
          </>
        )}
        {!unknown && <>
        {toCode && <Row><TextButton literal onPress={() => codeField.current?.focus()}>{offerWords.haveCode}</TextButton></Row>}
        {progress && !web && (
          <>
            <ol className={s.stepper}>
              {/* What setup does, in order. No stage's progress is read, so none is marked done, in progress or next. */}
              {(['reserve', 'create', 'start'] as const).map((id) => (
                <li key={id} className={s.stepperItem}>
                  {/* The stage's number is drawn by the style sheet (a list counter). */}
                  <span className={s.stepperMark} aria-hidden="true" />
                  <span>{t(`setup.step.${id}`)}</span>
                </li>
              ))}
            </ol>
            {ran}
            {kind === 'provisioning' && step}
          </>
        )}
        {/* A declined review: the team's reason for the person, as plain text (never markup). */}
        {kind === 'reviewDenied' && deniedReason && <div className={s.words}><RowNote>{t('setup.reviewDenied.reason', { reason: deniedReason })}</RowNote></div>}
        {!web && until && <Band>{until}</Band>}
        {!web && (kind === 'checkWaiting' || kind === 'checkPassed') && <Band icon="mail">{mail}</Band>}
        {!sells && inviteRow}
        {/* Waiting: how long it can take (the one line that stands out), then the email that ends the wait. */}
        {!web && kind === 'waiting' && <Band tone="accent" icon="hourglass">{t('setup.waiting.when')}</Band>}
        {!web && kind === 'waiting' && <Band icon="mail">{mail}</Band>}
        {/* The check: the press that helps for the line shown (or the line that says where to do it), and on the phone
            step the way to say there is no phone. */}
        {startable && checkWhere === 'framed' && <Band icon="info">{t('setup.check.framed')}</Band>}
        {/* A terminal cannot run the check: the line says so with the web Hub's own address (to open, copy or scan),
            so nobody has to find it. The panel moves on by itself once the check is done there (core setup.ts). */}
        {startable && checkWhere === 'terminal' && <CheckElsewhere />}
        {phoneRunning && checkWhere === 'here' && <RowNote>{t('setup.check.runningPlain')}</RowNote>}
        {startable && checkWhere === 'here' && check.phase === 'running' && check.matchCode && (
          <Facts layout="spec" columns={1} items={[{ label: t('setup.check.codeLabel'), value: check.matchCode, mono: true, copy: check.matchCode }]} />
        )}
        {startable && checkWhere === 'here' && (check.phase === 'off' || check.phase === 'limited') && (
          <Row><Button variant="secondary" busy={checking} onPress={checkNow}>{t('setup.capacity.again')}</Button></Row>
        )}
        {startable && checkWhere === 'here' && <CheckActions kind={kind} check={check} reading={checking} t={t} />}
        {/* The phone step says why it asks for a phone, folded: the short answer, and the whole one behind its link. */}
        {kind === 'checkPhone' && (
          <Why question={t('setup.check.whyAsk')} faq={{ item: pageFaq(t).byId.whyPhone, label: t('setup.check.learnMore') }}>
            {t('setup.check.whyPhone.short')}
          </Why>
        )}
        {/* Refused: the message written for the person, as plain text (never markup). */}
        {kind === 'checkRefused' && refusedMessage && <div className={s.words}><RowNote>{refusedMessage}</RowNote></div>}
        {!web && kind === 'review' && <RowNote>{t('setup.review.support')}</RowNote>}
        {stepUnder && kind !== 'provisioning' && step}
        {/* The paid servers: the card's one accent while the state has no next step of its own. */}
        {sells && (
          <Offers accent={paid && (web || !start)}
            intro={kind === 'waiting' || kind === 'checkPassed' ? 'queue' : asked || kind === 'reviewDenied' || kind === 'mailbox' ? undefined : 'other'} />
        )}
        {sells && asksCode && (
          <Stack gap={3}>
            {/* Under offers there is something to buy from, the code is the other way in: "or", and what it gives (or what
                to do about a refused one). As the only way it has its field, and that line unless the card's own says it. */}
            {onSale && <OrInvite note={failedCode && offered ? t('setup.inviteFailed.body') : undefined} />}
            {inviteRow}
            {!onSale && !failedCode && !asked && <RowNote>{offerWords.code}</RowNote>}
          </Stack>
        )}
        {/* While a new machine is reserved (or could not be read) the kit's block says so, over these buttons when there are any,
            with the way to it and a read again. */}
        {coming ? <FreePlanAvailability compact mode={coming} action={gone ?? undefined} onRefresh={onReread} /> : !web && gone && <Row gap={2} wrap>{gone}</Row>}
        </>}
        {unsent && !pending && !unknown && (
          <OutcomeBanner kind="not_sent" error={unsent.data} actions={unsent === retry ? <TextButton onPress={() => retry.mutate()}>{t('setup.unsent.again')}</TextButton> : undefined} />
        )}
        {retry.data?.code === 'COOLDOWN' && !pending && <OutcomeBanner kind="not_sent" title={t('setup.retryWait')} body={null} />}
        {claimFailed && <OutcomeBanner kind="failed" error={retry.data} title={t('setup.heldClaim.failed')} body={null} />}
        {serverTrouble && <OutcomeBanner kind="failed" title={t('setup.redeem.trouble')} body={null} />}
        {(retry.blocked === 'support' || redeem.blocked === 'code') && (
          <OutcomeBanner kind="failed" title={t(retry.blocked === 'support' ? 'setup.blocked.support' : 'setup.blocked.code')} body={null} />
        )}
        {/* A send that may have gone through: the page's band, with its warned Stop tracking only. */}
        {unknown ? kind !== 'paidSetup' && kind !== 'reinstalled' && kind !== 'expired' && <FreePlanAvailability mode="unknown" compact />
          : noServer && !sells && !inLine && <FreePlanAvailability mode="choices" compact />}
        <HeldSetup />
      </div>
  );
  if (webSetup) {
    // A result from the action takes precedence over the earlier invitation or offer.
    const claimProblem = kind === 'heldClaim' && (retry.locked || claimFailed);
    const title = claimProblem ? t('setup.heldClaim.result')
      : checkLine && kind !== 'checkPhone' ? t(check.phase === 'running' ? 'setup.check.inProgress' : 'setup.check.result')
      : cardTitle;
    // Start here, right above, already says "Claim it to start …" beside the button that does it.
    const saidAbove = kind === 'heldClaim' && !!start;
    // Adapt Home's more specific display states to the existing stage vocabulary.
    const stage: Stage = kind === 'paidSetup' ? { kind: 'planSetup' }
      : kind === 'provisioning' || kind === 'stalled' ? { kind: 'looking' }
      : { kind: 'blocked', why: kind === 'inviteFailed' ? 'invite' : kind === 'heldClaim' ? 'unclaimed' : kind === 'heldEnded' ? 'held' : kind };
    // A refusal with servers on sale right under its few lines: the switched-off computer would lie over the last of them.
    // On a web page the Start here card right above has the picture of the server already.
    const scene = offered || ((start || web) && sells && onSale && sceneFor(stage) === 'muted') ? 'offers' : web && start ? undefined : sceneFor(stage);
    return (
      <>
        {start}
        {/* One row of steps on the page: the Start here card's, or the panel's own once that card is hidden. */}
        {/* A refusal has no way ahead that steps could show. */}
        <Arrival setupKind={kind} milestones={!start && !(web && kind === 'checkRefused')} shot={web && <Picture name="server" />} title={title} description={claimProblem || saidAbove ? null : description} stage={stage} scene={scene}
          facts={facts} action={(!stepUnder && step) || (gone && !coming && <Row gap={2} wrap>{gone}</Row>) || undefined}>
          {body}
        </Arrival>
      </>
    );
  }
  // The one card the page is about while it waits or runs the check: all of it shows, nothing scrolls inside it.
  const tall = !unknown && (kind === 'waiting' || kind === 'checkWaiting' || kind === 'checkRequired' || kind === 'checkAhead' || kind === 'checkPhone' || kind === 'checkPassed' || kind === 'checkReview' || kind === 'checkRefused');
  const art = !unknown && kind !== 'stalled';
  return (
    <>
    {start}
    <Widget size="l" title={unknown ? t('setupFailed.title') : cardTitle} tone={unknown || kind === 'stalled' ? 'warn' : undefined} tall={tall} fit>
      {!unknown && (kind === 'provisioning' || kind === 'paidSetup') && <Row><Meter indeterminate size="fill" label={t(`setup.${head}.title`)} /></Row>}
      {/* Waiting has the picture that moves (a place is being looked for); the others keep the still computer. */}
      {/* A check card's content can open (Why do we ask this?, a running check's lines): it sits at the top, so it grows
          downward. */}
      {art ? <WorldArt variant={kind === 'waiting' ? 'waiting' : 'computer'} align={tall && kind !== 'waiting' ? 'start' : 'center'}>{body}</WorldArt> : body}
    </Widget>
    </>
  );
}

type T = ReturnType<typeof useStrings<typeof strings>>;
/** The line a check says in place of the state's body, or null while none runs (the state's body then). */
function checkLineOf(c: ClaimCheckView, t: T): string | null {
  switch (c.phase) {
    case 'running': return t('setup.check.runningPlain');
    case 'failed': return t('setup.check.failed');
    case 'limited': return c.retryAt ? t('setup.check.limited', { time: formatTime(c.retryAt) }) : t('setup.check.limitedNoTime');
    case 'unavailable': return t('setup.check.unavailable');
    case 'off': return t('setup.check.off');
    case 'expired': return t('setup.check.expired');
    default: return null;
  }
}

/** The check's one press for the line shown: Start the check (not begun, or expired), Open the check again (running),
 *  Try again (a try that did not go through, a check that could not start); none while it waits or is switched off.
 *  On the phone step, I don't have a phone beside it. `reading`: Check again is out, so the press waits for its answer. */
function CheckActions({ kind, check, reading, t }: { kind: SetupKind; check: ClaimCheckView; reading: boolean; t: T }) {
  const p = check.phase;
  const main = p === 'running' ? 'openAgain' : p === 'failed' || p === 'unavailable' ? 'tryAgain' : p === 'idle' || p === 'starting' || p === 'expired' ? 'start' : null;
  const phone = kind === 'checkPhone' && p !== 'off';
  if (!main && !phone) return null;
  return (
    <WidgetActions>
      {main && (
        <Button variant="primary" busy={p === 'starting'} isDisabled={reading || p === 'starting' || check.noPhoneSending === true}
          onPress={() => { if (main === 'openAgain') openClaimCheck(); else void startClaimCheck(); }}>
          {main === 'openAgain' ? t('setup.check.openAgain') : main === 'tryAgain' ? t('setup.check.tryAgain') : t('setup.check.start')}
        </Button>
      )}
      {phone && (
        <Button variant="secondary" busy={check.noPhoneSending === true} isDisabled={check.noPhoneSending === true || p === 'starting'} onPress={() => void reportNoPhone()}>
          {t('setup.check.noPhone')}
        </Button>
      )}
    </WidgetActions>
  );
}
