// The zero state of an account with no server to make a computer on (onboarding GetServer: the two paid offers, then the
// invite code as the other way in). What stands over the offers is where its free server is: asked for a code, on the
// list, none free, on hold, under review, refused, in the check. The state's own next step stays its one main action (a
// claim or a check, on Home): the offers then hold no accent. Every other state sells first and keeps its quiet ways
// (Check again, Open Support, the Guide while it waits). Nothing here claims, and only a press sends a code.
import { hostEnv, policyChanged, redeemedWithoutServer } from '@core';
import { Button, FieldRow, FreePlanAvailability, LinkButton, OutcomeBanner, Row, RowNote, TextButton, TextField, formatDateTime, lazyPanel, useContainerNarrow, useStrings, useWipeOn } from '@kit';
import { useRef, useState } from 'react';
import { useRedeem, type ZeroKind } from '../data';
import strings from '../strings.en.json';
import { availabilityLinks } from '../../billing/links';
import { GetServer, loadStarBeside, useFirstOffer, useOfferWords, useSells } from '../../onboarding/links';
import { refusal, useRunner } from './runner';
import type { useOut } from './useOut';
import { CheckHandoff, HomeWay, Reread } from './ZeroBits';

const StarBeside = lazyPanel(loadStarBeside, 'StarBeside', { failed: 'nothing', ahead: false, fallback: null });

/** The states with no server at all, where a paid one or a code is a way on. */
const KINDS = ['unavailable', 'invite', 'waiting', 'capacity', 'mailbox', 'review', 'reviewDenied', 'held', 'heldClaim', 'emailChange',
  'checkWaiting', 'checkRequired', 'checkAhead', 'checkPhone', 'checkPassed', 'checkReview', 'checkRefused'] as const satisfies readonly ZeroKind[];
export type NoServerKind = (typeof KINDS)[number];
export const isNoServer = (kind: ZeroKind | undefined): kind is NoServerKind => (KINDS as readonly (ZeroKind | undefined)[]).includes(kind);

/** In line for a free server: a paid one is the way past the line, and the place in it stays. */
const IN_LINE: readonly NoServerKind[] = ['waiting', 'checkWaiting', 'checkPassed'];
export const isInLine = (kind: NoServerKind): boolean => IN_LINE.includes(kind);
/** The next step is on Home: the check, or a claim. */
const ON_HOME: readonly NoServerKind[] = ['heldClaim', 'checkRequired', 'checkAhead', 'checkPhone'];
/** Home says more about the state than this page. */
const HOME: readonly NoServerKind[] = ['review', 'reviewDenied', 'held', 'emailChange', 'checkReview', 'checkRefused', 'checkWaiting', 'checkPassed', ...ON_HOME];
/** Waited out, with a read again (as Home's panel). */
const AGAIN: readonly NoServerKind[] = ['capacity', 'held', 'emailChange'];
/** Ending away from the page (the list, the check): a read again only where no return to it is heard (ZeroBits). */
const AWAY: readonly NoServerKind[] = ['waiting', 'checkWaiting', 'checkRequired', 'checkAhead', 'checkPhone', 'checkPassed', 'checkReview'];

/** The refusals that are about the code itself: not known, used, or not for this account. */
const CODE_REFUSED: readonly number[] = [400, 404, 409, 422];

/** The invite code's one send, kept by the page through every state (the code's own field goes once it is redeemed). A
 *  lost answer cannot be checked: no read ties an unlocked account to this code. Its band (HeldRedeem) is the page's,
 *  over every layout, and while it is held no field is offered. `again`: the setup and the list read again. */
export function useInviteCode(again: () => void) {
  const redeem = useRunner(useRedeem(), { lock: 'invite.redeem', change: 'redeem', vars: () => ({ code: '' }) });
  const [code, setCode] = useState('');
  const [empty, setEmpty] = useState(false);
  const [edited, setEdited] = useState(false);
  const [redeemed, setRedeemed] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  // The page stays loaded behind the next one: a code typed and not taken goes as the person leaves.
  useWipeOn(() => { setCode(''); setEmpty(false); });
  const failed = redeem.outcome?.kind === 'failed';
  const refused = failed && CODE_REFUSED.includes(redeem.outcome?.facts?.status ?? 0);
  const send = () => {
    // A code is written in capitals: sent so however it was typed (as Home does).
    const typed = code.trim().toUpperCase();
    setEmpty(!typed);
    if (!typed) {
      field.current?.focus();
      return;
    }
    setEdited(false);
    void redeem.run({ code: typed }).then((r) => {
      const moved = policyChanged(r);
      if (r.outcome !== 'done' && !moved) return;
      setCode('');
      if (r.outcome === 'done' && redeemedWithoutServer(r.data)) setRedeemed(true);
      if (moved) redeem.reset();
      again();
    });
  };
  return {
    code, field, send, refused, redeemed,
    busy: redeem.busy,
    held: redeem.held !== null,
    /** What is wrong with the field's code: nothing typed, or just refused and not changed since. */
    problem: empty ? 'typeFirst' as const : refused && !edited ? 'refused' as const : null,
    /** What became of the send, with its details, where the field does not say it. */
    outcome: redeem.outcome && redeem.outcome.kind !== 'done' && !refused ? { kind: redeem.outcome.kind, error: refusal(redeem.outcome) } : null,
    type: (v: string) => { setCode(v); setEmpty(false); setEdited(true); },
    check: () => void redeem.check().catch(() => false),
    /** To the field, from the top of a page where the offers stand between. */
    jump: () => field.current?.focus(),
  };
}
type Invite = ReturnType<typeof useInviteCode>;

/** The code's field and its button. `beside`: under the offers, where the title over it stands for its label. On a phone
 *  the field gives way and the button stays beside it, in every language (as on Home). */
function InviteCode({ invite, beside }: { invite: Invite; beside: boolean }) {
  const t = useStrings(strings);
  const narrow = useContainerNarrow(640);
  return (
    <>
      <FieldRow gap={2} wrap={!(narrow && hostEnv().browserPage === true)}>
        <TextField
          {...(beside ? { 'aria-label': t('zero.invite.label') } : { label: t('zero.invite.label') })}
          width="md"
          value={invite.code}
          onChange={invite.type}
          onEnter={invite.send}
          errorMessage={invite.problem ? t(`zero.invite.${invite.problem}`) : undefined}
          focusOnError
          inputRef={invite.field}
        />
        <Button variant={beside ? 'secondary' : 'primary'} busy={invite.busy} onPress={invite.send}>{t('zero.invite.go')}</Button>
      </FieldRow>
      {invite.outcome && <OutcomeBanner kind={invite.outcome.kind} error={invite.outcome.error} onCheck={invite.check} />}
    </>
  );
}

export interface NoServerProps {
  kind: NoServerKind;
  /** When a hold ends, when the server said (ISO time). */
  releaseAt: string | null;
  /** A read of the setup is out. */
  busy: boolean;
  again: () => void;
  invite: Invite;
  out: ReturnType<typeof useOut>;
}

/** Draw the state: its words and controls, the offers, and the code where one helps this account. */
export function NoServer({ kind, releaseAt, busy, again, invite, out }: NoServerProps) {
  const t = useStrings(strings);
  const sells = useSells(true);
  const narrow = useContainerNarrow(640);
  const { haveCode } = useOfferWords();
  const start = kind === 'invite' || kind === 'unavailable';
  // On a web page the accent stands at the offers alone. In a terminal the state's words and controls push them down, so
  // the first offer's button leads that row. Without such a row (a code asked for, no free server) it has no place.
  const buy = useFirstOffer(hostEnv().browserPage !== true && sells && !start && !ON_HOME.includes(kind));
  // Neither a free nor a paid server here: the kit's line says so, and where to look.
  if (kind === 'unavailable' && !sells) return <FreePlanAvailability mode="unavailable" destinations={availabilityLinks} onRefresh={again} />;
  // Asked for a code, or refused a free server: a code is a way in. With nothing on sale here it is the only one.
  const asked = kind === 'invite' || kind === 'reviewDenied';
  const controls = [
    buy && <LinkButton key="buy" variant="primary" literal iconEnd="arrow-right" href={buy.href}>{buy.label}</LinkButton>,
    HOME.includes(kind) && <HomeWay key="home" kind={kind} primary={ON_HOME.includes(kind)} onHome={out.has.home ? () => out.home() : undefined} />,
    IN_LINE.includes(kind) && out.has.guide && <Button key="guide" variant="secondary" icon="guide" onPress={() => out.guide()}>{t('zero.waiting.guide')}</Button>,
    IN_LINE.includes(kind) && hostEnv().browserPage === true && <StarBeside key="star" />,
    // A review or a refused check: questions go to Support.
    (kind === 'checkRefused' || kind === 'review') && out.has.support && <Button key="support" variant="secondary" onPress={() => out.support()}>{t('zero.support')}</Button>,
    AGAIN.includes(kind) && <Button key="again" variant="secondary" icon="reload" busy={busy} onPress={again}>{t('zero.retry')}</Button>,
    AWAY.includes(kind) && <Reread key="reread" onPress={again} busy={busy} />,
  ].filter(Boolean);
  return (
    <GetServer
      title={t(start ? (sells ? 'zero.buy.title' : 'zero.invite.title') : `zero.${kind}.title`)}
      body={start ? undefined : kind === 'waiting' ? <>{t('zero.waiting.body')} {t('zero.waiting.email')}</>
        : t(kind === 'heldClaim' && hostEnv().browserPage === true ? 'zero.heldClaim.plans' : `zero.${kind}.body`)}
      closed={kind === 'unavailable'}
      accent={!ON_HOME.includes(kind) && !buy}
      intro={IN_LINE.includes(kind) ? 'queue' : start || kind === 'reviewDenied' ? undefined : 'other'}
      invite={asked && !invite.held ? <InviteCode invite={invite} beside={sells} /> : undefined}
      inviteRefused={invite.refused}
    >
      {/* On a phone the two offers stand under each other, over the code: one press goes to its field (as on Home). */}
      {asked && sells && narrow && !invite.held && hostEnv().browserPage === true && <Row><TextButton literal onPress={invite.jump}>{haveCode}</TextButton></Row>}
      {kind === 'held' && releaseAt && <RowNote>{t('zero.held.until', { time: formatDateTime(releaseAt) })}</RowNote>}
      {controls.length > 0 && <Row gap={2} wrap>{controls}</Row>}
      <CheckHandoff kind={kind} />
    </GetServer>
  );
}
