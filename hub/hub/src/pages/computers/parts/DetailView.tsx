// The detail of one computer: header (name, state, server, project, realms, when it was created; primary action),
// then the tabs Overview, Connect, Permissions, Ports & addresses, Desktop, Network, Run, Programs, Snapshots and Storage. The tab is kept in the URL
// (an old ?tab=advanced opens Ports & addresses).
import { Button, DetailPage, Icon, Tag, Link, LinkButton, OutcomeBanner, Row, StateBody, StatusPill, Tooltip, When, usePageArrangement, useSearchParam, useStrings, type MenuEntry, useContainerNarrow } from '@kit';
import { MachineMark } from './MachineMark';
import { computerColor, hostEnv, routingNode, useCore } from '@core';
import { useEffect } from 'react';
import { type Caps, access, allowedOps, allows, bucket, createdOf, serverLabel, withoutKit } from '../logic';
import strings from '../strings.en.json';
import type { Computer, Project, Realm } from '../types';
import { programUrl } from '../urls';
import { useAccessSeen, useUsage } from '../data';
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
import type { ComputerAction } from './menu';
import { computerMenu } from './menu';
import { useOut } from './useOut';
import type { OpState } from './ops';
import { Held } from './Held';
import { myLevel } from './projectPerms.logic';
import { HeadItem, HeadLine } from './HeadLine';
import { serverShown } from './serverShown';
import { useServerOf } from './useServerOf';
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
  const narrow = useContainerNarrow(600);
  const out = useOut();
  // A newer read of the computer's access (the Permissions tab's, a save's re-read) wins over its list row.
  const seen = useAccessSeen(c.id);
  const [tab, setTab] = useSearchParam('tab');
  useEffect(() => {
    if (tab === 'advanced') setTab('ports', { replace: true });
  }, [tab, setTab]);
  const b = bucket(c.status);
  const noKit = withoutKit(c);
  const ops = allowedOps(c, caps);
  const primary = b === 'stopped' ? ops.find((o) => o === 'start') : b === 'paused' ? ops.find((o) => o === 'resume') : b === 'failed' ? ops.find((o) => o === 'restart') : undefined;
  // A start, stop or restart out or held (ops.ts run sends nothing then): every lifecycle control is off, with why,
  // the tabs' Start actions (Overview, Desktop, Run, Storage) included.
  const opOut = op?.kind === 'busy' || op?.kind === 'pending';
  const canStart = (primary === 'start' || primary === 'resume') && !opOut;
  const lifecycleOff = opOut ? t('menu.lifecycleWait') : undefined;
  // At phone width Open terminal and Switch to this computer leave the head for the menu; wider, the head holds them.
  const defaults = useDefaultMenu(projects, onAction)(c);
  const items: MenuEntry[] = computerMenu(c, caps, current, t, onAction, { terminal: narrow && b === 'running', logs: out.has.logs, ...(lifecycleOff ? { lifecycleOff } : {}), defaults }).filter((e) => e === '-' || (narrow || (e.id !== 'openTerminal' && e.id !== 'makeCurrent')));

  const project = projects?.find((p) => p.id === c.project_id);
  const projectName = project?.name;
  // The project is the signed-in account's own: its owner is known and is this account. Shared with this account, not
  // in the list yet, or no owner named: not own (the Desktop's frame then never reads this device's clipboard).
  const uid = useCore().account;
  const own = project ? myLevel(project, null, uid) === 'owner' : false;
  // The colour opens its dialog from here and from the Colour row in Where it runs, where it may be changed.
  const colour = computerColor(c);
  const onColour = colour && allows(caps, 'colour') ? () => onOverlay('colour') : undefined;
  const mark = <MachineMark item={c} />;
  // The title line: the colour mark before the name (it opens the colour dialog when the colour may change), then
  // the state pill.
  const leading = colour && onColour ? <ColourButton c={c} colour={colour} onPress={onColour}>{mark}</ColourButton> : mark;
  const state = op?.kind === 'busy' ? <StatusPill tone="info" dot>{t(`op.busy.${op.op}`)}</StatusPill> : <StatePill computer={c} />;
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
        ...(place ? { note: place, noteMark: <Flag cc={at.cc} /> } : {}),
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
  // Keep Current beside the state. The location, project and realms can wrap independently beneath it. On a phone the
  // kit's header starts this line with the state (the status slot below), so the line holds Current, Default and when
  // it was created (which wraps to its own line when it does not fit).
  const meta = narrow ? (
    <HeadLine>
      {currentTag ? <HeadItem>{currentTag}</HeadItem> : null}
      {defaultTag ? <HeadItem>{defaultTag}</HeadItem> : null}
      {createdItem}
    </HeadLine>
  ) : (
    <HeadLine>
      {sv.href ? (
        <HeadItem>
          <Link variant="nav" href={sv.href}>
            {sv.name ? <ServerLabel computer={c} name={sv.name} /> : t('fact.server')}
          </Link>
        </HeadItem>
      ) : null}
      {projectName ? <HeadItem><Icon name="files" size="sm" />{projectName}</HeadItem> : null}
      {ids.length ? (
        <HeadItem>
          <RealmChips ids={ids} realms={realms} max={2} {...(allows(caps, 'realms') ? { open: { name: c.name, onPress: () => onOverlay('realms') } } : {})} />
        </HeadItem>
      ) : null}
      {createdItem}
    </HeadLine>
  );

  const banner =
    op?.kind === 'pending' ? (
      <Held kind="lifecycle" name={c.name} dismissOnly={op.op === 'restart'} elsewhere={op.elsewhere} onCheck={onCheck} onDismiss={onDismiss} />
    ) : op?.kind === 'failed' || op?.kind === 'not_sent' ? (
      <OutcomeBanner kind={op.kind} title={t('op.failedTitle', { name: c.name })} error={{ outcome: op.kind, ...(op.code ? { code: op.code } : {}), ...op.facts }} attempt={op} onDismiss={onForget} />
    ) : undefined;

  return (
    <DetailPage
      header={{
        size: narrow ? 'md' : 'sm',
        // The name says on hover, keyboard focus and a tap which server it runs on, by the server's own name, and its id.
        title: c.name,
        titleFacts: facts,
        breadcrumbs: [
          { label: t('title'), href: '/computers' },
          { label: c.name },
        ],
        // Title line: colour mark, name, state. Under it one meta row. On the end side one cluster, every control the
        // kit's default size: the way in (Open terminal while it runs, else Start, Resume or Restart; an expired computer
        // links to its server instead), Switch to this computer; the kit adds the computer's menu, then the list control last.
        // Pinning the terminal to a board is on the Terminal tile of Open on, so the head does not repeat it.
        leading,
        meta: narrow ? state : <Row wrap>{state}{currentTag}{defaultTag}</Row>,
        subtitle: meta,
        actions: (
          <>
            {c.server_expired ? (
              // Expired: no lifecycle call works (409 COMPUTER_EXPIRED), so the one way forward is the server it ran on.
              sv.href ? (
                <LinkButton literal href={sv.href} iconEnd="arrow-right">
                  {t('head.toServer', { server: sv.name || t('fact.server') })}
                </LinkButton>
              ) : null
            ) : primary ? (
              <Button variant="primary" icon={primary === 'restart' ? 'reload' : 'play'} busy={op?.kind === 'busy'} isDisabled={op?.kind === 'pending'} disabledReason={t('menu.lifecycleWait')} onPress={() => onAction(c, primary)}>
                {t(`menu.${primary}`)}
              </Button>
            ) : b === 'running' && !narrow ? (
              <Button variant="secondary" icon="terminal" iconEnd="external" onPress={() => onAction(c, 'openTerminal')} isDisabled={!programUrl(c, 'terminal')} disabledReason={t('menu.noTerminal')}>
                {t('menu.openTerminal')}
              </Button>
            ) : null}
            {current || narrow ? null : (
              <Tooltip content={t('menu.makeCurrent.tip')}>
                {/* The button goes once this computer is the current one: the focus moves to the control beside it first (the
                    terminal's focus scope does that by itself). */}
                <Button onPress={(e) => { if (hostEnv().browserPage === true) neighbour(e.target)?.focus(); onAction(c, 'makeCurrent'); }}>{t('menu.makeCurrent')}</Button>
              </Tooltip>
            )}
          </>
        ),
      }}
      // The computer's menu is the kit's: last in the end cluster, after the list control.
      menu={items}
      menuLabel={t('menu.actions', { name: c.name })}
      notice={banner}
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
          content: (
            <Overview c={c} projects={projects} realms={realms} usageOn={usageOn} onUsageOn={onUsageOn} canStart={canStart} onStart={() => primary && onAction(c, primary)} onRealms={allows(caps, 'realms') ? () => onOverlay('realms') : undefined} onSshKey={allows(caps, 'sshKey') ? () => onOverlay('ssh') : undefined} onColour={onColour} current={current} busy={op?.kind === 'busy'} />
          ),
        },
        { block: 'computers.tab-connect', id: 'connect', label: t('tab.connect'), content: <Connect c={c} canSshKey={caps === 'all' || caps.has('account')} onSshKey={() => onOverlay('ssh')} /> },
        // No access rules at all (the row says so and no newer read shows any): the tab says so from the bar (a warn
        // icon, its sentence on hover or keyboard focus).
        { block: 'computers.tab-permissions', id: 'permissions', label: t('tab.permissions'), warn: access(c).state === 'open' && !seen.ruled ? t('tab.permissions.warn') : undefined, content: <Permissions c={c} projects={projects} onRealms={allows(caps, 'realms') ? () => onOverlay('realms') : undefined} /> },
        { block: 'computers.tab-ports', id: 'ports', label: t('tab.ports'), content: <Ports c={c} onOverlay={onOverlay} /> },
        { block: 'computers.tab-desktop', id: 'desktop', label: t('tab.desktop'), content: <Desktop key={c.id} c={c} own={own} canStart={canStart} onStart={() => primary && onAction(c, primary)} /> },
        { block: 'computers.tab-network', id: 'network', label: tn('network.tab'), content: <Network c={c} canWrite={caps === 'all' || caps.has('account')} /> },
        { block: 'computers.tab-run', id: 'run', label: t('tab.run'), content: noKit ? <NoKit title={t('run.noKit')} body={t('run.noKit.body')} /> : <Run key={c.id} c={c} canStart={canStart} onStart={() => primary && onAction(c, primary)} onCheck={onCheck} /> },
        { block: 'computers.tab-programs', id: 'programs', label: t('tab.programs'), content: noKit ? <NoKit title={t('prog.noKit')} body={t('prog.noKit.body')} /> : <Programs c={c} ops={programOps} /> },
        { block: 'computers.tab-backups', id: 'backups', label: t('tab.backups'), content: <SnapshotsTab key={c.id} computer={c} shownProjects={projects} canWrite={caps === 'all' || caps.has('account')} /> },
        { block: 'computers.tab-storage', id: 'storage', label: t('tab.storage'), content: <StorageHost c={c} canWrite={caps === 'all' || caps.has('account')} usageOn={usageOn} onStart={canStart ? () => primary && onAction(c, primary) : undefined} /> },
      ]}
    />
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
      <StorageTab computer={c} canWrite={canWrite} {...(disk === undefined ? {} : { disk })} {...(onStart ? { onStart } : {})} />
      {/* This computer's shared folders, read only: mounted (and read) only while the Shared folders switch is on. */}
      {sharesUiOn() ? <SharesSection key={c.id} computer={c} /> : null}
    </TabColumn>
  );
}
