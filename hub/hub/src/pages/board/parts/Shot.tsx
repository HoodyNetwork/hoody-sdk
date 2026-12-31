// The cards of "Add a tile". ShotCard: what the tile will look like, drawn small (one picture per program and per page of the
// Hub that people add most), over its name and what it is for. RowCard: a small sign beside the name, for everything else.
// The pictures are decoration: the name and the words carry the meaning. Whole pixels only, so they stay crisp; the colours
// follow the theme, the corners the look (CardEdge). The grid's row is the button, both cards only draw.
import { CardEdge, useCardCut } from '@kit';
import { useContext, type ReactNode } from 'react';
import { PickCardRow } from '@kit/pickers/pickCardRow';
import { PAGE_SHOTS, type Bar, type PageShotName } from './pageShots';
import s from './shot.module.css';

type ProgramShotName = 'agent' | 'terminal' | 'display' | 'files' | 'browser' | 'code' | 'sqlite' | 'notes';
export type ShotName = ProgramShotName | PageShotName;

const d = (bars: readonly Bar[]) => bars.map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h${-w}z`).join('');
const P = ({ c, b }: { c: string | undefined; b: readonly Bar[] }) => <path className={c} d={d(b)} />;

const FOLDERS: readonly Bar[] = [[56, 14], [96, 14], [136, 14], [56, 50], [96, 50]].map(([x, y]) => [x!, y! + 4, 24, 16] as const);
const TABS: readonly Bar[] = FOLDERS.map(([x, y]) => [x, y - 4, 10, 4] as const);

const SHOTS: Record<ProgramShotName, ReactNode> = {
  terminal: (
    <>
      <P c={s.night} b={[[0, 0, 176, 88]]} />
      <P c={s.mint} b={[[14, 16, 6, 4], [14, 60, 6, 4], [82, 40, 22, 4]]} />
      <P c={s.pale} b={[[26, 16, 44, 4], [14, 50, 58, 4]]} />
      <P c={s.dim} b={[[14, 30, 34, 4], [54, 30, 26, 4], [86, 30, 40, 4], [14, 40, 60, 4]]} />
      <P c={s.lamp} b={[[26, 57, 6, 10]]} />
    </>
  ),
  browser: (
    <>
      <P c={s.paper} b={[[0, 0, 176, 88]]} />
      <P c={s.band} b={[[0, 0, 176, 18]]} />
      <P c={s.line} b={[[0, 18, 176, 1], [10, 7, 4, 4], [18, 7, 4, 4], [26, 7, 4, 4]]} />
      <P c={s.paper} b={[[40, 4, 124, 10]]} />
      <P c={s.teal} b={[[44, 7, 4, 4], [104, 30, 58, 44]]} />
      <P c={s.grey} b={[[52, 7, 46, 4], [14, 52, 72, 4], [14, 60, 56, 4]]} />
      <P c={s.ink} b={[[14, 32, 66, 6], [14, 42, 44, 6]]} />
      <P c={s.lamp} b={[[14, 70, 26, 8]]} />
      <P c={s.tealDeep} b={[[104, 60, 58, 14], [112, 52, 18, 8], [138, 46, 16, 14]]} />
    </>
  ),
  display: (
    <>
      <P c={s.sky} b={[[0, 0, 176, 88]]} />
      <P c={s.hill} b={[[0, 58, 176, 30], [20, 50, 50, 8], [112, 46, 46, 12]]} />
      <P c={s.night} b={[[0, 78, 176, 10]]} />
      <P c={s.lamp} b={[[8, 81, 4, 4]]} />
      <P c={s.dim} b={[[18, 81, 14, 4], [36, 81, 14, 4], [156, 81, 12, 4]]} />
      <P c={s.paper} b={[[34, 14, 74, 48], [96, 28, 54, 40]]} />
      <P c={s.blue} b={[[34, 14, 74, 7]]} />
      <P c={s.tealDeep} b={[[96, 28, 54, 7]]} />
      <P c={s.grey} b={[[40, 28, 40, 4], [40, 36, 48, 4], [40, 44, 32, 4], [102, 42, 36, 4], [102, 50, 26, 4]]} />
    </>
  ),
  files: (
    <>
      <P c={s.paper} b={[[0, 0, 176, 88]]} />
      <P c={s.band} b={[[0, 0, 42, 88]]} />
      <P c={s.line} b={[[42, 0, 1, 88]]} />
      <P c={s.grey} b={[[10, 14, 22, 4], [10, 34, 18, 4], [10, 44, 24, 4], [56, 42, 20, 3], [96, 42, 16, 3], [136, 42, 22, 3], [56, 78, 16, 3], [96, 78, 20, 3], [136, 78, 18, 3]]} />
      <P c={s.blue} b={[[10, 24, 26, 4]]} />
      <P c={s.tealDeep} b={TABS} />
      <P c={s.teal} b={FOLDERS} />
      <P c={s.line} b={[[139, 50, 18, 24]]} />
      <P c={s.paper} b={[[140, 51, 16, 22]]} />
      <P c={s.grey} b={[[143, 56, 10, 2], [143, 61, 10, 2], [143, 66, 6, 2]]} />
    </>
  ),
  code: (
    <>
      <P c={s.night} b={[[0, 0, 176, 88]]} />
      <P c={s.nightUp} b={[[0, 0, 40, 88], [40, 0, 136, 14]]} />
      <P c={s.night} b={[[40, 0, 48, 14]]} />
      <P c={s.dim} b={[[8, 12, 22, 3], [12, 21, 18, 3], [12, 39, 20, 3], [8, 48, 16, 3], [48, 24, 3, 3], [48, 34, 3, 3], [48, 44, 3, 3], [48, 54, 3, 3], [48, 64, 3, 3]]} />
      <P c={s.pale} b={[[12, 30, 24, 3], [48, 6, 26, 3], [88, 24, 32, 3], [94, 44, 30, 3]]} />
      <P c={s.iris} b={[[60, 24, 22, 3], [68, 44, 20, 3], [60, 64, 6, 3]]} />
      <P c={s.mint} b={[[68, 34, 44, 3], [84, 54, 40, 3]]} />
      <P c={s.lamp} b={[[118, 34, 20, 3], [68, 54, 10, 3]]} />
    </>
  ),
  agent: (
    <>
      <P c={s.paper} b={[[0, 0, 176, 88]]} />
      <P c={s.wash} b={[[84, 10, 78, 18]]} />
      <P c={s.blue} b={[[92, 17, 58, 4]]} />
      <P c={s.night} b={[[14, 34, 14, 14]]} />
      <P c={s.lamp} b={[[18, 38, 2, 6], [20, 41, 4, 3]]} />
      <P c={s.grey} b={[[36, 36, 84, 4], [36, 44, 66, 4]]} />
      <P c={s.ok} b={[[36, 54, 5, 5]]} />
      <P c={s.ink} b={[[46, 55, 44, 3]]} />
      <P c={s.line} b={[[14, 67, 148, 14]]} />
      <P c={s.paper} b={[[15, 68, 146, 12]]} />
      <P c={s.lamp} b={[[150, 70, 8, 8]]} />
    </>
  ),
  sqlite: (
    <>
      <P c={s.paper} b={[[0, 0, 176, 88]]} />
      <P c={s.band} b={[[12, 12, 152, 14]]} />
      <P c={s.wash} b={[[12, 40, 152, 12]]} />
      <P c={s.line} b={[[12, 11, 152, 1], [12, 26, 152, 1], [12, 39, 152, 1], [12, 52, 152, 1], [12, 65, 152, 1], [12, 78, 152, 1], [12, 11, 1, 68], [48, 11, 1, 68], [112, 11, 1, 68], [163, 11, 1, 68]]} />
      <P c={s.ink} b={[[18, 17, 14, 3], [54, 17, 30, 3], [118, 17, 22, 3]]} />
      <P c={s.grey} b={[[18, 31, 8, 3], [54, 31, 44, 3], [118, 31, 28, 3], [18, 57, 8, 3], [54, 57, 38, 3], [118, 57, 32, 3], [18, 70, 8, 3], [54, 70, 48, 3], [118, 70, 20, 3]]} />
      <P c={s.blue} b={[[18, 44, 8, 3], [54, 44, 34, 3], [118, 44, 24, 3]]} />
    </>
  ),
  notes: (
    <>
      <P c={s.band} b={[[0, 0, 176, 88]]} />
      <P c={s.line} b={[[35, 9, 106, 79]]} />
      <P c={s.paper} b={[[36, 10, 104, 78]]} />
      <P c={s.leaf} b={[[48, 20, 8, 8]]} />
      <P c={s.ink} b={[[60, 21, 48, 6]]} />
      <P c={s.grey} b={[[48, 36, 78, 3], [48, 43, 66, 3], [60, 56, 50, 3], [60, 66, 40, 3], [60, 76, 54, 3]]} />
      <P c={s.ok} b={[[48, 54, 7, 7], [48, 64, 7, 7]]} />
      <P c={s.line} b={[[48, 74, 7, 7]]} />
    </>
  ),
};

export function Shot({ name }: { name: ShotName }) {
  return (
    <svg className={s.shot} viewBox="0 0 176 88" preserveAspectRatio="xMidYMid slice" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      {isPage(name) ? PAGE_SHOTS[name].map(([c, b], i) => <P key={i} c={s[c]} b={b} />) : SHOTS[name]}
    </svg>
  );
}
const isPage = (name: ShotName): name is PageShotName => Object.hasOwn(PAGE_SHOTS, name);

/** The frame of both cards: the look's corner, and the states of the grid's row. */
function Face({ className, children }: { className: string | undefined; children: ReactNode }) {
  const row = useContext(PickCardRow);
  return (
    <span className={className} {...useCardCut()} data-card-ring="" data-hovered={row?.hovered || undefined} data-focus-visible={row?.focusVisible || undefined}>
      <CardEdge ring />
      {children}
    </span>
  );
}

/** The picture, then the name and what it is for. */
export function ShotCard({ shot, name, words }: { shot: ShotName; name: string; words?: string | undefined }) {
  return (
    <Face className={s.card}>
      <span className={s.frame}><Shot name={shot} /></span>
      <span className={s.name}>{name}</span>
      {words && <span className={s.words}>{words}</span>}
    </Face>
  );
}

/** A small sign, and beside it the name with one short line. */
export function RowCard({ mark, name, words }: { mark: ReactNode; name: string; words?: ReactNode }) {
  return (
    <Face className={s.row}>
      <span className={s.mark}>{mark}</span>
      <span className={s.lines}>
        <span className={s.rowName}>{name}</span>
        {words ? <span className={s.rowWords}>{words}</span> : null}
      </span>
    </Face>
  );
}
