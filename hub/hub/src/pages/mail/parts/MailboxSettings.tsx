// One mailbox's settings, each section saving on its own: identity (display name, signature, plus addressing), the AI
// filter (a model the owner picks; nothing preselected), auto-reply, sharing (realms; a project), data (storage,
// retention, trash, export, empty trash, delete), PGP keys and encryption at rest, and the webhooks and forwarding
// rules that act on the mailbox (read-only, each opening its own screen). Owner-only sections are read-only for members; members
// with delete access may change the display name and signature.
// Every section's own read draws in that section's state; Save appears in a section footer once a change is made.
import {
  AccountModelSelect, Band, Button, ConfirmDialog, DateTimeField, Drawer, Facts, FileButton, FormFooter, FormSection, ItemList, Notice, NumberField, RowNote, Select, SettingGroup, SettingsPage, SubSection, SettingSwitch, TextField, formatBinaryBytes, formatBytes,
  TextButton, showErrorToast, showToast, useGo, useShellData, useStrings, type ActionSpec, type SectionActions, type SectionState,
} from '@kit';
import { downloadApi, hostEnv, realmLabel, useRealms } from '@core';
import { useState } from 'react';
import { source, useAllPages, useWrite, type AutoReplyVars } from '../data';
import { armorPublicKey, exportMoving, maskUrlQuery, exportsPoll, keyFileKind, pgpPasteState, mailboxDomainIds, receiveOnly, retentionShortens, rulesForMailbox, trashDaysCap, trashShortens, wkdOffered, wkdRefusalKey, type AiFilter, type AiTest, type AutoReply, type Address, type Domain, type FwdRule, type Hook, type Mailbox, type MailExport, type MessageRow, type Paged, type PgpKey } from '../logic';
import { routes } from '../routes';
import strings from '../strings.en.json';
import { manageOff, sendOff } from './access.pure';
import { HeldWrites, StoppedBand, receiveOnlyText, roleAllows, tell, useFreeServerWay, useMailCtx, when } from './common';
import { SharingBody, SharingHeld, useSharing } from './Sharing';

/** The largest public key file the page reads. */
const KEY_FILE_MAX = 256 * 1024;
/** The most an export download may hold in the page (the byte route's cap); a larger one is fetched with the API or CLI. */
const DOWNLOAD_MAX = 64 * 1024 * 1024;
/** How often a running export is read again. */
const EXPORT_POLL_MS = 5000;

type T = ReturnType<typeof useStrings<typeof strings>>;
type Save = (patch: Record<string, unknown>) => Promise<boolean>;
type Read<D> = { data?: D | undefined; error: unknown; refetch: () => unknown };
/** What a section's hook decides: its state, actions, notices and body (its id and title are written on the page). */

/** A read's section state: ready once it answered, failed with Try again, else loading. */
function stateOf<D>(q: Read<D>, rows = 4): SectionState {
  if (q.data !== undefined) return { kind: 'ready' };
  if (q.error) return { kind: 'failed', error: q.error, onRetry: () => void q.refetch() };
  return { kind: 'loading', rows };
}

export function MailboxSettings({ id }: { id: string }) {
  const t = useStrings(strings);
  const q = source.useQuery<Mailbox, string>('mailbox', id);
  // The way back is the header's trail (Addresses > this mailbox), as on the Hub's other detail pages.
  // An address keeps its own case in the trail (the row sets words in capitals); "Mailbox" is a word.
  const crumbs = (title: string, literal = false) => [{ label: t('tab.addresses'), href: '/mail/addresses' }, { label: title, literal }];
  if (!q.data) {
    // Until the mailbox is read, the page keeps its header and its first section draws the read's state.
    return <SettingsPage header={{ title: t('box.untitled'), breadcrumbs: crumbs(t('box.untitled')) }} sections={[{ id: 'identity', title: t('box.identity'), content: null, state: stateOf(q, 6) }]} />;
  }
  return <Loaded m={q.data} crumbs={q.data.address ? crumbs(q.data.address, true) : crumbs(t('box.untitled'))} />;
}

function Loaded({ m, crumbs }: { m: Mailbox; crumbs: readonly { label: string; href?: string; literal?: boolean }[] }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const owner = m.role === 'owner';
  const manage = ctx.canManage;
  // Why a setting is read-only here: a paused account or a key without manage first (the shared manageOff), then the
  // person's access to this mailbox.
  const manageWhy = manageOff(t, ctx);
  const ownerWhy = manageWhy ?? (owner ? undefined : t('role.owner'));
  // Plus addressing off the plan: an off switch stays off (the API refuses turning it on); one that is on can go off.
  const plusOff = ctx.usage?.items.get('plus_addressing_allowed')?.allowed === false && !m.plus;
  const plusWhy = ownerWhy ?? (plusOff ? t('ent.plus_addressing_allowed.off') : undefined);
  // Name, signature and Empty trash: delete-level members too; everything else on this page: the owner.
  const deleteWhy = manageWhy ?? (roleAllows(m.role, 'delete') ? undefined : t('role.needDelete'));
  const setW = useWrite<{ id: string; patch: Record<string, unknown> }>('mailboxSet');
  const save: Save = async (patch) => tell(t, t('box.saveFailed'), await setW.run({ id: m.id, patch }), () => setW.check());
  const identity = useIdentity(t, m, deleteWhy, ownerWhy === undefined, save, setW.running);
  const filter = useFilter(t, m.id, owner, manageWhy);
  const reply = useAutoReply(t, m.id, owner, manageWhy);
  const sharing = useSharing(m);
  // Sharing in two parts (realms, then the project) when there are realms to show: the project's actions (Manage people,
  // Stop sharing) are on the Project part then, never above the realm boxes.
  const { rows: realmRows } = useRealms();
  const realmsPart = m.realmIds !== undefined && realmRows && realmRows.length > 0 ? realmRows : null;
  // Exports are the owner's own and need only read access.
  const data = useData(t, m, !owner || !ctx.canRead, ownerWhy, deleteWhy);
  const pgp = usePgp(t, m.id, owner, manageWhy);
  const uses = useMailboxRules(m, owner, pgp.list);
  return (
    <SettingsPage
      // The section strip closes the header: one line under it, not the header's own as well.
      header={{ title: m.address ?? t('box.untitled'), subtitle: owner ? undefined : t(`role.${m.role}`), breadcrumbs: crumbs, tabsFollow: true }}
      notice={
        <>
          <HeldWrites write={setW} text={t('held.setting')} overlay="mail-mailboxset-held" />
          <StoppedBand />
          {owner ? null : <Band tone="neutral" icon="info">{t('box.ownerOnly')}</Band>}
        </>
      }
      nav="strip"
      sectionParam="section"
      sections={[
        { id: 'identity', title: t('box.identity'), content: <IdentityBody v={identity} disabled={deleteWhy !== undefined} plusWhy={plusWhy} /> },
        { id: 'filter', hidden: !owner, title: t('aifilter.title'), notices: filter.held && <><HeldWrites write={filter.held} text={t('held.setting')} />{filter.testHeld && <HeldWrites write={filter.testHeld} text={t('held.aiTest')} dismissOnly />}</>, description: t('aifilter.credit'), state: filter.state, actions: filter.actions, content: <FilterBody v={filter} owner={owner} disabled={!manage} /> },
        { id: 'autoreply', hidden: !owner, title: t('ar.title'), note: t('ar.rules'), notices: reply.held && <><HeldWrites write={reply.held} text={t('held.setting')} />{reply.heldOff && <HeldWrites write={reply.heldOff} text={t('held.setting')} />}</>, state: reply.state, content: <AutoReplyBody v={reply} owner={owner} disabled={!manage} /> },
        { id: 'sharing', title: t('share.title'), notices: <SharingHeld v={sharing} />, state: sharing.state, actions: realmsPart ? undefined : sharing.actions, content: realmsPart ? (
            // Two parts, each under its own heading: the realms that show the mailbox, then the project it is shared with.
            <>
              <SubSection title={t('box.realms')}>
                <RealmsField m={m} rows={realmsPart} why={ctx.realmLimited ? t('tok.realm') : ownerWhy} save={save} busy={setW.running} />
              </SubSection>
              <SubSection title={t('share.part.project')} actions={sharing.actions}>
                <SharingBody v={sharing} />
              </SubSection>
            </>
          ) : <SharingBody v={sharing} /> },
        { id: 'data', title: t('box.data'), notices: <><HeldWrites write={data.held} text={t('held.create')} /><HeldWrites write={data.removeX} text={t('held.setting')} /><HeldWrites write={data.del} text={t('held.remove')} /><HeldWrites write={data.empty} text={t('held.trashEmpty')} dismissOnly /></>, state: data.state, actions: data.actions, content: <DataBody m={m} v={data} disabled={ownerWhy !== undefined} save={save} busy={setW.running} /> },
        { id: 'pgp', hidden: !owner, title: t('pgp.title'), description: t('pgp.help'), notices: owner && <><HeldWrites write={pgp.add} text={t('held.pgpAdd')} dismissOnly /><HeldWrites write={pgp.setK} text={t('held.setting')} /><HeldWrites write={pgp.removeK} text={t('held.setting')} /></>, state: pgp.state, actions: pgp.actions, content: <PgpBody v={pgp} owner={owner} disabled={manageWhy !== undefined} why={manageWhy} /> },
        { id: 'rules', hidden: !owner, title: t('box.rules'), state: uses.state, content: <RulesBody m={m} v={uses} owner={owner} /> },
      ]}
    />
  );
}

function IdentityBody({ v, disabled, plusWhy }: { v: ReturnType<typeof useIdentity>; disabled: boolean; plusWhy: string | undefined }) {
  const t = useStrings(strings);
  return (
    <>
      <TextField label={t('box.displayName')} value={v.name} onChange={v.setName} isDisabled={disabled} description={t('box.displayNameHelp')} />
      <TextField label={t('box.signature')} value={v.sig} onChange={v.setSig} isDisabled={disabled} multiline rows={4} />
      <SettingSwitch label={t('box.plus')} help={plusWhy ?? t('guide.plus.body')} isSelected={v.plus} isDisabled={plusWhy !== undefined} onChange={v.setPlus} />
      {/* Only Identity's own change shows it: realm and retention saves share the busy flag, never this footer. */}
      {!disabled && v.dirty ? (
        <FormFooter /* noDetails: a refused save is told by tell() as an error toast with its details */ dirty={v.dirty} busy={v.busy} onSubmit={v.submit} onDiscard={v.discard} submitLabel={t('box.save')} />
      ) : null}
    </>
  );
}

/** Which realms show this mailbox: each switch saves on its own, and switches wait while a save of this mailbox runs (a
 *  second toggle would be refused as busy). Switching off the last one asks first: a mailbox in no realm shows only to
 *  sessions of the whole account (the API's own default), so it needs the person's yes before it is saved. */
function RealmsField({ m, rows, why, save, busy }: { m: Mailbox; rows: readonly { id: string }[]; why: string | undefined; save: Save; busy: boolean }) {
  const t = useStrings(strings);
  const [askNone, setAskNone] = useState(false);
  const name = (id: string): string => {
    const n = realmLabel(id);
    return n.kind === 'alias' || n.kind === 'short' ? n.text : id;
  };
  const ids = [...(m.realmIds ?? [])];
  const allIds = [...rows.map((r) => r.id), ...ids.filter((id) => !rows.some((r) => r.id === id))];
  const toggle = (id: string, on: boolean) => {
    const next = on ? [...ids, id] : ids.filter((x) => x !== id);
    if (next.length > 0) void save({ realm_ids: next });
    else setAskNone(true);
  };
  return (
    <>
      <SettingGroup label={t('box.realms')}>
        {allIds.map((id) => (
          <SettingSwitch key={id} label={name(id)} isSelected={ids.includes(id)} isDisabled={why !== undefined || busy} onChange={(on) => toggle(id, on)} />
        ))}
      </SettingGroup>
      <RowNote>{why ?? t('box.realmsHelp')}</RowNote>
      <ConfirmDialog overlayId="mail-mailboxsettings-realms-none" isOpen={askNone} onOpenChange={(o) => { if (!o) setAskNone(false); }}
        title={t('box.realmsNoneTitle')} body={t('box.realmsNoneBody')} confirmLabel={t('box.realmsNoneGo')}
        onConfirm={() => { setAskNone(false); void save({ realm_ids: [] }); }} />
    </>
  );
}

function useIdentity(_t: T, m: Mailbox, why: string | undefined, owner: boolean, save: Save, busy: boolean) {
  const [name, setName] = useState(m.displayName ?? '');
  const [sig, setSig] = useState(m.signature ?? '');
  // Plus addressing is saved with the rest of the card (one Save for it all), and only the owner can change it.
  const [plus, setPlus] = useState(m.plus);
  const plusChanged = owner && plus !== m.plus;
  const dirty = why === undefined && (name !== (m.displayName ?? '') || sig !== (m.signature ?? '') || plusChanged);
  return {
    dirty,
    busy,
    submit: () => void save({ display_name: name || null, signature_text: sig || null, ...(plusChanged ? { plus_addressing: plus } : {}) }),
    discard: () => {
      setName(m.displayName ?? '');
      setSig(m.signature ?? '');
      setPlus(m.plus);
    },
    name,
    setName,
    sig,
    setSig,
    plus,
    setPlus,
  };
}

/** The AI filter's settings a save sends, compared one by one to tell an edit from one that was undone. */
const AI_FILTER_FIELDS = ['enabledIn', 'enabledOut', 'model', 'rulesIn', 'rulesOut', 'strict'] as const satisfies readonly (keyof AiFilter)[];

function useFilter(t: T, mb: string, owner: boolean, off: string | undefined) {
  const ctx = useMailCtx();
  const q = source.useQuery<AiFilter, string>('aiFilter', mb, { enabled: owner });
  const setW = useWrite<{ mb: string; enabledIn: boolean; enabledOut: boolean; model: string | null; rulesIn: string; rulesOut: string; strict: boolean }>('aiFilterSet');
  const testW = useWrite<{ mb: string; mid: string }, AiTest | null>('aiFilterTest');
  // The newest email of the inbox is what a test runs on.
  const newest = source.useQuery<Paged<MessageRow>, { mailbox?: string; folder: string }>('messages', { mailbox: mb, folder: 'inbox' }, { enabled: owner });
  const sample = newest.data?.items[0];
  // No email to test on: still reading, the read failed, or the inbox is empty (only then "no email yet").
  const noSample = newest.data === undefined && newest.error ? t('aifilter.testReadFailed') : newest.data === undefined ? t('aifilter.testLoading') : t('aifilter.testNoMail');
  const [draft, setDraft] = useState<AiFilter | null>(null);
  const [tested, setTested] = useState<(AiTest & { subject: string }) | null>(null);
  const f = draft ?? q.data;
  const set = (p: Partial<AiFilter>) => f && setDraft({ ...f, ...p });
  // An edit that was undone leaves a draft that matches what is saved: nothing to save, and Test runs what is shown.
  const dirty = draft !== null && (!q.data || AI_FILTER_FIELDS.some((k) => draft[k] !== q.data![k]));
  // Turning it on needs the plan's AI filter; the outgoing side also needs a key that may send.
  const planOff = ctx.usage?.items.get('ai_filter_allowed')?.allowed === false;
  // Where the AI filter can't run yet it can't be turned on or tested; a filter already on stays editable and can go off.
  const unavailable = q.data?.available === false;
  const turnsOn = !!f && !!q.data && ((f.enabledIn && !q.data.enabledIn) || (f.enabledOut && !q.data.enabledOut));
  // A save with the outgoing side on needs a key that may send, whether it turns it on or keeps it on (as the API).
  const why = off ?? (turnsOn && unavailable ? t('aifilter.unavailable') : turnsOn && planOff ? t('ent.ai_filter_allowed.off') : f?.enabledOut ? sendOff(t, ctx) : undefined);
  const runTest = async () => {
    if (!sample) return;
    setTested(null);
    const on = sample;
    const r = await testW.run({ mb, mid: on.messageId });
    // The verdict names the email it was given, so it can be told apart from the others in the inbox.
    if (tell(t, t('aifilter.testFailed'), r) && r.data) setTested({ ...r.data, subject: on.subject || t('reader.noSubject') });
  };
  return {
    f,
    set,
    dirty,
    busy: setW.running,
    why,
    submit: async () => {
      if (f && tell(t, t('box.saveFailed'), await setW.run({ mb, ...f }), () => setW.check())) setDraft(null);
    },
    discard: () => setDraft(null),
    planOff,
    unavailable,
    // The sides saved on: only those stay switchable where the filter can't be turned on.
    savedIn: q.data?.enabledIn === true,
    savedOut: q.data?.enabledOut === true,
    canSend: ctx.canSend,
    tested,
    held: owner ? setW : undefined,
    testHeld: owner ? testW : undefined,
    state: owner ? stateOf(q) : undefined,
    // Offer Test in the header only once a model is chosen (no idle greyed Test on an unconfigured filter).
    actions: owner && f?.model
      ? {
          secondary: [{
            id: 'filter-test', label: t('aifilter.test'), busy: testW.running, onPress: () => void runTest(),
            // A test runs the filter: off when the plan has no AI filter, as the API refuses it then.
            // It runs the saved filter: unsaved edits (a model just picked, rules just typed) are saved first.
            disabledReason: off ?? (unavailable ? t('aifilter.unavailable') : planOff ? t('ent.ai_filter_allowed.off') : dirty ? t('aifilter.saveFirst') : !sample ? noSample : undefined),
          }] as [ActionSpec],
        }
      : undefined,
  };
}

function FilterBody({ v, owner, disabled }: { v: ReturnType<typeof useFilter>; owner: boolean; disabled: boolean }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const f = v.f;
  if (!owner) return <Notice level="calm">{t('role.owner')}</Notice>;
  if (!f) return null;
  const noModel = f.model === null;
  return (
    <>
      {v.unavailable ? <Notice level="calm">{t('aifilter.unavailable')}</Notice> : v.planOff ? <Notice level="calm">{t('ent.ai_filter_allowed.off')}</Notice> : null}
      <AccountModelSelect label={t('aifilter.model')} value={f.model} onChange={(m) => v.set({ model: m })} isDisabled={disabled} description={noModel ? t('aifilter.pickFirst') : undefined} />
      <SettingSwitch label={t('aifilter.in')} help={noModel ? t('aifilter.pickFirst') : t('aifilter.inHelp')} isSelected={f.enabledIn} isDisabled={disabled || noModel || (v.planOff && !f.enabledIn) || (v.unavailable && !v.savedIn)} onChange={(on) => v.set({ enabledIn: on })} />
      <TextField label={t('aifilter.rulesIn')} value={f.rulesIn} onChange={(x) => v.set({ rulesIn: x })} multiline rows={4} isDisabled={disabled || noModel} description={t('aifilter.rulesHelp')} />
      <SettingSwitch label={t('aifilter.out')} help={noModel ? t('aifilter.pickFirst') : !f.enabledOut ? sendOff(t, ctx) ?? t('aifilter.outHelp') : t('aifilter.rulesOutHelp')} isSelected={f.enabledOut} isDisabled={disabled || noModel || (!f.enabledOut && (v.planOff || !v.canSend)) || (v.unavailable && !v.savedOut)} onChange={(on) => v.set({ enabledOut: on })} />
      {f.enabledOut && <TextField label={t('aifilter.rulesOut')} value={f.rulesOut} onChange={(x) => v.set({ rulesOut: x })} multiline rows={4} isDisabled={disabled || noModel} />}
      <SettingSwitch label={t('aifilter.strict')} help={noModel ? t('aifilter.pickFirst') : t('aifilter.strictHelp')} isSelected={f.strict} isDisabled={disabled || noModel} onChange={(on) => v.set({ strict: on })} />
      {v.dirty || v.busy ? (
        <FormFooter /* noDetails: a refused save is told by tell() as an error toast with its details */ dirty={v.dirty} busy={v.busy} submitDisabled={v.why !== undefined} reason={v.why} explain onSubmit={() => void v.submit()} onDiscard={v.discard} submitLabel={t('box.save')} />
      ) : null}
      {v.tested && <Facts items={[{ label: t('aifilter.testedOn'), value: v.tested.subject }, { label: t('aifilter.testVerdict'), value: t(`aifilter.verdict.${v.tested.verdict}`) }, ...(v.tested.reason ? [{ label: t('aifilter.testReason'), value: v.tested.reason }] : [])]} layout="spec" />}
    </>
  );
}

/** The auto-reply settings a save sends, compared one by one to tell an edit from one that was undone. */
const AUTO_REPLY_FIELDS = ['enabled', 'subject', 'body', 'startsAt', 'endsAt', 'onceDays'] as const satisfies readonly (keyof AutoReply)[];
/** The longest subject and message the API saves (counted here in UTF-16 units, never fewer than the API counts). */
const AUTO_REPLY_SUBJECT_MAX = 200;
const AUTO_REPLY_BODY_MAX = 4000;

function useAutoReply(t: T, mb: string, owner: boolean, off: string | undefined) {
  const ctx = useMailCtx();
  const allowed = ctx.usage?.items.get('auto_reply_allowed')?.allowed !== false;
  const q = source.useQuery<AutoReply, string>('autoReply', mb, { enabled: owner });
  const setW = useWrite<AutoReplyVars>('autoReplySet');
  const offW = useWrite<string>('autoReplyOff');
  const [draft, setDraft] = useState<AutoReply | null>(null);
  const a = draft ?? q.data;
  const set = (p: Partial<AutoReply>) => a && setDraft({ ...a, ...p });
  // An edit that was undone leaves a draft that matches what is saved: nothing to save (as the AI filter's).
  const dirty = draft !== null && (!q.data || AUTO_REPLY_FIELDS.some((k) => draft[k] !== q.data![k]));
  // Turning it on (or saving it on) needs the plan's auto-reply, a key that may send, sending anywhere, and words.
  const fullSending = ctx.usage?.sending.mode === 'full';
  // A paused account says so before the key's words (the shared sendOff).
  const noSendWhy = sendOff(t, ctx);
  // Receive only says so (with the free server where the API names it), even where the plan's auto-reply setting says
  // allowed: an auto-reply is an email sent. Turning a saved one off stays possible (below).
  const freeGo = useFreeServerWay();
  const onWhy = !allowed ? t('ent.auto_reply_allowed.off') : noSendWhy ?? (receiveOnly(ctx.usage) ? receiveOnlyText(t, ctx.usage, freeGo) : !fullSending ? t('ar.needsFull') : undefined);
  const words = !!a && a.subject.trim() !== '' && a.body.trim() !== '';
  const badRange = !!a && a.startsAt !== null && a.endsAt !== null && a.endsAt <= a.startsAt;
  // Words the API would refuse as too long: turning off then runs the plain off call (always taken) instead.
  const fits = !!a && a.subject.length <= AUTO_REPLY_SUBJECT_MAX && a.body.length <= AUTO_REPLY_BODY_MAX;
  // What is saved decides whether there is anything to set up: an auto-reply that is on can always be turned off and
  // saved, whatever the plan, even once the form's switch shows it off.
  const savedOn = q.data?.enabled === true;
  const turningOff = !!a && !a.enabled && savedOn;
  // Words or dates changed beside the switch: turning off keeps them, never drops them with the switch.
  const edited = !!a && !!q.data && (['subject', 'body', 'startsAt', 'endsAt', 'onceDays'] as const).some((k) => a[k] !== q.data![k]);
  // Off with edits is saved in one PUT (off, with the new words) when that save is allowed; else the off call runs and
  // the edits stay on screen to save later.
  const offWithEdits = turningOff && edited && noSendWhy === undefined && words && !badRange && fits;
  // Turning off is its own call and always allowed; any other save is a PUT, which needs a key that may send and words.
  const why = off !== undefined
    ? off
    : turningOff
      ? undefined
      : a?.enabled && onWhy
        ? onWhy
        : noSendWhy !== undefined
          ? noSendWhy
          : !words
            ? t('ar.needWords')
            : badRange
              ? t('ar.badRange')
              : undefined;
  const saveIt = async () => {
    if (!a) return;
    // Off is its own call: always allowed, whatever the plan or sending mode.
    const viaOff = turningOff && !offWithEdits;
    const r = viaOff ? await offW.run(mb) : await setW.run({ mb, enabled: offWithEdits ? false : a.enabled, subject: a.subject, body: a.body, startsAt: a.startsAt, endsAt: a.endsAt, onceDays: a.onceDays });
    if (tell(t, t('box.saveFailed'), r, () => (viaOff ? offW.check() : setW.check()))) setDraft(viaOff && edited ? { ...a, enabled: false } : null);
  };
  return {
    a,
    set,
    dirty,
    busy: setW.running || offW.running,
    why,
    submit: () => void saveIt(),
    discard: () => setDraft(null),
    allowed,
    savedOn,
    offPlan: !allowed,
    notFull: !fullSending,
    onWhy,
    held: owner ? setW : undefined,
    heldOff: owner ? offW : undefined,
    state: owner ? stateOf(q) : undefined,
  };
}

function AutoReplyBody({ v, owner, disabled }: { v: ReturnType<typeof useAutoReply>; owner: boolean; disabled: boolean }) {
  const t = useStrings(strings);
  const a = v.a;
  if (!owner) return <Notice level="calm">{t('role.owner')}</Notice>;
  if (!a) return null;
  // Off on a plan without auto-reply: nothing to set up. On already: it can still be turned off.
  if (!v.allowed && !v.savedOn) return <Notice level="calm">{t('ent.auto_reply_allowed.off')}</Notice>;
  const badRange = a.startsAt !== null && a.endsAt !== null && a.endsAt <= a.startsAt;
  // The same reason the save gives (the plan, a paused account or key, receive only, sending not full).
  const onWhy = v.onWhy;
  return (
    <>
      <SettingSwitch label={t('ar.on')} help={(!a.enabled && onWhy) || t('ar.onHelp')} isSelected={a.enabled} isDisabled={disabled || (!a.enabled && onWhy !== undefined)} onChange={(on) => v.set({ enabled: on })} />
      <TextField label={t('compose.subject')} value={a.subject} onChange={(x) => v.set({ subject: x })} isDisabled={disabled} isRequired />
      <TextField label={t('ar.message')} value={a.body} onChange={(x) => v.set({ body: x })} multiline rows={5} isDisabled={disabled} isRequired />
      <SubSection title={t('ar.when')}>
        <DateTimeField label={t('ar.starts')} description={t('ar.startsHelp')} value={a.startsAt} onChange={(x) => v.set({ startsAt: x })} isDisabled={disabled} />
        <DateTimeField label={t('ar.ends')} description={t('ar.endsHelp')} value={a.endsAt} onChange={(x) => v.set({ endsAt: x })} isDisabled={disabled} errorMessage={badRange ? t('ar.badRange') : undefined} />
        <NumberField label={t('ar.once')} value={a.onceDays} onChange={(x) => v.set({ onceDays: x })} minValue={1} maxValue={365} isDisabled={disabled} />
      </SubSection>
      {v.dirty || v.busy ? (
        <FormFooter /* noDetails: a refused save is told by tell() as an error toast with its details */ dirty={v.dirty} busy={v.busy} submitDisabled={v.why !== undefined} reason={v.why} explain onSubmit={v.submit} onDiscard={v.discard} submitLabel={t('box.save')} />
      ) : null}
    </>
  );
}

function useData(t: T, m: Mailbox, exportOff: boolean, off: string | undefined, trashOff: string | undefined) {
  const [poll, setPoll] = useState(false);
  const exports = source.useQuery<Paged<MailExport>, string>('exports', m.id, { enabled: !exportOff, refetchInterval: poll ? EXPORT_POLL_MS : false });
  const moving = exportsPoll(exports.data?.items);
  if (moving !== poll) setPoll(moving);
  const start = useWrite<{ mb: string }>('exportStart');
  const removeX = useWrite<{ id: string; mb: string }>('exportRemove');
  const [emptying, setEmptying] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const empty = useWrite<string>('trashEmpty');
  const del = useWrite<{ id: string }>('mailboxRemove');
  // Exporting changes nothing: a member is told whose it is to export, a key that can't read email says that.
  const xOff = exportOff ? t(m.role !== 'owner' ? 'export.ownerOnly' : 'tok.read') : moving ? t('export.running') : undefined;
  // Export stays in the header; destructive Empty trash and Delete live in the frameless ⋯ menu.
  const actions: SectionActions = {
    secondary: [
      { id: 'export', label: t('export.start'), icon: 'download', busy: start.running, onPress: async () => void tell(t, t('export.failed'), await start.run({ mb: m.id }), () => start.check()), disabledReason: xOff },
    ],
    menu: [
      { id: 'trash-empty', label: t('trash.empty'), icon: 'trash', opens: true, onAction: () => setEmptying(true), isDisabled: trashOff !== undefined, disabledReason: trashOff },
      { id: 'delete', label: t('addr.delete'), icon: 'trash', tone: 'danger', onAction: () => setDeleting(true), isDisabled: off !== undefined, disabledReason: off },
    ],
  };
  return {
    exports: exports.data?.items ?? [],
    emptying,
    setEmptying,
    deleting,
    setDeleting,
    held: start,
    removeX,
    empty,
    del,
    exportOff,
    // Not the owner: no export list to read; the section draws its other parts.
    // A re-read (polling) that fails over rows already shown says so over them, never quietly keeps old rows.
    state: exportOff ? undefined : exports.data !== undefined && exports.error ? { kind: 'stale', shown: exports.data.items.length, error: exports.error, onRetry: () => void exports.refetch() } satisfies SectionState : stateOf(exports),
    actions,
  };
}

function DataBody({ m, v, disabled, save, busy }: { m: Mailbox; v: ReturnType<typeof useData>; disabled: boolean; save: Save; busy: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  const ctx = useMailCtx();
  const { empty, del } = v;
  // Unknown storage (or no known ceiling) is said in words, never drawn as an empty meter.
  const pct = m.storageUsed == null || !(m.storageMax > 0) ? null : Math.round((m.storageUsed / m.storageMax) * 100);
  // null: the plan's own default; 'none': kept until deleted; a number: days.
  const ret = m.retentionDays === undefined || m.retentionDays === null ? 'default' : String(m.retentionDays);
  const cap = ctx.usage?.items.get('retention_days_max');
  const capDays = cap?.value === 'none' || cap?.value === undefined ? (typeof cap?.max === 'number' ? cap.max : null) : typeof cap.value === 'number' ? cap.value : null;
  // The plan's own ceiling is offered too, so a person can keep email as long as the plan allows.
  const choices = ['none', '30', '90', '180', '365', ...(capDays !== null ? [String(capDays)] : [])]
    .filter((d, i, all) => all.indexOf(d) === i && (d === 'none' ? capDays === null : capDays === null || Number(d) <= capDays))
    .sort((a, b) => (a === 'none' ? 1 : b === 'none' ? -1 : Number(a) - Number(b)));
  if (ret !== 'default' && !choices.includes(ret)) choices.push(ret);
  const trashCap = trashDaysCap(ctx.usage?.items.get('trash_days'));
  const trashNow = m.trashDays ?? null;
  // A shorter Trash window cannot be undone (older Trash is refused a restore at once and deleted at the next cleanup), so it asks first; a longer one saves at once.
  const [shorter, setShorter] = useState<number | null>(null);
  // A shorter "Keep email for" deletes older mail for good: it asks first too (a longer one, or No limit, saves at once).
  const [keepLess, setKeepLess] = useState<number | null>(null);
  const retNow = m.retentionDays === undefined ? null : m.retentionDays;
  const trashChoices = [7, 14, 30, 60, 90, ...(trashCap !== null ? [trashCap] : []), ...(trashNow !== null ? [trashNow] : [])]
    .filter((d, i, all) => all.indexOf(d) === i && (trashCap === null || d <= trashCap || d === trashNow))
    .sort((a, b) => a - b);
  const download = async (x: MailExport) => {
    // A file is saved by the browser: the terminal says where to get it instead of failing quietly.
    if (hostEnv().browserPage !== true) {
      showToast({ id: 'mail-export-browser', tone: 'info', title: t('export.downloadCli') /* noDetails: a terminal has no file saving; nothing failed */ });
      return;
    }
    try {
      const f = await downloadApi(routes.exportDownload, { params: { id: x.id } });
      const r = await f.save(`${m.address ?? 'mailbox'}.mbox`);
      // A save the host refuses (too large, no files here) answers instead of throwing.
      if ('refused' in r) showToast({ id: 'mail-export-refused', tone: 'warn', title: t('export.downloadFailed'), ...(r.refused === 'TOO_LARGE' ? { body: t('export.tooLarge') } : {}) /* noDetails: the save step refused locally; its code picks the words */ });
    } catch (e) {
      showErrorToast(t('export.downloadFailed'), e, { retry: { label: t('list.moreAgain'), onAction: () => void download(x) }, change: false });
    }
  };
  // Removing or cancelling an export needs the manage permission, like the page's other changes.
  const rmWhy = manageOff(t, ctx);
  const rmOff = rmWhy === undefined ? {} : { disabledReason: rmWhy };
  const remove = async (x: MailExport) => void tell(t, t('export.failed'), await v.removeX.run({ id: x.id, mb: m.id }), () => v.removeX.check());
  return (
    <>
      {pct === null ? (
        <Facts items={[{ label: t('usage.card.storage'), value: m.storageUsed != null ? formatBinaryBytes(m.storageUsed) : m.storageMax > 0 ? t('usage.unknownOf', { max: formatBinaryBytes(m.storageMax) }) : t('usage.unknown') }]} layout="spec" columns={1} />
      ) : (
        <Facts items={[{ label: t('usage.card.storage'), value: t('usage.of', { used: formatBinaryBytes(m.storageUsed ?? 0), max: formatBinaryBytes(m.storageMax) }), meter: { value: pct, label: t('usage.line', { what: t('usage.card.storage'), amount: t('usage.of', { used: formatBinaryBytes(m.storageUsed ?? 0), max: formatBinaryBytes(m.storageMax) }) }) } }]} layout="spec" columns={1} />
      )}
      {/* Each choice saves at once: both wait while a save of this mailbox runs. */}
      <Select label={t('box.retention')} value={ret} isDisabled={disabled || busy} onChange={(x: string) => { if (x === 'default') return; if (x === 'none') { void save({ retention_days: 'none' }); return; } const n = Number(x); if (retentionShortens(retNow, n, capDays)) setKeepLess(n); else void save({ retention_days: n }); }}
        description={capDays !== null ? t('box.retentionCap', { count: capDays }) : undefined}
        options={[...(ret === 'default' ? [{ value: 'default', label: t('box.retentionDefault') }] : []), ...choices.map((d) => ({ value: d, label: d === 'none' ? t('box.noLimit') : t('addr.days', { count: Number(d) }) }))]} />
      <Select label={t('box.trashDays')} value={trashNow === null ? 'default' : String(trashNow)} isDisabled={disabled || busy} onChange={(x: string) => { if (x === 'default') return; const n = Number(x); if (trashShortens(trashNow, n, trashCap)) setShorter(n); else void save({ trash_days: n }); }}
        options={[...(trashNow === null ? [{ value: 'default', label: t('box.retentionDefault') }] : []), ...trashChoices.map((d) => ({ value: String(d), label: t('addr.days', { count: d }) }))]} />
      <ConfirmDialog overlayId="mail-mailboxsettings-confirm-3" tone="danger" isOpen={shorter !== null} onOpenChange={(o) => { if (!o) setShorter(null); }}
        title={t('box.trashLowerTitle', { days: t('addr.days', { count: shorter ?? 0 }) })} body={t('box.trashLowerBody', { days: t('addr.days', { count: shorter ?? 0 }) })} confirmLabel={t('box.trashLowerConfirm')}
        onConfirm={() => { const n = shorter; setShorter(null); if (n !== null) void save({ trash_days: n }); }} />
      <ConfirmDialog overlayId="mail-mailboxsettings-confirm-4" tone="danger" isOpen={keepLess !== null} onOpenChange={(o) => { if (!o) setKeepLess(null); }}
        title={t('box.retentionLowerTitle', { days: t('addr.days', { count: keepLess ?? 0 }) })} body={t('box.retentionLowerBody', { days: t('addr.days', { count: keepLess ?? 0 }) })} confirmLabel={t('box.trashLowerConfirm')}
        onConfirm={() => { const n = keepLess; setKeepLess(null); if (n !== null) void save({ retention_days: n }); }} />
      {!v.exportOff && v.exports.length > 0 && (
        <SubSection title={t('export.listLabel')} state={{ kind: 'ready' }}>
          <ItemList
            label={t('export.listLabel')}
            items={v.exports.map((x) => ({
              id: x.id,
              title: x.createdAt ? t('export.item', { date: when(x.createdAt) }) : t('export.start'),
              status: { tone: x.state === 'ready' ? 'ok' : x.state === 'failed' ? 'warn' : 'neutral', label: t(`export.state.${x.state}`) },
              meta: x.state === 'ready' && x.size !== null && x.expiresAt ? [formatBytes(x.size), t('export.until', { date: when(x.expiresAt) })] : x.state === 'ready' && x.size !== null ? [formatBytes(x.size)] : undefined,
              actions: {
                inline: x.state === 'ready'
                  ? [
                      // A download is held in the page: one past its cap is fetched with the API or CLI instead.
                      { id: 'download', label: t('export.download'), icon: 'download', onPress: () => void download(x), ...(x.size === null || x.size > DOWNLOAD_MAX ? { disabledReason: t('export.tooLarge') } : {}) },
                      { id: 'remove', label: t('export.remove'), onPress: () => void remove(x), ...rmOff },
                    ]
                  : [{ id: 'remove', label: t(exportMoving(x.state) ? 'export.cancel' : 'export.remove'), onPress: () => void remove(x), ...rmOff }],
              },
            }))}
          />
        </SubSection>
      )}
      {/* Plain danger confirms: typing a name is kept for a Bot, a computer or the account (the kit's rule). */}
      <ConfirmDialog overlayId="mail-mailboxsettings-confirm-1" tone="danger" isOpen={v.emptying} onOpenChange={v.setEmptying} title={t('trash.emptyTitle')} body={t('trash.emptyBody')} confirmLabel={t('trash.empty')}
        onConfirm={() => {
          v.setEmptying(false);
          void empty.run(m.id).then((r) => {
            if (tell(t, t('trash.failed'), r, () => empty.check())) showToast({ id: 'mail-trash-emptied', tone: 'ok', title: t('trash.emptied') /* noDetails: the trash was emptied; nothing failed */ });
          });
        }} />
      <ConfirmDialog overlayId="mail-mailboxsettings-confirm-2" tone="danger" isOpen={v.deleting} onOpenChange={v.setDeleting} title={t('addr.deleteTitle', { address: m.address ?? t('box.untitled') })} body={t('addr.deleteFull')} confirmLabel={t('addr.delete')}
        onConfirm={() => { v.setDeleting(false); void del.run({ id: m.id }).then((r) => { if (tell(t, t('addr.deleteFailed'), r, () => del.check())) go('/mail/addresses'); }); }} />
    </>
  );
}

function usePgp(t: T, mb: string, owner: boolean, off: string | undefined) {
  const keys = source.useQuery<Paged<PgpKey>, string>('pgpKeys', mb, { enabled: owner });
  const addrs = source.useQuery<Paged<Address>, { mailbox?: string }>('addresses', { mailbox: mb }, { enabled: owner });
  const add = useWrite<{ address: string; armored: string }>('pgpAdd');
  const removeK = useWrite<{ id: string; mb: string }>('pgpRemove');
  const setK = useWrite<{ id: string; wkd: boolean }>('pgpSet');
  const [armored, setArmored] = useState('');
  const [address, setAddress] = useState<string | undefined>(undefined);
  const [adding, setAdding] = useState(false);
  // Read before anything is sent: any secret key material in the text is refused here, never sent to be refused there.
  const pasted = pgpPasteState(armored);
  const priv = pasted === 'private';
  const pub = pasted === 'ok';
  const list = addrs.data?.items ?? [];
  const target = address ?? list[0]?.id;
  const why = off ?? (!target ? t('pgp.noAddress') : priv ? t('pgp.private') : !pub ? t('pgp.notKey') : undefined);
  const submit = async () => {
    // Checked again here: nothing but one public key block is ever sent.
    if (target && pgpPasteState(armored) === 'ok' && tell(t, t('pgp.failed'), await add.run({ address: target, armored: armored.replace(/\r\n/g, '\n').trim() }), () => add.check())) {
      setArmored('');
      setAdding(false);
    }
  };
  // A public key from a file, armored or binary, lands in the same field; a private key is refused and never kept.
  const pickFile = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    if (f.size > KEY_FILE_MAX) {
      showToast({ id: 'mail-pgp-file', tone: 'warn', title: t('pgp.fileTooBig') /* noDetails: refused before reading; nothing was sent */ });
      return;
    }
    const bytes = new Uint8Array(await f.arrayBuffer());
    const kind = keyFileKind(bytes);
    const text = kind === 'text' ? new TextDecoder().decode(bytes) : '';
    if (kind === 'secret' || pgpPasteState(text) === 'private') {
      showToast({ id: 'mail-pgp-file', tone: 'warn', title: t('pgp.privateFile') /* noDetails: refused in the page; nothing was read in or sent */ });
      return;
    }
    if (kind === 'unknown') {
      showToast({ id: 'mail-pgp-file', tone: 'warn', title: t('pgp.notKeyFile') /* noDetails: refused in the page; nothing was sent */ });
      return;
    }
    setArmored(kind === 'public' ? armorPublicKey(bytes) : text);
  };
  return {
    keys: keys.data?.items ?? [],
    mb,
    pickFile,
    add,
    removeK,
    setK,
    list,
    target,
    setAddress,
    armored,
    setArmored,
    priv,
    pub,
    why,
    adding,
    setAdding,
    submit,
    state: owner ? stateOf(keys) : undefined,
    actions: owner
      ? { primary: { id: 'pgp-add', label: t('pgp.add'), opens: 'dialog', busy: add.running, onPress: () => setAdding(true), disabledReason: off ?? (!target ? t('pgp.noAddress') : undefined) } } satisfies SectionActions
      : undefined,
  };
}

/** A fingerprint in groups of four, as key tools print it. */
function fingerprintGroups(fp: string): string {
  return fp.toUpperCase().replace(/(.{4})(?=.)/g, '$1 ');
}

/** Adding a public key: pasted or read from a file (a private key is refused in the page and never kept). */
function AddKey({ v, disabled }: { v: ReturnType<typeof usePgp>; disabled: boolean }) {
  const t = useStrings(strings);
  return (
    <Drawer resizeKey="mail-pgp-add" overlayId="mail-pgp-add" size="sm" height="fit" isOpen onOpenChange={(o) => { if (!o) { v.setArmored(''); v.setAdding(false); } }}
      title={t('pgp.add')} subtitle={t('pgp.addSub')} dirty={v.armored !== ''} busy={v.add.running}
      // What the key still needs, in words on the drawer (a read-only key says why on the button itself).
      reasonIcon="key" reason={disabled ? undefined : !v.target ? t('pgp.noAddress') : v.priv ? t('pgp.private') : !v.pub ? t('pgp.notKey') : undefined}
      primary={<Button variant="primary" icon="key" busy={v.add.running} isDisabled={v.why !== undefined} disabledReason={v.why} onPress={() => void v.submit()}>{t('pgp.add')}</Button>}
    >
      <FormSection>
        <Select label={t('pgp.address')} value={v.target} onChange={(x: string) => v.setAddress(x)} options={v.list.map((a) => ({ value: a.id, label: a.address }))} isDisabled={disabled} />
        <TextField label={t('pgp.paste')} value={v.armored} onChange={v.setArmored} multiline rows={6} mono isDisabled={disabled} errorMessage={v.priv ? t('pgp.private') : v.armored && !v.pub ? t('pgp.notKey') : undefined} />
        <FileButton label={t('pgp.file')} icon="upload" accept=".asc,.gpg,.pub,.key,text/plain" onFiles={(f) => void v.pickFile(f)} isDisabled={disabled} />
      </FormSection>
    </Drawer>
  );
}

/** The account's webhooks and forwarding rules that act on this mailbox (read here, changed on their own screens). */
function useMailboxRules(m: Mailbox, owner: boolean, addresses: readonly Address[]) {
  // Webhooks and forwarding rules are account settings, read on the base host only: a key pinned to one realm reads
  // neither (the read would only be refused) and the section says why instead.
  const { realmLimited } = useMailCtx();
  const { realmId } = useShellData();
  const on = owner && !realmLimited;
  // Every page of each list, so a rule or webhook past the first page is never missed.
  const hooks = useAllPages<Hook, undefined>('hooks', undefined, { enabled: on });
  const rules = useAllPages<FwdRule, undefined>('fwdRules', undefined, { enabled: on });
  // A rule on a custom domain acts on the mailbox when the mailbox gets mail through that domain: by one of its
  // addresses there (all of them, not only the first page), or by the domain's catch-all.
  const own = useAllPages<Address, { mailbox: string }>('addresses', { mailbox: m.id }, { enabled: on });
  // One realm's view lists only the domains carrying that realm: a rule on another domain this mailbox gets mail
  // through (its catch-all, say) would be missed, so the account's whole list is read on the base host there.
  const oneRealm = realmId !== 'all';
  const realmDomains = useAllPages<Domain, undefined>('domains', undefined, { enabled: on && !oneRealm });
  const accountDomains = useAllPages<Domain, undefined>('domainsAccount', undefined, { enabled: on && oneRealm });
  const domains = oneRealm ? accountDomains : realmDomains;
  const mineAddrs = own.data ?? addresses;
  const domainIds = mailboxDomainIds(m.id, mineAddrs, domains.data ?? []);
  const mine = rulesForMailbox(m.id, mineAddrs.map((a) => a.id), hooks.data ?? [], rules.data ?? [], domainIds);
  // A list that could not be read is said, so "no rule uses this mailbox" is never shown on a list that was not read.
  const unread = on && (hooks.error != null || rules.error != null || own.error != null || domains.error != null);
  const retry = () => void Promise.all([hooks.refetch(), rules.refetch(), own.refetch(), domains.refetch()]);
  const first = hooks.error ?? rules.error;
  // Ready once all four reads have answered: a list drawn from some of them could say "no rule" too early.
  const reading = hooks.isPending || rules.isPending || own.isPending || domains.isPending;
  const state: SectionState | undefined = !on ? undefined
    : reading ? { kind: 'loading', rows: 4 }
    : hooks.data !== undefined || rules.data !== undefined ? { kind: 'ready' }
    : first != null ? { kind: 'failed', error: first, onRetry: retry }
    : { kind: 'loading', rows: 4 };
  return { ...mine, state, addresses: mineAddrs, domains: domains.data ?? [], unread, unreadError: hooks.error ?? rules.error ?? own.error ?? domains.error, retry, realmLimited };
}

function RulesBody({ m, v, owner }: { m: Mailbox; v: ReturnType<typeof useMailboxRules>; owner: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  if (!owner) return <Notice level="calm">{t('role.owner')}</Notice>;
  if (v.realmLimited) return <Notice level="calm">{t('tok.realm')}</Notice>;
  const unread = v.unread ? <Band tone="warn" error={v.unreadError} actions={<TextButton onPress={v.retry}>{t('list.moreAgain')}</TextButton>}>{t('box.rulesUnread')}</Band> : null;
  if (v.hooks.length === 0 && v.rules.length === 0) return unread ?? <Notice level="calm">{t('box.rulesNone')}</Notice>;
  // A rule on a custom domain names that domain as its source.
  const sourceName = (r: FwdRule): string =>
    r.sourceKind === 'tag' ? t('tag', { tag: r.tag ?? '' })
    : r.sourceKind === 'address' ? (v.addresses.find((a) => a.id === r.sourceId)?.address ?? t('fwd.sources.address'))
    : r.sourceKind === 'domain' ? (v.domains.find((d) => d.id === r.sourceId)?.name ?? t('fwd.sources.domain'))
    : (m.address ?? t('box.untitled'));
  return (
    <>
      {unread}
      {v.hooks.length > 0 ? (
        <SubSection title={t('tab.hooks')} state={{ kind: 'ready' }}>
        <ItemList
          label={t('tab.hooks')}
          items={v.hooks.map((h) => ({
            id: h.id,
            title: t(`hook.kind.${h.kind}`),
            // The web address with its query dotted out (a token can ride there), as on the webhooks page.
            meta: [h.targetKind === 'external' ? maskUrlQuery(h.url ?? '') : t(`hook.target.${h.targetKind}`), h.mailboxIds.length === 0 ? t('hook.allMailboxes') : t('hook.someMailboxes', { count: h.mailboxIds.length })],
            status: { tone: h.state === 'active' ? 'ok' : h.state === 'failing' ? 'warn' : 'neutral', label: t(`hook.state.${h.state}`) },
            onOpen: () => go(`/mail/hooks/${encodeURIComponent(h.id)}`),
          }))}
        />
        </SubSection>
      ) : null}
      {v.rules.length > 0 ? (
        <SubSection title={t('box.fwdRules')} state={{ kind: 'ready' }}>
        <ItemList
          label={t('box.fwdRules')}
          items={v.rules.map((r) => ({
            id: r.id,
            title: sourceName(r),
            meta: [t(`fwd.modes.${r.mode}`), t('fwd.destCount', { count: r.destinationIds.length })],
            // A rule left on whose forwarding address paused reads as the Forwarding screen's pill says it (fwd.rule.waiting).
            status: { tone: r.effectiveState === 'active' ? 'ok' : 'neutral', label: t(r.state === 'active' && r.effectiveState === 'paused' ? 'fwd.rule.waiting' : `fwd.rule.${r.effectiveState}`) },
            onOpen: () => go('/mail/forwarding'),
          }))}
        />
        </SubSection>
      ) : null}
    </>
  );
}

function PgpBody({ v, owner, disabled, why }: { v: ReturnType<typeof usePgp>; owner: boolean; disabled: boolean; why: string | undefined }) {
  const t = useStrings(strings);
  const { removeK, setK } = v;
  // Removing a key asks first: people who find it stop being able to send encrypted email to it.
  const [removing, setRemoving] = useState<PgpKey | null>(null);
  if (!owner) return <Notice level="calm">{t('role.owner')}</Notice>;
  // Publishing for others to find can be refused for the key itself (it lists other addresses or a photo) or for its
  // address's domain: the refusal's words say which, with the way forward, in place of the generic "no permission".
  const publish = async (k: PgpKey) => {
    const mine = v.list.find((a) => a.id === k.addressId);
    const say = (code: string) => (!k.wkd && code === 'MAIL_FEATURE_NOT_AVAILABLE' ? t(wkdRefusalKey(mine?.domain), { address: mine?.address ?? '', fingerprint: k.fingerprint.toUpperCase() }) : null);
    tell(t, t('pgp.failed'), await setK.run({ id: k.id, wkd: !k.wkd }), () => setK.check(), say);
  };
  return (
    <>
      {v.keys.length > 0 && (
        <ItemList
          label={t('pgp.listLabel')}
          items={v.keys.map((k) => ({
            id: k.id,
            title: fingerprintGroups(k.fingerprint),
            name: k.fingerprint.toUpperCase(),
            mono: true,
            // A key published for others to find says so at rest, not only behind its menu.
            ...(k.wkd ? { status: { tone: 'ok' as const, label: t('pgp.published') } } : {}),
            // The address and the names on the key read as plain lines under the fingerprint (no box beside the ⋯).
            meta: k.uids.length > 0 ? [t('pgp.forLine', { address: v.list.find((a) => a.id === k.addressId)?.address ?? '' }), k.uids.join(', ')] : [t('pgp.forLine', { address: v.list.find((a) => a.id === k.addressId)?.address ?? '' })],
            actions: {
              menu: [
                // The kit copies and confirms in the menu itself.
                { id: 'copy', label: t('pgp.copy'), icon: 'copy', copy: k.fingerprint.toUpperCase(), onAction: () => undefined },
                ...(wkdOffered(k.wkd, v.list.find((a) => a.id === k.addressId)?.domain) ? [{ id: 'wkd', label: t('pgp.wkd'), checked: k.wkd, isDisabled: disabled, disabledReason: why, onAction: async () => void publish(k) }] : []),
                { id: 'remove', label: t('pgp.remove'), tone: 'danger', opens: true, isDisabled: disabled, disabledReason: why, onAction: () => setRemoving(k) },
              ],
            },
          }))}
        />
      )}
      {v.adding ? <AddKey v={v} disabled={disabled} /> : null}
      <ConfirmDialog overlayId="mail-mailboxsettings-confirm-5" tone="danger" isOpen={removing !== null} onOpenChange={(o) => { if (!o) setRemoving(null); }}
        title={t('pgp.removeTitle')} body={t('pgp.removeBody')} confirmLabel={t('pgp.remove')}
        onConfirm={() => { const k = removing; setRemoving(null); if (k) void removeK.run({ id: k.id, mb: v.mb }).then((r) => tell(t, t('pgp.failed'), r, () => removeK.check())); }} />
    </>
  );
}
