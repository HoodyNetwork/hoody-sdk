// Web addresses, seen from the address: one row for every name a program can answer on, whether it is a domain of your own
// or a free one from Hoody. Each row says three things: what stands behind it, who can open it, is it online.
// The three counts on top are the same states counted, and a press on one shows only those.
// The web page's list; a terminal keeps List.tsx.
import {
  ActionMenu, AgentHint, AnatomySection, Band, Button, CellLines, ComputerLink, ComputerMark, DataTable, Drawing, EmptyState, FreePlanAvailability, Link, MarkCell, PageLinkTo, PixelSign, RowNote, artDomain, createColumnHelper, formatNumber, hubLocale, noServerYet,
  useCellPlace, useContainerNarrow, useDataView, useGo, useLineColumn, useSearchParam, useServerStep, useStrings, useWindow, type ViewFilter,
} from '@kit';
import hintStrings from '@kit/widgets/AgentHint.strings.en.json';
import { LookPage, PageLead, Term } from '@kit/look';
import { hostOfUrl, rowMeans, useAgentScopeFacts, useComputersAll } from '@core';
import { useMemo, useState } from 'react';
import { links as botLinks } from '../../bots/links';
import { links as computerLinks } from '../../computers/links';
import { links as mailLinks } from '../../mail/links';
import { usePitched } from '../../noserver/links';
import { links as supportLinks } from '../../support/links';
import { useAddresses } from '../addresses/data';
import { useAddressesShown } from '../addresses/limits';
import addressStrings from '../addresses/strings.en.json';
import { noDomainText } from '../addresses/words';
import { useDomains, useLimits } from '../data';
import { links } from '../links';
import { DOMAIN_STATUSES, attentionRank, pillOf } from '../logic';
import strings from '../strings.en.json';
import { ListSort } from './Collection';
import { DomainPitch } from './DomainPitch';
import { NewAddress } from './NewAddress';
import { useShortNames } from '../shortNames';
import { ANSWERS, closedNow, ofDomain, ofFree, ofShort, orderOf, type Answer, type Held } from './answers';
import { useAddressEntries } from './entries';
import { onOff } from './common';
import { ListCard } from './Frame';
import { CURRENT_OPTIONS, Questions, ended, pauseOptions, statusOptions } from './List';
import { NO_RENEWAL } from './Domain';
import { Say } from './Say';
import s from './Board.module.css';

const col = createColumnHelper<Held>();
/** The list searches the name column: one array for every render, so the view's search stays memoised. */
const LIST_SEARCH: readonly string[] = ['name'];
/** The words of the counts ("8 need a look") as the name of a choice ("Need a look"). */
const asName = (words: string): string => words.charAt(0).toLocaleUpperCase(hubLocale()) + words.slice(1);
/** A pasted address finds its own row, one of a computer those that lead to it. */
const MEANS = rowMeans<Held>((r) => ({ host: hostOfUrl(r.url) || r.name.toLowerCase(), computer: r.a?.computerId ?? r.short?.computer ?? r.d?.point?.computerId }));

/** Name with its sign; in a phone's row the sign stands by itself. Its kind or renewal stands under it until the table has
 *  room for a column of it. */
function Name({ row }: { row: Held }) {
  const beside = useLineColumn('expires');
  if (useCellPlace() !== 'table') return <>{row.name}</>;
  return (
    <MarkCell weight="strong" mark={<PixelSign name="web" size={24} />}>
      <CellLines><span className={s.name}>{row.name}</span>{beside ? null : <RowNote>{row.kind}</RowNote>}</CellLines>
    </MarkCell>
  );
}

function Stands({ row }: { row: Held }) {
  const t = useStrings(strings);
  const beside = useLineColumn('program');
  const b = row.behind;
  if (!b) {
    const free = row.d && row.answer === 'none' && row.d.pointKnown && row.d.status === 'active' && row.d.nameservers?.mode !== 'custom' && !row.d.mail;
    return free ? <Link href={`${row.href}?tab=point`} variant="nav">{t('home.start')}</Link> : <span className={s.quiet}>{row.instead}</span>;
  }
  return (
    <span className={s.behind}>
      <ComputerMark color={b.color} size="md" />
      <CellLines>
        {b.sel ? <b><ComputerLink name={b.name} handle={b.sel} variant="quiet" dots={false} sign={false} /></b> : <b>{b.name}</b>}
        {/* A cell with a link has no automatic table tooltip. */}
        {b.what && !beside ? <span className={s.destination} title={b.what}><RowNote cut>{b.what}</RowNote></span> : null}
      </CellLines>
    </span>
  );
}

export function Board() {
  const t = useStrings(strings);
  const a = useStrings(addressStrings);
  const hint = useStrings(hintStrings);
  const go = useGo();
  const [agentOpen, setAgentOpen] = useWindow('domains-agent');
  const [adding, setAdding] = useSearchParam('add');
  const list = useDomains();
  const limits = useLimits();
  const buying = limits.data?.purchase === true;
  const agentFacts = useAgentScopeFacts(null);
  const computers = useComputersAll();  const free = useAddressesShown();
  const given = useAddresses(null, free.shown);
  const short = useShortNames();
  const offersFree = free.shown && noDomainText(a, free.limits?.domains ?? []) === undefined;
  const narrow = useContainerNarrow(760);
  // On a phone the answer stands under the name: a long address and a state do not fit side by side.
  const phone = useContainerNarrow(520);
  const domains = list.data;
  const hasEnded = domains?.some(ended) ?? false;
  const [show] = useSearchParam('show');
  const allShown = hasEnded && show === 'all';

  const rows = useMemo<Held[] | undefined>(() => {
    if (!domains) return undefined;
    const freeRows = (free.shown ? given.data ?? [] : []).map((x) => ofFree(t, a, x, computers.rows));
    return [...freeRows, ...(short.data ?? []).map((x) => ofShort(t, x, computers.rows)), ...domains.map((d) => ofDomain(t, d, computers.rows))];
  }, [domains, given.data, free.shown, short.data, computers.rows, t, a]);
  // "Nothing here" is said only once the free and the short addresses are read too: they come a moment after the domains.
  const bare = rows !== undefined && rows.every((r) => r.answer === 'ended');
  const reading = bare && ((free.shown && given.isPending) || (short.may && short.isPending));
  const count = (x: Answer) => rows?.filter((r) => r.answer === x).length ?? 0;

  const columns = useMemo(() => [
    col.display({ id: 'mark', meta: { list: 'lead', table: false }, cell: () => <PixelSign name="web" size={24} /> }),
    col.accessor('name', { header: t('adr.address'), meta: { pinned: true, wraps: true, list: 'primary', listWraps: true, minWidth: 268, grow: 4, fitText: (r) => r.name, fitType: 'group', fitPad: 64, maxWidth: 420 }, cell: ({ row }) => <Name row={row.original} /> }),
    // What the name is, or when it renews or ends: a column where there is room, else the line under the name.
    col.accessor((r) => (r.d && !ended(r.d) ? r.d.expiresAt : null), {
      id: 'expires', header: t('adr.kindOrRenewal'), meta: { lineOf: 'name', list: false, size: 'fit', fitText: (r) => r.kind },
      cell: ({ row }) => row.original.kind,
    }),
    col.display({
      id: 'behind', header: t('adr.behind'), enableSorting: false, meta: { list: 'meta', wraps: true, listWraps: true, grow: 5, minWidth: 168, priority: 1, fitText: (r) => r.behind?.name ?? r.instead, fitType: 'strong', fitPad: 40 },
      cell: function BehindCell({ row: { original: r } }) {
        if (useCellPlace() === 'table') return <Stands row={r} />;
        const where = r.behind ? [r.behind.name, r.behind.what].filter(Boolean).join(', ') : phone ? '' : r.instead;
        return phone ? <span className={s.under}><Say tone={r.tone} word={r.word} />{where && <RowNote>{where}</RowNote>}</span> : <RowNote cut>{where}</RowNote>;
      },
    }),
    col.accessor((r) => r.behind?.what ?? '', {
      id: 'program', header: t('way.program'), enableSorting: false, meta: { lineOf: 'behind', list: false, size: 'fit' },
    }),
    col.display({
      id: 'who', header: () => <Term tip={a('about.who.a')}>{t('adr.who')}</Term>, enableSorting: false, meta: { list: false, wraps: true, minWidth: 132, grow: 2, label: t('adr.who') },
      cell: ({ row: { original: r } }) => r.behind?.sel
        // The computer's name stands two columns before; a reader hears it here too.
        ? <Link href={computerLinks.permissions(r.behind.sel)} variant="nav" aria-label={`${a('act.change')}: ${t('adr.setOn', { name: r.behind.name })}`}>{a('act.change')}</Link>
        // A computer that this list does not know: its access can't be opened from here, so the rule is said instead.
        : r.behind ? <RowNote>{t(closedNow(r) ? 'adr.whoPaused' : 'adr.whoOther')}</RowNote> : null,
    }),
    col.accessor((r) => orderOf(r, attentionRank), {
      id: 'status', header: t('adr.does'), meta: { list: phone ? false : 'status', wraps: true, priority: 1, grow: 2, minWidth: 160 },
      cell: ({ row: { original: r } }) => <Say tone={r.tone} word={r.word} />,
    }),
    col.accessor(({ d }) => (!d || ended(d) || NO_RENEWAL.has(d.status) || d.renewal?.autoRenew == null ? null : Number(d.renewal.autoRenew)), {
      id: 'autoRenew', header: t('col.autoRenew'), meta: { list: false, defaultHidden: true },
      cell: ({ getValue }) => getValue() === null ? null : onOff(t, !!getValue()),
    }),
    col.accessor(({ d }) => (!d || d.status === 'pending' ? null : d.verification?.status ?? null), {
      id: 'owner', header: t('col.ownerEmail'), meta: { list: false, defaultHidden: true },
      cell: ({ getValue }) => {
        const status = getValue();
        return status ? t(`verify.${status}`) : null;
      },
    }),
  ], [t, a, phone]);

  // Stable between renders (the kit's contract): the view recounts its chips and rows only when these change.
  const filters = useMemo<readonly ViewFilter<Held>[]>(() => [
    { id: 'answer', label: t('adr.does'), value: (r) => r.answer, options: ANSWERS.map((x) => ({ value: x, label: asName(t(`adr.n.${x}`)) })) },
    // Current addresses by default; "All" adds the domains that ended. A required choice: kept by Clear filters.
    ...(hasEnded
      ? [{
          id: 'show', label: t('filter.show'), required: true, defaultValue: 'current',
          value: (r: Held) => (r.answer === 'ended' ? ['all'] : ['current', 'all']),
          options: [{ value: 'current', label: t('show.current') }, { value: 'all', label: t('show.all') }],
        }]
      : []),
    { id: 'kind', label: t('adr.kind'), value: (r) => (r.a ? 'free' : r.short ? 'short' : 'own'), options: [{ value: 'own', label: t('adr.kind.own') }, { value: 'free', label: t('ways.free') }, { value: 'short', label: t('adr.kind.short') }] },
    { id: 'status', label: t('filter.status'), value: (r) => r.d?.status ?? '', options: statusOptions(t, allShown ? DOMAIN_STATUSES : CURRENT_OPTIONS) },
    { id: 'pause', label: t('filter.pause'), value: (r) => (r.d ? pillOf(r.d).key : ''), options: pauseOptions(t) },
  ], [t, hasEnded, allShown]);
  const refresh = () => {
    void list.refetch();
    if (free.shown) void given.refetch();
    if (short.may) void short.refetch();
  };
  const view = useDataView<Held>({
    rows, columns, getRowId: (r) => r.id, search: LIST_SEARCH, means: MEANS, filters, sort: 'status', pageSize: 10,
    isLoading: list.isPending || reading, error: list.error ?? undefined,
  });
  const picked = view.filterValue('answer');
  const now = picked?.kind === 'single' ? picked.value : undefined;
  const actions = useAddressEntries();
  const held = limits.data?.domainsHeld;
  const none = bare && !reading && rows.length === 0;
  const onlyEnded = bare && !reading && rows.length > 0;
  // How many free addresses there are, of how many: said where they are opened and where a new one is made.
  const freeSays = free.shown && free.limits && free.limits.used !== null ? t('room.free', { used: free.limits.used, max: free.limits.total }) : undefined;
  // With no server there is nothing an address could lead to: a domain can still be found, the block says the rest.
  const pitched = usePitched();
  const noServer = noServerYet(useServerStep()?.mode) || pitched === 'shown';
  // The part for an account with no server has the page's one button itself.
  const alone = none && pitched !== null;
  const add = noServer ? <Button icon="search" onPress={() => go(links.find)}>{t('find.go')}</Button>
    : <Button variant="primary" icon="plus" onPress={() => setAdding('1')}>{t('adr.new')}</Button>;
  return (
    <LookPage>
      <PageLead
        scene="domains"
        title={t('adr.all')}
        why={t('adr.why')}
        short={none || noServer ? undefined : t('short.new')}
        action={alone || (noServer ? phone : none) ? undefined : add}
        more={<>
          {freeSays && !narrow ? <PageLinkTo href={links.addresses}>{freeSays}</PageLinkTo> : null}
          <Questions list />
          <ActionMenu items={[
            // On a phone the button's words do not fit beside the title: it stands here.
            ...(noServer && phone && !alone ? [{ id: 'find', label: t('find.go'), icon: 'search' as const, onAction: () => go(links.find) }] : []),
            { id: 'prices', label: t('view.prices'), icon: 'wallet', onAction: () => go(links.prices) },
            { id: 'contacts', label: t('view.contacts'), icon: 'account', onAction: () => go(links.contacts) },
            ...(free.shown ? [{ id: 'free', label: freeSays ?? a('title'), icon: 'link' as const, onAction: () => go(links.addresses) }] : []),
            '-',
            { id: 'email', label: t('home.toEmail'), icon: 'mail', onAction: () => go(mailLinks.domains) },
            { id: 'bots', label: t('home.toBot'), icon: 'agent', onAction: () => go(botLinks.list) },
            { id: 'agent', label: hint('hint.label'), icon: 'agent', opens: true, onAction: () => setAgentOpen(true) },
            '-',
            { id: 'refresh', label: t('find.refresh'), icon: 'reload', onAction: refresh },
          ]} />
        </>}
      />
      {list.capped || given.capped ? <Band tone="neutral" icon="info">{t('list.more', { count: rows?.length ?? 0 })}</Band> : null}
      {held && held.max !== null && held.used !== null && held.used >= held.max ? (
        <Band tone="neutral" icon="info" actions={<PageLinkTo href={supportLinks.newTicket}>{t('contactSupport')}</PageLinkTo>}>
          {t('list.atLimit', { max: held.max })}
        </Band>
      ) : null}
      {given.error && !given.data ? <Band tone="warn" icon="warn" error={given.error} actions={<Button size="sm" icon="reload" busy={given.isFetching} onPress={() => void given.refetch()}>{t('tryAgain')}</Button>}>{t('adr.freeFailed')}</Band> : null}
      {short.error && !short.data ? <Band tone="warn" icon="warn" error={short.error} actions={<Button size="sm" icon="reload" busy={short.isFetching} onPress={() => void short.refetch()}>{t('tryAgain')}</Button>}>{t('adr.shortFailed')}</Band> : null}
      {rows && !bare ? (
        <div className={s.figures} role="group" aria-label={t('adr.does')}>
          {/* Each only where there are any, or while it is the filter: the figures always add up to the list, and none says 0. */}
          {ANSWERS.filter((x) => now === x || count(x) > 0).map((x) => (
            <button key={x} type="button" className={s.figure} aria-pressed={now === x} onClick={() => view.setFilter('answer', now === x ? undefined : { kind: 'single', value: x })}>
              <Say tone={x === 'on' ? 'ok' : x === 'look' ? 'warn' : x === 'soon' ? 'info' : 'neutral'} />
              <b>{formatNumber(count(x))}</b>
              <span>{t(`adr.n.${x}`)}</span>
            </button>
          ))}
        </div>
      ) : null}
      {alone ? <DomainPitch before={null} /> : <ListCard>
      <AnatomySection
        // Not flush: the table keeps the card's insets, so search, signs and title start on one line.
        id="domains-list" title={t('adr.all')} headless
        state={list.error && !domains ? { kind: 'failed', error: list.error, onRetry: () => void list.refetch(), busy: list.isPending } : { kind: 'ready' }}
      >
        <DataTable
          label={t('adr.all')}
          columns={columns}
          view={view}
          presentation={narrow ? 'list' : 'auto'}
          railLayout={{ standalone: true }}
          railTextWord
          toolbarEnd={<ListSort view={view} fields={{ status: t('adr.does'), name: t('adr.address'), expires: t('col.expires'), autoRenew: t('col.autoRenew'), owner: t('col.ownerEmail') }} />}
          search={narrow ? true : t('adr.search')}
          onRetry={refresh}
          onRefresh={refresh}
          noMatch={t('noMatch')}
          countLabel={(n) => t('adr.count', { count: n })}
          actions={actions}
          menuAbout={(r) => ({ sign: 'web', name: r.name, fact: r.word })}
          storageKey="web-addresses"
          empty={onlyEnded
            ? <EmptyState icon="globe" title={t('empty.currentTitle')} body={t('empty.currentBody')} />
            : noServer ? <FreePlanAvailability picture={<Drawing art={artDomain} />} />
              : <EmptyState icon="globe" picture={<Drawing art={artDomain} />} title={t('adr.empty')} body={t('adr.emptyWhy')} action={add} />}
        />
      </AnatomySection>
      </ListCard>}
      <AgentHint page="domains" facts={agentFacts} buying={buying} note={t(buying ? 'agents.line' : 'agents.line.off')} isOpen={agentOpen} onOpenChange={setAgentOpen} />
      {/* Which kinds there are is known first: one of them is chosen from the start. */}
      {adding !== undefined && (noServer || !free.pending) ? <NewAddress free={offersFree} own={adding === 'own'} noServer={noServer} computers={computers.rows} onClose={() => setAdding(undefined)} /> : null}
    </LookPage>
  );
}
