// Use your own domain, HTTPS state: one row per domain pointed at the alias, with its state, one plain reason and,
// while the API takes one, Check again (asks the proxy to try that domain now; parts/customDomains.ts).
// Shown only when there is something to show: an API without the route (404) hides it, as does a list with no domain
// yet (the steps under it say how to add one) or a read still out. A read that failed says so with Try again.
import { Band, ItemList, SubSection, formatDateTime, useStrings, type ItemProps, type Tone } from '@kit';
import { errorInfo, type CustomDomainReason, type CustomDomainRow, type CustomDomainState } from '@core';
import { useCustomDomains } from '../data';
import strings from '../strings.en.json';
import { checkDomain, lastCheckAt, needsWatch, nextDeadline, noteOf, useCheckNotes, useHttpsRereads, type CheckNote } from './customDomains';

const TONES: Record<CustomDomainState, Tone> = { ok: 'ok', pending: 'info', backoff: 'warn', failed: 'warn', unknown: 'neutral' };
/** Reasons only the person can fix (a DNS record, a CAA record, the alias itself): "Action needed" whatever the state. */
const ACTION_REASONS: readonly CustomDomainReason[] = ['cname_not_here', 'cloudflare_proxy', 'ca_refused', 'alias_off'];
/** The pill a row shows: the action pill (the failed state's) for a reason the person must fix, else its state's. */
export function pillOf(r: Pick<CustomDomainRow, 'state' | 'reason'>): CustomDomainState {
  return ACTION_REASONS.includes(r.reason) ? 'failed' : r.state;
}

/** Whether the section shows, from the read: hidden while out, on a 404 (an API without the route, or the alias no
 *  longer this account's here) and with no domain. A fresh 404, 401 or 403 wins over rows read earlier: they no longer
 *  belong to what this account may see, so no row or Check again stays (401/403: the failed state with its words).
 *  Any other failed reread keeps the last rows. */
export function httpsShown(q: { data?: readonly CustomDomainRow[]; error: unknown; isPending: boolean }): 'rows' | 'failed' | 'hidden' {
  const status = q.error ? errorInfo(q.error).status : null;
  if (status === 404) return 'hidden';
  if (status === 401 || status === 403) return 'failed';
  if (q.data && q.data.length > 0) return 'rows';
  return q.error ? 'failed' : 'hidden';
}

export function DomainHttps({ alias }: { alias: string }) {
  const t = useStrings(strings);
  useCheckNotes();
  const q = useCustomDomains(alias);
  const shown = httpsShown(q);
  const reread = () => void q.refetch();
  // Read again while open: every 30 s for 5 min after a check, once at the earliest of the check pace and a row's retry
  // time, and every 60 s (for 30 min from opening or the last check) while a domain is not ready.
  const listed = shown === 'rows' ? (q.data ?? []) : [];
  useHttpsRereads(lastCheckAt(alias), needsWatch(listed), nextDeadline(listed), reread);
  if (shown === 'hidden') return null;
  const when = (at: string | null) => (at ? formatDateTime(at) : null);
  const stateLabel: Record<CustomDomainState, string> = {
    ok: t('domaind.https.state.ok'),
    pending: t('domaind.https.state.pending'),
    backoff: t('domaind.https.state.backoff'),
    failed: t('domaind.https.state.failed'),
    unknown: t('domaind.https.state.unknown'),
  };
  const reasonOf = (r: CustomDomainRow): string | null => {
    const time = when(r.retryAt);
    const words: Record<CustomDomainReason, string | null> = {
      https_ready: null,
      setting_up: t('domaind.https.reason.setting_up'),
      weekly_limit: time ? t('domaind.https.reason.weekly_limit', { time }) : t('domaind.https.reason.weekly_limit_later'),
      cname_not_here: t('domaind.https.reason.cname_not_here'),
      cloudflare_proxy: t('domaind.https.reason.cloudflare_proxy'),
      alias_off: t('domaind.https.reason.alias_off'),
      ca_refused: t('domaind.https.reason.ca_refused'),
      temporary_problem: time ? t('domaind.https.reason.temporary_problem', { time }) : t('domaind.https.reason.temporary_problem_later'),
      unknown: t('domaind.https.reason.unknown'),
    };
    return words[r.reason];
  };
  const noteText = (n: CheckNote | null): string | null => {
    if (!n) return null;
    if (n.kind === 'started') return t('domaind.https.started');
    if (n.kind === 'soon') return t('domaind.https.soon');
    if (n.kind === 'unsure') return t('domaind.https.unsure');
    if (n.kind === 'wait') {
      const time = when(n.until);
      return time ? t('domaind.https.wait', { time }) : t('domaind.https.waitLater');
    }
    return null;
  };
  const rows = shown === 'rows' ? (q.data ?? []) : [];
  const items = rows.map((r): ItemProps => {
    const note = noteOf(alias, r.domain);
    const line = [reasonOf(r), noteText(note)].filter((l): l is string => l !== null).join(' ');
    const name = t('domaind.https.checkName', { domain: r.domain });
    // A check whose answer was lost: the row offers only the read (the list again), never a second ask.
    const action = note?.kind === 'unsure'
      ? { id: 'read', label: t('domaind.https.check'), name, onPress: reread }
      : r.canCheckAgain || note?.kind === 'sending'
        ? { id: 'check', label: t('domaind.https.check'), name, busy: note?.kind === 'sending', onPress: () => void checkDomain(alias, r.domain, reread) }
        : null;
    return {
      id: r.domain,
      title: r.domain,
      leading: 'globe',
      mono: true,
      status: { tone: TONES[pillOf(r)], label: stateLabel[pillOf(r)] },
      ...(line ? { meta: [line] as const } : {}),
      ...(action ? { actions: { inline: [action] as const } } : {}),
    };
  });
  const failed = rows.map((r) => ({ domain: r.domain, note: noteOf(alias, r.domain) })).find((x) => x.note?.kind === 'failed');
  return (
    <SubSection
      id="domain-https"
      title={t('domaind.https.title')}
      state={shown === 'failed' ? { kind: 'failed', error: q.error, onRetry: reread, busy: q.isFetching } : { kind: 'ready' }}
    >
      <ItemList label={t('domaind.https.list')} items={items} />
      {failed?.note?.kind === 'failed' && (
        <Band tone="danger" size="table" error={failed.note.error}>{t('domaind.https.failed', { domain: failed.domain })}</Band>
      )}
    </SubSection>
  );
}
