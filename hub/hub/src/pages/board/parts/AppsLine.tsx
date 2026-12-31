// "Apps on atlas" on an empty Board: the computer's own apps, one press each. The list, the marks and every open are the
// apps launcher's (pages/apps), read when the Board shows; this line only makes a tile of the place an app has.
import { computerState } from '@core';
import { ComputerLink, Skeleton, lazyPanel, useStringParts } from '@kit';
import { loadLauncher, type Placement } from '../../apps/links';
import strings from '../strings.en.json';
import type { BoardComputer } from '../computers';
import { CATALOG, startView } from '../embed/catalog';
import { cleanName, type Tile } from '../model/boards';
import { boardTarget } from '../termSessions';
import type { FirstStep } from './FirstTile';
import first from './ready.module.css';
import { useT } from './text';

const BoardAppsLine = lazyPanel(() => loadLauncher(), 'BoardAppsLine', { fallback: <span className={first.lineWait}><Skeleton rows={1} /></span>, failed: 'nothing' });

/** An app's place as a tile, named as the app where a tile can have that name. */
export function tileOfPlace(c: BoardComputer, p: Placement, app?: string): Tile {
  const clean = app ? cleanName(app) : null;
  // The name last, as model/persist.ts reads a tile back: Boards are compared as text, and another order reads as a change
  // made in another tab.
  const name = clean ? { name: clean } : {};
  const on = { project: c.project_id, computer: c.id };
  if (p.kind === 'port') return { ...on, protocol: 'http', port: p.port, ...(p.path ? { path: p.path } : {}), ...name };
  const view = startView(CATALOG, p.kind);
  return { ...on, program: p.kind, session: p.session, ...(view !== undefined ? { view } : {}), ...name };
}

export function AppsLine({ computer, open, openApp, pick }: {
  computer: BoardComputer;
  /** Opens "Add a tile" on all apps, or on one where the host has no tile for it. */
  open: (start: FirstStep) => void;
  /** Opens one app in a tile of its own. */
  openApp?: ((app: string, name: string) => void) | undefined;
  pick: (tile: Tile) => void;
}) {
  const t = useT();
  const tp = useStringParts(strings);
  const running = computerState(computer.status) === 'running';
  const name = t('start.apps', { computer: computer.name });
  const at = { step: 'program' as const, computer: computer.id, tab: 'apps' as const };
  return (
    <div className={first.line} role="group" aria-label={name}>
      <span className={first.lineName}>{tp('start.apps', { computer: <ComputerLink plain name={computer.name} id={computer.id} /> })}</span>
      {running
        ? <BoardAppsLine key={computer.id} target={boardTarget(computer)} computer={computer.name} onPlaced={(p, app) => pick(tileOfPlace(computer, p, app))} onOpen={(app, label) => (openApp ? openApp(app, label) : open({ ...at, app }))} onAll={() => open(at)} />
        /* Its Start stands over the ready Boards. */
        : <span className={first.note}>{t('start.appsOff', { computer: computer.name })}</span>}
    </div>
  );
}
