// "Only people or keys I pick", in the Permissions tab's access part (AccessDrawer.tsx), drawn inside that choice's
// card: the Hub's own entries (a person who signs in with a name and password, or a key link), adding and removing one,
// and finishing a change that stopped partway.
//
// Each change is a list of steps (access.picked.ts), sent one at a time with If-Match on the version the previous
// answer (or a fresh read after it: the API's step answers may carry no version) gave, under the lock every access
// change of the computer shares ('computer.access'). A lost answer stops the run and core holds that step: the
// section's band offers Check again, which runs that step's own read-back and frees it only on a proof
// (stepVerdict); a held step is never sent again unproved. A done answer no read has shown yet (unread) blocks
// every send until a read newer than that step's version arrives. Once free, Finish adding sends only what a fresh
// read shows missing.
//
// A password or key is made here, kept only in this component's state, sent only with its own group step and shown
// once (SecretField). It is never in a step, a held change, the query cache, a log or an Agent snapshot; leaving
// the tab drops it.
//
// The add form and the shown-once secret live in one small drawer: nothing behind it can be pressed, it cannot be
// closed (or left by Back) while steps are still to send, and a close that would drop a started form or a secret not
// yet taken asks first.
import { useWindowRequest } from './DetailView.windows';
import { type ActionSpec, Band, Button, Checkbox, CheckboxGroup, ChoiceCards, InlineActions, ConfirmDialog, CopyField, Drawer, FormSection, ItemList, type MenuAction, SecretField, Stack, SubSection, TextField, byLocale, useDrawer, useStrings } from '@kit';
import { programName } from '@core';
import { QuietNote } from './TabA';
import { useMounted } from './AccessPeople.pure';
export { useStepHold, useMounted } from './AccessPeople.pure';
import { type ReactNode, useEffect, useState } from 'react';
import { refreshAccess, useAccessSteps } from '../data';
import { ACCESS_PROGRAMS, type AccessProgram, hasPage, maskUrl, PROGRAMS, type ProgramLink, SLUG, withoutKit } from '../logic';
import pageStrings from '../strings.en.json';
import type { Computer } from '../types';
import { programUrl } from '../urls';
import { type AccessMode, type AccessRules, shownRange, sitesIn } from './access.logic';
import { addrGoing, addSteps, type Entry, type EntryKind, entryGroup, finishSteps, KEY_PREFIX, keyLink, makeSecret, personName, remainingSteps, removeSteps, type RunEnd, runSteps, type Step, stepKey } from './access.picked';
import strings from './AccessDrawer.strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
const listed = byLocale((locale) => new Intl.ListFormat(locale, { type: 'conjunction' }));

const PASSWORD_LENGTH = 20;
const KEY_LENGTH = 32;
const SALT_LENGTH = 16;

interface Draft {
  kind: EntryKind;
  name: string;
  picked: AccessProgram[];
  /** Every program, ones added later too ('*'): allowed or not, never ports or numbers. Logs stay their own tick. */
  all: boolean;
  logs: boolean;
}

/** A made secret and what it is for, held only here until the person presses Done (or the drawer closes). */
interface Made {
  kind: EntryKind;
  group: string;
  secret: string;
  salt: string;
  /** The programs a key link is given for: only those with a page (an Agent rule gives no link). */
  links: ProgramLink[];
}

/** `read` re-reads the computer's rules now (null when that read fails): a run goes on after a done answer only on
 *  a document newer than the step's version that shows it. */
/** `readOnly`: why nothing may be changed here (an expired computer): the entries show, every action is off with it. */
/** `onSecret`: told while the shown-once secret's drawer is open; `heldBand`: the held step's band (Check again, Stop
 *  tracking), drawn inside that drawer while it is open so it stays in reach with the secret still on screen. */
export function AccessPeople({ c, rules, mode, held, read, onBusy, onSecret, heldBand, openSites, readOnly }: { /** The ports the rules leave open to everyone, in words: adding somebody closes none of them. */ openSites: string | null; c: Computer; rules: AccessRules; mode: AccessMode; held: boolean; read: () => Promise<AccessRules | null>; onBusy: (waiting: boolean, sending: boolean) => void; onSecret?: (open: boolean) => void; heldBand?: ReactNode; readOnly?: string }) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const m = useAccessSteps();
  const entries: Entry[] = mode.kind === 'people' ? mode.entries : [];
  const [draft, setDraft] = useState<Draft | null>(null);
  const [asking, setAsking] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<Entry | null>(null);
  const [finishing, setFinishing] = useState(false);
  // The version of the rules the open question (add, remove or finish) was asked over.
  const [askedAt, setAskedAt] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [end, setEnd] = useState<RunEnd | null>(null);
  // The steps of the last add, kept so Finish adding can send what a fresh read shows missing (names only).
  const [plan, setPlan] = useState<Step[] | null>(null);
  const [made, setMade] = useState<Made | null>(null);
  // A run never goes on sending after the tab is left (the component unmounts): its next step is not sent.
  const alive = useMounted();
  // An unfinished form, a confirm, a send or a secret not yet taken: the access part's other controls wait.
  useEffect(() => onBusy(busy || made !== null || draft !== null || asking !== null, busy), [busy, made, draft, asking, onBusy]);
  const secretOpen = made !== null;
  useEffect(() => onSecret?.(secretOpen), [secretOpen, onSecret]);

  async function go(steps: Step[], secret?: Made) {
    setBusy(true);
    setEnd(null);
    const r = await runSteps(steps, rules, async (step, from) => {
      if (!alive.current) return { outcome: 'not_sent', code: 'CLOSED' };
      const withSecret = step.op === 'group' && secret && secret.group === step.group ? { secret: secret.secret, salt: secret.salt } : {};
      const a = await m[stepKey(step)].mutateAsync({ id: c.id, from, step, ...withSecret });
      return { outcome: a.outcome, data: a.data ?? null, ...(a.code ? { code: a.code } : {}), ...(a.status ? { status: a.status } : {}), ...(a.retryAfter ? { retryAfter: a.retryAfter } : {}), ...(a.traceId ? { traceId: a.traceId } : {}), ...(a.route ? { route: a.route } : {}) };
    }, read);
    if (!alive.current) return;
    setBusy(false);
    setEnd(r);
    // A secret whose group step was refused, or met changed rules, is not stored: it goes. A group step is sent only
    // while a read newer than any earlier send of it shows the group missing (a held or unread one blocks every
    // send), so no earlier send of this secret can have stored it. Any other end may have (done, held, unread): it
    // stays until Done.
    // The add itself is abandoned too: a group of that name read later may be someone else's, and its programs must
    // never be sent for it.
    if (r.kind !== 'done' && r.step.op === 'group' && (r.kind === 'stale' || r.kind === 'refused')) {
      if (secret) setMade(null);
      setPlan(null);
    }
    if (r.kind === 'done') setPlan(null);
    void refreshAccess();
  }

  function add(d: Draft) {
    setAsking(null);
    if (shut || askedAt !== rules.version) return;
    const group = entryGroup(d.kind, d.name);
    if (!group) return;
    // The name may have been taken since Continue (another tab or person, read in while the confirm was open): back
    // to the form, which says so. Its group step would otherwise read as done and its programs go to that entry.
    if (rules.groups.some((g) => g.name === group)) {
      setDraft(d);
      return;
    }
    const secret: Made = {
      kind: d.kind,
      group,
      secret: makeSecret(d.kind === 'person' ? PASSWORD_LENGTH : KEY_LENGTH),
      salt: makeSecret(SALT_LENGTH),
      links: d.all ? [...PROGRAMS] : d.picked.filter(hasPage),
    };
    const steps = addSteps(group, d.kind, [...(d.all ? ['*'] : d.picked.map((p) => SLUG[p])), ...(d.logs ? ['logs'] : [])], rules);
    setDraft(null);
    setPlan(steps);
    setMade(secret);
    void go(steps, secret);
  }

  // A done answer no read has shown, or a lost one (held, or dismissed unproved): nothing is sent until the rules
  // read newer than the version it was sent against. A dismissed hold proves nothing: the write may still land.
  const unread = (end?.kind === 'unread' || end?.kind === 'held') && rules.version <= end.from;
  const locked = held || busy || unread;
  const left = plan && !locked ? remainingSteps(plan, rules) : [];
  // A missing group step goes again only with its secret still here (and only once no hold covers it).
  const canResume = left.length > 0 && (left[0]?.op !== 'group' || made?.group === left[0].group);
  const finish = mode.kind === 'people' && mode.unfinished ? finishSteps(rules) : [];
  const empty = entries.filter((e) => e.programs.length === 0);
  // A confirm belongs to what it was opened over. Once nothing may be sent here (a change is held or unread, the
  // computer turned read-only), the rules read as a newer version than the one it was asked over (an entry of the
  // same name may be another one by now), the entry to remove is no longer listed, or nothing is left to finish,
  // the question closes unanswered. A run of this part's own keeps its confirm open until it ends (busy).
  const shut = held || unread || readOnly !== undefined;
  const askedOld = askedAt !== null && rules.version !== askedAt;
  const removingGone = removing !== null && !entries.some((e) => e.group === removing.group && e.kind === removing.kind);
  const finishGone = finishing && finish.length === 0;
  useEffect(() => {
    if (busy) return;
    if (shut || askedOld || removingGone) setRemoving(null);
    if (shut || askedOld || finishGone) setFinishing(false);
    if (shut || askedOld) setAsking(null);
  }, [busy, shut, askedOld, removingGone, finishGone]);
  const keepsOut = rules.allowByDefault === false && rules.groups.length > 0;
  // The addresses an add removes (Only my IP, Only these IPs): its confirm names them.
  const going = addrGoing(rules);
  // The addresses an add (or its end) removes, and the ports that stay open beside it: rows of both questions.
  const keptOrGone = going.length || openSites ? [
    ...(going.length ? [t('acc.p.confirmAddrGo', { ips: going.map(shownRange).join(', ') })] : []),
    ...(openSites ? [t('acc.p.confirmOpen', { sites: openSites })] : []),
  ] : undefined;

  // The entries are one list in a "People and key links" block inside the choice's card. Add a person and Add a
  // key link are its head actions (off while a change is out or held, a secret waits for Done, or the form is open);
  // Remove is in each row's menu, with the same confirm. The run's bands come first in the block.
  const off = readOnly ?? (locked ? t('acc.change.busy') : made ? t('acc.p.addOff.secret') : draft ? t('acc.p.addOff.form') : undefined);
  // A key link opens a program's address: made without the Hoody Kit, the computer has no program to give one for. A
  // person can still be added: the rule also holds for its other web addresses.
  const offOf = (kind: EntryKind): string | undefined => (kind === 'key' && readOnly === undefined && withoutKit(c) ? tp('connect.noKit', { name: c.name || tp('computer.thisStart') }) : off);
  const openDraft = (kind: EntryKind) => setDraft({ kind, name: '', picked: [], all: false, logs: false });
  const canFinish = finish.length > 0 && !locked && !made && !plan && readOnly === undefined;
  const askFinish = () => {
    setAskedAt(rules.version);
    setFinishing(true);
  };
  const addOf = (kind: EntryKind): ActionSpec => ({
    id: kind === 'person' ? 'add-person' : 'add-key',
    label: t(kind === 'person' ? 'acc.p.addPerson' : 'acc.p.addKey'),
    icon: 'plus',
    onPress: () => openDraft(kind),
    ...(offOf(kind) ? { disabledReason: offOf(kind) } : {}),
  });
  useWindowRequest('access-', false, (request) => {
    if (removing || finishing || asking || draft) return;
    if ((request === 'person' || request === 'key') && !offOf(request)) openDraft(request);
    if (request === 'finish' && canFinish) askFinish();
  });
  const rowActions = (e: Entry): MenuAction[] => [{
    id: 'remove',
    label: t('acc.p.removeLabel', { name: maskUrl(e.name) }),
    tone: 'danger',
    opens: true,
    ...(readOnly !== undefined || locked || made ? { isDisabled: true, disabledReason: readOnly ?? (locked ? t('acc.change.busy') : t('acc.p.addOff.secret')) } : {}),
    onAction: () => { setAskedAt(rules.version); setRemoving(e); },
  }];
  // Only the bands that show: an empty fragment is truthy and would draw an empty notices box.
  const noticeList = [
    end && end.kind === 'held' && !held && unread ? (
      <Band key="heldWait" tone="warn" size="table" /* noDetails: a dismissed unknown outcome */ actions={<Button size="sm" onPress={() => void refreshAccess()}>{t('acc.held.check')}</Button>}>
        {t('acc.p.heldWait')}
      </Band>
    ) : null,
    end && end.kind !== 'done' && end.kind !== 'held' ? (
      end.kind === 'unread'
        ? (
          <Band key="end" tone="warn" size="table" /* noDetails: the step answered done; no read has shown it yet */ actions={unread ? <Button size="sm" onPress={() => void refreshAccess()}>{t('acc.held.check')}</Button> : undefined}>
            {t(unread ? 'acc.p.unreadWait' : 'acc.p.unread')}
          </Band>
        )
        : <Band key="end" tone="warn" size="table" error={{ ...end.answer, data: undefined }}>{t(`acc.p.${end.kind}`)}</Band>
    ) : null,
    // A cut change of this opening speaks through its own band (held, or Finish adding): this one is for one found on opening.
    mode.kind === 'people' && mode.unfinished && !locked && !plan ? (
      <Band
        key="unfinished"
        tone="warn"
        size="table"
        /* noDetails: what a fresh read of the rules shows, not a rejection */
        actions={canFinish ? <Button size="sm" onPress={askFinish}>{t('acc.p.finish')}</Button> : undefined}
      >
        {empty.length ? t('acc.p.unfinishedNothing', { names: empty.map((e) => maskUrl(e.name)).join(', ') }) : mode.myIp ? t(mode.listLeft ? 'acc.p.unfinishedIps' : 'acc.p.unfinishedMyIp') : t('acc.p.unfinishedOpen')}
      </Band>
    ) : null,
    canResume && readOnly === undefined ? (
      <Band key="resume" tone="warn" size="table" /* noDetails: steps a fresh read shows missing, not a rejection */ actions={<Button size="sm" onPress={() => void go(left, made ?? undefined)}>{t('acc.p.resume')}</Button>}>
        {t('acc.p.resumeHelp')}
      </Band>
    ) : null,
  ].filter(Boolean);
  const none = entries.length === 0 ? <QuietNote key="none">{t('acc.p.none')}</QuietNote> : null;

  const draftCheck = draft ? checkDraft(draft, (p) => !!programUrl(c, p), (g) => rules.groups.some((x) => x.name === g), t) : null;
  const draftOff = shut ? (readOnly ?? t('acc.change.busy')) : undefined;

  return (
    <>
      <SubSection
        id="acc-people"
        title={t('acc.p.title')}
        // Two quiet actions: inside a choice's card neither is the block's one decisive action.
        actions={{ secondary: [addOf('person'), addOf('key')] }}
        state={{ kind: 'ready' }}
      >
        {/* While the new secret is shown, the run's bands (and Finish adding) are in its drawer: this block is behind it. */}
        {!made && (noticeList.length > 0 || none) ? <>{noticeList}{none}</> : null}
        {entries.length > 0 ? (
          <ItemList
            label={t('acc.p.title')}
            items={entries.map((e) => ({
              id: e.group,
              title: maskUrl(e.name),
              meta: [
                e.kind === 'person' ? t('acc.p.kind.person') : t('acc.p.key'),
                e.programs.length ? programsText(e.programs, t) : t('acc.p.opensNone'),
              ] as const,
              actions: { menu: rowActions(e) },
            }))}
          />
        ) : null}
      </SubSection>
      {/* One drawer for the add: the form, then the secret shown once. The kit's drawer keeps what is behind it out of
          reach, waits while steps are still to send (Esc, the close button, Back) and asks before a close would drop
          a started form or a secret not yet taken. */}
      <Drawer sign="key"
        overlayId="computers-access-people-add"
        resizeKey="computers-access-people-add"
        size="sm"
        isOpen={draft !== null || made !== null}
        onOpenChange={(o) => { if (!o) { setDraft(null); setMade(null); } }}
        title={made ? (made.kind === 'person' ? t('acc.p.madePerson', { name: personName(made.group) }) : t('acc.p.madeKey')) : t(draft?.kind === 'key' ? 'acc.p.formKey' : 'acc.p.formPerson')}
        {...(made ? { subtitle: t('perm.secretOnce'), discardText: t('acc.p.secretClose'), discardLabel: t('acc.p.secretCloseGo') } : {})}
        dirty={made !== null || (draft !== null && (draft.name !== '' || draft.picked.length > 0 || draft.all || draft.logs))}
        busy={busy}
        // The secret is shown once: it holds the page while steps are still being sent too.
        {...(busy && !made ? {} : { guardParams: ['sel', 'tab'] })}
        footer={
          made ? (
            <InlineActions actions={[]} primary={{ id: 'made-done', label: t('acc.p.secretDone'), onPress: () => setMade(null), ...(busy ? { disabledReason: t('acc.change.busy') } : {}) }} />
          ) : draft && draftCheck ? (
            <DraftFooter
              onCancel={() => setDraft(null)}
              onContinue={() => { if (!shut) { setAskedAt(rules.version); setAsking(draft); } }}
              off={draftOff}
              ready={draftCheck.ready}
              offReason={draftCheck.offReason}
              t={t}
            />
          ) : undefined
        }
      >
        {made ? (
          <Stack gap={3}>
            {heldBand}
            {noticeList}
            <MadeSecret c={c} made={made} maybe={end?.kind === 'held' || end?.kind === 'unread'} onDone={() => setMade(null)} t={t} />
          </Stack>
        ) : draft && draftCheck ? (
          <DraftForm draft={draft} nameError={draftCheck.nameError} onChange={setDraft} t={t} />
        ) : null}
      </Drawer>
      <ConfirmDialog sign="key" overlayId="computers-access-people-confirm-dialog"
        isOpen={asking !== null && !shut}
        onOpenChange={(o) => !o && setAsking(null)}
        title={asking?.kind === 'key'
          ? t('acc.p.confirmKeyTitle', { key: (entryGroup('key', asking.name) ?? '').slice(KEY_PREFIX.length), computer: c.name })
          : t('acc.p.confirmPersonTitle', { name: asking ? personName(entryGroup('person', asking.name) ?? '') : '', computer: c.name })}
        body={asking ? (
          <>
            <p>{asking.kind === 'key' ? t('acc.p.confirmKey') : t('acc.p.confirmPerson', { name: personName(entryGroup('person', asking.name) ?? '') })}</p>
            {keepsOut ? null : <p>{t('acc.p.confirmKeepOut')}</p>}
          </>
        ) : ''}
        consequences={keptOrGone}
        confirmLabel={t('acc.p.confirmGo')}
        onConfirm={() => { if (asking) add(asking); }}
      />
      <ConfirmDialog sign="key" overlayId="computers-access-people-remove"
        isOpen={removing !== null}
        onOpenChange={(o) => !o && setRemoving(null)}
        tone="danger"
        title={t('acc.p.removeTitle', { name: removing ? maskUrl(removing.name) : '', computer: c.name })}
        body={removing ? (
          <>
            {/* While everyone else is still let in (a cut add), removing an entry keeps nobody out: say so, never "stops working". */}
            {mode.kind === 'people' && mode.myIp
              ? <p>{t(mode.listLeft ? 'acc.p.removeIps' : 'acc.p.removeMyIp')}</p>
              : rules.allowByDefault === false
              ? <p>{removing.kind === 'person' ? t('acc.p.removePerson', { name: maskUrl(removing.name) }) : t('acc.p.removeKey')}</p>
              : <p>{t(removing.kind === 'person' ? 'acc.p.removePersonOpen' : 'acc.p.removeKeyOpen', { name: maskUrl(removing.name) })}</p>}
            {/* Not while a website stays open to everyone: somebody can still open that. */}
            {entries.length === 1 && rules.allowByDefault === false && !(mode.kind === 'people' && mode.myIp) && sitesIn(mode).length === 0 ?<p>{t('acc.p.removeLast')}</p> : null}
          </>
        ) : ''}
        confirmIcon="trash"
        confirmLabel={t('acc.p.removeGo')}
        // Open and busy until the run ends: nothing behind it can be pressed while steps are still to send.
        busy={busy}
        onConfirm={() => { const e = removing; if (e && !shut && askedAt === rules.version) { setPlan(null); void go(removeSteps(e.group)).finally(() => setRemoving(null)); } }}
      />
      <ConfirmDialog sign="key" overlayId="computers-access-people-finish"
        isOpen={finishing}
        onOpenChange={(o) => !o && setFinishing(false)}
        title={t('acc.p.finishTitle', { computer: c.name })}
        body={t('acc.p.finishBody')}
        consequences={keptOrGone}
        confirmIcon="lock"
        confirmLabel={t('acc.p.finishGo')}
        busy={busy}
        onConfirm={() => { if (shut || askedAt !== rules.version) return; setPlan(null); void go(finishSteps(rules)).finally(() => setFinishing(false)); }}
      />
    </>
  );
}

const LINK_OF: Record<string, AccessProgram> = Object.fromEntries(ACCESS_PROGRAMS.map((p) => [SLUG[p], p]));

function programsText(programs: readonly string[], t: T): string {
  return programs
    .map((p) => {
      const known = LINK_OF[programName(p)];
      return p === 'logs' ? t('acc.p.prog.logs') : p === '*' ? t('acc.adv.everyProgram') : known ? t(`acc.p.prog.${known}`) : maskUrl(p);
    })
    .join(', ');
}

function checkDraft(draft: Draft, linkable: (p: ProgramLink) => boolean, taken: (group: string) => boolean, t: T) {
  const group = entryGroup(draft.kind, draft.name);
  const nameError = draft.name.trim() === '' ? undefined : !group ? t('acc.p.nameBad') : taken(group) ? t('acc.p.nameTaken') : undefined;
  // A key link opens a program's address: a key needs at least one program (logs alone would leave no link to give).
  const none = draft.picked.length === 0 && !draft.all && (draft.kind === 'key' || !draft.logs);
  // A key is only worth making with a link to give: at least one of its programs has a page (the Agent has none) and
  // an address now.
  const pages = draft.all ? [...PROGRAMS] : draft.picked.filter(hasPage);
  const noPage = draft.kind === 'key' && !none && pages.length === 0;
  const noAddress = draft.kind === 'key' && !none && !noPage && !pages.some(linkable);
  const ready = !!group && !nameError && !none && !noPage && !noAddress;
  const offReason = none ? t(draft.kind === 'key' ? 'acc.p.pickOneKey' : 'acc.p.pickOne') : noPage ? t('acc.p.noPage', { programs: listed().format(PROGRAMS.map((p) => t(`acc.p.prog.${p}`))) }) : noAddress ? t('acc.p.noAddress') : t('acc.p.continueOff');
  return { nameError, ready, offReason };
}

function DraftFooter({ onCancel, onContinue, off, ready, offReason, t }: { onCancel: () => void; onContinue: () => void; off?: string | undefined; ready: boolean; offReason: string; t: T }) {
  // Cancel closes as the drawer's own close does: a started form asks first.
  const drawer = useDrawer();
  return (
    <InlineActions
      label={t('acc.p.formActions')}
      actions={[{ id: 'draft-cancel', label: t('acc.p.cancel'), dismiss: true, onPress: () => (drawer ? drawer.requestClose() : onCancel()) }]}
      primary={{ id: 'draft-continue', label: t('acc.p.continue'), opens: 'dialog' as const, onPress: onContinue, ...(off !== undefined ? { disabledReason: off } : ready ? {} : { disabledReason: offReason }) }}
    />
  );
}

/** Add person / key form body: name, program scope choice cards (all or chosen programs), and Logs. */
function DraftForm({ draft, nameError, onChange, t }: { draft: Draft; nameError: string | undefined; onChange: (d: Draft) => void; t: T }) {
  // Keep ticked programs in the order they were picked (the order sent); switching to All and back restores them.
  const pickPrograms = (next: string[]) => {
    const picked = [...draft.picked.filter((p) => next.includes(p)), ...ACCESS_PROGRAMS.filter((p) => next.includes(p) && !draft.picked.includes(p))];
    onChange({ ...draft, picked });
  };
  return (
    <Stack gap={4}>
      <TextField
        label={t('acc.p.name')}
        description={t(draft.kind === 'person' ? 'acc.p.nameHelpPerson' : 'acc.p.nameHelpKey')}
        value={draft.name}
        onChange={(v: string) => onChange({ ...draft, name: v })}
        errorMessage={nameError}
        reserveError
      />
      <FormSection label={t('acc.p.programs')}>
        <ChoiceCards<'all' | 'some'>
          label={t('acc.p.programs')}
          value={draft.all ? 'all' : 'some'}
          onChange={(v) => onChange({ ...draft, all: v === 'all' })}
          options={[
            { value: 'all', name: t('acc.p.all'), line: t('acc.p.allHelp') },
            {
              value: 'some',
              name: t('acc.p.some'),
              line: t('acc.p.someHelp'),
              detail: (
                <CheckboxGroup label={t('acc.p.which')}value={draft.picked} onChange={pickPrograms}>
                  {ACCESS_PROGRAMS.map((p) => (
                    // A rule cannot narrow Scripts to running them: whoever reaches the program may also write them.
                    <Checkbox key={p} value={p} label={t(`acc.p.prog.${p}`)} {...(p === 'scripts' ? { description: t('acc.p.scriptsHelp') } : {})} />
                  ))}
                </CheckboxGroup>
              ),
            },
          ]}
        />
        <Checkbox label={t('acc.p.logs')} isSelected={draft.logs} onChange={(logs) => onChange({ ...draft, logs })} />
      </FormSection>
    </Stack>
  );
}

/** A new sign-in or key link, shown once: each value in a SecretField, wiped by Done (and by the field's own wipe). */
function MadeSecret({ c, made, maybe, onDone, t }: { c: Computer; made: Made; maybe: boolean; onDone: () => void; t: T }) {
  const name = personName(made.group);
  const links = made.kind === 'person' ? [] : made.links.map((p) => {
    const u = programUrl(c, p);
    return { p, link: u ? keyLink(u, made.secret) : null };
  });
  const missing = links.filter((x) => !x.link).map((x) => t(`acc.p.prog.${x.p}`));
  return (
    <>
      {maybe ? <Band tone="warn" size="table" /* noDetails: an unknown outcome */>{t('acc.p.secretMaybe')}</Band> : null}
      {made.kind === 'person' ? (
        <>
          <CopyField label={t('acc.p.signInName')} value={name} />
          <SecretField label={t('acc.p.secretPerson', { name })} value={made.secret} onWipe={onDone} />
        </>
      ) : links.map((x) => (x.link ? <SecretField key={x.p} label={t('acc.p.secretKey', { program: t(`acc.p.prog.${x.p}`) })} value={x.link} onWipe={onDone} /> : null))}
      {/* A program with no address has no link to give. */}
      {missing.length > 0 ? <Band size="table" /* noDetails: a program without an address, not a rejection */>{t('acc.p.noLinks', { programs: missing.join(', ') })}</Band> : null}
    </>
  );
}
