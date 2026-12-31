// A whole page of an account with no server yet (Computers, Bots): the same two offers as Home's setup card, with the
// page's own title over them and the invite code as the other way in under them. One card, one left edge, web and
// terminal. It sells nothing itself: the offers' buttons open the lists (Offers.tsx), and the code's field and its send
// are the page's (`invite`), or Home's.
// Where nothing is on sale here, or this session may not buy (a framed page, a login without the permission), the
// offers go and the state's own words and controls stay, so the card always has a way forward.
// The page decides when it shows (computers/parts/NoServer.tsx, bots/parts/NeedServer.tsx).
import { hostEnv } from '@core';
import { LinkButton, Row, RowNote, Stack, Widget, usePageLink, useShellData, useStrings } from '@kit';
import { PLANS_PATH } from '@kit/plansAddress';
import type { ReactNode } from 'react';
import { links as home } from '../home/links';
import { Arrival } from './arrival';
import { Offers, OrInvite, useOfferWays, useOnSale, type OffersProps } from './Offers';
import { WaitPicture } from './WaitPicture';
import css from './GetServer.module.css';
import strings from './strings.en.json';

/** Whether the page can show the offers: this session may buy here, and something is on sale. */
export function useSells(show: boolean): boolean {
  const mayBuy = useOfferWays().any && show;
  return useOnSale(mayBuy) && mayBuy;
}

export interface GetServerProps {
  /** What the person came for, or the state of their free server, in the page's words. */
  title: string;
  /** One line under it. Absent: the offers' own, or what a code gives where nothing is on sale. */
  body?: ReactNode;
  /** The Free plan is not open to this account: the line says so. */
  closed?: boolean;
  /** The state's own controls, between that line and the offers (Check again, Open Support). */
  children?: ReactNode;
  /** The offers hold the page's one accent. Off while the state's own next step does (a check, a claim). */
  accent?: boolean;
  /** Words over the cards where the title speaks of something else (Offers.tsx). */
  intro?: OffersProps['intro'];
  /** The invite code, where one helps this account: the page's field and button, or `home` for a button to Home's. */
  invite?: ReactNode | 'home';
  /** A code was just refused: what to do about it stands in place of what a code gives. */
  inviteRefused?: boolean;
  /** In a page's list area, a column that would squeeze the card: it keeps its own height. */
  inList?: boolean;
}

/** Draw the card: title, line, controls, the two offers, "or", the invite code. */
export function GetServer({ title, body, closed = false, children, accent = true, intro, invite, inviteRefused = false, inList = false }: GetServerProps) {
  const t = useStrings(strings);
  const sells = useSells(true);
  const homeLink = usePageLink('home');
  // The code's field stands on top of the plans, in every realm. A terminal has it on the first page, in All realms: from one realm the
  // link leads there (as the kit's FreePlanAvailability).
  const all = useShellData().realmId === 'all';
  const onPlans = usePageLink('plans')?.kind === 'hub' && hostEnv().browserPage === true;
  const homeHref = onPlans ? PLANS_PATH : homeLink?.kind === 'hub' ? `${home.setup}${all ? '' : '&open_realm=all'}` : homeLink?.href;
  const code = invite === 'home'
    ? homeHref && <Row><LinkButton variant={sells ? 'secondary' : 'primary'} iconEnd="arrow-right" href={homeHref}>{t(onPlans ? 'plans.code' : 'go.code')}</LinkButton></Row>
    : invite;
  const line = body ?? t(closed ? 'offer.unavailable' : sells ? 'offer.body' : 'offer.code');
  // On the list for a free server: a picture at the end of the words and their buttons, over the paid servers.
  const waits = intro === 'queue' && hostEnv().browserPage === true;
  const content = (
    <>
      {!waits && children}
      {sells && <Offers accent={accent} intro={intro} />}
      {sells && code && <OrInvite note={inviteRefused ? t('now.blocked.inviteFailed') : undefined} />}
      {code}
    </>
  );
  if (hostEnv().browserPage !== true) return <Widget size="l" fit title={title}><Stack gap={3}><RowNote>{line}</RowNote>{content}</Stack></Widget>;
  const card = <Arrival milestones={false} title={title} description={line} stage={{ kind: 'choose', mode: 'unavailable' }} scene={sells ? 'offers' : undefined}
    {...(waits ? { picture: <WaitPicture />, under: children } : {})}>{content}</Arrival>;
  return inList ? <div className={css.whole}>{card}</div> : card;
}