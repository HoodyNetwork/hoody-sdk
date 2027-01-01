// Settings → Models & keys (/ai/models, the AI tab's tab.tsx): one settings page. A summary ("Now using") only while a
// problem needs its fix, then Default model, Accounts, Your own plans (Claude, Google, ChatGPT), the allowance,
// Spending and Advanced on one scroll. Connecting an account is one drawer; every change is
// read back before it is called saved.
import { useNewVersion, useFreePlanStatus, handoff, providers, useCurrentComputer, type HandoffResult } from '@core';
import { usePageShown, NewVersionLine, useShellData, Button, ComputerLink, ComputerRequired, Disclosure, ErrorState, Faq, SettingsPage, Skeleton, scrollSettingsSection, useGo, useLiveRoute, usePathname, useSearch, useSearchParam, useStringParts, useStrings } from '@kit';
import { Area, LookPage, PageLead } from '@kit/look';
import { sentence } from '@kit/thing';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { links } from './links';
import { useAiApi, waitScale } from './data';
import { pageFaq } from './faq';
import { browserEnv } from './env';
import strings from './strings.en.json';
import { AllowanceSection, LiveStatusSetting } from './Allowance';
import { AdvancedSection } from './parts/Advanced';
import { AccountsSection } from './parts/Accounts';
import { ChatGptSection } from './parts/ChatGpt';
import { AntigravitySection, ClaudeSection, LINK_SLOW_MS } from './parts/Claude';
import { ConnectDrawer, DisconnectDialog, EditDrawer, TripBand, type ConnectTarget, type Trip } from './parts/Connect';
import { AiProvider } from './parts/ctx';
import { DefaultSection } from './parts/Default';
import { useAiModel } from './parts/model';
import { useReloadOnReturn } from './parts/useReloadOnReturn';
import { useTrip } from './parts/useTrip';
import { sectionEl } from './parts/sectionEl';
import { SpendingSection } from './parts/Spending';
import { useSettingsTabs } from './settings/SettingsTabs';
import { Summary } from './parts/Summary';
import { presentOnly, type Account } from './logic';
import calmStrings from './calm.strings.en.json';
import { isOwnAccount, type OwnAccount } from './models/OwnAccounts';
import k from './crew/crew.module.css';

/** Stands for the computer's name while the sentence is made; its link with the sign takes the place. */
const NAME = '\u0001';

/** One section of the page: what `?section=<id>` and goto() scroll to (parts/sectionEl.ts reads `data-section`). */
const Sec = ({ id, children }: { id: string; children: ReactNode }) => <div className={k.section} data-section={id}>{children}</div>;

export default function AiPage() {
  const t = useStrings(strings);
  const { items } = pageFaq(t);
  const api = useAiApi();
  const m = useAiModel();
  const shell = useShellData();
  const empty = !m.firstLoad && !m.computer && !shell.computersRead && !shell.computers.length && shell.realmId === 'all';
  const availability = useFreePlanStatus(empty);
  const [, setSection] = useSearchParam('section');
  const [connectParam] = useSearchParam('connect');
  const [sectionParam] = useSearchParam('section');
  const [handoffParam] = useSearchParam('handoff');
  const [stepParam] = useSearchParam('step');
  const search = useSearch();
  const go = useGo();
  const [connect, setConnect] = useState<ConnectTarget | null>(null);
  const [edit, setEdit] = useState<Account | null>(null);
  const [disc, setDisc] = useState<Account | null>(null);
  const tp = useStringParts(strings);
  const tc = useStrings(calmStrings);
  const tabs = useSettingsTabs();
  // The person's own account whose settings are open, and the section to bring into view once it is drawn.
  const [own, setOwn] = useState<OwnAccount | null>(null);
  const [jump, setJump] = useState<{ id: string; smooth: boolean } | null>(null);
  useEffect(() => { if (jump) scrollSettingsSection(sectionEl(jump.id), jump.smooth); }, [jump]);

  // The context a flow began in: a flow ends quietly once the computer or realm changes or the page leaves.
  const ctxKey = `${m.computer?.id ?? ''}|${m.realm ?? ''}`;
  const alive = useRef({ key: ctxKey, on: true });
  alive.current.key = ctxKey;
  const env = useMemo(() => {
    const born = ctxKey;
    // BRIDGE: fixtures at instant latency shorten the read-back waits; core's transport keeps real time. A sign-in
    // job's poll keeps its real 3 s step: a fixture job never ends, and a 3 ms poll re-armed for ever kept the page
    // from ever settling (connect-settles.term.test.tsx). The sign-in link watch keeps its slow step for the same
    // reason: its quick reads end after LINK_READS, and a fixture sign-in then waits for ever.
    const scale = waitScale();
    const e = browserEnv(() => alive.current.on && alive.current.key === born);
    const real = (ms: number) => ms === providers.POLL_STEP || ms === LINK_SLOW_MS;
    return scale === 1 ? e : { ...e, sleep: (ms: number) => e.sleep(real(ms) ? ms : ms * scale) };
  }, [ctxKey]);
  useEffect(() => {
    const flag = alive.current;
    flag.on = true;
    return () => {
      flag.on = false;
    };
  }, []);
  // Back on this tab: read again, so a sign-out done in another tab shows here; a drawer for an account that is gone closes.
  useReloadOnReturn(m.reload);
  useEffect(() => {
    setEdit((e) => presentOnly(e, m.accounts));
    setDisc((x) => presentOnly(x, m.accounts));
  }, [m.accounts]);
  // Nothing typed in a drawer survives a computer or realm change.
  useEffect(() => {
    setConnect(null);
    setEdit(null);
    setDisc(null);
  }, [ctxKey]);

  // Drops search params with one replace. The ref takes the new search at once, so a second drop in the same commit
  // starts from the first one's result (two plain sets could each start from the same old search). Only while the
  // browser still shows this page (as the tab's redirect, tab.tsx): the shell can draw it once more with its last
  // location as the person leaves (browser Back from a model chooser's trip), and a drop then would replace the page
  // before's history entry with this one.
  const searchRef = useRef(search);
  searchRef.current = search;
  const path = usePathname();
  const live = useLiveRoute();
  const dropParams = useCallback(
    (names: string[]) => {
      if (live() !== path) return;
      const q = new URLSearchParams(), kept: Record<string, string> = {};
      for (const [k, v] of Object.entries(searchRef.current)) {
        if (names.includes(k) || typeof v !== 'string') continue;
        q.set(k, v);
        kept[k] = v;
      }
      searchRef.current = kept;
      const rest = q.toString();
      // Models & keys' own path: '/ai' would leave the view (the tab's redirect) and close what it just opened.
      go(rest ? `${links.list}?${rest}` : links.list, { replace: true, keepScroll: true });
    },
    [go, live, path],
  );

  // ⌘K "Connect OpenAI" lands here with ?connect=openai: open the drawer at that provider, once loaded. A model
  // chooser's "Your own endpoint" lands with ?connect=new&step=endpoint: the drawer opens at the endpoint form.
  // The target comes from this render's search, never the ref the drop rewrites, so StrictMode's second run of the
  // effect opens the same step; both params go through dropParams, so a later drop in the same commit keeps that.
  useEffect(() => {
    if (!connectParam || m.firstLoad) return;
    setConnect(connectParam === 'new' ? (stepParam === 'endpoint' ? { endpoint: true } : stepParam === 'all' ? { all: true } : {}) : { providerId: connectParam });
    dropParams(['connect', 'step']);
  }, [connectParam, stepParam, m.firstLoad, dropParams]);

  // A trip from a model chooser (?handoff=<id>): parts/useTrip.ts. The shell's computer (core's)
  // is the one the trip names: the page's own read of it may lag a switch.
  const shown = useCurrentComputer()?.container.id ?? null;
  const listed = shell.computers.find((c) => c.id === shown);
  const running = listed?.lifecycle ? listed.lifecycle === 'running' : listed?.running === true;
  const pageShown = usePageShown();
  const canReadVersion = pageShown && running && shown === m.computer?.id && !m.firstLoad &&
    m.loads.catalogue === 'ok' && m.loads.defaults === 'ok';
  const { fact } = useNewVersion(m.computer?.id, canReadVersion);
  const tooOld = m.claude?.state === 'agent_update' || m.antigravity?.state === 'agent_update';
  const version = !tooOld && fact?.programs?.ready && !fact.later && m.computer
    ? <NewVersionLine key={fact.programs.newest} computer={m.computer} target={m.target} fact={fact} /> : null;
  const trip = useTrip({ param: handoffParam, firstLoad: m.firstLoad, ctx: ctxKey, shown, drop: dropParams });
  const tripView = useMemo((): Trip | null => {
    // Only for the computer shown now: another one chosen here ends the trip on this page at once.
    if (!trip || trip.target.computer !== shown) return null;
    const computer = trip.target.computer;
    return {
      origin: trip.origin.label,
      computer: trip.target.name || m.computer?.name || '',
      // Go back records "left" when nothing happened on this page, then returns with the trip id.
      back: () => {
        if (!handoff.readHandoff(computer, trip.id)?.result) handoff.setHandoffResult(computer, trip.id, { status: 'left' });
        go(handoff.handoffReturnHref(trip));
      },
      result: (r: HandoffResult) => void handoff.setHandoffResult(computer, trip.id, r),
    };
  }, [trip, shown, m.computer?.name, go]);

  // A deep link to a section lands on it again once the content has its final height, and on each other section the
  // param names later (the palette's section commands); goto() scrolls to its own section itself.
  const handled = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (m.firstLoad) return;
    if (!sectionParam || handled.current === sectionParam) {
      if (!sectionParam) handled.current = undefined;
      return;
    }
    handled.current = sectionParam;
    if (isOwnAccount(sectionParam)) setOwn(sectionParam);
    setJump({ id: sectionParam, smooth: false });
  }, [m.firstLoad, sectionParam]);

  const goto = useCallback(
    (id: string) => {
      if (isOwnAccount(id)) setOwn(id);
      setJump({ id, smooth: true });
      setSection(id === 'default' ? undefined : id, { replace: true, keepScroll: true });
    },
    [setSection],
  );
  const ctx = useMemo(() => ({ m, api, env, reload: m.reload, connect: (providerId?: string, o?: { endpoint?: boolean; all?: boolean }) => setConnect(providerId ? { providerId } : o ?? {}), goto }), [m, api, env, goto]);

  if (!m.firstLoad && !m.computer) {
    // Only a settled answer from the new API changes the layout: while the read runs (and on the old API) the page
    // keeps today's none state, so it never swaps layouts under the person.
    if (empty && availability.active && availability.status && availability.status.policy !== 'legacy') {
      return <SettingsPage header={{ title: t('models.title') }} sections={[
        { id: 'default', title: t('sec.default'), content: <ComputerRequired inline state="none" title={t('page.computerNeeded')} /> },
        { id: 'allowance', title: t('sec.allowance'), content: <AllowanceSection compact /> },
      ]} />;
    }
    // No computer shown (All computers): the shared none state, with the pick in place.
    return <ComputerRequired state="none" header={{ title: t('models.title') }} title={t('page.noComputer')} body={t('page.noComputerBody')} />;
  }
  const allFailed = !m.firstLoad && m.loads.catalogue === 'error' && m.loads.defaults === 'error';
  return (
    <AiProvider value={ctx}>
      <LookPage>
        <PageLead
          title={t('models.title')}
          sign="ai"
          tabs={tabs}
          why={tp('subtitle', { computer: m.computer?.name ? <ComputerLink name={m.computer.name} id={m.computer.id} /> : t('name.computer') })}
          // One accent per screen: while a problem shows, its fix is the primary; while nothing could be read the page
          // error's retry is the only action.
          action={allFailed ? undefined : <Button variant={m.problem ? 'secondary' : 'primary'} icon="plus" onPress={() => setConnect({})}>{t('connect.open')}</Button>}
        />
        {tripView && <TripBand trip={tripView} />}
        {allFailed && <ErrorState size="sm" title={t('page.loadFailed')} body={t('page.loadFailedBody')} onRetry={m.reload} /* noDetails: two reads failed (catalogue and defaults); no one rejection stands for both, and Try again re-reads them */ />}
        {version}
        {/* Nothing read: the page error above stands alone, no area repeats it. */}
        {!allFailed && (
          <>
            {/* First, and only for problems not fixed inline on Default model: needs_key acts in the AI helper row, so it is here
                only when that row cannot draw (the defaults read failed). */}
            {!m.firstLoad && m.problem && (m.problem.kind !== 'needs_key' || m.loads.defaults !== 'ok') && (
              <Sec id="now"><Area title={t('now.title')}><Summary /></Area></Sec>
            )}
            <Sec id="default">
              {/* What the computer uses now in one sentence: "atlas uses Hoody Free for everything". */}
              <Area title={tc('now.title')} {...(m.summary ? { note: sentence(...m.summary(NAME).split(NAME).flatMap((words, i) => (i === 0 ? [words] : [m.computer?.name ? <ComputerLink key={i} name={m.computer.name} id={m.computer.id} /> : t('name.computer'), words]))) } : {})}>{m.firstLoad ? <Skeleton variant="rows" rows={2} /> : <DefaultSection key={ctxKey} />}</Area>
            </Sec>
            {/* Hoody AI, then the person's own in the order of every model choice: Claude, Google (Antigravity), OpenAI, all three equal.
                `?section=claude`, `antigravity` and `chatgpt` open that one's settings. */}
            <Sec id="accounts">
              <Area title={t('sec.accounts')}>
                <AccountsSection
                  key={ctxKey}
                  onEdit={setEdit}
                  onDisconnect={setDisc}
                  onReplace={(a) => setConnect({ replace: a })}
                  own={own}
                  onOwn={setOwn}
                  parts={{ claude: <ClaudeSection />, antigravity: <AntigravitySection />, chatgpt: <ChatGptSection key={ctxKey} /> }}
                />
              </Area>
            </Sec>
            <Sec id="spending"><SpendingSection /></Sec>
            <Sec id="allowance"><AllowanceSection /></Sec>
            <Sec id="advanced"><Disclosure title={t('sec.advanced')}><AdvancedSection key={ctxKey} /><LiveStatusSetting /></Disclosure></Sec>
          </>
        )}
        <Faq faq={{ items, on: 'models', appearance: 'panel' }} titleLevel={2} />
      </LookPage>
      <ConnectDrawer target={connect} onClose={() => setConnect(null)} trip={tripView} />
      <EditDrawer account={edit} onClose={() => setEdit(null)} />
      <DisconnectDialog account={disc} onClose={() => setDisc(null)} />
    </AiProvider>
  );
}
