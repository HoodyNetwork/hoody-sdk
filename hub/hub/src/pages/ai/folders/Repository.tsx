// A folder's Repository tab: the checkout's status (labelled as this computer's own
// view, read at a time, never a check with GitHub), the changed files with each file's diff, the history and the branches.
// An account failure, from any of its reads, shows the agent's typed kind in words, never its text. The changed files
// show only once both diffs answered: half a list never reads as the whole change. Read again reads the status and the
// view shown. Pull requests and Issues are PRs.tsx; the commit box (Commit.tsx) heads Changes when the
// page passes its writes; the Branches view and its changes are Branches.tsx, as is the Worktrees view.
import { artPullRequest, formatTime, Band, Button, ComputerReads, DataTable, Drawing, EmptyState, ErrorState, InfoTip, LinkButton, SegmentedControl, Skeleton, Tag, createColumnHelper, cx, isApplePlatform, useGo, useSearchParam, useStrings } from '@kit';
import { errorInfo, useRealms } from '@core';
import { SoftRow } from '@kit/controls/SoftRow';
import { useMemo } from 'react';
import { Branches, Worktrees } from './Branches';
import CommitBox, { SyncActions, type FolderWrites } from './Commit';
import { useRepoBranches, useRepoDiff, useRepoLog, useRepoStatus, type FolderAt } from './data';
import k from '../crew/crew.module.css';
import { pickAccountsPlace } from '../settings/connections/data';
import { accountFailureOf, type AccountFailure as AccountKind, type Commit, type RepoStatus } from './logic';
import { Changes } from './repo/Changes';
import { filesOf } from './repo/patch.pure';
import r from './repo/repo.module.css';
import s from './Repository.module.css';
import { Issues, PullRequests } from './PRs';
import { refreshLists } from './pulls';
import aiStrings from '../strings.en.json';
import prStrings from './pulls.strings.en.json';
import strings from './strings.en.json';
import { useRepoWorktrees } from './writes';

type View = 'changes' | 'history' | 'branches' | 'worktrees' | 'prs' | 'issues';
/** Settings → Connections: where a GitHub account is linked or switched. */
export const CONNECTIONS_HREF = '/ai/connections';
const RE24 = /^[0-9a-f]{24}$/;
const GLOBAL = 'global';
/** Connections for the folder's realm: the shell switches to it (?open_realm=, shell/realmParam.tsx). The computer has no
 *  such switch, so the words name it and ask for it in the top bar. A Global folder has no LINK: Global is no realm the
 *  shell selects (core realm.ts: 'all' or an id) and Connections picks it in memory only (connections/data.ts
 *  pickAccountsPlace keeps the place out of the address), so a link copied or opened in a new tab would land
 *  on the realm place. Its control is a button (openGlobal in AccountFailure) with no href: ''. */
export const connectionsHref = (at: FolderAt): string =>
  (RE24.test(at.realm) ? `${CONNECTIONS_HREF}?${new URLSearchParams({ open_realm: at.realm }).toString()}` : '');
/** Where a Global folder's button goes: Connections on All realms (?open_realm=all), where Global shows. */
export const GLOBAL_CONNECTIONS_TO = `${CONNECTIONS_HREF}?${new URLSearchParams({ open_realm: 'all' }).toString()}`;

const timeOf = (ms: number) => formatTime(ms);
const accountOf = (err: unknown): AccountKind | null => (err ? accountFailureOf(errorInfo(err).code) : null);

/** Names for the words: the folder's computer (always: the recovery asks for it in the top bar) and realm as the person
 *  knows them. */
export interface FolderNames { readonly computer: string; readonly realm?: string }

/** The status line's tag and its label; null until the status is read. */
export function RepoTag({ status }: { status: RepoStatus | undefined }) {
  const t = useStrings(strings);
  if (!status || status.kind !== 'repo') return null;
  const v = { branch: status.branch, ahead: String(status.ahead), behind: String(status.behind) };
  return <Tag>{status.detached ? t('repo.detachedTag', v) : t('repo.branchTag', v)}</Tag>;
}

export function AccountFailure({ kind, at, names, onRetry, size }: { kind: AccountKind; at: FolderAt; names: FolderNames; onRetry: () => void; size?: 'sm' }) {
  const t = useStrings(strings);
  const href = connectionsHref(at);
  const go = useGo();
  // A shared-access session pinned to one realm: its agent calls carry that realm whatever they name (core kit.ts
  // agentRealm), so Connections does not offer Global there (useAccountsPlace) and the button would promise what the session
  // cannot do. One pinned to every realm sends the realm each call names, as an account session does: Global is reachable.
  const pin = useRealms().pinned;
  const pinned = pin !== null && pin !== 'all';
  const global = at.realm === GLOBAL;
  const reachable = global && !pinned;
  // The press picks the Global place, then goes to All realms: both in this tab, with no address to copy (see connectionsHref).
  const openGlobal = () => { pickAccountsPlace('global'); go(GLOBAL_CONNECTIONS_TO); };
  // A realm folder's link picks the realm place too: Connections keeps a Global pick across realms,
  // and a token linked there would serve Global, not this folder's realm. A modified click
  // opens another tab or window, which starts on the realm place anyway (the pick is this tab's memory): this tab keeps its
  // pick. Only the platform's own new-tab and new-window gestures count (Shift, and Cmd on Apple or Ctrl elsewhere): a Meta
  // click elsewhere is a same-tab click that must pick. Enter picks on press start: React Aria clicks the anchor on keydown
  // and the hash route changes before keyup, so a pick on press (keyup) would come after the view had left.
  const openRealm = (e: { ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => {
    if (!(e.shiftKey || (isApplePlatform() ? e.metaKey : e.ctrlKey))) pickAccountsPlace('realm');
  };
  const where = kind === 'store_unavailable' || !(href || global) ? null
    : global ? (pinned ? t('account.where.pinned') : t('account.where.global', { computer: names.computer }))
    : t('account.where', { computer: names.computer, realm: names.realm ?? at.realm });
  // A Global folder's cause says only the cause (the Connections section is named by account.where.global, and the button).
  // The body is the cause; where it is fixed (the computer to choose, or why a shared-access session cannot) is a band
  // after it: always in sight, since Open Connections picks the place but never the computer, and a notice of its own so
  // the state stays one short line (layout.explain).
  const cause = kind === 'store_unavailable' ? t('account.store_unavailable') : global ? t(`account.global.${kind}` as const) : t(`account.${kind}` as const);
  return (
    <>
      <EmptyState
        icon="key"
        size={size}
        title={t('account.title')}
        body={cause}
        action={kind === 'store_unavailable'
          ? <Button size="sm" variant="secondary" onPress={onRetry}>{t('repo.refresh')}</Button>
          : href ? <LinkButton size="sm" variant="primary" href={href} onPress={openRealm} onPressStart={(e) => { if (e.pointerType === 'keyboard') openRealm(e); }}>{t('account.open')}</LinkButton>
          : reachable ? <Button size="sm" variant="primary" onPress={openGlobal}>{t('account.open')}</Button> : undefined}
      />
      {where ? <Band tone="neutral">{where}</Band> : null}
    </>
  );
}

const commitCol = createColumnHelper<Commit>();

/** Both reads of the change as one list. Both answers or nothing: one diff alone is half the change. While either reads again (Read
 *  again) its cached answer is the old one, and new plus old is no change list either: withheld until both settle. */
function useChangedFiles(unstaged: ReturnType<typeof useRepoDiff>, staged: ReturnType<typeof useRepoDiff>) {
  const err = unstaged.error ?? staged.error;
  const complete = !err && unstaged.data !== undefined && staged.data !== undefined && !unstaged.isFetching && !staged.isFetching;
  return useMemo(() => ({
    err,
    files: complete ? filesOf(unstaged.data!.files, staged.data!.files) : undefined,
    truncated: complete && (unstaged.data!.truncated || staged.data!.truncated),
    retry: () => { void unstaged.refetch(); void staged.refetch(); },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [err, complete, unstaged.data, staged.data, unstaged.refetch, staged.refetch]);
}

function History({ at, names, q }: { at: FolderAt; names: FolderNames; q: ReturnType<typeof useRepoLog> }) {
  const t = useStrings(strings);
  const columns = useMemo(() => [
    commitCol.accessor('subject', { header: t('history.subject'), meta: { pinned: true, list: 'primary' } }),
    commitCol.accessor('author', { header: t('history.author'), meta: { list: 'meta' } }),
    commitCol.accessor('age', { header: t('history.age'), meta: { list: 'meta' } }),
    commitCol.accessor('sha', { header: t('history.sha'), cell: (c) => <code className={s.sha}>{c.getValue().slice(0, 7)}</code>, meta: { list: 'meta' } }),
  ], [t]);
  const account = accountOf(q.error);
  if (account) return <AccountFailure kind={account} at={at} names={names} onRetry={() => void q.refetch()} size="sm" />;
  return (
    <>
      <p className={r.note}>{t('history.note')}</p>
      <DataTable<Commit> bare presentation="list" label={t('history.table')} countLabel={(n) => t('history.count', { count: n })} data={q.data} columns={columns} getRowId={(c) => c.sha} isLoading={q.isLoading} error={q.error ?? undefined} onRetry={() => void q.refetch()}
        empty={<EmptyState size="compact" icon="history" title={t('history.empty')} />} noViewMenu sortParam={false} />
    </>
  );
}

/** The Repository tab of the folder `at`; `names` words the account recovery (which computer and realm to choose). */
export default function Repository({ at, names, writes, className }: { at: FolderAt; names: FolderNames; writes?: FolderWrites; className?: string }) {
  const t = useStrings(strings);
  const tp = useStrings(prStrings);
  const ta = useStrings(aiStrings);
  const status = useRepoStatus(at);
  const [requested, setView] = useSearchParam('repo');
  const view: View = requested === 'history' || requested === 'branches' || requested === 'worktrees' || requested === 'prs' || requested === 'issues' ? requested : 'changes';
  const st = status.data;
  const isRepo = st?.kind === 'repo';
  // The view's reads live here, so Read again reaches them; a view not shown reads nothing until it is.
  const unstaged = useRepoDiff(at, false, isRepo && view === 'changes');
  const staged = useRepoDiff(at, true, isRepo && view === 'changes');
  const changed = useChangedFiles(unstaged, staged);
  const log = useRepoLog(at, isRepo && view === 'history');
  const branches = useRepoBranches(at, isRepo && view === 'branches');
  const worktrees = useRepoWorktrees(at, isRepo && view === 'worktrees');
  const refresh = () => {
    void status.refetch();
    if (view === 'changes') { void unstaged.refetch(); void staged.refetch(); }
    else if (view === 'history') void log.refetch();
    else if (view === 'branches') void branches.refetch();
    else if (view === 'worktrees') void worktrees.refetch();
    else void refreshLists();
  };
  // Words typed for one folder never show in another one's form.
  const folderOf = `${at.target.container.id}\u0000${at.realm}\u0000${at.cwd}`;
  const account = accountOf(status.error);
  let body;
  if (account) body = <AccountFailure kind={account} at={at} names={names} onRetry={() => void status.refetch()} />;
  else if (status.error) body = <ComputerReads failures={[{ id: 'repository', context: t('repo.failed.title'), error: status.error, at: status.errorUpdatedAt, retry: status.refetch, busy: status.isFetching }]} />;
  else if (!st) body = <Skeleton variant="table" rows={4} columns={3} />;
  else if (st.kind === 'none') body = <EmptyState icon="files" picture={<Drawing art={artPullRequest} />} title={t('repo.none.title')} body={t('repo.none.body', { computer: names.computer.trim() || ta('name.computer') })} />;
  else {
    // The files as they are listed, while they are; else (another view, a change that was cut) the computer's own count.
    const changes = view === 'changes' && changed.files && !changed.truncated ? changed.files.length + st.untracked : st.changed + st.untracked + st.conflicts;
    const busy = status.isFetching || unstaged.isFetching || staged.isFetching || log.isFetching || branches.isFetching || worktrees.isFetching;
    const behind = t('repo.toFetch', { count: st.behind }), ahead = t('repo.toSend', { count: st.ahead });
    const account = accountOf(unstaged.error) ?? accountOf(staged.error);
    body = (
      <div className={cx(k.surface, r.sheet)}>
        <div className={r.bar}>
          {/* On a phone the row of views scrolls: the one that is open is brought into sight. */}
          <SoftRow as="div" className={r.views} current={view} selector="[aria-checked='true'], [aria-selected='true'], [aria-current]">
            <SegmentedControl<View>
              label={t('repo.views')}
              fit="content"
              variant="underline"
              value={view}
              onChange={(id) => setView(id, { keepScroll: true })}
              items={[{ id: 'changes', label: t('repo.changes'), count: changes }, { id: 'history', label: t('repo.history') }, { id: 'branches', label: t('repo.branches') }, { id: 'worktrees', label: t('repo.worktrees') }, { id: 'prs', label: tp('repo.pulls') }, { id: 'issues', label: tp('repo.issues') }]}
            />
          </SoftRow>
          <div className={r.now}>
            {st.detached || !st.branch ? <strong className={r.branch}>{t('repo.noBranch')}</strong> : <strong className={r.branch} translate="no" title={st.branch}>{st.branch}</strong>}
            <span className={r.toSync}><InfoTip subject={t('repo.localAbout')} text={t('repo.localHelp')}>{st.behind && st.ahead ? t('repo.both', { behind, ahead }) : st.behind ? behind : st.ahead ? ahead : t('repo.even')}</InfoTip></span>
            <span className={cx(r.quiet, r.read)}>{t('repo.read', { time: timeOf(st.readAt) })}</span>
            {writes ? <span className={r.do}><SyncActions flow={writes} refresh={{ run: refresh, busy, read: t('repo.read', { time: timeOf(st.readAt) }) }} /></span> : <Button size="sm" variant="secondary" icon="reload" onPress={refresh} isDisabled={busy}>{t('repo.refresh')}</Button>}
          </div>
        </div>
        {view === 'changes' ? (
          account ? <div className={r.view}><AccountFailure kind={account} at={at} names={names} onRetry={changed.retry} size="sm" /></div>
            : changed.err ? <div className={r.view}><ErrorState title={t('repo.failed.title')} error={changed.err} onRetry={changed.retry} /></div>
            : <Changes files={changed.files} fresh={st.untracked} truncated={changed.truncated} commit={writes ? <CommitBox flow={writes} at={at} count={changes} /> : null} />
        ) : (
          <div className={r.view}>
            {view === 'history' ? <History at={at} names={names} q={log} />
              : view === 'branches' ? <Branches key={folderOf} at={at} names={names} q={branches} {...(writes ? { flow: writes } : {})} />
              : view === 'worktrees' ? <Worktrees key={folderOf} at={at} names={names} q={worktrees} {...(writes ? { flow: writes } : {})} />
              : view === 'prs' ? <PullRequests at={at} names={names} onRepoChanged={() => void status.refetch()} />
              : <Issues at={at} names={names} />}
          </div>
        )}
      </div>
    );
  }
  return <section className={cx(s.repo, className)} aria-label={t('repo.views')}>{body}</section>;
}
