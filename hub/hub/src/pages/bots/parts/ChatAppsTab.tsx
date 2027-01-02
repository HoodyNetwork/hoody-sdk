// Chat apps (the Backups/Storage pattern): an At a glance block (apps, what waits on the person,
// people, chats), then an Apps table with one row per Telegram, Slack or Discord connection: a row's fix inline when it has
// one, else Manage, and Remove in its menu. The Bot's own controls sit in the head (Add a chat app; Pause all; Settings for
// all chat apps in its menu). The 880 drawer adds or manages one app. Tokens live only in password inputs, are cleared before the send and never
// prefilled; owner and pairing codes come from the code holder (codes.ts) and are shown once through SecretField.
import {
  AnatomySection,
  Band,
  Button,
  CHAT_SLOTS,
  ChatNames,
  Checkbox,
  ChoiceCards,
  CodeBlock,
  ConfirmDialog,
  createColumnHelper,
  DataTable,
  Disclosure,
  EmptyState,
  fitWidth,
  formatNumber,
  SignText,
  markChatApps,
  OutcomeBanner,
  ReasonButton,
  SecretInput,
  SettingGroup,
  RowNote,
  SettingRow,
  SettingSwitch,
  Stack,
  StateRow,
  StatusLine,
  StatusPill,
  StepList,
  TextField,
  Track,
  TrackStep,
  useContainerNarrow,
  useSearchParam,
  useSearch,
  useGo,
  usePathname,
  useDrawerParam,
  useWindow,
  useIsPhone,
  useStrings,
  type ActionSpec,
  type MenuList,
  type RowActionEntry,
  type StepListItem,
  type Tone,
} from '@kit';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { botAddress, nextStep, onOtherComputer, setupSteps, waitingOf, type Waiting } from '../chatFlow';
import { adoptDemo, beginIssue, clearCode, settlePress, useCodeMayHaveChanged, useHeldCode } from '../codes';
import { APP_PLACES, placeOf, type AppPlace } from '../appPlaces';
import { NAME_MAX, effectiveOf, settingRow, tooLong } from '../chatSettings';
import { CHANNEL_KINDS, heldAttempt, freshOwnerIds, givenName, homeFree, ownerCodeOff, ownerless, renameOf, useChannelSetup } from '../data';
import type { BotView, Change, Channel, ChannelChange, ChannelKind, ChannelSettings, ChannelVars } from '../data';
import strings from '../strings.en.json';
import { appKinds, needWord } from '../tabApps';
import { dialogOutcome } from './Bits';
import { AppHandle } from './AppHandle';
import { ApproveGroup, ChatsSection, FeedAsk } from './ChatChats';
import { OwnerPaired, OwnerSteps } from './ChatFlow';
import { hostEnv } from '@core';
import { Say, SetRow, SetRows } from '../../../kit/calm';
import { QuietAct } from '../../../kit/calm/Stands';
import { CardPlace } from '../../../kit/calm/ThingCards';
import cardWords from './apps/apps.strings.en.json';
import homeWords from './chatHome.strings.en.json';
import { SetupTrack, type ChatPart } from './ChatSetup';
import { AllAppsSettings, ChangeFailed, ChannelSettingsSection, PressRefused, draftDirty, emptyDraft, useSettingsSave, type RefusedPress } from './ChatSettings';
import { IssuedCodeField, PeopleSection, type CodeLine } from './ChatPeople';
import { RailDrawer, type RailSection } from './RailDrawer';
import { withBotFather } from './botFather';
import { AddApp, AppCards, AppsHead, FirstApps } from './apps/AppCards';
import { FirstUses } from './apps/FirstUses';
import { AppHeadActs, AppPage, AppUnder, PLACE_ICON, PlaceMenu, usePlaceSummary } from './apps/AppPages';
import { AppStands, type NeedPart } from './apps/AppStands';
import pageWords from './apps/pages.strings.en.json';
import { AppMark } from './apps/AppMark';
import { APP_NAME, ConnectGuide, GroupOffer, JoinGuide, OwnerGuide, PickApp, ReadsGuide } from './apps/Guide';
import { CONNECT, readsOf, refusedAs, stopOf, tokenMix } from './apps/guide';
import guideWords from './apps/guide.strings.en.json';
import { kindCell } from './KindCell';
import { FACTS_IN_CELL } from './RowFacts';
import rowWords from './TabRow.strings.en.json';
import l from './link.module.css';
import s from './pane.module.css';

const TONE: Record<Channel['state'], Tone> = {
  running: 'ok',
  starting: 'info',
  paused: 'neutral',
  auth_failed: 'danger',
  needs_owner: 'accent',
  degraded: 'warn',
  standby: 'neutral',
  conflict: 'danger',
  realm_unserved: 'neutral',
  stopping: 'neutral',
  stopped: 'neutral',
};

/** 'home' is a browser's settings of the app, on the page picked in its menu; a terminal keeps its rail and starts on Setup. */
type Section = 'home' | 'join' | 'reads' | 'token' | ChatPart;
/** The pages only a browser has; to a terminal's rail they are part of Setup. */
const railPart = (x: Section): ChatPart => (x === 'people' || x === 'chats' || x === 'settings' ? x : 'setup');
const isPlace = (x: string): x is AppPlace => (APP_PLACES as readonly string[]).includes(x);
/** Between the app's name and the Bot's name there. */
const THEN = ', ';
/** How long a replaced token may take to show in the list before the page says again what the list says. */
const TOKEN_SHOWS_MS = 60_000;
type PauseT = Change<unknown, { paused: boolean }>;
type ChangeT = Change<ChannelChange, ChannelVars>;
type T = ReturnType<typeof useStrings<typeof strings>>;

const appCol = createColumnHelper<Channel>();

interface Props {
  bot: BotView;
  channels: readonly Channel[] | undefined;
  settings: ChannelSettings | undefined;
  loading: boolean;
  change: ChangeT;
  pause: PauseT;
  /** The app the Link tab sent the person to: its drawer opens on Settings, where who can write to it is set. */
  settingsOf?: string;
  /** Only the window, over another place of the Bot (the card "Where people write to it"): for a new app of this kind, or for a
   *  connected one at the section where its problem is repaired. */
  over?: { kind?: ChannelKind; at?: 'home' | Waiting['section'] };
}

/** One Bot's chat apps. Keyed by the Bot, so a drawer, a draft or a code of one Bot never carries over to the next one opened. */
export function ChatAppsTab(props: Props) {
  return <ChatAppsBody key={props.bot.key} {...props} />;
}

/** Below this width the rows are a phone's: the row leads to its fix and its actions are in ⋯ (the head's fold line). */
const FOLD_BELOW = 600;

/** The head's one quiet line: how many apps, people and chats. What waits stands first in the rows, in its own words. */
function appsSummaryLine(rows: readonly Channel[], paused: boolean, t: T): string {
  const people = rows.reduce((n, c) => n + c.people, 0);
  const chats = rows.reduce((n, c) => n + c.chats, 0);
  const parts = [
    paused ? t('apps.meta.appsPaused', { count: rows.length }) : t('apps.meta.apps', { count: rows.length }),
    t('apps.meta.people', { count: people }),
    t('apps.meta.chats', { count: chats }),
  ];
  return parts.join(' · ');
}

/** What an app's own row says and fixes: groups that ask to join stand over the apps in a row of their own (web), so the
 *  app's row does not say them twice. The terminal has the app's row alone. */
const ownWaits = (waits: readonly Waiting[]): Waiting[] => waits.filter((w) => !FACTS_IN_CELL || w.kind !== 'requested');

const waitText = (w: Waiting, t: T) => (w.kind === 'requested' ? t('flow.wait.requested', { count: w.count }) : t(`flow.wait.${w.kind}`));

function ChatAppsBody({ bot, channels, settings, loading, change, pause, settingsOf, over }: Props) {
  const t = useStrings(strings);
  const r = useStrings(rowWords);
  const [app, setApp] = useSearchParam('app');
  const go = useGo();
  const path = usePathname();
  const search = useSearch();
  // The apps that wait on the person first, then the tab's own order (tabApps.ts): by kind, and two connections of one app as
  // the agent lists them.
  const pausedAll = settings?.paused === true;
  const rows = useMemo(() => {
    const byKind = CHANNEL_KINDS.flatMap((k) => (channels ?? []).filter((c) => c.kind === k));
    // An app that cannot work until the person acts (its token, a webhook, its owner) comes before one that runs and has
    // something to tell. The terminal keeps the one order of what waits.
    const rank = (c: Channel) => {
      const waits = waitingOf(c, pausedAll);
      if (waits.length === 0) return 2;
      return !FACTS_IN_CELL || waits.some((w) => w.kind === 'signin' || w.kind === 'webhook' || w.kind === 'owner') ? 0 : 1;
    };
    return [0, 1, 2].flatMap((n) => byKind.filter((c) => rank(c) === n));
  }, [channels, pausedAll]);
  // The apps not connected yet, once the list is read: each with its own Set up under the table.
  const free = channels ? appKinds(rows.map((c) => c.kind)).free : [];
  // The app the add flow opens on when its own Set up was pressed; null: the flow asks which.
  const [addKind, setAddKind] = useState<ChannelKind | null>(over?.kind ?? null);
  // The app just made by the add flow: its drawer opens on it at once, from the create's own answer, until the list has it.
  const [made, setMade] = useState<Channel | null>(null);
  // Only until the list has it: then the list is the truth, and an app it later drops is gone (never the old answer).
  if (made !== null && rows.some((c) => c.id === made.id)) setMade(null);
  const current = app && app !== 'new' ? (rows.find((c) => c.id === app) ?? (made?.id === app ? made : undefined)) : undefined;
  const drawerOpen = app === 'new' || current !== undefined;
  // The section a row's fix opens the drawer on (Review opens Chats); Manage opens its first sight.
  const [start, setStart] = useState<Section>(over?.at ?? (settingsOf && settingsOf === app ? 'settings' : 'home'));
  // The Setup step the drawer opens on, for that app only: Owner, right after the add flow connected it.
  const [startAt, setStartAt] = useState<{ id: string; step: 'owner' } | null>(null);
  const openApp = (id: string, at: Section) => {
    setStart(at);
    setStartAt(null);
    setApp(id);
  };
  const openMade = (c: Channel) => {
    setMade(c);
    setStart('setup');
    setStartAt({ id: c.id, step: 'owner' });
    // The add flow is done: the name typed in it went with the app.
    setApp(c.id, { gone: true });
  };
  const openAdd = (kind: ChannelKind | null) => {
    setAddKind(kind);
    setApp('new');
  };
  const [discard, setDiscard] = useSearchParam('discard');
  const [appWindow, openWindow, closeWindow] = useDrawerParam('win');
  const allOpen = appWindow === 'bot-app-defaults';
  const removing = !drawerOpen ? rows.find((c) => appWindow === `bot-app-remove:${c.id}`) : undefined;
  const paused = pausedAll;

  // No sorting: a Bot holds a few apps (max_channels), and the drawer's People and Chats stay the only buttons of those names.
  const columns = useMemo(() => {
    // A short word for the first wait (the row's inline fix) and how many more: list fields never wrap and table cells cut long
    // text, so the sentence is the row menu's: each wait is there as its fix, the sentence as its description.
    const needs = (c: Channel): string => {
      const waits = waitingOf(c, paused);
      if (waits.length === 0) return t('apps.needsNone');
      const first = needWord(waits[0] as Waiting, t);
      return waits.length === 1 ? first : t('apps.needsMore', { first, count: waits.length - 1 });
    };
    // A list on the web is one row of its own (StateRow): the logo that says the kind, the name, the state in its colour, then what
    // waits in a sentence. The table's columns are left out of it; the terminal's list keeps them as its fields (RowFacts).
    const listed = FACTS_IN_CELL ? { list: false as const } : {};
    return [
      ...(FACTS_IN_CELL ? [appCol.display({
        id: 'row',
        header: '',
        enableSorting: false,
        meta: { table: false, list: 'primary', listWraps: true },
        cell: ({ row: { original: c } }) => {
          const waits = waitingOf(c, paused);
          // "Nobody owns this chat yet" is the state itself, said once.
          const unowned = c.state === 'needs_owner' && waits.some((w) => w.kind === 'owner');
          const say = (w: Waiting) => (w.kind === 'owner' ? r('noOwner') : waitText(w, t));
          return (
            <StateRow
              icon={c.kind}
              iconLabel={t(`chan.kind.${c.kind}`)}
              name={c.label}
              state={unowned ? r('noOwner') : t(`chan.state.${c.state}`)}
              tone={TONE[c.state]}
              waits={ownWaits(waits).some((w) => w.kind !== 'privacy')}
              // Quiet when the person paused it; one that stopped over something they must do is not.
              still={c.state === 'paused' || (c.state === 'stopped' && waits.length === 0)}
              // One app's counts are the head's own line; an app nobody uses yet has none to tell.
              facts={(channels ?? []).length > 1 ? [c.people > 0 && t('apps.meta.people', { count: c.people }), c.chats > 0 && t('apps.meta.chats', { count: c.chats })] : []}
              why={ownWaits(waits).filter((w) => !(unowned && w.kind === 'owner')).map(say)}
            />
          );
        },
      })] : []),
      // The app's own logo, then the connection's name (KindCell: the terminal draws the name alone).
      appCol.accessor('label', { id: 'app', enableSorting: false, header: t('apps.col.app'), meta: { pinned: true, size: 'fit', fitPad: 24, fitText: (c: Channel) => c.label, ...listed }, cell: (x) => kindCell(x.row.original, t) }),
      appCol.accessor('kind', {
        id: 'kind',
        enableSorting: false,
        header: t('apps.col.kind'),
        // Shed before the state (priority 3: the state is the row's own fact, the kind the glance does not need).
        // Its name in words: its logo is the row's own, before the connection's name.
        meta: { size: 'fit', priority: 3, fitText: (c: Channel) => t(`chan.kind.${c.kind}`), ...listed },
        cell: (x) => t(`chan.kind.${x.getValue()}`),
      }),
      appCol.accessor('state', {
        id: 'state',
        enableSorting: false,
        header: t('apps.col.state'),
        meta: { size: 'fit', priority: 2, fitPad: 28, fitText: (c: Channel) => t(`chan.state.${c.state}`), ...listed },
        cell: (x) => (
          <StatusPill tone={TONE[x.getValue()]} dot>
            {t(`chan.state.${x.getValue()}`)}
          </StatusPill>
        ),
      }),
      appCol.accessor('people', { id: 'people', enableSorting: false, header: t('apps.col.people'), meta: { size: 'fit', priority: 4, align: 'end', listLabel: true, fitText: (c: Channel) => formatNumber(c.people), ...listed }, cell: (x) => formatNumber(x.getValue()) }),
      appCol.accessor('chats', { id: 'chats', enableSorting: false, header: t('apps.col.chats'), meta: { size: 'fit', priority: 4, align: 'end', listLabel: true, fitText: (c: Channel) => formatNumber(c.chats), ...listed }, cell: (x) => formatNumber(x.getValue()) }),
      appCol.display({
        id: 'needs',
        enableSorting: false,
        header: t('apps.col.needs'),
        // What waits on the person is shed last (priority 1 beside the name: the state goes before it, the counts, which the glance
        // holds too, and the kind first). Sized to its words (fitText), and its floor is the longest of them (minWidth): the table
        // drops columns by floors and falls back to the list when the name and this column do not fit, so these words are never
        // cut and never dropped, at any width.
        meta: { size: 'fit', priority: 1, fitPad: 28, fitText: needs, minWidth: fitWidth((channels ?? []).map(needs), { extra: 28 }), ...listed },
        cell: (x) => needs(x.row.original),
      }),
    ];
  }, [t, r, paused, channels]);

  // Inline fix only when something waits on the person; Manage and Remove live inside the frameless ⋯ menu. On a phone the
  // whole row is the fix (it opens where the fix is made) and every action is in ⋯, so no button stands alone on a line.
  const narrow = useContainerNarrow(FOLD_BELOW) && FACTS_IN_CELL;
  // The groups that ask to join, one row an app, before the apps: the one thing here that other people wait for.
  const asks = FACTS_IN_CELL ? rows.flatMap((c) => waitingOf(c, paused).filter((w) => w.kind === 'requested').map((w) => ({ c, w }))) : [];
  const openRemove = (id: string) => {
    change.reset();
    openWindow(`bot-app-remove:${id}`);
  };
  const entries = (c: Channel): RowActionEntry[] => {
    const waits = waitingOf(c, paused);
    const own = ownWaits(waits);
    const manage: RowActionEntry = { id: 'manage', label: t('chan.manage'), icon: 'settings', opens: true, onAction: () => openApp(c.id, 'home') };
    const fix = (w: Waiting, inline: boolean): RowActionEntry => ({ id: `fix-${w.kind}`, label: t(`flow.wait.go.${w.kind}`), ...(w.kind === 'owner' ? { short: t('apps.fix.ownerShort') } : {}), description: waitText(w, t), opens: true, ...(inline ? { inline: true } : {}), onAction: () => openApp(c.id, w.section) });
    // The row's own first fix, Manage, then every other fix (the groups' Review too: its row over the apps is the short way).
    const [first] = own;
    const rest = waits.filter((w) => w !== first).map((w) => fix(w, false));
    return [...(first ? [fix(first, !narrow), manage] : [narrow ? manage : { ...manage, inline: true }]), ...rest, '-', { id: 'remove', label: t('chan.remove'), icon: 'trash', tone: 'danger', opens: true, onAction: () => openRemove(c.id) }];
  };

  // The Bot's own controls sit in the head. A paused Bot with no apps listed still offers Resume all: the pause is the Bot's own setting, not the list's.
  const botControls = settings?.ok === true && (rows.length > 0 || settings.paused);
  const pauseAction: ActionSpec = {
    id: 'apps-pause',
    label: t(paused ? 'chan.resumeAll' : 'chan.pauseAll'),
    icon: paused ? 'play' : 'pause',
    busy: pause.running,
    ...(pause.outcome === 'pending' ? { disabledReason: t('chan.pause.maybeBody') } : {}),
    onPress: () => void pause.run({ paused: !paused }),
  };
  const busy = change.running || change.outcome === 'pending';
  const busyWhy = change.running ? { disabledReason: t('model.wait') } : busy ? { disabledReason: t('chan.pause.maybeBody') } : {};
  const menu: MenuList = [{ id: 'apps-settings', label: t('set.bot.open'), icon: 'settings', opens: true, isDisabled: busy, ...busyWhy, onAction: () => openWindow('bot-app-defaults') }];
  const add: ActionSpec = { id: 'apps-add', label: t('chan.add'), icon: 'plus', compact: true, opens: 'dialog', onPress: () => openAdd(null) };
  const notices: ReactNode[] = [];
  if (pause.outcome === 'pending') notices.push(<OutcomeBanner key="pause-maybe" kind="pending" title={t(paused ? 'chan.resume.maybe' : 'chan.pause.maybe')} body={t('chan.pause.maybeBody')} attempt={heldAttempt(pause)} onCheck={() => pause.readBack()} onDismiss={() => pause.dismiss()} />);
  if (pause.outcome === 'failed') notices.push(<OutcomeBanner key="pause-failed" kind="failed" title={t('chan.failed')} />);
  // A connect refused because every app is paused: the drawer resumes them itself, and says there how that went. The refusal is over
  // once they are resumed, also when Check again proves it later; a newer press is never taken back by it.
  const latest = useRef(change);
  const wasPaused = useRef(paused);
  const overPaused = () => {
    const c = latest.current;
    if (!c.running && c.outcome === 'failed' && refusedAs(c.code, c.details) === 'bot_paused') c.reset();
  };
  useEffect(() => {
    latest.current = change;
    if (wasPaused.current && !paused) overPaused();
    wasPaused.current = paused;
  });
  const resumeHere = (
    <Button size="sm" variant="secondary" busy={pause.running} {...(pause.outcome === 'pending' ? { isDisabled: true, disabledReason: t('chan.pause.maybeBody') } : {})} onPress={() => void pause.run({ paused: false }).then((x) => { if (x.outcome === 'done') overPaused(); })}>
      {t('chan.resumeAll')}
    </Button>
  );
  const resume = { button: resumeHere, notices: [...notices] };
  // The ways out of a refusal. What is typed and not saved is asked about first, as at every way out of this window. Only once the
  // person has left is the refused press over (its words would stand in the next window too): who keeps editing keeps them.
  const leaving = useRef<{ from: string | undefined; code: string | undefined } | null>(null);
  useLayoutEffect(() => () => {
    const left = leaving.current;
    leaving.current = null;
    const c = latest.current;
    if (left !== null && left.from === app && !c.running && c.outcome === 'failed' && c.code === left.code) c.reset();
  }, [app]);
  // The settings for all apps open over the Bot's own tab, also when this window stood over another place of the Bot.
  const toAllSettings = () => {
    leaving.current = { from: app, code: change.code };
    setAddKind(null);
    const query = new URLSearchParams(search);
    query.delete('app');
    query.set('tab', 'apps');
    query.set('win', 'bot-app-defaults');
    go(`${path}?${query.toString()}`);
  };
  const addOther = (kind: ChannelKind) => {
    leaving.current = { from: app, code: change.code };
    setAddKind(kind);
    setApp('new');
  };
  if (!drawerOpen && removing === undefined && change.outcome === 'pending') notices.push(<OutcomeBanner key="change-maybe" kind="pending" title={t('chan.maybe')} body={t('chan.maybeBody')} attempt={heldAttempt(change)} onCheck={() => change.readBack()} onDismiss={() => change.dismiss()} />);

  const appDrawer = drawerOpen && <ChannelDrawer key={app} bot={bot} channel={current} connected={rows} channelCount={rows.length} start={start} addKind={addKind} startStep={startAt !== null && startAt.id === app ? startAt.step : undefined} onCreated={openMade} onClose={() => {
        setAddKind(null);
        if (appWindow === 'bot-app-disconnect') {
          const query = new URLSearchParams(search);
          query.delete('app');
          query.delete('win');
          go(`${path}?${query.toString()}`, { replace: true, gone: true });
        } else setApp(undefined, { gone: true });
      }} change={change} resume={resume} {...(botControls ? { onAllSettings: toAllSettings } : {})} onAddOther={addOther} allPaused={paused} botPaused={settings?.ok !== true || paused || pause.running || pause.outcome === 'pending'} />;
  if (over) return <>{appDrawer}</>;

  return (
    <Stack gap={4}>
      {FACTS_IN_CELL && !loading && (rows.length > 0 || free.length > 0) ? (
        <CardPlace id="bot-apps" labelledBy="bot-apps-title" notices={notices.length > 0 && notices} head={<AppsHead
            title={t('chan.title')}
            line={rows.length > 0 ? appsSummaryLine(rows, paused, t) : paused ? t('chan.pausedAll') : t('apps.desc')}
            // Paused, the way back is a button in sight; pausing itself stands in the menu.
            action={botControls && paused ? <Button variant="secondary" icon="play" chip={false} busy={pause.running} {...(pauseAction.disabledReason ? { isDisabled: true, disabledReason: pauseAction.disabledReason } : {})} onPress={() => pauseAction.onPress?.()}>{pauseAction.label}</Button> : undefined}
            menu={botControls ? [...(paused ? [] : [{ id: 'apps-pause', label: pauseAction.label, icon: 'pause' as const, isDisabled: pause.running || pause.outcome === 'pending', ...(pauseAction.disabledReason ? { disabledReason: pauseAction.disabledReason } : pause.running ? { disabledReason: t('model.wait') } : {}), onAction: () => pauseAction.onPress?.() }]), ...menu] : undefined}
          />}>
          {rows.length > 0 ? (
            <AppCards rows={rows} paused={paused} label={t('apps.table', { name: bot.name })} onOpen={openApp} onRemove={openRemove} add={<AddApp free={free} onAdd={openAdd} />} />
          ) : <><FirstApps kinds={free} onAdd={openAdd} /><FirstUses name={bot.name} /></>}
        </CardPlace>
      ) : <>
      <div className={l.addrBlock}>
        <AnatomySection
          id="bot-apps"
          title={t('chan.title')}
          info={[t('apps.desc'), t('apps.help.who'), t('apps.help.on')].join(' ')}
          description={rows.length > 0 ? appsSummaryLine(rows, paused, t) : paused ? t('chan.pausedAll') : t('apps.desc')}
          actions={{ ...(rows.length > 0 ? { primary: add } : {}), ...(botControls ? { secondary: [pauseAction] as const, menu } : {}) }}
          notices={notices.length ? <>{notices}</> : undefined}
          state={loading ? { kind: 'loading', variant: 'table' } : { kind: 'ready' }}
          flush={rows.length > 0 || (FACTS_IN_CELL && !loading && free.length > 0)}
        >
          {rows.length === 0 && free.length > 0 ? (
            // None connected: every app the Bot can use, each with its own Set up, in the card itself.
            <><FreeApps kinds={free} title={t('chan.empty')} onSetUp={openAdd} /><FirstUses name={bot.name} /></>
          ) : rows.length === 0 ? (
            // The list was not read: which apps are connected is not known, so one button that asks which to add.
            <EmptyState
              size="sm"
              icon="bell"
              title={t('chan.empty')}
              body={t('chan.emptyBody')}
              action={
                <Button variant="primary" icon="plus" onPress={() => openAdd(null)}>
                  {t('chan.add')}
                </Button>
              }
            />
          ) : (
            <div className={l.rows}>
              {asks.map(({ c, w }) => (
                <div key={c.id} className={l.ask} data-app-asks={c.id}>
                  <StateRow icon={c.kind} iconLabel={t(`chan.kind.${c.kind}`)} name={waitText(w, t)} state={t('work.state.needsYou')} tone="warn" waits facts={[c.label]} action={{ id: 'go', label: t(`flow.wait.go.${w.kind}`), opens: 'dialog', onPress: () => openApp(c.id, w.section) }} />
                </div>
              ))}
              <DataTable
                bare
                fill={false}
                label={t('apps.table', { name: bot.name })}
                // A Bot holds a few apps: rows of one kind at every width, as in its other tabs.
                {...(FACTS_IN_CELL ? { presentation: 'list' as const } : {})}
                data={rows}
                columns={columns}
                getRowId={(c) => c.id}
                noViewMenu
                sortParam={false}
                onRowAction={(c) => openApp(c.id, (narrow ? ownWaits(waitingOf(c, paused))[0]?.section : undefined) ?? 'home')}
                actions={entries}
              />
            </div>
          )}
        </AnatomySection>
      </div>
      {rows.length > 0 && free.length > 0 && (
        <AnatomySection id="bot-apps-free" title={t('apps.free')} state={{ kind: 'ready' }} flush={FACTS_IN_CELL}>
          <FreeApps kinds={free} onSetUp={openAdd} />
        </AnatomySection>
      )}
      </>}
      {allOpen && !drawerOpen && settings && botControls && (
        <AllAppsSettings
          settings={settings}
          change={change}
          open
          onOpenChange={(o) => !o && closeWindow()}
          discard={{ open: discard === 'apps', set: (o) => setDiscard(o ? 'apps' : undefined, { replace: true }) }}
        />
      )}
      <ConfirmDialog sign="chat"
        overlayId="bots-chat-apps-remove-row"
        isOpen={removing !== undefined}
        onOpenChange={(o) => !o && closeWindow()}
        title={t('chan.removeTitle', { name: removing?.label ?? '' })}
        body={t('chan.removeBody')}
        confirmLabel={t('chan.remove')}
        tone="danger"
        busy={change.running}
        outcome={dialogOutcome(change)}
        onCheck={() => change.readBack()}
        onConfirm={() => removing && void change.run({ channelId: removing.id, action: 'remove' }).then((r) => r.outcome === 'done' && closeWindow())}
      />
      {appDrawer}
    </Stack>
  );
}

/** The apps that can still be set up, one row each: its logo and name, what it takes, and Set up, which opens the add flow on it. */
function FreeApps({ kinds, title, onSetUp }: { kinds: readonly ChannelKind[]; title?: string; onSetUp: (kind: ChannelKind) => void }) {
  const t = useStrings(strings);
  if (FACTS_IN_CELL)
    return (
      <div className={l.rows}>
        {title !== undefined && <p className={l.lead}>{title}</p>}
        <ul className={l.free} aria-label={title ?? t('apps.free')}>
          {CHANNEL_KINDS.filter((k) => kinds.includes(k)).map((k) => (
            <li key={k} className={l.ask} data-free-app={k}>
              <StateRow icon={k} name={t(`chan.kind.${k}`)} facts={[t(`chan.kind.${k}.help`)]} action={{ id: `set-up-${k}`, label: t('apps.freeGo'), name: t('apps.freeGoFor', { app: t(`chan.kind.${k}`) }), onPress: () => onSetUp(k) }} />
            </li>
          ))}
        </ul>
      </div>
    );
  return (
    <SettingGroup {...(title !== undefined ? { title } : { label: t('apps.free') })}>
      {CHANNEL_KINDS.map((k) =>
        kinds.includes(k) ? (
          <SettingRow
            key={k}
            data-free-app={k}
            label={<KindName kind={k} />}
            help={t(`chan.kind.${k}.help`)}
            actions={
              <Button size="sm" variant="secondary" aria-label={t('apps.freeGoFor', { app: t(`chan.kind.${k}`) })} onPress={() => onSetUp(k)}>
                {t('apps.freeGo')}
              </Button>
            }
          />
        ) : null,
      )}
    </SettingGroup>
  );
}

/** One code press: its number in the drawer, and how many owner changes the app had seen when it was made. */
interface PressStamp {
  id: number;
  at: number;
}

/** A chat app's name as a label, its own logo right before it. */
function KindName({ kind }: { kind: ChannelKind }) {
  const t = useStrings(strings);
  return (
    <SignText sign={{ icon: kind }}>{t(`chan.kind.${kind}`)}</SignText>
  );
}

function ChannelDrawer({ bot, channel, connected, channelCount, start, addKind, startStep, onCreated, onClose, change, resume, onAllSettings, onAddOther, allPaused, botPaused }: { /** Opens the settings for all chat apps; absent while they are not read. */ onAllSettings?: () => void; /** Starts a new chat app of this kind. */ onAddOther: (kind: ChannelKind) => void;/** Resume all, and what is to be said of the last press on it. */ resume: { button: ReactNode; notices: readonly ReactNode[] }; /** The Bot's own switch has every app paused. */ allPaused: boolean; bot: BotView; channel: Channel | undefined; connected: readonly Channel[]; channelCount: number; start: Section; /** The add flow starts with this app chosen, on its connect step (its own Set up was pressed). */ addKind: ChannelKind | null; /** The Setup step to open first (Owner, after the add flow). */ startStep?: 'owner' | undefined; /** The add flow connected an app: the page opens it. */ onCreated: (c: Channel) => void; onClose: () => void; change: ChangeT; /** The Bot's own pause of every app is on, changing, or not read: a restart would not start the app. */ botPaused: boolean }) {
  const t = useStrings(strings);
  const adding = channel === undefined;
  const h = useStrings(homeWords);
  // One page at a time, with a way back to the first sight, instead of a rail beside every page.
  const paged = hostEnv().browserPage === true;
  const x = useStrings(cardWords);
  const g = useStrings(guideWords);
  const [requested] = useSearchParam('win');
  const [rights] = useSearchParam('rights');
  const disconnects = requested === 'bot-app-disconnect';
  // A browser: the lists are pages of the menu, so an address or a press that asks for one opens its page.
  const list = channel === undefined || !paged || disconnects ? null
    : requested?.startsWith('bot-person-') || rights === 'invite' || start === 'people' ? 'people' as const
      : requested?.startsWith('bot-chat-') || start === 'chats' ? 'chats' as const : null;
  const [section, setSection] = useState<Section>(channel === undefined ? 'setup'
    : disconnects ? (paged ? 'home' : 'settings')
    : list !== null ? 'home'
    : requested?.startsWith('bot-person-') || rights === 'invite' ? 'people'
    : requested?.startsWith('bot-chat-') ? 'chats' : start === 'home' && (!paged || (!allPaused && stopOf(channel) === 'owner')) ? 'setup' // an app that only waits for its owner opens on that step
    : paged && start === 'settings' ? 'home' : start);
  // A browser: the page picked in the menu. A phone shows the menu first and a page once it was picked.
  const pw = useStrings(pageWords);
  const placeSummary = usePlaceSummary();
  const phone = useIsPhone();
  const [place, setPlace] = useState<AppPlace>(disconnects ? 'limits' : list ?? (start === 'settings' ? 'who' : 'chats'));
  const [placed, setPlaced] = useState(disconnects || list !== null || start !== 'home');
  const toPlace = (p: AppPlace) => {
    setPlace(p);
    setPlaced(true);
    setSection('home');
  };
  /** Who may talk and in which chats: the settings a guide, a person or a chat sends to. */
  const openSettings = () => (paged ? toPlace('who') : setSection('settings'));
  const [step, setStep] = useState(addKind === null ? 0 : 1);
  const [kind, setKind] = useState<ChannelKind>(addKind ?? 'telegram');
  const [label, setLabel] = useState('');
  const [token, setToken] = useState('');
  const [appToken, setAppToken] = useState('');
  // The one code of this chat app (the holder keeps one per app): Setup shows it when it is the owner code, People when it is an invite.
  // It is cleared when the drawer closes, by Done, by a cancel and by its own expiry.
  const holder = useHeldCode(bot.uid, channel?.id);
  const code = holder?.kind === 'owner' ? holder : null;
  // An issue or a cancel was pressed and nothing has answered: the agent may have replaced or removed the code, so none is shown.
  const mayHaveChanged = useCodeMayHaveChanged(bot.uid, channel?.id);
  const channelId = channel?.id;
  useEffect(
    () => () => {
      if (channelId !== undefined) clearCode(bot.uid, channelId);
    },
    [bot.uid, channelId],
  );
  // A press that was dismissed (the person stopped watching it) is no longer waiting for an answer.
  const prevOutcome = useRef(change.outcome);
  useEffect(() => {
    if (prevOutcome.current === 'pending' && change.outcome !== 'pending' && channelId !== undefined) settlePress(bot.uid, channelId);
    prevOutcome.current = change.outcome;
  }, [change.outcome, bot.uid, channelId]);
  // An owner code is redeemed only under some direct-message policies: under the others Setup says so instead of issuing one.
  const codeOff = channel !== undefined && ownerCodeOff(effectiveOf(channel.view, 'dm_policy'));
  // The lines of a code press (refused, cancelled) are about the code of that time. Each press takes its own stamp: its number
  // and how many times the app had got or lost its owner. The owner list can change around a press's own answer (in the same
  // update or just after it), so the first change after a press keeps its line; a later one drops it, so a line never comes
  // back when the owner it was pressed under returns. An answer that arrives later than that, or after a newer press, shows nothing.
  const ownerChanges = useRef(0);
  const lastPress = useRef(0);
  const [cancelled, setCancelledAt] = useState<number | null>(null);
  const [refusedLine, setRefusedLine] = useState<{ line: RefusedPress; at: number } | null>(null);
  const beginPress = (): PressStamp => {
    lastPress.current += 1;
    setRefusedLine(null);
    return { id: lastPress.current, at: ownerChanges.current };
  };
  const counts = (p: PressStamp) => p.id === lastPress.current && p.at >= ownerChanges.current - 1;
  const refuseFor = (p: PressStamp) => (line: RefusedPress) => {
    if (counts(p)) setRefusedLine({ line, at: p.at });
  };
  const codeLine: CodeLine = { refused: refusedLine?.line ?? null, press: () => refuseFor(beginPress()), hide: () => setRefusedLine(null) };
  const waitsForOwner = channel !== undefined && ownerless(channel);
  const waitedForOwner = useRef(waitsForOwner);
  // The owner code is used while this drawer is open: Setup names the new owner, once.
  const [pairedNow, setPairedNow] = useState(false);
  useEffect(() => {
    if (waitedForOwner.current === waitsForOwner) return;
    setPairedNow(!waitsForOwner);
    waitedForOwner.current = waitsForOwner;
    ownerChanges.current += 1;
    const keepFrom = ownerChanges.current - 1;
    setRefusedLine((r) => (r !== null && r.at < keepFrom ? null : r));
    setCancelledAt((at) => (at !== null && at < keepFrom ? null : at));
  }, [waitsForOwner]);
  // A used owner code. The agent refuses an owner code while the app has an owner, and an app's first owner
  // comes only from an owner code (the agent's pairing rules; its refusal code is owner_needs_pairing).
  // So an owner who was not there when the held code was issued, listed by a read sent after it was issued, proves that code was
  // redeemed: it works once, and it is dropped. A list on screen proves nothing alone: a read sent before the issue can land after
  // it and show an owner removed before the agent took the issue (the code still valid). So an owner this drawer had not seen at
  // the press starts one read sent now (freshOwnerIds), and only an owner absent at the press in that answer drops the code, and
  // only while the same issue is held. An owner seen before the issue proves nothing, and neither does a read that failed or did
  // not answer: the code stays. The agent reports no code state of its own.
  const ownerIds = (channel?.principals ?? []).filter((p) => p.owner && p.id !== '').map((p) => p.id);
  const ownerIdsKey = [...ownerIds].sort().join(',');
  const ownersSeen = useRef(new Set<string>());
  const ownersAtIssue = useRef<ReadonlySet<string> | null>(null);
  const [codeUsed, setCodeUsed] = useState(false);
  // The press snapshot a confirming read is out for (one at a time), and whether the drawer is still open.
  const confirming = useRef<ReadonlySet<string> | null>(null);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => { open.current = false; };
  }, []);
  useEffect(() => {
    const ids = ownerIdsKey === '' ? [] : ownerIdsKey.split(',');
    const at = ownersAtIssue.current;
    if (at !== null && code !== null && channelId !== undefined && confirming.current !== at && ids.some((id) => !at.has(id))) {
      confirming.current = at;
      void freshOwnerIds(bot.key, channelId).then((now) => {
        if (confirming.current === at) confirming.current = null;
        if (!open.current || ownersAtIssue.current !== at || now === undefined || !now.some((id) => !at.has(id))) return;
        ownersAtIssue.current = null;
        clearCode(bot.uid, channelId);
        setCodeUsed(true);
      });
    }
    for (const id of ids) ownersSeen.current.add(id);
  }, [ownerIdsKey, code, channelId, bot.uid, bot.key]);
  // Closing asks only for a code the person can see now: an owner code shows only while the app waits for its owner, so once it
  // has one closing asks nothing. A read that says "owned" alone does not clear the code: it may be older than the issue, and if
  // the app turns ownerless again the same code shows again, unless a new owner proved it used (above).
  const asksToClose = holder !== null && (holder.kind !== 'owner' || waitsForOwner);
  const [removing, setRemoving] = useWindow('bot-app-disconnect');
  const [webhookAsk, setWebhookAsk] = useWindow('bot-app-webhook');
  // What the last Restart and check of an app answered, for its privacy step's status line (the app's id: never another app's).
  const [restarted, setRestarted] = useState<{ id: string; kind: 'done' | 'paused' | 'resumeUnknown' | 'pauseUnknown' } | null>(null);
  const [draft, setDraft] = useState(emptyDraft);
  // The draft of a chat's own settings lives here too, so the drawer's guard (Back, Esc, the scrim) counts it.
  const [chatDraft, setChatDraft] = useState(emptyDraft);
  const [removeHook, setRemoveHook] = useState(false);
  // The add flow's Options fold (name and, for Telegram, the webhook choice): closed until the person opens it.
  const [optionsOpen, setOptionsOpen] = useState(false);
  const twin = adding && paged ? connected.find((c) => c.kind === kind) : undefined;
  // The name field shows the saved name until someone types (null), and saves with the same unsaved-change footer row.
  const [typedName, setName] = useState<string | null>(null);
  const name = typedName ?? (channel ? givenName(channel) : '');
  // On a copied computer the agent still calls the app enabled while nothing runs it here: it reads as off, so the switch,
  // like the band's button, sends the one change that makes it run here (enabled true), never a pause.
  const elsewhere = channel !== undefined && onOtherComputer(channel);
  const isOn = channel !== undefined && channel.enabled && !elsewhere;
  const nameDirty = !paged && channel !== undefined && renameOf(channel, typedName) !== null; // a browser renames in the window's head
  const nameSendable = nameDirty && name.trim() !== '' && !tooLong(name.trim());
  const settingsFoot = useSettingsSave({
    channel,
    change,
    draft,
    onDraft: setDraft,
    active: section === 'settings' || section === 'home',
    extraDirty: nameDirty,
    extraSendable: nameSendable,
    onSaveExtra: async () => {
      if (!channel) return false;
      const r = await change.run({ channelId: channel.id, action: 'rename', label: name.trim() });
      return r.outcome === 'done';
    },
    onDiscardExtra: () => setName(null),
  });
  // A create whose answer is unknown: the form stays as it is (a different label or token would be a second create)
  // until the new channel shows in the list, or the drawer is closed.
  const [createdFrom, setCreatedFrom] = useState<number | null>(null);
  useEffect(() => {
    if (createdFrom !== null && channelCount > createdFrom) setCreatedFrom(null);
  }, [channelCount, createdFrom]);
  const locked = createdFrom !== null;

  // Tokens and codes live in this component's state, which ends with the drawer.

  const effectiveKind = channel?.kind ?? kind;
  const needsApp = effectiveKind === 'slack';
  const credsOk = token !== '' && (!needsApp || appToken !== '') && !tooLong(label);
  const setupQ = useChannelSetup(bot.key, effectiveKind, adding && step === 1);

  // The browser's guide: the step it is on, and whether the way into the app was pressed there.
  const [guideAt, setGuideAt] = useState(0);
  const [went, setWent] = useState(false);
  const goGuide = (n: number) => {
    if (locked) return;
    setWent(false);
    setGuideAt(n);
  };
  // A new token went in: the list still says the old one is refused until the app has started with it. That is not said again;
  // the first change of the app's state, or a minute, ends it.
  const standing = channel ? `${channel.state}:${channel.reason ?? ''}` : '';
  const [tokenSentUnder, setTokenSentUnder] = useState<string | null>(null);
  if (tokenSentUnder !== null && tokenSentUnder !== standing) setTokenSentUnder(null);
  useEffect(() => {
    if (tokenSentUnder === null) return;
    const id = setTimeout(() => setTokenSentUnder(null), TOKEN_SHOWS_MS);
    return () => clearTimeout(id);
  }, [tokenSentUnder]);

  const send = async (action: string, id: string) => {
    // The token leaves the fields as the request starts; the request carries its own copy.
    const sent = { token, appToken: appToken === '' ? undefined : appToken, label: label === '' ? undefined : label, deleteWebhook: kind === 'telegram' && removeHook };
    setToken('');
    setAppToken('');
    const r = await change.run({ channelId: id, action, ...sent });
    if (action.startsWith('create:') && r.outcome === 'pending') setCreatedFrom(channelCount);
    // An answer for a drawer the person already closed (or left for another app) moves nothing.
    if (!open.current) return r.outcome === 'done';
    // Refused: the fields are empty now, so the guide goes back to the first of them, and the way past a webhook is in sight.
    if (r.outcome === 'failed' && action.startsWith('create:')) {
      if (paged) setGuideAt(CONNECT[kind].indexOf('token'));
      if (refusedAs(r.code, r.details) === 'webhook_set') setOptionsOpen(true);
    }
    // A replaced token leads back to how the app stands.
    if (paged && r.outcome === 'done' && action === 'credentials' && channel) {
      const stop = stopOf(channel);
      if (stop === 'token' || stop === 'poller' || stop === 'twin') setTokenSentUnder(standing);
      setSection('home');
      return true;
    }
    // A connect lands on the new app's Setup with Owner open; an answer that names no usable app (a partial answer, which
    // channelChangeCall drops; the add route's own "new"; another kind than the one asked for) closes the drawer as before.
    const made = action.startsWith('create:') && r.outcome === 'done' ? r.data?.channel : undefined;
    if (made !== undefined && made.id !== '' && made.id !== 'new' && made.kind === kind) onCreated(made);
    else if (r.outcome === 'done') onClose();
    return r.outcome === 'done';
  };

  // The token fields, in the open token step when the app refused it, else in the token row's reveal editor (one copy each).
  // The step a person (or People's / Chats' button) opened holds only while the track's own next step is the one it was
  // opened under: when that changes (the owner code used, a token refused, a webhook set) the track opens its new next step,
  // and the hand-opened step is dropped for good, so a next step that later returns to the old one never revives it.
  const setupNext = channel ? nextStep(setupSteps(channel)) : null;
  const [opened, setOpened] = useState<{ id: string | null; under: string | null } | undefined>(() => (startStep ? { id: startStep, under: setupNext } : undefined));
  if (opened && opened.under !== setupNext) setOpened(undefined);
  const openStep = opened && opened.under === setupNext ? opened.id : undefined;
  const setOpenStep = (id: string | null) => setOpened({ id, under: setupNext });
  // People's owner button and Chats' privacy band open Setup on their own step (the Track's open one), not wherever it was.
  const openSetupOn = (step: 'owner' | 'privacy') => {
    setOpenStep(step);
    setSection(paged && step === 'privacy' ? 'reads' : 'setup');
  };
  // Replacing the token of an app that takes two (the Bot token and the app token): with only one pasted the replace stays
  // off, so the empty field says it is needed too (the add flow says the same at its Connect).
  const pairNeed = !adding && needsApp ? (token !== '' && appToken === '' ? 'app' : appToken !== '' && token === '' ? 'bot' : null) : null;
  // A token pasted into the wrong field, or of another app, is told by its own start before anything is sent.
  const mix = { token: tokenMix(effectiveKind, 'token', token), appToken: tokenMix(effectiveKind, 'appToken', appToken) };
  const mixed = mix.token !== '' || mix.appToken !== '';
  const promises = [t('chan.secretPromise.here'), t('chan.secretPromise.kept')];
  const botField = <SecretInput label={t('chan.token')} promises={promises} value={token} onChange={setToken}errorMessage={mix.token !== '' ? g(`mix.${mix.token}`) : pairNeed === 'bot' ? t('chan.replace.needToken') : undefined} />;
  const appField = <SecretInput label={t('chan.appToken')} promises={promises} value={appToken} onChange={setAppToken}errorMessage={mix.appToken !== '' ? g(`mix.${mix.appToken}`) : pairNeed === 'app' ? t('chan.replace.needAppToken') : undefined} />;
  const tokenFields = (
    <>
      {botField}
      {needsApp && appField}
    </>
  );
  // A replacement is pressable only with the fields filled and no change running or of unknown outcome: the change's hold
  // would refuse the send, and the press would still empty a token typed meanwhile.
  const replaceOff = !credsOk || mixed || change.running || change.outcome === 'pending';
  const replaceButton = (
    <Button variant="primary" busy={change.running} isDisabled={replaceOff} onPress={() => void send('credentials', channel?.id ?? '')}>
      {t('chan.replaceGo')}
    </Button>
  );

  // The add flow's how: the agent's own steps in the app, the manifest (Slack) under the step that names it (the
  // first step when none does), then the paste here; the fields follow the list, under its Back here row.
  const agentSteps = setupQ.setup?.steps ?? [];
  const manifest = setupQ.setup?.manifest ?? '';
  const manifestAt = manifest === '' ? -1 : Math.max(0, agentSteps.findIndex((x) => /manifest/i.test(x)));
  const inApp: StepListItem[] = agentSteps.map((x, i) => ({ id: `agent-${i}`, text: withBotFather(markChatApps(x), (p) => <ChatNames text={p} />) }));
  if (manifestAt >= 0 && inApp.length === 0) inApp.push({ id: 'manifest', text: t('chan.setup.manifest') });
  const manifestRow = inApp[manifestAt];
  if (manifestRow)
    inApp[manifestAt] = {
      ...manifestRow,
      note: (
        <>
          <span>
            <ChatNames text={t('chan.setup.manifestHelp', CHAT_SLOTS)} />
          </span>
          <CodeBlock label={t('chan.setup.manifest')} code={manifest} lang="json" />
        </>
      ),
    };

  const connectReason = token === '' ? t('chan.addFlow.needToken') : needsApp && appToken === '' ? t('chan.addFlow.needAppToken') : tooLong(label) ? t('chan.addFlow.nameLong') : mix.token !== '' ? g(`mix.${mix.token}`) : mix.appToken !== '' ? g(`mix.${mix.appToken}`) : null;
  // Each screen's press sits in its open step's foot; the drawer mirrors it in its sticky footer while the body is
  // narrow (Drawer primaryOnPhone). A Connect held off by the fields says why in the footer's reason line, at every
  // width (a pending create says so in its banner).
  // Next removes the step it sits in: focus moves to the connect step's heading, as the track's own step opener does.
  const addTrack = useRef<HTMLElement>(null);
  const focusConnect = useRef(false);
  useEffect(() => {
    if (step !== 1 || !focusConnect.current) return;
    focusConnect.current = false;
    addTrack.current?.querySelector<HTMLElement>('[data-step="connect"] [role="region"] [tabindex="-1"]')?.focus();
  }, [step]);
  const nextPress = (
    <Button
      variant="primary"
      onPress={() => {
        focusConnect.current = true;
        setStep(1);
      }}
    >
      {t('ui.next')}
    </Button>
  );
  const connectPress = connectReason ? (
    <ReasonButton variant="primary" reason={connectReason}>
      {t('chan.connect')}
    </ReasonButton>
  ) : (
    <Button variant="primary" busy={change.running} isDisabled={change.outcome === 'pending' || locked} onPress={() => void send(`create:${kind}`, 'new')}>
      {t('chan.connect')}
    </Button>
  );

  const getOwnerCode = () => {
    if (!channel) return;
    // The request number is taken as the button is pressed: the shown code drops now and a send admitted after the drawer closed writes nothing.
    const ticket = beginIssue(bot.uid, channel.id);
    const press = beginPress();
    ownersAtIssue.current = new Set(ownersSeen.current);
    setCodeUsed(false);
    // While no home chat is in force, the owner's direct message becomes it when they use the code; an existing home never moves.
    void change.run({ channelId: channel.id, action: 'ownerCode', ticket, makeHome: homeFree(channel) }).then((r) => {
      if (r.outcome !== 'done' && r.outcome !== 'pending') settlePress(bot.uid, channel.id);
      if (r.outcome === 'not_sent') refuseFor(press)({ kind: 'issue', code: r.code });
      if (r.outcome !== 'done') return;
      adoptDemo(bot.uid, channel.id, 'owner', r.data, ticket);
      // A new code: "the code no longer works" is out of date whichever press it came from.
      setCancelledAt(null);
    });
  };
  // A paused app takes no restart: it ends with a resume, which would undo the person's pause. The Bot's own pause of every app
  // (on, changing or unread) holds it too: the app would not start.
  const canRestart = channel !== undefined && channel.enabled && channel.state !== 'paused' && !botPaused;
  const restart = () => {
    if (!channel) return;
    setRestarted(null);
    void change.run({ channelId: channel.id, action: 'restart' }).then((r) => {
      const kind = r.outcome === 'done' ? (r.data?.restart === 'paused' ? 'paused' : 'done') : r.outcome === 'pending' ? (r.code === 'restart_resume_unknown' ? 'resumeUnknown' : 'pauseUnknown') : null;
      if (kind) setRestarted({ id: channel.id, kind });
    });
  };
  const holdOff = change.running || change.outcome === 'pending';
  // What happened to the code and what blocks one are notices (kit Bands), not paragraphs in the step.
  const codeOffBand = (
    <Band
      tone="warn"
      size="table" /* noDetails: a setting of the app holds the code back, nothing was refused */
      actions={
        <Button size="sm" variant="secondary" onPress={openSettings}>
          {t('chan.invite.openSettings')}
        </Button>
      }
    >
      {t('chan.ownerCode.needsPolicy')}
    </Band>
  );
  const cancelCode = (
    <Button
      size="sm"
      variant={paged ? 'ghost' : undefined}
      isDisabled={holdOff}
      onPress={() => {
        if (!channel) return;
        beginIssue(bot.uid, channel.id);
        const press = beginPress();
        ownersAtIssue.current = null;
        setCodeUsed(false);
        void change.run({ channelId: channel.id, action: 'cancelCode' }).then((r) => {
          if (r.outcome !== 'done' && r.outcome !== 'pending') settlePress(bot.uid, channel.id);
          if (r.outcome === 'not_sent') refuseFor(press)({ kind: 'cancel', code: r.code });
          if (r.outcome !== 'done') return;
          clearCode(bot.uid, channel.id);
          if (counts(press)) setCancelledAt(press.at);
        });
      }}
    >
      {t('chan.cancelCode')}
    </Button>
  );
  const codeNotes = (
    <>
      {!code && mayHaveChanged && holdOff && <Band size="table">{t('chan.code.mayHaveChanged')}</Band>}
      {!code && codeUsed && !mayHaveChanged && <Band size="table">{t('chan.code.used')}</Band>}
      {!code && codeOff && !paged && codeOffBand}
      {paged ? <QuietAct>{cancelCode}</QuietAct> : <div>{cancelCode}</div>}
      {cancelled !== null && <Band size="table">{t('chan.codeCancelled')}</Band>}
      <PressRefused refused={codeLine.refused} onHide={codeLine.hide} />
    </>
  );

  // The browser's pages. A token, a webhook or a bot in use elsewhere that the app refused is told beside the field, in words.
  const refused = change.outcome === 'failed' ? refusedAs(change.code, change.details) : null;
  const isPaused = refused === 'bot_paused';
  // What the words tell the person to do, as a button. A full list is the number of chat apps only while one is being connected.
  const refusedWay = refused === 'most' && adding && onAllSettings ? <Button size="sm" variant="secondary" onPress={onAllSettings}>{t('set.bot.open')}</Button>
    : refused === 'binding_changed' && !adding ? <Button size="sm" variant="secondary" icon="plus" onPress={() => onAddOther(effectiveKind)}>{t('chan.add')}</Button> : null;
  const refusedActions = isPaused ? resume.button : refusedWay;
  const refusedNote = refused && <>
    <OutcomeBanner kind="failed" title={g('refused.title')} body={g(`refused.${refused}`, { app: APP_NAME[effectiveKind] })} {...(refusedActions ? { actions: refusedActions } : {})} />
    {isPaused && resume.notices}
  </>;
  const refusedInPlace = paged && refused !== null && (adding || section === 'token');
  // The owner step stands only while the app can hear the code or is on its way there; a refused token or a pause comes first.
  const ownerStep = paged && section === 'setup' && channel !== undefined && waitsForOwner && !botPaused && (stopOf(channel) === 'owner' || channel.state === 'starting');
  const atHome = paged && channel !== undefined && (section === 'home' || (section === 'setup' && !ownerStep));
  const guideLast = guideAt === CONNECT[kind].length - 1;
  const guideNext = guideLast ? connectPress
    : guideAt === 0 ? <Button variant={went ? 'primary' : 'secondary'} onPress={() => goGuide(1)}>{g(`${kind}.make.next`)}</Button>
      : token === '' || mix.token !== '' ? <ReasonButton variant="primary" reason={mix.token !== '' ? g(`mix.${mix.token}`) : g('slack.token.need')}>{g('slack.token.next')}</ReasonButton>
        : <Button variant="primary" onPress={() => goGuide(guideAt + 1)}>{g('slack.token.next')}</Button>;
  const connectOptions = (
    <Disclosure
      title={t('chan.addFlow.options')}
      description={t(kind === 'telegram' ? 'chan.addFlow.optionsWhat.telegram' : 'chan.addFlow.optionsWhat')}
      isExpanded={optionsOpen || tooLong(label)}
      onExpandedChange={setOptionsOpen}
    >
      <TextField label={t('chan.label')} description={t('chan.name.help')} value={label} onChange={setLabel} isDisabled={locked} errorMessage={tooLong(label) ? t('chan.nameTooLong', { max: NAME_MAX }) : undefined} />
      {kind === 'telegram' && <Checkbox label={t('chan.webhook.create')} description={<ChatNames text={t('chan.webhook.createHelp', CHAT_SLOTS)} />} isSelected={removeHook} onChange={setRemoveHook} isDisabled={locked} />}
    </Disclosure>
  );
  const openPart = (p: NeedPart | 'people' | 'join') => {
    if (p === 'updates' || p === 'chats' || p === 'people') return toPlace(p);
    if (p === 'owner') setOpenStep('owner');
    // Its way back leads to the page it belongs to, wherever it was opened from.
    else setPlace(p === 'token' ? 'limits' : 'chats');
    setPlaced(true);
    setSection(p === 'owner' ? 'setup' : p);
  };
  // A phone's first sight is the menu alone, then one page at a time.
  const onMenu = atHome && phone && !placed;
  // A list sends each press at once: it has no Save, and the menu says which page still holds a change.
  const onList = !onMenu && (place === 'chats' || place === 'people');
  const placeEdited = (p: AppPlace) => [...Object.keys(draft.edits), ...draft.bad].some((n) => { const r = settingRow(n); return r !== undefined && placeOf(r) === p; }) || (p === 'chats' && draftDirty(chatDraft));
  // The last step once it has its owner, in this window: a group too, or not now. Not for an app that is in a group already.
  // No group is offered while the Bot could not answer there (BotView.shut).
  const offers = atHome && section === 'setup' && pairedNow && !waitsForOwner && !bot.shut && !channel.chatRows.some((c) => c.kind === 'group');
  const tokenBad = tokenSentUnder === null && channel?.state === 'auth_failed' && stopOf(channel) === 'token';
  const run = (on: boolean) => channel && void change.run({ channelId: channel.id, action: on ? 'enable' : 'disable' });
  const pagedFoot = !paged ? null
    : adding ? (step === 0 ? {} : { primary: guideNext })
      : section === 'token' ? { primary: replaceButton } : null;

  return (
    <RailDrawer sign="chat" overlayId="bots-chat-apps-drawer" resizeKey="bots-chat-apps"
      isOpen
      onOpenChange={(o) => !o && onClose()}
      {...(paged && (!adding || step === 1) ? { titleMark: <AppMark kind={effectiveKind} size={32} /> } : {})}
      title={adding ? (paged && step === 1 ? g('steps', { app: APP_NAME[kind] }) : t('chan.addTitle', { name: bot.name })) : t('chan.manageTitle', { name: channel.label })}
      // The browser's title carries the app's own mark already: under it stand its name and the bot's, in words.
      subtitle={paged ? (adding ? undefined : <AppUnder at={<>{APP_NAME[channel.kind]}{botAddress(channel) && <>{THEN}<AppHandle channel={channel} /></>}</>}
        state={<StatusPill dot tone={TONE[channel.state]}>{channel.state === 'running' ? pw('connected') : t(`chan.state.${channel.state}`)}</StatusPill>} />) : adding ? t('chan.addDesc') : <KindName kind={channel.kind} />}
      dirty={asksToClose || draftDirty(draft) || draftDirty(chatDraft) || token !== '' || appToken !== '' || (adding ? label !== '' : nameDirty)}
      {...(change.running ? {} : { guardParams: ['app'] })}
      discardText={asksToClose ? t('secret.closeAsk') : undefined}
      discardLabel={asksToClose ? t('secret.closeNow') : undefined}
      {...(paged && !adding ? { actions: <AppHeadActs channel={channel} name={channel.label} isOn={isOn} busy={holdOff} onRun={run} outcome={dialogOutcome(change)} onCheck={() => void change.readBack()}
        tooLong={(n) => (tooLong(n) ? t('chan.nameTooLong', { max: NAME_MAX }) : undefined)}
        onRename={(n) => change.run({ channelId: channel.id, action: 'rename', label: n }).then((r) => r.outcome === 'done')} /> } : {})}
      sections={paged && !adding && !ownerStep && !phone ? APP_PLACES.map((id) => ({
        id, icon: PLACE_ICON[id], label: pw(id), summary: placeSummary(id, channel), state: placeEdited(id) ? t('chan.edited') : undefined,
      } satisfies RailSection<ChatPart | AppPlace>)) : ([
        { id: 'setup', icon: 'apps', label: t('chan.rail.setup'), summary: adding ? t(`chan.kind.${kind}`) : t(`chan.state.${channel.state}`) },
        { id: 'people', icon: 'account', label: t('chan.rail.people'), isDisabled: adding,
          summary: adding ? t('chan.connectFirst') : t('chan.peopleShort', { count: channel.people }) },
        { id: 'chats', icon: 'message', label: t('chan.rail.chats'), isDisabled: adding,
          summary: adding ? t('chan.connectFirst') : t('chan.chatsShort', { count: channel.chats }),
          state: draftDirty(chatDraft) ? t('chan.edited') : undefined },
        { id: 'settings', icon: 'sliders', label: t('chan.rail.settings'), isDisabled: adding,
          summary: adding ? t('chan.connectFirst') : t(isOn ? 'set.on' : 'set.off'),
          state: !adding && (draftDirty(draft) || nameDirty) ? t('chan.edited') : undefined },
      ] satisfies RailSection<ChatPart | AppPlace>[]).filter((x) => paged || adding ? x.id === railPart(section) : true)}
      {...(paged && !adding && !atHome ? { onBack: () => setSection('home'), backLabel: h('back', { name: ownerStep ? channel.label : pw(place) }) }
        : atHome && phone && placed ? { onBack: () => { if (offers) setSection('home'); setPlaced(false); }, backLabel: h('back', { name: channel?.label ?? '' }) }
        : paged && adding && step === 1 && !locked ? { onBack: () => (guideAt > 0 ? goGuide(guideAt - 1) : setStep(0)), backLabel: g('stepBack') } : {})}
      active={paged && !adding && !ownerStep && !phone ? place : railPart(section)}
      onSelect={(id: ChatPart | AppPlace) => (paged && isPlace(id) ? toPlace(id) : setSection(id as ChatPart))}
      railLabel={paged ? pw('menu') : t('chan.rail')}
      {...(pagedFoot ? pagedFoot : adding
        ? // Each screen's press is in its open step's foot; on a phone the drawer's sticky foot mirrors it, with why Connect is off.
          { primaryOnPhone: step === 0 ? nextPress : connectPress, reason: step === 0 ? undefined : (connectReason ?? undefined) }
        : (section === 'settings' || (atHome && !onList)) && (settingsFoot.primary || settingsFoot.secondary || settingsFoot.reason || settingsFoot.outcome)
          ? { primary: settingsFoot.primary, secondary: settingsFoot.secondary, reason: settingsFoot.reason, outcome: settingsFoot.outcome, cancel: false }
          : {})}
    >
      <div className={s.settingsBody}>
        {change.outcome === 'pending' && <OutcomeBanner kind="pending" title={t('chan.maybe')} body={t('chan.maybeBody')} attempt={heldAttempt(change)} onCheck={() => change.readBack()} onDismiss={() => change.dismiss()} />}
        {!refusedInPlace && <ChangeFailed change={change} adding={adding} actions={refusedWay} />}
        {/* Above every section, so the words are read before either control that turns the app on here (this button, the
            switch in Settings). The browser's first sight says it in its own line. */}
        {channel && elsewhere && !atHome && (
          <Band
            tone="warn"
            size="table" /* noDetails: the app belongs to the computer this one was copied from, nothing was refused */
            actions={
              <Button size="sm" variant="secondary" busy={change.running} isDisabled={change.outcome === 'pending'} onPress={() => void change.run({ channelId: channel.id, action: 'enable' })}>
                {t('setup.elsewhere.go')}
              </Button>
            }
          >
            {t('setup.elsewhere')}
          </Band>
        )}
        {offers && (
          <>
            <OwnerPaired channel={channel} />
            <GroupOffer channel={channel} name={bot.name} onAdd={() => openPart('join')} onLater={() => setSection('home')} />
          </>
        )}
        {atHome && channel && !offers && (
          <>
            {onMenu && pairedNow && !waitsForOwner && <OwnerPaired channel={channel} />}
            <AppStands channel={channel} allPaused={allPaused} tokenSent={tokenSentUnder !== null} busy={holdOff} onUpdates={!onMenu && place === 'updates'} onChats={!onMenu && place === 'chats'}
              onPart={openPart} onWebhook={() => setWebhookAsk(true)} onRun={run} />
            {onMenu ? <PlaceMenu channel={channel} edited={placeEdited} onOpen={toPlace} />
              : place === 'chats' ? (
                <>
                  <ChatsSection bot={bot} channel={channel} change={change} draft={chatDraft} onDraft={setChatDraft} onHome={() => toPlace('updates')} onSettings={openSettings}
                    page={{ news: pairedNow && !waitsForOwner ? <OwnerPaired channel={channel} /> : undefined, onReads: () => openPart('reads'),
                      add: { id: 'chats-add', label: g(`add.${channel.kind}`), icon: 'plus', onPress: () => openPart('join'), ...(waitsForOwner ? { disabledReason: g('add.owner') } : {}) } }} />
                  <SetRows label={g('row.reads')}><SetRow id="reads" inside label={g('row.reads')} value={g(`row.reads.${readsOf(channel)}`)} onPress={() => openPart('reads')} /></SetRows>
                </>
              ) : place === 'people' ? <PeopleSection channel={channel} change={change} botUid={bot.uid} onSettings={openSettings} onSetup={() => openSetupOn('owner')} codeLine={codeLine} />
              : <AppPage key={place} channel={channel} place={place} draft={draft} onDraft={settingsFoot.onDraft} busy={holdOff}
                  tokenBad={tokenBad} news={pairedNow && !waitsForOwner ? <OwnerPaired channel={channel} /> : undefined} onPart={openPart} onDisconnect={() => setRemoving(true)} />}
          </>
        )}
        {paged && adding && step === 0 && (
          <PickApp
            onPick={(k) => {
              setKind(k);
              setGuideAt(0);
              setWent(false);
              setStep(1);
            }}
          />
        )}
        {paged && adding && step === 1 && (
          <ConnectGuide
            kind={kind}
            at={guideAt}
            onAt={goGuide}
            went={went}
            onWent={() => setWent(true)}
            botName={bot.name}
            setup={setupQ.setup}
            field={CONNECT[kind][guideAt] === 'appToken' ? appField : botField}
            options={connectOptions}
            notice={
              <>
                {refusedNote}
                {/* One of this kind is connected already: what a second one is for. */}
                {twin && <RowNote>{x('second', { app: t(`chan.kind.${kind}`), name: twin.label || t(`chan.kind.${kind}`) })}</RowNote>}
                {setupQ.setup && !setupQ.setup.available && (
                  <Band size="table">
                    <ChatNames text={t('chan.setup.unavailable', { app: CHAT_SLOTS[kind] })} />
                  </Band>
                )}
              </>
            }
          />
        )}
        {ownerStep && channel && <OwnerGuide channel={channel} name={bot.name} code={code?.code ?? null} onWipe={() => clearCode(bot.uid, channel.id)} onGet={getOwnerCode} busy={holdOff} off={codeOff ? codeOffBand : undefined} notes={codeNotes} />}
        {section === 'join' && channel && <JoinGuide channel={channel} bot={bot} onSettings={openSettings} onReads={() => openPart('reads')} onPeople={() => toPlace('people')} onDone={() => toPlace('chats')}
          ask={(chat, close) => (chat.state === 'approved' ? <FeedAsk bot={bot} channel={channel} chat={chat} change={change} onClose={close} /> : <ApproveGroup bot={bot} channel={channel} chat={chat} change={change} onClose={close} />)} />}
        {section === 'reads' && channel && (
          <ReadsGuide
            channel={channel}
            name={bot.name}
            onCheck={canRestart && change.outcome !== 'pending' ? restart : undefined}
            checking={change.running}
            checked={restarted?.id === channel.id ? restarted.kind : null}
            onResume={() => run(true)}
            onToken={() => setSection('token')}
            onSettings={openSettings}
          />
        )}
        {section === 'token' && channel && (
          <section className={s.settingsSection} aria-label={g(needsApp ? 'token.title2' : 'token.title')}>
            <Say>{g(needsApp ? 'token.title2' : 'token.title')}</Say>
            <p>{withBotFather(g(`token.${channel.kind}`))}</p>
            {refusedNote}
            {tokenFields}
          </section>
        )}
        {section === 'setup' && adding && !paged && (
          <section ref={addTrack} className={s.settingsSection} aria-label={t('chan.rail.setup')}>
            <Track label={t('chan.addFlow.steps')} open={step === 0 ? 'kind' : 'connect'} onOpen={(id) => !locked && setStep(id === 'kind' ? 0 : 1)}>
              <TrackStep id="kind" state={step === 0 ? 'now' : 'done'} name={t('chan.addFlow.step.kind')} result={<ChatNames text={CHAT_SLOTS[kind]} />} foot={{ primary: nextPress }}>
                {/* A create whose answer is unknown keeps its app: the step cannot be opened again. */}
                {step === 0 || !locked ? (
                  <ChoiceCards
                    label={t('chan.kind')}
                    value={kind}
                    onChange={setKind}
                    options={CHANNEL_KINDS.map((k) => ({ value: k, name: t(`chan.kind.${k}`), line: t(`chan.kind.${k}.help`), icon: k }))}
                  />
                ) : null}
              </TrackStep>
              <TrackStep id="connect" state={step === 0 ? 'later' : 'now'} name={t('chan.addFlow.step.connect')} why={t('chan.addFlow.why')} foot={{ say: t('chan.addFlow.say'), primary: connectPress }}>
                {/* One of this kind is connected already: what a second one is for. */}
                {twin && <RowNote>{x('second', { app: t(`chan.kind.${kind}`), name: twin.label || t(`chan.kind.${kind}`) })}</RowNote>}
                {setupQ.setup && !setupQ.setup.available && (
                  <Band size="table">
                    <ChatNames text={t('chan.setup.unavailable', { app: CHAT_SLOTS[kind] })} />
                  </Band>
                )}
                <StepList
                  label={t('chan.setup.title', { app: t(`chan.kind.${kind}`) })}
                  groups={[
                    { where: t('flow.group.where.app'), items: inApp },
                    { where: t('flow.group.where.here'), items: [{ id: 'paste', text: t('chan.addFlow.pasteRow') }] },
                  ].filter((g) => g.items.length > 0)}
                />
                {tokenFields}
                {/* The optional parts of a connect sit in a fold; a refused name keeps it open so its error stays in view. */}
                <Disclosure
                  title={t('chan.addFlow.options')}
                  description={t(kind === 'telegram' ? 'chan.addFlow.optionsWhat.telegram' : 'chan.addFlow.optionsWhat')}
                  isExpanded={optionsOpen || tooLong(label)}
                  onExpandedChange={setOptionsOpen}
                >
                  <TextField label={t('chan.label')} description={t('chan.name.help')} value={label} onChange={setLabel} isDisabled={locked} errorMessage={tooLong(label) ? t('chan.nameTooLong', { max: NAME_MAX }) : undefined} />
                  {kind === 'telegram' && <Checkbox label={t('chan.webhook.create')} description={<ChatNames text={t('chan.webhook.createHelp', CHAT_SLOTS)} />} isSelected={removeHook} onChange={setRemoveHook} isDisabled={locked} />}
                </Disclosure>
              </TrackStep>
              <TrackStep id="owner" state="later" name={t('chan.addFlow.step.owner')} />
            </Track>
          </section>
        )}

        {section === 'setup' && channel && !paged && (
          <section className={s.settingsSection} aria-label={t('chan.rail.setup')}>
            {pairedNow && !waitsForOwner && <OwnerPaired channel={channel} />}
            <SetupTrack
              channel={channel}
              open={openStep}
              onOpen={setOpenStep}
              webhookPrimary={
                <Button variant="primary" isDisabled={change.running || change.outcome === 'pending'} onPress={() => setWebhookAsk(true)}>
                  {t('chan.webhook.go')}
                </Button>
              }
              token={tokenFields}
              tokenPrimary={replaceButton}
              chatsButton={
                <Button variant="secondary" onPress={() => setSection('chats')}>
                  {t('setup.openChats')}
                </Button>
              }
              settingsButton={
                <Button size="sm" variant="ghost" onPress={() => setSection('settings')}>
                  {t('setup.openSettings')}
                </Button>
              }
              restartButton={
                <>
                  {/* A paused app keeps Open Settings (canRestart). */}
                  {canRestart ? (
                    <Button size="sm" busy={change.running} isDisabled={change.outcome === 'pending'} onPress={restart}>
                      {t('setup.privacy.restartGo')}
                    </Button>
                  ) : (
                    <Button size="sm" variant="ghost" onPress={() => setSection('settings')}>
                      {t('setup.openSettings')}
                    </Button>
                  )}
                  {/* Mounted whatever the app's state, so its words are heard when they come (kit StatusLine). */}
                  <StatusLine>{restarted?.id === channel.id ? t(`setup.privacy.restarted.${restarted.kind}`) : null}</StatusLine>
                </>
              }
              owner={
          <div className={s.ownerCode}>
            {/* The code, once issued, sits under the steps' first row (its SecretField); until then that row's control makes one. */}
            <OwnerSteps
              channel={channel}
              code={code ? <IssuedCodeField issued={code} label={t('chan.codeTitle')} note={t('chan.codeNote')} onWipe={() => clearCode(bot.uid, channel.id)} pair={{ uid: bot.uid, channel }} /> : undefined}
              get={
                <Button
                  size="sm"
                  isDisabled={holdOff || codeOff}
                  onPress={getOwnerCode}
                >
                  {t('chan.ownerCode')}
                </Button>
              }
            />
            {codeNotes}
          </div>
              }
            />
            {/* The token is upkeep: a reveal row (the kit moves focus into the editor and back to Replace). A refused token is
                the track's open step instead, with the same fields. */}
            {channel.state !== 'auth_failed' && (
              <SettingGroup label={t('setup.token.row')}>
                <SettingRow
                  label={t('setup.token.row')}
                  help={t('setup.token.help')}
                  reveal={{
                    label: t('setup.token.replace'),
                    editor: tokenFields,
                    saveLabel: t('chan.replaceGo'),
                    canSave: !replaceOff,
                    // The editor stays open (its fields emptied at the send) unless the token was replaced.
                    onSave: () => send('credentials', channel.id).then((done) => (done ? undefined : Promise.reject(new Error('token not replaced')))),
                    onCancel: () => {
                      setToken('');
                      setAppToken('');
                    },
                  }}
                />
              </SettingGroup>
            )}
          </section>
        )}

        {section === 'people' && channel && <PeopleSection channel={channel} change={change} botUid={bot.uid} onSettings={openSettings} onSetup={() => openSetupOn('owner')} codeLine={codeLine} />}

        {section === 'chats' && channel && <ChatsSection bot={bot} channel={channel} change={change} draft={chatDraft} onDraft={setChatDraft} onSetup={() => openSetupOn('privacy')} onSettings={openSettings} onHome={paged ? () => toPlace('updates') : openSettings} />}

        {section === 'settings' && channel && (
          <section className={s.settingsSection} aria-label={t('chan.rail.settings')}>
            {/* The same section as Main settings under it: one look for the tab's groups. */}
            <AnatomySection id="bot-chat-app" title={t('chan.set.app')} state={{ kind: 'ready' }}>
              <SettingGroup variant="field" label={t('chan.set.app')}>
                <SettingRow
                  data-chat-field=""
                  label={t('chan.name.label')}
                  help={t('chan.name.help')}
                >
                  {(ids) => (
                    <TextField aria-labelledby={ids.nameId} aria-describedby={ids.helpId} value={name} placeholder={channel.label} onChange={setName} isDisabled={change.running || change.outcome === 'pending'} errorMessage={tooLong(name.trim()) ? t('chan.nameTooLong', { max: NAME_MAX }) : undefined} />
                  )}
                </SettingRow>
                <SettingSwitch
                  label={t('chan.enabled', { name: channel.label })}
                  help={t('chan.enabled.help')}
                  isSelected={isOn}
                  isDisabled={change.running || change.outcome === 'pending'}
                  onChange={(v) => void change.run({ channelId: channel.id, action: v ? 'enable' : 'disable' })}
                />
              </SettingGroup>
            </AnatomySection>
            <ChannelSettingsSection channel={channel} change={change} draft={draft} onDraft={settingsFoot.onDraft} />
            <SettingGroup tone="danger" label={t('chan.set.remove')}>
              <SettingRow
                label={t('chan.set.remove')}
                help={t('chan.removeBody')}
                tone="danger"
                actions={
                  <Button tone="danger" onPress={() => setRemoving(true)}>
                    {t('chan.remove')}
                  </Button>
                }
              />
            </SettingGroup>
          </section>
        )}
      </div>
      <ConfirmDialog sign="plug"
        overlayId="bots-chat-apps-webhook"
        isOpen={webhookAsk && channel?.kind === 'telegram' && setupNext === 'webhook'}
        onOpenChange={setWebhookAsk}
        title={t('chan.webhook.confirmTitle')}
        body={<ChatNames text={t('chan.webhook.confirmBody', CHAT_SLOTS)} />}
        confirmLabel={t('chan.webhook.go')}
        busy={change.running}
        outcome={dialogOutcome(change)}
        onCheck={() => change.readBack()}
        onConfirm={() => channel && void change.run({ channelId: channel.id, action: 'webhookRemove' }).then((r) => r.outcome === 'done' && setWebhookAsk(false))}
      />
      <ConfirmDialog sign="chat"
        overlayId="bots-chat-apps-remove"
        isOpen={removing && !!channel && (section === 'settings' || atHome)}
        onOpenChange={setRemoving}
        title={t('chan.removeTitle', { name: channel?.label ?? '' })}
        body={t('chan.removeBody')}
        confirmLabel={t('chan.remove')}
        tone="danger"
        busy={change.running}
        outcome={dialogOutcome(change)}
        onCheck={() => change.readBack()}
        onConfirm={() => channel && void send('remove', channel.id)}
      />
    </RailDrawer>
  );
}
