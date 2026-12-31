// Home widget "Email": unread mail (of the realm shown), sends today against the day's limit, the first account problem
// as one warning row that leads to its fix, and Write an email and New throwaway address (each only where it can be
// used). A framed Hub reads nothing here: Email is a sensitive page and opens in the Hub's own tab.
import { isFramed, useCan, useMailSummary, useRealms, type HubError } from '@core';
import { EmptyState, ErrorState, LinkButton, Skeleton, Stack, TextButton, WidgetActions, WidgetList, WidgetRow, WidgetStat, compactFootprint, openOutside, useCardFootprint, useGo, useStrings } from '@kit';
import { source } from './data';
import { links } from './links';
import { needsServer, parseSummary, sendingMode, type MailAccount, type PlatformDomain, type Summary, type Usage } from './logic';
import { MailServerChoice, mailNotYet } from './parts/common';
import strings from './strings.en.json';

/** A refusal of access (a key without mail.read): core stops polling and refuses a retry unsent, so no Try again. What
 *  the summary poller itself treats as passing (core/mail-summary.ts: a refresh or the API unavailable, the session
 *  signed out or changed under the read, a timeout) is a failed read with Try again, never a refused key. */
const denied = (e: HubError): boolean => {
  if (e.superseded === true || e.code === 'REFRESH_UNAVAILABLE' || e.code === 'API_MAINTENANCE' || e.code === 'TIMEOUT') return false;
  return e.notSent === true || e.status === 403;
};

/** Today's sending limit is used up (a plan with a limit, and the count known). */
const capFull = (sum: Summary): boolean => !!sum.sendsMax && sum.sendsToday !== undefined && sum.sendsToday >= sum.sendsMax;

/** The first account problem that applies, with where it is fixed (one row: the card is small). Last, the least: email
 *  the person's checks held for them to look at (the Held folder). */
function warning(sum: Summary): { key: 'widget.sendPaused' | 'widget.domainFailing' | 'widget.fwdPaused' | 'widget.capFull' | 'widget.heldMail'; href: string; count?: number } | null {
  if (sum.held) return { key: 'widget.sendPaused', href: links.inbox };
  if (sum.domainsFailing > 0) return { key: 'widget.domainFailing', href: links.domains };
  if (sum.forwardingPaused) return { key: 'widget.fwdPaused', href: links.forwarding };
  if (capFull(sum)) return { key: 'widget.capFull', href: links.usage };
  const held = sum.mailboxes.reduce((n, m) => n + m.held, 0);
  if (held > 0) return { key: 'widget.heldMail', href: links.held, count: held };
  return null;
}

export default function MailWidget() {
  return isFramed() ? <Framed /> : <Body />;
}


function Framed() {
  return <Quiet kind="framed" />;
}

/** The card's one quiet line (compact): Email in a framed Hub (open the page in a new tab), not offered yet (nothing to
 *  press), or no mailbox yet (Create mailbox, for a key that may make one). */
function Quiet({ kind }: { kind: 'framed' | 'notYet' | 'empty' | 'create' }) {
  const t = useStrings(strings);
  const go = useGo();
  return (
    <EmptyState
      icon="inbox"
      title={t(kind === 'framed' ? 'widget.framed' : kind === 'notYet' ? 'widget.notYet' : 'widget.empty')}
      action={kind === 'framed' ? <TextButton onPress={() => { openOutside(window.location.href); }}>{t('widget.framedOpen')}</TextButton> : kind === 'create' ? <TextButton onPress={() => go(links.newMailbox)}>{t('empty.mail.action')}</TextButton> : undefined}
      size="compact"
    />
  );
}

function Body() {
  const t = useStrings(strings);
  // A theme's footprint (none in the default Hub): at xs and s the card draws its compact form, from the same reads (the
  // full card would scroll inside an s body).
  const compact = compactFootprint(useCardFootprint(), 's');
  // What this key may do: Write an email needs sending, New throwaway address and Create mailbox need changes.
  const canSend = useCan('mail.send');
  const canManage = useCan('mail.manage');
  const s = useMailSummary();
  const parsed = s.data === null ? null : parseSummary(s.data);
  // No mailbox yet: whether Email is offered to this account at all decides between Create mailbox and the calm sentence
  // (two small reads, only then; a key pinned to one realm never reads the account, and keeps Create mailbox).
  const { pinned, selected } = useRealms();
  const noBox = parsed !== null && parsed.mailboxes.length === 0 && (pinned === null || pinned === 'all');
  const account = source.useQuery<MailAccount>('account', undefined, { enabled: noBox });
  const domains = source.useQuery<readonly PlatformDomain[]>('platformDomains', undefined, { enabled: noBox });
  // Still reading whether Email is offered: the skeleton too (a read that failed keeps Create mailbox; the page says the rest).
  const reading = noBox && !account.error && !domains.error && (account.isPending || domains.isPending);
  // The plan's sending mode: Write an email is left out where Compose could not send a new email (no sending, or replies
  // only), as Jump to leaves it out. Unknown (still reading, or the read failed): offered, Compose says the rest.
  const usage = source.useQuery<Usage>('usage');
  const mode = sendingMode(usage.data);
  // A failed read (its rejection: Details), or an answer that came back unreadable. A key that can't read email gets
  // its own sentence and no Try again (core refuses it again unsent).
  const failed = s.error !== null && s.data === null ? s.error : null;
  if (failed || (s.data !== null && parsed === null)) {
    const refused = failed !== null && denied(failed);
    return (
      <ErrorState
        size="compact"
        title={t(refused ? 'tok.read' : 'widget.error')}
        error={refused ? undefined : (failed ?? undefined)}
        onRetry={refused ? undefined : s.refetch}
        /* One line in a small card: the title only; the rejection's sentence stays in Details. */
        body={null}
        /* noDetails: an unreadable answer has no rejection to show, and a refused key's title already says why */
      />
    );
  }
  // (parsed is null here only while nothing came yet: an unreadable answer is the error above.)
  if (parsed === null || reading || (noBox && usage.isPending)) return <Skeleton variant="widget" />;
  const sum = parsed;
  if (sum.mailboxes.length === 0) {
    // Not offered yet: the calm sentence, nothing to press (Create mailbox could only be refused). The compact empty
    // state's action is the kit's TextButton (one line in a small card).
    const notYet = mailNotYet({ account: account.data, domains: domains.data, mailboxes: [] });
    if (!notYet && canManage && needsServer(usage.data)) return <MailServerChoice />;
    return <Quiet kind={notYet ? 'notYet' : canManage ? 'create' : 'empty'} />;
  }
  // The counts are the realm shown's (GET /mail/summary is realm-scoped): say so outside All realms.
  const oneRealm = (pinned ?? selected) !== 'all';
  const warn = warning(sum);
  // Write an email is left out where Compose could not send a new email: sending paused, a plan without sending or with
  // replies only, a daily limit of 0, today's limit used up, or a key that can't send.
  const write = !sum.held && mode !== 'none' && mode !== 'reply_only' && sum.sendsMax !== 0 && !capFull(sum) && canSend;
  // A read that failed after one that came: the counts are the last read's, and the card says so (in every form).
  const stale = s.error && <ErrorState size="compact" title={t('widget.stale')} body={null} error={s.error} onRetry={s.refetch} />;
  if (compact) {
    // The compact form (a theme's xs footprint): the unread count, then one action: the account problem's fix when
    // there is one (it says what stops the mail), else Write an email where it can be sent. A stale read still says so.
    return (
      <>
        <WidgetStat value={sum.unreadTotal} caption={t(oneRealm ? 'widget.unreadRealm' : 'widget.unread')} />
        {warn ? (
          <WidgetList label={t('widget.title')}>
            <WidgetRow label={warn.count === undefined ? t(warn.key) : t(warn.key, { count: warn.count })} href={warn.href} tone="warn" />
          </WidgetList>
        ) : write ? (
          <WidgetActions>
            <LinkButton href={links.compose} size="sm">{t('widget.compose')}</LinkButton>
          </WidgetActions>
        ) : null}
        {stale}
      </>
    );
  }
  return (
    <>
      <Stack gap={2}>
        <WidgetStat value={sum.unreadTotal} caption={t(oneRealm ? 'widget.unreadRealm' : 'widget.unread')} />
        {/* No sends stat on a plan without sending (0 of 0 would read as "nothing sent"). */}
        {sum.sendsToday !== undefined && sum.sendsMax !== 0 && (
          <WidgetStat quiet value={sum.sendsMax ? t('usage.of', { used: String(sum.sendsToday), max: String(sum.sendsMax) }) : String(sum.sendsToday)} caption={t('widget.sends')}
            {...(sum.sendsMax ? { used: (sum.sendsToday / sum.sendsMax) * 100 } : {})} />
        )}
      </Stack>
      {warn && (
        <WidgetList label={t('widget.title')}>
          <WidgetRow label={warn.count === undefined ? t(warn.key) : t(warn.key, { count: warn.count })} href={warn.href} tone="warn" />
        </WidgetList>
      )}
      {stale}
      {(write || canManage) && (
        <WidgetActions>
          {/* The card's own View all opens the inbox: its first action writes instead. */}
          {write && <LinkButton href={links.compose} size="sm">{t('widget.compose')}</LinkButton>}
          {canManage && <LinkButton href={links.newThrowaway} size="sm" icon="plus">{t('widget.throwaway')}</LinkButton>}
        </WidgetActions>
      )}
    </>
  );
}
