// Your domains: one row per domain the account holds, the ones that need a look first; ended ones (released, moved
// away, not registered) only when asked for. A row opens the domain's own page. With none yet, the empty state leads to
// Find a domain. Every page of the list is read (a cursor walk, bounded).
import {
  AgentHint, AnatomySection, Band, Button, CellLines, DataTable, EmptyState, IconMark, Monogram, PageLinkTo, RowNote, StatusPill, TablePage, createColumnHelper, useDataView, useGo,
  useContainerNarrow, useLocationHash, useSearchParam, useStrings, type IconName, type ViewFilter,
  Drawing, artDomain,
} from '@kit';
import { useAgentScopeFacts, useComputersAll } from '@core';
import { useEffect, useMemo } from 'react';
import { links as supportLinks } from '../../support/links';
import { useAddressesShown } from '../addresses/limits';
import addressStrings from '../addresses/strings.en.json';
import { noDomainText } from '../addresses/words';
import { useDomains, useLimits } from '../data';
import { links } from '../links';
import { CURRENT_STATUSES, DOMAIN_STATUSES, attentionRank, daysUntil, inGrace, pillOf, renewalWindowClosed, type Domain } from '../logic';
import strings from '../strings.en.json';
import { ListSort, renewalLine } from './Collection';
import { domainPillWords, formatDay, useViews, type T } from './common';
import { NO_RENEWAL } from './Domain';
import { pageFaq } from '../faq';

const col = createColumnHelper<Domain>();
/** The list searches the name column: one array for every render, so the view's search stays memoised. */
const LIST_SEARCH: readonly string[] = ['name'];
/** Links to two questions that `connect` answers now: they open that one. */
const FAQ_MOVED: ReadonlySet<string> = new Set(['faq-point', 'faq-custom']);
export const domainHref = (name: string) => `/domains/${encodeURIComponent(name)}`;
/** Where a row opens: a current domain by its name; an ended one by its id (a name may since be registered again on this
 *  account, and the name would open that registration instead). The page shows the name, never the id. */
const rowHref = (d: Domain) => domainHref(CURRENT_STATUSES.has(d.status) ? d.name : d.id);
/** Released, moved away or not registered: nothing about it is still on its way. */
const ended = (d: Domain): boolean => !CURRENT_STATUSES.has(d.status);
/** The status options of the current domains (the default view lists no ended state). */
const CURRENT_OPTIONS = DOMAIN_STATUSES.filter((s) => CURRENT_STATUSES.has(s));

type Concern = {
  label: string;
  action: string;
  route?: string;
  icon: IconName;
  tone: 'danger' | 'warn' | 'neutral';
};

// What a person can resolve now. A short wallet is not evidence of a failed charge.
export function concern(t: T, d: Domain): Concern | undefined {
  if (ended(d)) return;
  const v = d.verification?.status;
  const email = v === 'suspended' || d.holds.some((h) => h.kind === 'verification');
  if (email) return { label: t('pause.paused'), action: t('portfolio.checkMail'), icon: 'mail', tone: 'danger' };
  const hold = pillOf(d).key;
  if (hold === 'paused') return { label: domainPillWords(t, d), action: t('portfolio.reviewHold'), icon: 'pause', tone: 'danger' };
  if (hold === 'restricted') return { label: t('portfolio.problem'), action: t('portfolio.open'), icon: 'wallet', tone: 'warn' };
  if (d.status === 'pending') return { label: t('status.pending'), action: t('domain.checkStatus'), icon: 'hourglass', tone: 'neutral' };
  if (NO_RENEWAL.has(d.status)) return { label: t(`status.${d.status}`), action: t('portfolio.open'), icon: 'warn', tone: 'danger' };
  const r = d.renewal;
  if (r?.renewing) return { label: t('portfolio.renewing'), action: t('tab.orders'), route: '?tab=orders', icon: 'hourglass', tone: 'neutral' };
  // Seen moved to another registrar: it renews here no more (never "Expires soon" or a renewal to review).
  if (r?.movedAway) return { label: t('portfolio.movedAway'), action: t('portfolio.open'), icon: 'arrow-right', tone: 'neutral' };
  // On the clock, whatever the status says yet: a closed renewal window renews no more (its details say why); past the
  // expiry it is expired, never "Expires soon" or "Manage renewal".
  if (renewalWindowClosed(d, undefined)) return { label: t('status.expired'), action: t('portfolio.open'), icon: 'calendar', tone: 'danger' };
  if (inGrace(d)) return { label: t('status.expired'), action: t('portfolio.fees'), icon: 'calendar', tone: 'warn' };
  if (v === 'pending' || v === 'unverified') return { label: t('portfolio.email'), action: t('portfolio.checkMail'), icon: 'mail', tone: 'warn' };
  if (r?.autoRenew && r.coverage === 'covers_nothing') return { label: t('portfolio.low'), action: t('portfolio.fees'), icon: 'wallet', tone: 'warn' };
  if (d.status === 'active' && r?.willRenew !== true && (daysUntil(d.expiresAt) ?? Infinity) < 30) {
    return { label: t('portfolio.due'), action: t('portfolio.manage'), route: '?renewal=now', icon: 'calendar', tone: 'warn' };
  }
  const request = d.transferOut?.request?.status;
  if (request === 'requested' || request === 'in_progress' || request === 'sent') {
    return { label: t('portfolio.transfer'), action: t('portfolio.transferAction'), route: '?tab=transfer', icon: 'arrow-right', tone: 'neutral' };
  }
  if (d.mail?.status === 'failing') return { label: t('portfolio.emailFailed'), action: t('portfolio.open'), icon: 'mail', tone: 'warn' };
  if (d.status === 'other') return { label: t('status.other'), action: t('portfolio.open'), icon: 'warn', tone: 'warn' };
}

const rank = (d: Domain, issue?: Concern) => ended(d) ? 5 : issue ? Math.min(attentionRank(d), issue.tone === 'neutral' ? 2 : 1) : 4;

/** Group the portfolio by what needs attention and open each domain from its row. */
export function List() {
  const t = useStrings(strings);
  const go = useGo();
  const views = useViews('list');
  const { items } = pageFaq(t);
  const moved = FAQ_MOVED.has(useLocationHash());
  useEffect(() => {
    if (moved) go('/domains#faq-connect', { replace: true });
  }, [moved, go]);
  const list = useDomains();
  const limits = useLimits();
  const buying = limits.data?.purchase === true;
  const agentFacts = useAgentScopeFacts(null);
  // With no domain yet the empty state offers both: a free address for an app now, or a domain.
  const tt = useStrings(addressStrings);
  const { shown: offersAddress, limits: addresses } = useAddressesShown();
  // Shown with nothing to make a new one from: there is at least one.
  const hasAddress = offersAddress && (addresses === null || !addresses.enabled || (addresses.used ?? 0) > 0);
  // Offered only while a domain takes one: the form could not be sent.
  const offersNew = offersAddress && !hasAddress && noDomainText(tt, addresses?.domains ?? []) === undefined;
  const rows = list.data;
  // The Current | All switch shows once an ended domain exists; under Current the status menu offers current states only.
  const hasEnded = rows?.some(ended) ?? false;
  const [show] = useSearchParam('show');
  const allShown = hasEnded && show === 'all';
  const computers = useComputersAll();
  const narrow = useContainerNarrow(700);
  const phone = useContainerNarrow(460);
  const issues = useMemo(() => new Map(rows?.map((d) => [d, concern(t, d)])), [rows, t]);
  const columns = useMemo(
    () => [
      col.display({
        id: 'mark', meta: { list: 'lead', table: false },
        cell: ({ row }) => {
          const issue = issues.get(row.original);
          return issue ? <IconMark icon={issue.icon} tone={issue.tone} /> : <Monogram size="md" name={row.original.name} tintKey={row.original.name} />;
        },
      }),
      col.accessor('name', {
        header: t('col.domain'), meta: { pinned: true, list: 'primary', listWraps: true },
      }),
      col.accessor((d) => rank(d, issues.get(d)), {
        id: 'status', header: t('col.status'), meta: { list: 'status', listWraps: true },
        cell: ({ row: { original: d } }) => {
          if (phone) return null;
          const issue = issues.get(d);
          return issue ? <StatusPill plain dot wrap tone={issue.tone}>{issue.label}</StatusPill>
            : ended(d) ? <StatusPill plain>{domainPillWords(t, d)}</StatusPill> : narrow ? null : <RowNote>{renewalLine(t, d)}</RowNote>;
        },
      }),
      // A single note lets the rail wrap between facts; on phones, the status drops here so long names never collide with it.
      col.display({
        id: 'details', meta: { list: 'meta', listWraps: true, table: false },
        cell: ({ row: { original: d } }) => {
          const issue = issues.get(d);
          if (ended(d)) return phone ? <StatusPill plain>{domainPillWords(t, d)}</StatusPill> : '';
          const v = d.verification;
          const computer = d.point && computers.rows?.find((c) => c.id === d.point?.computerId)?.name;
          const target = d.point?.status === 'waiting_dns' ? t('portfolio.dns')
            : typeof computer === 'string' && computer ? t('portfolio.target', { name: computer })
              : d.point ? t('point.computer') : d.mail ? ''
                : d.nameservers?.mode === 'custom' ? t('ns.custom') : d.pointKnown ? t('portfolio.blank') : t('notYet');
          const deadline = v?.status === 'pending' && v.deadlineAt ? t('portfolio.by', { date: formatDay(v.deadlineAt) }) : '';
          const parts = [
            d.status === 'active' && !issue ? target : '',
            d.mail?.status === 'active' ? t('portfolio.delivery') : d.mail?.status === 'pending' ? t('portfolio.emailPending') : '',
            deadline || (narrow || issue ? renewalLine(t, d) : ''),
            d.status === 'active' && d.renewal?.autoRenew === false ? t('portfolio.autoOff') : '',
            v?.status === 'manual_review' || v?.status === 'verifying' ? t(`verify.${v.status}`) : '',
          ];
          const detail = parts.filter(Boolean).join(' · ');
          if (phone && issue) {
            return (
              <CellLines>
                <StatusPill plain dot wrap tone={issue.tone}>{issue.label}</StatusPill>
                {detail ? <RowNote>{detail}</RowNote> : null}
              </CellLines>
            );
          }
          return <RowNote>{detail}</RowNote>;
        },
      }),
      col.accessor((d) => d.expiresAt, {
        id: 'expires', header: t('col.expires'), meta: { list: false },
      }),
      col.accessor((d) => (ended(d) || NO_RENEWAL.has(d.status) || d.renewal?.autoRenew == null ? null : Number(d.renewal.autoRenew)), {
        id: 'autoRenew', header: t('col.autoRenew'), meta: { list: false },
      }),
      col.accessor((d) => d.status === 'pending' ? null : d.verification?.status ?? null, {
        id: 'owner', header: t('col.ownerEmail'), meta: { list: false },
      }),
    ],
    [t, issues, computers.rows, narrow, phone],
  );
  // Stable between renders (the kit's contract): the view recounts its chips and rows only when these change.
  const filters = useMemo<readonly ViewFilter<Domain>[]>(() => [
    // Current domains by default; "All" adds the ended ones. A required choice: never counted as a filter, kept by Clear filters.
    ...(hasEnded
      ? [{
          id: 'show', label: t('filter.show'), required: true, defaultValue: 'current', display: 'segmented' as const,
          value: (r: Domain) => (CURRENT_STATUSES.has(r.status) ? ['current', 'all'] : ['all']),
          options: [{ value: 'current', label: t('show.current') }, { value: 'all', label: t('show.all') }],
        }]
      : []),
    { id: 'status', label: t('filter.status'), value: (r) => r.status, options: (allShown ? DOMAIN_STATUSES : CURRENT_OPTIONS).map((s) => ({ value: s, label: t(`status.${s}`) })) },
    { id: 'pause', label: t('filter.pause'), value: (r) => pillOf(r).key, options: [{ value: 'paused', label: t('pause.paused') }, { value: 'restricted', label: t('pause.restricted') }, { value: 'status', label: t('pause.none') }] },
  ], [t, hasEnded, allShown]);
  const view = useDataView<Domain>({
    rows,
    columns,
    getRowId: (r) => r.id,
    search: LIST_SEARCH,
    filters,
    sort: 'status',
    pageSize: 25,
    isLoading: list.isPending,
    error: list.error ?? undefined,
  });
  const none = rows !== undefined && rows.length === 0;
  const onlyEnded = rows !== undefined && rows.length > 0 && rows.every(ended);
  const held = limits.data?.domainsHeld;
  return (
    <TablePage
      header={{
        title: t('title'),
        subtitle: t('subtitle'), appearance: 'display',
        // One accent: the empty state's own primary takes its place while it shows.
        primary: none ? undefined : { label: t('find.go'), icon: 'search', onPress: () => go('/domains/new') },
      }}
      views={views}
      faq={{ items }}
      notice={
        <>
          {/* Always on the page: agents can do this work too. Its button opens the prompts, the set-up and the limits. It
              names a purchase only once the limits say that this account can buy. */}
          <Band tone="neutral" icon="agent" live="off" actions={<AgentHint page="domains" facts={agentFacts} buying={buying} />}>{t(buying ? 'agents.line' : 'agents.line.off')}</Band>
          {list.capped ? <Band tone="neutral" icon="info">{t('list.more', { count: rows?.length ?? 0 })}</Band> : null}
          {held && held.max !== null && held.used !== null && held.used >= held.max ? (
            <Band tone="neutral" icon="info" actions={<PageLinkTo href={supportLinks.newTicket}>{t('contactSupport')}</PageLinkTo>}>
              {t('list.atLimit', { max: held.max })}
            </Band>
          ) : null}
        </>
      }
    >
      {/* The section is the list's home (the kit draws loading and failure there); flush, so the table is not boxed twice;
          headless, as the view switch above already names it. */}
      <AnatomySection
        id="domains-list"
        title={t('list.title')}
        headless
        state={list.error && !rows ? { kind: 'failed', error: list.error, onRetry: () => void list.refetch(), busy: list.isPending } : { kind: 'ready' }}
        flush
      >
        <DataTable
          label={t('list.title')}
          columns={columns}
          view={view}
          presentation="list"
          railLayout={{ standalone: true }}
          railTextWord
          toolbarSize="32"
          toolbarEnd={<ListSort view={view} fields={{ status: t('col.status'), name: t('col.domain'), expires: t('col.expires'), autoRenew: t('col.autoRenew'), owner: t('col.ownerEmail') }} />}
          {...(view.sort?.id === 'status' && !view.sort.desc && view.rows.length > 1 && view.rows.some((d) => issues.get(d) || ended(d)) ? {
            groupBy: (d: Domain) => ended(d) ? 'history' : issues.get(d) ? 'attention' : 'current',
            groups: [
              { id: 'attention', label: t('portfolio.review') },
              { id: 'current', label: t('portfolio.names'), count: view.matchedRows.filter((d) => !ended(d) && !issues.get(d)).length },
              { id: 'history', label: t('portfolio.history') },
            ],
          } : {})}
          search={narrow ? true : t('list.search')}
          onRetry={() => void list.refetch()}
          onRefresh={() => void list.refetch()}
          noMatch={t('noMatch')}
          countLabel={(n) => t('count', { count: n })}
          actions={(r) => {
            const issue = issues.get(r);
            const href = rowHref(r);
            return [
              { id: 'open', label: t('row.open', { name: r.name }), rowOpen: true, onAction: () => go(href) },
              ...(issue ? [{ id: 'review', label: issue.action, inline: true, onAction: () => go(href + (issue.route ?? '')) }] : [
                { id: 'dns', label: t('home.dns'), onAction: () => go(`${href}?tab=dns`) },
                { id: 'point', label: t('tab.point'), onAction: () => go(`${href}?tab=point`) },
                { id: 'orders', label: t('tab.orders'), onAction: () => go(`${href}?tab=orders`) },
                { id: 'transfer', label: t('tab.transfer'), onAction: () => go(`${href}?tab=transfer`) },
              ]),
            ];
          }}
          storageKey="domains-list"
          empty={
            // Only ended domains: Current is empty and says where they are; the header keeps the one Find a domain.
            <EmptyState
              icon="globe"
              picture={!onlyEnded ? <Drawing art={artDomain} /> : undefined}
              title={onlyEnded ? t('empty.currentTitle') : t('empty.title')}
              body={onlyEnded ? t('empty.currentBody') : hasAddress ? tt('both.have') : offersNew ? tt('empty.domains') : t('empty.body')}
              secondary={onlyEnded ? undefined : hasAddress ? <PageLinkTo href={links.addresses}>{tt('title')}</PageLinkTo> : offersNew ? <PageLinkTo href={links.find}>{t('find.go')}</PageLinkTo> : undefined}
              action={
                onlyEnded ? undefined : offersNew ? (
                  <Button variant="primary" icon="plus" onPress={() => go(links.newAddress)}>
                    {tt('get')}
                  </Button>
                ) : (
                  <Button variant="primary" icon="search" onPress={() => go('/domains/new')}>
                    {t('find.go')}
                  </Button>
                )
              }
            />
          }
        />
      </AnatomySection>
    </TablePage>
  );
}
