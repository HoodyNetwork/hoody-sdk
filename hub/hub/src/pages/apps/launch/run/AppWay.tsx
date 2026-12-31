// "Run a program", An app: one field, four things one press away, and See all, which is the launcher's own list (FindPane:
// categories, coding agents, opened recently, every source). A press there chooses; the window's one button opens it.
// A coding agent is an app once the computer says its program is there (agents.ts); if not, its maker's install page
// stands in the form and the button is off.
import type { Target } from '@core';
import { Band, MoreSettings, PixelSign, SearchField, Stack, TextButton, WindowColumn, WindowColumns, useStrings } from '@kit';
import { LabelAction } from '@kit/forms/LabelAction';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { FolderPick, PickField, PlainPick } from '../../../../kit/pick';
import { useLinkWho } from '../../../computers/links';
import { chooserAbs, useFileChooserHost } from '../../../files/links';
import { AGENTS, agentBadge, agentItem, programOf, type Agent } from '../../agents';
import { useAgentSearch, useCatalog } from '../../data';
import { githubKey } from '../../links';
import { findView, type Item, type Opens } from '../../logic';
import { useOptionsForm } from '../../parts/OptionsDrawer';
import { signOfApp } from '../../../programs/look/signs';
import { AppLogo } from '../../shelf/AppLogo';
import { markOf, shelfOf } from '../../shelf/things';
import { AgentGuide } from '../AgentsPane';
import { FindPane } from '../FindPane';
import { AppMark } from '../LaunchList';
import { itemKey, openable, type LaunchPick, type PickHost } from '../pick';
import { LINK_ACTIONS, cellActionOf } from '../RowPrimary';
import { ACTION_KEY, launchOf } from '../../parts/words';
import appStrings from '../../strings.en.json';
import type { Apps } from '../useApps';
import { RunField, RunForm, RunLabel, RunSeen, RunTiles, RunTwo } from './parts';
import { useFoot, type RunFoot, type RunPress, type RunTile } from './run.pure';
import strings from './strings.en.json';

/** What was chosen: an app the launcher can open, or a coding agent whose program is still asked for. */
export type Chosen = { item: Item; agent?: undefined } | { agent: Agent; item?: undefined };

export interface WayProps {
  a: Apps;
  target: Target | null;
  /** The window's Computer field, and the name of the computer in it. */
  computerField: ReactNode;
  computer: string;
  /** Why nothing can start there now (no computer chosen, it is off). */
  block: string | undefined;
  onFoot: (f: RunFoot) => void;
  press: RunPress;
}

const SIGN = { screen: 'screen', terminal: 'terminal', web: 'web' } as const;

/** The mark of an app: the Apps page's logo or sign, else the kit's icon for it. */
function Mark({ item }: { item: Pick<Item, 'name' | 'id' | 'type' | 'agent'> }) {
  if (markOf(item.id, item.name)) return <AppLogo names={[item.id, item.name]} size={24} />;
  const sign = item.agent ? undefined : signOfApp(item.name);
  return sign ? <PixelSign name={sign} size={24} /> : <AppMark name={item.name} id={item.type === 'starter' ? item.id : undefined} agent={item.agent} />;
}

const TILES = 4;
const ADDRESS_PAUSE_MS = 700;

export function AppWay({ a, target, computerField, computer, block, onFoot, press, q, onQ, chosen, onChosen, toGitHub }: WayProps & {
  q: string;
  onQ: (q: string) => void;
  chosen: Chosen | null;
  onChosen: (c: Chosen | null) => void;
  /** The words are a GitHub address (its key), or Install from GitHub was pressed. */
  toGitHub: (key?: string) => void;
}) {
  const t = useStrings(strings);
  const [all, setAll] = useState(false);
  const catalogue = useCatalog('', target);
  const starters = catalogue.data;
  // The apps could not be read: the list stands here at once, which says so and has Try again.
  const failed = !starters && !!catalogue.error;
  // A computer that was off could not answer: once it runs, the list is asked again by itself, one time, also when the
  // read sent while it was off fails only after that.
  const wasOff = useRef(false);
  const listed = !!starters;
  useEffect(() => {
    if (block) { wasOff.current = true; return; }
    if (!wasOff.current || (!listed && !failed)) return;
    wasOff.current = false;
    if (failed) void catalogue.refetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the computer comes on: the read is new on every draw
  }, [block, failed, listed]);
  const browsing = all || failed || (q.trim() !== '' && !githubKey(q));
  // A GitHub address belongs to the way beside this one. Only after a pause: typed by hand, its first letters are already
  // the address of another project.
  const project = githubKey(q);
  const lead = useRef(toGitHub);
  lead.current = toGitHub;
  useEffect(() => {
    if (!project) return undefined;
    const id = setTimeout(() => lead.current(project), ADDRESS_PAUSE_MS);
    return () => clearTimeout(id);
  }, [project]);
  const ready = useMemo(() => findView('', starters ?? [], {}).list.filter(openable), [starters]);
  const asks = useAgentSearch(AGENTS.map((x) => x.exe), target, { enabled: !block });

  const take = (c: Chosen) => {
    onChosen(c);
    onQ('');
    setAll(false);
  };
  // The launcher's list, with its Open, its Options and an agent's Open all meaning "this one".
  const live = useRef({ a, take });
  live.current = { a, take };
  const chooser = useMemo<Apps>(() => ({
    ...a,
    latest: {
      get current() {
        const l = live.current;
        const pick = (item: Item) => l.take({ item });
        return { ...l.a.latest.current, open: pick, launch: async (item: Item) => pick(item), setOptions: (item: Item | null) => { if (item) pick(item); } };
      },
    },
  }), [a]);
  // A press on a row, Enter or Space chooses it, and the list goes. What stays picked in the list: an app that cannot be
  // opened here (the foot says why), and one opened recently, which has a place of its own to open.
  const ts = useStrings(appStrings);
  const run = useRef<PickHost['run']['current']>(null);
  const [picked, setPicked] = useState<LaunchPick | null>(null);
  const held = browsing && picked && picked.cid === a.cid ? picked : null;
  const spaced = useRef<LaunchPick | null>(null);
  const host: PickHost = {
    picked: held?.key, chosen: held, run, onDrawn: () => undefined,
    onPick: (p) => {
      setPicked(p && { ...p, cid: a.cid });
      spaced.current = p;
      // A press and Enter go on to open it (canRun is asked at once); Space ends here.
      // The list also hands a picked row over again when it reads it anew: that is nobody's press.
      const again = p?.kind === 'item' && p.key === picked?.key;
      queueMicrotask(() => { if (p && !again && spaced.current === p && p.kind !== 'recent') run.current?.(p); });
    },
    canRun: () => { spaced.current = null; return true; },
  };
  const row = held?.kind === 'recent' ? a.rows.find((x) => x.key === held.app) : undefined;
  const act = row ? cellActionOf(row, launchOf(row, a.rows), a.seeOpen) : null;
  const opens = !!row && act !== null && LINK_ACTIONS.has(act);
  const why = held?.kind === 'item' && !openable(held.item) ? ts('pick.cant', { name: held.item.name })
    : !row ? undefined
      : opens ? ts('pick.picked', { name: row.name })
        : act ? ts('pick.inMenu', { action: ts(ACTION_KEY[act] as 'act.open') }) : ts('pick.notYet', { name: row.name });
  if (browsing) press.current = held && opens ? () => run.current?.(held) : null;

  // Four tiles: the first of the Apps page's shelf, in its order; one chosen from the list takes the first place.
  const tiles = useMemo(() => {
    const nameOf = (c: Chosen) => (c.item ? c.item.name : c.agent.name).toLowerCase();
    const first = shelfOf(ready).slice(0, TILES).map((x): Chosen => (x.agent ? { agent: x.agent } : { item: x.item }));
    if (!chosen || first.some((x) => nameOf(x) === nameOf(chosen))) return first;
    return [chosen, ...first].slice(0, TILES);
  }, [ready, chosen]);
  const idOf = (c: Chosen) => (c.item ? (c.item.agent ? `agent:${c.item.agent}` : itemKey(c.item)) : `agent:${c.agent.id}`);
  const shown = tiles.map((c): RunTile => ({
    id: idOf(c), name: c.item ? c.item.name : c.agent.name,
    mark: <Mark item={c.item ?? { name: c.agent.name, id: '', type: 'row', agent: c.agent.id }} />,
  }));

  // A chosen agent is an app once its program was read on this computer.
  const agent = chosen?.agent;
  const at = agent ? AGENTS.findIndex((x) => x.id === agent.id) : -1;
  const read = asks[at];
  const found = agent && read?.data && !read.data.failed ? programOf(agent, read.data.rows) : undefined;
  const item = chosen?.item ?? (agent && found ? agentItem(agent, found) : undefined);
  const badge = agent && !found ? agentBadge(agent, read) : null;

  const which = (
      <RunField>
        <RunLabel action={failed ? null : <LabelAction onPress={() => { setAll(!browsing); onQ(''); }}>{t(browsing ? 'run.less' : 'run.all')}</LabelAction>}>{t('run.app.which')}</RunLabel>
        <SearchField
          label={t('run.app.which')}
          placeholder={t('run.app.search')}
          value={q}
          onChange={onQ}
        />
        {browsing
          ? <FindPane a={chooser} target={target} initialQ={q} search={false} view="find" onView={(v) => { if (v === 'github') toGitHub(); }} pick={host} />
          : <RunTiles label={t('run.app.which')} items={shown} picked={chosen ? idOf(chosen) : undefined} onPick={(id) => { const c = tiles.find((x) => idOf(x) === id); if (c) take(c); }} />}
      </RunField>
  );
  // The list takes the whole width of the window; a chosen app has where it runs beside it.
  return (
    <RunForm>
      <WindowColumns whole={browsing}>
      <WindowColumn>{which}</WindowColumn>
      <WindowColumn>{browsing ? <Quiet onFoot={onFoot} foot={{ label: t('run.open'), icon: 'play', line: why ?? t('run.app.none'), mark: 'info', ready: opens, missing: !why }} /> : item ? (
        <AppForm key={`${itemKey(item)}|${a.cid ?? ''}`} a={a} item={item} target={target} computerField={computerField} computer={computer} block={block} onFoot={onFoot} press={press} />
      ) : (
        <>
          <RunTwo>{computerField}</RunTwo>
          {agent && !block && badge !== 'checking' && badge !== null ? (
            <Band tone="neutral" /* noDetails: the computer's own list of its programs; nothing was sent */>
              <Stack gap={1}>
                <span>{t(badge === 'missing' ? 'run.agent.missing' : 'run.agent.unread', { name: agent.name, computer })}</span>
                {badge === 'missing' ? <AgentGuide a={a} x={agent} /> : <TextButton onPress={() => void read?.again()}>{t('run.again')}</TextButton>}
              </Stack>
            </Band>
          ) : null}
          <Quiet onFoot={onFoot} foot={{
            label: agent ? t('run.openName', { name: agent.name }) : t('run.open'), icon: 'play', mark: 'info', busy: !!agent && !block && badge === 'checking', missing: !block && !agent,
            line: block ?? (agent ? (badge === 'checking' || badge === null ? t('run.agent.looking', { computer }) : t('run.agent.cant', { name: agent.name })) : t('run.app.none')),
          }} />
        </>
      )}</WindowColumn>
      </WindowColumns>
    </RunForm>
  );
}

/** A way with nothing to start yet: its foot only. */
export function Quiet({ onFoot, foot }: { onFoot: (f: RunFoot) => void; foot: RunFoot }) {
  useFoot(onFoot, foot);
  return null;
}

/** The rest of the form for one app: where it runs, where it opens, and what it is started with. `image`: a Docker image,
 *  which always opens in a terminal and is gone when it stops; its form (Programs) has the computer already. */
export function AppForm({ a, item, target, computerField, computer, block, onFoot, press, image = false }: Pick<WayProps, 'a' | 'target' | 'computerField' | 'computer' | 'block' | 'onFoot' | 'press'> & { item: Item; image?: boolean }) {
  const t = useStrings(strings);
  const host = useFileChooserHost();
  // The folder a program starts in. An image has folders of its own; a page of the web has none.
  const [folder, setFolder] = useState<string>();
  const f = useOptionsForm(item, (o) => a.open(item, { ...o, ...(folder !== undefined && o.opensIn !== 'web' ? { cwd: chooserAbs(folder) } : {}) }));
  press.current = f.submit;
  const who = useLinkWho(a.cid, null);
  useFoot(onFoot, {
    label: t('run.openName', { name: item.name }), icon: 'play', ready: !block && !f.needsOpens, busy: a.pressed(item), dirty: f.dirty || folder !== undefined,
    line: block ?? (f.needsOpens ? t('run.where.missing') : item.shares ? `${t('run.shares')} ${who}` : who), mark: block || f.needsOpens ? 'info' : 'globe',
  });
  return (
    <>
      {image ? null : (
        <RunTwo>
          {computerField}
          <PickField label={t('run.where')} errorMessage={f.tried && f.needsOpens ? t('run.where.missing') : undefined}>
            {(field) => (
              <PlainPick<Opens>
                {...field}
                value={f.opens}
                onChange={f.setOpens}
                placeholder={t('run.where.pick')}
                {...(item.opensIn === 'unknown' ? {} : { usual: item.opensIn })}
                options={(['screen', 'terminal', 'web'] as const).map((v) => ({ value: v, label: t(`run.where.${v}`) }))}
              />
            )}
          </PickField>
        </RunTwo>
      )}
      {f.opens ? <RunSeen title={t('run.seen')} sign={SIGN[f.opens]} name={t(`run.seen.${f.opens}`)} line={t(image ? 'run.seen.gone' : 'run.seen.stays', { computer })} /> : null}
      <MoreSettings title={t('run.more')}>
        <Stack gap={4}>
          {image || f.opens === 'web' ? null : (
            <PickField label={t('run.folder')}>
              {(field) => <FolderPick {...field} reads={host.reads} computer={target?.container.id ?? null} computerName={computer} value={folder} onChange={setFolder} />}
            </PickField>
          )}
          {f.argsField}
          {f.envField}
        </Stack>
      </MoreSettings>
    </>
  );
}
