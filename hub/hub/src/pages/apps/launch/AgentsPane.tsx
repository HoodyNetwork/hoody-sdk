// Coding agents (agents.ts), as a catalogue: each agent's own mark, its name, who makes it, its badge and Open; no
// command lines. An agent the badge or Open finds not installed links to its maker's install
// page (AgentGuide, also under "not installed" in the launcher's result). Open asks the
// computer's system source for the agent's program and opens only the row of exactly that name (agents.ts
// programOf), through the launcher's one send (useApps launch, that candidate in a terminal), so the unknown-outcome hold, the
// result panel and the Apps list are the ones every launch has. No exact row: "not installed", nothing sent; no
// answer: "couldn't check", nothing sent. While the list is shown each agent's program is read once for its badge
// (agentBadge: Installed, Not installed, Checking…, Couldn't check); nothing is sent before Open.
// In the picker (`pick`, Programs' drawer) the agents are rows with no Open: a press picks one, and the drawer's primary
// (or Enter or a double click on the row) runs the same Open (`openRef`).
import type { Target } from '@core';
import { Button, CardGrid, ExtLink, Icon, Notice, PickCard, StatusPill, createColumnHelper, openOutside, useStrings, type Tone } from '@kit';
import type { LauncherCards } from './AppLauncher';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AGENTS, agentBadge, agentItem, programOf, type Agent, type AgentBadge } from '../agents';
import { useAgentSearch } from '../data';
import s from '../parts/parts.module.css';
import strings from '../strings.en.json';
import { LaunchEnd, LaunchList } from './LaunchList';
import { type PickHost, agentKey, useDrawn } from './pick';
import type { Apps } from './useApps';
import l from './launch.module.css';

/** One agent as the picker's row: its badge and the answer to its last Open. */
interface AgentRow {
  x: Agent;
  i: number;
  badge: AgentBadge | null;
  pressed: Check['c'] | undefined;
}
const col = createColumnHelper<AgentRow>();

/** An agent's Open while its program is asked for, and what its answer said (installed: it found the program and
 *  opened it), with when that answer came: the newer of it and the list's own read sets the badge. */
type Check = { c: 'checking' } | { c: 'installed' | 'missing' | 'unchecked'; at: number };

const BADGE_TONE: Record<AgentBadge, Tone> = { installed: 'ok', missing: 'neutral', checking: 'neutral', unchecked: 'warn' };

export interface AgentsPaneProps {
  a: Apps;
  target?: Target | null | undefined;
  /** Only these agents (by id), in AGENTS order: the ones the typed words name. */
  only?: readonly string[];
  /** Only the agents whose badge says Installed ("On this computer"). */
  installedOnly?: boolean;
  cards?: LauncherCards | undefined;
  /** Programs' drawer: the agents as picker rows (launch/pick.ts). */
  pick?: PickHost;
  /** Set on every render: opens an agent by id (the drawer's primary). */
  openRef?: { current: ((id: string) => void) | null };
}

export function AgentsPane({ a, target, only, installedOnly, cards, pick, openRef }: AgentsPaneProps) {
  const t = useStrings(strings);
  const asks = useAgentSearch(AGENTS.map((x) => x.exe), target, { enabled: true });
  // Checks belong to one computer: keyed by it and the agent, and all of them end when the computer changes, so
  // another computer's "not installed" or a press still asking there never shows here.
  const keyOf = (id: string) => `${a.cid ?? ''}|${id}`;
  const [checks, setChecks] = useState<Record<string, Check | undefined>>({});
  // The tiles view: the agent pressed last, whose answer (not installed, couldn't check) shows under the grid.
  const [sel, setSel] = useState<string | null>(null);
  const mark = (k: string, c?: Check) => setChecks((m) => ({ ...m, [k]: c }));
  const answered = (k: string, c: 'installed' | 'missing' | 'unchecked') => mark(k, { c, at: Date.now() });
  // The presses still asking (read at the press: two presses before a render send one check).
  const asking = useRef(new Set<string>());
  // An answer read after the pane closed or the computer changed (even back again) opens nothing: the press belonged
  // to that view of that computer.
  const cid = useRef(a.cid);
  cid.current = a.cid;
  const epoch = useRef(0);
  const seen = useRef(a.cid);
  useEffect(() => {
    if (seen.current === a.cid) return;
    seen.current = a.cid;
    epoch.current++;
    asking.current.clear();
    setChecks({});
  }, [a.cid]);
  // The picker: an answer opens its agent only for the latest confirm, and only while nothing else was picked since, so
  // what opens is what the footer names. Each confirm takes a ticket; any change of the pick (another row, the same row
  // picked again, none) voids it. A second agent confirmed while the first is checked opens nothing of the first.
  const pickedLive = useRef(pick?.picked);
  const ticket = useRef(0);
  if (pick && pick.picked !== pickedLive.current) {
    pickedLive.current = pick.picked;
    ticket.current++;
  }
  // The ticket each agent's check answers for (a confirm while its check runs moves it on).
  const wanted = useRef(new Map<string, number>());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  async function open(x: Agent, i: number, mine?: number) {
    const k = keyOf(x.id);
    if (mine !== undefined) wanted.current.set(k, mine);
    if (asking.current.has(k)) return;
    asking.current.add(k);
    const at = { epoch: epoch.current, cid: cid.current };
    mark(k, { c: 'checking' });
    const r = await asks[i]?.refetch().catch(() => undefined);
    if (!alive.current || epoch.current !== at.epoch || cid.current !== at.cid) return;
    asking.current.delete(k);
    const read = r && !r.error ? r.data : undefined;
    const c = read && !read.failed ? programOf(x, read.rows) : undefined;
    if (c) {
      answered(k, 'installed');
      if (pick && wanted.current.get(k) !== ticket.current) return;
      return void a.latest.current.launch(agentItem(x, c), { opensIn: 'terminal' });
    }
    // Only a whole answer says the program is not there; a source that failed, warmed up, answered in part or warned may
    // not have looked everywhere.
    answered(k, !read || read.failed || read.partial || read.warming || read.warned ? 'unchecked' : 'missing');
  }

  // The picker's rows. Under On this computer an agent shows while its badge says Installed; the picked agent also while
  // its own check runs and while that answer stands, so a press never hides its own row and its answer (not installed,
  // couldn't check) shows beside it; Open app asks again, as every Open of an agent does.
  const picks: AgentRow[] = !pick
    ? []
    : AGENTS.map((x, i) => {
        const check = checks[keyOf(x.id)];
        const r = asks[i];
        const pressed = check && (check.c === 'checking' || check.at >= Math.max(r?.dataUpdatedAt ?? 0, r?.errorUpdatedAt ?? 0)) ? check.c : undefined;
        return { x, i, pressed, badge: (pressed ?? agentBadge(x, r)) as AgentBadge | null };
      }).filter((v) => !(only && !only.includes(v.x.id)) && !(installedOnly && v.badge !== 'installed' && !(agentKey(v.x.id) === pick.picked && v.pressed !== undefined)));
  useDrawn(pick, 'agents', picks.map((v) => agentKey(v.x.id)));

  if (openRef) {
    openRef.current = (id) => {
      // The picker opens only an agent it draws now.
      const v = pick ? picks.find((y) => y.x.id === id) : undefined;
      const i = v ? v.i : pick ? -1 : AGENTS.findIndex((x) => x.id === id);
      const x = AGENTS[i];
      if (x) void open(x, i, pick ? ++ticket.current : undefined);
    };
  }

  if (pick) {
    return (
      <AgentPicks
        a={a}
        rows={picks}
        pick={pick}
        open={(v) => {
          // Confirmed on its row: the pick is this agent from now on (before the drawer draws it), with a new ticket.
          pickedLive.current = agentKey(v.x.id);
          void open(v.x, v.i, ++ticket.current);
        }}
      />
    );
  }

  if (cards) {
    const shown = AGENTS.map((x, i) => {
      const check = checks[keyOf(x.id)];
      const r = asks[i];
      const pressed = check && (check.c === 'checking' || check.at >= Math.max(r?.dataUpdatedAt ?? 0, r?.errorUpdatedAt ?? 0)) ? check.c : undefined;
      return { x, i, pressed, badge: (pressed ?? agentBadge(x, r)) as AgentBadge | null };
    }).filter((v) => !(only && !only.includes(v.x.id)) && !(installedOnly && v.badge !== 'installed'));
    const told = shown.find((v) => v.x.id === sel && (v.pressed === 'missing' || v.pressed === 'unchecked' || v.badge === 'missing'));
    return (
      <>
      <CardGrid
        className={cards.grid}
        label={t('agents.tab')}
        items={shown}
        keyOf={(v) => v.x.id}
        textOf={(v) => v.x.name}
        onPick={(k) => { const v = shown.find((y) => y.x.id === k); if (v) { setSel(v.x.id); void open(v.x, v.i); } }}
        renderCard={(v) => (
          <PickCard
            title={v.x.name}
            mark={cards.mark(v.x.mark)}
            end={v.badge ? <StatusPill tone={BADGE_TONE[v.badge]} dot>{t(`agents.badge.${v.badge}`)}</StatusPill> : undefined}
            note={t(v.x.about)}
            isSelected={told?.x.id === v.x.id}
          />
        )}
      />
      {told ? (
        <Notice level={told.pressed === 'unchecked' ? 'warn' : 'calm'}>
          {t(told.pressed === 'unchecked' ? 'agents.unchecked' : 'agents.notInstalled', { name: told.x.name })} {told.badge === 'missing' || told.pressed === 'missing' ? <AgentGuide a={a} x={told.x} /> : null}
        </Notice>
      ) : null}
      </>
    );
  }

  return (
    <>
      <ul className={l.list} aria-label={t('agents.tab')}>
        {AGENTS.map((x, i) => {
          const check = checks[keyOf(x.id)];
          const r = asks[i];
          // A press answer stands until the list's read brings a newer one (then its line goes too).
          const pressed = check && (check.c === 'checking' || check.at >= Math.max(r?.dataUpdatedAt ?? 0, r?.errorUpdatedAt ?? 0)) ? check.c : undefined;
          const c = pressed;
          const badge: AgentBadge | null = pressed ?? agentBadge(x, r);
          if ((only && !only.includes(x.id)) || (installedOnly && badge !== 'installed')) return null;
          return (
            <li key={x.id} className={l.agent}>
              <div className={l.agentHead}>
                <Icon name={x.mark} size="lg" tone="ink" />
                <span className={l.rowText}>
                  <span className={l.agentTitle}>
                    <h3 className={l.agentName}>{x.name}</h3>
                    {badge ? (
                      <StatusPill tone={BADGE_TONE[badge]} dot {...(badge === 'unchecked' ? { tip: t('agents.badge.uncheckedTip') } : {})}>
                        {t(`agents.badge.${badge}`)}
                      </StatusPill>
                    ) : null}
                  </span>
                  <span className={l.rowMeta}>{t(x.about)}</span>
                </span>
                <Button size="sm" variant="row" busy={c === 'checking'} onPress={() => void open(x, i)}>
                  {t('act.open')}
                </Button>
              </div>
              {c === 'missing' || c === 'unchecked' ? (
                <p className={s.note} role="status" /* reason: a one-line answer to this card's Open; the install page link is just below */>
                  {t(c === 'missing' ? 'agents.notInstalled' : 'agents.unchecked', { name: x.name })}
                </p>
              ) : null}
              {badge === 'missing' ? <AgentGuide a={a} x={x} /> : null}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/** The agents as the picker's rows: the mark and name, the badge opposite, who makes it. The picked agent's answer
 *  (not installed, couldn't check) shows under the list with its install page, as the tiles' answer does. */
function AgentPicks({ a, rows, pick, open }: { a: Apps; rows: readonly AgentRow[]; pick: PickHost; open: (v: AgentRow) => void }) {
  const t = useStrings(strings);
  const actions = useCallback(({ x }: AgentRow) => [
    { id: 'guide', label: t('agents.guide', { name: x.name }), icon: 'external' as const, onAction: () => openOutside(x.guide) },
  ], [t]);
  const columns = useMemo(
    () => [
      col.display({
        id: 'lead',
        header: t('col.name'),
        meta: { list: 'lead', table: false },
        cell: ({ row }) => <Icon name={row.original.x.mark} size="lg" tone="ink" />,
      }),
      col.accessor((v) => v.x.name, {
        id: 'name',
        header: t('col.name'),
        meta: { pinned: true, list: 'primary' },
      }),
      col.display({
        id: 'badge',
        header: t('col.state'),
        meta: { width: '150px', list: 'status' },
        cell: (c) => {
          const v = c.row.original;
          const b = v.badge;
          return (
            <LaunchEnd name={v.x.name} items={actions(v)}>
              {b ? (
                <StatusPill tone="neutral" plain dot {...(b === 'unchecked' ? { tip: t('agents.badge.uncheckedTip') } : {})}>
                  {t(`agents.badge.${b}`)}
                </StatusPill>
              ) : null}
            </LaunchEnd>
          );
        },
      }),
      col.accessor((v) => t(v.x.about), { id: 'about', header: t('col.about'), meta: { priority: 2, list: 'meta' } }),
    ],
    [t, actions],
  );
  const told = rows.find((v) => agentKey(v.x.id) === pick.picked && (v.pressed === 'missing' || v.pressed === 'unchecked' || v.badge === 'missing'));
  return (
    <>
      <LaunchList
        label={t('agents.tab')}
        data={rows}
        columns={columns}
        getRowId={(v) => agentKey(v.x.id)}
        bare
        fill={false}
        pick={pick}
        choice={(v) => ({ kind: 'coding', key: agentKey(v.x.id), id: v.x.id })}
        confirm={open}
        actions={actions}
      />
      {told ? (
        <Notice level={told.pressed === 'unchecked' ? 'warn' : 'calm'}>
          {t(told.pressed === 'unchecked' ? 'agents.unchecked' : 'agents.notInstalled', { name: told.x.name })} {told.badge === 'missing' || told.pressed === 'missing' ? <AgentGuide a={a} x={told.x} /> : null}
        </Notice>
      ) : null}
    </>
  );
}

/** The link to an agent's install page on its maker's site, in a new tab (also under "not installed" in the launcher's
 *  result). No command is shown: the maker's page has the current steps. */
export function AgentGuide({ a, x }: { a: Pick<Apps, 't'>; x: Agent }) {
  return (
    <span className={l.rowMeta}>
      <ExtLink url={x.guide}>{a.t('agents.guide', { name: x.name })}</ExtLink>
    </span>
  );
}
