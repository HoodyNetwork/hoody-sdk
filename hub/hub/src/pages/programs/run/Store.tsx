// The app store: the starters of the run kit's catalogue, the coding agents and the library of projects from GitHub in one
// list with one search and one choice of kind. A press opens the launcher on exactly that thing; its options and its one
// send stay the launcher's. The library is a data file of the Hub: no computer and no other site is asked anything here.
import { Button, Icon, SearchField, Skeleton, useGo, useStrings } from '@kit';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { PlainPick } from '../../../kit/pick';
import { Area, StateWord, ThingTiles, type ThingTile } from '../../../kit/look';
import { AGENTS } from '../../apps/agents';
import { useOpenApps } from '../../apps/data';
import { searchLibrary, type Library, type LibraryProgram } from '../../apps/github/library';
import { hasLogo, ProgramMark } from '../../apps/github/marks'; // one set of makers' logos for the Hub, kept with the apps
import { links as appLinks } from '../../apps/links';
import { merge, useOps } from '../../apps/parts/ops';
import { signOfApp } from '../look/signs';
import pageStrings from '../strings.en.json';
import strings from './strings.en.json';
import s from './run.module.css';

/** The catalogue's starters by name (apps/fixtures.ts starterIds pins the ids). */
const STARTERS = [
  { q: 'Firefox', note: 'shelf.web' }, { q: 'VSCodium', note: 'shelf.code' }, { q: 'JupyterLab', note: 'shelf.notebooks' }, { q: 'GIMP', note: 'shelf.pictures' },
  { q: 'htop', note: 'shelf.watch' }, { q: 'ncdu', note: 'shelf.disk' }, { q: 'PCManFM', note: 'shelf.files' }, { q: 'miniserve', note: 'shelf.share' },
] as const;
/** What the store opens with: two starters, two agents, then projects of the library (left out when it no longer holds one). */
const START_APPS: readonly string[] = ['Firefox', 'VSCodium'];
const START_AGENTS: readonly string[] = ['claude', 'codex'];
const START_PROJECTS = ['n8n', 'grafana', 'comfyui', 'excalidraw', 'gitea', 'immich', 'memos', 'stirling-pdf'] as const;
const STEP = 24;

type Kind = 'start' | 'apps' | 'agents' | 'all' | (string & {});
const fold = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');

export interface StoreProps {
  computer: string;
  computerId: string | undefined;
  /** Names of the programs on this computer. */
  programs: readonly string[];
  action?: ReactNode;
}

export function Store({ computer, computerId, programs, action }: StoreProps) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const go = useGo();
  const [lib, setLib] = useState<Library | null>(null);
  const [failed, setFailed] = useState(false);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<Kind>('start');
  const [shown, setShown] = useState(STEP);
  useEffect(() => {
    let on = true;
    void import('../../apps/github/library').then((m) => m.loadLibrary()).then((l) => { if (on) setLib(l); }, () => { if (on) setFailed(true); });
    return () => { on = false; };
  }, []);
  const opened = merge(useOpenApps().data, useOps());
  const here = useMemo(() => new Set([...programs, ...opened.filter((r) => !r.computer || r.computer === computerId).map((r) => r.name)].map(fold)), [programs, opened, computerId]);

  const mark = (names: readonly string[], words: string): ReactNode => (names.some((n) => here.has(fold(n))) ? <StateWord tone="on" label={t('store.here', { computer })} /> : words);
  const starter = (x: (typeof STARTERS)[number]): ThingTile => ({ id: `app-${x.q}`, name: x.q, ...(hasLogo(x.q) ? { mark: <ProgramMark name={x.q} size="lg" /> } : { sign: signOfApp(x.q) ?? 'window' }), words: mark([x.q], tp(x.note)), onPress: () => go(appLinks.find(x.q)) });
  const agent = (x: (typeof AGENTS)[number]): ThingTile => ({ id: `agent-${x.id}`, name: x.name, mark: <Icon name={x.mark} size="lg" />, words: mark([x.name, x.exe], tp('shelf.terminal')), onPress: () => go(appLinks.find(x.name)) });
  const project = (p: LibraryProgram): ThingTile => ({ id: p.id, name: p.name, mark: <ProgramMark name={p.name} size="lg" />, words: mark([p.name, p.repo], p.tagline), onPress: () => go(appLinks.github(p.id)) });
  const words = q.trim();
  const matches = (name: string, note: string) => words === '' || `${name} ${note}`.toLowerCase().includes(words.toLowerCase());
  const start = kind === 'start' && words === '';
  const apps = start ? STARTERS.filter((x) => START_APPS.includes(x.q)) : kind === 'apps' || kind === 'all' || kind === 'start' ? STARTERS.filter((x) => matches(x.q, tp(x.note))) : [];
  const agents = start ? AGENTS.filter((x) => START_AGENTS.includes(x.id)) : kind === 'agents' || kind === 'all' || kind === 'start' ? AGENTS.filter((x) => matches(x.name, tp('shelf.agents'))) : [];
  const projects = !lib || kind === 'apps' || kind === 'agents' ? [] : start
    ? START_PROJECTS.flatMap((id) => lib.programs.find((p) => p.id === id) ?? [])
    : searchLibrary(lib, words, kind === 'all' || kind === 'start' ? {} : { category: kind });
  const items = [...apps.map(starter), ...agents.map(agent), ...projects.map(project)];
  const left = items.length - shown;
  const total = STARTERS.length + AGENTS.length + (lib?.programs.length ?? 0);
  const kinds = [
    { value: 'start', label: t('store.start') }, { value: 'all', label: t('store.all') }, { value: 'apps', label: t('store.apps') }, { value: 'agents', label: t('store.agents') },
    ...(lib?.categories ?? []).map((c) => ({ value: c.id, label: c.label })),
  ];
  return (
    <Area id="store" sign="apps" className={s.store ?? ''} title={t('store.title')} count={lib ? total : undefined} action={action}>
      <div className={s.storeBar}>
        <SearchField className={s.storeSearch} label={t('store.search', { count: total })} placeholder={t('store.search', { count: total })} value={q} onChange={(v) => { setQ(v); setShown(STEP); }} />
        <div className={s.storeKind}><PlainPick label={t('store.kind')} options={kinds} value={kind} onChange={(v) => { setKind(v); setShown(STEP); }} /></div>
      </div>
      {failed ? <p className={s.takes}>{t('store.failed')}</p> : null}
      {!lib && !failed ? <Skeleton variant="table" rows={3} columns={4} /> : items.length ? <ThingTiles label={t('store.title')} items={items.slice(0, shown)} /> : (
        <p className={s.takes}>
          <span>{t('store.none', { q: words })}</span>
          <Button size="sm" onPress={() => go(appLinks.find(words))}>{t('store.further')}</Button>
        </p>
      )}
      {left > 0 ? <div><Button size="sm" chip={false} onPress={() => setShown((n) => n + STEP)}>{t('store.more', { count: Math.min(STEP, left) })}</Button></div> : null}
    </Area>
  );
}
