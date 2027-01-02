// AI → Settings → Connections → GitHub accounts: the realm's linked accounts on the top bar's
// computer, which one is in use and whether GitHub still accepts it; add one with a device code or a token, switch the one in use, log
// one out. No session is needed: it loads at once. Every change is sent once; a lost answer is "may have gone through" with
// Check again (a status read, nothing sent) until the account list shows it, or Stop waiting; a sign-in's until the person says that
// what is new in the list is theirs. Logging out says what it
// cannot reach: copies of the token in stopped computers or in folders no open chat uses stay until revoked on GitHub.
// github.com only (no GitHub Enterprise Server host yet). Mounted in Connections by the /ai routes.
import { Band, Button, CellLines, ConfirmDialog, CopyField, DataTable, Dialog, EmptyState, Icon, IconButton, InfoTip, LinkButton, MarkCell, Outcome, Row, RowNote, SecretInput, SegmentedControl, SettingGroup, SettingRow, SettingSwitch, Spinner, Stack, StatusPill, StepList, createColumnHelper, useDataView, useStrings, type RowActionEntry, type Tone } from '@kit';
import { Area } from '@kit/look';
import { FEW, Thing, Things } from '../Things';
import { refusal, useCurrentComputer } from '@core';
import { useRowWindows, useSettingsWindow } from '../useSettingsWindow';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { type AccountsPlace, type GitHubAt, pickAccountsPlace, useAccountsPlace, useActivate, useDeviceLogin, useGitHubAt, useGitHubStatus, useLateResult, useLogout, useLogouts, useTokenLogin, gotNoCode, noCodeAt } from './data';
import { LEAD, LIST_NAME, TABLE_NAME } from '../../auto/nameColumns';
import { factsFor, newAccounts, tokenOf, type GhAccount, type GhStatus, type Health } from './logic';
import { ChooseRealm } from '@app/PickRealm';
import { useTargetName } from '../../useTargetName';
import strings from './strings.en.json';

type T = ReturnType<typeof useStrings<typeof strings>>;
const HEALTH_TONE: Record<Exclude<Health, 'none'>, Tone> = { ok: 'ok', invalid: 'danger', forbidden: 'warn', unchecked: 'neutral' };
const FAIL_WORDS: Record<string, 'add.expired' | 'add.denied' | 'add.rejected'> = {
  github_login_expired: 'add.expired',
  github_login_denied: 'add.denied',
  github_token_rejected: 'add.rejected',
};

/** The same for a token: what the agent said about the one sent. */
const TOKEN_FAIL_WORDS: Record<string, 'tok.rejected' | 'tok.unchecked'> = { github_token_rejected: 'tok.rejected', bad_request: 'tok.unchecked' };
/** GitHub's own page for a classic token, with the rights the agent's sign-in with a code asks for ticked. */
const TOKEN_PAGE = 'https://github.com/settings/tokens/new?description=Hoody&scopes=repo,read:org,workflow';
type Way = 'code' | 'token';

/** Show the chosen place, its GitHub accounts and the device sign-in flow. */
export default function GitHubAccounts() {
  const t = useStrings(strings);
  const at = useGitHubAt();
  const computer = useCurrentComputer();
  const place = at ? `${at.target.container.id}\u0000${at.realm}` : null;
  // The add dialog belongs to one computer and place: another one closes it (its flow is that place's).
  const [adding, setAdding] = useState<string | null>(null);
  const open = place !== null && adding === place;
  // The place whose sign-in is out (a code asked for, a wait, or one held unknown): its Add waits for it.
  const [flowOut, setFlowOut] = useState<string | null>(null);
  const startAdd = useSettingsWindow('github-add', open, place !== null && flowOut !== place,
    () => setAdding(place), () => setAdding(null));
  const onFlowOut = useCallback((out: boolean) => setFlowOut((p) => (out ? place : p === place ? null : p)), [place]);
  return (
    <Area
      title={t('title')}
      // Where the accounts are for, in the head beside its action: a choice of view, not a row of its own.
      tools={computer ? <PlacePick t={t} /> : undefined}
      action={at ? <AddStart at={at} t={t} waits={flowOut === place} onPress={startAdd} /> : undefined}
    >
      <Stack gap={4}>
        {at ? (
          <Accounts key={place ?? ''} at={at} t={t} adding={open} onAdding={(o) => setAdding(o ? place : null)} onFlowOut={onFlowOut} />
        ) : computer ? (
          // A computer is shown, so the realm is All realms: ask for a realm; otherwise ask for a computer.
          <ChooseRealm title={t('allRealms.title')} body={t('allRealms.body')} />
        ) : (
          <EmptyState icon="github" title={t('title')} body={t('noComputer')} size="sm" />
        )}
      </Stack>
    </Area>
  );
}

/** The section's one head action: the add flow needs the accounts read, so none before it (a failed read offers Try again,
 *  never Add). While a sign-in of this place is out it waits, and says so: its lines are in the section. Its own component:
 *  the status read exists only with a computer and one place. */
function AddStart({ at, t, waits, onPress }: { at: GitHubAt; t: T; waits: boolean; onPress: () => void }) {
  const status = useGitHubStatus(at);
  if (status.data === undefined || status.error) return null;
  // An answer that did not list the accounts: the add flow needs the list, so Add waits for a read that has one.
  const unread = !status.data.known;
  const off = waits || unread;
  // The page's one accent, and only while there is no account: then adding one is what the page waits for.
  return (
    <>
      {inOneList(status.data) ? <IconButton icon="reload" label={t('unknown.retry')} isDisabled={status.isFetching} onPress={() => void status.refetch()} /> : null}
      <Button variant={status.data.known && status.data.accounts.length === 0 ? 'primary' : 'secondary'} icon="plus" isDisabled={off} {...(off ? { disabledReason: t(waits ? 'add.waits' : 'unknown.addWaits') } : {})} onPress={onPress}>{t('add.start')}</Button>
    </>
  );
}

const PAGE = 6;
/** A list that fits one page is drawn without a bar of its own: its Read again stands in the card's head. */
const inOneList = (s: GhStatus | undefined): boolean => s !== undefined && s.accounts.length > 0 && s.accounts.length <= PAGE;

// This realm or Global. Global is offered under any top-bar realm (data.ts useAccountsPlace);
// in a shared-access session it is off and the row's help says why (the help describes the choice).
function PlacePick({ t }: { t: T }) {
  const { globalOk, shown } = useAccountsPlace();
  const help = useId();
  const text = globalOk ? (shown === 'global' ? t('place.globalNote') : t('place.globalOk')) : t('place.globalOff');
  return (
    <>
      <span id={help} hidden>{text}</span>
      <SegmentedControl<AccountsPlace>
        label={t('place')}
        aria-describedby={help}
        items={[{ id: 'realm', label: t('place.realm') }, { id: 'global', label: t('place.global'), isDisabled: !globalOk }]}
        value={shown}
        onChange={pickAccountsPlace}
      />
      <InfoTip subject={t('place')} text={text} />
    </>
  );
}

/** Where the shown accounts live, for the add and log-out words. */
const placeWords = (at: GitHubAt, t: T): string => (at.realm === 'global' ? t('place.inGlobal') : t('place.inRealm'));

/** A log-out's state as its row's actions read it (busy sending, or held unknown). */
interface OutState { readonly busy: boolean; readonly held: boolean }
const OUT_IDLE: OutState = { busy: false, held: false };

const accountCol = createColumnHelper<GhAccount>();
/** The words under an account's name: its host when it is not github.com, and what GitHub answered about it. A logged-out
 *  row shows no health: those facts were read before the log-out. */
function helpOf(t: T, s: GhStatus | undefined, goneKeys: readonly string[], a: GhAccount): string {
  const facts = s && !goneKeys.includes(a.key) ? factsFor(s, a) : null;
  return [a.host !== 'github.com' ? a.host : '', facts ? t(`health.help.${facts.health}`) : '', facts?.noPush ? t('noPush') : ''].filter(Boolean).join(' ');
}

function Accounts({ at, t, adding, onAdding, onFlowOut }: { at: GitHubAt; t: T; adding: boolean; onAdding: (open: boolean) => void; onFlowOut: (out: boolean) => void }) {
  const status = useGitHubStatus(at);
  // One switch at a time on a computer: its outcome is the section's, not a row's, so it stays in view (with Check again and
  // Stop waiting) even when the account it names leaves the list.
  const use = useActivate(at);
  const [asked, setAsked] = useState<GhAccount | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  // Each account's log-out runner lives in its LogoutLine under the table (its held line shows there); the row's actions read
  // its state from here.
  const [outs, setOuts] = useState<Readonly<Record<string, OutState>>>({});
  const report = useCallback((key: string, st: OutState) => {
    setOuts((m) => (m[key]?.busy === st.busy && m[key]?.held === st.held ? m : { ...m, [key]: st }));
  }, []);
  // Log-outs of this computer and realm (data.ts useLogouts): a readable list without the key is the log-out done, whether its
  // answer came or a read proved it later (never inferred from a hold that went away: Stop waiting frees one too). Rows answered
  // done that a list read before the answer still shows are marked logged out with nothing offered, also after leaving and
  // coming back, until a readable list without the key drops them.
  const out = useLogouts(at);
  const s = status.data;
  const { retire } = out;
  useEffect(() => {
    if (!s?.known) return;
    const shown = s.accounts.map((a) => a.key);
    const logins = retire(shown);
    if (logins.length) setGone(logins[logins.length - 1]!);
    if (asked && !shown.includes(asked.key)) setAsked(null);
  }, [s, asked, retire]);
  const goneKeys = out.keys;
  // One state per account, said once: in use (and what is wrong with it, if anything), not in use, or logged out.
  const stateOf = useCallback((a: GhAccount) => {
    if (goneKeys.includes(a.key)) return <StatusPill tone="neutral">{t('logout.gone')}</StatusPill>;
    if (!a.active) return <StatusPill tone="neutral">{t('notActive')}</StatusPill>;
    const facts = s ? factsFor(s, a) : null;
    return <StatusPill tone={facts ? HEALTH_TONE[facts.health] : 'neutral'}>{t(facts && facts.health !== 'ok' ? `health.${facts.health}` : 'active')}</StatusPill>;
  }, [t, s, goneKeys]);
  // What agents may do with it, in words, while nothing is wrong with it.
  const mayOf = (a: GhAccount): string | undefined => {
    if (goneKeys.includes(a.key)) return undefined;
    if (!a.active) return t('may.later');
    const facts = s ? factsFor(s, a) : null;
    // Accepted, but GitHub named no rights for its token: whether agents can push is not known, so nothing is said of it.
    if (facts?.health === 'ok' && s?.repoScope !== true) return undefined;
    return facts && (facts.health === 'ok' || facts.health === 'unchecked') && !facts.noPush ? t('may.all') : undefined;
  };
  const columns = useMemo(() => [
    accountCol.accessor('login', {
      header: t('col.account'),
      meta: TABLE_NAME,
      cell: (c) => (
        <MarkCell weight="strong" mark={<Icon name="github" size="sm" />}>
          <CellLines>
            {c.row.original.login}
            {helpOf(t, s, goneKeys, c.row.original) && <RowNote>{helpOf(t, s, goneKeys, c.row.original)}</RowNote>}
          </CellLines>
        </MarkCell>
      ),
    }),
    accountCol.display({
      id: 'loginInList',
      header: t('col.account'),
      meta: LIST_NAME,
      cell: (c) => (
        <MarkCell weight="strong" gutter={false}>
          <CellLines>
            {c.row.original.login}
            {helpOf(t, s, goneKeys, c.row.original) && <RowNote>{helpOf(t, s, goneKeys, c.row.original)}</RowNote>}
          </CellLines>
        </MarkCell>
      ),
    }),
    accountCol.display({ id: 'mark', header: t('col.account'), meta: LEAD, cell: () => <Icon name="github" tone="muted" /> }),
    accountCol.display({
      id: 'state',
      header: t('col.state'),
      cell: (c) => stateOf(c.row.original),
      meta: { priority: 1, list: 'meta', listWraps: true },
    }),
  ], [t, s, goneKeys, stateOf]);
  const view = useDataView<GhAccount>({
    rows: s?.accounts,
    columns,
    getRowId: (a) => a.key,
    search: false,
    param: 'github',
    pageSize: PAGE,
    more: true,
    isLoading: status.isPending,
    error: status.error ?? undefined,
  });
  const useHeld = use.outcome?.kind === 'pending';
  const listed = !s || s.known;
  const heldLogin = String((use.held as { login?: unknown } | null)?.login ?? '');
  const actions = (a: GhAccount): readonly RowActionEntry[] => {
    const isGone = goneKeys.includes(a.key);
    const o = outs[a.key] ?? OUT_IDLE;
    const useOff = isGone || use.busy || useHeld || o.held;
    const outOff = isGone || o.held || o.busy;
    const why = (off: boolean) => (off ? { disabledReason: isGone ? t('reason.gone') : t('reason.busy') } : {});
    return [
      ...(a.active ? [] : [{ id: 'use', label: t('action.use'), inline: true, isDisabled: useOff, ...why(useOff), onAction: () => void use.run({ ...at, key: a.key, login: a.login }) }]),
      { id: 'logout', label: t('action.logout'), opens: true, tone: 'danger' as const, isDisabled: outOff, ...why(outOff), onAction: () => setAsked(a) },
    ];
  };
  const windowActions = useRowWindows('github', ['logout'], s?.accounts ?? [],
    (row) => row.key, actions, asked !== null, () => setAsked(null));
  return (
    <>
      {s?.known && s.accounts.length > 0 && s.accounts.length <= FEW && !status.error ? (
        <Things label={t('title')}>
          {s.accounts.map((a) => {
            const may = mayOf(a);
            const help = helpOf(t, s, goneKeys, a);
            // "Use this account" at the right edge says already that it is not in use; one logged out says so.
            const idle = !a.active && !goneKeys.includes(a.key);
            return (
              <Thing
                key={a.key}
                mark={<Icon name="github" />}
                name={a.login}
                text={a.login}
                says={may ?? help}
                {...(may && help ? { where: help } : {})}
                state={idle ? undefined : stateOf(a)}
                actions={windowActions(a)}
              />
            );
          })}
        </Things>
      ) : <DataTable<GhAccount>
        label={t('title')}
        fill={false}
        view={view}
        onRetry={() => void status.refetch()}
        onRefresh={() => void status.refetch()}
        countLabel={(n) => t('count', { count: n })}
        columns={columns}
        actions={windowActions}
        // An answer without a list is not "no account": it says the list was not read, offers the read again in place (the
        // empty table has no toolbar), and Add waits for a list.
        empty={
          <EmptyState
            icon={listed ? 'github' : 'warn'}
            title={t(listed ? 'empty.title' : 'unknown.title')}
            body={t(listed ? 'empty.body' : 'unknown.body')}
            size="sm"
            {...(listed ? {} : { action: <Button variant="secondary" size="sm" busy={status.isFetching} onPress={() => void status.refetch()}>{t('unknown.retry')}</Button> })}
          />
        }
        bare={inOneList(s)}
        noViewMenu
        sortParam={false}
      />}
      {s?.accounts.map((a) => <LogoutLine key={a.key} at={at} a={a} t={t} report={report} />)}
      {(useHeld || (use.outcome && use.outcome.kind !== 'done')) && (
        <Held runner={use} t={t} text={use.elsewhere ? t('use.heldElsewhere') : t('use.held', { login: heldLogin })} />
      )}
      {gone !== null && (
        <Outcome
          // noDetails: a done log-out has no rejection; the line says what may remain.
          outcome={{ kind: 'done' }}
          doneText={t('logout.done')}
          variant="block"
        />
      )}
      {asked && (
        <LogoutDialog
          at={at}
          a={asked}
          t={t}
          onClose={() => setAsked(null)}
          onSent={() => out.begin(asked.key, asked.login)}
          onDone={(key, login, n) => {
            // Its answer came: done now, whether or not a fresh list has come back yet.
            setGone(login);
            out.answered(key, n, true);
            setAsked(null);
          }}
          onFailed={(key, n) => out.answered(key, n, false)}
        />
      )}
      {s && <AddAccount at={at} s={s} t={t} open={adding} onOpen={onAdding} onFlowOut={onFlowOut} />}
    </>
  );
}

type Use = ReturnType<typeof useActivate>;
/** One account's log-out runner: its held line (Check again, Stop waiting) under the table, its state for the row's actions. */
function LogoutLine({ at, a, t, report }: { at: GitHubAt; a: GhAccount; t: T; report: (key: string, st: OutState) => void }) {
  const out = useLogout(at, a.key);
  const held = out.outcome?.kind === 'pending';
  const busy = out.busy;
  useEffect(() => { report(a.key, { busy, held }); }, [report, a.key, busy, held]);
  return held ? <Held runner={out} t={t} text={out.elsewhere ? t('use.heldElsewhere') : t('logout.held', { login: a.login })} /> : null;
}

type Runner = Use;
/** One change's outcome line: unknown with Check again and Stop waiting (after a warning), or its refusal. */
function Held({ runner, t, text }: { runner: Runner; t: T; text: string }) {
  const [asked, setAsked] = useState(false);
  const held = runner.outcome?.kind === 'pending';
  return (
    <>
      <Outcome outcome={runner.outcome} onCheck={held ? runner.check : undefined} detail={held ? text : undefined} error={refusal(runner.outcome)} />
      {held && !runner.elsewhere && (
        <Button size="sm" variant="ghost" onPress={() => setAsked(true)}>{t('dismiss')}</Button>
      )}
      <StopTracking t={t} isOpen={asked} onOpenChange={setAsked} onConfirm={() => void runner.dismiss()} />
    </>
  );
}

/** The question before a held change stops being tracked: the one such dialog of the section, whichever change asks. */
function StopTracking({ t, isOpen, onOpenChange, onConfirm }: { t: T; isOpen: boolean; onOpenChange: (open: boolean) => void; onConfirm: () => void }) {
  return (
    <ConfirmDialog sign="account"
      overlayId="ai-github-stop-waiting"
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('dismiss.title')}
      body={t('dismiss.body')}
      confirmLabel={t('dismiss')}
      onConfirm={() => { onOpenChange(false); onConfirm(); }}
    />
  );
}

function LogoutDialog({ at, a, t, onClose, onSent, onDone, onFailed }: {
  at: GitHubAt; a: GhAccount; t: T; onClose: () => void; onSent: () => number;
  onDone: (key: string, login: string, n: number) => void; onFailed: (key: string, n: number) => void;
}) {
  const out = useLogout(at, a.key);
  return (
    <ConfirmDialog sign="account"
      overlayId="ai-github-logout"
      isOpen
      onOpenChange={(open) => { if (!open) onClose(); }}
      tone="danger"
      title={t('logout.title', { login: a.login })}
      body={a.active ? `${t('logout.body', { login: a.login, place: placeWords(at, t) })} ${t('logout.bodyActive')}` : t('logout.body', { login: a.login, place: placeWords(at, t) })}
      confirmLabel={t('logout.confirm')}
      busy={out.busy}
      outcome={out.outcome?.kind === 'done' ? undefined : out.outcome}
      onCheck={out.outcome?.kind === 'pending' ? out.check : undefined}
      confirmDisabled={out.busy || out.outcome?.kind === 'pending'}
      onConfirm={() => {
        const n = onSent();
        // A refused log-out did nothing: it is no longer one to show as done when the list lacks the key.
        void out.run({ ...at, key: a.key, login: a.login }).then((r) => {
          if (r.outcome === 'done') onDone(a.key, a.login, n);
          else if (r.outcome === 'failed') onFailed(a.key, n);
        });
      }}
    />
  );
}

function AddAccount({ at, s, t, open, onOpen, onFlowOut }: { at: GitHubAt; s: GhStatus; t: T; open: boolean; onOpen: (open: boolean) => void; onFlowOut: (out: boolean) => void }) {
  const computer = useTargetName(at.target);
  const flow = useDeviceLogin(at);
  const { start, login, shown, bad, linked, setLinked: setCodeLinked } = flow;
  // How a wait sent before the page was left ended (shown once it is no longer out; cleared by the next start).
  const late = useLateResult(at);
  const tok = useTokenLogin(at);
  const noCode = noCodeAt(at);
  const [way, setWay] = useState<Way>(noCode ? 'token' : 'code');
  const [token, setToken] = useState('');
  const [notOne, setNotOne] = useState(false);
  const type = (v: string) => { setToken(v); setNotOne(false); };
  // A token pasted and not sent goes when the window closes, however it closes.
  useEffect(() => { if (!open) { setToken(''); setNotOne(false); } }, [open]);
  const [activate, setActivate] = useState(false);
  const [asked, setAsked] = useState<Way | null>(null);
  const tokHeld = tok.outcome?.kind === 'pending';
  // A token is being checked: this view's, or one sent before the page was left.
  const checking = tok.busy || (tok.inFlight && !tokHeld);
  const tokFail = tok.outcome?.kind === 'failed' ? TOKEN_FAIL_WORDS[tok.outcome.code ?? ''] : undefined;
  const held = login.outcome?.kind === 'pending';
  const waiting = shown !== null && login.busy;
  // A wait still out from before the page was left (or from another of its views): no code here, no second one.
  const earlier = login.inFlight && !login.busy && !held;
  const failCode = login.outcome?.kind === 'failed' ? login.outcome.code ?? '' : '';
  const busy = checking || tokHeld || start.busy || login.busy || held || earlier || start.outcome?.kind === 'pending';
  const done = linked ?? tok.linked;
  const { setLinked: setTokLinked } = tok;
  const unlink = useCallback(() => { setCodeLinked(null); setTokLinked(null); }, [setCodeLinked, setTokLinked]);
  // Opened again after an account was linked: the form, not the last result.
  useEffect(() => { if (open) unlink(); }, [open, unlink]);
  // An answer that never came: what is new in the list may be this account or somebody else's, so the person is asked.
  const lost = tokHeld ? tok : held ? login : null;
  const fresh = lost && !lost.elsewhere ? newAccounts(lost.held, s).map((a) => a.login) : [];
  const lostWords = lost?.elsewhere ? t('add.heldElsewhere') : fresh.length > 0 ? t('add.maybe', { logins: fresh.join(', ') }) : t('add.held');
  /** The one place a held sign-in stops being tracked: after Stop tracking, and when the person says which account it was. */
  const letGo = (w: Way) => (w === 'token' ? tok : login).dismiss();
  const mine = () => {
    const name = fresh.length === 1 ? fresh[0]! : '';
    // Linked only once the wait is really no longer held.
    void letGo(tokHeld ? 'token' : 'code').then((ok) => { if (ok) setCodeLinked(name); });
  };
  const lostWays = lost && !lost.elsewhere && (
    <Row gap={2}>
      {fresh.length > 0 && <Button size="sm" onPress={mine}>{t('add.maybeYes')}</Button>}
      <Button size="sm" variant="ghost" onPress={() => setAsked(tokHeld ? 'token' : 'code')}>{t('dismiss')}</Button>
    </Row>
  );
  const before = () => s.accounts.map((a) => a.key);
  const askCode = () => {
    tok.forget();
    tok.reset();
    // No code to be had from this agent: the token comes to the front, with the reason.
    void flow.begin(activate, before()).then(() => { if (noCodeAt(at)) setWay('token'); });
  };
  const sendToken = () => {
    const one = tokenOf(token);
    if (one === null) { setNotOne(true); return; }
    setToken('');
    flow.forget();
    void tok.send(one, activate, before());
  };
  // With the dialog closed the head's Add would only reopen a start that is off: it waits instead.
  const out = busy && !open;
  useEffect(() => { onFlowOut(out); return () => onFlowOut(false); }, [onFlowOut, out]);
  // The flow's lines (the code and its steps, the wait, every outcome): in the dialog while it is open, else under the table,
  // so a wait or an unknown outcome stays in sight after the dialog is closed (the flow itself is unchanged).
  const lines = (
    <>
      {(start.busy || earlier) && (
        <Band tone="neutral" size="table" icon="hourglass" /* noDetails: a wait in progress, nothing was rejected */>
          {start.busy ? t('add.starting') : t('add.earlier')}
        </Band>
      )}
      {start.outcome?.kind === 'pending' && (
        <Outcome
          // noDetails: a start whose answer never came has no rejection; Check again reads the accounts.
          outcome={start.outcome}
          onCheck={start.check}
          detail={t('add.startHeld')}
        />
      )}
      {start.outcome && start.outcome.kind !== 'pending' && start.outcome.kind !== 'done' && !gotNoCode(start.outcome) && <Outcome outcome={start.outcome} error={refusal(start.outcome)} />}
      {/* The window closed before the agent answered: the reason stands here, under the list. */}
      {!open && gotNoCode(start.outcome) && <Band tone="neutral" size="table" /* noDetails: said in plain words, the agent's answer holds nothing more */>{t('tok.noCode')}</Band>}
      {checking && <Band tone="neutral" size="table" icon="hourglass" /* noDetails: a request on its way, nothing was rejected */>{t('tok.sending')}</Band>}
      {tokHeld && (
        <>
          <Outcome
            // noDetails: a login whose answer never came has no rejection; Check again reads the accounts.
            outcome={tok.outcome}
            onCheck={tok.check}
            detail={lostWords}
          />
          {lostWays}
        </>
      )}
      {tok.outcome && tok.outcome.kind !== 'pending' && tok.outcome.kind !== 'done' && (
        <Outcome outcome={tok.outcome} detail={tokFail ? t(tokFail) : undefined} error={refusal(tok.outcome)} />
      )}
      {bad && (
        <Outcome
          // noDetails: the agent answered, but without a usable code; there is no rejection to show.
          outcome={{ kind: 'failed' }}
          detail={t('add.badStart')}
        />
      )}
      {held && (
        <>
          <Outcome
            // noDetails: a wait whose answer never came has no rejection; Check again reads the accounts.
            outcome={login.outcome}
            onCheck={login.check}
            detail={lostWords}
          />
          {lostWays}
        </>
      )}
      {login.outcome && login.outcome.kind !== 'pending' && login.outcome.kind !== 'done' && (
        <Outcome outcome={login.outcome} detail={FAIL_WORDS[failCode] ? t(FAIL_WORDS[failCode]) : undefined} error={refusal(login.outcome)} />
      )}
      {late && !earlier && !checking && !login.busy && late.kind === 'failed' && (
        <Outcome
          // noDetails: the earlier view held the refusal; its words are kept by code (FAIL_WORDS), never the agent's text.
          outcome={{ kind: 'failed' }}
          detail={`${t('add.late')} ${t((late.way === 'token' ? TOKEN_FAIL_WORDS : FAIL_WORDS)[late.code] ?? 'add.lateFailed')}`}
        />
      )}
      {late && !earlier && !checking && !login.busy && late.kind === 'done' && (
        <Outcome
          // noDetails: a done login has no rejection.
          outcome={{ kind: 'done' }}
          doneText={`${t('add.late')} ${late.login ? t('add.done', { login: late.login }) : t('add.doneUnnamed')}`}
        />
      )}
      {done !== null && (
        <Outcome
          // noDetails: a done login has no rejection.
          outcome={{ kind: 'done' }}
          doneText={done ? t('add.done', { login: done }) : t('add.doneUnnamed')}
        />
      )}
    </>
  );
  // Once an account is linked only the result stays, with Close and "Add another account".
  const form = !waiting && done === null;
  // What to do with the code, while GitHub is waited for: it takes the place of the form.
  const steps = waiting && shown ? (
    <StepList
      label={t('add.steps.label')}
      groups={[{
        where: t('add.steps.where'),
        ...(shown.link ? { open: { label: t('add.open'), url: shown.link } } : {}),
        items: [
          { id: 'code', text: t('add.steps'), note: t('add.minutes', { minutes: Math.max(1, Math.round(shown.expiresIn / 60)) }), act: <CopyField label={t('add.code')} value={shown.userCode} description={t('add.codeHelp')} /> },
          ...(shown.link ? [] : [{ id: 'nolink', text: t('add.noLink') }]),
          { id: 'wait', text: t('add.waiting'), act: <Spinner label={t('add.waiting')} /> },
        ],
      }]}
    />
  ) : null;
  return (
    <>
      {open ? null : lines}
      {open ? null : steps}
      <Dialog sign="account"
        overlayId="ai-github-add"
        isOpen={open}
        onOpenChange={onOpen}
        title={t('add.title')}
        {...(done === null ? { body: t(way === 'token' && !waiting ? 'tok.body' : 'add.body', { place: placeWords(at, t), computer }) } : {})}
        dirty={token !== ''}
        {...(waiting ? {} : done !== null ? {
          primaryLabel: t('add.again'),
          onPrimary: unlink,
          primaryDisabled: busy || !s.known,
        } : way === 'token' ? {
          primaryLabel: t('tok.go'),
          onPrimary: sendToken,
          primaryDisabled: busy || !s.known || token.trim() === '',
        } : {
          primaryLabel: t('add.go'),
          onPrimary: askCode,
          primaryDisabled: busy || !s.known,
        })}
        // Before a code is asked for there is something to cancel; after that the window is only closed.
        cancelLabel={t(waiting || done !== null ? 'add.close' : 'add.cancel')}
      >
        <Stack gap={4}>
          {form && (
            <SegmentedControl<Way>
              label={t('way.label')}
              showLabel
              items={[{ id: 'code', label: t('way.code') }, { id: 'token', label: t('way.token') }]}
              value={way}
              onChange={(w) => { setWay(w); type(''); }}
              isDisabled={busy}
            />
          )}
          {form && noCode && <Band tone="neutral" size="table" /* noDetails: said in plain words, the agent's answer holds nothing more */>{t('tok.noCode')}</Band>}
          {waiting ? steps : way === 'token' && done === null ? (
            <Stack gap={2}>
              <SecretInput label={t('tok.label')} description={t('tok.help')} value={token} onChange={type} errorMessage={notOne ? t('tok.notOne') : undefined} isDisabled={busy} />
              <Stack align="start"><LinkButton href={TOKEN_PAGE} size="sm" iconEnd="external">{t('tok.make')}</LinkButton></Stack>
            </Stack>
          ) : null}
          {form && (
            <SettingGroup label={t('add.title')}>
              <SettingSwitch label={t('add.activate')} help={t('add.activateHelp')} isSelected={activate} onChange={setActivate} isDisabled={busy} />
            </SettingGroup>
          )}
          {open ? lines : null}
        </Stack>
      </Dialog>
      <StopTracking t={t} isOpen={asked !== null} onOpenChange={(o) => { if (!o) setAsked(null); }} onConfirm={() => void letGo(asked ?? 'code')} />
    </>
  );
}
