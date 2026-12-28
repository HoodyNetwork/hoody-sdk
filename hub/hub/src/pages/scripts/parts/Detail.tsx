// One script: header (name, status, address; the ⋯ menu) and tabs (Overview, Code, Test, Settings; the open tab is in the URL),
// drawn by the kit's DetailPage. Try it and the assistant ("Fix with the assistant" when it is failing) are the pane's footer
// (DetailActions, the page's ListDetailPage `detailFooter`); on Code, where the code can be written, the detail's own save bar
// (Discard, Save) holds them instead.
import { Band, Button, CodeBlock, ComputerLink, DetailFooter, DetailPage, EmptyState, InfoTip, RestartLine, RowNote, Stack, usePageShortcuts, useSearchParam, useStrings } from '@kit';
import { useCallback, useEffect, useState } from 'react';
import { useFailures, useScriptsTarget } from '../data';
import { pageFaq } from '../faq';
import { itemKey, writable } from '../logic';
import strings from '../strings.en.json';
import type { CompScripts, ScriptItem } from '../types';
import { InlineOutcome } from './Bits';
import { CodeTab } from './CodeTab';
import { StatusChip } from './List';
import { OverviewTab } from './OverviewTab';
import { OwnerHeld } from './OwnerHeld';
import { RunIt } from './RunIt';
import { useRunScript } from './runScript';
import { SettingsTab } from './SettingsTab';
import { TestTab, formIn, type TestForm, type TestForms } from './TestTab';
import { AiDrawer } from './AiDrawer';
import { canWriteCode, useEditor, type DraftStore, type UnsavedCode } from './useEditor';
import s from './parts.module.css';

const TABS = ['overview', 'code', 'test', 'settings'] as const;

export interface DetailProps {
  item: ScriptItem;
  comp: CompScripts;
  onChanged: () => unknown;
  onDeleted: () => void;
  /** The page's kept drafts: a changed script keeps its text while another one is open. */
  drafts?: DraftStore;
  /** The page's kept Test requests, the same way. */
  forms?: TestForms;
  /** Told what this script's code would lose if the page were left (the page's leave question). */
  onUnsaved?: (key: string, now: UnsavedCode | null) => void;
  /** Try it and the assistant's drawer, shared with the pane footer the page draws (useDetailAsks). */
  asks?: DetailAsks;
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
export function Detail({ item, comp, onChanged, onDeleted, drafts, forms, onUnsaved, asks: given }: DetailProps) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const [tabParam, setTab] = useSearchParam('tab');
  const tab = (TABS as readonly string[]).includes(tabParam ?? '') ? (tabParam as (typeof TABS)[number]) : 'overview';
  const [aiParam, setAi] = useSearchParam('ai');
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
  const failures = useFailures(item.id, !!comp.caps?.executions && item.status === 'failing');
  const w = writable(item, comp.caps);
  const canAi = w === 'ok' && comp.agent.writer;

  useEffect(() => {
    if (aiParam === '1') {
      setAiOpen(true);
      setAi(undefined, { replace: true });
    }
  }, [aiParam, setAi, setAiOpen]);

  usePageShortcuts([
    ...TABS.map((id, i) => ({ key: String(i + 1), label: t(`tab.${id}` as never), run: () => setTab(i === 0 ? undefined : id, { replace: true }) })),
    { key: 'f', label: t('ai.primary'), run: () => setAiOpen(true), enabled: canAi },
  ]);

  const address = comp.origin ? `${comp.origin}${item.pattern}` : item.pattern;
  // The Code tab's save bar, where the code can be written: the detail's own sticky footer, which then also holds Try it and the
  // assistant (the page leaves its pane footer out on this tab, detailOwnsFooter), so the two bars never stack. Its outcome line
  // sits above the buttons, Save is the one primary, last; each button keeps its key, so the ones that come and go with a held
  // save never take another's focus.
  const saveBar = detailOwnsFooter(item, comp, tab);
  const showSaveControls = ed.dirty && ed.out?.kind !== 'pending';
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

  return (
    <>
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
        menu={[
          ...(item.served ? [{ id: 'copy', label: t(item.dynamic ? 'menu.copyPattern' : 'menu.copy'), icon: 'copy' as const, copy: address, onAction: () => undefined }] : []),
          { id: 'delete', label: t('menu.delete'), icon: 'trash' as const, tone: 'danger' as const, onAction: askDelete },
        ]}
        notice={w === 'managed' ? <Band size="table">{t('notice.managed', { template: item.managed?.template ?? '' })}</Band> : w === 'old' && comp.instances !== null ? <Band size="table"><RestartLine computer={comp} onReady={onChanged}>{t('notice.old')}</RestartLine></Band> : w === 'old' || w === 'unknown' ? <OwnerHeld comp={comp} onChanged={onChanged} old={w === 'old'} /> : undefined}
        tabs={[
          { id: 'overview', label: t('tab.overview'), content: <Stack gap={4}><OverviewTab item={item} comp={comp} onChanged={onChanged} linkFaq={byId.publicLink} onSetSchedule={openSchedule} onOpenSettings={w === 'ok' ? () => setTab('settings', { replace: true }) : undefined} onRunNow={() => runScript(item)} runShown={runShown} /><RunIt item={item} comp={comp} /></Stack> },
          { id: 'code', label: t('tab.code'), content: <CodeTab item={item} comp={comp} ed={ed} /> },
          { id: 'test', label: t('tab.test'), content: <TestTab key={itemKey(item)} item={item} comp={comp} focusSend={tryIt} onSendFocused={asks.sendFocused} form={testForm} /> },
          { id: 'settings', label: t('tab.settings'), content: <SettingsTab key={itemKey(item)} item={item} comp={comp} onChanged={onChanged} onDeleted={() => { ed.forget(); onDeleted(); }} askDelete={deleteAsk} onAsked={() => setDeleteAsk(0)} secretsFaq={byId.secrets} settingsFaq={byId.settingsAtTop} focusSchedule={schedAsk} onScheduleFocused={() => setSchedAsk(0)} /> },
        ]}
        footer={footer}
      />
      <AiDrawer isOpen={aiOpen} onClose={() => setAiOpen(false)} item={item} comp={comp} current={ed.text} readFailed={ed.file.isError} failure={failures.data?.[0]} canUse={!ed.locked} onUse={(code) => { if (ed.setText(code)) setTab('code', { replace: true }); }} />
    </>
  );
}

/** Return to the list when the selected script is no longer available. `typed`: the code not saved the page still holds for it. */
export function Gone({ onBack, typed }: { onBack: () => void; typed?: () => string | undefined }) {
  const t = useStrings(strings);
  // The editor hands its text over only as it goes, after this was first drawn: read once this stands.
  const [text, setText] = useState<string>();
  useEffect(() => setText(typed?.()), [typed]);
  const back = <Button onPress={onBack}>{t('detail.backList')}</Button>;
  if (text === undefined) return <EmptyState icon="not-found" title={t('detail.gone')} body={t('detail.goneBody')} action={back} />;
  return (
    <DetailPage header={{ title: t('detail.gone'), subtitle: t('detail.goneBody'), actions: back }}>
      <CodeBlock header={t('code.unsaved')} label={t('code.unsaved')} copyLabel={t('code.copy')} lang="ts" code={text} wrap exact />
    </DetailPage>
  );
}
