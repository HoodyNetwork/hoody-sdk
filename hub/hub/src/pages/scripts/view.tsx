// The scripts page: a list/detail layout. The list is a DataTable of every script on every ready computer; the
// selection (computer handle ~ path) and the tab live in the URL, so Back and deep links work. New script is a
// wizard of steps, one URL per draft (new/Flow.tsx).
import { AgentHint, Band, ComputerRequired, ComputerReads, EmptyState, ErrorState, LeaveGuard, LinkedComputerPage, ListDetailPage, TextButton, useGo, useLinkedComputer, usePageShortcuts, useSearchParam, useStrings, useSubPath, type PageHeaderProps } from '@kit';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { EXEC_DEFAULT, useAgentScopeFacts } from '@core';
import { ExecFolderProvider, useExclusive, useExec, useHeldDeletes, useHeldWrites, useOverview, useScriptsTarget } from './data';
import { Building, openBuild, openChange, useBuildSource, useBuilds } from './parts/Building';
import { execOf, itemAfterRename, itemId, itemKey, lifecycleOf, newKeyEnabled, parseItemId } from './logic';
import { useRunScript } from './parts/runScript';
import { DeletedDrawer } from './parts/DeletedDrawer';
import { pageFaq } from './faq';
import { Detail, DetailActions, Gone, detailOwnsFooter, useDetailAsks } from './parts/Detail';
import type { TestForms } from './parts/TestTab';
import { draftKey, typedAt,useUnsavedCode, type DraftStore, type UnsavedCode } from './parts/useEditor';
import { HeldDeletes } from './parts/HeldDeletes';
import { HeldWrites } from './parts/HeldWrites';
import { FolderAdvanced, FolderContext } from './parts/Folder';
import { ScriptsList, useScriptsView } from './parts/List';
import { DraftGone, Flow, NewScriptEntry, DRAFT_ID } from './new/Flow';
import s from './parts/parts.module.css';
import strings from './strings.en.json';
import type { CompScripts, ScriptItem } from './types';

export default function ScriptsPage() {
  const t = useStrings(strings);
  const { exec } = useExec();
  // A link that names its computer shows that computer's scripts, or says why not: the script's own key fits any computer of its handle.
  // The list's own Computer filter (parts/List.tsx) keeps its pick in the same parameter, as the handle.
  const link = useLinkedComputer({ handleFilters: true });
  // Unsaved code of a script the person left for another one, by computer and full path: kept while Scripts is open, New
  // script included, and dropped when it is left. So a way out of Scripts asks first, and only that.
  const [drafts] = useState<DraftStore>(() => new Map());
  // The same for a request typed under Test. Leaving Scripts does not ask about it.
  const [forms] = useState<TestForms>(() => new Map());
  const code = useUnsavedCode();
  const guard = <LeaveGuard active={code.any} saving={code.saving} within="/scripts" />;
  if (link) return <>{guard}<LinkedComputerPage link={link} header={{ title: t('title'), subtitle: t('subtitle') }} /></>;
  // Every part reads the folder the page shows from here (the per-script reads, New script).
  return (
    <ExecFolderProvider value={exec}>
      {guard}
      <ScriptsPageIn drafts={drafts} forms={forms} onUnsaved={code.tell} />
    </ExecFolderProvider>
  );
}

function ScriptsPageIn({ drafts, forms, onUnsaved }: { drafts: DraftStore; forms: TestForms; onUnsaved: (key: string, now: UnsavedCode | null) => void }) {
  const t = useStrings(strings);
  const agentFacts = useAgentScopeFacts();
  const { items: faqItems } = pageFaq(t);
  const go = useGo();
  const sub = useSubPath('/scripts');
  // The Exec folder shown (?exec=): every address this page goes to keeps it, so a script of folder 3 never opens as folder 1's.
  const { exec, bad } = useExec();
  const overview = useOverview(exec);
  const withExec = (url: string): string => (exec === EXEC_DEFAULT ? url : `${url}${url.includes('?') ? '&' : '?'}exec=${exec}`);
  const [deletedOpen, setDeletedOpen] = useState(false);
  const target = useScriptsTarget();
  const run = useRunScript();
  const heldWrites = useHeldWrites();

  const computers = useMemo(() => overview.data?.computers ?? [], [overview.data]);
  const items = overview.items;
  const heldDeletes = useHeldDeletes(items);
  const { view, columns } = useScriptsView(items, computers, overview.isPending, overview.error);
  const sel = view.activeId;
  const select = (id: string | undefined) => view.open(id);
  const listed = items?.find((i) => i.id === sel) ?? itemAfterRename(items, sel);
  // The open script stays open while its computer's list can't be read (one failed read, or the computer went off): only a list that
  // was read says that a script is gone. Closing it would take a new key shown once and unsaved settings with it.
  const lastOpen = useRef<{ item: ScriptItem; comp: CompScripts; exec: number } | null>(null);
  const was = lastOpen.current;
  const unread = !!was && (overview.data ? computers.some((c) => c.id === was.comp.id && (c.state !== 'on' || !!c.err)) : target?.container.id === was.comp.id);
  const kept = !listed && was && was.item.id === sel && was.exec === exec && unread ? was : null;
  const selected = listed ?? kept?.item;
  // The address holds the computer's name: after a rename it takes the new one, so the list marks the open script too. The
  // same script stays open with its unsaved settings, so nobody is asked about them (`gone`).
  const openView = view.open;
  const renamedTo = selected && selected.id !== sel ? selected.id : undefined;
  useEffect(() => {
    if (renamedTo) openView(renamedTo, { replace: true, gone: true });
  }, [renamedTo, openView]);
  // The script open NOW, for an answer that comes late (a delete's end, a Check in a toast): undefined on the list, in New
  // script and once the page is left. With its folder: the id leaves it out, so health.ts of folder 1 and of folder 3 share one.
  const openId = sub[0] === 'new' ? undefined : (selected?.id ?? sel);
  const openKey = openId && `${exec}|${openId}`;
  const openNow = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    openNow.current = openKey;
    return () => { openNow.current = undefined; };
  }, [openKey]);
  const comp = kept ? kept.comp : selected ? computers.find((c) => c.id === selected.compId) : undefined;
  useEffect(() => {
    if (listed && comp) lastOpen.current = { item: listed, comp, exec };
    else if (!kept) lastOpen.current = null;
  });
  const canCreate = computers.some((c) => c.state === 'on' && !c.err && c.caps?.revisions);
  // Read only for a folder other than 1 (no extra request on an ordinary visit), while the shown computer is on and readable.
  const exclusive = useExclusive(exec, exec !== EXEC_DEFAULT && computers.some((c) => c.state === 'on' && !c.err));
  const deletedCount = computers.reduce((n, c) => n + (c.deleted?.length ?? 0), 0);
  const reload = () => overview.refetch();
  // A delete request (`delete=1`) belongs to the script it was made for and is consumed by that script's page. When that script is not
  // shown (it is gone, or the person went back to the list), the request is dropped: it must not wait for the next script opened.
  const [deleteParam, setDeleteParam] = useSearchParam('delete');
  const detailShown = !!(selected && comp);
  // Try it and the assistant: the pane's footer under the detail (detailFooter), sharing the detail's asks. On the Code tab the
  // detail's own save bar holds them instead, so the two never stack.
  const detailKey = selected ? draftKey(target, selected) : '';
  const asks = useDetailAsks(detailKey);
  const [tabParam] = useSearchParam('tab');
  useEffect(() => {
    if (deleteParam !== undefined && items && !detailShown) setDeleteParam(undefined, { replace: true });
  }, [deleteParam, items, detailShown, setDeleteParam]);

  usePageShortcuts([{ key: 'n', label: t('cmd.new'), run: () => go(withExec('/scripts/new')), enabled: newKeyEnabled(canCreate, sub) }]);
  // Being built: this browser's New script builds, shown on both views below (no computer ready, and the list)
  // and read only while one of them is shown.
  const buildsShown = sub[0] !== 'new';
  const buildSrc = useBuildSource(buildsShown);
  const builds = useBuilds(buildSrc.io, buildSrc.computers, buildsShown, buildSrc.refetch);
  const building = () => <Building view={builds} onOpen={(l) => openBuild(l, go)} onOpenChange={(a) => openChange(a, buildSrc.computers, go)} />;

  // New script as steps: /scripts/new mints a draft and replaces its URL; /scripts/new/<draftId> is the flow.
  if (sub[0] === 'new' && sub[1] === undefined) return <NewScriptEntry />;
  if (sub[0] === 'new' && DRAFT_ID.test(sub[1] ?? '')) {
    return (
      <Flow
        key={sub[1]}
        draftId={sub[1] as string}
        computers={computers}
        read={overview.data ? undefined : overview.isError ? { state: 'failed', error: overview.error, retry: () => void overview.refetch() } : overview.isPending ? { state: 'loading' } : undefined}
        taken={(items ?? []).map((i) => i.route)}
        onCancel={() => go(withExec('/scripts'))}
        onAnother={() => go(withExec('/scripts/new'))}
        onOpen={(handle, path, tab) => {
          reload();
          const sel = `sel=${encodeURIComponent(itemId(handle, path))}`;
          // The made script's own folder (its path's), never the folder the page shows now: another folder holds another script.
          const n = execOf(path) ?? exec;
          go(`/scripts?${sel}${tab ? `&tab=${tab}` : ''}${n !== EXEC_DEFAULT ? `&exec=${n}` : ''}`);
        }}
      />
    );
  }
  if (sub[0] === 'new') return <DraftGone onNew={() => go(withExec('/scripts/new'))} onScripts={() => go(withExec('/scripts'))} />;

  const header: PageHeaderProps = {
    title: t('title'),
    subtitle: t('subtitle'),
    context: exec !== EXEC_DEFAULT ? <FolderContext exec={exec} onBack={() => go('/scripts')} /> : undefined,
    actions: <AgentHint page="scripts" facts={agentFacts} />,
    primary: canCreate && (items?.length ?? 0) > 0 ? { label: t('action.new'), icon: 'plus', onPress: () => go(withExec('/scripts/new')) } : undefined,
  };

  // A save whose answer was lost, on any computer: shown here whichever computer is on (Home's Check links here), and above
  // ComputerRequired too, where its Check reads the save's own computer and keeps it when that cannot answer.
  // A delete whose answer was lost and whose script is not listed (gone, unreadable, another computer): its Settings tab
  // cannot be opened, so its Check and Stop tracking are here. Last, the open script whose computer can't be read right now.
  const retry = () => overview.refetch();
  const isHeld = heldWrites.rows.length + heldWrites.unnamed.length + heldDeletes.rows.length > 0;
  const banner = isHeld || kept ? (
    <>
      {isHeld ? <><HeldWrites held={heldWrites} computers={computers} /><HeldDeletes held={heldDeletes} computers={computers} /></> : null}
      {kept ? <Band tone="warn" size="table" actions={<TextButton onPress={() => void retry()}>{t('owner.tryAgain')}</TextButton>} /* noDetails: the list beside it shows the read's own failure */>{t('detail.unread', { computer: kept.comp.name })}</Band> : null}
    </>
  ) : undefined;

  // Nothing to list without a computer that is on: the shell's state says so, with this page's header. A computer that is
  // on but did not answer is not "No computer selected": it says so, with Try again.
  const noneReady = !overview.isPending && !overview.error && !computers.some((c) => c.state === 'on' && !c.err);
  const silent = noneReady ? computers.filter((c) => c.state === 'on' && c.err) : [];
  const down = computers.find((c) => c.state !== 'on');
  if (noneReady && !silent.length && !kept) {
    return (
      <div className={s.page}>
        <ComputerRequired
          state={down ? 'stopped' : 'none'}
          lifecycle={down && lifecycleOf(down)}
          name={down?.name}
          {...(down ? { computerId: down.id } : {})}
          header={{ title: t('title'), subtitle: t('subtitle') }}
          top={banner ? <>{banner}{building()}</> : building()}
        />
      </div>
    );
  }

  const list = (
    <ScriptsList
      view={view}
      columns={columns}
      items={items}
      computers={computers}
      onRetry={retry}
      canCreate={canCreate}
      deletedCount={deletedCount}
      onDeleted={() => setDeletedOpen(true)}
      onNew={() => go(withExec('/scripts/new'))}
      exec={exec}
      building={building()}
      foot={<FolderAdvanced exec={exec} bad={bad} exclusive={exclusive} onOpen={(n) => go(n === EXEC_DEFAULT ? '/scripts' : `/scripts?exec=${n}`)} />}
      onAction={(i, a) => {
        if (a === 'open') select(i.id);
        else if (a === 'test') go(withExec(`/scripts?sel=${encodeURIComponent(i.id)}&tab=test`));
        else if (a === 'toggle') go(withExec(`/scripts?sel=${encodeURIComponent(i.id)}&tab=settings`));
        else if (a === 'delete') go(withExec(`/scripts?sel=${encodeURIComponent(i.id)}&tab=settings&delete=1`));
        else if (a === 'ai') go(withExec(`/scripts?sel=${encodeURIComponent(i.id)}&ai=1`));
        else if (a === 'run') run(i);
      }}
    />
  );

  const drawer = <DeletedDrawer isOpen={deletedOpen} comps={computers} onClose={() => setDeletedOpen(false)} onRestored={reload} />;

  // No wrapper: ListDetailPage fills the main area's height itself (height: 100%), as on the other list/detail pages.
  // A wrapper without a height would let the page grow to its content, and the main area would scroll instead of the detail.
  return (
    <>
      <ListDetailPage
        storageKey="scripts"
        faq={{ items: faqItems }}
        header={header}
        // Saves not confirmed, whatever brought the person here (Home's Needs you, or this page on its own), each with its Check.
        banner={banner}
        list={(noneReady && down) || silent.length || (overview.isError && !items) ? (
          <div className={s.listWrap}>
            {building()}
            {noneReady && down && !silent.length ? (
              <ComputerRequired inline state="stopped" lifecycle={lifecycleOf(down)} name={down.name} computerId={down.id} />
            ) : silent.length ? (
              <ComputerReads failures={silent.map((c) => ({
                id: c.id, name: c.name, error: c.readError, retry,
                reason: c.readError ? undefined : c.err === 'private' ? 'access' as const : 'unreachable' as const,
              }))} />
            ) : <ErrorState error={overview.error} onRetry={retry} />}
          </div>
        ) : list}
        detail={
          selected && comp ? (
            <Detail
              // One editor per project, computer and path: the same container id in another project is another editor.
              key={detailKey}
              item={selected}
              comp={comp}
              drafts={drafts}
              forms={forms}
              onUnsaved={onUnsaved}
              asks={asks}
              onChanged={reload}
              onDeleted={() => {
                forms.delete(itemKey(selected));
                // `gone` asks nothing about unsaved changes: only the deleted script is closed by it, never one opened since.
                if (openNow.current === `${exec}|${selected.id}`) view.open(undefined, { gone: true });
                reload();
              }}
            />
          ) : sel !== undefined && !silent.length && items ? (
            <Gone key={sel} onBack={() => select(undefined)} typed={() => typedAt(drafts, parseItemId(sel, exec))} />
          ) : null
        }
        detailFooter={selected && comp && !detailOwnsFooter(selected, comp, tabParam) ? <DetailActions item={selected} comp={comp} asks={asks} /> : undefined}
      />
      {drawer}
    </>
  );
}

export { EmptyState };
