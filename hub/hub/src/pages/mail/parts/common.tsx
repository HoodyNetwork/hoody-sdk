// What every Email screen shares: the account-wide reads (usage, account, mailboxes, offered domains), the session's
// limits (token leaves, a realm-limited key), the refusal words, the limit and entitlement bands, and the held-write band
// (a write that may have gone through: Check again only reads, Stop tracking is warned).
import { Area, ThingTiles } from '@kit/look';
import { EmptyPicture } from '@kit/states/EmptyPicture';
import desk from './MailDesk.module.css';
import { errorInfo, hostEnv, isFramed, useFreePlanStatus, useCan, useRealms, type FreePlanStatus } from '@core';
import kitStates from '@kit/states/strings.en.json';
import { links as billing } from '../../billing/links';
import { artMailbox, TextButton, Band, Button, Drawing, errorSentence, FirstUseState, followPageLink, formatDateTime, HeldBand, LinkButton, NoAccessState, ownerStep, PageLinkTo, showErrorToast, showToast, useGo, useIsPhone, usePageLink, useSearchParam, useShellData, useStrings, useWordsKept } from '@kit';
import { links as homeLinks } from '../../home/links';
import { OPEN_REALM_KEY } from '../../realms/links';
import { links as supportLinks } from '../../support/links';
import { source, useAllPages, useWrite, type Write, type WriteResult } from '../data';
import { allows, freeServerMailboxes, freeServerSends, limitState, needsServer, pauseOf, receiveOnly, type LimitKey, type MailAccount, type Mailbox, type PlatformDomain, type Usage } from '../logic';
import strings from '../strings.en.json';
import { manageOff } from './access.pure';
import { MailPitch } from './MailPitch';
import pitchStrings from './pitch.strings.en.json';
import { Upgrade, UpgradeButton, useUpgrade } from './upgrade';
import { WayOn } from './WayOn';

export { Upgrade, UpgradeButton };

type T = ReturnType<typeof useStrings<typeof strings>>;

/** What a screen is for, as its header's sentence. Not on a phone: there it pushes the create button below the title and
 *  the list 80 px down, for a screen whose name nearly says it. */
export function usePurpose(sentence: string): { subtitle?: string } {
  return useIsPhone() ? {} : { subtitle: sentence };
}

/** The refusal codes this page has its own sentence for (refusal.<CODE>). */
const REFUSALS = new Set([
  'MAIL_ADDRESS_UNAVAILABLE', 'MAIL_ALL_RECIPIENTS_OPTED_OUT', 'MAIL_CHECK_TOO_SOON', 'MAIL_DESTINATION_REFUSED', 'MAIL_DESTINATION_UNCONFIRMED',
  'MAIL_DOMAIN_IN_USE', 'MAIL_DOMAIN_NOT_CLAIMABLE', 'MAIL_DOMAIN_NOT_VERIFIED', 'MAIL_EXPORT_RUNNING', 'MAIL_EXTERNAL_SENDING_NOT_AVAILABLE', 'MAIL_FEATURE_NOT_INCLUDED', 'MAIL_FEATURE_UNAVAILABLE',
  'MAIL_FORWARDING_NOT_AVAILABLE', 'MAIL_FORWARDING_SUSPENDED', 'MAIL_FORWARD_LOOP', 'MAIL_FROM_NOT_ALLOWED', 'MAIL_HOOKS_SUSPENDED', 'MAIL_HOOK_TARGET_INVALID', 'MAIL_INTERNAL_ONLY', 'MAIL_LIMIT_REACHED',
  'MAIL_MAILBOX_CHANGED', 'MAIL_MESSAGE_TOO_LARGE', 'MAIL_NAME_ACCOUNT_SCOPE', 'MAIL_OPTOUT_NOT_REMOVABLE', 'MAIL_PGP_PRIVATE_KEY_REFUSED', 'MAIL_PLATFORM_DOMAIN_NOT_AVAILABLE', 'MAIL_REPLY_FROM_CHANGED', 'MAIL_REPLY_ONLY',
  'MAIL_SENDING_SUSPENDED', 'MAIL_SEND_LIMIT_REACHED', 'MAIL_SETTINGS_SYNCING', 'MAIL_STORAGE_FULL', 'MAIL_SUBDOMAIN_CHANGE_TOO_SOON', 'MAIL_TOO_MANY_RECIPIENTS',
  // Already there, not possible any more, or to be confirmed once more: the kit's general words for a conflict ("It
  // changed in the meantime. Check the current state…") send the person round in a circle (refusals.words.test.ts).
  'MAIL_ALLOW_NOW_FORWARDS', 'MAIL_DESTINATION_EXISTS', 'MAIL_EXPORT_NO_ROOM', 'MAIL_HOOK_SECRET_ROTATING', 'MAIL_MAILBOX_NOT_ACTIVE', 'MAIL_PGP_KEY_EXISTS', 'MAIL_RULE_EXISTS', 'MAIL_SEND_NOT_CANCELABLE',
  'MAIL_TARGET_NOW_SHARED', 'MAIL_UPLOAD_IN_USE',
  // Sharing (a project's people read).
  'PROJECT_NOT_FOUND',
]);

/** A new mailbox refused for the mailbox count (409 MAIL_LIMIT_REACHED on max_mailboxes): the plan read before the press
 *  is stale, so the page reads it again whatever the ceiling was. */
export function mailboxCapRefused(r: Pick<WriteResult, 'code' | 'refusalData'>): boolean {
  return r.code === 'MAIL_LIMIT_REACHED' && r.refusalData?.limit?.[0] === 'max_mailboxes';
}
/** A new mailbox refused on a no-server plan whose mailbox ceiling was set to zero, and a free server's plan has
 *  mailboxes (409 MAIL_LIMIT_REACHED on max_mailboxes, plan no_server, unlocked_by free, max 0: the fields the create
 *  route keeps): the page's own words for it, never the API's text; null for any other refusal. The ordinary no-server
 *  plan has a mailbox, so its refusal for a second one (max 1) is not this; a refusal without a valid `max` is not either,
 *  and a key limited to one realm is told no plan, so its refusal keeps the plan's general words. */
export function noServerRefusal(t: T, r: Pick<WriteResult, 'code' | 'refusalData'>): string | null {
  const d = r.refusalData;
  return mailboxCapRefused(r) && d?.tier?.[0] === 'no_server' && d.unlocked_by?.[0] === 'free' && d.max?.[0] === '0' ? t('limit.serverNeeded') : null;
}
/** How this account can be pointed at a free server (the plan fact `unlocked_by: free` is the API's; whether THIS
 *  account can get one is the owner read's `offer`): `true` = Get your free server (Home is here),
 *  `'words'` = it can, but this load serves no Home (said in words), `false` = it can't, it isn't known, or the account
 *  waits for one already or first needs an invite code: no free promise. */
export type FreeWay = boolean | 'words';
export function useFreeServerWay(): FreeWay {
  const go = useFreeServer();
  const { status } = useFreePlanStatus();
  if (waitsForServer(status) || needsCode(status)) return false;
  return go ? true : status?.offer === true ? 'words' : false;
}
/** A new mailbox refused on a no-server plan at a ceiling above zero that a free server's plan raises (unlocked_by free,
 *  a valid `max` above 0): "Get your free server for more mailboxes" (said without the way there where this load serves
 *  no Home); null for any other refusal, and for an account that can't get a free server (`way` false: callers pass
 *  `useFreeServer() !== null`, which is false for it), so it keeps the plan's general words. */
export function freeMailboxesRefusal(t: T, r: Pick<WriteResult, 'code' | 'refusalData'>, way: FreeWay): string | null {
  const d = r.refusalData;
  const max = d?.max?.[0];
  return way !== false && mailboxCapRefused(r) && d?.tier?.[0] === 'no_server' && d.unlocked_by?.[0] === 'free' && max !== undefined && max !== '0'
    ? t(way === true ? 'freeServer.mailboxes' : 'freeServer.mailboxesNoHome') : null;
}
/** Why the person can't send, when their own sending mode is `none`: receive only, with the free server as the way on
 *  when the API names it and the account can get one (said without a way there where this load serves no Home); any
 *  other plan without sending (a custom setting, no unlock) and an account that can't get a free server keep the plan's
 *  general words. */
export function receiveOnlyText(t: T, u: Usage | null | undefined, way: FreeWay): string {
  if (!freeServerSends(u) || way === false) return t('compose.offPlan');
  return t(way === true ? 'freeServer.receiveOnly' : 'freeServer.receiveOnlyNoHome');
}

/** The page's sentence for a refusal, or null (the kit's words then). Email as a whole not answering has one sentence, the
 *  kit's (the lists show it too): given here as text, for the places that would say "could not be sent" without it. */
export function refusalText(t: T, code: string | undefined | null): string | null {
  if (code === 'MAIL_UNAVAILABLE') return errorSentence(errorInfo({ code, status: 503 }));
  return code && REFUSALS.has(code) ? t(`refusal.${code}` as never) : null;
}

/**
 * Tells the person what a write answered. Done: nothing here (true; the screen shows the change, and a caller whose
 * change would not show adds its own toast). Refused: the page's sentence for its code, or the kit's words (`say`: this
 * write's own sentence for a code, ahead of the page's). May have gone through: the kit's unknown toast with Check again
 * (only reads). Cancelled by the person (the second-factor prompt closed): nothing, as nothing went wrong.
 */
export function tell(t: T, title: string, r: WriteResult, check?: () => Promise<unknown>, say?: (code: string) => string | null): boolean {
  if (r.outcome === 'done') return true;
  if (r.cancelled) return false;
  const own = r.outcome === 'failed' ? (say?.(r.code ?? '') ?? refusalText(t, r.code)) : null;
  if (own) showToast({ title, body: own, tone: 'error', id: `mail-${r.code ?? ''}` /* noDetails: the refusal's own words are the body; nothing more to show */ });
  else showErrorToast(title, r, check ? { check: { ...(r.from ? { from: r.from } : {}), label: t('held.check'), onAction: () => check() } } : {});
  return false;
}

/** Everything the screens read about the account and this session. */
export interface MailCtx {
  readonly usage: Usage | undefined;
  readonly usageError: unknown;
  readonly account: MailAccount | undefined;
  /** The account read was refused unsent: a key limited to one realm (account screens read-only or hidden). */
  readonly realmLimited: boolean;
  /** The account read failed and holds no answer (read again on a later mount, it stays failed until one comes). Never
   *  for a key limited to one realm, which does not read it. */
  readonly accountFailed?: boolean;
  readonly mailboxes: readonly Mailbox[] | undefined;
  /** Every mailbox was read (no page left out by the page bound): only then can a list of them be confirmed. */
  readonly mailboxesComplete: boolean;
  readonly mailboxesError: unknown;
  readonly domains: readonly PlatformDomain[] | undefined;
  /** The offered domains' read failed (undefined while it has not). */
  readonly domainsError: unknown;
  /** The offered domains' read failed and its Try again is reading them again (none on hand yet). */
  readonly domainsRetrying: boolean;
  readonly canRead: boolean;
  /** False also while the account is frozen or being deleted (`stopped`): it takes no writes then. */
  readonly canManage: boolean;
  readonly canSend: boolean;
  /** The account is frozen or being deleted: mail stays readable, nothing can be changed or sent. */
  readonly stopped: 'frozen' | 'purging' | undefined;
  readonly loading: boolean;
  refetch(): void;
  /** Reads every page of mailboxes again; settles once the fresh pages are in. */
  refetchMailboxes(): Promise<unknown>;
  /** Reads the offered domains again (only them): DomainsFailed's Try again. */
  refetchDomains(): Promise<unknown>;
}

/** Whether the section strip leads the content: wherever the rail is not drawn, so every section stays one press away.
 *  Narrow, a mailbox, domain or webhook screen leads back through its breadcrumbs instead, and an open email through its
 *  way back to the list (the reader keeps the height); wider, an open email that pushed the rail aside keeps the strip. */
export function sectionStrip(o: { narrow: boolean; readerFirst: boolean; subObject: boolean; emailOpen: boolean }): boolean {
  return o.readerFirst || (o.narrow && !o.subObject && !o.emailOpen);
}

/** Why Compose waits for the mailboxes: while they load, or when their read did not answer and none are on hand
 *  (whatever the other reads did); undefined once they are read. A later re-read that fails keeps the mailboxes of the
 *  last good read, so Compose stays on. */
export function composeWait(t: T, ctx: Pick<MailCtx, 'loading' | 'mailboxesError' | 'mailboxes'>): string | undefined {
  return ctx.loading ? t('mailboxes.reading') : ctx.mailboxesError && ctx.mailboxes === undefined ? t('compose.notLoaded') : undefined;
}
export function useMailCtx(): MailCtx {
  // A key pinned to one realm never asks for the account-wide settings (core refuses them unsent on such a key).
  const { pinned } = useRealms();
  const realmLimited = pinned !== null && pinned !== 'all';
  const usage = source.useQuery<Usage>('usage');
  const account = source.useQuery<MailAccount>('account', undefined, { enabled: !realmLimited });
  // Every page of mailboxes: a shared mailbox past the first page must still carry its own role.
  const mailboxes = useAllPages<Mailbox, undefined>('mailboxes', undefined);
  const domains = source.useQuery<readonly PlatformDomain[]>('platformDomains');
  // The offered domains' read has failed at least once (for this account): from then on reading them again is the
  // failed band's own progress, never the page's loading. A read again of a failed read with no data is `pending` again
  // (TanStack), and the page's skeleton would unmount an open drawer with what was typed in it.
  const domainsFailedOnce = domains.errorUpdateCount > 0;
  const canRead = useCan('mail.read');
  const st = account.data?.state;
  const stopped = st === 'frozen' || st === 'purging' ? st : undefined;
  const canManage = useCan('mail.manage') && stopped === undefined;
  const canSend = useCan('mail.send') && stopped === undefined;
  return {
    stopped,
    usage: usage.data,
    usageError: usage.error,
    account: account.data,
    accountFailed: !realmLimited && account.data === undefined && account.errorUpdateCount > 0,
    realmLimited,
    mailboxes: mailboxes.data,
    mailboxesComplete: mailboxes.data !== undefined && !mailboxes.capped,
    mailboxesError: mailboxes.error ?? undefined,
    domains: domains.data,
    domainsError: domains.error ?? undefined,
    domainsRetrying: domains.data === undefined && domainsFailedOnce && domains.isFetching,
    canRead,
    canManage,
    canSend,
    // The offered domains too: without them a not-offered account would flash the first-use step (mailNotYet).
    loading: usage.isPending || mailboxes.isPending || (domains.isPending && !domainsFailedOnce) || (!realmLimited && account.isPending),
    refetch: () => {
      void usage.refetch();
      if (!realmLimited) void account.refetch();
      void mailboxes.refetch();
      void domains.refetch();
    },
    refetchMailboxes: () => mailboxes.refetch(),
    refetchDomains: () => domains.refetch(),
  };
}

/**
 * Whether Email is not offered to this account yet (not on the activation pilot): mail was never activated, the API
 * lists no domain to start on, and there is no mailbox. Activate would only be refused (403
 * MAIL_PLATFORM_DOMAIN_NOT_AVAILABLE), so the page says so calmly instead of offering a first step. False while any of
 * the three reads is out, or for a key pinned to one realm (it never reads the account).
 */
export function mailNotYet(ctx: Pick<MailCtx, 'account' | 'domains' | 'mailboxes'>): boolean {
  return ctx.account?.state === 'none' && ctx.domains !== undefined && ctx.domains.length === 0 && ctx.mailboxes !== undefined && ctx.mailboxes.length === 0;
}

/** The calm state of an account Email is not offered to yet (see mailNotYet): not an error, nothing to press. */
export function NotYetState() {
  const t = useStrings(strings);
  return <NoAccessState icon="inbox" title={t('notYet.title')} body={t('notYet.body')} />;
}

/** The offered domains' read failed and none are on hand (also while its Try again reads them again): a first mailbox
 *  has nowhere to go until they are read. */
export const domainsDown = (ctx: Pick<MailCtx, 'domains' | 'domainsError'> & Partial<Pick<MailCtx, 'domainsRetrying'>>): boolean =>
  (Boolean(ctx.domainsError) || ctx.domainsRetrying === true) && ctx.domains === undefined;

/** The offered domains could not be read: a band says so, with its details and Try again (nothing while they are read
 *  or still reading). A band, not a data state: it sits above a drawer's fields or alone on the first-use screen.
 *  Try again reads only the domains, with its progress on the button: the band stays while they are read again, and
 *  the screen (an open drawer with what was typed) stays as it is. */
export function DomainsFailed() {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  if (!domainsDown(ctx)) return null;
  return (
    <Band tone="danger" error={ctx.domainsError} actions={<Button size="sm" icon="reload" busy={ctx.domainsRetrying} onPress={() => void ctx.refetchDomains()}>{t('list.moreAgain')}</Button>}>
      {t('domains.failed')}
    </Band>
  );
}

/** Whether a role may do a level of thing on a shared mailbox (owner does everything; an unknown mailbox nothing). A
 *  send from a shared mailbox is checked against the person's own sending mode and holds as well as the owner's. */
export function roleAllows(role: Mailbox['role'] | undefined, need: 'read' | 'edit' | 'delete' | 'owner'): boolean {
  if (role === undefined || role === 'other') return false;
  if (role === 'owner') return true;
  const rank = { read: 1, edit: 2, delete: 3, owner: 4 } as const;
  return rank[role] >= rank[need];
}

/** An active mailbox of another owner the person may send from (heldEverywhere: their own low-pool pause leaves it). */
export function sharedToSendFrom(mailboxes: readonly Pick<Mailbox, 'state' | 'role'>[] | undefined): boolean {
  return (mailboxes ?? []).some((m) => m.state === 'active' && m.role !== 'owner' && roleAllows(m.role, 'edit'));
}

// Why a change or a send is off (the account's state, then the key): in a pure module the page anatomy rule follows.
export { manageOff, sendOff } from './access.pure';

/** What a pause of outgoing email says, everywhere the same (the band of every Email page and Compose). A pause of
 *  everybody, or of the send pool, says so, that the account is fine, and offers no support (nobody there can lift it
 *  for one person); the account's own pause names its reason and what happens next, with the way to support. */
export function pauseWords(t: T, ctx: Pick<MailCtx, 'usage' | 'account'>): { readonly text: string; readonly tone: 'warn' | 'danger'; readonly support: boolean } | null {
  const pause = pauseOf(ctx.usage, ctx.account);
  if (pause === undefined) return null;
  if (pause !== 'account') return { text: t(`sus.${pause}`), tone: 'warn', support: pause === 'unsure' };
  const why = ctx.usage?.sending.reasonCode;
  // A ban or a deletion is not lifted by a review: only its reason.
  const text = susText(t, why);
  return { text: why === 'ban' || why === 'deletion' ? text : `${text} ${t('sus.next')}`, tone: 'danger', support: true };
}

/** The band of every Email page while nothing can be sent: the account is frozen or being deleted (mail reads, every
 *  write is off, support is one press away), else outgoing email is paused (pauseWords). Nothing otherwise. */
export function StoppedBand() {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const support = <PageLinkTo href={supportLinks.newTicket}>{t('sus.ask')}</PageLinkTo>;
  if (ctx.stopped !== undefined) return <Band tone="warn" icon="warn" actions={support} /* noDetails: a state of the account, not a failed request */>{t(`account.stopped.${ctx.stopped}`)}</Band>;
  const pause = pauseWords(t, ctx);
  if (pause === null) return null;
  return <Band tone={pause.tone} icon="warn" actions={pause.support ? support : undefined} /* noDetails: a state of outgoing email, not a failed request */>{pause.text}</Band>;
}

/** The way to the free server: Home's free-server panel (claim, check, invite code or the list, whatever the account's
 *  state is), as the Computers page's empty state leads there. Nothing where this load serves no Home. */
export function useFreeServer(): (() => void) | null {
  const { status } = useFreePlanStatus();
  const home = usePageLink('home');
  const go = useGo();
  if (!home || !status?.offer) return null;
  return () => (home.kind === 'hub' ? go(homeLinks.setup) : followPageLink(home, go));
}

/** The account asked for its free server and waits (in line, or held up): there is nothing to get now, only where it stands. */
function waitsForServer(status: FreePlanStatus | undefined): boolean {
  const step = status && ownerStep(status);
  return step === 'queue' || step === 'status';
}
/** A free server only with an invite code: the paid ones are the way on, and the code is asked for beside them. */
function needsCode(status: FreePlanStatus | undefined): boolean {
  return !!status && ownerStep(status) === 'invite';
}
/** The words on the way to the free server: "Get your free server", "Free server status" for an account that waits, or
 *  "Have an invite code?" for one that needs a code first. */
export function useFreeServerWord(): string {
  const t = useStrings(strings);
  const k = useStrings(kitStates);
  const { status } = useFreePlanStatus();
  return waitsForServer(status) ? k('availability.status') : needsCode(status) ? k('availability.code') : t('freeServer.get');
}

/** The way to the free server as a band's button (Home's free-server panel); nothing where this load serves no Home. */
export function FreeServerButton({ beside }: { /** Where an email is half written: Home opens beside it, and this reads the limits again on the return. */ beside?: () => unknown } = {}) {
  const word = useFreeServerWord();
  const get = useFreeServer();
  if (!get) return null;
  if (beside) return <WayOn href={homeLinks.setup} onBack={beside}>{word}</WayOn>;
  return <Button size="sm" onPress={get}>{word}</Button>;
}

/** Mail usage establishes a requirement, never permission to claim. */
export function MailServerChoice({ receiveOnly = false }: { receiveOnly?: boolean } = {}) {
  const t = useStrings(strings);
  const { status, active, refresh, pending } = useFreePlanStatus();
  // What the account lacks: a mailbox on a plan set to none, or sending on the receiving plan.
  const lead = t(receiveOnly ? 'limit.receiveOnlyServer' : 'limit.serverNeeded');
  const destination = usePageLink('billing');
  const plans = useCan('financial.subscriptions.purchase');
  const metal = useCan('financial.server_rental.rent_servers');
  const word = useFreeServerWord();
  const free = useFreeServer();
  const code = needsCode(status);
  if (!active) return <Band>{lead}</Band>;
  // First paint: the requirement alone until the owner read answers (no "Checking" block, no links that may change).
  if (!status && pending) return <Band tone="neutral" icon="info" /* noDetails: a state of the account's plan, not a failed request */>{lead}</Band>;
  if (!status?.offer || code) {
    // A server is there (its own link and a read again); else one button to the list of paid servers, as everywhere an
    // account has none (the kit's FreePlanAvailability). A read that failed says so and is read again.
    const there = status?.next?.kind === 'replacing' ? 'replacing' as const : status?.holding ? 'owned' as const : null;
    const said = there ?? (status ? null : 'unknown' as const);
    const open = !!destination && !isFramed();
    const href = !open ? null : there ? billing.subscriptions : plans ? billing.plans : metal ? billing.servers() : null;
    return <Band tone="neutral" icon="info" actions={<>
      {href ? <LinkButton size="sm" variant="secondary" href={href}>{t(there ? 'choice.servers' : 'choice.get')}</LinkButton> : null}
      {code && free ? <TextButton onPress={free}>{word}</TextButton> : null}
      {said ? <TextButton onPress={() => void refresh()}>{t(there ? 'choice.refresh' : 'choice.retry')}</TextButton> : null}
    </>}>
      {lead}{said ? <> {t(`choice.${said}`)}</> : null}{href || there ? null : <> {t('choice.noLinks')}</>}
    </Band>;
  }
  return <Band tone="neutral" icon="info" actions={<FreeServerButton />}>{lead}</Band>;
}

/** The calm band of a receiving account that a free server would let send (freeServerSends: the API names the free
 *  server's plan as the one that unlocks sending): "Receive only", with Get your free server (in words where this load
 *  serves no Home). Nothing for any other plan or a plan not told, nothing for an account that can't get a free server
 *  (no free promise: it gets the paid choices), nothing while the account
 *  is paused or its sending held (their own bands speak then), and nothing beside the first step of a plan whose
 *  mailbox ceiling is zero (its mailbox band carries the next step). */
export function ReceiveOnlyBand() {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const way = useFreeServerWay();
  const { pending } = useFreePlanStatus();
  if (ctx.stopped !== undefined || ctx.usage?.sending.held === true || !freeServerSends(ctx.usage)) return null;
  // Nothing until the owner read answers: the band then says the free server or the paid choices, never both in turn.
  if (way === false && pending) return null;
  if (needsServer(ctx.usage) && ctx.mailboxes?.length === 0) return null;
  // No free server for this account (or not known yet): receive only, with the paid choices as the way to send.
  if (way === false) return <MailServerChoice receiveOnly />;
  return (
    <Band tone="neutral" icon="info" actions={<FreeServerButton />} /* noDetails: a state of the account's plan, not a failed request */>
      {receiveOnlyText(t, ctx.usage, way)}
    </Band>
  );
}

/** The band for a count limit that is full or near (nothing while there is room or the count is unknown). A full one with
 *  no upgrade button here says the next step in words. */
export function LimitBand({ usage, k }: { usage: Usage | undefined; k: LimitKey }) {
  const t = useStrings(strings);
  const up = useUpgrade();
  const way = useFreeServerWay();
  const it = usage?.items.get(k);
  // A no-server plan whose mailbox ceiling was set to zero: Email needs a server, with the free server when this account
  // can get one, else the paid choices (MailServerChoice; never "your plan doesn't include mailboxes" with Get more).
  if (k === 'max_mailboxes' && needsServer(usage)) {
    return <MailServerChoice />;
  }
  // The no-server plan's mailboxes used up (or nearly), a free server's plan has more and this account can get one: the
  // count, then the free server as the next step (never Get more, which leads to paid plans); in words where this load
  // serves no Home. An account that can't get one gets the ordinary limit band below (its plan change is the way on).
  if (k === 'max_mailboxes' && freeServerMailboxes(usage) && way !== false) {
    const st = limitState(it);
    const said = t(`limit.${st === 'full' ? 'full' : 'near'}` as never, { used: String(it?.used ?? 0), max: String(it?.effectiveMax ?? it?.max ?? 0), what: t('limit.what.max_mailboxes') });
    const next = [said, t(way === true ? 'freeServer.mailboxes' : 'freeServer.mailboxesNoHome')].join(' ');
    return (
      <Band tone="warn" icon="warn" actions={<FreeServerButton />} /* noDetails: a state of the account, not a failed request */>
        {next}
      </Band>
    );
  }
  // A ceiling of zero: the plan has none of it (never "remove one you no longer use"); the next step is a plan change.
  if (zeroCeiling(usage, k)) {
    const none = t('limit.zero', { what: t(`limit.what.${k}` as never) });
    return (
      <Band tone="neutral" icon="info" actions={<UpgradeButton />}>
        {up === null ? `${none} ${t('ent.next')}` : none}
      </Band>
    );
  }
  const st = limitState(it);
  if (st !== 'full' && st !== 'near') return null;
  const said = t(`limit.${st}` as never, { used: String(it?.used ?? 0), max: String(it?.effectiveMax ?? it?.max ?? 0), what: t(`limit.what.${k}` as never) });
  return (
    <Band tone="warn" /* noDetails: a state of the account or address, not a failed request */ icon="warn" actions={<UpgradeButton />}>
      {/* Full: what to do next is always said (remove one; the plan change is the button, or words where there is none). */}
      {st === 'full' ? `${said} ${t(up === null ? 'limit.nextFull' : 'limit.nextFullUp')}` : said}
    </Band>
  );
}

/** The plan's ceiling for a count is zero (it includes none), whatever the use is known to be. */
const zeroCeiling = (usage: Usage | undefined, k: LimitKey): boolean => {
  const it = usage?.items.get(k);
  return (it?.effectiveMax ?? it?.max) === 0;
};

/** Why a create is off for a count limit, or undefined while there is room. */
export function limitReason(t: T, usage: Usage | undefined, k: LimitKey): string | undefined {
  if (k === 'max_mailboxes' && needsServer(usage)) return t('limit.serverNeeded');
  if (zeroCeiling(usage, k)) return t('limit.zero', { what: t(`limit.what.${k}` as never) });
  return limitState(usage?.items.get(k)) === 'full' ? t('limit.off', { what: t(`limit.what.${k}` as never) }) : undefined;
}

/** The inbox shortcut and the domain screen offer the same action. */
export function addDomainOff(t: T, ctx: MailCtx): string | undefined {
  if (ctx.usage && !allows(ctx.usage, 'custom_domains_allowed')) return t('ent.custom_domains_allowed.off');
  return ctx.realmLimited ? t('tok.realm') : (manageOff(t, ctx) ?? limitReason(t, ctx.usage, 'max_custom_domains'));
}

/** The search value that keeps a create drawer open (`?new=<kind>`), as the drawer's `guardParams`: an address of the same
 *  screen without it (the command palette's "Email webhooks") would take the form away, so it asks before typed words go.
 *  While a create is out most forms name none, so that this page stays free to leave; the forms whose answer or files would
 *  go with them (New webhook, a new email) name it then too, and the step waits. */
export const NEW_PARAM = ['new'] as const;

/** Shows the All realms view, where the account-wide address settings (own domains, the subdomain, removing a domain)
 *  are offered; nothing where this session cannot switch realms (a key pinned to one realm).
 *  `drawer`: pressed inside a drawer kept in the address (?new=<kind>). A direct switch would close that drawer at once,
 *  with what was typed; the shell's ?open_realm=all switch keeps the address, so the same drawer opens again in All
 *  realms. `drawer.keep` saves what was typed first (the page mounts again after the switch), so this switch asks about
 *  no unsaved changes. */
export function ShowAllRealms({ drawer, quiet = false }: { drawer?: { keep?: () => void }; /** Inside a grey line of a form: a link, not a button. */ quiet?: boolean }) {
  const t = useStrings(strings);
  const setRealm = useShellData().setRealm;
  const [asked, setOpenRealm] = useSearchParam(OPEN_REALM_KEY);
  const wordsKept = useWordsKept();
  if (!setRealm) return null;
  const press = () => {
    if (!drawer) return setRealm('all');
    if (drawer.keep) {
      drawer.keep();
      // The address asks for All realms already (the person stayed when the shell asked): nothing switches at this press.
      if (asked !== 'all') wordsKept();
    }
    setOpenRealm('all', { replace: true });
  };
  if (quiet) return <TextButton onPress={press}>{t('realm.showAll')}</TextButton>;
  return <Button size="sm" variant="secondary" icon="realm" onPress={press}>{t('realm.showAll')}</Button>;
}

/** This view lists no mailbox while the account has some (in other realms): mailboxes belong to a realm, the usage count
 *  is account-wide. Only where the view can be switched to All realms (never on All realms or a key pinned to one realm). */
export function boxesElsewhere(ctx: Pick<MailCtx, 'mailboxes' | 'usage' | 'realmLimited'>, allRealms: boolean): boolean {
  return !allRealms && !ctx.realmLimited && ctx.mailboxes !== undefined && ctx.mailboxes.length === 0 && (ctx.usage?.items.get('max_mailboxes')?.used ?? 0) > 0;
}

/** The Mail list with no mailbox in view: the first step (Create mailbox), or, when the account has mailboxes in other
 *  realms, that this realm has none, with the way to see them beside the create. Create mailbox is off while the account
 *  takes no changes or the plan's mailboxes are used up (the page's bands say why). */
export function FirstMailboxState() {
  const t = useStrings(strings);
  const go = useGo();
  const ctx = useMailCtx();
  const elsewhere = boxesElsewhere(ctx, useShellData().realmId === 'all');
  const off = manageOff(t, ctx) ?? limitReason(t, ctx.usage, 'max_mailboxes');
  const create = <Button variant="primary" isDisabled={off !== undefined} disabledReason={off} onPress={() => go('/mail/addresses?new=mailbox')}>{t('empty.mail.action')}</Button>;
  const tp = useStrings(pitchStrings);
  // What the plan lacks stays in sight and says so, without a server and on the free one: only a paid plan has the two. Their pages
  // lead to the plans. A key that is told no plan (one realm) gets no such sentence.
  const needs = (key: LimitKey) => ctx.usage?.items.get(key)?.allowed === false;
  if (hostEnv().browserPage === true) return (
    <div className={desk.start}>
      <div className={desk.first}>
        <EmptyPicture icon="mail" size="md" />
        <h2>{t(elsewhere ? 'empty.realm.title' : 'empty.mail.title')}</h2>
        <p>{t(elsewhere ? 'empty.realm.body' : 'empty.mail.body')}</p>
        <div>{create}{elsewhere ? <ShowAllRealms /> : null}</div>
      </div>
      <Area className={desk.next} sign="bolt" title={t('desk.then')}>
        <ThingTiles items={[
          { id: 'domain', sign: 'web', href: '/mail/domains', name: t('desk.yourDomain'), words: needs('custom_domains_allowed') ? tp('tile.domain') : t('desk.noDomain') },
          ...(ctx.realmLimited ? [] : [{ id: 'hook', sign: 'computer' as const, href: '/mail/hooks', name: t('desk.programs'), words: t('desk.programsNote') }]),
          { id: 'senders', sign: 'shield', href: '/mail/senders', name: t('tab.senders'), words: t('desk.sendersNote') },
          ...(ctx.realmLimited || ctx.usage?.forwarding === 'off' ? [] : [{ id: 'forward', sign: 'plug' as const, href: '/mail/forwarding', name: t('tab.forwarding'), words: needs('forwarding_allowed') ? tp('tile.forward') : t('desk.forwardingNote') }]),
        ]} />
      </Area>
      {ctx.usage?.tier === 'no_server' && receiveOnly(ctx.usage) && ctx.stopped === undefined && ctx.usage.sending.held !== true ? <MailPitch before={<ReceiveOnlyBand />} /> : null}
    </div>
  );
  return (
    <FirstUseState
      icon="inbox"
      picture={<Drawing art={artMailbox} />}
      title={t(elsewhere ? 'empty.realm.title' : 'empty.mail.title')}
      body={t(elsewhere ? 'empty.realm.body' : 'empty.mail.body')}
      action={
        <>
          <Button variant="primary" isDisabled={off !== undefined} disabledReason={off} onPress={() => go('/mail/addresses?new=mailbox')}>{t('empty.mail.action')}</Button>
          {elsewhere ? <ShowAllRealms /> : null}
        </>
      }
    />
  );
}

/** Explain a plan limit on its own screen or in a card above the included choices. */
export function NotIncluded({ feature, size = 'md' }: { feature: string; size?: 'sm' | 'md' }) {
  const t = useStrings(strings);
  // With no upgrade button to press here, the body says where the plan changes.
  const up = useUpgrade();
  const off = t(`ent.${feature}.off` as never);
  return <NoAccessState size={size} title={t('ent.title')} body={up === null ? `${off} ${t('ent.next')}` : off} action={<UpgradeButton lead />} />;
}

/** The band of a write that may have gone through, with Check again (only reads) and Stop tracking: the oldest held
 *  send first; when it settles the next one takes its place. `overlay` is accepted and not read: the
 *  question's name is the one below, and the band's key carries the hold, so a question never outlives its hold.
 *  `dismissOnly`: a write no read can prove (a test call, an emptied trash, a removal whose target is gone either way):
 *  no Check again that could never answer, only the sentence and the same warned Stop tracking (AGENTS.md "Unknown
 *  outcome": "only the warned Dismiss"), never a one-press dismiss. */
export function HeldWrites({ write, text, dismissOnly = false }: { write: Write<never>; text: string; overlay?: string; dismissOnly?: boolean }) {
  const t = useStrings(strings);
  const row = write.held[0];
  if (!row) return null;
  return (
    <HeldBand
      key={row.hold}
      text={dismissOnly ? t('held.noCheckThen', { text }) : text}
      readOnly={false}
      onCheck={() => write.check(row)}
      onDismiss={() => write.stop(row)}
      overlayId="mail-held-stop"
      inFlight={write.checking}
      dismissOnly={dismissOnly}
    />
  );
}

/** A webhook delivery's outcome in words (the log's own words for it). */
export function hookResultWords(t: T, result: string): string {
  return t(`hook.result.${result}` as never);
}

/** A Unix-ms time as a short date and time, with non-breaking spaces: inside a sentence it wraps as one piece, never between the day and the year or the hour and AM. */
export const when = (ms: number | null | undefined): string => (ms == null ? '' : formatDateTime(ms).replace(/ /g, '\u00A0'));

/** The px a state's words need beyond what its pill's metrics count (they draw a little larger): a state is never cut. */
export const STATE_ROOM = 18;

const HOLDS = new Set(['auto_bounce', 'auto_complaint', 'auto_content', 'auto_dbl', 'ip_evidence', 'ban', 'deletion', 'admin']);
/** The suspended band's sentence for a hold's reason (an unknown reason reads as the general one). */
export function susText(t: T, code: string | undefined): string {
  return t(`sus.${code && HOLDS.has(code) ? code : 'other'}` as never);
}

/** Takes a mailbox back while its delete can still be undone: one write for its row in Addresses and its own page. */
export function useRestoreMailbox(): { readonly write: Write<{ id: string }>; readonly restore: (id: string) => Promise<boolean> } {
  const t = useStrings(strings);
  const { refetch } = useMailCtx();
  const write = useWrite<{ id: string }>('mailboxRestore');
  const restore = async (id: string) => {
    const r = await write.run({ id });
    const missing = noServerRefusal(t, r);
    if (missing) refetch();
    return tell(t, t('addr.restoreFailed'), r, () => write.check(), () => missing);
  };
  return { write, restore };
}

/** The person's own mailboxes whose address is on `domain`, live or still being deleted (a deleting mailbox keeps
 *  its address until it is purged, and the API counts it): what removing the domain takes along. */
export function mailboxesOn(mailboxes: readonly Mailbox[], domain: string): Mailbox[] {
  const at = `@${domain.toLowerCase()}`;
  return mailboxes.filter((m) => m.role === 'owner' && (m.state === 'active' || m.state === 'deleting') && (m.address ?? '').toLowerCase().endsWith(at));
}
/** The same set of addresses, in any order. */
export const sameSet = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x) => b.includes(x)) && b.every((x) => a.includes(x));

