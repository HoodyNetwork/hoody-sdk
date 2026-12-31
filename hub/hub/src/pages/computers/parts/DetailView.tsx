// The detail of one computer: header (name, state, server, project, realms, when it was created; primary action),
// then the tabs Overview, Connect, Permissions, Ports & addresses, Desktop, Network, Run, Programs, Snapshots and Storage. The tab is kept in the URL
// (an old ?tab=advanced opens Ports & addresses).
import { ComputerWindows, useWindowRequest } from './DetailView.windows';
import { AddressText, Band, CopyButton, CopyId, TextButton, type PrimaryAction, useComputerStateWord,useMedia, useRestartGoesOn, usePageShown, Button, DetailPage, SignText, Tag, Link, LinkButton, OutcomeBanner, Row, StateBody, StatusPill, Tooltip, When, usePageArrangement, usePageLink, useSearchParam, useShutCheck, useStrings, type MenuEntry, useContainerNarrow } from '@kit';
import { MachineMark } from './MachineMark';
import { LIFECYCLE, lookAgain, computerShownState, knownVersion, useNewVersion, computerStanding, computerColor, hostEnv, routingNode, useCore } from '@core';
import { placeLine } from '@kit/pure';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type Caps, access, allowedOps, allows, bucket, canForceStop, createdOf, hasSshKey, selOf, sshHost, serverLabel, withoutKit } from '../logic';
import strings from '../strings.en.json';
import type { Computer, Project, Realm } from '../types';
import { programUrl } from '../urls';
import { subjectOf, targetOf, useAccessLock, useUsage } from '../data';
import { Connect } from './Connect';
import { Desktop } from './Desktop';
import { Network } from './Network';
import networkStrings from './Network.strings.en.json';
import { Overview } from './Overview';
import { Permissions } from './Permissions';
import { Ports, type PortsOverlay } from './Ports';
import { Programs } from './Programs';
import type { useProgramOps } from './programOps';
import { Run } from './Run';
import { SnapshotsTab } from '../snapshots';
import { SharesSection, StorageTab, sharesUiOn } from '../../files/links';
import { ColourButton, Flag, RealmChips, ServerLabel, StatePill } from './Bits';
import { useElsewhere } from './elsewhere';
import type { ComputerAction } from './menu';
import { computerMenu } from './menu';
import { useComputerCopies } from './copies';
import { useOut } from './useOut';
import { isOut, triedOp, type OpState } from './ops';
import { Held } from './Held';
import { myLevel } from './projectPerms.logic';
import { HeadItem, HeadLine } from './HeadLine';
import { useKeyName } from './ssh/KeyNow';
import { Opened, OpenedThings } from './wall/Opened';
import { Uptime } from './wall/Uptime';
import { AccessPlace, useAskAccess } from './inside/access';
import { placeOf } from './inside/places';
import { OverviewPlace } from './inside/overview';
import { useVersionEntry, VersionBand } from './inside/overview/Version';
import { useWaysOut } from './inside/overview/waysOut';
import { ProgramsPlace } from './inside/programs';
import { SettingsPlace } from './inside/settings';
import { StoragePlace } from './inside/storage';
import { useRestartOff } from './restarting';
import { RoomBand, RoomFact, useRoomLeads } from './room/Room';
import { serverShown } from './serverShown';
import { ServerHover } from '@kit/thing';
import { useServerOf } from './useServerOf';
import wall from './wall/wall.module.css';
import { DefaultBadge, useDefaultMenu } from './DefaultSwitch';
import { TabColumn } from './TabA';

/** The control nearest to `el` that stays when it goes: the first one in the closest box that holds another. */
function neighbour(el: Element): HTMLElement | undefined {
  for (let box = el.parentElement; box; box = box.parentElement) {
    const near = [...box.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]')].find((x) => x !== el);
    if (near) return near;
  }
  return undefined;
}

/** Keep the selected computer and its available actions above the active tab. */
export function DetailView({
  c,
  projects,
  realms,
  caps,
  current,
  op,
  usageOn,
  onUsageOn,
  onAction,
  onOverlay,
  onCheck,
  onDismiss,
  onForget,
  programOps,
}: {
  c: Computer;
  projects: Project[] | undefined;
  realms: Realm[] | undefined;
  caps: Caps;
  current: boolean;
  op: OpState | undefined;
  usageOn: boolean;
  onUsageOn: (on: boolean) => void;
  onAction: (c: Computer, a: ComputerAction) => void;
  onOverlay: (o: PortsOverlay, extra?: { port?: number; alias?: string }) => void;
  onCheck: () => void;
  onDismiss: () => void;
  /** Closes a definite refusal's banner (failed, not sent): local only, never core's warned Dismiss. */
  onForget: () => void;
  programOps: ReturnType<typeof useProgramOps>;
}) {
  const t = useStrings(strings);
  const tn = useStrings(networkStrings);
  // The theme's arrangement of the computer's detail (computers/item, nest `detail`): which tabs, in which order.
  const detailArr = usePageArrangement('computers').screen('computers', 'item')?.nested.detail;
  const phone = useMedia('(width < 768px)');
  // The browser's phone head has room for the menu and one button: whatever else there is stands in the menu.
  const narrow = useContainerNarrow(600) || (hostEnv().browserPage === true && phone);
  const out = useOut();
  // What the padlock says: a newer read of the computer's access, or changed rules on their way, wins over its list row.
  const lock = useAccessLock(c);
  const address = useSearchParam('win');
  const [tab, setTab] = useSearchParam('tab');
  useEffect(() => {
    if (tab === 'advanced') setTab('ports', { replace: true });
  }, [tab, setTab]);
  const b = bucket(c.status);
  const noKit = withoutKit(c);
  const filesLink = usePageLink('files');
  const stateWord = useComputerStateWord();
  const ops = allowedOps(c, caps);
  const primary = b === 'stopped' ? ops.find((o) => o === 'start') : b === 'paused' ? ops.find((o) => o === 'resume') : b === 'failed' ? ops.find((o) => o === 'restart') : undefined;
  // A start, stop or restart out or held (ops.ts run sends nothing then): every lifecycle control is off, with why,
  // the tabs' Start actions (Overview, Desktop, Run, Storage) included.
  const opOut = isOut(op);
  // The version read also supplies the meters if Show usage is pressed while that sample is fresh.
  const { refetch } = useUsage(c.id, false);
  // While a high CPU is about to be read again by itself (Overview), that read brings the version too. After a restart, or
  // when nothing is known yet, the version is asked at once.
  const rereads = useRef(false);
  const readStats = useCallback(async () => (rereads.current && knownVersion(c.id)?.at ? undefined : refetch()), [c.id, refetch]);
  const shownPage = usePageShown();
  const version = useNewVersion(c.id, shownPage && computerStanding(c) === 'running' && !opOut, readStats, computerStanding(c) !== 'running');
  // Down for a restart that was pressed here: the list may call it stopped for that long, and nothing on it opens.
  const goesOn = useRestartGoesOn(c.id);
  const off = useRestartOff(c.id);
  const down = off ? t(`op.busy.${off}`) : undefined;
  const roomLeads = useRoomLeads(c);
  const canStart = (primary === 'start' || primary === 'resume') && !opOut && !down;
  const lifecycleOff = opOut ? t('menu.lifecycleWait') : undefined;
  // A phone keeps Switch in the menu. The terminal is also reachable from every tool tab.
  const defaults = useDefaultMenu(projects, onAction)(c);
  // A new version that waits: a band under the head on every tab, and the menu's first row in the browser, which asks the same.
  const [asked, setAsked] = useState(0);
  const news = useVersionEntry(c, version, () => setAsked((n) => n + 1));
  // Access asks the Agent from the head: a button, on a phone a row of the menu (one "..." there, never one in another).
  const ask = useAskAccess(c, hostEnv().browserPage === true && placeOf(tab) === 'access');
  // The browser has Logs and Schedules of this computer always (the terminal has them on its Overview).
  const ways = useWaysOut(c, current);
  const elsewhere = useElsewhere(c);
  // The access rules keep this Hub out: a terminal would open on the proxy's bare refusal. The tabs say why.
  const subject = subjectOf(c), shut = useShutCheck(b === 'running' && !noKit && subject.server ? targetOf(subject) : null);
  const copiesOf = useComputerCopies(caps, onAction);
  const own1st = computerMenu(c, caps, current, t, onAction, { terminal: narrow && b === 'running' && !shut, ...(down ? { down } : {}), logs: out.has.logs && ways.length === 0, ...(lifecycleOff ? { lifecycleOff } : {}), defaults, elsewhere, copies: copiesOf(c) }).filter((e) => e === '-' || (narrow || (e.id !== 'openTerminal' && e.id !== 'makeCurrent')));
  // The colour opens its dialog from the Colour row in Where it runs and, where it may be changed, from here: in a browser from the
  // menu (the mark opens that with the name), in a terminal from the mark.
  const web = hostEnv().browserPage === true;
  const colour = computerColor(c);
  const onColour = colour && allows(caps, 'colour') ? () => onOverlay('colour') : undefined;
  if (web && onColour) own1st.splice(own1st.findIndex((e) => e !== '-' && e.id === 'rename') + 1 || own1st.indexOf('-') + 1, 0, { id: 'colour', label: t('colour.label'), icon: 'computer', opens: true, onAction: onColour });
  const cut = own1st.indexOf('-') + 1;
  const items: MenuEntry[] = [...(hostEnv().browserPage === true && news ? [news, '-' as const] : []), ...(ask && phone ? [{ id: 'ask-access', label: ask.label, icon: 'agent' as const, opens: true, onAction: ask.open }, '-' as const] : []), ...own1st.slice(0, cut), ...(ways.length ? [...ways, '-' as const] : []), ...own1st.slice(cut)];

  const project = projects?.find((p) => p.id === c.project_id);
  const projectName = project?.name;
  // The project is the signed-in account's own: its owner is known and is this account. Shared with this account, not
  // in the list yet, or no owner named: not own (the Desktop's frame then never reads this device's clipboard).
  const uid = useCore().account;
  const own = project ? myLevel(project, null, uid) === 'owner' : false;
  // Only commands whose first step is a window. Start, Resume and external links are press-only.
  useWindowRequest('computer-', projects === undefined && (address[0] === 'computer-delete' || address[0] === 'computer-makeDefault'), (request) => {
    if (request === 'colour') return onColour?.();
    if (!['rename', 'ssh', 'realms', 'copy', 'makeDefault', 'stop', 'restart', 'delete'].includes(request)) return;
    const entry = items.find((item) => item !== '-' && item.id === request);
    if (entry && entry !== '-' && !entry.isDisabled) entry.onAction();
    // `computer-agent` is the page's own window (view.tsx), not one of this computer's commands.
  }, address[0] === 'computer-agent' ? [undefined, address[1]] : address);
  const mark = <MachineMark item={c} />;
  // The title line: the colour mark before the name (in a terminal it opens the colour dialog when the colour may change), then
  // the state pill.
  const leading = colour && onColour && !web ? <ColourButton c={c} colour={colour} onPress={onColour}>{mark}</ColourButton> : mark;
  const busyOp = goesOn && goesOn !== 'back' ? goesOn : op?.kind === 'busy' ? op.op : null;
  const busyWord = busyOp && t(op?.late ? `op.late.${busyOp}` : `op.busy.${busyOp}`);
  const state = busyWord ? <StatusPill tone="info" dot>{busyWord}</StatusPill> : <StatePill computer={c} />;
  // Current follows the top bar. Default belongs to the owner of the computer.
  const currentTag = current ? <Tag tip={t('current.help')}>{t('current.label')}</Tag> : null;
  const defaultTag = defaults.badge ? <DefaultBadge explain /> : null;
  // The server's own name and its panel's link, by the row's server id (parts/serverShown.ts).
  const sv = serverShown(c, useServerOf(c));
  const node = routingNode(c);
  // The server is one fact: its friendly name, and under it its place with the flag and its technical name, which is what
  // the row copies. Nothing is said twice: no place that the name already holds, no technical name that is the name.
  const at = serverLabel(c);
  const friendly = sv.name.split(' · ').filter((x) => x !== at.place).join(' · ') || at.place || node || '';
  const place = friendly === at.place ? '' : at.place;
  const facts = {
    mark,
    status: state,
    rows: [
      ...(friendly ? [{
        label: t('fact.server'),
        value: friendly,
        ...(place ? { note: place, noteMark: <Flag cc={at.cc} place={placeLine(c.server ?? {}, place)} /> } : {}),
        ...(node && node !== friendly ? { code: node } : {}),
        ...(node ? { copy: t('copy.what', { what: t('head.serverName') }) } : {}),
      }] : []),
      { label: t('head.computerId'), value: c.id, mono: true, copy: t('copy.what', { what: t('head.computerId') }) },
    ],
  };
  const ids = c.realm_ids ?? [];
  // When it was created, last on the line: "Created 5 minutes ago", kept current by the kit (only that part re-renders),
  // the full date on hover and for a screen reader ("Created Dec 21, 2026, 5:40 PM", also shown while the date is too
  // far ahead of this device's clock for relative words). Left out, with its place on the line, only when the row has
  // no readable date (logic.ts createdOf).
  const created = createdOf(c);
  const createdItem = created ? (
    <HeadItem>
      <When at={created} live="past" label={(when) => t('head.created', { when })} dateLabel={(date) => t('head.createdOn', { date })} />
    </HeadItem>
  ) : null;
  const host = web ? sshHost(c) : '';
  const keyWord = useKeyName(c);
  const hasKey = hasSshKey(c);
  const mayKey = allows(caps, 'sshKey');
  // The address to read and copy, and beside it the key that opens it. The press opens the window with the command, the
  // key and changing it (Drawers.tsx SshDrawer). On a phone the key takes the line below; elsewhere the address stands last,
  // because its words are the first to go where there is little room (wall.module.css .line).
  const sshAddress = host ? (
    <HeadItem address>
      <SignText sign={{ pixel: 'terminal' }}>{t('ssh.head.title')}</SignText>
      <AddressText url={host} />
      <CopyButton text={host} label={t('copy.what', { what: t('ov.sshAddress') })} />
    </HeadItem>
  ) : null;
  // Nothing at all without an address: the terminal's line counts an empty part as its first and starts with a dot.
  const connection = !host ? null : (
    <>
      {phone ? sshAddress : null}
      {host && !c.server_expired ? (
        <HeadItem>
          <span data-key-words={hasKey ? 'name' : 'none'}>{hasKey ? t('ssh.head.key', { key: keyWord }) : t('ssh.none')}</span>
          {hasKey || mayKey ? (
            <TextButton aria-haspopup="dialog" aria-label={t(!mayKey ? 'ssh.head.showName' : hasKey ? 'ssh.head.changeName' : 'ssh.head.addName', { name: c.name })} onPress={() => onAction(c, 'ssh')}>
              {t(!mayKey ? 'ssh.head.show' : hasKey ? 'ssh.head.change' : 'ssh.key.set')}
            </TextButton>
          ) : null}
        </HeadItem>
      ) : null}
      {phone ? null : sshAddress}
    </>
  );
  const meta = narrow ? (
    <HeadLine>
      {web ? null : <HeadItem><CopyId kind="computerId" id={c.id} /></HeadItem>}
      {connection}
      {currentTag ? <HeadItem>{currentTag}</HeadItem> : null}
      {defaultTag ? <HeadItem>{defaultTag}</HeadItem> : null}
      {web ? null : createdItem}
    </HeadLine>
  ) : (
    <HeadLine>
      {web ? null : <HeadItem><CopyId kind="computerId" id={c.id} /></HeadItem>}
      {connection}
      {sv.href ? (
        <HeadItem>
          <ServerHover computer={c.id}>
            <Link variant="nav" href={sv.href}>
              {sv.name ? <ServerLabel computer={c} name={sv.name} card="around" /> : t('fact.server')}
            </Link>
          </ServerHover>
        </HeadItem>
      ) : null}
      {projectName ? <HeadItem><SignText sign={{ pixel: 'projects' }}>{projectName}</SignText></HeadItem> : null}
      {ids.length ? (
        <HeadItem>
          <RealmChips ids={ids} realms={realms} max={2} {...(allows(caps, 'realms') ? { open: { name: c.name, onPress: () => onOverlay('realms') } } : {})} />
        </HeadItem>
      ) : null}
      {/* When it was made stands under Details, so this stays one line. */}
      {web ? null : createdItem}
    </HeadLine>
  );

  const main: PrimaryAction | undefined = c.server_expired ? undefined : primary ? {
    label: t(`menu.${primary}`),
    icon: primary === 'restart' ? 'reload' : 'play',
    busy: op?.kind === 'busy',
    isDisabled: op?.kind === 'pending' || !!down,
    disabledReason: down ?? t('menu.lifecycleWait'),
    onPress: () => onAction(c, primary),
  // Made without the Hoody Kit it never has a terminal here: no button for it in the browser.
  } : b === 'running' && !shut && (web ? !noKit : !narrow) ? {
    label: t('menu.openTerminal'),
    icon: 'terminal',
    isDisabled: !!down || !programUrl(c, 'terminal'),
    disabledReason: down ?? t('menu.noTerminal'),
    onPress: () => onAction(c, 'openTerminal'),
  } : undefined;

  // A Stop or Restart that failed, takes too long or was never answered: the way out the API itself names.
  const force = canForceStop(c, caps, triedOp(op)) ? <Button size="sm" onPress={() => onAction(c, 'force-stop')}>{t('menu.force-stop')}</Button> : undefined;
  const banner =
    op?.kind === 'busy' && op.late ? (
      <Band size="table" actions={<>{force}<Button size="sm" onPress={() => void lookAgain(c.id, LIFECYCLE)}>{t('held.check')}</Button></>}>{t('op.late.body', { name: c.name })}</Band>
    ) : op?.kind === 'pending' ? (
      <Held kind="lifecycle" name={c.name} dismissOnly={op.op === 'restart'} elsewhere={op.elsewhere} onCheck={onCheck} onDismiss={onDismiss} more={force} />
    ) : op?.kind === 'failed' || op?.kind === 'not_sent' ? (
      <OutcomeBanner kind={op.kind} title={t('op.failedTitle', { name: c.name })} error={{ outcome: op.kind, ...(op.code ? { code: op.code } : {}), ...op.facts }} attempt={op} onDismiss={onForget} {...(force ? { actions: force } : {})} />
    ) : undefined;

  // The browser draws the Hub's page head over it; the terminal has the kit's own page. Both take the same description.
  const Page = web ? Opened : DetailPage;
  const detail = (
    <Page
      header={{
        size: narrow ? 'md' : 'sm',
        // The name says on hover, keyboard focus and a tap which server it runs on, by the server's own name, and its id.
        title: c.name,
        titleFacts: facts,
        breadcrumbs: [
          { label: t('title'), href: '/computers' },
          { label: c.name },
        ],
        leading,
        meta: web ? <><span className={wall.stands}>{busyOp ? state : <Uptime c={c} version={version.fact}>{state}</Uptime>}{currentTag}{defaultTag}</span><CopyId kind="computerId" id={c.id} /><RoomFact c={c} /></> : narrow ? state : <Row wrap>{state}{currentTag}{defaultTag}<RoomFact c={c} /></Row>,
        // In the browser the server, project and realms stand once, under Where it runs.
        subtitle: web ? connection : meta,
        // On the Overview in the browser the dark screen has Start, Resume or Restart: never the same button twice.
        ...(main && !(web && primary && (!tab || tab === 'overview' || tab === 'run')) ? { primary: main, primaryQuiet: roomLeads || (!primary && !!tab && tab !== 'overview') } : {}),
        actions: (
          <>
            {c.server_expired ? (
              // Expired: no lifecycle call works (409 COMPUTER_EXPIRED), so the one way forward is the server it ran on.
              sv.href ? (
                <LinkButton literal href={sv.href} iconEnd="arrow-right">
                  {t('head.toServer', { server: sv.name || t('fact.server') })}
                </LinkButton>
              ) : null
            ) : null}
            {ask && !phone ? <Button icon="agent" onPress={ask.open}>{ask.label}</Button> : null}
            {current || narrow ? null : elsewhere ? <Button isDisabled disabledReason={t('goto.elsewhere', { name: c.name })}>{t('menu.makeCurrent.short')}</Button> : (
              <Tooltip content={t('menu.makeCurrent.tip')}>
                {/* The button goes once this computer is the current one: the focus moves to the control beside it first (the
                    terminal's focus scope does that by itself). */}
                <Button onPress={(e) => { if (hostEnv().browserPage === true) neighbour(e.target)?.focus(); onAction(c, 'makeCurrent'); }}>{t('menu.makeCurrent.short')}</Button>
              </Tooltip>
            )}
          </>
        ),
      }}
      menu={items}
      menuLabel={t('menu.actions', { name: c.name })}
      // What came of a press stands first; a full disk may be the reason for it, so its band stays.
      notice={<>{banner}<RoomBand c={c} /><VersionBand key={c.id} c={c} version={version} asked={asked} /></>}
      accent={c.color}
      // Each tab is a block of the theme's arrangement (computers/item/detail, slot `tabs`): drawn in its order, a tab it
      // leaves out not drawn. FULL is today's ten tabs in today's order. The lifecycle notice is a required block.
      arrangement={detailArr}
      blocks={{ notice: 'computers.detail-notice' }}
      tabs={[
        {
          block: 'computers.tab-overview',
          id: 'overview',
          label: t('tab.overview'),
          content: web ? (
            <OverviewPlace key={c.id} c={c} op={op} main={main} rereads={rereads} usageOn={usageOn} onUsageOn={onUsageOn} onCheck={onCheck}
              projects={projects} realms={realms} onRealms={allows(caps, 'realms') ? () => onOverlay('realms') : undefined} />
          ) : (
            <Overview c={c} version={version} rereads={rereads} projects={projects} realms={realms} usageOn={usageOn} onUsageOn={onUsageOn} canStart={canStart} onStart={() => primary && onAction(c, primary)} onRealms={allows(caps, 'realms') ? () => onOverlay('realms') : undefined} onSshKey={allows(caps, 'sshKey') ? () => onOverlay('ssh') : undefined} onColour={onColour} current={current} busy={op?.kind === 'busy'} />
          ),
        },
        // In the browser the place Access (inside/access) holds Permissions, Connect and Network: it stands under the
        // permissions entry, the other two are the terminal's. ?tab=connect and ?tab=network open it (inside/places.ts).
        ...(web ? [] : [{ block: 'computers.tab-connect' as const, id: 'connect', label: t('tab.connect'), content: <Connect c={c} canSshKey={caps === 'all' || caps.has('account')} onSshKey={() => onOverlay('ssh')} /> }]),
        // No access rules at all (the row says so and no newer read shows any): the tab says so from the bar (a warn
        // icon, its sentence on hover or keyboard focus).
        { block: 'computers.tab-permissions', id: 'permissions', label: t('tab.permissions'), warn: !lock.way && access(lock.computer).state === 'open' ?t('tab.permissions.warn') : undefined, content: web
          ? <AccessPlace c={c} projects={projects} canWrite={caps === 'all' || caps.has('account')} canSshKey={caps === 'all' || caps.has('account')} onSshKey={() => onOverlay('ssh')} onRealms={allows(caps, 'realms') ? () => onOverlay('realms') : undefined} />
          : <Permissions c={c} projects={projects} onRealms={allows(caps, 'realms') ? () => onOverlay('realms') : undefined} /> },
        // In the browser Ports & addresses stands in Programs & addresses, Run in the Overview's one field, and the snapshots
        // in Storage & snapshots: their old addresses (?tab=ports, run, backups) open those places.
        ...(web ? [] : [{ block: 'computers.tab-ports' as const, id: 'ports', label: t('tab.ports'), content: <Ports c={c} onOverlay={onOverlay} /> }]),
        { block: 'computers.tab-desktop', id: 'desktop', label: t('tab.desktop'), content: <Desktop key={c.id} c={c} own={own} canStart={canStart} onStart={() => primary && onAction(c, primary)} /> },
        ...(web ? [] : [{ block: 'computers.tab-network' as const, id: 'network', label: tn('network.tab'), content: <Network c={c} canWrite={caps === 'all' || caps.has('account')} /> }]),
        ...(web ? [] : [{ block: 'computers.tab-run' as const, id: 'run', label: t('tab.run'), content: noKit ? <NoKit title={t('run.noKit', { name: c.name || t('computer.this') })} body={t('run.noKit.body')} /> : <Run key={c.id} c={c} canStart={canStart} onStart={() => primary && onAction(c, primary)} onCheck={onCheck} /> }]),
        { block: 'computers.tab-programs', id: 'programs', label: t('tab.programs'), content: web
          ? <ProgramsPlace key={c.id} c={c} ops={programOps} onOverlay={onOverlay} canStart={canStart} onStart={() => primary && onAction(c, primary)} />
          : noKit ? <NoKit title={t('prog.noKit', { name: c.name || t('computer.this') })} body={t('prog.noKit.body')} /> : <Programs c={c} ops={programOps} /> },
        ...(web ? [] : [{ block: 'computers.tab-backups' as const, id: 'backups', label: t('tab.backups'), content: <SnapshotsTab key={c.id} computer={c} shownProjects={projects} canWrite={caps === 'all' || caps.has('account')} /> }]),
        { block: 'computers.tab-storage', id: 'storage', label: t('tab.storage'), content: web
          ? <StoragePlace key={c.id} c={c} projects={projects} canWrite={caps === 'all' || caps.has('account')} usageOn={usageOn} onUsageOn={onUsageOn} onStart={canStart ? () => primary && onAction(c, primary) : undefined} />
          : <StorageHost c={c} canWrite={caps === 'all' || caps.has('account')} usageOn={usageOn} onStart={canStart ? () => primary && onAction(c, primary) : undefined} /> },
        // The browser's five places (inside/places.ts) have Settings of their own; the terminal keeps its ten tabs.
        ...(web ? [{ id: 'settings', label: t('place.settings'), content: <SettingsPlace key={c.id} c={c} version={version}projects={projects} realms={realms} items={items} onColour={onColour} onRealms={allows(caps, 'realms') ? () => onOverlay('realms') : undefined} /> }] : []),
      ]}
    />
  );
  const files = filesLink?.kind === 'hub' ? `${filesLink.href}?${new URLSearchParams({ computer: selOf(c), cid: c.id, path: '/' }).toString()}` : null;
  return (
    <ComputerWindows.Provider value={address}>
      <OpenedThings.Provider value={{ desktop: !noKit, files, state: busyWord || stateWord(computerShownState(c)) }}>{detail}</OpenedThings.Provider>
    </ComputerWindows.Provider>
  );
}

/** Run and Programs on a computer made without the Hoody Kit: what both go through was never installed there. */
const NoKit = ({ title, body }: { title: string; body: string }) => <StateBody state={{ kind: 'notHere', icon: 'info', title, body }} />;

/** The Storage tab with what only this page knows: the computer's own disk (the Overview's usage read, same query,
 *  only while usage is on and the computer runs) and Start for a stopped computer. Files shows the tab without them.
 *  Under it, the computer's shared folders, as Files shows them without its every-computer switch. */
function StorageHost({ c, canWrite, usageOn, onStart }: { c: Computer; canWrite: boolean; usageOn: boolean; onStart: (() => void) | undefined }) {
  const on = usageOn && c.status === 'running';
  const usage = useUsage(c.id, on);
  const disk = !on ? undefined : usage.isPending ? ('reading' as const) : usage.isError ? null : (usage.data?.diskBytes ?? null);
  return (
    <TabColumn>
      <StorageTab key={`disk:${c.id}`} computer={c} canWrite={canWrite} {...(disk === undefined ? {} : { disk })} {...(onStart ? { onStart } : {})} />
      {/* This computer's shared folders, read only: mounted (and read) only while the Shared folders switch is on. */}
      {sharesUiOn() ? <SharesSection key={`shares:${c.id}`} computer={c} /> : null}
    </TabColumn>
  );
}
