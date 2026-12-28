// Webhooks: the list, the create drawer (an outside https address or a program on one of your computers; the secret
// shown once), and one hook's detail: settings (pause/resume, edit, rotate the secret, delete), Send test (then the
// delivery is read back until it has an outcome) and the delivery log (server-paged, no bodies).
import {
  AnatomySection, artHook, Band, Beside, Button, Checkbox, CheckboxGroup, ComputerPicker, ConfirmDialog, DataTable, DetailPage, Drawer, Drawing, EmptyState, Facts, Link, Notice, Outcome, FormSection, NumberField, PickerField, RadioGroup, Row, SecretField, listedChoice,
  Stack, StatusPill, TablePage, TextButton, TextField, createColumnHelper, formatDateTime, formatNumber, useDataView, useDrawerParam, useGo, statusPillMetrics, useSearchParam, useShellData, useStrings, useWipeOn, type PickerAdd,
} from '@kit';
import { maskAddress } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invalidate, source, useJoinedPages, useWrite, type HookVars } from '../data';
import { HOOK_KINDS, HOOK_OUTCOMES, maskUrlQuery, hookDecides, hookPatch, hookPatchWidens, hookUrlProblem, type Hook, type HookDelivery, type HookKind, type HookOnTimeout, type HookOutcome, type Paged } from '../logic';
import strings from '../strings.en.json';
import { Breakable } from './Breakable';
import { useNewComputer } from '../../computers/links';
import { manageOff, sendOff } from './access.pure';
import { HeldWrites, hookResultWords, LimitBand, NEW_PARAM, STATE_ROOM, ShowAllRealms, StoppedBand, limitReason, receiveOnlyText, tell, useFreeServerWay, useMailCtx, type MailCtx } from './common';
import { useWhileShown } from './whileShown';

const col = createColumnHelper<Hook>();
const dcol = createColumnHelper<HookDelivery>();
/** How long a test delivery is polled for its outcome before the page stops and says so. */
const TEST_WAIT_MS = 60_000;

/** What a webhook drawer held when its Show all realms was pressed: the realm switch mounts the page again, and the
 *  drawer kept in the address (?new=1, or ?edit=1 on a webhook's page) opens again from these fields. Dropped when the
 *  drawer closes. */
type HookFields = { kind?: HookKind; target?: HookVars['target']; url?: string; computer?: string; port?: number; path?: string; mbs?: readonly string[]; timeout?: number; onTimeout?: HookOnTimeout; shown?: boolean };
let carried: { key: string; fields: HookFields } | null = null;
const carry = (key: string, fields: HookFields) => {
  carried = { key, fields };
};
const dropCarried = () => {
  carried = null;
};
/** The fields carried to this drawer, read once as it mounts. */
function useCarried(key: string): HookFields {
  const [fields] = useState<HookFields>(() => (carried?.key === key ? carried.fields : {}));
  useEffect(() => {
    if (carried?.key === key) carried = null;
  }, [key]);
  return fields;
}

/** The search value that keeps Edit open (`?edit=1`), as NEW_PARAM is for New webhook. */
const EDIT_PARAM = ['edit'] as const;

// A skipped call is the node's own choice (stale, busy, quota, out of time, paused), not the program's failure; an
// outcome this page does not know yet reads as a neutral "other" row.
const outcomeTone = (o: HookOutcome | 'other'): 'ok' | 'warn' | 'neutral' => (o === 'ok' ? 'ok' : o === 'pending' || o === 'other' || o.startsWith('skipped_') ? 'neutral' : 'warn');
const stateTone = (s: Hook['state']): 'ok' | 'warn' | 'neutral' => (s === 'active' ? 'ok' : s === 'failing' ? 'warn' : 'neutral');
/** The decisions a delivery's answer can carry, in words; one this page does not know reads as "another decision".
 *  After storage: keep, spam, quarantine, delete; checked before accepting (strict): accept, reject, spam; before
 *  sending: approve, block, edit; and the node's own: wake, timeout, unavailable. */
const DECISIONS = ['keep', 'spam', 'quarantine', 'delete', 'accept', 'reject', 'approve', 'block', 'edit', 'wake', 'timeout', 'unavailable'] as const;
const decisionKey = (d: string) => `verdict.action.${(DECISIONS as readonly string[]).includes(d) ? (d as (typeof DECISIONS)[number]) : 'other'}` as const;
type T = ReturnType<typeof useStrings<typeof strings>>;
/** Where a hook sends, in one short line: the web address, or the computer's name with the port and path. */
/** A webhook's short name for a title: the host of an outside address, else what the list shows. */
const targetName = (t: T, h: Hook, computers: readonly { id: string; name: string }[]): string => {
  if (h.targetKind !== 'external' || !h.url) return targetText(t, h, computers);
  try {
    return maskAddress(new URL(h.url).host) || targetText(t, h, computers);
  } catch {
    return targetText(t, h, computers);
  }
};
const targetText = (t: T, h: Hook, computers: readonly { id: string; name: string }[], whole = false): string =>
  h.targetKind === 'external'
    // An address is shown the way the Hub shows every address: a 24-hex run in it (a program address) is masked, and its
    // query (where a token often rides) shows as dots unless the person asked to see it whole.
    ? maskAddress(whole ? h.url : maskUrlQuery(h.url ?? ''))
    : h.targetKind === 'other'
      ? t('hook.target.other')
      // A computer's path can carry a token in its query just as a web address can: dots too, unless asked whole.
      : t('hook.computerTarget', { name: computers.find((c) => c.id === h.computerId)?.name ?? t('hook.computerFallback'), port: String(h.port ?? ''), path: whole ? (h.path ?? '/') : maskUrlQuery(h.path ?? '/') });

/** Why this session may not pause, test, delete or narrow webhooks (they need manage), or undefined. A paused account
 *  says so before the key's words (the shared manageOff). */
function hookManageOff(t: T, ctx: MailCtx): string | undefined {
  if (ctx.realmLimited) return t('tok.realm');
  return manageOff(t, ctx);
}
/** Why this session may not create, resume, rotate or widen webhooks (they also need send), or undefined. */
function hookOff(t: T, ctx: MailCtx): string | undefined {
  return hookManageOff(t, ctx) ?? sendOff(t, ctx);
}

export function Hooks() {
  const t = useStrings(strings);
  const go = useGo();
  const ctx = useMailCtx();
  const list = source.useQuery<Paged<Hook>>('hooks');
  const computers = useShellData().computers;
  const [adding, openAdd, closeParam] = useDrawerParam('new');
  // The add drawer closed by the person: what it carried to All realms goes too.
  const closeAdd = useCallback(() => {
    dropCarried();
    closeParam();
  }, [closeParam]);
  // Kind, state and mailboxes take the width of their own words: the spare width goes to where the webhook sends.
  const columns = useMemo(
    () => [
      col.accessor((r) => r.url ?? r.path ?? '', { id: 'target', header: t('col.target'), meta: { pinned: true }, cell: (c) => <Link href={`/mail/hooks/${encodeURIComponent(c.row.original.id)}`} variant="nav">{targetText(t, c.row.original, computers)}</Link> }),
      col.accessor('kind', { header: t('col.kind'), meta: { size: 'fit', minWidth: 120, priority: 1, list: 'meta', fitText: (r) => t(`hook.kind.${r.kind}`) }, cell: (c) => t(`hook.kind.${c.getValue()}`) }),
      col.accessor('state', { header: t('col.state'), meta: { size: 'fit', priority: 2, list: 'status', fitMetrics: statusPillMetrics(true), fitPad: STATE_ROOM, fitText: (r) => t(`hook.state.${r.state}`) }, cell: (c) => <StatusPill tone={stateTone(c.getValue())} dot>{t(`hook.state.${c.getValue()}`)}</StatusPill> }),
      col.accessor((r) => r.mailboxIds.length, { id: 'scope', header: t('col.scope'), meta: { size: 'fit', minWidth: 120, priority: 3, list: 'meta', fitText: (r) => (r.mailboxIds.length === 0 ? t('hook.allMailboxes') : t('hook.someMailboxes', { count: r.mailboxIds.length })) }, cell: (c) => (c.getValue() === 0 ? t('hook.allMailboxes') : t('hook.someMailboxes', { count: c.getValue() })) }),
    ],
    [t, computers],
  );
  const view = useDataView<Hook>({
    rows: list.data?.items,
    columns,
    getRowId: (r) => r.id,
    // A webhook to a computer is found by the computer's name too, as the list shows it.
    search: (r) => [r.url, r.path, computers.find((c) => c.id === r.computerId)?.name],
    filters: [{ id: 'kind', label: t('filter.kind'), value: (r) => r.kind, options: HOOK_KINDS.map((k) => ({ value: k, label: t(`hook.kind.${k}`) })) }],
    sort: 'target',
    pageSize: 50,
    isLoading: list.isPending,
    error: list.error ?? undefined,
  });
  const off = hookOff(t, ctx) ?? limitReason(t, ctx.usage, 'max_hooks');
  const none = list.data !== undefined && list.data.items.length === 0;
  return (
    <>
      <TablePage header={{ title: t('tab.hooks'), subtitle: t('hook.subtitle'), primaryAsFab: false, primary: none ? undefined : { label: t('hook.add'), icon: 'plus', onPress: () => openAdd('1'), isDisabled: off !== undefined, disabledReason: off } }} notice={<><StoppedBand /><LimitBand usage={ctx.usage} k="max_hooks" /></>}>
        {/* The section is the list's state home; flush, so the table is not boxed twice. */}
        <AnatomySection id="mail-hooks" title={t('hook.listTitle')} headless state={{ kind: 'ready' }} flush>
        <DataTable
          label={t('tab.hooks')}
          columns={columns}
          view={view}
          onRetry={() => void list.refetch()}
          onRefresh={() => void list.refetch()}
          noMatch={t('hook.noMatchList')}
          countLabel={(n) => t('hook.count', { count: n })}
          // The row's open is an action of its own, so a touch row shows that it opens (the kit's open cue).
          actions={(r) => [{ id: 'open', label: t('row.open', { name: targetText(t, r, computers) }), rowOpen: true, onAction: () => go(`/mail/hooks/${encodeURIComponent(r.id)}`) }]}
          storageKey="mail-hooks"
          empty={<EmptyState icon="link" picture={<Drawing art={artHook} />} title={t('empty.hooks.title')} body={t('empty.hooks.body')} action={<Button variant="primary" icon="plus" isDisabled={off !== undefined} disabledReason={off} onPress={() => openAdd('1')}>{t('hook.add')}</Button>} />}
        />
        </AnatomySection>
      </TablePage>
      {adding === '1' && <AddHook onClose={closeAdd} />}
    </>
  );
}

/** Where a hook sends: an outside address or a program on a computer, and the mailboxes and timeout it covers. */
function TargetFields({ kind, target, setTarget, url, setUrl, computer, setComputer, port, setPort, path, setPath, mbs, setMbs, everyRealm, setEveryRealm, timeout, setTimeoutMs, onTimeout, setOnTimeout, computerTargets, hideQuery, onShowQuery, inDrawer, keep, addComputer, savedMbs = [] }: {
  /** "New computer" (computers/links useNewComputer); its panel stands beside the drawer. */
  addComputer: PickerAdd | undefined;
  kind: HookKind | 'other'; target: HookVars['target']; setTarget: (v: HookVars['target']) => void; url: string; setUrl: (v: string) => void;
  computer: string | undefined; setComputer: (v: string) => void; port: number; setPort: (v: number) => void; path: string; setPath: (v: string) => void;
  mbs: string[]; setMbs: (v: string[]) => void;
  /** An existing webhook's own mailboxes, as saved. */
  savedMbs?: readonly string[];
  /** The explicit choice of every mailbox in the account, in all realms (an empty pick), offered in one realm's view. */
  everyRealm: boolean; setEveryRealm: (v: boolean) => void;
  timeout: number; setTimeoutMs: (v: number) => void; onTimeout: HookOnTimeout; setOnTimeout: (v: HookOnTimeout) => void; computerTargets: boolean;
  /** An existing hook's address or path keeps its query as dots (read-only) until the person asks to see or change it. */
  hideQuery?: boolean; onShowQuery?: () => void;
  /** Drawn in a drawer kept in the address (?new=1, ?edit=1): Show all realms opens the same drawer again in All realms. */
  inDrawer?: boolean;
  /** Saves what the drawer holds before Show all realms switches (the page mounts again after the switch). */
  keep?: () => void;
}) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const shell = useShellData();
  // Still loading, or could not be read: never the same as an account without computers.
  const unlisted = shell.computers.length > 0 ? undefined : shell.computersRead;
  const urlProblem = target === 'external' && url !== '' ? hookUrlProblem(url) : null;
  const oneRealm = !ctx.realmLimited && shell.realmId !== 'all';
  const [askEvery, setAskEvery] = useState(false);
  // The mailboxes this webhook is saved with, and every one ticked here: their boxes stay, also unticked, and also when
  // the mailbox starts being deleted meanwhile (what is sent always has its box).
  const [named, setNamed] = useState<readonly string[]>([...savedMbs, ...mbs]);
  // A ticked box narrows the webhook to the picked mailboxes, so the every-realm choice goes off.
  const pick = (v: string[]) => {
    setMbs(v);
    setNamed((was) => [...new Set([...was, ...v])]);
    if (v.length > 0) setEveryRealm(false);
  };
  return (
    <>
      <FormSection title={t('hook.sec.target')}>
        <RadioGroup variant="cards" columns={2} label={t('hook.targetLabel')} value={target} onChange={setTarget} orientation="horizontal"
        options={[{ value: 'external', label: t('hook.target.external') }, { value: 'computer', label: t('hook.target.computer'), ...(computerTargets ? {} : { isDisabled: true, description: t('rollout.computerHooks') }) }]} />
      {target === 'external' ? (
        hideQuery && maskUrlQuery(url) !== url ? (
          <Stack gap={1}>
            <TextField label={t('hook.url')} value={maskUrlQuery(url)} isReadOnly />
            <Row><Button variant="ghost" size="sm" onPress={() => onShowQuery?.()}>{t('hook.urlShow')}</Button></Row>
          </Stack>
        ) : (
          <TextField label={t('hook.url')} value={url} onChange={(v) => setUrl(v.trim())} placeholder={t('hook.placeholder')} errorMessage={urlProblem ? t(`hook.urlProblem.${urlProblem}`) : undefined} />
        )
      ) : (
        <>
          <PickerField label={t('hook.computer')} description={shell.computers.length === 0 && !unlisted ? t('hook.noComputers') : t('hook.computerOwn')}>
            <ComputerPicker
              label={t('hook.computer')} value={computer} onChange={setComputer}
              computers={unlisted ? undefined : shell.computers.map((c) => listedChoice(c))}
              status={unlisted === 'unknown' ? { error: true, onRetry: shell.retryComputers } : undefined}
              add={addComputer}
            />
          </PickerField>
          <NumberField label={t('hook.port')} value={port} onChange={setPort} minValue={1} maxValue={65535} />
          {hideQuery && maskUrlQuery(path) !== path ? (
            <Stack gap={1}>
              <TextField label={t('hook.path')} value={maskUrlQuery(path)} isReadOnly />
              <Row><Button variant="ghost" size="sm" onPress={() => onShowQuery?.()}>{t('hook.urlShow')}</Button></Row>
            </Stack>
          ) : (
            <TextField label={t('hook.path')} value={path} onChange={setPath} />
          )}
        </>
      )}
      </FormSection>
      {/* The section's title names the boxes: the group's own name is for screen readers only (never "Mailboxes" twice). */}
      <FormSection title={t('hook.sec.mailboxes')}>
        {/* A webhook is account-wide, but one realm's view lists only that realm's mailboxes: said under the boxes, with
            the way to all of them (the band stays mounted, so the boxes never remount). */}
        <Band tone="neutral" icon="info" /* noDetails: a fact of the realm shown, not a failed request */ actions={oneRealm ? <ShowAllRealms {...(inDrawer ? { drawer: keep ? { keep } : {} } : {})} /> : undefined}
          attach={(
            <CheckboxGroup aria-label={t('hook.mailboxes')} description={t('hook.mailboxesHelp')} value={mbs} onChange={pick}>
              {/* A mailbox being deleted gets no new webhook; one this webhook already names can be unticked, and ticked again: no
                  box goes while the person is at them. */}
              {(ctx.mailboxes ?? []).filter((m) => m.role === 'owner' && (m.state === 'active' || named.includes(m.id))).map((m) => <Checkbox key={m.id} value={m.id} label={m.address ?? ''} />)}
            </CheckboxGroup>
          )}>
          {oneRealm ? t('hook.realmOnly') : null}
        </Band>
        {/* One realm's view lists only its own mailboxes, yet an empty pick covers every realm: that needs this choice,
            made on purpose and confirmed. */}
        {oneRealm ? (
          <Checkbox isSelected={everyRealm} label={t('hook.everyRealm')}
            onChange={(on: boolean) => (on ? setAskEvery(true) : setEveryRealm(false))} />
        ) : null}
      </FormSection>
      <ConfirmDialog overlayId="mail-hooks-every-realm" isOpen={askEvery} onOpenChange={(o) => { if (!o) setAskEvery(false); }}
        title={t('hook.everyRealmTitle')} body={t('hook.everyRealmBody')} confirmLabel={t('hook.everyRealmGo')}
        onConfirm={() => { setAskEvery(false); setMbs([]); setEveryRealm(true); }} />
      {hookDecides(kind) && (
        <FormSection title={t('hook.sec.timeout')}>
          <NumberField label={t('hook.timeout')} value={timeout} onChange={setTimeoutMs} minValue={500} maxValue={10000} step={500} />
          {/* The choice is for new mail only: email you send waits and is asked about again whatever is set, so none is
              offered for it; what happens then is said in the choice's place, as the webhook's page says it. */}
          {kind === 'presend' ? <Facts items={[{ label: t('hook.onTimeout'), value: t('hook.onTimeout.presend') }]} layout="spec" columns={1} /> : (
            <RadioGroup variant="cards" columns={2} label={t('hook.onTimeout')} value={onTimeout} onChange={setOnTimeout}
              options={[{ value: 'tempfail', label: t('hook.onTimeout.tempfail') }, { value: 'spam', label: t('hook.onTimeout.spam') }]} />
          )}
        </FormSection>
      )}
    </>
  );
}

const targetReady = (target: HookVars['target'], url: string, computer: string | undefined, port: number): boolean =>
  target === 'external' ? url !== '' && hookUrlProblem(url) === null : Boolean(computer) && port > 0;
/** What a target that is not ready still needs, in the words its field uses: the address's own problem once one is
 *  typed, and no computer at all said as such (never "Choose a computer." with none to choose). A list still loading or
 *  not read is not "none" (`read`: the shell's computersRead). */
const targetNeed = (t: T, target: HookVars['target'], url: string, computers: number, read: string | undefined): string => {
  if (target === 'external') {
    const p = url !== '' ? hookUrlProblem(url) : null;
    return p ? t(`hook.urlProblem.${p}`) : t('need.url');
  }
  return computers === 0 && !read ? t('hook.noComputers') : t('need.computer');
};

/** In one realm's view an empty pick would cover every mailbox in every realm, so it needs the explicit choice. */
const scopeNeed = (t: T, oneRealm: boolean, mbs: readonly string[], everyRealm: boolean): string | undefined =>
  oneRealm && mbs.length === 0 && !everyRealm ? t('need.mailbox') : undefined;

function AddHook({ onClose }: { onClose: () => void }) {
  const t = useStrings(strings);
  const go = useGo();
  const ctx = useMailCtx();
  const shell = useShellData();
  const draft = useCarried('new');
  const [kind, setKind] = useState<HookKind>(draft.kind ?? 'incoming');
  const [target, setTarget] = useState<HookVars['target']>(draft.target ?? 'external');
  const [url, setUrl] = useState(draft.url ?? '');
  const [picked, setComputer] = useState<string | undefined>(draft.computer);
  // The only computer is the one: picked until the person picks (the list may answer after the drawer opened).
  const computer = picked ?? (shell.computers.length === 1 ? shell.computers[0]!.id : undefined);
  const [port, setPort] = useState<number>(draft.port ?? 8080);
  const [path, setPath] = useState(draft.path ?? '/');
  const [mbs, setMbs] = useState<string[]>([...(draft.mbs ?? [])]);
  const [everyRealm, setEveryRealm] = useState(false);
  const [timeout, setTimeoutMs] = useState(draft.timeout ?? 5000);
  // A hiccup in the program asks the sending server to try again later, never files real mail as spam.
  const [onTimeout, setOnTimeout] = useState<HookOnTimeout>(draft.onTimeout ?? 'tempfail');
  const adding = useNewComputer(setComputer);
  const keep = () => carry('new', { kind, target, url, computer: picked, port, path, mbs, timeout, onTimeout });
  const [secret, setSecret] = useState<string | null>(null);
  const [noSecret, setNoSecret] = useState(false);
  // Made, kept apart from the secret: the lock or a hidden page drops the secret, never the fact that the webhook exists
  // (the filled form must not come back with Create on it, a second press would make a second webhook).
  const [created, setCreated] = useState<{ id: string | null } | null>(null);
  const add = useWrite<HookVars, { hook: Hook | null; secret: string | null }>('hookAdd');
  const computerTargets = ctx.usage?.computerHooks === true;
  // A pre-send hook decides on mail you send: with no sending on the plan it is never offered, and the receive-only
  // words say why (with the free server where the API names it). Incoming hooks stay offered.
  const sendingNone = ctx.usage?.sending.mode === 'none';
  const presendOff = kind === 'presend' && sendingNone;
  const freeGo = useFreeServerWay();
  const noSendWords = receiveOnlyText(t, ctx.usage, freeGo);
  const oneRealm = !ctx.realmLimited && shell.realmId !== 'all';
  const scope = scopeNeed(t, oneRealm, mbs, everyRealm);
  const ready = targetReady(target, url, computer, port) && scope === undefined;
  // Why Create waits, in words on the drawer (touch has no hover).
  const why = presendOff ? noSendWords : !targetReady(target, url, computer, port) ? targetNeed(t, target, url, shell.computers.length, shell.computersRead) : scope;
  const submit = async () => {
    const r = await add.run({ kind, target, url: target === 'external' ? url : undefined, computer: target === 'computer' ? computer : undefined, port: target === 'computer' ? port : undefined, path: target === 'computer' ? path : undefined, mailboxes: mbs, timeoutMs: timeout, onTimeout });
    if (!tell(t, t('hook.addFailed'), r, () => add.check())) return;
    setCreated({ id: r.data?.hook?.id ?? null });
    if (r.data?.secret) setSecret(r.data.secret);
    // Made, but the answer carried no secret: rotating it shows a new one.
    else setNoSecret(true);
  };
  // A lost answer that Check again proves made: the hook exists, its secret never reached the page.
  const proved = add.lastCheck?.verdict === 'applied';
  useEffect(() => {
    if (proved) setNoSecret(true);
  }, [proved]);
  const made = add.lastResource ?? created?.id ?? null;
  const finished = secret !== null || noSecret || created !== null;
  // The secret was shown and then dropped (lock, hidden page): the webhook stands, a new secret comes from Rotate.
  const wiped = created !== null && secret === null && !noSecret;
  return (
    <>
    <Drawer resizeKey="mail-hook-new" overlayId="mail-hook-new" size="md" isOpen onOpenChange={(o) => (o ? undefined : onClose())} title={t('hook.add')} busy={add.running}
      // While the create is out too: its answer carries the secret shown once, so the form stays to show it.
      guardParams={NEW_PARAM}
      // Typed settings, or the signing secret shown once: a close other than Done asks first, so neither goes by accident.
      dirty={secret !== null || (!finished && (url !== '' || Boolean(picked) || kind !== 'incoming' || target !== 'external' || port !== 8080 || path !== '/' || mbs.length > 0 || everyRealm || timeout !== 5000 || onTimeout !== 'tempfail'))}
      reasonIcon="info" reason={finished || add.held.length > 0 ? undefined : why}
      {...(secret !== null ? { discardText: t('hook.secretCloseAsk'), discardLabel: t('hook.secretCloseNow') } : {})}
      // Once the webhook is made there is nothing to cancel: Done (or the way to its page) is the one button.
      {...(finished ? { cancel: false } : {})}
      primary={finished ? (
        // Without its secret the next step is Rotate secret, on the hook's own page (in the drawer's place in history).
        (noSecret || wiped) && made ? <Button variant="primary" onPress={() => go(`/mail/hooks/${encodeURIComponent(made)}`, { replace: true })}>{t('hook.openToRotate')}</Button> : <Button variant="primary" onPress={onClose}>{t('addr.done')}</Button>
      ) : (
        <Button variant="primary" busy={add.running} isDisabled={!ready || presendOff || add.held.length > 0} disabledReason={add.held.length > 0 ? t('held.create') : why} onPress={() => void submit()}>{t('hook.create')}</Button>
      )}
    >
      <HeldWrites write={add} text={t('held.hookCreate')} overlay="mail-hook-held" />
      {secret ? (
        <SecretField label={t('hook.secret')} value={secret} once description={t('hook.secretOnce')} onWipe={() => setSecret(null)} />
      ) : noSecret ? (
        <Band tone="warn" icon="warn" /* noDetails: the webhook was made; only its secret is missing from the answer */>{t('hook.noSecret')}</Band>
      ) : wiped ? (
        <Band tone="neutral" icon="info" /* noDetails: the webhook was made; its secret is no longer shown here */>{t('hook.secretWiped')}</Band>
      ) : (
        <>
          <FormSection>
            <RadioGroup variant="cards" label={t('hook.kindLabel')} value={kind} onChange={setKind}
              options={HOOK_KINDS.map((k) => ({ value: k, label: t(`hook.kind.${k}`), description: k === 'presend' && sendingNone ? noSendWords : t(`hook.kindHelp.${k}`), ...(k === 'presend' && sendingNone ? { isDisabled: true } : {}) }))} />
          </FormSection>
          <TargetFields kind={kind} target={target} setTarget={setTarget} url={url} setUrl={setUrl} computer={computer} setComputer={setComputer} port={port} setPort={setPort} path={path} setPath={setPath}
            mbs={mbs} setMbs={setMbs} everyRealm={everyRealm} setEveryRealm={setEveryRealm} timeout={timeout} setTimeoutMs={setTimeoutMs} onTimeout={onTimeout} setOnTimeout={setOnTimeout} computerTargets={computerTargets} inDrawer keep={keep} addComputer={adding.add} />
        </>
      )}
    </Drawer>
    <Beside panel={adding.panel} />
    </>
  );
}

/** Edit where a hook sends, which mailboxes it covers and its timeout (its kind stays). */
function EditHook({ h, onClose }: { h: Hook & { readonly targetKind: HookVars['target']; readonly onTimeout: HookOnTimeout }; onClose: () => void }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  // Edits carried through Show all realms (the drawer stays in the address as ?edit=1) start where the person left them.
  const draft = useCarried(`edit:${h.id}`);
  const [target, setTarget] = useState<HookVars['target']>(draft.target ?? h.targetKind);
  const [url, setUrl] = useState(draft.url ?? h.url ?? '');
  const [computer, setComputer] = useState<string | undefined>('computer' in draft ? draft.computer : (h.computerId ?? undefined));
  const [port, setPort] = useState<number>(draft.port ?? h.port ?? 8080);
  const [path, setPath] = useState(draft.path ?? h.path ?? '/');
  const [mbs, setMbs] = useState<string[]>([...(draft.mbs ?? h.mailboxIds)]);
  // A webhook saved with no mailboxes already covers every realm: that choice starts made.
  const [everyRealm, setEveryRealm] = useState(h.mailboxIds.length === 0);
  const [timeout, setTimeoutMs] = useState(draft.timeout ?? h.timeoutMs);
  const [onTimeout, setOnTimeout] = useState<HookOnTimeout>(draft.onTimeout ?? h.onTimeout);
  // The saved address's query (a token can ride there) stays dots until the person asks to see or change it; only while
  // the fields still hold the saved values, so typing a new query never turns the field read-only under the person.
  const [shown, setShown] = useState(draft.shown ?? false);
  const adding = useNewComputer(setComputer);
  const keep = () => carry(`edit:${h.id}`, { target, url, computer, port, path, mbs, timeout, onTimeout, shown });
  const shell = useShellData();
  const setW = useWrite<{ id: string; patch: Record<string, unknown> }>('hookEdit');
  // A webhook paused because its computer is gone takes a new target and resumes in the same save: the API keeps the
  // pause reason of an edit that sends no state, and Resume stays off while that reason stands.
  const resumeW = useWrite<{ id: string; state: 'active'; patch: Record<string, unknown> }>('hookSet');
  // Only what changed is sent: a timeout-only edit carries no target or mailboxes.
  const patch = hookPatch(h, { target, url, computer, port, path, mailboxIds: mbs, timeoutMs: timeout, onTimeout });
  // A target that is sent must be one to send to. The saved computer is kept as it is (a port or path edit sends it
  // again): it may be in another realm, past the first computers the shell lists, or that list may still be reading,
  // and the API checks it across the account. Only a gone computer (blank in the picker: a port or path edit would send
  // it again) or one the person picked must be among this person's computers. A saved target that is kept is not sent,
  // so it never holds Save back.
  const savedComputer = h.pauseReason !== 'target_gone' && computer !== undefined && computer === (h.computerId ?? undefined);
  const ready = !('target_kind' in patch) || (targetReady(target, url, computer, port) && (target !== 'computer' || savedComputer || shell.computers.some((c) => c.id === computer)));
  const unchanged = Object.keys(patch).length === 0;
  const revive = h.pauseReason === 'target_gone' && 'target_kind' in patch;
  const held = setW.held.length > 0 || resumeW.held.length > 0;
  // A new target or a wider mailbox list also needs send; narrowing and timeout edits need manage only.
  const why = (hookPatchWidens(h, patch) ? hookOff(t, ctx) : hookManageOff(t, ctx)) ?? (held ? t('held.setting') : undefined);
  // What the target or the mailboxes still need, in words on the drawer (touch has no hover).
  const scope = scopeNeed(t, !ctx.realmLimited && shell.realmId !== 'all', mbs, everyRealm);
  const need = ready ? scope : targetNeed(t, target, url, shell.computers.length, shell.computersRead);
  const save = async () => {
    const r = revive ? await resumeW.run({ id: h.id, state: 'active', patch }) : await setW.run({ id: h.id, patch });
    if (tell(t, t('hook.setFailed'), r, () => (revive ? resumeW : setW).check())) onClose();
  };
  return (
    <>
    <Drawer resizeKey="mail-hook-edit" overlayId="mail-hook-edit" size="md" isOpen onOpenChange={(o) => (o ? undefined : onClose())} title={t('hook.edit')} dirty={!unchanged} busy={setW.running || resumeW.running}
      {...(setW.running || resumeW.running ? {} : { guardParams: EDIT_PARAM })}
      // The footer's words and the button's reason are one, in one order.
      reasonIcon="info" reason={held ? undefined : (why ?? need ?? (unchanged ? t('box.unchanged') : undefined))}
      primary={<Button variant="primary" busy={setW.running || resumeW.running} isDisabled={!ready || scope !== undefined || unchanged || why !== undefined} disabledReason={why ?? need ?? (unchanged ? t('box.unchanged') : undefined)} onPress={() => void save()}>{t(revive ? 'hook.saveResume' : 'hook.save')}</Button>}
    >
      <HeldWrites write={setW} text={t('held.setting')} overlay="mail-hookedit-held" />
      <HeldWrites write={resumeW} text={t('held.setting')} overlay="mail-hookeditresume-held" />
        <TargetFields kind={h.kind} target={target} setTarget={setTarget} url={url} setUrl={setUrl} computer={computer} setComputer={setComputer} port={port} setPort={setPort} path={path} setPath={setPath}
          mbs={mbs} setMbs={setMbs} everyRealm={everyRealm} setEveryRealm={setEveryRealm} timeout={timeout} setTimeoutMs={setTimeoutMs} onTimeout={onTimeout} setOnTimeout={setOnTimeout} computerTargets={ctx.usage?.computerHooks === true || h.targetKind === 'computer'} hideQuery={!shown && url === (h.url ?? '') && path === (h.path ?? '/')} onShowQuery={() => setShown(true)} inDrawer keep={keep} addComputer={adding.add} savedMbs={h.mailboxIds} />
    </Drawer>
    <Beside panel={adding.panel} />
    </>
  );
}

/** The delivery log, one cursor page after the other as the person asks for more. */
function useDeliveryLog(id: string, result: string | undefined, enabled: boolean, want: number) {
  const base = JSON.stringify([id, result ?? null]);
  const [st, setSt] = useState<{ base: string; cursors: (string | undefined)[] }>({ base, cursors: [undefined] });
  const cursors = st.base === base ? st.cursors : [undefined];
  const qs = source.useQueries<Paged<HookDelivery>, { id: string; result?: string; cursor?: string }>('hookDeliveries', cursors.map((c) => ({ id, result, cursor: c })), { enabled });
  const next = qs[qs.length - 1]?.data?.next ?? null;
  useEffect(() => {
    if (st.base !== base) setSt({ base, cursors: [undefined] });
    else if (next && cursors.length < want && !st.cursors.includes(next)) setSt({ base, cursors: [...st.cursors, next] });
  }, [base, next, st, want, cursors.length]);
  const loaded = qs.filter((q) => q.data);
  const rows = useJoinedPages<HookDelivery>(loaded);
  return {
    // The pages read so far stay on screen when a later one fails.
    rows: qs[0]?.data ? rows : undefined,
    hasMore: next !== null,
    isLoading: qs.some((q) => q.isPending),
    error: qs.find((q) => q.error)?.error ?? undefined,
    refetch: () => qs.forEach((q) => void q.refetch()),
  };
}

export function HookDetail({ id }: { id: string }) {
  const t = useStrings(strings);
  const go = useGo();
  const deleted = useWhileShown(() => go('/mail/hooks'));
  const ctx = useMailCtx();
  const q = source.useQuery<Hook, string>('hook', id);
  const { computers, realmId: shellRealm } = useShellData();
  const [tab, setTab] = useSearchParam('tab');
  // The tab shown now and whether this page is still open, read when a rotation's answer arrives (not when it was asked).
  const tabNow = useRef(tab);
  useEffect(() => {
    tabNow.current = tab;
  }, [tab]);
  const open = useRef(true);
  useEffect(() => () => void (open.current = false), []);
  const [result, setResult] = useSearchParam('result');
  const [testId, setTestId] = useState<string | null>(null);
  const [testDone, setTestDone] = useState<HookDelivery | null>(null);
  const [testLate, setTestLate] = useState(false);
  // Whether the person still follows the last test: dismissing its band ends the follow (no polling, no band again).
  const [testShown, setTestShown] = useState(false);
  const [secret, setSecret] = useState<string | null>(null);
  // The new secret is shown once: the lock, a hidden page or a route change drops it, and so does leaving Settings
  // (a rotation confirmed from another tab arrives together with the move to Settings, so it is kept).
  useWipeOn(() => setSecret(null));
  const tabSeen = useRef(tab);
  useEffect(() => {
    if (tabSeen.current === tab) return;
    tabSeen.current = tab;
    if (tab && tab !== 'settings') setSecret(null);
  }, [tab]);
  const [rotating, setRotating] = useState(false);
  const [removing, setRemoving] = useState(false);
  // Edit is kept in the address (?edit=1), as New webhook is: Show all realms inside it switches the realm through the
  // shell's ?open_realm=all, and the same drawer opens again with what was typed.
  const [editParam, openEdit, closeEditParam] = useDrawerParam('edit');
  const editing = editParam === '1';
  const setEditing = (on: boolean) => {
    if (on) return openEdit('1');
    dropCarried();
    closeEditParam();
  };
  // The whole web address of the webhook, query included: shown only on the person's Show.
  const [wholeUrl, setWholeUrl] = useState(false);
  const setW = useWrite<{ id: string; state: 'active' | 'paused' }>('hookSet');
  const rotate = useWrite<{ id: string; last4: string | null }, string | null>('hookRotate');
  const test = useWrite<string, string | null>('hookTest');
  const removeW = useWrite<string>('hookRemove');
  // The test delivery, polled while its outcome is still pending, for at most a minute.
  const waiting = testShown && testId !== null && testDone === null && !testLate;
  const poll = source.useQuery<Paged<HookDelivery>, { id: string; delivery?: string }>('hookDeliveries', { id, delivery: testId ?? undefined }, { enabled: waiting, refetchInterval: waiting ? 1500 : false });
  useEffect(() => {
    const d = poll.data?.items[0];
    if (testId && d && d.id === testId && d.result !== 'pending') setTestDone(d);
  }, [poll.data, testId]);
  // Once the test has its outcome (or the wait ended), the log and the webhook's state are read again, so the new row
  // and a state the test changed (failing, active again) show without a reload.
  const settled = testDone !== null || testLate;
  useEffect(() => {
    if (settled) void invalidate(['hookDeliveries', 'hook']);
  }, [settled]);
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => setTestLate(true), TEST_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting, testId]);
  // The log is read newest first, a page at a time, and the read takes no sort: no header offers one.
  const dcols = useMemo(
    () => [
      dcol.accessor((r) => r.at ?? 0, { id: 'at', enableSorting: false, header: t('col.when'), meta: { width: '200px' }, cell: (c) => (c.getValue() ? formatDateTime(c.getValue()) : '') }),
      dcol.accessor('result', { enableSorting: false, header: t('col.result'), meta: { width: '180px', priority: 1 }, cell: (c) => <StatusPill tone={outcomeTone(c.getValue())} dot>{t(`hook.result.${c.getValue()}`)}</StatusPill> }),
      dcol.accessor((r) => r.status ?? 0, { id: 'status', enableSorting: false, header: t('col.http'), meta: { width: '80px', priority: 3, align: 'end' }, cell: (c) => (c.getValue() || '') }),
      // No time measured (no answer came back): blank, never "0 ms".
      dcol.accessor((r) => r.latencyMs ?? -1, { id: 'latency', enableSorting: false, header: t('col.latency'), meta: { width: '100px', priority: 4, align: 'end' }, cell: (c) => (c.row.original.latencyMs === null ? '' : t('hook.ms', { ms: formatNumber(c.row.original.latencyMs) })) }),
      dcol.accessor((r) => (r.test ? t('hook.test') : r.decision ? t(decisionKey(r.decision)) : ''), { id: 'note', enableSorting: false, header: t('col.note'), meta: { priority: 4 } }),
    ],
    [t],
  );
  const [want, setWant] = useState(1);
  const log = useDeliveryLog(id, result || undefined, tab === 'deliveries', want);
  const dview = useDataView<HookDelivery>({
    rows: log.rows,
    columns: dcols,
    getRowId: (r) => r.id,
    search: false,
    filters: [{ id: 'result', label: t('col.result'), value: (r) => r.result, options: HOOK_OUTCOMES.map((x) => ({ value: x, label: t(`hook.result.${x}`) })) }],
    more: true,
    server: { hasMore: log.hasMore, isLoading: log.isLoading, error: log.error },
  });
  useEffect(() => {
    if (dview.page !== want) setWant(dview.page);
  }, [dview.page, want]);
  useEffect(() => {
    const r = dview.query.filters.result;
    if ((r || undefined) !== (result || undefined)) setResult(r || undefined, { replace: true });
  }, [dview.query.filters.result]); // eslint-disable-line react-hooks/exhaustive-deps -- mirrors the filter into the read
  // The way back to the list is there while the webhook loads or when it did not (a phone hides the section strip here,
  // and its trail folds to "‹ Webhooks", drawn only with an item after it).
  const crumbs = [{ label: t('tab.hooks'), href: '/mail/hooks' }, { label: t('hook.one') }];
  if (q.isPending) return <DetailPage header={{ title: t('tab.hooks'), breadcrumbs: crumbs }} state={{ kind: 'loading' }}>{null}</DetailPage>;
  if (q.error || !q.data) return <DetailPage header={{ title: t('tab.hooks'), breadcrumbs: crumbs }} state={{ kind: 'failed', error: q.error, onRetry: () => void q.refetch() }}>{null}</DetailPage>;
  const h = q.data;
  const hasQuery = (h.targetKind === 'external' && maskUrlQuery(h.url ?? '') !== (h.url ?? '')) || (h.targetKind === 'computer' && /[?#]/.test(h.path ?? ''));
  // Pause, test, delete and narrowing edits need manage; resume, rotate and widening edits also need send (the drawer
  // checks its own patch).
  const off = hookOff(t, ctx);
  const manageOff = hookManageOff(t, ctx);
  const manageOnly = manageOff === undefined;
  const resuming = h.state === 'paused';
  // Resuming a computer webhook while those are switched off would be refused: say why instead, as the target picker does.
  const computerOff = h.targetKind === 'computer' && ctx.usage?.computerHooks === false ? t('rollout.computerHooks') : undefined;
  // A computer that is no longer yours cannot take the webhook again: the way forward is a new target (Edit).
  const goneOff = h.pauseReason === 'target_gone' ? t('hook.editFirst') : undefined;
  const toggleOff = resuming ? (off ?? computerOff ?? goneOff) : manageOff;
  // Edit is in reach (the header, and the bands that need it): only what this key may do, and a target or timeout choice
  // this page knows.
  const editable = h.targetKind !== 'other' && h.onTimeout !== 'other' && manageOnly;
  const editNow = editable ? <TextButton onPress={() => setEditing(true)}>{t('hook.edit')}</TextButton> : undefined;
  // A failing hook can be tested (that is how its owner sees it work again); a paused one cannot.
  const testable = h.state === 'active' || h.state === 'failing';
  const calls = ctx.usage?.items.get('hook_calls_per_day');
  const hiddenBoxes = !ctx.realmLimited && shellRealm !== 'all' && ctx.mailboxes !== undefined && h.mailboxIds.some((m) => !ctx.mailboxes!.some((x) => x.id === m));
  const callsOff = limitReason(t, ctx.usage, 'hook_calls_per_day');
  const sendTest = async () => {
    setTestDone(null);
    setTestLate(false);
    setTestId(null);
    setTestShown(true);
    const r = await test.run(h.id);
    if (tell(t, t('hook.testFailed'), r) && r.data) setTestId(r.data);
  };
  const doRotate = () => {
    setRotating(false);
    void rotate.run({ id: h.id, last4: h.secretLast4 }).then((r) => {
      if (!(tell(t, t('hook.setFailed'), r, () => rotate.check()) && r.data)) return;
      setSecret(r.data);
      // The new secret is shown once, on the Settings tab: a rotation confirmed from another tab goes there, so it is seen.
      if (open.current && tabNow.current && tabNow.current !== 'settings') setTab(undefined, { replace: true });
    });
  };
  return (
    <>
      <DetailPage
        header={{
          // The title is the short name (the host of an outside address); "Sends to" below is the one full readout.
          title: targetName(t, h, computers),
          breadcrumbs: [{ label: t('tab.hooks'), href: '/mail/hooks' }, { label: targetName(t, h, computers), literal: true }],
          meta: <StatusPill tone={stateTone(h.state)} dot>{t(`hook.state.${h.state}`)}</StatusPill>,
          actions: (
            <Button size="sm" icon="send" busy={test.running || waiting} isDisabled={!manageOnly || !testable || callsOff !== undefined} disabledReason={manageOff ?? callsOff ?? (!testable ? t('hook.testActiveOnly') : undefined)} onPress={() => void sendTest()}>
              {t('hook.sendTest')}
            </Button>
          ),
        }}
        menu={[
          { id: 'toggle', label: t(resuming ? 'hook.resume' : 'hook.pause'), icon: resuming ? 'play' : 'pause', isDisabled: toggleOff !== undefined, disabledReason: toggleOff, onAction: () => void setW.run({ id: h.id, state: resuming ? 'active' : 'paused' }).then((r) => tell(t, t('hook.setFailed'), r, () => setW.check())) },
          ...(editable ? [{ id: 'edit', label: t('hook.edit'), icon: 'pen' as const, opens: true, onAction: () => setEditing(true) }] : []),
          ...(off !== undefined ? [] : [{ id: 'rotate', label: t('hook.rotate'), opens: true, onAction: () => setRotating(true) }]),
          ...(manageOnly ? [{ id: 'remove', label: t('hook.remove'), tone: 'danger' as const, opens: true, onAction: () => setRemoving(true) }] : []),
        ]}
        banner={
          <>
            <HeldWrites write={setW} text={t('held.setting')} overlay="mail-hookset-held" />
            <HeldWrites write={rotate} text={t('held.rotate')} overlay="mail-hookrotate-held" />
            <HeldWrites write={removeW} text={t('held.hookRemove')} overlay="mail-hookremove-held" />
            <HeldWrites write={test} text={t('held.test')} dismissOnly />
            <StoppedBand />
            {h.pauseReason === 'target_gone' && <Band tone="warn" /* noDetails: a state of the account or address, not a failed request */ icon="warn" actions={editNow}>{t('hook.targetGone')}</Band>}
            {h.state === 'failing' && <Band tone="warn" /* noDetails: a state of the account or address, not a failed request */ icon="warn" actions={editNow}>{t('hook.failing')}</Band>}
            {waiting ? <Band tone="neutral" /* noDetails: the test is on its way; nothing failed */>{t('hook.testWaiting')}</Band> : null}
            {testShown && testLate && testDone === null ? <Band tone="warn" icon="warn" onDismiss={() => setTestShown(false)} /* noDetails: no outcome came back in time; the log shows it when it does */>{t('hook.testLate')}</Band> : null}
            {testShown && testDone !== null ? (
              testDone.result === 'ok' ? (
                <Outcome outcome="done" variant="block" doneText={t('hook.testOk', { ms: formatNumber(testDone.latencyMs ?? 0) })} onDismiss={() => setTestShown(false)} />
              ) : (
                <Outcome outcome="failed" variant="block" detail={testDone.status !== null ? t('hook.testBadStatus', { result: hookResultWords(t, testDone.result), status: String(testDone.status) }) : t('hook.testBad', { result: hookResultWords(t, testDone.result) })} onDismiss={() => setTestShown(false)} {...(manageOnly && testable && callsOff === undefined ? { onRetry: () => void sendTest() } : {})} /* noDetails: the test delivery's own result is the detail; there is no rejection */ />
              )
            ) : null}
          </>
        }
        tabParam="tab"
        tabs={[
          {
            id: 'settings',
            label: t('hook.tab.settings'),
            content: (
              <Stack gap={4}>
                {/* The new secret is shown once: first on the tab, so it is never below the fold. */}
                {secret && <SecretField label={t('hook.secret')} value={secret} once description={t('hook.secretOnce')} onWipe={() => setSecret(null)} />}
                {/* Rows in reading order, the address first and whole: a long one wraps beside its name. The tab names the card. */}
                <AnatomySection id="mail-hook-facts" title={t('hook.one')} headless state={{ kind: 'ready' }}>
                <Facts
                  layout="plain"
                  columns={1}
                  label={t('hook.one')}
                  items={[
                    // The whole address, where it wraps: the page title is one line and cuts a long one. Plain text, never a
                    // link (a fragment, so the kit does not link it): opening it in a browser would call the program.
                    {
                      label: t('col.target'),
                      // The query is dotted out at rest (screen shares, screenshots); Show reveals it on purpose.
                      value: hasQuery ? <><Breakable text={targetText(t, h, computers, wholeUrl)} /> <TextButton onPress={() => setWholeUrl((x) => !x)}>{t(wholeUrl ? 'hook.urlHide' : 'hook.urlShow')}</TextButton></> : <Breakable text={targetText(t, h, computers)} />,
                    },
                    { label: t('hook.kindLabel'), value: t(`hook.kind.${h.kind}`) },
                    { label: t('col.scope'), value: h.mailboxIds.length === 0 ? t('hook.allMailboxes') : h.mailboxIds.map((m) => ctx.mailboxes?.find((x) => x.id === m)?.address ?? t('hook.otherMailbox')).join(', ') },
                    ...(hookDecides(h.kind)
                      ? [
                          { label: t('hook.timeout'), value: t('hook.ms', { ms: formatNumber(h.timeoutMs) }) },
                          { label: t('hook.onTimeout'), value: h.kind === 'presend' ? t('hook.onTimeout.presend') : t(`hook.onTimeout.${h.onTimeout}`) },
                        ]
                      : []),
                    { label: t('hook.secret'), value: h.secretLast4 ? t('hook.secretEnds', { last: h.secretLast4 }) : t('hook.secretUnknown') },
                    { label: t('hook.calls'), value: calls?.used === undefined ? t('usage.unknown') : t('usage.of', { used: formatNumber(calls.used), max: formatNumber(calls.max ?? 0) }) },
                  ]}
                />
                </AnatomySection>
                {/* Mailboxes in other realms read as "A mailbox you can't see here": said, with the way to them. */}
                {hiddenBoxes ? <Stack gap={1}><Notice level="calm">{t('hook.otherRealms')}</Notice><Row><ShowAllRealms /></Row></Stack> : null}
              </Stack>
            ),
          },
          {
            id: 'deliveries',
            label: t('hook.tab.deliveries'),
            content: (
              <AnatomySection id="mail-hook-log" title={t('hook.logTitle')} state={{ kind: 'ready' }} flush>
                <DataTable fill={false} label={t('hook.tab.deliveries')} countLabel={(n) => t('hook.deliveryCount', { count: n })} columns={dcols} view={dview} onRetry={() => log.refetch()} onRefresh={() => log.refetch()} noMatch={t('hook.noMatch')} storageKey="mail-hook-log" empty={<EmptyState icon="link" title={t('hook.noDeliveries')} size="compact" />} />
              </AnatomySection>
            ),
          },
        ]}
      />
      {/* The overlays sit beside the page: a page with tabs shows only its tabs' content, never its children. */}
      {editing && h.targetKind !== 'other' && h.onTimeout !== 'other' && <EditHook h={{ ...h, targetKind: h.targetKind, onTimeout: h.onTimeout }} onClose={() => setEditing(false)} />}
      <ConfirmDialog overlayId="mail-hooks-confirm-1" confirmIcon="key"
        tone="danger"
        isOpen={rotating}
        onOpenChange={setRotating}
        title={t('hook.rotateTitle')}
        body={t('hook.rotateBody')}
        confirmLabel={t('hook.rotateGo')}
        onConfirm={doRotate}
      />
      <ConfirmDialog overlayId="mail-hooks-confirm-2" confirmIcon="trash"
        tone="danger"
        isOpen={removing}
        onOpenChange={setRemoving}
        title={t('hook.removeTitle')}
        body={t('hook.removeBody')}
        confirmLabel={t('hook.remove')}
        onConfirm={() => {
          setRemoving(false);
          void removeW.run(h.id).then((r) => {
            if (tell(t, t('hook.setFailed'), r, () => removeW.check())) deleted();
          });
        }}
      />
    </>
  );
}
