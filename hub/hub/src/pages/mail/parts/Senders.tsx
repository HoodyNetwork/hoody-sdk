// Senders: the block list, the allow list (owner only) and opt-outs (people who unsubscribed from a mailbox's mail,
// shown masked). A rule is for one mailbox or for the whole account ("All mailboxes"). The list opens with every rule there is,
// each saying which mailbox it is for, so a sender blocked at an email stands in it. Account-wide rules are read and written on
// the base host only: a realm view or a key limited to one realm shows the rules of the mailboxes it has.
// A manual opt-out can be added and removed; one the recipient made can only be undone by them.
import { hostEnv } from '@core';
import { useSectionSlot } from './SectionStrip';
import {
  AnatomySection, artBlocked, Button, ConfirmDialog, DataTable, Drawer, Drawing, EmptyState, FormSection, Band, TextField, createColumnHelper,
  formatDate, isMailAddress, useDataView, useDrawerParam, useGo, useSearchParam, useShellData, useStrings, type RowActionEntry,
} from '@kit';
import { Breakable } from './Breakable';
import { RadioGroup } from './Choose';
import { useMemo, useState } from 'react';
import { useAllPages, useWrite } from '../data';
import { domainNameProblem, type OptOut, type SenderRule } from '../logic';
import { useMailboxRules } from './allRules';
import { HeldMail } from './HeldMail';
import { LeadPage } from './MailLead';
import lanes from './Lanes.strings.en.json';
import strings from '../strings.en.json';
import { manageOff } from './access.pure';
import { HeldWrites, NEW_PARAM, StoppedBand, limitReason, roleAllows, tell, useMailCtx, usePurpose } from './common';

const rcol = createColumnHelper<SenderRule>();
const ocol = createColumnHelper<OptOut>();
type List = 'block' | 'allow' | 'optout';
/** The mailbox filter's value for every rule there is. */
const ALL = 'all';

export function Senders() {
  const context = useSectionSlot();
  const t = useStrings(strings);
  const tl = useStrings(lanes);
  const go = useGo();
  const ctx = useMailCtx();
  const [listP, setListP] = useSearchParam('list');
  const list: List = listP === 'allow' || listP === 'optout' ? listP : 'block';
  // The unsubscribed are people this mailbox writes to, the other two lists are people who write to it.
  const purpose = usePurpose(list === 'optout' ? tl('optout.purpose') : t('senders.subtitle'));
  // The mailbox is a filter of both tables that only picks what to load (its URL key is `mb`, read here for the load).
  const [mbP, setMbP] = useSearchParam('mb');
  const shell = useShellData();
  // Account-wide rules live on the base host: not offered in a realm view or on a key limited to one realm.
  const accountScope = !ctx.realmLimited && shell.realmId === 'all';
  // Blocking needs delete access on a mailbox (shared ones included); allowing needs the owner; opt-outs are read and
  // changed with edit access (shared ones included). A mailbox being deleted takes no rule.
  const pickable = (ctx.mailboxes ?? []).filter((m) => m.state === 'active' && roleAllows(m.role, list === 'block' ? 'delete' : list === 'allow' ? 'owner' : 'edit'));
  const mbChoice = mbP && mbP !== ALL && pickable.some((m) => m.id === mbP) ? mbP : undefined;
  // Every rule at once: the account's own (where they can be read) and those of each mailbox.
  const mayAll = accountScope || pickable.length > 1;
  const all = list !== 'optout' && mbChoice === undefined && mayAll;
  const mb = mbChoice ?? (all ? undefined : pickable[0]?.id);
  const accountRules = all && accountScope;
  const [adding, openAdd, closeAdd] = useDrawerParam('new');
  // Every page of the list shown (up to the page bound, which the list then says).
  const rules = useMailboxRules(list === 'optout' ? [] : all ? pickable.map((m) => m.id) : mb ? [mb] : [], list);
  const acct = useAllPages<SenderRule, { list?: string }>('senderRulesAccount', { list }, { enabled: accountRules });
  // What could be read stands in the list, and what could not is named above it; only when nothing could, the list has failed.
  const acctIn = Boolean(acct.data ?? acct.error);
  const noneRead = Boolean(acct.error) && (Boolean(rules.error) || pickable.length === 0);
  const both = useMemo(() => (acctIn && !rules.isPending && !noneRead ? [...(acct.data ?? []), ...(rules.data ?? [])] : undefined), [acctIn, noneRead, acct.data, rules.data, rules.isPending]);
  const shown = accountRules
    ? { data: both, error: noneRead ? acct.error : null, isPending: !acctIn || rules.isPending, capped: acct.capped || rules.capped, refetch: () => Promise.all([acct.refetch(), rules.refetch()]) }
    : rules;
  const unread = list === 'optout' || shown.data === undefined ? [] : [...(accountRules && acct.error ? [t('senders.allMailboxes')] : []), ...rules.failed.map((id) => ctx.mailboxes?.find((m) => m.id === id)?.address ?? id)];
  const readRest = () => Promise.all([...(accountRules && acct.error ? [acct.refetch()] : []), rules.retry()]);
  const optouts = useAllPages<OptOut, { mb: string }>('optouts', { mb: mb ?? '' }, { enabled: list === 'optout' && Boolean(mb) });
  const capped = list === 'optout' ? optouts.capped : shown.capped;
  const removeRule = useWrite<{ id: string; mb: string | null }>('senderRuleRemove');
  const removeAcct = useWrite<string>('senderRuleRemoveAccount');
  const removeOpt = useWrite<{ mb: string; id: string }>('optoutRemove');
  const [removeId, askRemove, closeRemove] = useDrawerParam('remove');
  const rcols = useMemo(
    () => {
      const scopeOf = (r: SenderRule): string => (r.mailboxId ? (ctx.mailboxes?.find((m) => m.id === r.mailboxId)?.address ?? '') : t('senders.allMailboxes'));
      return [
      rcol.accessor('value', { header: t('col.sender'), meta: { pinned: true, listWraps: true }, cell: (c) => <Breakable text={c.getValue()} email /> }),
      rcol.accessor('match', { header: t('col.match'), meta: { width: '120px', priority: 2 }, cell: (c) => t(`senders.match.${c.getValue()}`) }),
      rcol.accessor(scopeOf, { id: 'scope', header: t('col.appliesTo'), meta: { size: 'fit', minWidth: 140, priority: 3, fitText: scopeOf } }),
      // A rule with no label shows nothing in that cell.
      rcol.accessor((r) => r.note ?? '', { id: 'note', header: t('col.label'), meta: { size: 'fit', minWidth: 100, priority: 4, list: false, fitText: (r) => r.note ?? '' }, cell: (c) => c.getValue() || '' }),
      rcol.accessor((r) => r.note ?? '', { id: 'noteLine', header: t('col.label'), meta: { table: false, priority: 4 }, cell: (c) => c.getValue() || null }),
    ];
    },
    [t, ctx.mailboxes],
  );
  const ocols = useMemo(
    () => [
      ocol.accessor('masked', { header: t('col.recipient'), meta: { pinned: true, listWraps: true } }),
      ocol.accessor('source', { header: t('col.source'), meta: { width: '160px', priority: 1 }, cell: (c) => t(c.getValue() === 'owner' ? 'senders.byYou' : 'senders.byRecipient') }),
      ocol.accessor((r) => r.at ?? 0, { id: 'at', header: t('col.created'), meta: { width: '140px', priority: 2 }, cell: (c) => (c.getValue() ? formatDate(c.getValue()) : '') }),
    ],
    [t],
  );
  const mbOptions = pickable.map((m) => ({ value: m.id, label: m.address ?? '' }));
  const ruleOptions = [...(mayAll ? [{ value: ALL, label: t('senders.allMailboxes') }] : []), ...pickable.map((m) => ({ value: m.id, label: m.address ?? '' }))];
  // A read that is off (no mailbox in scope, and the account-wide rules not readable here) never answers: its list is
  // empty, not loading (the kit counts undefined rows as loading, so they would stay skeletons for good).
  const rulesOn = all || (list !== 'optout' && mb !== undefined);
  const optoutsOn = list === 'optout' && Boolean(mb);
  // No mailbox to pick (none yet, or none this list may use): no picker at all, never an empty one (or All mailboxes
  // alone) above the empty state.
  const rview = useDataView<SenderRule>({ rows: rulesOn ? shown.data : [], columns: rcols, getRowId: (r) => r.id, search: hostEnv().browserPage === true && (shown.data?.length ?? 0) < 9 ? false : ['value', 'note'], sort: 'value', pageSize: 50, isLoading: shown.isPending && rulesOn, error: shown.error ?? undefined,
    filters: pickable.length === 0 ? [] : [{ id: 'mb', label: t('filter.mailbox'), apply: false, required: true, defaultValue: mayAll ? ALL : pickable[0]?.id, value: () => '', options: ruleOptions }] });
  const oview = useDataView<OptOut>({ rows: optoutsOn ? optouts.data : [], columns: ocols, getRowId: (r) => r.id, search: hostEnv().browserPage === true && (optouts.data?.length ?? 0) < 9 ? false : ['masked'], sort: 'masked', pageSize: 50, isLoading: optouts.isPending && Boolean(mb), error: optouts.error ?? undefined,
    filters: pickable.length === 0 ? [] : [{ id: 'mb', label: t('filter.mailbox'), apply: false, required: true, defaultValue: pickable[0]?.id, value: () => '', options: mbOptions }] });
  // A paused account says so before the key's words (the shared manageOff).
  const manageWhy = manageOff(t, ctx);
  const rule = rulesOn && removeId ? shown.data?.find((r) => r.id === removeId) : undefined;
  const opt = optoutsOn && removeId ? optouts.data?.find((o) => o.id === removeId && o.source === 'owner') : undefined;
  const confirm = manageWhy !== undefined || adding ? null
    : rule ? { kind: 'rule' as const, id: rule.id, label: rule.value, of: rule.mailboxId }
    : opt ? { kind: 'opt' as const, id: opt.id, label: opt.masked } : null;
  const ruleActions = (r: SenderRule): readonly RowActionEntry[] => [{ id: 'remove', label: t('senders.remove'), icon: 'trash', tone: 'danger', opens: true, isDisabled: manageWhy !== undefined, disabledReason: manageWhy, onAction: () => askRemove(r.id) }];
  const optActions = (o: OptOut): readonly RowActionEntry[] => [
    o.source === 'owner'
      ? { id: 'remove', label: t('senders.remove'), icon: 'trash', tone: 'danger', opens: true, isDisabled: manageWhy !== undefined, disabledReason: manageWhy, onAction: () => askRemove(o.id) }
      : { id: 'remove', label: t('senders.remove'), icon: 'trash', isDisabled: true, disabledReason: t('senders.recipientOnly'), onAction: () => undefined },
  ];
  // Where a new entry goes, said outright: the account (only where account rules are read), one mailbox, or nowhere
  // (no eligible mailbox: adding is off). A missing mailbox never means "the whole account": a realm view that shows the
  // rules of all its mailboxes adds to the first of them, and the window names it.
  const addMb = mb ?? (accountRules ? undefined : pickable[0]?.id);
  const addScope: AddScope | null = accountRules ? { kind: 'account' } : addMb ? { kind: 'mailbox', mb: addMb, address: pickable.find((m) => m.id === addMb)?.address ?? '' } : null;
  // No mailbox at all, or none but ones being deleted (once the list is known): the first step is to create one, never a
  // role the person does not lack.
  const noBox = ctx.mailboxes !== undefined && ctx.mailboxes.every((m) => m.state === 'deleting');
  const allowOff = addScope === null ? (noBox ? t('compose.noBoxYet') : t(list === 'optout' ? 'role.needEdit' : list === 'allow' ? 'role.owner' : 'role.needDelete')) : manageWhy;
  // Nowhere to read or add: the list's empty state says why, and with no mailbox offers to create one.
  const noScope = addScope === null;
  // With no mailbox the first step is to create one, whatever the list (account-wide rules have no mailbox to act on
  // yet): the header has no primary then, so this is the screen's one accent. A paused account, a read-only key or the
  // account's mailbox limit (its mailboxes may all sit in other realms) says why it is off, as Mail and Addresses do.
  const boxOff = manageWhy ?? limitReason(t, ctx.usage, 'max_mailboxes');
  const createBox = noBox ? <Button variant="primary" icon="plus" isDisabled={boxOff !== undefined} disabledReason={boxOff} onPress={() => go('/mail/addresses?new=mailbox')}>{t('empty.mail.action')}</Button> : undefined;
  // A realm view leaves the account-wide rules out: the way to them is offered beside the note that says so (only with a
  // mailbox, which the note is about). The mailbox picked here is let go first, so All realms opens on every mailbox's
  // rules, the account-wide list the note points to.
  const switchAll = list !== 'optout' && !noBox && !accountScope && !ctx.realmLimited && shell.setRealm !== undefined
    ? { secondary: [{ id: 'senders-all-realms', label: t('senders.switchAll'), onPress: () => { setMbP(undefined, { replace: true }); shell.setRealm?.('all'); } }] as const }
    : undefined;
  return (
    <>
      <LeadPage
        header={{ context, sign: 'shield', title: t('tab.senders'), short: tl(`short.${list}`), ...purpose, primaryAsFab: false, primary: noBox ? undefined : { label: list === 'optout' ? tl('optout.add') : t(list === 'allow' ? 'senders.addAllow' : 'senders.addBlock'), icon: 'plus', glyph: 'plus', onPress: () => openAdd('1'), isDisabled: allowOff !== undefined, disabledReason: allowOff } }}
        first={<HeldMail />}
        views={{
          label: t('senders.list'),
          value: list,
          onChange: (v) => setListP(v === 'block' ? undefined : v, { replace: true }),
          items: [
            { id: 'block', label: t('senders.lists.block') },
            { id: 'allow', label: t('senders.lists.allow') },
            { id: 'optout', label: t('senders.lists.optout') },
          ],
        }}
        notice={
          <>
            <HeldWrites write={removeRule} text={t('held.setting')} overlay="mail-senderremove-held" />
            <HeldWrites write={removeAcct} text={t('held.setting')} overlay="mail-senderremoveacct-held" />
            <HeldWrites write={removeOpt} text={t('held.setting')} overlay="mail-optremove-held" />
            <StoppedBand />
            {unread.length > 0 && (
              <Band tone="danger" error={(accountRules ? acct.error : null) ?? rules.why} actions={<Button size="sm" icon="reload" onPress={() => void readRest()}>{t('list.moreAgain')}</Button>}>
                {t('senders.unread', { names: unread.join(', ') })}
              </Band>
            )}
            {capped === true ?<Band tone="neutral" icon="info">{t('list.capped', { count: (list === 'optout' ? optouts.data : shown.data)?.length ?? 0 })}</Band> : null}
          </>
        }
      >
        {/* Each list sits in a section, its state home. The title says what the list does and the line under it names the
            mailbox it is for, so the scope shows on a phone too, where the mailbox filter folds into the Filters button. */}
        {list === 'optout' ? (
          <AnatomySection id="mail-optouts" title={t('senders.optoutTitle')} description={mb ? tl('optout.note', { address: pickable.find((m) => m.id === mb)?.address ?? '' }) : undefined} state={{ kind: 'ready' }} flush>
          <DataTable label={t('senders.lists.optout')} countLabel={(n) => t('sender.optoutCount', { count: n })} columns={ocols} view={oview} actions={optActions} onRetry={() => void optouts.refetch()} onRefresh={() => void optouts.refetch()} noMatch={t('senders.noMatchOptouts')} storageKey="mail-optouts"
            empty={<EmptyState icon="mail" title={t('empty.optouts.title')} body={noScope ? allowOff : undefined} action={createBox} size={noScope ? 'sm' : 'compact'} />} />
          </AnatomySection>
        ) : (
          <AnatomySection id="mail-senders" title={t(`senders.${list}Title`)} description={all && !noBox ? t(accountRules ? 'senders.accountNote' : ctx.realmLimited || shell.setRealm === undefined ? 'senders.hereNoteOnly' : 'senders.hereNote') : mb ? t(accountScope ? 'senders.mailboxNoteAll' : ctx.realmLimited || shell.setRealm === undefined ? 'senders.mailboxNoteOnly' : 'senders.mailboxNote', { address: pickable.find((m) => m.id === mb)?.address ?? '' }) : undefined} actions={switchAll} state={{ kind: 'ready' }} flush>
          <DataTable label={t(`senders.lists.${list}`)} countLabel={(n) => t('sender.count', { count: n })} columns={rcols} view={rview} actions={ruleActions} onRetry={() => void shown.refetch()} onRefresh={() => void shown.refetch()} noMatch={t('senders.noMatch')} storageKey="mail-senders"
            empty={<EmptyState icon="x" picture={list === 'block' ? <Drawing art={artBlocked} /> : undefined} title={unread.length > 0 ? t('senders.unreadEmpty') : t(`empty.${list}.title`)} body={unread.length > 0 ? undefined : noBox ? t('compose.noBoxYet') : noScope ? allowOff : t(`empty.${list}.body`)} action={createBox} size="sm" />} />
          </AnatomySection>
        )}
      </LeadPage>
      {adding === '1' && addScope !== null && <AddSender list={list} scope={addScope} onClose={closeAdd} />}
      <ConfirmDialog sign={list === 'allow' ? 'shield' : 'shield-off'} overlayId="mail-senders-confirm-1" confirmIcon="trash"
        tone="danger"
        isOpen={confirm !== null}
        onOpenChange={(o) => (o ? undefined : closeRemove())}
        title={t('senders.removeTitle', { value: confirm?.label ?? '' })}
        confirmLabel={t('senders.remove')}
        onConfirm={() => {
          const c = confirm;
          closeRemove();
          if (!c) return;
          // A rule goes where it was read: the account's own on the base host, a mailbox's through that mailbox.
          if (c.kind === 'rule' && c.of === null) void removeAcct.run(c.id).then((r) => tell(t, t('senders.failed'), r, () => removeAcct.check()));
          else if (c.kind === 'rule') void removeRule.run({ id: c.id, mb: c.of }).then((r) => tell(t, t('senders.failed'), r, () => removeRule.check()));
          else if (mb) void removeOpt.run({ mb, id: c.id }).then((r) => tell(t, t('senders.failed'), r, () => removeOpt.check()));
        }}
      />
    </>
  );
}

/** Where a new rule or opt-out goes. */
type AddScope = { kind: 'account' } | { kind: 'mailbox'; mb: string; address: string };

function AddSender({ list, scope, onClose }: { list: List; scope: AddScope; onClose: () => void }) {
  const t = useStrings(strings);
  const tl = useStrings(lanes);
  const [value, setValue] = useState('');
  const [match, setMatch] = useState<'address' | 'domain'>('address');
  const [note, setNote] = useState('');
  const add = useWrite<{ mailbox?: string; list: 'block' | 'allow'; match: 'address' | 'domain'; value: string; note?: string }>('senderRuleAdd');
  const addAcct = useWrite<{ list: 'block' | 'allow'; match: 'address' | 'domain'; value: string; note?: string }>('senderRuleAddAccount');
  const opt = useWrite<{ mb: string; address: string }>('optoutAdd');
  const running = add.running || addAcct.running || opt.running;
  // A held add (its answer was lost) is settled first, as every other create button waits for one.
  const held = add.held.length > 0 || addAcct.held.length > 0 || opt.held.length > 0;
  // What is typed must be a whole address (or a domain for a domain rule) before Add: the reason says what to type.
  const domain = list !== 'optout' && match === 'domain';
  const ok = domain ? !domainNameProblem(value) : isMailAddress(value);
  // Something typed that is not one yet says so on the field, and the button's reason with it (never "Enter…" as if empty).
  const bad = value !== '' && !ok ? t(domain ? 'need.domainBad' : 'need.addressBad') : undefined;
  const need = ok ? undefined : (bad ?? t(domain ? 'need.domain' : 'need.address'));
  const submit = async () => {
    const r = scope.kind === 'account'
      ? (list === 'optout' ? null : await addAcct.run({ list, match, value, note: note || undefined }))
      : list === 'optout'
        ? await opt.run({ mb: scope.mb, address: value })
        : await add.run({ mailbox: scope.mb, list, match, value, note: note || undefined });
    const w = scope.kind === 'account' ? addAcct : list === 'optout' ? opt : add;
    if (r && tell(t, t('senders.failed'), r, () => w.check())) onClose();
  };
  return (
    <Drawer sign={list === 'allow' ? 'shield' : 'shield-off'} resizeKey="mail-sender-new" overlayId="mail-sender-new" size="sm" height="fit" isOpen onOpenChange={(o) => (o ? undefined : onClose())} title={list === 'optout' ? tl('optout.add') : t(list === 'allow' ? 'senders.addAllow' : 'senders.addBlock')} dirty={value !== '' || match !== 'address' || note !== ''} busy={running}
      {...(running ? {} : { guardParams: NEW_PARAM })}
      // Where the new entry goes, said before anything is typed (on a phone the mailbox filter is folded away).
      subtitle={scope.kind === 'account' ? t('senders.applyAll') : t('senders.applyOne', { address: scope.address })}
      reasonIcon="info" reason={held ? undefined : need}
      primary={<Button variant="primary" busy={running} isDisabled={!ok || held} disabledReason={held ? t('held.senderAdd') : need} onPress={() => void submit()}>{list === 'optout' ? tl('optout.go') : t(list === 'allow' ? 'senders.allowGo' : 'senders.blockGo')}</Button>}
    >
      <HeldWrites write={add} text={t('held.senderAdd')} overlay="mail-senderadd-held" />
      <HeldWrites write={addAcct} text={t('held.senderAdd')} overlay="mail-senderaddacct-held" />
      <HeldWrites write={opt} text={t('held.optoutAdd')} dismissOnly />
      <FormSection>
        {list !== 'optout' && <RadioGroup variant="cards" columns={2} label={t('col.match')} value={match} onChange={setMatch} orientation="horizontal" options={[{ value: 'address', picture: 'mail', label: t('senders.match.address') }, { value: 'domain', picture: 'web', label: t('senders.match.domain') }]} />}
        <TextField label={t(domain ? 'senders.domain' : 'senders.address')} placeholder={t(domain ? 'senders.placeholderDomain' : 'senders.placeholderAddress')} value={value}
          // A domain is often typed as "@spam.com": the @ is not part of it.
          onChange={(v) => setValue(domain ? v.trim().toLowerCase().replace(/^@+/, '') : v.trim().toLowerCase())} errorMessage={bad} />
        {list !== 'optout' && <TextField label={t('col.label')} value={note} onChange={setNote} />}
      </FormSection>
    </Drawer>
  );
}
