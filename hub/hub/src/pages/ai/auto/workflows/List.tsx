// The Workflows page: a list-detail page on useDataView.
// The list searches name and summary, filters by where a workflow comes from, sorts, pages, and keeps the open row
// in the URL (q, origin, sort, page, sel), so reload, Back and a deep link restore it. The open workflow's detail
// is beside it (Graph.tsx). A row the next read no longer lists says so instead of showing another one.
// A row is the workflow's name with what it does under it (nameColumns.ts), its steps and Run. Where it comes from is a tag
// with a tip only when it is not the person's own; the From filter stays, and a From column can be turned on in the view
// options. A workflow hidden from the agent's list (known only with the agent's workflow_hidden capability) carries a
// Hidden tag.
// New workflow is the header's primary, and Make a copy… in a detail's "..." opens the same drawer (New.tsx) on a
// copy. A create whose answer was lost shows above the list as a warn Band until Check again proves it or it is no
// longer tracked; a create proved (answered or checked) opens its workflow.
// The header says what a workflow is (wf.desc), on the list and under All realms; the empty list says what one is good for
// and offers to make it; the "?" in the head tells a workflow, a loop and a TODO apart.
import runListStrings from './Runs.strings.en.json';
import { useAutomationViews } from '../views';
import { Button, CellLines, createColumnHelper, DataTable, EmptyState, PixelSign, MarkCell, RowNote, Tag, useDataView, useDrawerParam, useGo, useSearchParam, useStrings, type RowActionEntry } from '@kit';
import { Name } from '../../place/Name';
import { Nothing } from '../../place/Nothing';
import { NoComputer, Place as ListDetailPage } from '../../place/Place';
import { hostEnv, isRealmOrGlobal, useCurrentComputer, useRealms } from '@core';
import { useEffect, useMemo, useState } from 'react';
import { useAiRealm } from '../../aiRealm';
import { usePickRealm } from '@app/PickRealm';
import { pageFaq } from '../../faq';
import { namedAnswers } from '../../faqNamed';
import aiStrings from '../../strings.en.json';
import { links } from '../../links';
import { LEAD, LIST_NAME, TABLE_NAME } from '../nameColumns';
import cards from '../cards.module.css';
import cardStrings from '../cards.strings.en.json';
import { WorkflowCard } from './Card';
import { LookAtRun } from './Look';
import type { Run } from './runs';
import { ReadAgain, isFew } from '../few';
import { refreshWorkflows, useWorkflowList } from './data';
import { WorkflowDetail } from './Graph';
import { HeldCreates, NewWorkflow } from './New';
import newStrings from './New.strings.en.json';
import type { Origin, Workflow } from './logic';
import { RunForm } from './RunForm';
import runStrings from './Run.strings.en.json';
import { AllRuns, RunSummary, RunsViewSwitch, type ChatHref } from './Runs';
import { anyRunning } from './runs';
import { useRunLeases, useRuns } from './runsData';
import { needsYou, useWaitingChats } from './waiting';
import strings from './strings.en.json';

const col = createColumnHelper<Workflow>();
const ORIGINS: readonly Origin[] = ['yours', 'project', 'system', 'customized'];

/** One computer's workflows in the realm shown (`realm` null) or the one named. `computer` names it in sentences;
 *  `chatHref` links a run to its chat (without it the run names the chat). */
export function Workflows({ computer, realm = null, chatHref }: { computer: string; realm?: string | null; chatHref?: ChatHref }) {
  const t = useStrings(strings);
  const target = useCurrentComputer();
  const shown = useRealms().selected;
  const ai = useAiRealm();
  const pick = usePickRealm();
  const [mode] = useSearchParam('view');
  // The realm the list, a workflow's create and the drawers name: the one given, else under All realms the computer's own
  // (aiRealm.ts: Global for a computer in no realm, its one realm), else the realm shown (null). All runs keeps reading
  // the realm shown (every realm under All realms).
  const named = realm ?? (shown === 'all' && isRealmOrGlobal(ai.realm) ? ai.realm : null);
  // No computer: nothing is read, and the page says how to get or pick one.
  if (!target) return <NoComputer header={{ leading: <PixelSign name="steps" size={32} />, title: t('wf.title'), subtitle: t('wf.desc') }} />;
  // Workflows belong to one realm: with none to name under All realms (a computer in several realms) the list read is
  // refused before it is sent (AGENT_REALM_REQUIRED), so the page asks for a realm and reads nothing; while the computer's
  // realms are read it is loading. All runs reads every realm and stays reachable through the
  // view switch.
  const refused = named === null && !isRealmOrGlobal(shown);
  if (refused && mode !== 'runs') {
    const header = { title: t('wf.title'), subtitle: t('wf.desc'), actions: <RunsViewSwitch /> };
    if (ai.deciding) return <ListDetailPage mode="fill" header={header} state={{ kind: 'loading' }} list={null} detail={null} />;
    return <ListDetailPage mode="fill" header={header} state={{ kind: 'notHere', icon: 'realm', title: t('wf.allRealms.title'), body: t('wf.allRealms.body'), ...pick }} list={null} detail={null} />;
  }
  return <WorkflowsIn computer={computer} realm={named} runsRealm={realm} chatHref={chatHref} listRead={!refused} />;
}

/** `listRead` false: the one-realm list read would be refused (only All runs gets here then), so it is not made.
 *  `runsRealm`: the realm the runs are read in (null: the realm shown), which `realm` may name more narrowly. */
function WorkflowsIn({ computer, realm, runsRealm, chatHref, listRead }: { computer: string; realm: string | null; runsRealm: string | null; chatHref: ChatHref | undefined; listRead: boolean }) {
  const views = useAutomationViews('workflows');
  const t = useStrings(strings);
  const ts = useStrings(newStrings);
  const tr = useStrings(runStrings);
  const history = useStrings(runListStrings);
  // What tells a workflow from a loop and a TODO is asked here too; its own place is the loops page.
  const ta = useStrings(aiStrings);
  const items = pageFaq(ta).items.map((q) => (q.id === 'autoKinds' ? { ...q, on: 'workflows' } : q));
  const read = useWorkflowList(realm, listRead);
  // The New workflow drawer: blank or on a copy of the selected workflow.
  const [win, openDrawer, closeDrawer] = useDrawerParam('win');
  const [created, setCreated] = useState<string | null>(null);
  // The runs of every workflow, read once for the detail and for All runs; the running ones keep their chats open, and
  // the ones whose chat waits for the person say so.
  const listed = useRuns(runsRealm);
  const runs = { ...listed, waiting: useWaitingChats(anyRunning(listed.list?.runs)) };
  const pins = useRunLeases(runs.list?.runs, undefined, runs.readAt, runs.list?.skipped ?? 0);
  const [mode] = useSearchParam('view');
  // One head for both halves of the switch, so it moves nothing: small as soon as a workflow or a run is open in either.
  const [openFlow] = useSearchParam('sel');
  const [openRun] = useSearchParam('runsel');
  const headSize = openFlow || openRun ? 'sm' as const : 'md' as const;
  const go = useGo();
  // Only a complete listing can identify the latest run. Names are local to a realm.
  // A listed workflow that names no realm belongs to the one realm the page reads; its runs always name theirs.
  const shownRealm = useAiRealm().realm;
  const home = realm ?? (isRealmOrGlobal(shownRealm) ? shownRealm : null);
  const latest = useMemo(() => {
    const byName = new Map<string, NonNullable<typeof listed.list>['runs'][number]>();
    if (listed.list && !listed.error && !listed.list.skipped) {
      for (const run of listed.list.runs) {
        const key = JSON.stringify([run.realm, run.workflow]);
        if (!byName.has(key)) byName.set(key, run);
      }
    }
    return byName;
  }, [listed.list, listed.error]);
  const columns = useMemo(
    () => [
      // What it is called and, under it, what it does. A tag only for what is not the ordinary case: a workflow that is not
      // the person's own, or one hidden from the agent.
      col.accessor('name', {
        header: t('wf.col.name'),
        cell: (c) => {
          const w = c.row.original;
          return (
            <MarkCell weight="strong" mark={<PixelSign name="steps" />}>
              <CellLines>
                <>
                  <Name>{w.name}</Name> {w.origin !== 'yours' && <Tag tip={t(`wf.originTip.${w.origin}`)}>{t(`wf.originTag.${w.origin}`)}</Tag>}{' '}
                  {w.hidden && <Tag tip={t('wf.hiddenTip')}>{t('wf.hidden')}</Tag>}
                </>
                {w.summary && <RowNote cut>{w.summary}</RowNote>}
              </CellLines>
            </MarkCell>
          );
        },
        meta: TABLE_NAME,
      }),
      col.display({
        id: 'nameInList',
        header: t('wf.col.name'),
        meta: LIST_NAME,
        cell: (c) => (
          <MarkCell weight="strong" gutter={false}>
            <CellLines>
              <Name>{c.row.original.name}</Name>
              {c.row.original.summary && <RowNote cut>{c.row.original.summary}</RowNote>}
            </CellLines>
          </MarkCell>
        ),
      }),
      col.display({ id: 'mark', header: t('wf.col.name'), meta: LEAD, cell: () => <PixelSign name="steps" /> }),
      // Off until the person turns it on in the view options: the tag beside the name says it for the rows it matters for.
      col.accessor('origin', { header: t('wf.col.origin'), cell: (c) => t(`wf.originTag.${c.getValue()}`), meta: { width: '200px', priority: 4, list: false, defaultHidden: true } }),
      ...(latest.size ? [col.display({
        id: 'recentRun',
        header: history('head'),
        meta: { priority: 1, list: 'status', wraps: true },
        cell: (c) => {
          const w = c.row.original;
          const run = latest.get(JSON.stringify([w.realm ?? home, w.name]));
          return run ? <RunSummary run={run} waiting={runs.waiting} /> : null;
        },
      })] : []),
      col.accessor('stepCount', { header: t('wf.col.steps'), cell: (c) => t('wf.steps', { count: c.getValue() }), meta: { width: '120px', priority: 2, list: 'meta' } }),
      // The facts line of a list row: the same two tags, in words.
      col.accessor((w) => [w.origin === 'yours' ? '' : t(`wf.originTag.${w.origin}`), w.hidden ? t('wf.hidden') : ''].filter(Boolean).join(' · '), { id: 'from', header: t('wf.col.origin'), enableSorting: false, meta: { table: false, list: 'meta' } }),
    ],
    [t, latest, home, history, runs.waiting],
  );
  const tc = useStrings(cardStrings);
  // One whose last run waits for the person stands first, under its own heading, only while there is one.
  const group = useMemo(() => {
    const needs = (w: Workflow) => { const run = latest.get(JSON.stringify([w.realm ?? home, w.name])); return !!run && needsYou(run, runs.waiting); };
    return read.data?.some(needs) ? { key: (w: Workflow) => (needs(w) ? 'needs' : 'rest'), order: ['needs', 'rest'] as const, label: (k: string) => tc(k === 'needs' ? 'wf.needs' : 'wf.rest') } : undefined;
  }, [read.data, latest, home, runs.waiting, tc]);
  const view = useDataView<Workflow>({
    ...(group ? { group } : {}),
    rows: read.data as Workflow[] | undefined,
    columns,
    getRowId: (w) => w.name,
    search: (w) => [w.name, w.summary],
    filters: [{ id: 'origin', label: t('wf.filter.origin'), value: (w) => w.origin, options: ORIGINS.map((o) => ({ value: o, label: t(`wf.origin.${o}`) })) }],
    sort: 'name',
    pageSize: 50,
    isLoading: read.isPending,
    error: read.error,
  });
  const open = view.activeId === undefined ? undefined : read.data?.find((w) => w.name === view.activeId);
  const [copyOf, setCopyOf] = useState<string | null>(null);
  const copying = win === 'copy-workflow' && mode !== 'runs' && !!openFlow;
  if (copyOf !== null && (!copying || copyOf !== openFlow)) setCopyOf(null);
  if (copying && !copyOf && open && open.name === openFlow) setCopyOf(open.name);
  const creating = listRead && (win === 'new-workflow' || (copying && copyOf === openFlow));
  // Change selection after the guarded drawer has left the address.
  useEffect(() => {
    if (!created || creating) return;
    setCreated(null);
    if (mode === 'runs') go(`${links.workflows}?sel=${encodeURIComponent(created)}`);
    else view.open(created);
  }, [created, creating, go, mode, view]);
  const drawer = creating && (
    <NewWorkflow computer={computer} realm={realm} listed={read.data}
      {...(copying && copyOf ? { copyOf } : {})}
      onClose={closeDrawer} onLeave={closeDrawer} onCreated={(name) => { if (closeDrawer()) setCreated(name); }} />
  );
  const make = { label: ts('new.button'), icon: 'plus' as const, onPress: () => openDrawer('new-workflow') };
  // Run in the row: the same Run form as the open workflow's (one store per workflow, RunForm.tsx), in the realm the
  // workflow was listed in, else the page's; not offered when neither names one realm.
  const runRealm = (w: Workflow) => w.realm ?? home;
  const [running, setRunning] = useState<{ flow: Workflow; realm: string } | null>(null);
  // A quick run keeps the list in place. Capture its row and realm once, even if the list refreshes.
  // The failed run an agent is asked to look at.
  const [looking, setLooking] = useState<Run | null>(null);
  const [quick, openQuick, closeQuick] = useDrawerParam('run');
  const quickFlow = !win && mode !== 'runs' && quick ? read.data?.find((w) => `workflow-${w.name}` === quick) : undefined;
  if (running && (win || mode === 'runs' || quick !== `workflow-${running.flow.name}`)) setRunning(null);
  if (!running && quickFlow) {
    const at = runRealm(quickFlow);
    if (at !== null) setRunning({ flow: quickFlow, realm: at });
  }
  const lastRun = (w: Workflow) => latest.get(JSON.stringify([w.realm ?? home, w.name]));
  const rowRun = (w: Workflow): readonly RowActionEntry[] => {
    if (runRealm(w) === null) return [];
    const title = tr('run.title', { name: w.name });
    const last = lastRun(w);
    // A terminal draws the row and not the card, so Stop run is an action of the row there; both lead to the run, which asks first.
    if (last?.state === 'running' && hostEnv().browserPage !== true) {
      return [
        { id: 'stop', label: history('act.cancel'), icon: 'stop', tone: 'danger', inline: true, opens: true, onAction: () => go(`${links.workflows}?view=runs&runsel=${encodeURIComponent(last.id)}&win=run-stop`) },
        { id: 'run', label: tc('wf.runAgain'), description: title, icon: 'play', opens: true, onAction: () => openQuick(`workflow-${w.name}`) },
      ];
    }
    const action = last?.state === 'running'
      ? { label: tc('wf.runAgain'), description: title }
      : { label: title, short: tr('run.button'), inline: true };
    return [{ id: 'run', ...action, icon: 'play', opens: true, onAction: () => openQuick(`workflow-${w.name}`) }];
  };
  // An empty list offers it in its middle; while the list cannot be read the table shows the error there, so it stays here.
  const none = read.data !== undefined && read.data.length === 0 && !read.error;
  const few = isFew(view);
  // The same head on both views, New workflow included (not where the list itself cannot be read: no realm to make one in).
  if (mode === 'runs') return <><AllRuns runs={runs} pins={pins} headSize={headSize} chatHref={chatHref}{...(realm ? { flowsRealm: realm } : {})} {...(listRead ? { primary: make } : {})} />{drawer}</>;
  return (
    <>
    <ListDetailPage views={views}
      mode="fill"
      faq={{ items, answers: namedAnswers(ta, computer), on: 'workflows' }}
      storageKey="ai-workflows"
      header={{
        leading: <PixelSign name="steps" size={32} />, title: t('wf.title'), subtitle: t('wf.desc'), size: headSize,
        // One accent per screen: an open workflow's Run owns it, so New workflow stays, quiet. With no workflow yet the
        // empty list offers it, in the middle of the page.
        primaryQuiet: view.activeId !== undefined,
        ...(few ? { actions: <ReadAgain onPress={refreshWorkflows} /> } : {}),
        ...(none ? {} : { primary: make }),
      }}
      toolbar={<HeldCreates routed computer={computer} realm={realm} onCreated={(name) => view.open(name)} />}
      list={
        <>
          <DataTable
            label={t('wf.title')}
            columns={columns}
            view={view}
            onRetry={read.refetch}
            onRefresh={refreshWorkflows}
            noMatch={t('wf.noMatch')}
            countLabel={(n) => t('wf.count', { count: n })}
            onRowAction={(w) => view.open(w.name)}
            // Beside an open workflow the rows only choose: its own Run stands in its head.
            {...(view.activeId === undefined ? { actions: rowRun } : {})}
            storageKey="ai-workflows"
            presentation="cards"
            className={cards.wide}
            bare={few}
            fill={false}
            cardRender={(w, { menu }) => {
              const at = w.realm ?? home;
              const run = lastRun(w);
              // "Not run yet" only from a whole reading of the runs, for a workflow whose realm is known.
              const never = !run && at !== null && !!listed.list && !listed.error && !listed.list.skipped;
              return <WorkflowCard workflow={w} run={run} never={never} waiting={runs.waiting} {...(view.activeId === undefined ? { onLook: setLooking } : {})} menu={menu} />;
            }}
            empty={<Nothing scene="scripts" title={t('wf.empty.title')} body={t('wf.empty.body')} action={<Button variant="primary" icon="plus" onPress={make.onPress}>{ts('new.button')}</Button>} />}
          />
        </>
      }
      detail={
        view.activeId === undefined ? null : open ? (
          <WorkflowDetail workflow={open} readAt={read.readAt} computer={computer} runs={runs} chatHref={chatHref} onCopy={() => openDrawer('copy-workflow')} />
        ) : read.data ? (
          <EmptyState size="sm" title={t('wf.gone', { computer })} />
        ) : null
      }
    />
    {drawer}
    {looking && <LookAtRun key={looking.id} run={looking} onClose={() => setLooking(null)} />}
    {running !== null &&<RunForm key={`${running.realm}/${running.flow.name}`} workflow={running.flow} realm={running.realm} computer={computer} chatHref={chatHref} onClose={closeQuick} />}
    </>
  );
}
