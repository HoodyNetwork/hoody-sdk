// The AI tab's layout and pane. Every /ai route draws inside AiLayout:
//
// - In a browser the Hub's menu has the chats, so the main region stands alone. The pane is the terminal's, whose side bar names only
//   the pages.
// - The page measures its own width (#hub-main, not the window): at 890 px and wider the rail (kit RailPane, 340 px by default, resizable)
//   sits beside the main region; narrower, one screen at a time: the chat list on /ai, the main region elsewhere.
// - The pane carries New chat and the list or section index. New chat draws the five destinations as header tabs.
//   Elsewhere they stay in the pane. The computer, realm, agent state, Pause and settings stay in the foot.
// - The main region keeps the shell's page scroll (the settings screens scroll #hub-main): the pane stays put beside it
//   (sticky, as tall as the page region).
// - When the pane is a separate screen, routes without header tabs carry the destination strip above the page.
// - One pause store per computer (the pause is process-wide), shared with what the main region draws through
//   useAiPause (the open conversation's band). One stop run per computer and realm; "Stop everything" needs one
//   realm (stopAll is realm-scoped), so with All realms the item says to pick one.
import { RAIL, PAGE_MIN, PANE_MIN_PAGE, PauseContext, SWITCH, RE24, useRealmName, ChatsContext, whereLine } from './Pane.pure';
export { PANE_MIN_PAGE, useAiPause, knowledgeOf, autoOf, useRealmName, useAiChats } from './Pane.pure';
export type { AiDest, AiChats } from './Pane.pure';
import type { AiDest } from './Pane.pure';
import { agent, computerHandle, hostEnv } from '@core';
import {
  ActionMenu, ColumnHead, ContentRegion, LinkButton, PaneSeparator, PauseBand, PauseControl, RailFoot, RailFrame, RailPane, StopAllConfirm, StopAllResult,
  createPauseStore, createStopRun, usePageRegion, useContainerNarrow, usePauseToggle, useElementWidth, useGo, usePaneWidth, useShellData, useStrings, useWindow,
  type PaneRange, type PauseStore,
  SIZE_BREAKS,
} from '@kit';
import { useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { subscribePause } from '@ask/io';
import { links } from '../links';
import { ChatList, ScopeControl } from './ChatList';
import { forgetOpenChat, OpenComputerContext, useChatComputer } from './chatComputer';
import { ForkList } from './ForkList';
import { SignInLine } from './SignInLine';
import { useChats, useChatsAt, type ChatsAt } from './data';
import { useBarCatchesUp } from './stoppedHere';
import { liveTarget } from '../liveTarget';
import { useSharedPause } from '../menu/pauseShare';
import { usePlacesInMenu } from '../menu/shown';
import { Dock } from '../crew/Dock';
import { Arrive } from '../crew/Arrive';
import newStrings from '../new/NewChat.strings.en.json';
import strings from './Pane.strings.en.json';
import k from '../crew/crew.module.css';
import s from './Pane.module.css';

/** The five places of AI above the main region, and over the chat list where that is the whole screen. The screens of Automations,
 *  Knowledge and Settings are tabs under their own title (auto/views.ts, knowledge/views.ts, settings/SettingsTabs.tsx). */
function Places({ dest, end }: { dest: AiDest; end?: ReactNode }) {
  const t = useStrings(strings);
  const needs = useContext(ChatsContext)?.chats.needs ?? 0;
  return <Dock label={t('switch.label')} end={end} items={SWITCH.map((d) => ({ id: d.id, href: d.href, label: t(`switch.${d.id}` as 'switch.chats'), current: d.id === dest, mark: d.id === 'chats' && needs > 0 }))} />;
}

/** The page region's height, so the sticky pane is exactly as tall as what shows. */
function useRegionHeight(): number | null {
  const [h, setH] = useState<number | null>(null);
  const region = usePageRegion();
  useLayoutEffect(() => {
    // No document (the terminal build): the pane takes its height from the layout, nothing to measure.
    if (hostEnv().browserPage !== true) return;
    const el = region();
    if (!el) return;
    const measure = () => setH(el.clientHeight > 0 ? el.clientHeight : null);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [region]);
  return h;
}

export interface AiLayoutProps {
  dest: AiDest;
  /** The open chat's row key (`realm/sid`) on a conversation route. */
  openKey?: string;
  /** The open chat's computer handle (its link's), with openKey: the list marks the row on that computer. */
  openComputer?: string;
  /** The end of that computer's id its link carries (links.ts idTail); '' or absent: a link from before. */
  openTail?: string;
  /** Below PANE_MIN_PAGE: true shows the pane (the chat list) as the screen; false shows the main region. */
  paneScreen?: boolean;
  /** The main region offers a signed-out agent's sign-in itself: the chat list beside it does not offer it again. */
  signsIn?: boolean;
  /** The main region has no sign-in for a signed-out agent: where the menu isn't drawn, one line above it does (SignInLine). */
  needsSignIn?: boolean;
  /** The main region; or a function that takes the pane and places it itself (a conversation's frame, where Details takes
   *  the pane's place at m and l): then the layout draws no pane of its own. */
  children: ReactNode | ((pane: ReactNode) => ReactNode);
}

export function AiLayout({ dest, openKey, openComputer, openTail = '', paneScreen = false, signsIn = false, needsSignIn = false, children }: AiLayoutProps) {
  const t = useStrings(strings);
  const placed = typeof children === 'function';
  // A conversation's frame keeps its rail beside the chat down to SplitLayout's own break, so its rail stays a rail that far.
  const narrow = useContainerNarrow(placed ? SIZE_BREAKS[1] : PANE_MIN_PAGE);
  const placesInMenu = usePlacesInMenu();
  const at = useChatsAt();
  const height = useRegionHeight();
  const shell = useShellData();
  const cid = at?.target.container.id ?? '';
  const pid = at?.target.project.id ?? '';
  const computerName = shell.computers.find((c) => c.id === cid)?.name ?? '';
  const target = at?.target ?? null;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one store per computer (the target object may be rebuilt)
  const pause = useMemo(() => (target ? createPauseStore({ api: agent.pauseApi(liveTarget(target)) }) : null), [pid, cid]);
  // event.pause_state from this computer's open chats' streams (ask/pauseBus.ts) reaches the store the foot and the open chat's band share;
  // the store orders it by gen. The subscription goes with the store or the computer, and with the pane.
  useEffect(() => (pause && cid ? subscribePause(cid, (st) => pause.apply(st)) : undefined), [pause, cid]);
  useSharedPause(cid, pause);
  // In a browser the chats stand in the Hub's menu (area "AI & Bots"), on a phone at /bots: no page has a list of its own beside it.
  // The terminal's side bar names only the pages, so there the list stands beside every screen, and alone at /ai where it is narrow.
  const web = hostEnv().browserPage === true;
  const showPane = !web && (!narrow || paneScreen);
  const showMain = web || !narrow || !paneScreen;
  // One list of AI's places per screen: the menu's or the pane's where it is drawn, else this row. New on a phone is the message box
  // alone; its way back is the list of Bots and agents.
  const row = narrow ? !web || dest !== 'chats' : web && !placesInMenu;
  // A stopped computer says so itself; its pause cannot be read.
  const stopped = shell.computers.find((c) => c.id === cid)?.running === false;
  const layoutRef = useRef<HTMLDivElement>(null);
  const [railW, setRailW] = usePaneWidth('ai', 'list', RAIL);
  const layoutW = useElementWidth(layoutRef, !narrow);
  // What the grid draws (the main region keeps PAGE_MIN), which is what the handle works from: a stored width wider than the room never makes it lag.
  const railRange = useMemo<PaneRange>(() => {
    if (layoutW === undefined) return RAIL;
    const room = Math.max(RAIL.min, Math.min(RAIL.max, layoutW - PAGE_MIN));
    return { min: RAIL.min, max: room, def: Math.min(RAIL.def, room) };
  }, [layoutW]);
  const railShown = Math.min(railW, railRange.max);
  const on = at && pause ? { at, pause } : null;
  // AI without a chat, under All computers too (no pane, so no lookup runs): the next chat is looked up afresh.
  const chatOpen = openComputer !== undefined;
  useLayoutEffect(() => { if (!chatOpen) forgetOpenChat(); }, [chatOpen]);
  // No computer in the top bar (All computers): no pane. A screen of the top bar's computer starts anew without one; an open
  // chat has its own computer, so it keeps its place below and stays as it is (its composer, attached files, Details).
  if (!on && !placed) {
    return (
      <RailFrame width={railShown} regionHeight={height} single>
        <ContentRegion>{children}</ContentRegion>
      </RailFrame>
    );
  }
  const handle = narrow ? undefined : <PaneSeparator value={railShown} range={railRange} onChange={setRailW} dir={1} label={t('pane.resize')} />;
  const open = { ...(openKey !== undefined ? { openKey } : {}), ...(openComputer !== undefined ? { openComputer } : {}) };
  const pane = on && showPane ? <Pane dest={dest} places strip={narrow} signInBeside={signsIn && showMain} handle={handle} {...open} pause={on.pause} /> : null;
  return (
    <PauseContext.Provider value={pause}>
      <Chats at={at} listed={showPane} computerName={computerName} openTail={openTail} {...open}>
        <RailFrame ref={layoutRef} width={railShown} regionHeight={height} single={narrow || placed || !showPane} fill={dest === 'agents' || dest === 'auto' || dest === 'knowledge'}>
          {/* Below PANE_MIN_PAGE the chat list is the whole screen: it names it, as every page has an h1 (the shell's
              route focus lands on it). Beside the page, the main region's own screen carries the heading. */}
          {narrow && paneScreen && (
            <h1 className={s.srOnly} data-hub-title="" tabIndex={-1}>
              {t('pane.label')}
            </h1>
          )}
          {placed ? <ContentRegion>{children(pane)}</ContentRegion> : (
            <>
              {showPane && pane}
              {/* The menu leads to the other places; a pause of this computer is said above the page, as in an open chat. */}
              {showMain && <ContentRegion>{row ? <Places dest={dest}{...(narrow || !on ? {} : { end: <PauseControl store={on.pause} computer={computerName} rail quiet /> })} /> : on && !stopped && !showPane && <PauseBand store={on.pause} computer={computerName} />}{needsSignIn && at && !showPane && <SignInLine key={cid} at={at} name={computerName} />}{dest === 'chats' ? children : <div className={k.inner} data-ai-place={dest}>{children}</div>}</ContentRegion>}
            </>
          )}
        </RailFrame>
      </Chats>
    </PauseContext.Provider>
  );
}

/** The AI chats beside any other page (the AI panel): the same chat reads, pause store and open chat's computer as the AI layout,
 *  without its frame. `tail`: the end of the open chat's computer id, as its link carries it. */
export function ChatsBeside({ openKey, openComputer, tail = '', children }: { openKey?: string; openComputer?: string; tail?: string; children: ReactNode }) {
  const at = useChatsAt();
  const shell = useShellData();
  const target = at?.target ?? null;
  const cid = target?.container.id ?? '';
  const pid = target?.project.id ?? '';
  const computerName = shell.computers.find((c) => c.id === cid)?.name ?? '';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one store per computer (the target object may be rebuilt)
  const pause = useMemo(() => (target ? createPauseStore({ api: agent.pauseApi(liveTarget(target)) }) : null), [pid, cid]);
  useEffect(() => (pause && cid ? subscribePause(cid, (st) => pause.apply(st)) : undefined), [pause, cid]);
  useSharedPause(cid, pause);
  const open = { ...(openKey !== undefined ? { openKey } : {}), ...(openComputer !== undefined ? { openComputer } : {}) };
  return (
    <PauseContext.Provider value={pause}>
      <Chats at={at} listed={openKey === undefined} computerName={computerName} openTail={tail} {...open}>{children}</Chats>
    </PauseContext.Provider>
  );
}

/** What the chat reads are given while the top bar shows no computer: they are off then (useChats `off`), nothing is asked of it. */
const NOWHERE: ChatsAt = { target: { project: { id: '' }, container: { id: '' } }, realm: 'all' };

/** The top bar's computer's chats (none without one) and the open chat's own computer, each read once for the pane and the
 *  main region. `listed`: the pane is mounted with the chat list (a conversation's frame always keeps it mounted). */
export function Chats({ at, listed, computerName, openKey, openComputer, openTail, children }: { at: ChatsAt | null; listed: boolean; computerName: string; openKey?: string; openComputer?: string; openTail: string; children: ReactNode }) {
  const chats = useChats(at ?? NOWHERE, { off: !at });
  const refusal = chats.refusal ?? null;
  useBarCatchesUp(at?.target.container.id ?? '', { refusal, answered: chats.rows !== undefined && !refusal, listSays: listed && !chats.rows?.length });
  // No name yet (the shell's computer list is still loading): no handle, so no row links a wrong computer.
  const handle = at && computerName ? computerHandle({ id: at.target.container.id, name: computerName }) : '';
  const here = at ? { at, chats, computerName, handle } : null;
  const own = useChatComputer(openComputer ?? '', here, openKey, openComputer !== undefined, openTail);
  return (
    <ChatsContext.Provider value={here}>
      <OpenComputerContext.Provider value={own}>{children}</OpenComputerContext.Provider>
    </ChatsContext.Provider>
  );
}

function Pane({ dest, places, openKey, openComputer, pause, strip, signInBeside, handle }: { dest: AiDest; places: boolean; openKey?: string; openComputer?: string; pause: PauseStore; strip: boolean; signInBeside: boolean; handle: ReactNode }) {
  const t = useStrings(strings);
  const tn = useStrings(newStrings);
  const realmName = useRealmName();
  const { at, chats, computerName, handle: computer } = useContext(ChatsContext)!;
  const realm = realmName(at.realm);
  const needs = chats.needs;
  const asks = strip && dest === 'chats' && openKey === undefined;
  return (
    <RailPane
      label={t('pane.label')}
      strip={strip}
      head={
        <ColumnHead
          level={2}
          title={t('list.label')}
          // Never yellow: Send, an answer or the phone's "ask" leads. Where that "ask" stands, it is New chat.
          actions={<><ScopeControl computer={computerName} />{!asks && <LinkButton href={links.newChat} size="sm" variant="secondary" icon="plus">{t('pane.newChat')}</LinkButton>}</>}
        />
      }
      nav={(
        <>
          {places && <Places dest={dest} />}
          {asks && (
            <Arrive
              ask={tn('placeholder')}
              href={links.newChat}
            />
          )}
        </>
      )}
      foot={<Foot at={at} computerName={computerName} realm={realm} needs={needs} pause={pause} />}
      handle={handle}
    >
        <div className={strip ? `${k.list} ${k.listAlone}` : k.list}><ChatList
          // The chat routes own the plain keys in the address; beside another screen's list this one's are its own.
          key={dest === 'chats' ? 'chats' : 'beside'}
          param={dest === 'chats' ? '' : 'chat'}
          signInBeside={signInBeside}
          at={at}
          chats={chats}
          handle={computer}
          computerName={computerName}
          note={<ForkList at={at} handle={computer} computerName={computerName} />}
          {...(openKey !== undefined ? { openKey } : {})}
          {...(openComputer !== undefined ? { openComputer } : {})}
        /></div>
    </RailPane>
  );
}

// The foot's Needs you line: the count only when successful reads found chats waiting; otherwise nothing. The foot never
// claims that nothing waits ("Agent ready"): a read can fail, be out or be paused, and the list says what it could not check.
function needsLine(t: (k: 'foot.needs' | 'foot.needsMany', v?: { count: number }) => string, needs: number): string {
  return needs > 0 ? t(needs === 1 ? 'foot.needs' : 'foot.needsMany', { count: needs }) : '';
}

function Foot({ at, computerName, realm, needs, pause }: { at: ChatsAt; computerName: string; realm: string; needs: number; pause: PauseStore }) {
  const t = useStrings(strings);
  const go = useGo();
  const one = at.realm === 'global' || RE24.test(at.realm);
  const pid = at.target.project.id;
  const cid = at.target.container.id;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one run per computer and realm
  const stopRun = useMemo(() => (one ? createStopRun({ api: agent.stopApi(liveTarget(at.target)), realm: at.realm }) : null), [pid, cid, at.realm, one]);
  const [stopOpen, setStopOpen] = useWindow('stop-agents');
  // A confirmation belongs to the run it opened on, even if the shell changes its selection.
  const [bound, setBound] = useState(stopRun);
  if (!stopOpen && bound !== stopRun) setBound(stopRun);
  useEffect(() => {
    if (stopOpen && bound !== stopRun) setStopOpen(false);
  }, [stopOpen, bound, stopRun, setStopOpen]);
  // Pause is a gear item, not a top-level button; it runs the pause's one toggle (PauseControl's), so the gear,
  // Rules & hooks and the paused strip's Resume send the same change. While paused or unsure the foot keeps its strip;
  // before the first read answers the gear offers nothing (the computer may already be paused).
  const toggle = usePauseToggle(pause);
  const menu = (
        <ActionMenu
          label={t('gear.label')}
          icon="sliders"
          placement="top end"
          items={[
            { id: 'models', label: t('gear.models'), icon: 'hoody-ai', onAction: () => go(links.list) },
            { id: 'connections', label: t('gear.connections'), icon: 'link', onAction: () => go(links.connections) },
            { id: 'rules', label: t('gear.rules'), icon: 'lock', onAction: () => go(links.rules) },
            ...(toggle?.known
              ? [{
                  id: 'pause',
                  label: toggle.label,
                  icon: toggle.kind === 'pause' ? ('pause' as const) : ('play' as const),
                  ...(toggle.kind === 'pause' ? { description: t('gear.pauseNote', { computer: computerName }) } : {}),
                  isDisabled: toggle.isDisabled,
                  onAction: toggle.run,
                }]
              : []),
            '-',
            {
              id: 'stop',
              label: t('gear.stopAll', { realm }),
              tone: 'danger',
              opens: true,
              isDisabled: !stopRun,
              ...(stopRun ? {} : { disabledReason: t('gear.stopAllPickRealm') }),
              onAction: () => setStopOpen(true),
            },
          ]}
        />
  );
  const stop = stopRun && (
        <>
          <StopAllConfirm run={stopRun} realm={realm} computer={computerName} estimate={null} isOpen={stopOpen && bound === stopRun} onOpenChange={setStopOpen} />
          <div className={s.stopResult}>
            <StopAllResult run={stopRun} realm={realm} />
          </div>
        </>
  );
  return (
    <RailFoot icon="computer" title={whereLine(t, computerName, realm)} note={needsLine(t, needs)} action={<PauseControl store={pause} computer={computerName} rail quiet />} end={menu}>
      {stop}
    </RailFoot>
  );
}
