// The Board with sample data only (never in a real build): a program's frame has nothing to answer it there, so a drawing of
// the program lies over it, and `?sample=` fills an empty Board by itself: `site`, `farm`, `shells` (a ready Board) or
// `options-<program>` (one tile with its options open).
import { computerState, fixtureModeActive } from '@core';
import { useSearchParam } from '@kit';
import { useEffect, useRef } from 'react';
import type { BoardsApi } from '../data';
import type { BoardComputer } from '../computers';
import { CATALOG, isTileProgram, startView } from '../embed/catalog';
import { isProgramTile, onActive, setTile, type Board, type Rand } from '../model/boards';
import { arrange, blank, type Layout } from './arrange';
import { Drawn, isDrawn } from './Drawn';
import { Shot } from './Shot';
import type { TileInfo } from './tileInfo';
import look from './ready.module.css';

const on = (): boolean => __HUB_FIXTURES__ && fixtureModeActive();
const FILLS: readonly string[] = ['site', 'farm', 'shells'] satisfies Layout[];

export function SamplePicture({ info }: { info: TileInfo }) {
  if (!on() || !isProgramTile(info.tile)) return null;
  const { program, session } = info.tile;
  return (
    <div className={look.sample} aria-hidden="true" data-sample="">
      {isDrawn(program) ? <Drawn program={program} session={session} computer={info.computerName ?? ''} /> : <Shot name={program} />}
    </div>
  );
}

export function useSampleBoard({ api, board, rows, rand, openOptions }: { api: BoardsApi; board: Board; rows: readonly BoardComputer[] | null; rand: Rand; openOptions: (slot: string) => void }): void {
  const [param] = useSearchParam('sample');
  const want = on() && typeof param === 'string' ? param : '';
  const filled = useRef(false);
  const opened = useRef(false);
  const computer = rows?.find((c) => computerState(c.status) === 'running');
  const active = board.tiles[board.active];
  useEffect(() => {
    if (!want || !computer) return;
    const program = want.startsWith('options-') ? want.slice('options-'.length) : '';
    if (!filled.current && blank(board)) {
      filled.current = true;
      if (FILLS.includes(want)) {
        api.applyFresh((st, held) => arrange(st, rand, held, board, { layout: want as Layout, name: 'Orbit', computer, bots: [], chat: null, live: null }));
      } else if (isTileProgram(program)) {
        const view = startView(CATALOG, program);
        if (view === undefined) return;
        api.applyFresh((st, held) => onActive(st, (b, taken) => setTile(b, b.active, { project: computer.project_id, computer: computer.id, program, session: 1, view }, rand, { taken }), held));
      }
    } else if (program && !opened.current && isProgramTile(active) && active.program === program) {
      opened.current = true;
      openOptions(board.active);
    }
    // Filled once, then the options once the tile stands on the Board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [want, computer?.id, active]);
}
