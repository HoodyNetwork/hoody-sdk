// The one block for an account with no server, outside the pages that sell one (onboarding GetServer: Home, Computers,
// Bots): one title, one sentence, one button and one quiet link.
//   - a card by default (a page with nothing else to show); `size="sm"` in a drawer, a panel or a picker;
//   - `compact`: a line under something that already has its own title (Home's setup card, Billing's own lists).
// The button opens the list of paid servers. Only an account whose free server has a next step of its own (a claim, the
// check) gets that step as the button, with the paid list beside it. The quiet link leads to the same place, the top of
// the plans (a terminal: the first page): to the field of an invite code where a code helps, or to where the free server
// stands. Nothing here buys, claims or sends.
import type { ReactNode } from 'react';
import { hostEnv, isFramed, useCan, useSetupState } from '@core';
import { usePageLink } from '../../shell/pageLinks';
import { useInShell, useShellData } from '../../shell/context';
import { LinkButton } from '../controls/Button';
import { Link, TextButton } from '../controls/Link';
import { RowNote } from '../data/Display';
import type { IconName } from '../icons';
import { Row } from '../layouts/Stack';
import { useStrings } from '../strings';
import { noServerYet, serverStep, type ServerStep } from './serverStep.pure';
import { EmptyState, type EmptyPlaceKind } from './States';
import strings from './strings.en.json';

interface Props {
  /** What to say; absent, the account's own setup state decides, and `children` show while it asks for no server. */
  mode?: ServerStep;
  /** In a drawer, a panel or a picker. */
  size?: 'sm';
  /** One line, under a title of the place's own. */
  compact?: boolean;
  /** Off where the page around it has a main action of its own (a wizard's Next, Add funds): one accent on a page. */
  accent?: boolean;
  /** `frame`: as wide as the cards around it (EmptyState). */
  place?: EmptyPlaceKind;
  /** What stands around it, so it does not lead there: Billing's own lists right under the line (`plans`, `servers`), the
   *  account's servers it is drawn in (`subscriptions`), or the paid offers (`offers`: only the quiet link is left). */
  here?: 'plans' | 'servers' | 'subscriptions' | 'offers';
  /** What the place needs, in the page's words, true in every state ("Notes live on your computers"). */
  title?: string;
  /** The title is a request ("Get a server for your first Bot"): it stands over the ways to get one. A server that is there
   *  or on its way says so itself instead. */
  request?: boolean;
  /** The place's own mark and sentence, when its title is about something else (the old server ended): the sentence here
   *  follows its own. */
  icon?: IconName;
  body?: string;
  /** The place's own picture (EmptyState). */
  picture?: ReactNode;
  /** The place's own buttons: they come first, and the link here is a quieter one after them. With `compact` the line
   *  stands over that row. */
  action?: ReactNode;
  /** The place's own quiet way beside them, last. */
  also?: ReactNode;
  onRefresh?: () => unknown;
  /** A link was pressed, before it leads there (a panel that covers the page closes itself). */
  onFollow?: (href: string) => void;
  /** Billing's own links, from a page that has them. */
  destinations?: { plans: string; servers: string; subscriptions: string; reservations: string };
  /** What the place shows while no server is asked for. */
  children?: ReactNode;
}

export function FreePlanAvailability(props: Props) {
  return props.mode ? <Block {...props} mode={props.mode} /> : <OwnState {...props} />;
}

/** The account's own step in an empty account, and its read again; null while the place keeps what it shows. `enabled`:
 *  off while the place does not ask (a closed drawer). */
export function useServerStep(enabled = true): { mode: ServerStep; refresh: () => unknown } | null {
  const shell = useShellData();
  const account = useCan('account');
  const inShell = useInShell();
  const empty = enabled && inShell && account && !shell.computersRead && !shell.computers.length;
  const q = useSetupState({ enabled: empty });
  if (!empty) return null;
  const all = shell.realmId === 'all';
  // The answer decides first: a failed background read keeps the last answer. With no answer yet the page shows what
  // it shows today (never a "Checking" block on first paint); only a failed read with no answer at all says so,
  // also while it is read again: a block that mounts for it reads again itself, and would take itself away.
  if (!q.data) return (q.isError || q.errorUpdateCount > 0) && all ? { mode: 'unknown', refresh: q.refetch } : null;
  const mode = serverStep(q.data);
  // In one realm only what is true of the whole account: it has no computer anywhere, or no server to make one on (the
  // older API says the second without the first).
  if (!all && q.data.accountComputers !== false && (q.data.accountComputers === true || !noServerYet(mode ?? undefined))) return null;
  return mode && { mode, refresh: q.refetch };
}

function OwnState(props: Props) {
  const step = useServerStep();
  return step ? <Block {...props} mode={step.mode} onRefresh={step.refresh} /> : <>{props.children}</>;
}

/** A server is there or on its way, or may be (the reservations could not be read): its own link, and a read again. (A
 *  full one asks for another server.) */
const THERE: readonly ServerStep[] = ['replacing', 'paidReserved', 'reservedMore', 'reservedUnread', 'owned', 'preparing', 'paidSetup'];
/** A server that is not ready yet, in an account that waits for it. */
const COMING: readonly ServerStep[] = ['replacing', 'paidReserved', 'preparing', 'paidSetup'];
/** The other steps that have a sentence of their own. */
const SAID: readonly ServerStep[] = ['unavailable', 'unknown', 'queue', 'full'];

function Block({ mode, title: given, request, icon = 'server', body, picture, action, also, size, compact, accent = true, place, destinations, here, onRefresh, onFollow }: Props & { mode: ServerStep }) {
  const t = useStrings(strings);
  const there = THERE.includes(mode);
  const title = request && (there || mode === 'checking') ? undefined : given;
  const billing = usePageLink('billing')?.href;
  const home = usePageLink('home')?.href;
  const plansPage = usePageLink('plans')?.href;
  const onPlans = hostEnv().browserPage === true ? plansPage : undefined;
  const all = useShellData().realmId === 'all';
  const plans = useCan('financial.subscriptions.purchase');
  const metal = useCan('financial.server_rental.rent_servers');
  const owner = useCan('account');
  // While the answer is read: the one line, no links that may change a moment later.
  if (mode === 'checking') return compact ? <RowNote>{t('availability.checking')}</RowNote> : <EmptyState icon="server" size={size} place={place} title={title ?? t('availability.checking')} />;
  const links = billing && !isFramed() && owner ? destinations ?? {
    plans: billing + '?view=plans#plans', servers: billing + '?view=servers',
    subscriptions: billing + '?view=wallet#subscriptions', reservations: billing + '?view=servers&tab=reservations',
  } : null;
  // The list this session may buy from: the shared plans, else the whole machines.
  const list = links && (plans ? links.plans : metal ? links.servers : null);
  // Where the code's field, a claim and the check are (in All realms only): on top of the plans, in a terminal on the first page.
  const top = onPlans ?? home;
  const setup = top && !isFramed() && owner ? `${top}?setup=1${all ? '' : '&open_realm=all'}` : null;
  const own = mode === 'claim' || mode === 'home';
  const homeFirst = own && setup !== null;
  // Drawn in the account's own servers: "Open Your servers" would lead to where the person is.
  const atServers = here === 'subscriptions';
  const message = here === 'offers' || (atServers && mode === 'owned') ? undefined
    : own && (homeFirst || !list) ? t(onPlans ? 'availability.plansNext' : 'availability.home') : there || SAID.includes(mode) ? t(`availability.${mode}` as 'availability.unknown') : undefined;
  const buy = list ? { href: list, label: t('availability.get') } : null;
  const main = there
    ? links && (mode === 'paidReserved' || mode === 'reservedMore' || mode === 'reservedUnread' ? { href: links.reservations, label: t('availability.reservations') } : atServers ? null : { href: links.subscriptions, label: t('availability.servers') })
    : homeFirst ? { href: setup, label: t(mode === 'claim' ? 'availability.claim' : onPlans ? 'availability.goPlans' : 'availability.goHome') } : buy;
  const quiet = homeFirst ? buy
    : mode === 'invite' ? setup && { href: setup, label: t('availability.code') }
    : mode === 'queue' || mode === 'status' ? setup && { href: setup, label: t('availability.status') }
    : null;
  const again = onRefresh && (mode === 'unknown' || there) && <TextButton onPress={() => void Promise.resolve(onRefresh()).catch(() => undefined)}>{t(mode === 'unknown' || mode === 'reservedUnread' ? 'availability.retry' : 'availability.refresh')}</TextButton>;
  // Nothing to press here (a framed page, a session that may not buy, Billing not served): the reason stays, and where to
  // go follows in words.
  const words = main || there || (here && !atServers) ? null : t('availability.noLinks');
  // A server on its way: what comes next, under the block's own title. Under a title of the place's own only a reservation
  // says it (an account may have other computers there).
  const next = mode === 'reservedUnread' ? t('availability.reservedMaybe') : COMING.includes(mode) ? t('availability.whenReady') : undefined;
  const after = words ?? (mode === 'paidReserved' || mode === 'reservedUnread' ? next : undefined);
  const line = after && message ? <><span>{message}</span><br /><span>{after}</span></> : after ?? message;
  const follow = (href: string) => (onFollow ? { onPress: () => onFollow(href) } : {});
  const way = main && <LinkButton variant={there || !accent || action ? 'secondary' : 'primary'} href={main.href} {...follow(main.href)}>{main.label}</LinkButton>;
  if (compact && action) return <>{line && <RowNote>{line}</RowNote>}<Row gap={2} wrap>{action}{way}{again}</Row></>;
  if (compact) {
    const ways = (here === 'offers' ? [quiet] : here && !there ? [] : [main, quiet]).filter((w) => !!w);
    if (!line && !again && ways.length === 0) return null;
    return (
      <Row gap={4} wrap align="center">
        {line && <RowNote>{line}</RowNote>}
        {ways.map((w) => <Link key={w.href} variant="nav" href={w.href} {...follow(w.href)}>{w.label}</Link>)}
        {again}
      </Row>
    );
  }
  return (
    <EmptyState
      icon={icon}
      picture={picture}
      size={size}
      place={place}
      title={title ?? (there && message ? message : t('availability.title'))}
      body={there && !title ? (message ? next : undefined) : body && line ? <><span>{body}</span><br /><span>{line}</span></> : body ?? line ?? (there ? undefined : t('availability.body'))}
      action={action ?? way}
      secondary={(action && way) || quiet || again || also ? <>{action && way}{quiet && <Link variant="nav" href={quiet.href} {...follow(quiet.href)}>{quiet.label}</Link>}
        {/* One button in the block: the read again is words beside it (in a box of its own, so it takes no plate there). */}
        {again && <span>{again}</span>}{also}</> : undefined}
    />
  );
}
