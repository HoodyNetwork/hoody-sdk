// The scripts page: a list/detail layout. The list is a DataTable of every script on every ready computer; the
// selection (computer handle ~ path) and the tab live in the URL, so Back and deep links work. New script is a
// wizard of steps, one URL per draft (new/Flow.tsx).
import { AgentHint, Band, ComputerLink, ComputerRequired, ComputerReads, EmptyState, ErrorState, Faq, LeaveGuard, LinkedComputerPage, ListDetailPage, ShutOutOr, StateBody, TextButton, useGo, useLinkedComputer, usePageShortcuts, useSearchParam, useStrings, useSubPath, useWindow, type PageHeaderProps } from '@kit';
import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { EXEC_DEFAULT, handleOfSel, hostEnv, namesOneComputer, useAgentScopeFacts } from '@core';
import { ExecFolderProvider, useExclusive, useExec, useHeldDeletes, useHeldWrites, useOverview, useScriptsTarget } from './data';
import { Building, openBuild, openChange, useBuildSource, useBuilds } from './parts/Building';
import { execOf, itemAfterRename, itemId, itemKey, lifecycleOf, movedAway, newKeyEnabled, parseItemId, writable } from './logic';
import { useScriptVerb } from './entries';
import { DeletedDrawer } from './parts/DeletedDrawer';
import { pageFaq } from './faq';
import { Detail, DetailActions, Gone, detailOwnsFooter, useDetailAsks } from './parts/Detail';
import { moveForm, type TestForms } from './parts/TestTab';
import { draftKey, moveDraft, typedAt, useUnsavedCode, type DraftStore, type UnsavedCode } from './parts/useEditor';
import { HeldDeletes } from './parts/HeldDeletes';
import { HeldWrites } from './parts/HeldWrites';
import { FolderContext, FolderWindow } from './parts/Folder';
import { ScriptsList, ScriptsMenu, useScriptsView } from './parts/List';
import { DraftGone, Flow, NewScriptEntry, DRAFT_ID } from './new/Flow';
import { Area } from '@kit/look';
import { StartAsk, StartLead, StartNow } from './parts/Start';
import b from './parts/Bench.module.css';
import s from './parts/parts.module.css';
import strings from './strings.en.json';
import type { CompScripts, ScriptItem } from './types';

/** The list holds the scripts of every computer: one a link named goes on as the list's Computer filter once the link is taken
 *  (`taken`), one press from all of them. */
function useLinkAsFilter(taken: boolean): void {
  const [asked, setAsked] = useSearchParam('computer');
  const shown = useScriptsTarget()?.container.id;
  const named = useRef<string | undefined>(undefined);
  if (asked !== undefined && namesOneComputer(asked)) named.current = asked;
  useEffect(() => {
    const sel = named.current;
    if (!taken || !sel || asked === sel) return;
    named.current = undefined;
    // Another computer than the link's is shown by now (the person picked it): the link no longer counts.
    if (asked === undefined && shown && sel.endsWith(`.${shown.slice(-12)}`)) setAsked(handleOfSel(sel), { replace: true });
  }, [taken, asked, shown, setAsked]);
}

export default function ScriptsPage() {
  const t = useStrings(strings);
  const { exec } = useExec();
  // A link that names its computer shows that computer's scripts, or says why not: the script's own key fits any computer of its handle.
  // The list's own Computer filter (parts/List.tsx) keeps its pick in the same parameter, as the handle.
  const link = useLinkedComputer({ handleFilters: true });
  useLinkAsFilter(!link);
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
  const [agentOpen, setAgentOpen] = useWindow('agent-help');
  const go = useGo();
  const sub = useSubPath('/scripts');
  // The Exec folder shown (?exec=): every address this page goes to keeps it, so a script of folder 3 never opens as folder 1's.
  const { exec, bad } = useExec();
  const overview = useOverview(exec);
  const withExec = (url: string): string => (exec === EXEC_DEFAULT ? url : `${url}${url.includes('?') ? '&' : '?'}exec=${exec}`);
  const [deletedOpen, setDeletedOpen] = useWindow('recently-deleted');
  // Opens by itself for an address with a folder the page cannot show; closed, the address goes back to the folder shown.
  const [folderOpen, setFolderOpen] = useWindow('script-folder');
  const [, setExecParam] = useSearchParam('exec');
  const target = useScriptsTarget();
  const web = hostEnv().browserPage === true;
  const heldWrites = useHeldWrites();

  const computers = useMemo(() => overview.data?.computers ?? [], [overview.data]);
  const items = overview.items;
  const heldDeletes = useHeldDeletes(items);
  // The computer the shell shows (the others only list their scripts): New script and the reads of one folder are about it.
  const own = useMemo(() => computers.filter((c) => !c.brief), [computers]);
  const { view, columns } = useScriptsView(items, computers, overview.isPending || (items?.length === 0 && computers.some((c) => c.reading)), overview.error);
  const sel = view.activeId;
  const select = (id: string | undefined) => view.open(id);
  const onVerb = useScriptVerb(exec, select);
  // The last move sent from here. Its answer can be lost: the list then says where the script is, and the page never turns to it by
  // itself (`moved`). `key`: its computer, project and place, as its draft is filed; an id says neither the project nor the folder.
  const sentMove = useRef<{ from: string; to: string; key: string; exec: number; item: ScriptItem } | null>(null);
  const sent = sentMove.current;
  const sentHere = sent && sent.exec === exec && sent.key === draftKey(target, sent.item) && (!target || target.container.id === sent.item.compId) ? sent : null;
  // Another computer can have the same name and the same end of its id: only the one it was sent to says where the script is.
  const movedItem = sentHere ? movedAway(items?.filter((i) => i.compId === sentHere.item.compId), sentHere.from, sentHere) : undefined;
  const moved = movedItem && sentHere?.from === sel ? { path: movedItem.path, open: () => view.open(movedItem.id, { replace: true }) } : undefined;
  const found = items?.find((i) => i.id === sel) ?? itemAfterRename(items, sel);
  // A script is read and changed on the computer the shell shows. One of another computer turns the shell to it first; when the
  // person picks another computer with a script open, that pick counts and the script closes (its typed code is kept in drafts).
  const selComp = sel === undefined ? undefined : computers.find((c) => c.id === found?.compId || sel.startsWith(`${c.handle}~`));
  const away = selComp?.brief ? selComp.id : undefined;
  const shownSel = useRef<string | undefined>(undefined);
  const { turnTo } = overview;
  // Opened at its new place, by that line or from the list: what the page kept under the old one is filed there first, and its
  // editor and Test request read it as they open.
  const filing = !!movedItem && movedItem.id === sel;
  const [, drawAgain] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!filing || !movedItem || !sentHere) return;
    sentMove.current = null;
    moveDraft(drafts, onUnsaved, sentHere.key, draftKey(target, movedItem));
    moveForm(forms, sentHere.item, movedItem.path);
    drawAgain();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per new place opened
  }, [filing]);
  const listed = away || filing ? undefined : found;
  // The open script stays open while its computer's list can't be read (one failed read, or the computer went off): only a list that
  // was read says that a script is gone. Closing it would take a new key shown once and unsaved settings with it.
  const lastOpen = useRef<{ item: ScriptItem; comp: CompScripts; exec: number } | null>(null);
  const was = lastOpen.current;
  const unread = !!was && (overview.data ? own.some((c) => c.id === was.comp.id && (c.state !== 'on' || !!c.err)) : target?.container.id === was.comp.id);
  const kept = !listed && was && was.item.id === sel && was.exec === exec && (unread || moved) ? was : null;
  const selected = listed ?? kept?.item;
  // The address holds the computer's name: after a rename it takes the new one, so the list marks the open script too. The
  // same script stays open with its unsaved settings, so nobody is asked about them (`gone`).
  const openView = view.open;
  const renamedTo = selected && selected.id !== sel ? selected.id : undefined;
  useEffect(() => {
    if (!renamedTo) return;
    openView(renamedTo, { replace: true, gone: true });
  }, [renamedTo, openView]);
  const selHere = !!selComp && !selComp.brief;
  useEffect(() => {
    if (sel === undefined || selHere) shownSel.current = sel;
    else if (away && shownSel.current === sel) openView(undefined, { replace: true, gone: true });
    else if (away) { shownSel.current = sel; turnTo(away); }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per script opened and per computer shown
  }, [sel, away, selHere]);
  // Its computer is being turned to, or its scripts are still being read: neither there nor gone.
  // So is one just renamed here, until the list has been read again.
  const [movedTo, setMovedTo] = useState<string>();
  const waits = sel !== undefined && !selected && (!!away || !!selComp?.reading || sel === movedTo || filing);
  // The script open NOW, for an answer that comes late (a delete's end, a Check in a toast): undefined on the list, in New
  // script and once the page is left. With its folder: the id leaves it out, so health.ts of folder 1 and of folder 3 share one.
  const openId = sub[0] === 'new' ? undefined : (selected?.id ?? sel);
  const openKey = openId && `${exec}|${openId}`;
  const openNow = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    openNow.current = openKey;
    return () => { openNow.current = undefined; };
  }, [openKey]);
  // A moved script's computer is read as ever: only one that can't be read is shown as it last was.
  const comp = kept && !moved ? kept.comp : selected ? computers.find((c) => c.id === selected.compId) : undefined;
  useEffect(() => {
    if (listed && comp) lastOpen.current = { item: listed, comp, exec };
    else if (!kept) lastOpen.current = null;
  });
  const canCreate = own.some((c) => c.state === 'on' && !c.err && c.caps?.revisions);
  // Read only for a folder other than 1 (no extra request on an ordinary visit), while the shown computer is on and readable.
  const exclusive = useExclusive(exec, exec !== EXEC_DEFAULT && own.some((c) => c.state === 'on' && !c.err));
  const deletedCount = computers.reduce((n, c) => n + (c.deleted?.length ?? 0), 0);
  const reload = () => overview.refetch();
  // A delete request (`delete=1`) belongs to the script it was made for and is consumed by that script's page. When that script is not
  // shown (it is gone, or the person went back to the list), the request is dropped: it must not wait for the next script opened.
  const [deleteParam, setDeleteParam] = useSearchParam('delete');
  const detailShown = !!(selected && comp);
  const { items: faqItems } = pageFaq(t, selected && comp ? withExec(`/scripts?sel=${encodeURIComponent(selected.id)}&tab=settings`) : undefined);
  // Try it and the assistant: the pane's footer under the detail (detailFooter), sharing the detail's asks. On the Code tab the
  // detail's own save bar holds them instead, so the two never stack.
  const detailKey = selected ? draftKey(target, selected) : '';
  const asks = useDetailAsks(detailKey);
  const [tabParam] = useSearchParam('tab');
  useEffect(() => {
    if (deleteParam !== undefined && items && !detailShown && !waits) setDeleteParam(undefined, { replace: true });
  }, [deleteParam, items, detailShown, waits, setDeleteParam]);

  usePageShortcuts([{ key: 'n', label: t('cmd.new'), run: () => go(withExec('/scripts/new')), enabled: newKeyEnabled(canCreate, sub) }]);
  // Being built: this browser's New script builds, shown on both views below (no computer ready, and the list)
  // and read only while one of them is shown.
  const buildsShown = sub[0] !== 'new';
  const buildSrc = useBuildSource(buildsShown);
  const builds = useBuilds(buildSrc.io, buildSrc.computers, buildsShown, buildSrc.refetch);
  const buildRoute = useSearchParam('win');
  const building = () => <Building windowRoute={buildRoute} view={builds} onOpen={(l) => openBuild(l, go)} onOpenChange={(a) => openChange(a, buildSrc.computers, go)} />;

  // New script as steps: /scripts/new mints a draft and replaces its URL; /scripts/new/<draftId> is the flow.
  if (sub[0] === 'new' && sub[1] === undefined) return <NewScriptEntry />;
  if (sub[0] === 'new' && DRAFT_ID.test(sub[1] ?? '')) {
    return (
      <Flow
        key={sub[1]}
        draftId={sub[1] as string}
        computers={own}
        read={overview.data && !own.some((c) => c.reading) ? undefined : overview.isError ? { state: 'failed', error: overview.error, retry: () => void overview.refetch() } : overview.isPending || overview.data ? { state: 'loading' } : undefined}
        taken={(items ?? []).filter((i) => own.some((c) => c.id === i.compId)).map((i) => i.route)}
        onAgain={reload}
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
    meta: computers.length === 1 && computers[0] ? (
      <ComputerLink id={computers[0].id} name={computers[0].name} variant="nav" cut />
    ) : undefined,
    menu: <ScriptsMenu computer={computers.length === 1 ? computers[0] : undefined} onFolder={() => setFolderOpen(true)} />,
    context: exec !== EXEC_DEFAULT ? <FolderContext exec={exec} exclusive={exclusive} onBack={() => go('/scripts')} /> : undefined,
    actions: <AgentHint page="scripts" facts={agentFacts} {...(agentOpen ? { isOpen: true, onOpenChange: setAgentOpen } : {})} />,
    primary: canCreate && (items?.length ?? 0) > 0 ? { label: t('action.new'), icon: 'plus', onPress: () => go(withExec('/scripts/new')) } : undefined,
  };

  // A save whose answer was lost, on any computer: shown here whichever computer is on (Home's Check links here), and above
  // ComputerRequired too, where its Check reads the save's own computer and keeps it when that cannot answer.
  // A delete whose answer was lost and whose script is not listed (gone, unreadable, another computer): its Settings tab
  // cannot be opened, so its Check and Stop tracking are here. Last, the open script whose computer can't be read right now.
  const retry = () => overview.refetch();
  const isHeld = heldWrites.rows.length + heldWrites.unnamed.length + heldDeletes.rows.length > 0;
  const notRead = kept && !moved;
  const banner = isHeld || notRead ? (
    <>
      {isHeld ? <><HeldWrites held={heldWrites} computers={computers} /><HeldDeletes held={heldDeletes} computers={computers} /></> : null}
      {notRead ? <Band tone="warn" size="table" actions={<TextButton onPress={() => void retry()}>{t('owner.tryAgain')}</TextButton>} /* noDetails: the list beside it shows the read's own failure */>{t('detail.unread', { computer: kept.comp.name })}</Band> : null}
    </>
  ) : undefined;

  const folder = folderOpen || bad !== null ? (
    <FolderWindow
      key={bad ?? ''}
      exec={exec}
      bad={bad}
      onClose={() => { if (bad !== null) setExecParam(undefined, { replace: true }); if (folderOpen) setFolderOpen(false); }}
      // An address that named no folder is not one to come back to.
      onOpen={(n) => go(n === EXEC_DEFAULT ? '/scripts' : `/scripts?exec=${n}`, { replace: bad !== null })}
    />
  ) : null;

  // Nothing to list without a computer that is on: the shell's state says so, with this page's header. A computer that is
  // on but did not answer is not "No computer selected": it says so, with Try again.
  const noneReady = !overview.isPending && !overview.error && !computers.some((c) => c.state === 'on' && !c.err);
  const silent = noneReady ? computers.filter((c) => c.state === 'on' && c.err) : [];
  const failures = silent.map((c) => ({
    id: c.id, name: c.name, error: c.readError, retry,
    reason: c.readError ? undefined : c.err === 'private' ? 'access' as const : 'unreachable' as const,
  }));
  const down = computers.find((c) => c.state !== 'on');
  if (noneReady && !silent.length && !kept) {
    return (
      <div className={s.page}>
        <ComputerRequired
          state={down ? 'stopped' : 'none'}
          lifecycle={down && lifecycleOf(down)}
          name={down?.name}
          {...(down ? { computerId: down.id } : {})}
          header={{
            title: t('title'), subtitle: t('subtitle'), context: header.context,
            menu: <ScriptsMenu onFolder={() => setFolderOpen(true)} off={t('folder.off')} />,
          }}
          top={banner ? <>{banner}{building()}</> : building()}
        />
        {folder}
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
      onAction={onVerb}
    />
  );

  const drawer = <DeletedDrawer isOpen={deletedOpen} comps={own} onClose={() => setDeletedOpen(false)} onRestored={reload} />;

  // No wrapper: ListDetailPage fills the main area's height itself (height: 100%), as on the other list/detail pages.
  // A wrapper without a height would let the page grow to its content, and the main area would scroll instead of the detail.
  return (
    <>
      <ListDetailPage
        storageKey="scripts"
        // On the web an open script takes the start page's place, and the questions with it (Detail draws them in its head).
        {...(web && detailShown ? {} : { faq: { items: faqItems } })}
        // On the web the lead is the start page's head and the bench is the whole page of an open script.
        {...(web ? { detailAt: 'replace' as const, className: b.open } : { header })}
        // Saves not confirmed, whatever brought the person here (Home's Needs you, or this page on its own), each with its Check.
        banner={banner}
        list={(noneReady && down) || silent.length || (overview.isError && !items) ? (
          <div className={s.listWrap}>
            {web ? <StartLead folder={header.context} more={<>{header.actions}{header.menu}</>} /> : null}
            {building()}
            {noneReady && down && !silent.length ? (
              <ComputerRequired inline state="stopped" lifecycle={lifecycleOf(down)} name={down.name} computerId={down.id} />
            ) : silent.length ? (
              <ShutOutOr failures={failures} place="frame"><ComputerReads failures={failures} /></ShutOutOr>
            ) : <ErrorState error={overview.error} onRetry={retry} />}
          </div>
        ) : web ? (
          <div className={b.start}>
            <StartLead folder={header.context} more={<>{header.actions}{header.menu}</>} />
            {canCreate ? <StartAsk onNew={() => go(withExec('/scripts/new'))} ideas={(name) => withExec(`/scripts/new?idea=${name}`)} /> : null}
            <Area className={b.listArea} sign="scripts" title={t('bench.yours')} count={items?.length} action={header.meta}>
              {items && items.length > 0 ? (
                <StartNow
                  items={items}
                  onOpen={(i) => select(i.id)}
                  onFix={(i) => {
                    const c = computers.find((x) => x.id === i.compId);
                    return c && writable(i, c.caps) === 'ok' && c.agent.writer ? () => go(withExec(`/scripts?sel=${encodeURIComponent(i.id)}&ai=1`)) : undefined;
                  }}
                />
              ) : null}
              {list}
            </Area>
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
              questions={web ? <Faq faq={{ items: faqItems }} /> : undefined}
              onChanged={reload}
              onDeleted={() => {
                forms.delete(itemKey(selected));
                // `gone` asks nothing about unsaved changes: only the deleted script is closed by it, never one opened since.
                if (openNow.current === `${exec}|${selected.id}`) view.open(undefined, { gone: true });
                reload();
              }}
              moved={moved}
              onMoving={(to) => { sentMove.current = to === null ? null : { from: selected.id, to: itemId(comp.handle, to), key: detailKey, exec, item: selected }; }}
              onMoved={(to) => {
                const next = itemId(comp.handle, to);
                sentMove.current = null;
                moveForm(forms, selected, to);
                // Only the script that was moved is followed, never one opened since.
                if (openNow.current === `${exec}|${selected.id}`) { setMovedTo(next); view.open(next, { replace: true, gone: true }); }
                void Promise.resolve(reload()).finally(() => setMovedTo(undefined));
              }}
            />
          ) : waits ? (
            <StateBody state={{ kind: 'loading', rows: 4 }} />
          ) : selComp && selComp.state !== 'on' ? (
            <ComputerRequired inline state="stopped" lifecycle={lifecycleOf(selComp)} name={selComp.name} computerId={selComp.id} />
          ) : selComp?.err && !silent.length ? (
            <ComputerReads failures={[{ id: selComp.id, name: selComp.name, error: selComp.readError, retry, reason: selComp.readError ? undefined : selComp.err === 'private' ? 'access' as const : 'unreachable' as const }]} />
          ) : sel !== undefined && !silent.length && items ? (
            <Gone key={sel} onBack={() => select(undefined)} typed={() => typedAt(drafts, parseItemId(sel, exec))} moved={moved} />
          ) : null
        }
        detailFooter={!web && selected && comp && !detailOwnsFooter(selected, comp, tabParam) ? <DetailActions item={selected} comp={comp} asks={asks} /> : undefined}
      />
      {drawer}
      {folder}
    </>
  );
}

export { EmptyState };
