// One mailbox's settings, each section saving on its own: identity (display name, signature, plus addressing), the AI
// filter (a model the owner picks; nothing preselected), auto-reply, sharing (realms; a project), data (storage,
// retention, trash, export, empty trash, delete), PGP keys and encryption at rest, and the webhooks and forwarding
// rules that act on the mailbox (read-only, each opening its own screen). Owner-only sections are read-only for members; members
// with delete access may change the display name and signature.
// Every section's own read draws in that section's state; Save appears in a section footer once a change is made.
import {
  Band, Button, ConfirmDialog, Drawer, Facts, FileButton, FormFooter, FormSection, ItemList, LeaveGuard, Notice, RealmHelp, Row, SettingGroup, SettingsForm, SettingsPage, Stack, SubSection, SettingSwitch, TextField, formatBinaryBytes, formatBytes, formatDate,
  TextButton, showErrorToast, showToast, useDrawerParam, useWindow, useGo, useLiveRoute, usePathname, useSearchParam, useShellData, useLimitsError, useStrings, type ActionSpec, type SectionActions, type SectionState, type SettingsSection,
} from '@kit';
import { ExportWindow } from './ExportWindow';
import { AddressWay } from './AddressWay';
import { Select } from './Choose';
import { AutoReplyForm, FilterForm, IdentityForm, KeepForm } from './mailbox/MailboxForms';
import { AddRule } from './Forwarding';
import { AddHook } from './Hooks';
import { capture, downloadApi, hostEnv, realmLabel, useRealms, type HeldRow } from '@core';
import { Fragment, useEffect, useRef, useState } from 'react';
import { freshRead, identitySave, invalidate, source, useAllPages, useWrite, type AiFilterSetVars, type AutoReplyVars, type MailboxSetVars, type Write, type WriteResult } from '../data';
import { ONCE_DAYS, armorPublicKey, exportMoving, maskUrlQuery, exportsPoll, keyFileKind, pgpPasteState, mailboxDomainIds, receiveOnly, retentionShortens, rulesForMailbox, trashDaysCap, trashShortens, wkdOffered, wkdRefusalKey, type AiFilter, type AiTest, type AutoReply, type Address, type Destination, type Domain, type FwdRule, type Hook, type Mailbox, type MailExport, type MessageRow, type Paged, type PgpKey } from '../logic';
import { routes } from '../routes';
import strings from '../strings.en.json';
import { manageOff, sendOff } from './access.pure';
import { HeldWrites, StoppedBand, receiveOnlyText, roleAllows, tell, useFreeServerWay, useMailCtx, useRestoreMailbox, when } from './common';
import { SharingBody, SharingHeld, useSharing } from './Sharing';
import { UpgradeButton } from './upgrade';
import lane from './Lanes.module.css';
import parts from './mailbox/Parts.module.css';
import { useWayBackHead } from './PhoneBack';

/** The largest public key file the page reads. */
const KEY_FILE_MAX = 256 * 1024;
/** The most an export download may hold in the page (the byte route's cap); a larger one is fetched with the API or CLI. */
const DOWNLOAD_MAX = 64 * 1024 * 1024;
/** How often a running export is read again. */
const EXPORT_POLL_MS = 5000;

type T = ReturnType<typeof useStrings<typeof strings>>;
/** `shown`: the revision of the mailbox the choice was made on, for one judged against what was shown (a whole list, a
 *  shorter time): a mailbox changed since is then refused, read again and asked about anew, never overwritten. */
type Save = (patch: Record<string, unknown>, shown?: number) => Promise<Outcome>;
type Outcome = WriteResult['outcome'];
type Read<D> = { data?: D | undefined; error: unknown; refetch: () => unknown };
/** What a section's hook decides: its state, actions, notices and body (its id and title are written on the page). */

/** A read's section state: ready once it answered, failed with Try again, else loading. */
function stateOf<D>(q: Read<D>, rows = 4): SectionState {
  if (q.data !== undefined) return { kind: 'ready' };
  if (q.error) return { kind: 'failed', error: q.error, onRetry: () => void q.refetch() };
  return { kind: 'loading', rows };
}

/** A save of a section that may have gone through, and the Check again of its write. */
interface Unanswered { readonly row: HeldRow; readonly check: (row: HeldRow) => Promise<boolean> }
/** What a held save says of itself: its mailbox (`id` or `mb`) and, for a save by field, the fields it sent. */
const heldOf = (row: HeldRow | undefined) => (row?.identity ?? {}) as { readonly id?: string; readonly mb?: string; readonly keys?: readonly string[] };
/** The saves of `write` for one mailbox that may have gone through. */
const unansweredOf = (write: Write<never>, mb: string): Unanswered[] =>
  write.held.filter((row) => (heldOf(row).id ?? heldOf(row).mb) === mb).map((row) => ({ row, check: write.check }));

/** The footer's outcome while a section is unsettled: its button is Check again then, which only reads. */
const UNSETTLED = { kind: 'pending' } as const;

/** A section's fields over what is saved. Only the fields the person changed are held, each with the value it started
 *  from: every other field follows each re-read, and a save sends the changed ones alone, so it never writes back a value
 *  that was changed elsewhere since. Fields stay editable during a save: what is typed meanwhile is an edit of what that
 *  save stores. `readAt`: when `read` was read; undefined where `read` takes in what each save answered, so that nothing is
 *  laid over it (an answer that comes after a newer one would hide that one).
 *  `unanswered`: the section's saves that may have gone through. While there is one the section is unsettled: it sends
 *  nothing and only checks. Once each is proved or no longer tracked, `reread` reads the section again and the edits start
 *  from that answer; only then can it save. */
function useEdits<F extends object>(read: F | undefined, readAt: number | undefined, unanswered: readonly Unanswered[], reread: () => Promise<F | undefined>) {
  type Held = { readonly [K in keyof F]?: { readonly from: F[K]; readonly to: F[K] } };
  const [held, setHeld] = useState<Held>({});
  // What the save now out sent, until it is answered.
  const [going, setGoing] = useState<Partial<F> | null>(null);
  const sending = going !== null;
  // What a save just stored, shown until the next read is in (the one on hand still has the old values).
  const [stored, setStored] = useState<{ at: number; values: Partial<F> } | null>(null);
  const open = unanswered.length > 0;
  const [unsettled, setUnsettled] = useState(open);
  if (open && !unsettled) setUnsettled(true);
  // Something was changed elsewhere under the edits: said over the form until they are saved or dropped.
  const [moved, setMoved] = useState(false);
  // What the save now unanswered sent: read back, it is this page's own change, not one made elsewhere.
  const sent = useRef<Partial<F>>({});
  const edits = useRef(held);
  edits.current = held;
  const at = useRef(readAt);
  at.current = readAt;
  const saved = read && stored && stored.at === readAt ? { ...read, ...stored.values } : read;
  const keys = Object.keys(held) as (keyof F)[];
  const pick = (ks: readonly (keyof F)[], side: 'from' | 'to') => Object.fromEntries(ks.map((k) => [k, held[k]![side]])) as Partial<F>;
  // An edit taken back, or one that is what is saved by now, is no edit. Kept while a save is out or unsettled: the old
  // value typed again over the one that save sent is an edit once it is known to be stored.
  const over = (k: keyof F) => held[k]!.to === held[k]!.from || held[k]!.to === saved?.[k];
  /** Whether `now` has a value under an edit that neither the person nor their own unanswered save put there. */
  const elsewhere = (h: Held, now: F) => (Object.keys(h) as (keyof F)[]).some((k) => now[k] !== h[k]!.from && now[k] !== h[k]!.to && !(k in sent.current && now[k] === sent.current[k]));
  if (saved && !sending && !unsettled) {
    if (keys.some(over)) setHeld(Object.fromEntries(keys.filter((k) => !over(k)).map((k) => [k, held[k]])) as Held);
    else if (!moved && elsewhere(held, saved)) setMoved(true);
  }
  const changed = pick(keys.filter((k) => held[k]!.to !== saved?.[k]), 'to');
  /** Every edit now starts from `values` (the fields it names). */
  const startFrom = (values: Partial<F>) => setHeld((h) => Object.fromEntries((Object.keys(h) as (keyof F)[]).map((k) => [k, k in values ? { from: values[k], to: h[k]!.to } : h[k]])) as Held);
  const settle = async () => {
    const now = await reread();
    // No answer: still unsettled, and Check again reads once more.
    if (!now) return;
    setMoved(elsewhere(edits.current, now));
    sent.current = {};
    startFrom(now);
    setUnsettled(false);
  };
  useEffect(() => {
    if (unsettled && !open) void settle();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once each time the last unanswered save is settled; settle is a new function each render
  }, [unsettled, open]);
  /** Whether the section needs its footer. Unsettled, every field typed in counts: only the read that settles it tells which
   *  differ from what is saved. With no save left to check only that read is missing, and the footer's Check again sends it. */
  const dirty = unsettled ? keys.length > 0 || !open : Object.keys(changed).length > 0;
  if (moved && !dirty && !sending) setMoved(false);
  const out: Partial<F> = going ?? sent.current;
  return {
    saved,
    /** What the fields show: the saved values with the edits over them. */
    shown: saved && { ...saved, ...pick(keys, 'to') },
    /** What the person started from: the saved values, and for an edited field the one it replaced (until the notice
     *  tells them of a change made elsewhere: from there on Save goes over the saved values). */
    base: saved && (moved ? saved : { ...saved, ...pick(keys, 'from') }),
    changed,
    dirty,
    moved: moved && dirty && !unsettled,
    setMoved,
    unsettled,
    /** Check again: reads each unanswered save back, one after the other; with none left, the section itself. */
    check: async () => {
      if (!open) return settle();
      for (const x of unanswered) await x.check(x.row);
    },
    sending,
    /** While a save is out, or its answer was lost: whether an edit is not on its way with it (typed since, the old value
     *  typed back included, or left out of that save). Leaving the page would lose it. */
    late: (sending || unsettled) && keys.some((k) => held[k]!.to !== (k in out ? out[k] : saved?.[k])),
    set: (p: Partial<F>) => {
      if (saved) setHeld((h) => ({ ...h, ...Object.fromEntries((Object.keys(p) as (keyof F)[]).map((k) => [k, { from: h[k] ? h[k].from : saved[k], to: p[k] }])) }) as Held);
    },
    discard: () => setHeld({}),
    startFrom,
    /** Runs a save of `values`, which answers its outcome (null: nothing was sent). The edits stay unless it is done. */
    send: async (values: Partial<F>, run: () => Promise<Outcome | null>) => {
      if (unsettled) return;
      setGoing(values);
      try {
        const outcome = await run();
        if (outcome === 'pending') {
          sent.current = values;
          setUnsettled(true);
        }
        if (outcome !== 'done') return;
        setMoved(false);
        const now = at.current;
        if (now !== undefined) setStored((s) => ({ at: now, values: s?.at === now ? { ...s.values, ...values } : values }));
        startFrom(values);
      } finally {
        setGoing(null);
      }
    },
  };
}

/** Over a section's footer: something was changed elsewhere under the person's edits, which are kept and not saved yet. */
function ChangedElsewhere({ shown }: { shown: boolean }) {
  const t = useStrings(strings);
  return shown ? <Band tone="warn" /* noDetails: a newer version was read, a fact of this form; nothing failed */>{t('box.changed')}</Band> : null;
}

export function MailboxSettings({ id }: { id: string }) {
  const t = useStrings(strings);
  const q = source.useQuery<Mailbox, string>('mailbox', id);
  // The way back is the header's trail (Addresses > this mailbox), as on the Hub's other detail pages.
  // An address keeps its own case in the trail (the row sets words in capitals); "Mailbox" is a word.
  // On the web the way back and a slash: the title right after it is the address itself.
  const crumbs = (title: string, literal = false) => [{ label: t('tab.addresses'), href: '/mail/addresses' }, hostEnv().browserPage === true ? { label: '/', literal: true } : { label: title, literal }];
  const wayBack = useWayBackHead(q.data?.address ? crumbs(q.data.address, true) : crumbs(t('box.untitled')), { name: t('tab.addresses'), href: '/mail/addresses' });
  if (!q.data) {
    // Until the mailbox is read, the page keeps its header and its first section draws the read's state.
    return <SettingsPage className={lane.detail} header={{ title: t('box.untitled'), ...wayBack }} sections={[{ id: 'identity', title: t('box.identity'), content: null, state: stateOf(q, 6) }]} />;
  }
  return <Loaded read={q.data} readAgain={() => void q.refetch()} wayBack={wayBack} />;
}

function Loaded({ read, readAgain, wayBack }: { read: Mailbox; readAgain: () => void; wayBack: ReturnType<typeof useWayBackHead> }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  // A save answers the mailbox as it left it: shown (and its revision sent with the next choice) until a read is as new,
  // so a second choice made right after a first is judged against that first one.
  const [answer, setAnswer] = useState<Mailbox | null>(null);
  // Two saves can be out at once (sharing and another): an answer that arrives late never replaces a newer one.
  const took = (b: Mailbox) => setAnswer((a) => (a && (a.revision ?? 0) > (b.revision ?? 0) ? a : b));
  const m = answer && (answer.revision ?? 0) > (read.revision ?? 0) ? { ...read, ...answer } : read;
  const owner = m.role === 'owner';
  const manage = ctx.canManage && m.state !== 'deleting';
  // Why a setting is read-only here: a paused account or a key without manage first (the shared manageOff), then a
  // mailbox being deleted (only a restore, an export and Stop sharing are taken then), then the person's access to it.
  const restoreOff = manageOff(t, ctx);
  const deleting = m.state === 'deleting';
  const restoreBox = useRestoreMailbox();
  const manageWhy = restoreOff ?? (deleting ? t('box.deleting') : undefined);
  const ownerWhy = manageWhy ?? (owner ? undefined : t('role.owner'));
  // Plus addressing off the plan: an off switch stays off (the API refuses turning it on); one that is on can go off.
  const plusOff = ctx.usage?.items.get('plus_addressing_allowed')?.allowed === false && !m.plus;
  const plusWhy = ownerWhy ?? (plusOff ? t('ent.plus_addressing_allowed.off') : undefined);
  // Name, signature and Empty trash: delete-level members too; everything else on this page: the owner.
  const deleteWhy = manageWhy ?? (roleAllows(m.role, 'delete') ? undefined : t('role.needDelete'));
  const setW = useWrite<MailboxSetVars, Mailbox | null>('mailboxSet');
  const save: Save = async (patch, shown) => {
    const r = await setW.run({ id: m.id, patch, ...(shown === undefined ? {} : { shown }) });
    if (r.outcome === 'done' && r.data) took(r.data);
    // The plan's days, which a shorter choice is told from, can have moved with the mailbox.
    if (r.code === 'MAIL_MAILBOX_CHANGED') { readAgain(); void invalidate(['usage']); }
    tell(t, t('box.saveFailed'), r, () => setW.check());
    return r.outcome;
  };
  // Its saves that may have gone through count whichever of its fields they sent (an earlier build held some apart).
  const identityOpen = unansweredOf(setW, m.id).filter((x) => identitySave(heldOf(x.row).keys));
  const identity = useIdentity(m, deleteWhy, ownerWhy === undefined, save, setW.running, identityOpen);
  const filter = useFilter(t, m.id, owner, manageWhy);
  const reply = useAutoReply(t, m.id, owner, manageWhy);
  const sharing = useSharing(m, took);
  // A held save can be another mailbox's: its band names that one.
  const heldText = (row: HeldRow | undefined): string => {
    const of = heldOf(row).id ?? heldOf(row).mb;
    const other = of === m.id ? undefined : ctx.mailboxes?.find((b) => b.id === of)?.address;
    return other ? t('held.settingOf', { address: other }) : t('held.setting');
  };
  // A choice that names the revision waits for every save that moves it, sharing included.
  const saving = setW.running || sharing.share.running;
  // Sharing in two parts (realms, then the project) when there are realms to show: the project's actions (Manage people,
  // Stop sharing) are on the Project part then, never above the realm boxes.
  const { rows: realmRows } = useRealms();
  const realmsPart = m.realmIds !== undefined && realmRows && realmRows.length > 0 ? realmRows : null;
  const realmsWhy = ctx.realmLimited ? t('tok.realm') : ownerWhy;
  // Exports are the owner's own and need only read access.
  const data = useData(t, m, !owner || !ctx.canRead, ownerWhy, deleteWhy);
  const pgp = usePgp(t, m.id, owner, manageWhy);
  const uses = useMailboxRules(m, owner, pgp.list);
  // The address's line on the web: a webhook or a forwarding rule for it is made here, in the same windows as on their pages.
  const lined = hostEnv().browserPage === true && owner && !deleting;
  const [making, make, closeMaking] = useDrawerParam('new');
  const [at, setAt] = useSearchParam('section');
  const fwdOff = ownerWhy ?? sendOff(t, ctx) ?? (ctx.usage?.items.get('forwarding_allowed')?.allowed === false || ctx.usage?.sending.mode === 'none' ? t('ent.forwarding_allowed.off') : undefined);
  const dests = source.useQuery<Paged<Destination>>('destinations', undefined, { enabled: lined && !ctx.realmLimited });
  // Typed text not saved yet, in any section: one question for the whole page before a way out drops it. Text on its way is
  // not asked about: its save goes on when the page is left and says how it ended, or keeps its band (unsettled). What was
  // typed since that save went out is not on its way, so it is (`late`), also once the save's answer was lost. A mailbox
  // being deleted takes no text any more, so there is none to lose. While an auto-reply is read again before its save, a way
  // out waits: it goes on once the save is out, and is asked about when there is none.
  const unsaved = !deleting && [identity, filter, reply].some((s) => (s.sending || s.unsettled ? s.late : s.dirty));
  const sections: readonly SettingsSection[] = ([
    ...(lined ? [{ id: 'way', title: t('path.title'), content: (
      <AddressWay m={m} filter={filter.f && { ...filter.f, enabledIn: filter.savedIn }} replies={reply.savedOn} hooks={uses.hooks} rules={uses.rules}
        read={uses.unread || uses.state?.kind === 'failed' ? 'failed' : uses.state?.kind === 'ready' ? 'ready' : 'reading'}
        add={{ hook: ownerWhy === undefined ? () => make('hook') : undefined, rule: fwdOff === undefined ? () => make('rule') : undefined }} />
    ) }] : []),
    { id: 'identity', title: t('box.identity'), content: <IdentityBody v={identity} disabled={deleteWhy !== undefined} plusWhy={plusWhy} /> },
    { id: 'filter', hidden: !owner, title: t('aifilter.title'), notices: filter.held && <><HeldWrites write={filter.held} text={heldText(filter.held.held[0])} />{filter.testHeld && <HeldWrites write={filter.testHeld} text={t('held.aiTest')} dismissOnly />}</>, description: t('aifilter.credit'), state: filter.state, actions: filter.actions, content: <FilterBody v={filter} owner={owner} disabled={!manage} /> },
    { id: 'autoreply', hidden: !owner, title: t('ar.title'), note: t('ar.rules'), notices: reply.held && <><HeldWrites write={reply.held} text={heldText(reply.held.held[0])} />{reply.heldOff && <HeldWrites write={reply.heldOff} text={heldText(reply.heldOff.held[0])} />}</>, state: reply.state, content: <AutoReplyBody v={reply} owner={owner} disabled={!manage} /> },
    { id: 'sharing', title: t('share.title'), description: !realmsPart && sharing.explained ? t('share.projectHelp') : undefined, notices: <SharingHeld v={sharing} />, state: sharing.state, actions: realmsPart ? undefined : sharing.actions, content: realmsPart ? (
        // Two parts, each under its own heading: the realms that show the mailbox, then the project it is shared with.
        <div className={parts.alike}>
          {/* What the switches do, or why they are off, over all of them: under the last one it read as that one's help. */}
          <SubSection title={t('box.realms')} info={<RealmHelp />} description={realmsWhy ?? t('box.realmsHelp')}>
            <RealmsField m={m} rows={realmsPart} why={realmsWhy} save={save} busy={saving} />
          </SubSection>
          <SubSection title={t('share.part.project')} description={sharing.explained ? t('share.projectHelp') : undefined} actions={sharing.actions}>
            <SharingBody v={sharing} />
          </SubSection>
        </div>
      ) : <SharingBody v={sharing} /> },
    { id: 'data', title: t('box.data'), notices: <><HeldWrites write={data.held} text={t('held.create')} /><HeldWrites write={data.removeX} text={t('held.setting')} /><HeldWrites write={data.del} text={t('held.remove')} /><HeldWrites write={data.empty} text={t('held.trashEmpty')} dismissOnly /></>, state: data.state, actions: data.actions, content: <DataBody m={m} v={data} disabled={ownerWhy !== undefined} save={save} busy={saving} /> },
    { id: 'pgp', hidden: !owner, title: t('pgp.title'), description: t('pgp.help'), notices: owner && <><HeldWrites write={pgp.add} text={t('held.pgpAdd')} dismissOnly /><HeldWrites write={pgp.setK} text={t('held.setting')} /><HeldWrites write={pgp.removeK} text={t('held.setting')} /></>, state: pgp.state, actions: pgp.actions, content: <PgpBody v={pgp} owner={owner} disabled={manageWhy !== undefined} why={manageWhy} /> },
    { id: 'rules', hidden: !owner, title: t('box.rules'), state: uses.state, content: <RulesBody m={m} v={uses} owner={owner} /> },
  ] satisfies readonly SettingsSection[]).filter((x) => !('hidden' in x && x.hidden));
  // On the web one area at a time, behind its tab: the address stays in the head. What an area still has to say about a save
  // whose answer was lost stands over whichever area is open.
  const tabbed = hostEnv().browserPage === true;
  const open = sections.find((x) => x.id === at) ?? sections[0]!;
  return (
    <>
    <LeaveGuard active={unsaved} saving={reply.reading} />
    <SettingsPage
      className={lane.detail}
      // The section strip closes the header: one line under it, not the header's own as well.
      header={{ title: m.address ?? t('box.untitled'), subtitle: owner ? undefined : t(`role.${m.role}`), ...wayBack, tabsFollow: true }}
      notice={
        <>
          <HeldWrites write={setW} text={heldText(setW.held[0])} overlay="mail-mailboxset-held" />
          <HeldWrites write={restoreBox.write} text={t('held.restore')} overlay="mail-restore-held" />
          <StoppedBand />
          {deleting ? (
            <Band tone="warn" icon="warn" /* noDetails: a state of the mailbox, not a failed request */
              actions={owner && m.restorable ? <Button size="sm" icon="reload" busy={restoreBox.write.running} isDisabled={restoreOff !== undefined} disabledReason={restoreOff} onPress={() => void restoreBox.restore(m.id)}>{t('addr.restore')}</Button> : undefined}>
              {/* Only the owner may restore it: to anybody else, neither the button nor its last moment. */}
              {t('box.deleting')}{!owner ? null : m.restorable ? m.restoreUntil ? ` ${t('box.restoreUntil', { when: when(m.restoreUntil) })}` : null : ` ${t('addr.restoreGone')}`}
            </Band>
          ) : null}
          {owner ? null : <Band tone="neutral" icon="info">{t('box.ownerOnly')}</Band>}
          {tabbed && sections.map((x) => x !== open && x.notices ? <Fragment key={x.id}>{x.notices}</Fragment> : null)}
        </>
      }
      {...(tabbed ? { views: { label: t('box.sections'), items: sections.map(({ id, title }) => ({ id, label: title })), value: open.id, onChange: setAt } } : {})}
      nav="strip"
      // Behind tabs the parameter names the open one: nothing to scroll to.
      sectionParam={tabbed ? 'part' : 'section'}
      sections={tabbed ? [open] : sections}
    />
    {lined && making === 'hook' && ownerWhy === undefined ? <AddHook mailbox={m.id} onClose={closeMaking} /> : null}
    {lined && making === 'rule' && fwdOff === undefined ? <AddRule mailbox={m.id} destinations={(dests.data?.items ?? []).filter((d) => d.state === 'confirmed')} waiting={dests.data === undefined && !dests.error} onClose={closeMaking} /> : null}
    </>
  );
}

function IdentityBody({ v, disabled, plusWhy }: { v: ReturnType<typeof useIdentity>; disabled: boolean; plusWhy: string | undefined }) {
  const t = useStrings(strings);
  return (
    <>
      <IdentityForm name={v.name} sig={v.sig} plus={v.plus} setName={v.setName} setSig={v.setSig} setPlus={v.setPlus} disabled={disabled} plusWhy={plusWhy} />
      <ChangedElsewhere shown={!disabled && v.moved} />
      {/* Only Identity's own change shows it: realm and retention saves share the busy flag, never this footer. */}
      {!disabled && v.dirty ? (
        <FormFooter /* noDetails: a refused save is told by tell() as an error toast with its details */ dirty={v.dirty} busy={v.busy} outcome={v.unsettled ? UNSETTLED : undefined} onCheck={v.check} toastOnLeave={false} onSubmit={v.submit} onDiscard={v.discard} submitLabel={t('box.save')} />
      ) : null}
    </>
  );
}

/** Which realms show this mailbox: each switch saves on its own, and switches wait while a save of this mailbox runs (a
 *  second toggle would be refused as busy). Switching off the last one asks first: a mailbox in no realm shows only to
 *  sessions of the whole account (the API's own default), so it needs the person's yes before it is saved. */
function RealmsField({ m, rows, why, save, busy }: { m: Mailbox; rows: readonly { id: string }[]; why: string | undefined; save: Save; busy: boolean }) {
  const t = useStrings(strings);
  // The question about no realm keeps the revision it was asked on.
  const [asked, setAsked] = useState<{ revision: Mailbox['revision'] }>();
  const revision = asked ? asked.revision : m.revision;
  const [askNone, setAskNone] = useWindow(`mail-no-realms-${revision ?? 'current'}`);
  const closeNone = () => { setAskNone(false); setAsked(undefined); };
  // Back closes the question without closeNone: its revision goes with it, or the next one would be asked under the old name.
  // Forward and a reload open it again by its address: it keeps the revision it came back on, as when it was asked.
  useEffect(() => {
    setAsked((was) => (askNone ? was ?? { revision: m.revision } : undefined));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the question opens or closes, never on a new revision
  }, [askNone]);
  const name = (id: string): string => {
    const n = realmLabel(id);
    return n.kind === 'alias' || n.kind === 'short' ? n.text : id;
  };
  const ids = [...(m.realmIds ?? [])];
  const allIds = [...rows.map((r) => r.id), ...ids.filter((id) => !rows.some((r) => r.id === id))];
  const toggle = (id: string, on: boolean) => {
    const next = on ? [...ids, id] : ids.filter((x) => x !== id);
    // The whole list goes, so it is saved only over the list it was made from.
    if (next.length > 0) void save({ realm_ids: next }, m.revision);
    else { setAsked({ revision: m.revision }); setAskNone(true); }
  };
  return (
    <>
      <SettingsForm>
        <SettingGroup variant="field" label={t('box.realms')}>
          {allIds.map((id) => (
            <SettingSwitch key={id} label={name(id)} isSelected={ids.includes(id)} isDisabled={why !== undefined || busy} onChange={(on) => toggle(id, on)} />
          ))}
        </SettingGroup>
      </SettingsForm>
      <ConfirmDialog sign="mail" overlayId="mail-mailboxsettings-realms-none" isOpen={askNone && ids.length === 1 && why === undefined && !busy} onOpenChange={(o) => { if (!o) closeNone(); }}
        title={t('box.realmsNoneTitle')} body={t('box.realmsNoneBody')} confirmLabel={t('box.realmsNoneGo')}
        onConfirm={() => { if (askNone && ids.length === 1 && why === undefined && !busy) { closeNone(); void save({ realm_ids: [] }, revision); } }} />
    </>
  );
}

interface Identity { readonly name: string; readonly sig: string; readonly plus: boolean }

const identityOf = (m: Mailbox): Identity => ({ name: m.displayName ?? '', sig: m.signature ?? '', plus: m.plus });

function useIdentity(m: Mailbox, why: string | undefined, owner: boolean, save: Save, busy: boolean, unanswered: readonly Unanswered[]) {
  const saved = identityOf(m);
  // A save answers the whole mailbox, and `m` is the newest of those answers and the read.
  const form = useEdits<Identity>(saved, undefined, unanswered, async () => {
    const now = await freshRead<Mailbox>('mailbox', m.id);
    return now && identityOf(now);
  });
  // Plus addressing is saved with the rest of the card (one Save for it all), and only the owner can change it.
  const { plus: plusTo, ...texts } = form.changed;
  const changed: Partial<Identity> = owner && plusTo !== undefined ? { ...texts, plus: plusTo } : texts;
  const { name, sig, plus } = form.shown ?? saved;
  return {
    dirty: why === undefined && (form.unsettled ? form.dirty : Object.keys(changed).length > 0),
    unsettled: form.unsettled,
    check: form.check,
    moved: form.moved,
    busy: busy || form.sending,
    sending: form.sending,
    late: form.late,
    submit: () => void form.send(changed, () => save({
      ...(changed.name === undefined ? {} : { display_name: changed.name || null }),
      ...(changed.sig === undefined ? {} : { signature_text: changed.sig || null }),
      ...(changed.plus === undefined ? {} : { plus_addressing: changed.plus }),
    })),
    discard: form.discard,
    name,
    setName: (x: string) => form.set({ name: x }),
    sig,
    setSig: (x: string) => form.set({ sig: x }),
    plus,
    setPlus: (on: boolean) => form.set({ plus: on }),
  };
}

function useFilter(t: T, mb: string, owner: boolean, off: string | undefined) {
  const ctx = useMailCtx();
  const q = source.useQuery<AiFilter, string>('aiFilter', mb, { enabled: owner });
  const setW = useWrite<AiFilterSetVars>('aiFilterSet');
  const testW = useWrite<{ mb: string; mid: string }, AiTest | null>('aiFilterTest');
  // The newest email of the inbox is what a test runs on.
  const newest = source.useQuery<Paged<MessageRow>, { mailbox?: string; folder: string }>('messages', { mailbox: mb, folder: 'inbox' }, { enabled: owner });
  const sample = newest.data?.items[0];
  // No email to test on: still reading, the read failed, or the inbox is empty (only then "no email yet").
  const noSample = newest.data === undefined && newest.error ? t('aifilter.testReadFailed') : newest.data === undefined ? t('aifilter.testLoading') : t('aifilter.testNoMail');
  const [tested, setTested] = useState<(AiTest & { subject: string }) | null>(null);
  // An edit that was undone is none: nothing to save, and Test runs what is shown.
  const { saved, shown: f, changed, dirty, ...form } = useEdits<AiFilter>(q.data, q.dataUpdatedAt, unansweredOf(setW, mb), () => freshRead<AiFilter>('aiFilter', mb));
  // Turning it on needs the plan's AI filter; the outgoing side also needs a key that may send.
  const planOff = ctx.usage?.items.get('ai_filter_allowed')?.allowed === false;
  // Where the AI filter can't run yet it can't be turned on or tested; a filter already on stays editable and can go off.
  const unavailable = q.data?.available === false;
  const turnsOn = !!f && !!saved && ((f.enabledIn && !saved.enabledIn) || (f.enabledOut && !saved.enabledOut));
  // The outgoing filter judges what is sent: turning it on or off, or changing its model or rules while it stays on,
  // needs a key that may send (as the API). The incoming settings never do.
  const judgesSends = changed.enabledOut !== undefined || (f?.enabledOut === true && (changed.model !== undefined || changed.rulesOut !== undefined));
  const why = off ?? (turnsOn && unavailable ? t('aifilter.unavailable') : turnsOn && planOff ? t('ent.ai_filter_allowed.off') : judgesSends ? sendOff(t, ctx) : undefined);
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
    set: form.set,
    dirty,
    unsettled: form.unsettled,
    check: form.check,
    moved: form.moved,
    busy: form.sending,
    sending: form.sending,
    late: form.late,
    why,
    submit: () => form.send(changed, async () => {
      const r = await setW.run({ mb, patch: changed });
      tell(t, t('box.saveFailed'), r, () => setW.check());
      return r.outcome;
    }),
    discard: form.discard,
    planOff,
    unavailable,
    // The sides saved on: only those stay switchable where the filter can't be turned on.
    savedIn: saved?.enabledIn === true,
    savedOut: saved?.enabledOut === true,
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
            // It runs the saved filter: unsaved edits (a model just picked, rules just typed) are saved first, and a save
            // that is out or may have gone through is waited for (which filter would run is not known before).
            disabledReason: off ?? (unavailable ? t('aifilter.unavailable') : planOff ? t('ent.ai_filter_allowed.off') : form.unsettled ? t('held.setting') : dirty || form.sending ? t('aifilter.saveFirst') : !sample ? noSample : undefined),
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
  return (
    <>
      {v.unavailable ? <Notice level="calm">{t('aifilter.unavailable')}</Notice> : v.planOff ? <Stack gap={1}><Notice level="calm">{t('ent.ai_filter_allowed.off')}</Notice><Row><UpgradeButton /></Row></Stack> : null}
      <FilterForm f={f} set={v.set} disabled={disabled}
        inOff={(v.planOff && !f.enabledIn) || (v.unavailable && !v.savedIn)}
        outOff={(!f.enabledOut && (v.planOff || !v.canSend)) || (v.unavailable && !v.savedOut)}
        outHelp={!f.enabledOut ? sendOff(t, ctx) ?? t('aifilter.outHelp') : t('aifilter.rulesOutHelp')} />
      <ChangedElsewhere shown={v.moved} />
      {v.dirty || v.busy ? (
        <FormFooter /* noDetails: a refused save is told by tell() as an error toast with its details */ dirty={v.dirty} busy={v.busy} outcome={v.unsettled ? UNSETTLED : undefined} onCheck={v.check} toastOnLeave={false} submitDisabled={v.why !== undefined} reason={v.why} explain onSubmit={() => void v.submit()} onDiscard={v.discard} submitLabel={t('box.save')} />
      ) : null}
      {v.tested && <Facts items={[{ label: t('aifilter.testedOn'), value: v.tested.subject }, { label: t('aifilter.testVerdict'), value: t(`aifilter.verdict.${v.tested.verdict}`) }, ...(v.tested.reason ? [{ label: t('aifilter.testReason'), value: v.tested.reason }] : [])]} layout="spec" />}
    </>
  );
}

/** The auto-reply settings a save sends, compared one by one to tell whether they were changed elsewhere. */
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
  const { saved, shown: a, base, changed, dirty, ...form } = useEdits<AutoReply>(q.data, q.dataUpdatedAt, [...unansweredOf(setW, mb), ...unansweredOf(offW, mb)], () => freshRead<AutoReply>('autoReply', mb));
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  // The read right before a save is out: nothing is on its way yet.
  const [reading, setReading] = useState(false);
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
  // How often the same sender hears it: missing or outside its limits, the save waits (never sent, never changed by itself).
  const onceNeed = useLimitsError({ value: a?.onceDays ?? ONCE_DAYS.min, ...ONCE_DAYS, needed: true });
  // Words the API would refuse as too long: turning off then runs the plain off call (always taken) instead.
  const fits = !!a && a.subject.length <= AUTO_REPLY_SUBJECT_MAX && a.body.length <= AUTO_REPLY_BODY_MAX;
  // What is saved decides whether there is anything to set up: an auto-reply that is on can always be turned off and
  // saved, whatever the plan, even once the form's switch shows it off.
  const savedOn = saved?.enabled === true;
  const turningOff = !!a && !a.enabled && savedOn;
  // Words or dates changed beside the switch: turning off keeps them, never drops them with the switch.
  const edited = Object.keys(changed).some((k) => k !== 'enabled');
  // Off with edits is saved in one PUT (off, with the new words) when that save is allowed; else the off call runs and
  // the edits stay on screen to save later.
  const offWithEdits = turningOff && edited && noSendWhy === undefined && words && !badRange && onceNeed === undefined && fits;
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
              : onceNeed;
  const plainOff = turningOff && !offWithEdits;
  const saveIt = () => form.send(plainOff ? { enabled: false } : changed, async () => {
    if (!base) return null;
    // Off is its own call: always allowed, whatever the plan or sending mode. It changes the switch alone.
    if (plainOff) {
      const off = await offW.run(mb);
      tell(t, t('box.saveFailed'), off, () => offW.check());
      return off.outcome;
    }
    // Any other save replaces the whole auto-reply, and the API takes it whatever was saved meanwhile: it is read again
    // right before, and one changed elsewhere since is shown first, with the edits kept over it, never overwritten unseen.
    // Without that answer (the read failed, or this screen was left while it was out) nothing is sent.
    setReading(true);
    const now = await freshRead<AutoReply>('autoReply', mb);
    setReading(false);
    if (!now || !live.current) {
      tell(t, t('box.saveFailed'), { outcome: 'not_sent' });
      return null;
    }
    const elsewhere = AUTO_REPLY_FIELDS.some((k) => now[k] !== base[k]);
    form.startFrom(now);
    form.setMoved(elsewhere);
    if (elsewhere) return null;
    const next = { ...now, ...changed };
    const r = await setW.run({ mb, enabled: next.enabled, subject: next.subject, body: next.body, startsAt: next.startsAt, endsAt: next.endsAt, onceDays: next.onceDays });
    tell(t, t('box.saveFailed'), r, () => setW.check());
    return r.outcome;
  });
  return {
    a,
    set: form.set,
    dirty,
    unsettled: form.unsettled,
    check: form.check,
    moved: form.moved,
    busy: form.sending,
    sending: form.sending,
    late: reading || form.late,
    reading,
    why,
    submit: () => void saveIt(),
    discard: form.discard,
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
  if (!v.allowed && !v.savedOn) return <Stack gap={1}><Notice level="calm">{t('ent.auto_reply_allowed.off')}</Notice><Row><UpgradeButton /></Row></Stack>;
  const badRange = a.startsAt !== null && a.endsAt !== null && a.endsAt <= a.startsAt;
  // The same reason the save gives (the plan, a paused account or key, receive only, sending not full).
  const onWhy = v.onWhy;
  // Off with nothing written: the switch alone. The form opens with it, and stays while it holds something. A switch that
  // cannot be turned on yet opens nothing, so there the form stands: it can be written and saved for later.
  const open = a.enabled || (!disabled && onWhy !== undefined) || v.savedOn || v.dirty || a.subject !== '' || a.body !== '' || a.startsAt !== null || a.endsAt !== null;
  return (
    <>
      <AutoReplyForm a={a} set={v.set} disabled={disabled} open={open} badRange={badRange}
        onOff={!a.enabled && onWhy !== undefined} onHelp={(!a.enabled && onWhy) || t(open ? 'ar.onHelp' : 'ar.offHelp')} />
      <ChangedElsewhere shown={v.moved} />
      {v.dirty || v.busy ? (
        <FormFooter /* noDetails: a refused save is told by tell() as an error toast with its details */ dirty={v.dirty} busy={v.busy} outcome={v.unsettled ? UNSETTLED : undefined} onCheck={v.check} toastOnLeave={false} submitDisabled={v.why !== undefined} reason={v.why} explain onSubmit={v.submit} onDiscard={v.discard} submitLabel={t('box.save')} />
      ) : null}
    </>
  );
}

function useData(t: T, m: Mailbox, exportOff: boolean, off: string | undefined, trashOff: string | undefined) {
  const [poll, setPoll] = useState(false);
  const exports = source.useQuery<Paged<MailExport>, string>('exports', m.id, { enabled: !exportOff, refetchInterval: poll ? EXPORT_POLL_MS : false });
  const moving = exportsPoll(exports.data?.items);
  if (moving !== poll) setPoll(moving);
  const start = useWrite<{ mb: string; folder?: string; since?: number; before?: number }>('exportStart');
  const [exporting, setExporting] = useWindow('mail-export');
  const removeX = useWrite<{ id: string; mb: string }>('exportRemove');
  const [emptying, setEmptying] = useWindow('mail-empty-trash');
  const [deleting, setDeleting] = useWindow('mail-delete-mailbox');
  const empty = useWrite<string>('trashEmpty');
  const del = useWrite<{ id: string }>('mailboxRemove');
  // Exporting changes nothing: a member is told whose it is to export, a key that can't read email says that.
  const xOff = exportOff ? t(m.role !== 'owner' ? 'export.ownerOnly' : 'tok.read') : moving ? t('export.running') : undefined;
  // Export stays in the header; destructive Empty trash and Delete live in the frameless ⋯ menu.
  const actions: SectionActions = {
    secondary: [
      { id: 'export', label: t('export.start'), icon: 'download', busy: start.running, onPress: () => setExporting(true), disabledReason: xOff },
    ],
    menu: [
      { id: 'trash-empty', label: t('trash.empty'), icon: 'trash', opens: true, onAction: () => setEmptying(true), isDisabled: trashOff !== undefined, disabledReason: trashOff },
      { id: 'delete', label: t('addr.delete'), icon: 'trash', tone: 'danger', opens: true, onAction: () => setDeleting(true), isDisabled: off !== undefined, disabledReason: off },
    ],
  };
  return {
    exports: exports.data?.items ?? [],
    emptying: emptying && trashOff === undefined,
    setEmptying,
    deleting: deleting && off === undefined,
    setDeleting,
    held: start,
    exporting,
    setExporting,
    xOff,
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
  const here = usePathname();
  const live = useLiveRoute();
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
  // Whether a choice is shorter is judged against the mailbox shown, so each is saved only over that one (its revision,
  // kept with the question): changed elsewhere since, "longer" could shorten it without asking.
  const [question, openQuestion, dismissQuestion] = useDrawerParam('win');
  const [asked, setAsked] = useState<{ name: string; revision: Mailbox['revision'] }>();
  const ask = (name: string) => { setAsked({ name, revision: m.revision }); openQuestion(name); };
  const closeQuestion = () => { dismissQuestion(); setAsked(undefined); };
  const questionRevision = asked && asked.name === question ? asked.revision : m.revision;
  // A shorter "Keep email for" deletes older mail for good: it asks first too (a longer one, or No limit, saves at once).
  const shown = m.revision;
  const retNow = m.retentionDays === undefined ? null : m.retentionDays;
  const trashChoices = [7, 14, 30, 60, 90, ...(trashCap !== null ? [trashCap] : []), ...(trashNow !== null ? [trashNow] : [])]
    .filter((d, i, all) => all.indexOf(d) === i && (trashCap === null || d <= trashCap || d === trashNow))
    .sort((a, b) => a - b);
  const retentionQuestion = (days: number) => `mail-keep-${days}-${questionRevision ?? 'current'}`;
  const trashQuestion = (days: number) => `mail-trash-${days}-${questionRevision ?? 'current'}`;
  const shorter = disabled || busy ? undefined : trashChoices.find((n) => question === trashQuestion(n) && trashShortens(trashNow, n));
  const keepLess = disabled || busy ? undefined : choices.map(Number).find((n) => Number.isFinite(n) && question === retentionQuestion(n) && retentionShortens(retNow, n));
  const download = async (x: MailExport) => {
    // A file is saved by the browser: the terminal says where to get it instead of failing quietly.
    if (hostEnv().browserPage !== true) {
      showToast({ id: 'mail-export-browser', tone: 'info', title: t('export.downloadCli') /* noDetails: a terminal has no file saving; nothing failed */ });
      return;
    }
    const from = capture();
    try {
      const f = await downloadApi(routes.exportDownload, { params: { id: x.id } });
      const r = await f.save(`${m.address ?? 'mailbox'}.mbox`);
      // A save the host refuses (too large, no files here) answers instead of throwing.
      if ('refused' in r) showToast({ id: 'mail-export-refused', tone: 'warn', title: t('export.downloadFailed'), ...(r.refused === 'TOO_LARGE' ? { body: t('export.tooLarge') } : {}) /* noDetails: the save step refused locally; its code picks the words */ });
    } catch (e) {
      showErrorToast(t('export.downloadFailed'), e, { retry: { from, label: t('list.moreAgain'), onAction: () => void download(x) }, change: false });
    }
  };
  // Removing or cancelling an export needs the manage permission, like the page's other changes.
  const rmWhy = manageOff(t, ctx);
  const rmOff = rmWhy === undefined ? {} : { disabledReason: rmWhy };
  const remove = async (x: MailExport) => void tell(t, t('export.failed'), await v.removeX.run({ id: x.id, mb: m.id }), () => v.removeX.check());
  return (
    <>
      {v.exporting && !v.exportOff && <ExportWindow m={m} start={v.held} off={v.xOff} onClose={() => v.setExporting(false)} />}
      {pct === null ? (
        <Facts items={[{ label: t('usage.card.storage'), value: m.storageUsed != null ? formatBinaryBytes(m.storageUsed) : m.storageMax > 0 ? t('usage.unknownOf', { max: formatBinaryBytes(m.storageMax) }) : t('usage.unknown') }]} layout="spec" columns={1} />
      ) : (
        <Facts items={[{ label: t('usage.card.storage'), value: t('usage.of', { used: formatBinaryBytes(m.storageUsed ?? 0), max: formatBinaryBytes(m.storageMax) }), meter: { value: pct, label: t('usage.line', { what: t('usage.card.storage'), amount: t('usage.of', { used: formatBinaryBytes(m.storageUsed ?? 0), max: formatBinaryBytes(m.storageMax) }) }) } }]} layout="spec" columns={1} />
      )}
      {/* Each choice saves at once: both wait while a save of this mailbox runs. */}
      <KeepForm disabled={disabled || busy} keepHelp={capDays !== null ? t('box.retentionCap', { count: capDays }) : undefined}
        keep={{
          value: ret,
          options: [...(ret === 'default' ? [{ value: 'default', label: t('box.retentionDefault') }] : []), ...choices.map((d) => ({ value: d, label: d === 'none' ? t('box.noLimit') : t('addr.days', { count: Number(d) }) }))],
          onChange: (x) => { if (x === 'default') return; if (x === 'none') { void save({ retention_days: 'none' }, shown); return; } const n = Number(x); if (retentionShortens(retNow, n)) ask(retentionQuestion(n)); else void save({ retention_days: n }, shown); },
        }}
        trash={{
          value: trashNow === null ? 'default' : String(trashNow),
          options: [...(trashNow === null ? [{ value: 'default', label: t('box.retentionDefault') }] : []), ...trashChoices.map((d) => ({ value: String(d), label: t('addr.days', { count: d }) }))],
          onChange: (x) => { if (x === 'default') return; const n = Number(x); if (trashShortens(trashNow, n)) ask(trashQuestion(n)); else void save({ trash_days: n }, shown); },
        }} />
      <ConfirmDialog sign="mail" overlayId="mail-mailboxsettings-confirm-3" tone="danger" isOpen={shorter !== undefined} onOpenChange={(o) => { if (!o) closeQuestion(); }}
        title={t('box.trashLowerTitle', { days: t('addr.days', { count: shorter ?? 0 }) })} body={t('box.trashLowerBody', { days: t('addr.days', { count: shorter ?? 0 }) })} confirmLabel={t('box.trashLowerConfirm')}
        onConfirm={() => { const n = shorter; closeQuestion(); if (n !== undefined) void save({ trash_days: n }, questionRevision); }} />
      <ConfirmDialog sign="mail" overlayId="mail-mailboxsettings-confirm-4" tone="danger" isOpen={keepLess !== undefined} onOpenChange={(o) => { if (!o) closeQuestion(); }}
        title={t('box.retentionLowerTitle', { days: t('addr.days', { count: keepLess ?? 0 }) })} body={t('box.retentionLowerBody', { days: t('addr.days', { count: keepLess ?? 0 }) })} confirmLabel={t('box.trashLowerConfirm')}
        onConfirm={() => { const n = keepLess; closeQuestion(); if (n !== undefined) void save({ retention_days: n }, questionRevision); }} />
      {!v.exportOff && v.exports.length > 0 && (
        <SubSection title={t('export.listLabel')} state={{ kind: 'ready' }}>
          <ItemList
            label={t('export.listLabel')}
            items={v.exports.map((x) => ({
              id: x.id,
              title: x.createdAt ? t('export.item', { date: when(x.createdAt) }) : t('export.start'),
              status: { tone: x.state === 'ready' ? 'ok' : x.state === 'failed' ? 'warn' : 'neutral', label: t(`export.state.${x.state}`) },
              meta: x.state === 'ready' && x.size !== null && x.expiresAt ? [formatBytes(x.size), t('export.until', { date: formatDate(x.expiresAt) })] : x.state === 'ready' && x.size !== null ? [formatBytes(x.size)] : undefined,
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
      <ConfirmDialog sign="mail" overlayId="mail-mailboxsettings-confirm-1" tone="danger" isOpen={v.emptying} onOpenChange={v.setEmptying} title={t('trash.emptyTitle')} body={t('trash.emptyBody')} confirmLabel={t('trash.empty')}
        onConfirm={() => {
          v.setEmptying(false);
          void empty.run(m.id).then((r) => {
            if (tell(t, t('trash.failed'), r, () => empty.check())) showToast({ id: 'mail-trash-emptied', tone: 'ok', title: t('trash.emptied') /* noDetails: the trash was emptied; nothing failed */ });
          });
        }} />
      <ConfirmDialog sign="mail" overlayId="mail-mailboxsettings-confirm-2" tone="danger" isOpen={v.deleting} onOpenChange={v.setDeleting} title={t('addr.deleteTitle', { address: m.address ?? t('box.untitled') })} body={t('addr.deleteFull')} confirmLabel={t('addr.delete')}
        onConfirm={() => {
          v.setDeleting(false);
          void del.run({ id: m.id }).then((r) => {
            // `gone` asks nothing about typed text, so it moves the person only while this mailbox's page is still the one
            // shown: an answer that comes after they went on to another page leaves that page, and its text, alone.
            if (tell(t, t('addr.deleteFailed'), r, () => del.check()) && live() === here) go('/mail/addresses', { gone: true });
          });
        }} />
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
  const [keyWindow, openKey, closeKey] = useDrawerParam('win');
  const adding = owner && keyWindow === 'mail-add-key';
  const setAdding = (open: boolean) => {
    if (open) openKey('mail-add-key');
    else closeKey();
  };
  useEffect(() => {
    if (!adding) setArmored('');
  }, [adding]);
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
    <Drawer sign="lock" {...(v.add.running ? {} : { guardParams: ['win', 'section'] })} resizeKey="mail-pgp-add" overlayId="mail-pgp-add" size="sm" height="fit" isOpen onOpenChange={(o) => { if (!o) { v.setArmored(''); v.setAdding(false); } }}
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
  const keyLines = (address: string | undefined, uids: readonly string[]): readonly [string, string] | readonly [string] | undefined => {
    const names = uids.join(', ');
    if (!address) return names ? [names] : undefined;
    const line = t('pgp.forLine', { address });
    return names ? [line, names] : [line];
  };
  // Removing a key asks first: people who find it stop being able to send encrypted email to it.
  const [keyId, askRemove, closeRemove] = useDrawerParam('remove');
  const removing = disabled || v.adding ? null : v.keys.find((key) => key.id === keyId) ?? null;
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
            // The address and the names on the key read as plain lines under the fingerprint (no box beside the ⋯). Until
            // the addresses are read there is no address line: "For" with nothing after it says nothing.
            meta: keyLines(v.list.find((a) => a.id === k.addressId)?.address, k.uids),
            actions: {
              menu: [
                // The kit copies and confirms in the menu itself.
                { id: 'copy', label: t('pgp.copy'), icon: 'copy', copy: k.fingerprint.toUpperCase(), onAction: () => undefined },
                ...(wkdOffered(k.wkd, v.list.find((a) => a.id === k.addressId)?.domain) ? [{ id: 'wkd', label: t('pgp.wkd'), checked: k.wkd, isDisabled: disabled, disabledReason: why, onAction: async () => void publish(k) }] : []),
                { id: 'remove', label: t('pgp.remove'), tone: 'danger', opens: true, isDisabled: disabled, disabledReason: why, onAction: () => askRemove(k.id) },
              ],
            },
          }))}
        />
      )}
      {v.adding ? <AddKey v={v} disabled={disabled} /> : null}
      <ConfirmDialog sign="lock" overlayId="mail-mailboxsettings-confirm-5" tone="danger" isOpen={removing !== null} onOpenChange={(o) => { if (!o) closeRemove(); }}
        title={t('pgp.removeTitle')} body={t('pgp.removeBody')} confirmLabel={t('pgp.remove')}
        onConfirm={() => { const k = removing; closeRemove(); if (k) void removeK.run({ id: k.id, mb: v.mb }).then((r) => tell(t, t('pgp.failed'), r, () => removeK.check())); }} />
    </>
  );
}
