// Forwarding: destinations (each confirmed by its owner before anything is forwarded; paused after a bounce or a
// complaint) and rules (a source, confirmed destinations, keep a copy or forward only, and filters). Shown only once
// forwarding is released and included, and only on a key that may read account settings.
import {
  AnatomySection, artForward, Band, Beside, Button, Checkbox, CheckboxGroup, ConfirmDialog, DataTable, Drawer, Drawing, EmptyState, FormSection, NoAccessState, Notice, RadioGroup, Select, StatusPill, SettingGroup, SettingSwitch, TablePage, TextField,
  createColumnHelper, formatDate, formatNumber, isMailAddress, maskId, showToast, statusPillMetrics, useDataView, useDrawerParam, useGo, useSearchParam, useStrings, type RowActionEntry,
} from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { source, useAllPages, useWrite, type RuleVars } from '../data';
import { DEST_STATES, FWD_MODES, ROUTING_DOMAIN_STATES, allows, destPaused, destRestart, destSuppressed, receiveOnly, ruleEditWidens, type Address, type Destination, type Domain, type FwdMode, type FwdRule, type Paged } from '../logic';
import strings from '../strings.en.json';
import { manageOff, sendOff } from './access.pure';
import { useNewMailbox } from './beside';
import { HeldWrites, LimitBand, NEW_PARAM, NotIncluded, ReceiveOnlyBand, STATE_ROOM, StoppedBand, limitReason, receiveOnlyText, sameSet, tell, useFreeServerWay, useMailCtx, usePurpose, when } from './common';

const dcol = createColumnHelper<Destination>();
const rcol = createColumnHelper<FwdRule>();
/** A rule left on that is paused only because its address paused (a bounce, a complaint): forwarding waits on the address. */
const byAddress = (r: FwdRule): boolean => r.state === 'active' && r.effectiveState === 'paused';
const ruleStateKey = (r: FwdRule) => (byAddress(r) ? 'fwd.rule.waiting' : `fwd.rule.${r.effectiveState}` as const);

export function Forwarding() {
  const t = useStrings(strings);
  const purpose = usePurpose(t('fwd.subtitle'));
  const go = useGo();
  const ctx = useMailCtx();
  const [tabP, setTab] = useSearchParam('tab');
  const tab = tabP === 'destinations' ? 'destinations' : 'rules';
  const [adding, openAdd, closeAdd] = useDrawerParam('new');
  // A destination was just added: once its drawer has closed (the close may step back in history), the list it went
  // to is shown, where it waits for its confirmation.
  const [toDests, setToDests] = useState(false);
  useEffect(() => {
    if (!toDests || adding !== undefined) return;
    setToDests(false);
    setTab('destinations', { replace: true });
  }, [toDests, adding, setTab]);
  const dests = source.useQuery<Paged<Destination>>('destinations');
  const rules = source.useQuery<Paged<FwdRule>>('fwdRules');
  const resend = useWrite<{ id: string; last: number | null }>('destinationResend');
  const resume = useWrite<{ id: string; state: 'confirmed' | 'pending' }>('destinationResume');
  const removeD = useWrite<string>('destinationRemove');
  const setRule = useWrite<{ id: string; state: 'active' | 'paused' }>('fwdRuleSet');
  const removeR = useWrite<string>('fwdRuleRemove');
  const [editing, setEditing] = useState<FwdRule | null>(null);
  // Names for rule sources that are an address or a custom domain (an id never shows in full).
  const kinds = new Set((rules.data?.items ?? []).map((r) => r.sourceKind));
  const addrs = source.useQuery<Paged<Address>, undefined>('addresses', undefined, { enabled: kinds.has('address') });
  const doms = source.useQuery<Paged<Domain>, undefined>('domains', undefined, { enabled: kinds.has('domain') });
  // What the confirm asks: removing a destination or a rule, or resuming forwarding that is forward-only (each email
  // forwarded there then goes to Trash here), so a rule paused long ago is not turned back on unknowingly.
  const [confirm, setConfirm] = useState<{ kind: 'dest' | 'rule' | 'resumeDest' | 'resumeRule'; id: string; label: string; state?: 'confirmed' | 'pending'; unread?: boolean } | null>(null);
  const destName = (id: string) => dests.data?.items.find((d) => d.id === id)?.address ?? maskId(id);
  const sourceName = (r: FwdRule): string => {
    if (r.sourceKind === 'mailbox') return ctx.mailboxes?.find((m) => m.id === r.sourceId)?.address ?? maskId(r.sourceId);
    if (r.sourceKind === 'tag') return `${ctx.mailboxes?.find((m) => m.id === r.sourceId)?.address ?? maskId(r.sourceId)} +${r.tag ?? ''}`;
    if (r.sourceKind === 'address') return addrs.data?.items.find((a) => a.id === r.sourceId)?.address ?? maskId(r.sourceId);
    if (r.sourceKind === 'other') return maskId(r.sourceId);
    return doms.data?.items.find((d) => d.id === r.sourceId)?.name ?? maskId(r.sourceId);
  };
  const dcols = useMemo(
    () => [
      dcol.accessor('address', { header: t('col.address'), meta: { pinned: true } }),
      dcol.accessor('state', { header: t('col.state'), meta: { size: 'fit', priority: 1, list: 'status', fitMetrics: statusPillMetrics(true), fitPad: STATE_ROOM, fitText: (r) => t(`fwd.state.${r.state}`) }, cell: (c) => <StatusPill tone={c.getValue() === 'confirmed' ? 'ok' : c.getValue() === 'pending' ? 'info' : destPaused(c.getValue()) ? 'warn' : 'neutral'} dot>{t(`fwd.state.${c.getValue()}`)}</StatusPill> }),
      dcol.accessor((r) => r.lastConfirmAt ?? 0, { id: 'sent', header: t('fwd.lastSent'), meta: { width: '140px', priority: 3 }, cell: (c) => (c.getValue() ? formatDate(c.getValue()) : '') }),
    ],
    [t],
  );
  const rcols = useMemo(
    () => [
      rcol.accessor((r) => sourceName(r), { id: 'source', header: t('fwd.colFrom'), meta: { pinned: true } }),
      // As a list item (a phone) labelled "To", so the two addresses of a rule read as from and to.
      rcol.accessor((r) => r.destinationIds.map(destName).join(', '), { id: 'to', header: t('fwd.to'), meta: { width: '30%', priority: 1, listLabel: true } }),
      rcol.accessor('mode', { header: t('fwd.mode'), meta: { width: '120px', priority: 3 }, cell: (c) => t(`fwd.modes.${c.getValue()}`) }),
      // A rule left on whose address paused is paused by that address: the pill says so, so its own Pause is not mistaken for the fix.
      rcol.accessor('effectiveState', { header: t('col.state'), meta: { size: 'fit', priority: 2, list: 'status', fitMetrics: statusPillMetrics(true), fitPad: STATE_ROOM, fitText: (r) => t(ruleStateKey(r)) }, cell: (c) => <StatusPill tone={c.getValue() === 'active' ? 'ok' : 'neutral'} dot>{t(ruleStateKey(c.row.original))}</StatusPill> }),
    ],
    [t, dests.data, ctx.mailboxes, addrs.data, doms.data], // eslint-disable-line react-hooks/exhaustive-deps -- names come from these reads
  );
  const dview = useDataView<Destination>({ rows: dests.data?.items, columns: dcols, getRowId: (r) => r.id, search: ['address'], sort: 'address', pageSize: 50, isLoading: dests.isPending, error: dests.error ?? undefined,
    filters: [{ id: 'state', label: t('filter.state'), value: (r) => r.state, options: DEST_STATES.map((s) => ({ value: s, label: t(`fwd.state.${s}`) })) }] });
  const rview = useDataView<FwdRule>({ rows: rules.data?.items, columns: rcols, getRowId: (r) => r.id, search: (r) => [sourceName(r), ...r.destinationIds.map(destName)], sort: 'source', pageSize: 50, isLoading: rules.isPending, error: rules.error ?? undefined });
  const freeGo = useFreeServerWay();
  if (ctx.realmLimited)
    return (
      <TablePage header={{ title: t('tab.forwarding') }}>
        {/* Not this key's to change: the same "not for you here" state as a plan that lacks forwarding. */}
        <NoAccessState title={t('fwd.realmTitle')} body={t('tok.realm')} />
      </TablePage>
    );
  if (ctx.usage && ctx.usage.forwarding === 'off')
    return (
      <TablePage header={{ title: t('tab.forwarding') }}>
        {/* The section nav has no Forwarding entry while it is not released: the card carries the way back itself. */}
        <NoAccessState icon="forward" title={t('fwd.soonTitle')} body={t('rollout.forwarding')} action={<Button onPress={() => go('/mail')}>{t('empty.openInbox')}</Button>} />
      </TablePage>
    );
  // Receive only (the person's sending mode is none) stops forwarding too, whatever the forwarding setting says (the API
  // refuses it): what was set up stays visible and can be narrowed, paused or removed, never started again or widened.
  // The plan's forwarding comes first: off, it says the plan's words (receive only is not the reason then: the free
  // server's plan has no forwarding either). On, with sending mode none: the receive-only words, and nothing new starts.
  const featureOff = !!ctx.usage && !allows(ctx.usage, 'forwarding_allowed');
  const noSending = !!ctx.usage && receiveOnly(ctx.usage);
  if (featureOff && dests.data?.items.length === 0 && rules.data?.items.length === 0) return (
      <TablePage header={{ title: t('tab.forwarding') }}>
        <NotIncluded feature="forwarding_allowed" />
      </TablePage>
    );
  // Pausing and removing need manage; adding, confirming, resuming and (re)activating also need send, and a plan that
  // still includes forwarding (what was set up before stays visible and can be paused or removed). A paused account
  // says so before the key's words (the shared manageOff/sendOff order).
  const manageWhy = manageOff(t, ctx);
  const sendWhy = manageWhy ?? sendOff(t, ctx) ?? (featureOff ? t('ent.forwarding_allowed.off') : noSending ? receiveOnlyText(t, ctx.usage, freeGo) : undefined);
  // A new confirmation was requested (Resend, or Confirm again on a paused address): said with the address, as the row
  // only reads "Waiting for confirmation".
  const resent = (address: string) => showToast({ id: 'mail-fwd-resent', tone: 'ok', title: t('fwd.resent', { address }) /* noDetails: the confirmation was requested; nothing failed */ });
  // A resume that asked for a new confirmation says so; one that resumed at once shows in the row's state.
  const resumed = (r: Parameters<typeof tell>[2], state: 'confirmed' | 'pending', address: string) => {
    if (tell(t, t('fwd.failed'), r, () => resume.check()) && state === 'pending') resent(address);
  };
  const destActions = (d: Destination): readonly RowActionEntry[] => {
    const out: RowActionEntry[] = [];
    if (d.state === 'pending') out.push({ id: 'resend', label: t('fwd.resend'), icon: 'send', isDisabled: sendWhy !== undefined, disabledReason: sendWhy, onAction: async () => {
      if (tell(t, t('fwd.failed'), await resend.run({ id: d.id, last: d.lastConfirmAt }), () => resend.check())) resent(d.address);
    } });
    // An address on the service-wide do-not-forward list never takes forwarding again: removing it is all that is left.
    const restart = destRestart(d);
    // A destination an active forward-only rule sends to asks first; any other resumes at once.
    const onlyHere = (rules.data?.items ?? []).some((r) => r.mode === 'forward_only' && r.state === 'active' && r.destinationIds.includes(d.id));
    const resumeD = async (state: 'confirmed' | 'pending') => resumed(await resume.run({ id: d.id, state }), state, d.address);
    // Until the rules are read it is not known whether a forward-only rule uses this destination: Resume waits for them,
    // and if they could not be read it asks anyway.
    const resumeOff = sendWhy ?? (rules.data === undefined && rules.isPending ? t('fwd.rulesReading') : undefined);
    if (restart) out.push({ id: 'resume', label: t(restart.label), icon: 'play', isDisabled: resumeOff !== undefined, disabledReason: resumeOff, onAction: () => (onlyHere || rules.data === undefined ? setConfirm({ kind: 'resumeDest', id: d.id, label: d.address, state: restart.state, ...(onlyHere ? {} : { unread: true }) }) : void resumeD(restart.state)) });
    out.push({ id: 'remove', label: t('fwd.remove'), icon: 'trash', tone: 'danger', isDisabled: manageWhy !== undefined, disabledReason: manageWhy, onAction: () => setConfirm({ kind: 'dest', id: d.id, label: d.address }) });
    return out;
  };
  const setRuleState = async (id: string, state: 'active' | 'paused') => void tell(t, t('fwd.failed'), await setRule.run({ id, state }), () => setRule.check());
  const ruleActions = (r: FwdRule): readonly RowActionEntry[] => {
    const toggleOff = r.state === 'active' ? manageWhy : sendWhy;
    return [
      // Paused by its address: the fix is there (resume or confirm the address again), one press away from the rule too.
      ...(byAddress(r) ? [{ id: 'addresses', label: t('fwd.openAddresses'), icon: 'forward', onAction: () => setTab('destinations', { replace: true }) } as const] : []),
      { id: 'edit', label: t('fwd.editRule'), icon: 'pen', opens: true, isDisabled: manageWhy !== undefined, disabledReason: manageWhy, onAction: () => setEditing(r) },
      {
        id: 'toggle', label: t(r.state === 'active' ? 'fwd.pause' : 'fwd.resumeRule'), icon: r.state === 'active' ? 'pause' : 'play', isDisabled: toggleOff !== undefined, disabledReason: toggleOff,
        // Resuming a forward-only rule asks first (naming where it forwards); pausing, and resuming a keep-a-copy rule, act at once.
        onAction: () => (r.state !== 'active' && r.mode === 'forward_only'
          ? setConfirm({ kind: 'resumeRule', id: r.id, label: r.destinationIds.map(destName).join(', ') })
          : void setRuleState(r.id, r.state === 'active' ? 'paused' : 'active')),
      },
      { id: 'remove', label: t('fwd.removeRule'), icon: 'trash', tone: 'danger', isDisabled: manageWhy !== undefined, disabledReason: manageWhy, onAction: () => setConfirm({ kind: 'rule', id: r.id, label: sourceName(r) }) },
    ];
  };
  const resuming = confirm?.kind === 'resumeRule' || confirm?.kind === 'resumeDest';
  const confirmTitle = resuming ? 'fwd.resumeOnlyTitle' : confirm?.kind === 'dest' ? 'fwd.removeTitle' : 'fwd.removeRuleTitle';
  const destOff = sendWhy ?? limitReason(t, ctx.usage, 'max_forward_destinations');
  const confirmedOne = (dests.data?.items ?? []).some((d) => d.state === 'confirmed');
  const ruleOff = sendWhy ?? (!confirmedOne ? t('fwd.needConfirmed') : undefined);
  // The first step, offered where the empty list is: a forwarding address until one is confirmed, then a rule.
  const tabEmpty = tab === 'rules' ? rules.data?.items.length === 0 : dests.data?.items.length === 0;
  const addDestButton = <Button variant="primary" icon="plus" isDisabled={destOff !== undefined} disabledReason={destOff} onPress={() => openAdd('destination')}>{t('fwd.addDest')}</Button>;
  return (
    <>
      <TablePage
        header={{
          title: t('tab.forwarding'),
          ...purpose,
          // The creates stay in the header (a phone's floating button would cover the rows' ⋯ menus).
          primaryAsFab: false,
          // An empty list offers its first step in its own empty state: the header has no second accent then.
          primary: tabEmpty ? undefined : tab === 'rules' ? { label: t('fwd.newRule'), icon: 'plus', onPress: () => openAdd('rule'), isDisabled: ruleOff !== undefined, disabledReason: ruleOff } : { label: t('fwd.addDest'), icon: 'plus', glyph: 'plus', onPress: () => openAdd('destination'), isDisabled: destOff !== undefined, disabledReason: destOff },
        }}
        views={{ label: t('tab.forwarding'), value: tab, onChange: (v) => setTab(v === 'rules' ? undefined : v, { replace: true }), items: [{ id: 'rules', label: t('fwd.tab.rules') }, { id: 'destinations', label: t('fwd.tab.destinations') }] }}
        notice={
          <>
            <HeldWrites write={setRule} text={t('held.setting')} overlay="mail-fwdrule-held" />
            <HeldWrites write={removeR} text={t('held.setting')} overlay="mail-fwdruleremove-held" />
            <HeldWrites write={resume} text={t('held.setting')} overlay="mail-fwdresume-held" />
            <HeldWrites write={resend} text={t('held.resend')} overlay="mail-fwdresend-held" />
            <HeldWrites write={removeD} text={t('held.setting')} overlay="mail-fwddestremove-held" />
            <StoppedBand />
            {/* Forwarding in the plan but nothing can be sent: receive only, with the way to the free server (the band
                says nothing when a free server would not help). */}
            {!featureOff && noSending ? <ReceiveOnlyBand /> : null}
            {/* The rules' first step needs the forwarding addresses: when they did not load, say so with Try again (the
                empty list then has nothing to offer, and the header's button waits for them). */}
            {tab === 'rules' && dests.error && dests.data === undefined ? (
              <Band tone="danger" error={dests.error} actions={<Button size="sm" icon="reload" onPress={() => void dests.refetch()}>{t('list.moreAgain')}</Button>}>{t('fwd.destsFailed')}</Band>
            ) : null}
            {ctx.usage?.forwarding === 'pilot' ? <Band tone="neutral" icon="info">{t('rollout.forwardingPilot')}</Band> : null}
            {Array.from(dests.data?.items ?? [])
              .filter((d) => destPaused(d.state))
              .map((d) => <PausedBand key={d.id} d={d} onOpen={tab === 'rules' ? () => setTab('destinations', { replace: true }) : undefined} />)}
            <LimitBand usage={ctx.usage} k="max_forward_destinations" />
          </>
        }
      >
        {/* Each list sits in a section, its state home; the title says what the list is for, never the tab's name again. */}
        {tab === 'rules' ? (
          <AnatomySection id="mail-fwd-rules" title={t('fwd.rulesTitle')} headless state={{ kind: 'ready' }} flush>
          <DataTable label={t('fwd.tab.rules')} countLabel={(n) => t('fwd.ruleCount', { count: n })} columns={rcols} view={rview} actions={ruleActions} onRetry={() => void rules.refetch()} onRefresh={() => void rules.refetch()} noMatch={t('fwd.noMatchRules')} storageKey="mail-fwd-rules"
            empty={<EmptyState icon="forward" picture={<Drawing art={artForward} />} title={t('empty.rules.title')} body={t(confirmedOne || dests.data === undefined ? 'empty.rules.bodyReady' : 'empty.rules.body')} size="sm"
              action={dests.data === undefined ? undefined : confirmedOne ? <Button variant="primary" icon="plus" isDisabled={ruleOff !== undefined} disabledReason={ruleOff} onPress={() => openAdd('rule')}>{t('fwd.newRule')}</Button> : addDestButton} />} />
          </AnatomySection>
        ) : (
          <AnatomySection id="mail-fwd-dests" title={t('fwd.destsTitle')} headless state={{ kind: 'ready' }} flush>
          <DataTable label={t('fwd.tab.destinations')} countLabel={(n) => t('fwd.destCount', { count: n })} columns={dcols} view={dview} actions={destActions} onRetry={() => void dests.refetch()} onRefresh={() => void dests.refetch()} noMatch={t('fwd.noMatchDests')} storageKey="mail-fwd-dests"
            empty={<EmptyState icon="forward" title={t('empty.destinations.title')} body={t('fwd.confirmNote')} size="sm" action={addDestButton} />} />
          </AnatomySection>
        )}
      </TablePage>
      {adding === 'destination' && <AddDestination onClose={closeAdd} onAdded={() => { if (closeAdd()) setToDests(true); }} off={sendWhy} />}
      {adding === 'rule' && <AddRule destinations={(dests.data?.items ?? []).filter((d) => d.state === 'confirmed')} onClose={closeAdd} off={sendWhy} />}
      {editing && <EditRule rule={editing} destinations={dests.data?.items ?? []} widenOff={sendWhy} onClose={() => setEditing(null)} />}
      <ConfirmDialog overlayId="mail-forwarding-confirm-1"
        confirmIcon={resuming ? "play" : "trash"}
        tone={resuming ? 'default' : 'danger'}
        isOpen={confirm !== null}
        onOpenChange={(o) => (o ? undefined : setConfirm(null))}
        title={t(confirmTitle, { name: confirm?.label ?? '' })}
        body={resuming ? t(confirm?.unread ? 'fwd.resumeUnreadBody' : 'fwd.resumeOnlyBody') : confirm?.kind === 'dest' ? t('fwd.removeBody') : undefined}
        confirmLabel={t(resuming ? 'fwd.resume' : 'fwd.remove')}
        onConfirm={() => {
          const c = confirm;
          setConfirm(null);
          if (!c) return;
          if (c.kind === 'resumeRule') void setRuleState(c.id, 'active');
          else if (c.kind === 'resumeDest') void resume.run({ id: c.id, state: c.state ?? 'confirmed' }).then((r) => resumed(r, c.state ?? 'confirmed', c.label));
          else void (c.kind === 'dest' ? removeD.run(c.id).then((r) => tell(t, t('fwd.failed'), r, () => removeD.check())) : removeR.run(c.id).then((r) => tell(t, t('fwd.failed'), r, () => removeR.check())));
        }}
      />
    </>
  );
}

/** The band of a paused forwarding address, saying why and what to do; on the Rules tab with the way to the addresses
 *  (a rule it paused offers the same way in its own menu, where the person looks at that rule). */
function PausedBand({ d, onOpen }: { d: Destination; onOpen: (() => void) | undefined }) {
  const t = useStrings(strings);
  return (
    <Band tone="warn" icon="warn" /* noDetails: the destination paused itself; a fact, not a failed request */ actions={onOpen ? <Button size="sm" variant="secondary" onPress={onOpen}>{t('fwd.openAddresses')}</Button> : undefined}>
      {t(destSuppressed(d) ? (d.pauseReason === 'declined' ? 'fwd.declinedBand' : 'fwd.suppressedBand') : d.state === 'paused_complaint' ? 'fwd.pausedComplaint' : 'fwd.pausedBand', { address: d.address, date: when(d.updatedAt ?? null) })}
    </Band>
  );
}

/** `off`: why nothing new may start (receive only, the plan, the key, a paused account): the drawer opened from its
 *  address still opens, and Add says why it can't. */
function AddDestination({ onClose, onAdded, off }: { onClose: () => void; onAdded: () => void; off?: string }) {
  const t = useStrings(strings);
  const [address, setAddress] = useState('');
  const add = useWrite<{ address: string }>('destinationAdd');
  const ok = isMailAddress(address);
  // The address the API could not use as typed (an unusual character, say): the field says so until it is changed.
  const [refused, setRefused] = useState<string | null>(null);
  // Something typed that is not an address yet: the field says so (the button's reason too, never "Enter…" as if empty).
  const bad = address !== '' && !ok ? t('need.addressBad') : refused !== null && refused === address ? t('fwd.destInvalid') : undefined;
  const submit = async () => {
    const r = await add.run({ address });
    if (r.outcome === 'failed' && r.code === 'MAIL_DESTINATION_REFUSED' && r.refusalData?.reason?.[0] === 'invalid') setRefused(address);
    if (!tell(t, t('fwd.failed'), r, () => add.check())) return;
    // Requested, never "sent": the API answers the same when it holds a confirmation back (another account confirmed the
    // same address lately), so the words say what to do if none arrives.
    showToast({ id: 'mail-fwd-dest-sent', tone: 'ok', title: t('fwd.destSent', { address }) /* noDetails: the confirmation was requested; nothing failed */ });
    onAdded();
  };
  return (
    <Drawer resizeKey="mail-fwd-dest" overlayId="mail-fwd-dest" size="sm" height="fit" isOpen onOpenChange={(o) => (o ? undefined : onClose())} title={t('fwd.addDest')} subtitle={t('fwd.confirmNote')} dirty={address !== ''} busy={add.running}
      {...(add.running ? {} : { guardParams: NEW_PARAM })}
      reasonIcon="info" reason={add.held.length > 0 ? undefined : (off ?? (ok ? undefined : (bad ?? t('need.address'))))}
      primary={<Button variant="primary" busy={add.running} isDisabled={!ok || add.held.length > 0 || off !== undefined} disabledReason={add.held.length > 0 ? t('held.create') : (off ?? (ok ? undefined : (bad ?? t('need.address'))))} onPress={() => void submit()}>{t('fwd.addGo')}</Button>}
    >
      <HeldWrites write={add} text={t('held.create')} overlay="mail-fwddest-held" />
      <FormSection>
        <TextField label={t('senders.address')} placeholder={t('senders.placeholderAddress')} value={address} onChange={(v) => setAddress(v.trim())} errorMessage={bad} />
      </FormSection>
    </Drawer>
  );
}

/** `off`: why no rule may start (as AddDestination's). */
function AddRule({ destinations, onClose, off }: { destinations: readonly Destination[]; onClose: () => void; off?: string }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const owned = (ctx.mailboxes ?? []).filter((m) => m.role === 'owner' && m.state === 'active');
  const [kind, setKindRaw] = useState<RuleVars['sourceKind']>('mailbox');
  const [picked, setSrc] = useState<string | undefined>(owned[0]?.id);
  // An address of one of your mailboxes, or a custom domain you proved: every page of each.
  const addrs = useAllPages<Address, { state: string }>('addresses', { state: 'active' });
  const doms = useAllPages<Domain, undefined>('domains', undefined);
  const ownedIds = new Set(owned.map((m) => m.id));
  const sources = kind === 'address'
    ? (addrs.data ?? []).filter((a) => ownedIds.has(a.mailboxId)).map((a) => ({ value: a.id, label: a.address }))
    : kind === 'domain'
      ? (doms.data ?? []).filter((d) => ROUTING_DOMAIN_STATES.includes(d.state)).map((d) => ({ value: d.id, label: d.name }))
      : owned.map((m) => ({ value: m.id, label: m.address ?? '' }));
  // The only address or domain there is: picked until the person picks (the list may answer after the kind was chosen).
  const src = picked ?? (sources.length === 1 ? sources[0]!.value : undefined);
  const setKind = (k: RuleVars['sourceKind']) => {
    setKindRaw(k);
    setSrc(k === 'mailbox' || k === 'tag' ? owned[0]?.id : undefined);
  };
  const adding = useNewMailbox(setSrc, ctx.canManage);
  // No verified custom domain yet: the empty list says so, so the empty pick is not a riddle.
  const noDomains = kind === 'domain' && doms.data !== undefined && sources.length === 0;
  const capped = (kind === 'address' && addrs.capped) || (kind === 'domain' && doms.capped);
  const [tag, setTag] = useState('');
  // The only confirmed address is picked already: there is nothing else it could forward to.
  const onlyTo = destinations.length === 1 ? [destinations[0]!.id] : [];
  // Until the person picks, the pick follows the list (it may answer after the drawer opened).
  const [pickedTo, setTo] = useState<string[] | null>(null);
  const to = pickedTo ?? onlyTo;
  const [mode, setMode] = useState<FwdMode>('keep_copy');
  const [allowOnly, setAllowOnly] = useState(false);
  const add = useWrite<RuleVars>('fwdRuleAdd');
  const fpd = ctx.usage?.items.get('forwards_per_day');
  const why = off ?? (!src ? t('need.source') : kind === 'tag' && !tag ? t('need.tag') : to.length === 0 ? t('need.destination') : undefined);
  const submit = async () => {
    // A +tag rule's source is the mailbox the tag belongs to.
    const sourceId = src ?? '';
    const r = await add.run({ sourceKind: kind, sourceId, tag: kind === 'tag' ? tag : undefined, destinations: to, mode, filter: allowOnly ? 'allowlist_only' : 'passed_checks' });
    if (tell(t, t('fwd.failed'), r, () => add.check())) onClose();
  };
  return (
    <>
    <Drawer resizeKey="mail-fwd-rule" overlayId="mail-fwd-rule" size="md" isOpen onOpenChange={(o) => (o ? undefined : onClose())} title={t('fwd.newRule')} dirty={!sameSet(to, onlyTo) || kind !== 'mailbox' || picked !== owned[0]?.id || tag !== '' || mode !== 'keep_copy' || allowOnly} busy={add.running}
      {...(add.running ? {} : { guardParams: NEW_PARAM })}
      subtitle={t('fwd.today', { used: fpd?.used === undefined ? '-' : formatNumber(fpd.used), max: formatNumber(fpd?.max ?? 0) })}
      reasonIcon="info" reason={add.held.length > 0 ? undefined : why}
      primary={<Button variant="primary" busy={add.running} isDisabled={why !== undefined || add.held.length > 0} disabledReason={add.held.length > 0 ? t('held.create') : why} onPress={() => void submit()}>{t('fwd.createRule')}</Button>}
    >
      <HeldWrites write={add} text={t('held.create')} overlay="mail-fwdnew-held" />
      <FormSection>
        <RadioGroup label={t('fwd.source')} value={kind} onChange={setKind} orientation="horizontal" options={(['mailbox', 'tag', 'address', 'domain'] as const).map((k) => ({ value: k, label: t(`fwd.sources.${k}`) }))} />
        <Select label={t(kind === 'address' ? 'fwd.sources.address' : kind === 'domain' ? 'fwd.sources.domain' : 'filter.mailbox')} value={src} onChange={(v: string) => setSrc(v)} options={sources} add={kind === 'mailbox' || kind === 'tag' ? adding.add : undefined}
          description={capped ? t('list.cappedPick', { count: sources.length }) : noDomains ? t('fwd.noDomains') : undefined} />
        {kind === 'tag' && <TextField label={t('filter.tag')} value={tag} onChange={(v) => setTag(v.replace(/^\+/, '').trim())} prefix="+" />}
        <CheckboxGroup label={t('fwd.to')} value={to} onChange={setTo}>
          {destinations.map((d) => <Checkbox key={d.id} value={d.id} label={d.address} />)}
        </CheckboxGroup>
      </FormSection>
      <FormSection title={t('fwd.delivery')}>
        <RadioGroup variant="cards" columns={2} label={t('fwd.mode')} value={mode} onChange={setMode} options={FWD_MODES.map((m) => ({ value: m, label: t(`fwd.modes.${m}`), description: t(`fwd.modeHelp.${m}`) }))} />
        <SettingGroup variant="field" title={t('fwd.match')}>
          <SettingSwitch label={t('fwd.filterChecks')} isSelected isDisabled onChange={() => undefined} help={t('fwd.filterChecksLocked')} />
          <SettingSwitch label={t('fwd.filterAllow')} help={t('fwd.allowHelp')} isSelected={allowOnly} onChange={setAllowOnly} />
        </SettingGroup>
        <Notice level="calm">{t('fwd.cantForward')}</Notice>
      </FormSection>
    </Drawer>
    <Beside panel={adding.panel} />
    </>
  );
}

/** Edit a rule's destinations, mode and filter (its source stays): only what changed is sent, and the list proves it. */
function EditRule({ rule, destinations, widenOff, onClose }: { rule: FwdRule; destinations: readonly Destination[]; widenOff: string | undefined; onClose: () => void }) {
  const t = useStrings(strings);
  const [to, setTo] = useState<string[]>([...rule.destinationIds]);
  const [mode, setMode] = useState<FwdMode | 'other'>(rule.mode);
  const [allowOnly, setAllowOnly] = useState(rule.filter === 'allowlist_only');
  const edit = useWrite<{ id: string; patch: Record<string, unknown> }>('fwdRuleEdit');
  const filter = allowOnly ? 'allowlist_only' : 'passed_checks';
  const patch: Record<string, unknown> = {
    ...(sameSet(to, rule.destinationIds) ? {} : { destination_ids: to }),
    ...(mode !== rule.mode && mode !== 'other' ? { mode } : {}),
    ...(filter !== rule.filter ? { filter } : {}),
  };
  const unchanged = Object.keys(patch).length === 0;
  // The editor opens with manage rights; the send right and a plan with forwarding are asked only for a change that
  // widens what is forwarded (a destination added, the filter loosened): taking one off or tightening needs neither.
  const why = ruleEditWidens({ state: rule.state, filter: rule.filter, destination_ids: rule.destinationIds }, { destination_ids: patch.destination_ids as string[] | undefined, filter: patch.filter as string | undefined }) ? widenOff : undefined;
  // Confirmed destinations can be picked; one the rule already has stays listed so it can be taken off.
  const shown = destinations.filter((d) => d.state === 'confirmed' || rule.destinationIds.includes(d.id));
  const save = async () => {
    if (tell(t, t('fwd.failed'), await edit.run({ id: rule.id, patch }), () => edit.check())) onClose();
  };
  return (
    <Drawer resizeKey="mail-fwd-rule-edit" overlayId="mail-fwd-rule-edit" size="md" isOpen onOpenChange={(o) => (o ? undefined : onClose())} title={t('fwd.editRule')} dirty={!unchanged} busy={edit.running}
      reasonIcon="info" reason={edit.held.length > 0 ? undefined : unchanged ? t('box.unchanged') : to.length === 0 ? t('need.destination') : why}
      primary={<Button variant="primary" busy={edit.running} isDisabled={unchanged || to.length === 0 || why !== undefined || edit.held.length > 0} disabledReason={edit.held.length > 0 ? t('held.setting') : (why ?? (unchanged ? t('box.unchanged') : to.length === 0 ? t('need.destination') : undefined))} onPress={() => void save()}>{t('hook.save')}</Button>}
    >
      <HeldWrites write={edit} text={t('held.setting')} overlay="mail-fwdedit-held" />
      <FormSection>
        <CheckboxGroup label={t('fwd.to')} value={to} onChange={setTo}>
          {shown.map((d) => <Checkbox key={d.id} value={d.id} label={d.address} />)}
        </CheckboxGroup>
      </FormSection>
      <FormSection title={t('fwd.delivery')}>
        <RadioGroup variant="cards" columns={2} label={t('fwd.mode')} value={mode} onChange={setMode} options={FWD_MODES.map((m) => ({ value: m, label: t(`fwd.modes.${m}`), description: t(`fwd.modeHelp.${m}`) }))} />
        <SettingGroup variant="field" title={t('fwd.match')}>
          <SettingSwitch label={t('fwd.filterChecks')} isSelected isDisabled onChange={() => undefined} help={t('fwd.filterChecksLocked')} />
          <SettingSwitch label={t('fwd.filterAllow')} help={t('fwd.allowHelp')} isSelected={allowOnly} onChange={setAllowOnly} />
        </SettingGroup>
      </FormSection>
    </Drawer>
  );
}
