// Custom domains: the list, the add drawer, and one domain's detail (the proof and record steps with their own state,
// Check now, catch-all and Remove). In one realm the API answers the owner's reduced view (name, state and the
// catch-all fields; no steps or records): the page says where the details are instead.
// The list says per domain what is left and how many addresses use it, and under it the domains Hoody provides
// (parts/domains/Provided.tsx). A domain's page leads with one plate (does it work, what is next), then its steps in the
// docs' order (ownership, signing, mail), each record a card to copy from (parts/domains/Records.tsx).
import { useSectionSlot } from './SectionStrip';
import {
  IconButton, AnatomySection, artDomain, Band, Beside, Button, ConfirmDialog, DataTable, DetailPage, Drawer, Drawing, EmptyState, Facts, FormSection, InfoTip, Link, NoAccessState, PageLinkTo, Row, RowNote, SettingGroup, SettingRow, SettingSwitch, StatusPill, SubSection,
  TextField, Track, TrackStep, createColumnHelper, fitWidth, formatRelative, lazyPanel, showToast, statusPillMetrics, textWidth, useContainerNarrow, useDataView, useDrawerParam, useDrawnType, useGo, useShellData, useStrings, type Tone,
} from '@kit';
import { Select } from './Choose';
import { hostEnv } from '@core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { source, useAllPages, useWrite } from '../data';
import { DOMAIN_STATES, ROUTING_DOMAIN_STATES, allows, domainNameProblem, type Address, type Domain, type DomainState } from '../logic';
import { links as supportLinks } from '../../support/links';
import { links } from '../links';
import { LeadPage } from './MailLead';
import { Area, Rows, StateWord, ThingRow, type ThingState } from '@kit/look';
import strings from '../strings.en.json';
import { manageOff } from './access.pure';
import { useNewMailbox } from './beside';
import { HeldWrites, LimitBand, NEW_PARAM, NotIncluded, NotYetState, ShowAllRealms, StoppedBand, UpgradeButton, addDomainOff, mailNotYet, mailboxesOn, sameSet, tell, useMailCtx, when } from './common';
import { useUpgrade } from './upgrade';
import { useWhileShown } from './whileShown';
import lane from './Lanes.module.css';
import { useWayBackHead } from './PhoneBack';
import lists from './domains/Lists.module.css';
import local from './domains/Domains.strings.en.json';
import { ProvidedDomains } from './domains/Provided';
import { StepRecords } from './domains/Records';
import { DomainHelp } from './domains/Help';
import { DomainSummary } from './domains/Summary';
import { addressesOn, leftOf, needsSetup, recordsOf, stepStatesOf, type StepId } from './domains/summary';

const NewMailbox = lazyPanel(() => import('./Addresses'), 'NewMailbox');

const col = createColumnHelper<Domain>();
// Verified is proved but not receiving yet (mail records missing): a warning, never read as done.
const TONE: Record<DomainState | 'other', Tone> = { pending_proof: 'info', review: 'neutral', verified: 'warn', active: 'ok', failing: 'warn', lost: 'danger', suspended: 'danger', other: 'neutral' };
const ROW_TONE: Record<DomainState | 'other', ThingState['tone']> = { pending_proof: 'wait', review: 'soon', verified: 'wait', active: 'on', failing: 'bad', lost: 'bad', suspended: 'bad', other: 'unsure' };

/** Every address (the Addresses page's own read, shared), to count them by the name after @. Undefined until all are
 *  read, when a read failed, and when there are more than this page reads: a count of only the first ones is too small. */
function useWholeAddresses(): readonly Address[] | undefined {
  const all = useAllPages<Address, undefined>('addresses', undefined);
  return all.capped ? undefined : all.data;
}

/** List account domains above the domains that come with the plan. */
export function Domains() {
  const context = useSectionSlot();
  const t = useStrings(strings);
  const tl = useStrings(local);
  const go = useGo();
  const ctx = useMailCtx();
  // Every page: a domain past the first page still shows (up to the page bound, then the capped notice).
  const list = useAllPages<Domain, undefined>('domains', undefined);
  const addresses = useWholeAddresses();
  const [adding, openAdd, closeAdd] = useDrawerParam('new');
  // "New mailbox" at a domain Hoody provides opens over this page, and closing it stays here. It stands in the address like
  // Add domain: Show all realms mounts the page again, and the form opens again with what was typed.
  const newBox = ctx.canManage ? () => openAdd('mailbox') : undefined;
  const newMailbox = adding === 'mailbox' ? <NewMailbox onClose={closeAdd} /> : null;
  const drawn = useDrawnType();
  const columns = useMemo(() => {
    const leftWords = (r: Domain): string => { const left = leftOf(r); return left === null ? '' : tl(`left.${left}`); };
    const countWords = (r: Domain): string => {
      const n = addresses === undefined ? -1 : addressesOn(addresses, r.name);
      return n < 0 ? '' : n === 0 ? tl('addr.none') : tl('addr.count', { count: n });
    };
    // The least State, What's left and Addresses take: the words these rows show, whole, so all three stand beside the
    // Email menu at 1440. The kit measures a pill at 12 px and the look draws it at 13 px; then the cell's own padding
    // (12 px each side). A terminal keeps fixed widths.
    const rows = list.data ?? [];
    const least = hostEnv().browserPage === true
      ? {
          state: Math.ceil((textWidth(rows.map((r) => t(`domain.state.${r.state}`)), statusPillMetrics(true)) * 13) / 12) + 24,
          left: { size: 'fit' as const, minWidth: fitWidth(rows.map(leftWords), { drawn }), fitText: leftWords },
          addresses: { size: 'fit' as const, minWidth: fitWidth(rows.map(countWords), { drawn }), fitText: countWords },
        }
      : { state: 220, left: { width: '200px' }, addresses: { width: '130px' } };
    return [
      // The name is a link at rest, so a row shows that it opens the domain's page (its setup steps, Check now, catch-all).
      col.accessor('name', { header: t('col.domain'), meta: { pinned: true }, cell: (c) => <Link href={`/mail/domains/${encodeURIComponent(c.row.original.id)}`} variant="nav">{c.getValue()}</Link> }),
      // Sized to its longest state's pill ("Waiting for verification"), never cut: its floor keeps the whole pill, so a
      // narrower table drops Catch-all first.
      col.accessor('state', {
        header: t('col.state'), meta: { size: 'fit', minWidth: least.state, fitMetrics: statusPillMetrics(true), fitText: (r) => t(`domain.state.${r.state}`), priority: 1, list: 'status' },
        cell: (c) => <StatusPill tone={TONE[c.getValue()]} dot>{t(`domain.state.${c.getValue()}`)}</StatusPill>,
      }),
      // What is left to add, from the row's own check states (a list row carries no records): the step's records by name.
      col.accessor((r) => leftOf(r) ?? '', {
        id: 'left', header: tl('col.left'), meta: { ...least.left, priority: 2, listLabel: true },
        cell: (c) => leftWords(c.row.original),
      }),
      col.accessor((r) => (addresses === undefined ? -1 : addressesOn(addresses, r.name)), {
        id: 'addresses', header: tl('col.addresses'), meta: { ...least.addresses, priority: 3, list: false },
        cell: (c) => countWords(c.row.original),
      }),
      // A phone's list says the state and what is left; the domain's own page says the rest.
      col.accessor((r) => (r.catchAll ? 1 : 0), { id: 'catchAll', header: t('col.catchAll'), meta: { width: '110px', priority: 4, list: false }, cell: (c) => (c.row.original.reduced ? '' : t(c.getValue() ? 'domain.on' : 'domain.off')) }),
      col.accessor((r) => r.lastCheckAt ?? 0, { id: 'checked', header: t('col.checked'), meta: { width: '140px', priority: 4, listLabel: true }, cell: (c) => (c.getValue() ? formatRelative(c.getValue()) : '') }),
    ];
  }, [t, tl, addresses, list.data, drawn]);
  const narrow = useContainerNarrow(560);
  // A few domains are read at a glance: search and filter come with the ninth.
  const few = hostEnv().browserPage === true && (list.data?.length ?? 0) < 9;
  const view = useDataView<Domain>({
    rows: list.data,
    columns,
    getRowId: (r) => r.id,
    search: few ? false : ['name'],
    filters: few ? [] : [{ id: 'state', label: t('filter.state'), value: (r) => r.state, options: DOMAIN_STATES.map((s) => ({ value: s, label: t(`domain.state.${s}`) })) }],
    sort: 'name',
    pageSize: 6,
    more: true,
    isLoading: list.isPending,
    error: list.error ?? undefined,
  });
  const allowed = ctx.usage === undefined || allows(ctx.usage, 'custom_domains_allowed');
  const none = list.data !== undefined && list.data.length === 0;
  // With no upgrade button to press here, the band on a plan without own domains says where the plan changes.
  const up = useUpgrade();
  // Email not offered to this account yet: the calm sentence under the title, no Add domain that could only be refused.
  if (mailNotYet(ctx))
    return (
      <LeadPage header={{ context, sign: 'web', title: t('tab.domains'), subtitle: t('domain.subtitle') }}>
        <NotYetState />
      </LeadPage>
    );
  // A plan without own domains still has the ones Hoody provides: match full card width with the section below.
  if (!allowed && none)
    return (
      <>
        <LeadPage header={{ context, sign: 'web', title: t('tab.domains'), subtitle: t('domain.subtitle') }}>
          <AnatomySection id="mail-domains-plan" title={t('domain.listTitle')} headless state={{ kind: 'ready' }}>
            <NotIncluded feature="custom_domains_allowed" size="sm" />
          </AnatomySection>
          <ProvidedDomains domains={ctx.domains} error={ctx.domainsError} account={ctx.account} addresses={addresses} onRetry={ctx.refetchDomains} onNew={newBox} />
        </LeadPage>
        {newMailbox}
      </>
    );
  const off = addDomainOff(t, ctx);
  // A handful is read as rows, what needs the person first; loading, a failure, none and many stay the table's.
  const asRows = few && !none && list.data ? [...list.data].sort((a, b) => Number(needsSetup(leftOf(b))) - Number(needsSetup(leftOf(a))) || a.name.localeCompare(b.name)) : null;
  const rowLine = (d: Domain): string => {
    const left = leftOf(d), n = addresses === undefined ? 0 : addressesOn(addresses, d.name);
    return [
      left === null || left === 'nothing' ? '' : ['proof', 'mail', 'sign', 'mailSign'].includes(left) ? tl('row.toAdd', { what: tl(`left.${left}`) }) : tl(`left.${left}`),
      // Not read, or more than the page reads: nothing is said, never "No address".
      n > 0 ? tl('addr.count', { count: n }) : left === 'nothing' && addresses !== undefined ? tl('row.noAddress') : '',
      d.catchAll && !d.reduced ? tl('row.catchAll') : '',
    ].filter(Boolean).join(' · ');
  };
  return (
    <>
      <LeadPage
        // Add domain stays in the header (a phone's floating button would cover the rows).
        header={{ context, sign: 'web', title: t('tab.domains'), subtitle: t('domain.subtitle'), menu: few && !none ? <IconButton icon="reload" label={t('list.again')} onPress={() => void list.refetch()} /> : undefined, primaryAsFab: false, primary: none ? undefined : { label: t('domain.add'), icon: 'plus', glyph: 'plus', onPress: () => openAdd('1'), isDisabled: off !== undefined, disabledReason: off } }}
        notice={
          <>
            <StoppedBand />
            {/* Why Add domain is off, said where touch reads it (no hover): a plan without own domains, or a key for one realm. */}
            {!allowed ? (
              <Band tone="neutral" icon="info" actions={<UpgradeButton />}>{up === null ? `${t('ent.custom_domains_allowed.off')} ${t('ent.next')}` : t('ent.custom_domains_allowed.off')}</Band>
            ) : ctx.realmLimited ? <Band tone="neutral" icon="info">{t('tok.realm')}</Band> : null}
            {/* Without own domains in the plan the band above already offers the upgrade. */}
            {allowed ? <LimitBand usage={ctx.usage} k="max_custom_domains" /> : null}
            {/* A table says it itself; the few domains drawn as rows have no place of their own for it. */}
            {asRows && list.error ? (
              <Band tone="warn" error={list.error} actions={<Button size="sm" icon="reload" onPress={() => void list.refetch()}>{t('list.moreAgain')}</Button>}>{tl('list.old')}</Band>
            ) : null}
            {list.capped === true ? <Band tone="neutral" icon="info">{t('list.capped', { count: list.data?.length ?? 0 })}</Band> : null}
          </>
        }
      >
        {asRows ? (
          <Area title={t('domain.listTitle')}>
            <div className={lists.own}>
            <Rows label={t('domain.listTitle')}>
              {asRows.map((d) => (
                <ThingRow key={d.id} sign="web" name={d.name} line={rowLine(d) || undefined} href={`/mail/domains/${encodeURIComponent(d.id)}`}
                  state={{ tone: ROW_TONE[d.state], label: t(`domain.state.${d.state}`) }}
                  // On a phone the name and what is left come first; the time stands on the domain's own page.
                  end={d.lastCheckAt && !narrow ? tl('row.checked', { when: formatRelative(d.lastCheckAt) }) : undefined} />
              ))}
            </Rows>
            </div>
          </Area>
        ) : (
        /* The section is the list's state home (the kit draws loading and failure there); flush, so the table is not boxed twice. */
        <AnatomySection id="mail-domains" title={t('domain.listTitle')} state={{ kind: 'ready' }} flush>
        <DataTable
          fill={false}
          bare={few}
          label={t('tab.domains')}
          columns={columns}
          view={view}
          onRetry={() => void list.refetch()}
          onRefresh={() => void list.refetch()}
          noMatch={t('domain.noMatch')}
          countLabel={(n) => t('domain.count', { count: n })}
          // The row's open is an action of its own, so a touch row shows that it opens (the kit's open cue). A domain with
          // records still to add also says so as its one inline action (it opens the same page, at the step to do).
          actions={(r) => [
            { id: 'open', label: t('row.open', { name: r.name }), rowOpen: true, onAction: () => go(`/mail/domains/${encodeURIComponent(r.id)}`) },
            ...(needsSetup(leftOf(r)) ? [{ id: 'finish', label: tl('row.finish', { name: r.name }), short: tl('row.finishShort'), inline: true, onAction: () => go(`/mail/domains/${encodeURIComponent(r.id)}`) }] : []),
          ]}
          storageKey="mail-domains"
          empty={
            <EmptyState size="sm" icon="globe" picture={<Drawing art={artDomain} />} title={t('empty.domains.title')} body={t('empty.domains.body')} action={<Button variant="primary" icon="plus" isDisabled={off !== undefined} disabledReason={off} onPress={() => openAdd('1')}>{t('domain.add')}</Button>} />
          }
        />
        </AnatomySection>
        )}
        <ProvidedDomains domains={ctx.domains} error={ctx.domainsError} account={ctx.account} addresses={addresses} onRetry={ctx.refetchDomains} onNew={newBox} />
      </LeadPage>
      {adding === '1' && <AddDomain onClose={closeAdd} off={off} />}
      {newMailbox}
    </>
  );
}

/** `off`: why no domain can be added now (the plan, the key, the account or the limit), as the list's Add domain says
 *  it: the drawer opened straight from its address (?new=1) keeps Add off with that reason. */
function AddDomain({ onClose, off }: { onClose: () => void; off?: string }) {
  const t = useStrings(strings);
  const go = useGo();
  const [name, setName] = useState('');
  const add = useWrite<{ name: string; realms?: readonly string[] }, unknown>('domainAdd');
  // Made in one realm's view, the domain joins that realm, so its page opens in the view it was made in (a domain in
  // no realm shows in All realms only).
  const { realmId } = useShellData();
  const realms = realmId && realmId !== 'all' ? [realmId] : undefined;
  const bad = name !== '' && domainNameProblem(name);
  const held = add.held.length > 0;
  // What Add waits for, said in the footer (touch has no hover): a name, then one that is a domain.
  const reason = held || off !== undefined ? undefined : !name ? t('domain.reason.empty') : bad ? t('domain.reason.bad') : undefined;
  // The new domain's page takes the drawer's place in history (one entry, so Back leads to the list, never to the
  // drawer again). It is opened once the drawer holds nothing to keep, so no "discard" ask stands in its way.
  const [goTo, setGoTo] = useState<string | null>(null);
  useEffect(() => {
    if (goTo !== null) go(goTo, { replace: true });
  }, [goTo, go]);
  const submit = async () => {
    const r = await add.run({ name, ...(realms ? { realms } : {}) });
    if (!tell(t, t('domain.addFailed'), r, () => add.check())) return;
    const id = (r.data as { id?: unknown } | undefined)?.id;
    if (typeof id !== 'string') return onClose();
    setName('');
    setGoTo(`/mail/domains/${encodeURIComponent(id)}`);
  };
  // Check again proved the lost add made: as an answered add, the new domain's page (by the receipt's id), else close.
  const proved = add.lastCheck?.verdict === 'applied';
  const provedId = add.lastResource;
  useEffect(() => {
    if (!proved) return;
    setName('');
    if (provedId) setGoTo(`/mail/domains/${encodeURIComponent(provedId)}`);
    else onClose();
  }, [proved, provedId, onClose]);
  return (
    <Drawer sign="web" safe={t('domain.safe')} resizeKey="mail-domain-add" overlayId="mail-domain-add" size="sm" height="fit" isOpen onOpenChange={(o) => (o ? undefined : onClose())} title={t('domain.add')} subtitle={t('domain.subtitle')} dirty={name !== ''} busy={add.running}
      {...(add.running ? {} : { guardParams: NEW_PARAM })}
      reasonIcon="info" reason={reason}
      primary={<Button variant="primary" busy={add.running} isDisabled={!name || bad || held || off !== undefined} disabledReason={held ? t('held.create') : off ?? reason} onPress={() => void submit()}>{t('domain.add')}</Button>}
    >
      <HeldWrites write={add} text={t('held.create')} overlay="mail-dom-held" />
      <FormSection>
        {off !== undefined && !held ? <Band tone="neutral" icon="info" /* noDetails: a state of the plan, key or account, not a failed request */>{off}</Band> : null}
        {/* While the add is held, the name stays as it was pressed (Check again may prove it made). */}
        <TextField label={t('domain.name')} value={name} isReadOnly={held} onChange={(v) => setName(v.trim().toLowerCase())} placeholder={t('domain.placeholder')} errorMessage={bad ? t('domain.nameBad') : undefined} description={t('domain.nameHelp')} />
      </FormSection>
    </Drawer>
  );
}

export function DomainDetail({ id }: { id: string }) {
  const t = useStrings(strings);
  const tl = useStrings(local);
  const go = useGo();
  const removed = useWhileShown(() => go('/mail/domains'));
  const ctx = useMailCtx();
  const q = source.useQuery<Domain, string>('domain', id);
  const addresses = useWholeAddresses();
  const check = useWrite<{ id: string; before: number | null }>('domainCheck');
  const setW = useWrite<{ id: string; catchAll?: boolean; target?: string | null }>('domainSet');
  const removeW = useWrite<{ id: string; withMailboxes?: boolean; mailboxIds?: readonly string[] }>('domainRemove');
  const [removal, openRemoval, closeRemoval] = useDrawerParam('win');
  const removing = removal === 'mail-remove-domain';
  const phone = useContainerNarrow(560);
  // The addresses the removal confirm was opened (or last refreshed) with; null while it is closed.
  const [asked, setAsked] = useState<readonly string[] | null>(null);
  const [changed, setChanged] = useState(false);
  const [waitUntil, setWaitUntil] = useState<number | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  // Refused once as in use while no mailbox of it was listed: the next confirm takes the hidden ones along.
  const [forceWith, setForceWith] = useState(false);
  // The mailboxes the API named as on the domain when it refused (MAIL_DOMAIN_IN_USE): the next confirm sends these.
  const [apiIds, setApiIds] = useState<readonly string[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // Back also closes the question. Its server refusal belongs to this opening alone.
  useEffect(() => {
    if (removing) return;
    setAsked(null);
    setChanged(false);
    setForceWith(false);
    setApiIds(null);
  }, [removing]);
  // The domain's mailboxes can sit in any realm: Remove is offered only where all of them show.
  const { realmId, setRealm } = useShellData();
  const allRealms = realmId === 'all';
  // The setup step the person opened, kept while the steps' states stay as they were; once a check moves them, the
  // first step still to do opens again (a proved domain moves on to its mail records, never stays on the proof).
  const [picked, setPicked] = useState<{ states: string; id: string | null } | null>(null);
  // Check again comes back once the wait is over (a render is scheduled for that moment).
  useEffect(() => {
    if (waitUntil === null) return;
    const h = setTimeout(() => setWaitUntil(null), Math.max(0, waitUntil - Date.now()));
    return () => clearTimeout(h);
  }, [waitUntil]);
  // "New mailbox" in the catch-all's list: the made one is chosen as a picked one is (set below, once the domain is read).
  const deliverTo = useRef<(id: string) => void>(() => undefined);
  const adding = useNewMailbox((made) => deliverTo.current(made), ctx.canManage && !ctx.realmLimited && q.data?.reduced !== true);
  // Loading or failed, the way back to the list stays (a phone shows no section strip on a domain's page, and its trail
  // folds to "‹ Domains", drawn only with an item after it).
  const crumbs = [{ label: t('tab.domains'), href: '/mail/domains' }, { label: t('domain.name') }];
  const wayBack = useWayBackHead(q.data ? [{ label: t('tab.domains'), href: '/mail/domains' }, { label: hostEnv().browserPage === true ? '/' : q.data.name, literal: true }] : crumbs, { name: t('tab.domains'), href: '/mail/domains' });
  if (q.isPending) return <DetailPage className={lane.detail} header={{ title: t('tab.domains'), ...wayBack }} state={{ kind: 'loading' }}>{null}</DetailPage>;
  if (q.error || !q.data) return <DetailPage className={lane.detail} header={{ title: t('tab.domains'), ...wayBack }} state={{ kind: 'failed', error: q.error, onRetry: () => void q.refetch() }}>{null}</DetailPage>;
  const d = q.data;
  const onIt = ctx.mailboxes && ctx.mailboxesComplete ? mailboxesOn(ctx.mailboxes, d.name) : undefined;
  const onItNow = (onIt ?? []).map((m) => m.address ?? '');
  const shownIds = (onIt ?? []).map((m) => m.id);
  // Named by the API but not listed here (being deleted, or not shown in this view): said as such in the confirm.
  const unlisted = forceWith && (apiIds === null || apiIds.some((id) => !shownIds.includes(id)));
  const baseBody = onItNow.length > 0 ? t('domain.removeBodyWith', { count: onItNow.length }) : t('domain.removeBody');
  const fullBody = unlisted ? t('remove.hiddenToo', { text: baseBody }) : baseBody;
  const removeBody = changed ? t('remove.changedThen', { text: fullBody }) : fullBody;
  const manage = ctx.canManage && !ctx.realmLimited && !d.reduced;
  // Why Remove is off, the reason that holds everywhere first: the account or this sign-in's rights (manageOff); a
  // domain support paused (the API refuses its removal from any view; only support can act); a key pinned to one
  // realm; one realm picked by a whole-account sign-in (All realms removes it); else the addresses are still being read.
  const removeOff = (!manage ? manageOff(t, ctx) : undefined)
    ?? (d.state === 'suspended' ? t('domain.suspendedRemove')
      : !manage && ctx.realmLimited ? t('tok.realm')
        : !manage || !allRealms ? t('domain.allRealmsOnly')
          : t('mailboxes.reading'));
  // The steps in the docs' order (ownership, signing, mail; any record kind this page does not know last).
  // The steps in the docs' order: ownership, signing, mail (any record kind this page does not know last).
  const { prove: stepProve, sign: stepSign, receive: stepReceive, send: stepSend } = stepStatesOf(d);
  const hasSend = recordsOf(d, 'send').length > 0;
  const stepStates = `${stepProve} ${stepSign} ${stepReceive} ${hasSend ? stepSend : '-'}`;
  const firstToDo = ([['prove', stepProve], ['sign', stepSign], ['receive', stepReceive], ...(hasSend ? [['send', stepSend]] : [])] as const).find(([, st]) => st === 'now')?.[0] ?? null;
  const openStep = picked !== null && picked.states === stepStates ? picked.id : firstToDo;
  // A failing domain's steps still to do carry the warning on the step itself.
  const failingTone = (st: string): 'warn' | undefined => (d.state === 'failing' && st === 'now' ? 'warn' : undefined);
  // A done step's row ends in what was found ("2 found"), so it reads as checked, not only ticked.
  const foundOf = (step: StepId): string | undefined => {
    const n = recordsOf(d, step).length;
    return n === 0 ? undefined : tl('step.found', { count: n });
  };
  const checkNow = async () => {
    const r = await check.run({ id: d.id, before: d.lastCheckAt ?? null });
    if (r.outcome === 'failed' && r.retryAfter) {
      // Checked a moment ago, or the account's own pace for changes: Check now turns off until then, and the toast says
      // which (touch has no hover). Only MAIL_CHECK_TOO_SOON is about this domain.
      const until = Date.now() + r.retryAfter * 1000;
      setWaitUntil(until);
      showToast({ title: t(r.code === 'MAIL_CHECK_TOO_SOON' ? 'domain.checkSoon' : 'domain.checkPaced', { name: d.name }), body: t('wait.until', { when: when(until) }), tone: 'info', id: 'mail-domain-wait' });
    } else if (tell(t, t('domain.checkFailed'), r, () => check.check())) showToast({ title: t('domain.checked', { name: d.name }), tone: 'ok', id: 'mail-domain-checked' });
  };
  const waiting = waitUntil !== null && waitUntil > Date.now();
  // A paused domain or one under review waits on support and a lost one is retired: a new check changes none of them, so
  // the action is off and says why.
  const settled = d.state === 'suspended' ? t('domain.checkPaused') : d.state === 'review' ? t('domain.checkReview') : d.state === 'lost' ? t('domain.checkLost') : undefined;
  const routes = ROUTING_DOMAIN_STATES.includes(d.state);
  // Catch-all: the mailbox it delivers to is chosen first; turning it on sends both. Off stays possible after a downgrade.
  const targets = (ctx.mailboxes ?? []).filter((m) => m.role === 'owner' && m.state === 'active');
  // The mailbox the domain delivers to is not among this view's own (another realm's, or one no longer here): while
  // catch-all is on it stays the one sent; off, a mailbox the picker can show is picked instead (never a hidden one).
  const targetHidden = d.catchAllMailboxId != null && ctx.mailboxes !== undefined && !targets.some((m) => m.id === d.catchAllMailboxId);
  // The account's default mailbox is picked when it is one of them, and the only mailbox there is needs no choosing.
  const chosen = target ?? (d.catchAll || !targetHidden ? d.catchAllMailboxId : null) ?? targets.find((m) => m.id === ctx.account?.defaultMailboxId)?.id ?? (targets.length === 1 ? targets[0]!.id : null);
  const catchAllOff = ctx.usage?.items.get('catch_all_allowed')?.allowed === false;
  const noBoxWhy = ctx.mailboxes !== undefined && targets.length === 0 ? t('compose.noBoxYet') : undefined;
  const onReason = !manage ? undefined : catchAllOff ? t('ent.catch_all_allowed.off') : d.state === 'suspended' ? t('domain.catchAllPaused') : d.state === 'lost' ? t('domain.catchAllLost') : !routes ? t('domain.catchAllNotYet') : noBoxWhy ?? (chosen === null ? t('domain.catchAllPick') : undefined);
  const setCatchAll = async (on: boolean) => {
    const r = await setW.run(on ? { id: d.id, catchAll: true, target: chosen } : { id: d.id, catchAll: false });
    tell(t, t('domain.setFailed'), r, () => setW.check());
  };
  const setTargetTo = async (v: string) => {
    setTarget(v);
    if (!d.catchAll) return;
    const r = await setW.run({ id: d.id, target: v });
    // Not done (refused, or no answer yet): the picker shows the mailbox the domain is known to deliver to.
    if (r.outcome !== 'done') setTarget(null);
    tell(t, t('domain.setFailed'), r, () => setW.check());
  };
  deliverTo.current = (made) => void setTargetTo(made);
  const canRemove = manage && allRealms && d.state !== 'suspended';
  if (removing && canRemove && asked === null && onIt !== undefined) setAsked(onItNow);
  const confirmRemove = async () => {
    // The set shown must be the set now: a mailbox that came or went since the confirm opened is shown again first.
    if (onIt === undefined) return;
    if (asked === null || !sameSet(asked, onItNow)) {
      setAsked(onItNow);
      setChanged(true);
      return;
    }
    // The mailboxes confirmed go along by id: the API removes the domain only when they are still the ones on it.
    // An empty confirmed list sends no ids, so the API would compare nothing: mailboxes go along only with a list to
    // compare, or when the API's refusal named none it could send.
    const ids = apiIds ?? shownIds;
    const r = await removeW.run({ id: d.id, withMailboxes: ids.length > 0 || (forceWith && apiIds === null), mailboxIds: ids });
    if (r.outcome === 'failed' && r.code === 'MAIL_DOMAIN_IN_USE') {
      // The domain's mailboxes are not the ones shown (one came, went, or is not listed here): read them again and ask
      // once more; that confirm sends the ones the API named.
      setRefreshing(true);
      setAsked([]);
      setChanged(true);
      setApiIds(r.refusalData?.mailbox_ids ?? null);
      try { await ctx.refetchMailboxes(); } finally { setRefreshing(false); }
      setForceWith(true);
      return;
    }
    setForceWith(false);
    setApiIds(null);
    if (tell(t, t('domain.removeFailed'), r)) removed();
    else closeRemoval();
  };
  return (
    <DetailPage
      className={lane.detail}
      header={{
        title: d.name,
        ...wayBack,
        // The state's word, and what it means on a press or a resting mouse (every state, the reduced view's too).
        // On the web it has the sign the list gives it.
        meta: hostEnv().browserPage === true
          ? <StateWord tone={ROW_TONE[d.state]} label={<InfoTip text={tl(`tip.${d.state}`)} subject={t(`domain.state.${d.state}`)}>{t(`domain.state.${d.state}`)}</InfoTip>} />
          : <StatusPill tone={TONE[d.state]} dot tip={tl(`tip.${d.state}`)}>{t(`domain.state.${d.state}`)}</StatusPill>,
        // Checking the records again is what a person comes back here to do: the page's one primary action, the accent
        // only while something is missing. A working domain (or one a check can't change) keeps it, quiet.
        primaryAsFab: false,
        primaryQuiet: d.state === 'active' || settled !== undefined,
        // A phone's head folds a button with a sign to the sign alone; here it keeps its words.
        primary: manage ? { label: t('domain.check'), ...(phone ? {} : { icon: 'reload' as const }), onPress: () => void checkNow(), busy: check.running, isDisabled: settled !== undefined || waiting || check.held.length > 0, disabledReason: settled ?? (waiting ? t('wait.until', { when: when(waitUntil) }) : t('held.setting')) } : undefined,
      }}
      banner={
        <>
          <HeldWrites write={setW} text={t('held.setting')} overlay="mail-domset-held" />
          <HeldWrites write={check} text={t('held.domainCheck')} overlay="mail-domcheck-held" />
          <HeldWrites write={removeW} text={t('held.domainRemove')} overlay="mail-domremove-held" dismissOnly />
          <StoppedBand />
          {d.state === 'lost' && <Band tone="danger" /* noDetails: a state of the account or address, not a failed request */ icon="warn">{t('domain.lost')}</Band>}
          {/* Only support lifts this pause: the band says so and carries the way to them (nothing where Support is not served). */}
          {d.state === 'suspended' && <Band tone="danger" /* noDetails: a state of the account or address, not a failed request */ icon="warn" actions={<PageLinkTo href={supportLinks.newTicket}>{t('sus.ask')}</PageLinkTo>}>{t('domain.suspended')}</Band>}
          {/* A failing, reviewed or not yet working domain says so on its plate (parts/domains/Summary.tsx), with what is
              next: support reviewing it, setup incomplete (mail arrives once the MX records are found; after that only the
              signing records are left), or every record found (Check now finishes it; without Check now, the next check). */}
        </>
      }
      // Remove retires the domain's addresses: the page's menu, last, confirmed; never a button beside Check now.
      menu={[{ id: 'remove', label: t('domain.remove'), icon: 'trash', tone: 'danger', opens: true, isDisabled: !manage || !allRealms || onIt === undefined || d.state === 'suspended', disabledReason: removeOff, onAction: () => openRemoval('mail-remove-domain') }]}
      state={{ kind: 'ready' }}
    >
      {/* One realm reads the domain's name, state and catch-all fields only (the API's reduced view of its owner; the
          mail list reads the catch-all to say how an email arrived, this page does not): where the steps and records are,
          with the way there; waiting for verification also says what verifying is. Two ways in: a key or sign-in pinned
          to the realm (ctx.realmLimited) needs a sign-in for the whole account (Sign out, as every account page shows
          it; the terminal's button leaves the Hub, so the words name no web-only step); a whole-account session that
          picked one realm in the switcher only needs All realms (Show all realms). Lost and suspended say all there is
          in their band and the chip's tip: no setup steps to point at. */}
      {d.reduced ? (
        d.state === 'lost' || d.state === 'suspended' ? null
          : ctx.realmLimited
            ? <NoAccessState title={tl(d.state === 'pending_proof' ? 'reduced.proveTitle' : 'reduced.title')} body={d.state === 'pending_proof' ? tl('reduced.prove', { domain: d.name }) : tl('reduced.where')} signOut />
            : <NoAccessState title={tl(d.state === 'pending_proof' ? 'reduced.proveTitle' : 'reduced.title')} body={d.state === 'pending_proof' ? tl('reduced.proveAll', { domain: d.name }) : tl('reduced.whereAll')} icon="realm" action={<ShowAllRealms />} />
      ) : (
        <>
          <DomainSummary d={d} manage={manage} addresses={addresses && addressesOn(addresses, d.name)} />
          {/* A lost domain's one thing left to do comes first, right under its band: export the mailboxes on it. */}
          {d.state === 'lost' && onIt !== undefined && onIt.length > 0 && (
            <Facts
              layout="spec"
              columns={1}
              label={t('domain.lostExport')}
              items={onIt.map((m) => ({ label: m.address ?? '', value: t('domain.lostOpen'), href: `/mail/addresses/${encodeURIComponent(m.id)}?section=data` }))}
            />
          )}
          {/* The steps and the questions about them are one card: the hint for typing the records closes the steps. */}
          <AnatomySection id="mail-domain-steps" title={t('domain.steps')} state={{ kind: 'ready' }}>
          <Track label={t('domain.steps')} open={openStep} onOpen={(id) => setPicked({ states: stepStates, id })} onClose={() => setPicked({ states: stepStates, id: null })}>
            <TrackStep id="prove" state={stepProve} tone={failingTone(stepProve)} name={t('domain.step.prove')} why={t('domain.why.prove')} result={foundOf('prove')}>
              <StepRecords d={d} step="prove" />
            </TrackStep>
            <TrackStep id="sign" state={stepSign} tone={failingTone(stepSign)} name={t('domain.step.sign')} why={t('domain.why.sign')} result={foundOf('sign')}>
              <StepRecords d={d} step="sign" purpose={tl('purpose.sign')} />
            </TrackStep>
            <TrackStep id="receive" state={stepReceive} tone={failingTone(stepReceive)} name={t('domain.step.receive')} why={t('domain.why.receive')} result={foundOf('receive')}>
              <StepRecords d={d} step="receive" purpose={tl('purpose.receive', { domain: d.name })} />
            </TrackStep>
            {hasSend && (
              <TrackStep id="send" state={stepSend} tone={failingTone(stepSend)} name={t('domain.step.send')} why={tl('why.send')} result={foundOf('send')}>
                <StepRecords d={d} step="send" purpose={tl('purpose.send')} />
              </TrackStep>
            )}
          </Track>
          {firstToDo !== null && <RowNote>{t('domain.dnsHint', { domain: d.name })}</RowNote>}
          <DomainHelp d={d} setup={firstToDo !== null} />
          </AnatomySection>
          <AnatomySection id="mail-domain-catchall" title={t('domain.catchAllTitle')} description={tl('catchAll.line')} state={{ kind: 'ready' }}>
          <SettingGroup variant="field">
            {/* The mailbox is picked first, then the switch: the picker is off while catch-all cannot be turned on
                (a choice made then would be kept nowhere). */}
            {/* On one realm's view the mailbox it delivers to can be another realm's: said, so the empty picker is not read as none. */}
            <SettingRow label={t('domain.catchAllTarget')} help={d.catchAll && targetHidden && !allRealms ? t('domain.catchAllElsewhere') : t('domain.targetHelp')}>
              <Select letters={false} aria-label={t('domain.catchAllTarget')} value={chosen ?? undefined} isDisabled={!manage || setW.running || targets.length === 0 || (!d.catchAll && (!routes || catchAllOff))}
                onChange={(v: string) => void setTargetTo(v)}
                options={targets.map((m) => ({ value: m.id, label: m.address ?? '' }))} add={adding.add} />
            </SettingRow>
            <SettingSwitch
              label={t('domain.catchAll')}
              // No mailbox yet: the catch-all has nowhere to deliver; the reason is the way to make one.
              help={d.catchAll ? t('domain.catchHelp') : onReason !== undefined && onReason === noBoxWhy ? <Link href={links.newMailbox}>{onReason}</Link> : onReason ?? t('domain.catchHelp')}
              isSelected={d.catchAll === true}
              isDisabled={!manage || setW.running || (!d.catchAll && onReason !== undefined)}
              onChange={(on) => void setCatchAll(on)}
            />
          </SettingGroup>
          {/* Not part of the plan: the way to one it is part of, where this person can choose one. */}
          {manage && catchAllOff && !d.catchAll ? <Row><UpgradeButton /></Row> : null}
          </AnatomySection>
          {/* Remove is offered in All realms only: in one realm's view the way there, with why, as the page's last line. */}
          {manage && !allRealms && setRealm && d.state !== 'suspended' ? <Band tone="neutral" icon="info" actions={<ShowAllRealms />}>{t('domain.allRealmsNote')}</Band> : null}
        </>
      )}
      <ConfirmDialog sign="web"
        overlayId="mail-domains-confirm-1"
        tone="danger"
        isOpen={removing && canRemove && asked !== null}
        onOpenChange={(o) => { if (!o) closeRemoval(); }}
        title={t('domain.removeTitle', { domain: d.name })}
        body={removeBody}
        consequences={onItNow}
        confirmLabel={t('domain.remove')}
        busy={removeW.running || refreshing}
        confirmDisabled={onIt === undefined || refreshing || removeW.held.length > 0}
        confirmDisabledReason={removeW.held.length > 0 ? t('held.domainRemove') : t('mailboxes.reading')}
        onConfirm={() => void confirmRemove()}
      />
      <Beside panel={adding.panel} />
    </DetailPage>
  );
}
