// One script: header (name, status, address; the ⋯ menu) and tabs (Overview, Code, Test, Settings; the open tab is in the URL),
// drawn by the kit's DetailPage. Try it and the assistant ("Fix with the assistant" when it is failing) are the pane's footer
// (DetailActions, the page's ListDetailPage `detailFooter`); on Code, where the code can be written, the detail's own save bar
// (Discard, Save) holds them instead.
import { BackButton, Band, Button, CodeBlock, ComputerLink, DetailFooter, DetailPage, EmptyState, InfoTip, RestartLine, RowNote, Stack, TextButton, useFieldAboveFoot, usePageShortcuts, useSearchParam, useStrings } from '@kit';
import { DetailHeader, InfoTip as Tip, PixelSign, useContainerNarrow } from '@kit';
import { hostEnv } from '@core';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AssistantLine, Bench, HowItRuns, type BenchView } from './Bench';
import { useFailures, useScriptsTarget } from '../data';
import { pageFaq } from '../faq';
import { itemKey, probeRoute, writable } from '../logic';
import strings from '../strings.en.json';
import type { CompScripts, ScriptItem } from '../types';
import { useAskOut } from './useAsk';
import { InlineOutcome } from './Bits';
import { CodeTab } from './CodeTab';
import { StatusChip } from './List';
import { OverviewTab } from './OverviewTab';
import { MoveScript } from './MoveScript';
import { OwnerHeld } from './OwnerHeld';
import { RunIt } from './RunIt';
import { useRunScript } from './runScript';
import { SettingsTab } from './SettingsTab';
import { TestTab, formIn, type TestForm, type TestForms } from './TestTab';
import { AiDrawer } from './AiDrawer';
import { canWriteCode, useEditor, type DraftStore, type UnsavedCode } from './useEditor';
import s from './parts.module.css';
import b from './Bench.module.css';

const TABS = ['overview', 'code', 'test', 'settings'] as const;

export interface DetailProps {
  item: ScriptItem;
  comp: CompScripts;
  onChanged: () => unknown;
  onDeleted: () => void;
  /** After a rename or move: the script stands at `to` (from the scripts root). Without it, no way to do so is offered. */
  onMoved?: (to: string) => void;
  /** Its move to `to` is sent now: the answer can be lost, and this detail with it. null: it was refused, nothing moved. */
  onMoving?: (to: string | null) => void;
  /** A lost answer, found later: the script stands at `path`. This detail stays as it is until the person opens it there. */
  moved?: { path: string; open: () => void };
  /** The page's kept drafts: a changed script keeps its text while another one is open. */
  drafts?: DraftStore;
  /** The page's kept Test requests, the same way. */
  forms?: TestForms;
  /** Told what this script's code would lose if the page were left (the page's leave question). */
  onUnsaved?: (key: string, now: UnsavedCode | null) => void;
  /** Try it and the assistant's drawer, shared with the pane footer the page draws (useDetailAsks). */
  asks?: DetailAsks;
  /** The page's questions, drawn in the head of the web's bench. */
  questions?: ReactNode;
}

/** The script's own actions, shared by the detail and the pane footer the page draws (ListDetailPage `detailFooter`): the pending
 *  Try it ask and whether the assistant's drawer is open. Both belong to one script (`key`, the detail's own key): each
 *  script starts with neither action pending. */
export interface DetailAsks {
  /** Try it: opens Test and asks it to move focus to its Send. The ask is pending until Test has tried once (0 = none), so a
   *  later visit to Test by its tab never moves focus again; a count, so a second press asks again even before that. */
  tryIt: number;
  openTry: () => void;
  sendFocused: () => void;
  aiOpen: boolean;
  setAiOpen: (open: boolean) => void;
}

/** Share Try it and assistant requests between the selected script and its footer. */
export function useDetailAsks(key: string): DetailAsks {
  const [, setTab] = useSearchParam('tab');
  const [st, setSt] = useState({ key, tryIt: 0, aiOpen: false });
  const cur = st.key === key ? st : { key, tryIt: 0, aiOpen: false };
  const openTry = useCallback(() => {
    setTab('test', { replace: true });
    setSt((s) => ({ key, aiOpen: s.key === key && s.aiOpen, tryIt: (s.key === key ? s.tryIt : 0) + 1 }));
  }, [key, setTab]);
  const sendFocused = useCallback(() => setSt((s) => ({ key, aiOpen: s.key === key && s.aiOpen, tryIt: 0 })), [key]);
  const setAiOpen = useCallback((open: boolean) => setSt((s) => ({ key, tryIt: s.key === key ? s.tryIt : 0, aiOpen: open })), [key]);
  return { tryIt: cur.tryIt, aiOpen: cur.aiOpen, openTry, sendFocused, setAiOpen };
}

/** Whether the detail of `item` draws its own footer (the Code tab's save bar, which then holds Try it and the assistant
 *  too): the page leaves its pane footer out meanwhile, so the two never stack. */
export function detailOwnsFooter(item: ScriptItem, comp: CompScripts, tab: string | undefined): boolean {
  return tab === 'code' && canWriteCode(item, comp);
}

/** Try it and the assistant ("Fix with the assistant" when it is failing; only where the assistant can write the script). */
function objectActions(t: (k: never) => string, item: ScriptItem, comp: CompScripts, asks: DetailAsks) {
  const canAi = writable(item, comp.caps) === 'ok' && comp.agent.writer;
  return [
    <Button key="try" icon="play" onPress={asks.openTry}>
      {t('try.primary' as never)}
    </Button>,
    canAi ? (
      <Button key="ai" icon="sparkle" onPress={() => asks.setAiOpen(true)}>
        {t((item.status === 'failing' ? 'ai.fixPrimary' : 'ai.primary') as never)}
      </Button>
    ) : null,
  ];
}

/** The script's actions in the pane's own footer (ListDetailPage `detailFooter`), under the scroll box. */
export function DetailActions({ item, comp, asks }: { item: ScriptItem; comp: CompScripts; asks: DetailAsks }) {
  const t = useStrings(strings);
  return <DetailFooter>{objectActions(t as never, item, comp, asks)}</DetailFooter>;
}

/** Show the selected script and keep edits with the script they belong to. */
export function Detail({ item, comp, onChanged, onDeleted, onMoved, onMoving, moved, drafts, forms, onUnsaved, asks: given, questions }: DetailProps) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const phone = useContainerNarrow(520);
  const [tabParam, setTab] = useSearchParam('tab');
  const tab = (TABS as readonly string[]).includes(tabParam ?? '') ? (tabParam as (typeof TABS)[number]) : 'overview';
  const [aiParam, setAi] = useSearchParam('ai');
  const windowRoute = useSearchParam('win');
  // The page passes the asks its footer shares; a detail drawn alone keeps its own.
  const own = useDetailAsks(itemKey(item));
  const asks = given ?? own;
  const { tryIt, aiOpen, setAiOpen } = asks;
  // Delete from the header menu (or a list row's, which arrives as `delete=1`): the Settings tab opens its own confirmation, the one
  // implementation. A count, so a second ask opens it again; pending until Settings has seen it.
  const [delParam, setDelParam] = useSearchParam('delete');
  const [deleteAsk, setDeleteAsk] = useState(0);
  const askDelete = () => {
    setTab('settings', { replace: true });
    setDeleteAsk((n) => n + 1);
  };
  // Set or change the schedule (Overview's Schedule card): Settings opens and moves focus to the schedule
  // field, the one place it is written. A count, like Try it, so a second press asks again; pending until Settings has seen it.
  const [schedAsk, setSchedAsk] = useState(0);
  // Run now on the Schedule card: the list's own run, so the lock and its answers are one.
  const runScript = useRunScript();
  const runShown = useScriptsTarget()?.container.id === item.compId;
  const openSchedule = () => {
    setTab('settings', { replace: true });
    setSchedAsk((n) => n + 1);
  };
  useEffect(() => {
    if (delParam === '1') {
      setTab('settings', { replace: true });
      setDeleteAsk((n) => n + 1);
      setDelParam(undefined, { replace: true });
    }
  }, [delParam, setDelParam, setTab]);
  const ed = useEditor(item, comp, onChanged, t as never, drafts, onUnsaved);
  // The Test tab's typed request, kept while another tab is shown (only the open tab is drawn), and by the page while another
  // script is. A detail drawn alone keeps its own.
  const [testForm] = useState<{ current: TestForm | null }>(() => (forms ? formIn(forms, itemKey(item)) : { current: null }));
  const failures = useFailures(item.id, !!comp.caps?.executions && item.status === 'failing', !!item.schedule);
  const w = writable(item, comp.caps);
  const canAi = w === 'ok' && comp.agent.writer;

  // On the web the script is one bench (parts/Bench.tsx); the terminal keeps the tabs. The bench's assistant folds to a line.
  const web = hostEnv().browserPage === true;
  // A field pressed while half out of view at the edge of the bench's panel comes wholly into view (Code has its own, CodeTab.tsx).
  const fieldInView = useFieldAboveFoot<HTMLDivElement>(undefined, { within: ':scope' });
  const [folded, setFolded] = useState(false);
  const openAi = () => { setFolded(false); setAiOpen(true); setTab(undefined, { replace: true }); };
  // `?ai=1` opens the assistant wherever the link points: on the web it stands with the code, so that view comes with it.
  useEffect(() => {
    if (aiParam !== '1') return;
    setAiOpen(true);
    if (web) { setFolded(false); setTab(undefined, { replace: true }); }
    setAi(undefined, { replace: true });
  }, [aiParam, setAi, setAiOpen, setTab, web]);

  usePageShortcuts([
    ...(web
      ? [
          { key: '1', label: t('tab.code'), run: () => setTab(undefined, { replace: true }) },
          { key: '2', label: t('bench.results'), run: () => setTab('overview', { replace: true }) },
          { key: '3', label: t('tab.settings'), run: () => setTab('settings', { replace: true }) },
          { key: '4', label: t('bench.run'), run: asks.openTry },
        ]
      : TABS.map((id, i) => ({ key: String(i + 1), label: t(`tab.${id}` as never), run: () => setTab(i === 0 ? undefined : id, { replace: true }) }))),
    { key: 'f', label: t('ai.primary'), run: () => (web ? openAi() : setAiOpen(true)), enabled: canAi },
  ]);

  const address = comp.origin ? `${comp.origin}${item.pattern}` : item.pattern;
  // The Code tab's save bar, where the code can be written: the detail's own sticky footer, which then also holds Try it and the
  // assistant (the page leaves its pane footer out on this tab, detailOwnsFooter), so the two bars never stack. Its outcome line
  // sits above the buttons, Save is the one primary, last; each button keeps its key, so the ones that come and go with a held
  // save never take another's focus.
  const saveBar = detailOwnsFooter(item, comp, tab);
  const showSaveControls = ed.dirty && ed.out?.kind !== 'pending';
  const saveControls = showSaveControls ? (
    <>
      <Button key="discard" size="sm" variant="ghost" onPress={ed.discard} isDisabled={ed.locked}>{t('code.discard')}</Button>
      <Button key="save" size="sm" variant="primary" icon="check" shortcut="Mod+S" aria-keyshortcuts="" busy={ed.busy} isDisabled={ed.locked} onPress={() => void ed.save()}>{t('code.save')}</Button>
    </>
  ) : null;
  const footer = saveBar ? (
    <DetailFooter {...(ed.out && ed.out.kind !== 'done' ? { body: <InlineOutcome out={ed.out} what="save" onCheck={() => ed.check()} checking={ed.checking} onDismiss={ed.dismiss} onForce={ed.force} /> } : {})}>
      {objectActions(t as never, item, comp, asks)}
      {showSaveControls ? <RowNote>{t('code.unsaved')}</RowNote> : null}
      {showSaveControls ? (
        <Button key="discard" variant="ghost" onPress={ed.discard} isDisabled={ed.locked}>
          {t('code.discard')}
        </Button>
      ) : null}
      {showSaveControls ? (
        // Mod+S saves from the editor (CodeTab onSave), not from this button: the badge shows it, nothing announces it here.
        <Button key="save" variant="primary" icon="check" shortcut="Mod+S" aria-keyshortcuts="" busy={ed.busy} isDisabled={ed.locked} onPress={() => void ed.save()}>
          {t('code.save')}
        </Button>
      ) : null}
    </DetailFooter>
  ) : undefined;

  // A window of the results (a link, a run, a removal) opens over the results, whatever the middle showed.
  const winAsked = windowRoute[0];
  const resultsAsked = !!winAsked && (winAsked === 'public-link' || winAsked === 'run-script' || winAsked.startsWith('remove-link-'));
  useEffect(() => {
    if (web && resultsAsked && tabParam !== 'overview') setTab('overview', { replace: true });
  }, [web, resultsAsked, tabParam, setTab]);

  const canMove = w === 'ok' && !!comp.caps?.moves && !!onMoved;
  const setWin = windowRoute[1];
  const closeMove = () => setWin(undefined, { replace: true, keepScroll: true, gone: true });
  // What is chosen or typed in Settings and with the assistant lives in this detail only: a move would drop it.
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const askOut = useAskOut(comp, item.path) === true;
  // Found later: the list is read again and the page says where the script is (`moved`). An answer that comes once the window was
  // left touches no window and no address: another one may stand there by then, of this script or of another.
  const winNow = useRef<string | undefined>(undefined);
  useEffect(() => { winNow.current = winAsked; return () => { winNow.current = undefined; }; }, [winAsked]);
  const found = (to: string) => { if (winNow.current === 'rename') { onMoving?.(to); closeMove(); } onChanged(); };
  const moving = canMove && winAsked === 'rename' ? (
    <MoveScript
      key={itemKey(item)} item={item} comp={comp} unsaved={ed.dirty || settingsOpen || askOpen || askOut} moved={!!moved}
      onClose={closeMove}
      onSend={onMoving}
      // The window leaves the address first: it would open again on the script at its new place.
      onMoved={(to) => { if (winNow.current !== 'rename') { onChanged(); return; } ed.forget(); closeMove(); onMoved(to); }}
      onFound={found}
    />
  ) : null;
  const menu = [
    // No step of its own in the history: after the move, Back would lead to the script's old place, where nothing is.
    ...(canMove && !moved ? [{ id: 'rename', label: t('menu.rename'), icon: 'pen' as const, onAction: () => setWin('rename', { replace: true, keepScroll: true }) }] : []),
    ...(item.served ? [{ id: 'copy', label: t(item.dynamic ? 'menu.copyPattern' : 'menu.copy'), icon: 'copy' as const, copy: address, onAction: () => undefined }] : []),
    { id: 'delete', label: t('menu.delete'), icon: 'trash' as const, tone: 'danger' as const, onAction: askDelete },
  ];
  const notice = moved ? (
    // A waiting question comes first: its answer can be read, or closed, only here.
    <Band size="table" actions={askOut && canAi
      ? <TextButton onPress={() => (web ? openAi() : setAiOpen(true))}>{t('bench.askWaiting')}</TextButton>
      : <TextButton onPress={moved.open}>{t('menu.open')}</TextButton>}>{askOut ? `${t('move.asked')} ` : ''}{t('move.nowAt', { route: probeRoute(moved.path) ?? moved.path })}</Band>
  ) : w === 'managed' ? <Band size="table">{t('notice.managed', { template: item.managed?.template ?? '' })}</Band> : w === 'old' && comp.instances !== null ? <Band size="table"><RestartLine computer={comp} onReady={onChanged}>{t('notice.old')}</RestartLine></Band> : w === 'old' || w === 'unknown' ? <OwnerHeld comp={comp} onChanged={onChanged} old={w === 'old'} /> : undefined;
  const overview = <Stack gap={4}><OverviewTab bench={web} windowRoute={windowRoute} item={item} comp={comp} onChanged={onChanged} linkFaq={byId.publicLink} onSetSchedule={openSchedule} onOpenSettings={w === 'ok' ? () => setTab('settings', { replace: true }) : undefined} onRunNow={() => runScript(item)} runShown={runShown} /><RunIt quiet={web} item={item} comp={comp} /></Stack>;
  const settings = <SettingsTab key={itemKey(item)} item={item} comp={comp} onChanged={onChanged} onDeleted={() => { ed.forget(); onDeleted(); }} askDelete={deleteAsk} onAsked={() => setDeleteAsk(0)} secretsFaq={byId.secrets} settingsFaq={byId.settingsAtTop} focusSchedule={schedAsk} onScheduleFocused={() => setSchedAsk(0)} onUnsaved={setSettingsOpen} moved={!!moved} />;

  if (web) {
    const view: BenchView = tabParam === 'settings' ? 'settings' : tabParam === 'overview' || resultsAsked ? 'results' : 'code';
    const show = (v: BenchView) => setTab(v === 'code' ? undefined : v === 'results' ? 'overview' : 'settings', { replace: true });
    return (
      <Bench
        head={<>
          {moving}
          {/* The page's questions, while a script is open: their "?" stands in this head, the start page's head is away. */}
          {questions}
          <DetailHeader
            // On a phone the name needs the room: no sign, as on every page there.
            leading={phone ? undefined : <PixelSign name="scripts" />}
            title={item.name}
            // On a phone the state goes to the line under the name: beside it, name, state, "?" and "..." do not fit.
            status={phone ? undefined : <span className={b.whole}><StatusChip status={item.status} /></span>}
            meta={<>
              {phone ? <span className={b.whole}><StatusChip status={item.status} /></span> : null}
              <span className={s.mono}>
                <Tip text={item.routeTip ?? ''} subject={item.served ? item.pattern : t('route.notServed')}>{item.served ? <bdi dir="ltr">{item.pattern}</bdi> : t('route.notServed')}</Tip>
              </span>
            </>}
            menu={menu}
          />
        </>}
        notice={notice}
        view={view}
        onView={show}
        failed={item.failed ?? 0}
        save={saveControls}
        asking={canAi && aiOpen && !folded && view === 'code'}
        assistant={canAi ? (
          <>
            {ed.out && ed.out.kind !== 'done' ? <div className={s.outcomeLine}><InlineOutcome out={ed.out} what="save" onCheck={() => ed.check()} checking={ed.checking} onDismiss={ed.dismiss} onForce={ed.force} /></div> : null}
            {view === 'code' && (!aiOpen || folded) ? <AssistantLine failing={item.status === 'failing'} waiting={aiOpen || askOut} onOpen={openAi} /> : null}
            <AiDrawer onUnsaved={setAskOpen} inline={{ folded: folded || view !== 'code', onFold: setFolded, lead: !ed.dirty }} isOpen={aiOpen} onClose={() => setAiOpen(false)} item={item} comp={comp} current={ed.text} readFailed={ed.file.isError} failure={failures.data?.[0]} canUse={!ed.locked} onUse={(code) => { if (ed.setText(code)) show('code'); }} />
          </>
        ) : ed.out && ed.out.kind !== 'done' ? <div className={s.outcomeLine}><InlineOutcome out={ed.out} what="save" onCheck={() => ed.check()} checking={ed.checking} onDismiss={ed.dismiss} onForce={ed.force} /></div> : null}
        run={(answerAt) => <TestTab bench answerAt={answerAt} quiet={ed.dirty || (aiOpen && !folded && view === 'code')} windowRoute={windowRoute} key={itemKey(item)} item={item} comp={comp} focusSend={tryIt} onSendFocused={asks.sendFocused} form={testForm} />}
        facts={<HowItRuns item={item} comp={comp} onSchedule={openSchedule} onSettings={() => show('settings')} onLinks={() => show('results')} />}
      >
        {view === 'code' ? <CodeTab bench windowRoute={windowRoute} item={item} comp={comp} ed={ed} /> : <div ref={fieldInView}>{view === 'results' ? overview : settings}</div>}
      </Bench>
    );
  }

  return (
    <>
      {moving}
      <DetailPage
        header={{
          title: item.name,
          meta: <StatusChip status={item.status} />,
          // The address's tip names the file behind it and its special parts, or why it is not served.
          subtitle: (
            <span className={s.mono}>
              <InfoTip text={item.routeTip} subject={item.served ? item.pattern : t('route.notServed')}>
                {item.served ? <bdi dir="ltr">{item.pattern}</bdi> : t('route.notServed')}
              </InfoTip>{' '}
              · <ComputerLink id={item.compId} name={item.compName} />
            </span>
          ),
        }}
        menu={menu}
        notice={notice}
        tabs={[
          { id: 'overview', label: t('tab.overview'), content: overview },
          { id: 'code', label: t('tab.code'), content: <CodeTab windowRoute={windowRoute} item={item} comp={comp} ed={ed} /> },
          { id: 'test', label: t('tab.test'), content: <TestTab windowRoute={windowRoute} key={itemKey(item)} item={item} comp={comp} focusSend={tryIt} onSendFocused={asks.sendFocused} form={testForm} /> },
          { id: 'settings', label: t('tab.settings'), content: settings },
        ]}
        footer={footer}
      />
      <AiDrawer onUnsaved={setAskOpen} isOpen={aiOpen} onClose={() => setAiOpen(false)} item={item} comp={comp} current={ed.text} readFailed={ed.file.isError} failure={failures.data?.[0]} canUse={!ed.locked} onUse={(code) => { if (ed.setText(code)) setTab('code', { replace: true }); }} />
    </>
  );
}

/** Return to the list when the selected script is no longer available. `typed`: the code not saved the page still holds for it.
 *  `moved`: it was renamed here and stands at another place, which takes that code along. */
export function Gone({ onBack, typed, moved }: { onBack: () => void; typed?: () => string | undefined; moved?: DetailProps['moved'] }) {
  const t = useStrings(strings);
  // The editor hands its text over only as it goes, after this was first drawn: read once this stands.
  const [text, setText] = useState<string>();
  useEffect(() => setText(typed?.()), [typed]);
  const back = <BackButton onPress={onBack}>{t('detail.backList')}</BackButton>;
  if (moved || text === undefined) return (
    <EmptyState
      icon={moved ? 'info' : 'not-found'}
      title={moved ? t('move.nowAt', { route: probeRoute(moved.path) ?? moved.path }) : t('detail.gone')}
      body={moved ? undefined : t('detail.goneBody')}
      action={moved ? <Button variant="primary" onPress={moved.open}>{t('menu.open')}</Button> : back}
    />
  );
  return (
    <DetailPage header={{ title: t('detail.gone'), subtitle: t('detail.goneBody'), actions: back }}>
      <CodeBlock header={t('code.unsaved')} label={t('code.unsaved')} copyLabel={t('code.copy')} lang="ts" code={text} wrap exact />
    </DetailPage>
  );
}
