// What every Email screen shares: the account-wide reads (usage, account, mailboxes, offered domains), the session's
// limits (token leaves, a realm-limited key), the refusal words, the limit and entitlement bands, and the held-write band
// (a write that may have gone through: Check again only reads, Stop tracking is warned).
import { useCan, useRealms } from '@core';
import { Band, Button, FirstUseState, formatDateTime, HeldBand, NoAccessState, PageLinkTo, showErrorToast, showToast, useGo, useSearchParam, useShellData, useStrings } from '@kit';
import { OPEN_REALM_KEY } from '../../realms/links';
import { links as supportLinks } from '../../support/links';
import { source, useAllPages, type Write, type WriteResult } from '../data';
import { limitState, type LimitKey, type MailAccount, type Mailbox, type PlatformDomain, type Usage } from '../logic';
import strings from '../strings.en.json';
import { manageOff } from './access.pure';
import { Upgrade, UpgradeButton, useUpgrade } from './upgrade';

export { Upgrade, UpgradeButton };

type T = ReturnType<typeof useStrings<typeof strings>>;

/** The refusal codes this page has its own sentence for (refusal.<CODE>). */
const REFUSALS = new Set([
  'MAIL_ADDRESS_UNAVAILABLE', 'MAIL_ALL_RECIPIENTS_OPTED_OUT', 'MAIL_CHECK_TOO_SOON', 'MAIL_DESTINATION_REFUSED', 'MAIL_DESTINATION_UNCONFIRMED',
  'MAIL_DOMAIN_IN_USE', 'MAIL_DOMAIN_NOT_CLAIMABLE', 'MAIL_DOMAIN_NOT_VERIFIED', 'MAIL_EXPORT_RUNNING', 'MAIL_EXTERNAL_SENDING_NOT_AVAILABLE', 'MAIL_FEATURE_NOT_INCLUDED', 'MAIL_FEATURE_UNAVAILABLE',
  'MAIL_FORWARDING_NOT_AVAILABLE', 'MAIL_FORWARDING_SUSPENDED', 'MAIL_FORWARD_LOOP', 'MAIL_FROM_NOT_ALLOWED', 'MAIL_HOOK_TARGET_INVALID', 'MAIL_INTERNAL_ONLY', 'MAIL_LIMIT_REACHED',
  'MAIL_MESSAGE_TOO_LARGE', 'MAIL_NAME_ACCOUNT_SCOPE', 'MAIL_OPTOUT_NOT_REMOVABLE', 'MAIL_PGP_PRIVATE_KEY_REFUSED', 'MAIL_PLATFORM_DOMAIN_NOT_AVAILABLE', 'MAIL_REPLY_FROM_CHANGED', 'MAIL_REPLY_ONLY',
  'MAIL_SENDING_SUSPENDED', 'MAIL_SEND_LIMIT_REACHED', 'MAIL_SETTINGS_SYNCING', 'MAIL_STORAGE_FULL', 'MAIL_SUBDOMAIN_CHANGE_TOO_SOON', 'MAIL_TOO_MANY_RECIPIENTS', 'MAIL_UNAVAILABLE',
  // Sharing (a project's people read).
  'PROJECT_NOT_FOUND',
]);

/** The page's sentence for a refusal, or null (the kit's words then). */
export function refusalText(t: T, code: string | undefined | null): string | null {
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
  else showErrorToast(title, r, check ? { check: { label: t('held.check'), onAction: () => check() } } : {});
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

/** Whether a role may do a level of thing on a shared mailbox (owner does everything; an unknown mailbox nothing). */
/** Whether the person may send from a mailbox shared with them (active, edit level or more, not their own): it sends
 *  under its owner's plan, so Compose is offered whatever the person's own plan allows (the API checks the owner's). */
export function sendsFromShared(mailboxes: readonly Pick<Mailbox, 'state' | 'role'>[] | undefined): boolean {
  return (mailboxes ?? []).some((m) => m.state === 'active' && m.role !== 'owner' && roleAllows(m.role, 'edit'));
}
export function roleAllows(role: Mailbox['role'] | undefined, need: 'read' | 'edit' | 'delete' | 'owner'): boolean {
  if (role === undefined || role === 'other') return false;
  if (role === 'owner') return true;
  const rank = { read: 1, edit: 2, delete: 3, owner: 4 } as const;
  return rank[role] >= rank[need];
}

// Why a change or a send is off (the account's state, then the key): in a pure module the page anatomy rule follows.
export { manageOff, sendOff } from './access.pure';

/** The band while the account is frozen or being deleted (nothing otherwise): mail reads, every write is off, and
 *  support is one press away. */
export function StoppedBand() {
  const t = useStrings(strings);
  const { stopped } = useMailCtx();
  if (stopped === undefined) return null;
  return (
    <Band tone="warn" icon="warn" actions={<PageLinkTo href={supportLinks.newTicket}>{t('sus.ask')}</PageLinkTo>} /* noDetails: a state of the account, not a failed request */>
      {t(`account.stopped.${stopped}`)}
    </Band>
  );
}

/** The band for a count limit that is full or near (nothing while there is room or the count is unknown). A full one with
 *  no upgrade button here says the next step in words. */
export function LimitBand({ usage, k }: { usage: Usage | undefined; k: LimitKey }) {
  const t = useStrings(strings);
  const up = useUpgrade();
  const it = usage?.items.get(k);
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
  if (zeroCeiling(usage, k)) return t('limit.zero', { what: t(`limit.what.${k}` as never) });
  return limitState(usage?.items.get(k)) === 'full' ? t('limit.off', { what: t(`limit.what.${k}` as never) }) : undefined;
}

/** Shows the All realms view, where the account-wide address settings (own domains, the subdomain, removing a domain)
 *  are offered; nothing where this session cannot switch realms (a key pinned to one realm).
 *  `drawer`: pressed inside a drawer kept in the address (?new=<kind>). A direct switch would close that drawer at once,
 *  with what was typed; the shell's ?open_realm=all switch keeps the address, so the same drawer opens again in All
 *  realms. `drawer.keep` saves what was typed first (the page mounts again after the switch). */
export function ShowAllRealms({ drawer }: { drawer?: { keep?: () => void } }) {
  const t = useStrings(strings);
  const setRealm = useShellData().setRealm;
  const [, setOpenRealm] = useSearchParam(OPEN_REALM_KEY);
  if (!setRealm) return null;
  const press = () => {
    if (!drawer) return setRealm('all');
    drawer.keep?.();
    setOpenRealm('all', { replace: true });
  };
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
  return (
    <FirstUseState
      icon="inbox"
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
 *  no Check again that could never answer, only the sentence and a dismiss. */
export function HeldWrites({ write, text, dismissOnly }: { write: Write<never>; text: string; overlay?: string; dismissOnly?: boolean }) {
  const t = useStrings(strings);
  const row = write.held[0];
  if (!row) return null;
  if (dismissOnly) {
    return (
      <Band key={row.hold} tone="warn" icon="warn" onDismiss={() => write.stop(row)} /* noDetails: an answer that never came; nothing was refused */>
        {t('held.noCheckThen', { text })}
      </Band>
    );
  }
  return <HeldBand key={row.hold} text={text} readOnly={false} onCheck={() => write.check(row)} onDismiss={() => write.stop(row)} overlayId="mail-held-stop" inFlight={write.checking} />;
}

/** A webhook delivery's outcome in words (the log's own words for it). */
export function hookResultWords(t: T, result: string): string {
  return t(`hook.result.${result}` as never);
}

/** A Unix-ms time as a short date and time, with non-breaking spaces: inside a sentence it wraps as one piece, never between the day and the year or the hour and AM. */
export const when = (ms: number | null | undefined): string => (ms == null ? '' : formatDateTime(ms).replace(/ /g, '\u00A0'));

const HOLDS = new Set(['auto_bounce', 'auto_complaint', 'auto_content', 'auto_dbl', 'ip_evidence', 'ban', 'deletion', 'admin']);
/** The suspended band's sentence for a hold's reason (an unknown reason reads as the general one). */
export function susText(t: T, code: string | undefined): string {
  return t(`sus.${code && HOLDS.has(code) ? code : 'other'}` as never);
}

/** The person's own mailboxes whose address is on `domain`, live or still being deleted (a deleting mailbox keeps
 *  its address until it is purged, and the API counts it): what removing the domain takes along. */
export function mailboxesOn(mailboxes: readonly Mailbox[], domain: string): Mailbox[] {
  const at = `@${domain.toLowerCase()}`;
  return mailboxes.filter((m) => m.role === 'owner' && (m.state === 'active' || m.state === 'deleting') && (m.address ?? '').toLowerCase().endsWith(at));
}
/** The same set of addresses, in any order. */
export const sameSet = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((x) => b.includes(x)) && b.every((x) => a.includes(x));

