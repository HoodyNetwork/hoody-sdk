import { FreePlanAvailability } from '@kit';
// Projects: the groups computers live in. Each row has its colour, how many computers it holds (a link to them),
// its realms and its permissions; New, Rename and, for an empty project only, Delete. A project's id never
// reaches the URL: rows and links use its handle (name plus the id's last four). A project outside this realm (its
// computers here are in the realm, the project is not) shows with a tag saying so. A project read by id because the
// realm's list lacks it (outside, or only past the list's page) offers no Rename or Delete: that list, which does not
// hold it, is what proves a change. The access shortcuts show the project's own access rules (read from
// its document, never guessed from its computers) and its people; a row action opens the project's Permissions
// drawer. A shared-access (key) session reads neither.
import { useCan, useCore } from '@core';
import { artComputers, DataTable, Drawing, EmptyState, SrOnly, TextButton, createColumnHelper, useDataView, useStrings } from '@kit';
import { useMachinesView } from './machinesView';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useMembers, useMyLevels, useProjectRules } from '../data';
import { handleOf } from '../logic';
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
}: {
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
  const [present, setPresent, cards] = useMachinesView();
  const canUpdate = useCan('projects.update');
  const canDelete = useCan('projects.delete');
  const uid = useCore().account;
  // Exactly "not a shared-access (key) session": a key session reads no people (projectPerms.logic.ts).
  const account = useCan('account');
  const canAdd = useCallback((p: Project) => account && !p.readOnly && !p.outside && !sharedWithMe(p, uid), [account, uid]);
  const [open, setOpen] = useState<Open>(null);
  const show = useCallback((p: Project, tab: PermsTab = 'overview') => setOpen({ kind: 'perms', p, tab }), []);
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
    sort: 'name',
    // Each row reads its people and its rules (two reads a project): a page of rows, not every project at once.
    pageSize: 50,
    param: 'p',
  });
  // The caller's place on each project shown now (Rename and Delete only where it allows them): a shared project's
  // membership is read for the rows on screen, never for the first shared projects of the whole list.
  const levels = useMyLevels(view.rows, uid, account);

  const deleteWhy = (p: Project): string | undefined => {
    if (p.is_default) return t('proj.deleteDefault');
    if (!computers) return t('proj.deleteLoading');
    // "Delete them first" names how many only when every realm's are known: the project's own may be in another one.
    const n = everyone?.filter((c) => c.project_id === p.id).length;
    if (n !== undefined && n > 0) return t('proj.deleteHas', { count: n });
    return byProject.get(p.id)?.length ? t('proj.deleteHasSome') : undefined;
  };

  return (
    <>
      <div className={styles.workspace}>
        {!zero && <ProjectGuide />}
        {zero ?? <DataTable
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
          fill={false}
          empty={<EmptyState icon="computer" picture={<Drawing art={artComputers} />} title={t('proj.empty')} body={t('proj.emptyBody')} />}
          noViewMenu
          actions={(p) => {
            const may = projectActions(levels.get(p.id) ?? 'unknown');
            const why = deleteWhy(p);
            return [
              // Permissions only reads, so a read-only row offers it too.
              { id: 'perms', label: t('pp.open'), icon: 'lock' as const, opens: true, onAction: () => show(p) },
              ...(!cards && canAdd(p) ? [{ id: 'add', label: t('proj.add'), icon: 'plus' as const, opens: true, onAction: () => setOpen({ kind: 'add', p }) }] : []),
              ...(p.readOnly ? [] : [
                ...(canUpdate && may.rename ? [{ id: 'rename', label: t('proj.rename'), icon: 'pen' as const, opens: true, onAction: () => setOpen({ kind: 'rename', p }) }] : []),
                ...(canDelete && may.delete
                  ? [{ id: 'delete', label: t('proj.delete'), icon: 'trash' as const, tone: 'danger' as const, opens: true, isDisabled: why !== undefined, disabledReason: why, onAction: () => setOpen({ kind: 'delete', p }) }]
                  : []),
              ]),
            ];
          }}
        />}
        {!zero && !loading && !error && projects?.length === 0 && <FreePlanAvailability compact />}
      </div>
      {open?.kind === 'add' && (
        <AddComputer project={open.p} computers={computers} counted={everyone} realms={realms} onClose={() => setOpen(null)} />
      )}
      <ProjectDrawer
        isOpen={newOpen || open?.kind === 'rename'}
        project={open?.kind === 'rename' ? open.p : null}
        projects={projects}
        onClose={() => {
          setOpen(null);
          onNewClose();
        }}
        onDone={onRetry}
      />
      <DeleteProject project={open?.kind === 'delete' ? open.p : null} onClose={() => setOpen(null)} onDone={onRetry} />
      <ProjectPerms
        project={open?.kind === 'perms' ? open.p : null}
        tab={open?.kind === 'perms' ? open.tab : 'overview'}
        computers={open?.kind === 'perms' ? byProject.get(open.p.id) ?? [] : []}
        onDeleteExpired={onDeleteExpired}
        onClose={() => setOpen(null)}
      />
    </>
  );
}
