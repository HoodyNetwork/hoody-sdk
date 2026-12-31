import { FreePlanAvailability } from '@kit';
// Projects: the groups computers live in. Each row has its colour, how many computers it holds (a link to them),
// its realms and its permissions; New, Rename and, for an empty project only, Delete. A project's id never
// reaches the URL: rows and links use its handle (name plus the id's last four). A project outside this realm (its
// computers here are in the realm, the project is not) shows with a tag saying so. A project read by id because the
// realm's list lacks it (outside, or only past the list's page) offers no Rename or Delete: that list, which does not
// hold it, is what proves a change. The access shortcuts show the project's own access rules (read from
// its document, never guessed from its computers) and its people; a row action opens the project's Permissions
// drawer. A shared-access (key) session reads neither.
import { hostEnv, useCan, useCore } from '@core';
import { artComputers, Button, DataTable, Drawing, EmptyState, SrOnly, TextButton, createColumnHelper, useCopyEntry, useDataView, useGo, useLiveLocation, useSearchParam, useStrings, type Presentation } from '@kit';
import type { ProjectSide } from './inside/all/Picture';
import { useSeen } from './inside/all/cells';
import { useMachinesView } from './machinesView';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMembers, useMyLevels, useProjectRules } from '../data';
import { handleOf } from '../logic';
import { projectMeans } from '../means';
import strings from '../strings.en.json';
import type { Computer, Project, Realm } from '../types';
import { RealmChips } from './Bits';
import { ComputerCount, ProjectCard, ProjectGuide, ProjectIdentity } from './projects/ProjectCard';
import { AddComputer } from './projects/AddComputer';
import styles from './projects/projects.module.css';
import { DeleteProject, ProjectDrawer } from './ProjectDrawers';
import { ProjectPerms, type PermsTab } from './ProjectPerms';
import { myLevel, peopleFact, projectActions, projectFact, rulesReadProblem, sharedWithMe } from './projectPerms.logic';
import s from './parts.module.css';

const col = createColumnHelper<Project>();

/** The project's own access rules, read for this row only while it is shown: '—' while reading, a refusal (403, a
 *  member below Full control) says who may see them, a paused or failed read is "Couldn't check". */
function RulesFact({ project, account }: { project: Project; account: boolean }) {
  const t = useStrings(strings);
  const q = useProjectRules(project, account);
  if (account && !q.isError && q.fetchStatus !== 'paused' && !q.data) return <span className={s.faint}>—</span>;
  const f = projectFact(!account ? 'key' : q.isError ? rulesReadProblem(q.error) : q.fetchStatus === 'paused' ? 'failed' : q.data ?? 'failed');
  return <span className={f === 'pp.fact.rules.set' || f === 'pp.fact.rules.none' ? undefined : s.faint}>{t(f)}</span>;
}

/** The project's people, read for this row only while it is shown (a row not on the page sends nothing). */
function PeopleFact({ project, account }: { project: Project; account: boolean }) {
  const t = useStrings(strings);
  const q = useMembers(project, account);
  const uid = useCore().account;
  // A project shared with the caller shows their own level from their own row; without it, the count.
  const mine = account && !q.isError && q.fetchStatus !== 'paused' && sharedWithMe(project, uid) ? myLevel(project, q.data, uid) : 'unknown';
  if (mine !== 'unknown' && mine !== 'owner') return <span>{t('pp.sharedLevel', { level: t(`pp.lvl.${mine}`) })}</span>;
  // A read paused offline is not current: "Couldn't check", never the cached answer.
  const f = peopleFact(!account ? 'key' : q.isError || q.fetchStatus === 'paused' ? 'failed' : q.data);
  if (!f) return <span className={s.faint}>—</span>;
  if (f.key === 'pp.fact.people') return <span>{t(f.atLeast ? 'pp.fact.peopleAtLeast' : 'pp.fact.people', { count: f.count })}</span>;
  return <span className={f.key === 'pp.fact.onlyYou' ? undefined : s.faint}>{t(f.key)}</span>;
}

/** All projects stand in the picture at once, and each reads its people and its rules: only from when it was in sight. */
function InSight({ id, onSeen, children }: { id: string; onSeen: (id: string) => void; children: ReactNode }) {
  const [ref, seen] = useSeen();
  useEffect(() => { if (seen) onSeen(id); }, [seen, onSeen, id]);
  return <span ref={ref}>{seen ? children : <span className={s.faint}>—</span>}</span>;
}

type Open = { kind: 'rename' | 'delete' | 'add'; p: Project } | { kind: 'perms'; p: Project; tab: PermsTab } | null;

export function ProjectsView({
  projects,
  computers,
  everyone,
  realms,
  loading,
  error,
  onRetry,
  newOpen,
  onNewClose,
  onDeleteExpired,
  zero,
  choice,
  picture,
  onNew,
  end,
}: {
  /** Offers New project where there is none yet; absent where the page's head has it, or this sign-in may not. */
  onNew?: (() => void) | undefined;
  /** At the end of the List's toolbar: the page's way to its other sorts. */
  end?: ReactNode;
  /** Cards or List as the page around it keeps the choice; absent: the view's own. */
  choice?: [Presentation, (p: Presentation) => void];
  /** Drawn in place of the cards (inside/all): the projects with their computers. The windows and links stay this view's. */
  picture?: (side: ProjectSide, after: ReactNode) => ReactNode;
  projects: Project[] | undefined;
  computers: Computer[] | undefined;
  /** Every computer of the account, from a list read to its end; undefined: not known. */
  everyone: readonly Computer[] | undefined;
  realms: Realm[] | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  /** The page header's New project was pressed. */
  newOpen: boolean;
  onNewClose: () => void;
  /** Opens the page's delete dialog for an expired computer of a project's Computers tab. */
  onDeleteExpired?: (c: Computer) => void;
  /** No project, and no server to run one on: the page's zero state, in the empty table's place. */
  zero?: ReactNode;
}) {
  const t = useStrings(strings);
  // Cards or List, shared with the other machine lists (useMachinesView).
  const own = useMachinesView();
  const [present, setPresent] = choice ?? own;
  const cards = present === 'cards' && hostEnv().browserPage === true;
  const canUpdate = useCan('projects.update');
  const canDelete = useCan('projects.delete');
  const uid = useCore().account;
  // Exactly "not a shared-access (key) session": a key session reads no people (projectPerms.logic.ts).
  const account = useCan('account');
  const canAdd = useCallback((p: Project) => account && !p.readOnly && !p.outside && !sharedWithMe(p, uid), [account, uid]);
  // Write the selected row and window together so Back never lands on a different project's form.
  const go = useGo();
  const location = useLiveLocation();
  const [win, setWin] = useSearchParam('win');
  const setOpen = useCallback((next: NonNullable<Open>) => {
    const { pathname, searchStr } = location();
    const search = new URLSearchParams(searchStr);
    search.set('psel', handleOf(next.p));
    search.set('win', 'project-' + (next.kind === 'perms' ? next.tab : next.kind));
    go(pathname + '?' + search.toString(), { keepScroll: true });
  }, [go, location]);
  const show = useCallback((p: Project, tab: PermsTab = 'overview') => setOpen({ kind: 'perms', p, tab }), [setOpen]);
  // Computers per project, from the list this page holds (it is a count to show and a link, never the delete check).
  const byProject = useMemo(() => {
    const m = new Map<string, Computer[]>();
    for (const c of computers ?? []) m.set(c.project_id, [...(m.get(c.project_id) ?? []), c]);
    return m;
  }, [computers]);

  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: t('proj.col.name'),
        meta: { pinned: true, label: t('proj.col.name'), wraps: true, listWraps: true },
        cell: ({ row: { original: p } }) => <ProjectIdentity project={p} shared={sharedWithMe(p, uid)} onOpen={() => show(p)} />,
      }),
      col.display({
        id: 'realms',
        header: t('proj.col.realms'),
        meta: { minWidth: 128, priority: 3, label: t('proj.col.realms'), list: 'meta', listWraps: true },
        cell: (x) => <RealmChips plain ids={x.row.original.realm_ids ?? []} realms={realms} />,
      }),
      col.accessor((p) => byProject.get(p.id)?.length ?? 0, {
        id: 'computers',
        header: t('proj.col.computers'),
        meta: { minWidth: 140, priority: 1, label: t('proj.col.computers'), list: 'meta', wraps: true, listWraps: true },
        cell: ({ row: { original: p }, getValue }) => {
          if (!computers) return '—';
          return <ComputerCount project={p} count={getValue()} />;
        },
      }),
      col.display({
        id: 'people',
        header: t('pp.tab.people'),
        meta: { minWidth: 115, label: t('pp.tab.people'), list: 'meta', wraps: true, listWraps: true },
        cell: ({ row: { original: p } }) => (
          <TextButton literal onPress={() => show(p, 'people')}>
            <SrOnly>{t('proj.peopleFor', { name: p.name })}</SrOnly>
            <PeopleFact project={p} account={account} />
          </TextButton>
        ),
      }),
      col.display({
        id: 'access',
        header: t('pp.tab.rules'),
        meta: { minWidth: 142, label: t('pp.tab.rules'), list: 'meta', wraps: true, listWraps: true },
        cell: ({ row: { original: p } }) => (
          <TextButton literal onPress={() => show(p, 'rules')}>
            <SrOnly>{t('proj.rulesFor', { name: p.name })}</SrOnly>
            <RulesFact project={p} account={account} />
          </TextButton>
        ),
      }),
    ],
    [t, computers, byProject, realms, account, uid, show],
  );

  const view = useDataView<Project>({
    rows: projects,
    columns,
    getRowId: handleOf,
    isLoading: loading,
    error,
    search: ['name'],
    means: projectMeans,
    sort: 'name',
    // Each row reads its people and its rules (two reads a project): a page of rows, not every project at once.
    pageSize: 50,
    param: 'p',
  });
  // A short handle may collide: then no window opens.
  const matches = view.activeId ? projects?.filter((p) => handleOf(p) === view.activeId) : undefined;
  const target = matches?.length === 1 ? matches[0] : undefined;
  // The picture draws every project, the table a page of them.
  const pictures = !!picture && !zero && !!projects?.length;
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set());
  const onSeen = useCallback((id: string) => setSeen((was) => (was.has(id) ? was : new Set([...was, id]))), []);
  const shown = useMemo(
    () => (!pictures ? view.rows : present === 'list' ? projects : projects?.filter((p) => seen.has(p.id) || p.id === target?.id)),
    [pictures, view.rows, present, projects, seen, target?.id],
  );
  // The caller's place on each project shown now (Rename and Delete only where it allows them): a shared project's
  // membership is read for the rows on screen, never for the first shared projects of the whole list.
  const levels = useMyLevels(shown, uid, account);
  // Not in sight yet: not known yet, so the least, as while it is read.
  const levelOf = (p: Project) => levels.get(p.id) ?? (pictures && account && sharedWithMe(p, uid) ? 'read' : 'unknown');

  const deleteWhy = (p: Project): string | undefined => {
    if (p.is_default) return t('proj.deleteDefault');
    if (!computers) return t('proj.deleteLoading');
    // "Delete them first" names how many only when every realm's are known: the project's own may be in another one.
    const n = everyone?.filter((c) => c.project_id === p.id).length;
    if (n !== undefined && n > 0) return t('proj.deleteHas', { count: n });
    return byProject.get(p.id)?.length ? t('proj.deleteHasSome') : undefined;
  };

  // A link to a change has the same gates as the row menu.
  const allowed: Open = (() => {
    if (!target || newOpen || zero || !win?.startsWith('project-')) return null;
    const kind = win.slice('project-'.length);
    if (kind === 'overview' || kind === 'rules' || kind === 'people' || kind === 'computers') {
      return { kind: 'perms', p: target, tab: kind } as const;
    }
    if (kind === 'add' && canAdd(target)) return { kind, p: target } as const;
    if (target.readOnly || !(pictures || view.rows.some((p) => p.id === target.id))) return null;
    const may = projectActions(levelOf(target));
    if (kind === 'rename' && canUpdate && may.rename) return { kind, p: target } as const;
    if (kind === 'delete' && canDelete && may.delete && !deleteWhy(target)) return { kind, p: target } as const;
    return null;
  })();
  // The gates are for opening. A window that is open stays until it is closed: while the level is read again, and when the
  // project leaves the list (a delete whose answer was lost). What is typed in it, and what it has to say, must not vanish.
  const at = win ? `${view.activeId ?? ''} ${win}` : null;
  const [kept, setKept] = useState<{ at: string; open: NonNullable<Open> } | null>(null);
  if (allowed && at !== null && kept?.at !== at) setKept({ at, open: allowed });
  else if (at === null && kept) setKept(null);
  const open: Open = allowed ?? (kept && kept.at === at && !newOpen && !zero ? { ...kept.open, p: target ?? kept.open.p } : null);
  const close = () => {
    const search = new URLSearchParams(location().searchStr);
    if (search.get('win') === win && search.get('psel') === view.activeId) setWin(undefined, { replace: true, keepScroll: true, gone: true });
  };

  const copyEntry = useCopyEntry();
  const actionsOf = (p: Project) => {
    const may = projectActions(levelOf(p));
    const why = deleteWhy(p);
    return [
      // Permissions only reads, so a read-only row offers it too.
      { id: 'perms', label: t('pp.open'), icon: 'lock' as const, opens: true, onAction: () => show(p) },
      ...(!cards && canAdd(p) ? [{ id: 'add', label: t('proj.add'), icon: 'plus' as const, opens: true, onAction: () => setOpen({ kind: 'add', p }) }] : []),
      ...(p.readOnly ? [] : [
        ...(canUpdate && may.rename ? [{ id: 'rename', label: t('proj.rename'), icon: 'pen' as const, opens: true, onAction: () => setOpen({ kind: 'rename', p }) }] : []),
      ]),
      ...copyEntry([{ kind: 'projectId', value: p.id, field: 'id' }, { kind: 'projectName', value: p.name, field: 'name' }]),
      ...(p.readOnly ? [] : [
        ...(canDelete && may.delete
          ? [{ id: 'delete', label: t('proj.delete'), icon: 'trash' as const, tone: 'danger' as const, opens: true, isDisabled: why !== undefined, disabledReason: why, onAction: () => setOpen({ kind: 'delete', p }) }]
          : []),
      ]),
    ];
  };
  const pictured = picture && !zero && projects?.length ? picture({
    projects,
    shared: (p) => sharedWithMe(p, uid),
    open: show,
    add: (p) => (canAdd(p) ? () => setOpen({ kind: 'add', p }) : undefined),
    menu: actionsOf,
    people: (p) => <InSight id={p.id} onSeen={onSeen}><PeopleFact project={p} account={account} /></InSight>,
    rules: (p) => <InSight id={p.id} onSeen={onSeen}><RulesFact project={p} account={account} /></InSight>,
    // What a project is for is said to who has only the first one.
  }, projects.length === 1 ? <ProjectGuide /> : null) : null;

  return (
    <>
      <div className={styles.workspace}>
        {zero ?? pictured ?? <DataTable
          label={t('proj.title')}
          countLabel={(n) => t('count.projects', { count: n })}
          view={view}
          columns={columns}
          onRetry={onRetry}
          onRefresh={onRetry}
          search={t('proj.search')}
          presentation={present === 'cards' ? 'cards' : 'auto'}
          onRowAction={false}
          cardRender={(p, { menu }) => (
            <ProjectCard
              project={p}
              shared={sharedWithMe(p, uid)}
              realms={realms}
              machines={computers && (byProject.get(p.id) ?? [])}
              menu={menu}
              people={<PeopleFact project={p} account={account} />}
              rules={<RulesFact project={p} account={account} />}
              onOpen={(tab) => show(p, tab)}
              onAdd={canAdd(p) ? () => setOpen({ kind: 'add', p }) : undefined}
            />
          )}
          presentChoice={{ value: present, onChange: setPresent }}
          {...(end ? { toolbarEnd: end } : {})}
          fill={false}
          empty={<EmptyState icon="computer" picture={<Drawing art={artComputers} />} title={t('proj.empty')} body={t('proj.emptyBody')} {...(onNew ? { action: <Button variant="secondary" icon="plus" onPress={onNew}>{t('proj.new')}</Button> } : {})} />}
          noViewMenu
          actions={actionsOf}
        />}
        {!zero && !pictured && <ProjectGuide />}
        {!zero && !loading && !error && projects?.length === 0 && <FreePlanAvailability compact />}
      </div>
      {open?.kind === 'add' && (
        <AddComputer project={open.p} computers={computers} counted={everyone} realms={realms} onClose={close} />
      )}
      <ProjectDrawer
        isOpen={newOpen || open?.kind === 'rename'}
        project={open?.kind === 'rename' ? open.p : null}
        projects={projects}
        onClose={newOpen ? onNewClose : close}
        onDone={onRetry}
      />
      <DeleteProject project={open?.kind === 'delete' ? open.p : null} onClose={close} onDone={onRetry} />
      <ProjectPerms
        key={open?.kind === 'perms' ? open.p.id : undefined}
        onTabChange={(tab) => setWin('project-' + tab, { replace: true, keepScroll: true })}
        project={open?.kind === 'perms' ? open.p : null}
        tab={open?.kind === 'perms' ? open.tab : 'overview'}
        computers={open?.kind === 'perms' ? byProject.get(open.p.id) ?? [] : []}
        onDeleteExpired={onDeleteExpired}
        onClose={close}
      />
    </>
  );
}
