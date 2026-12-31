// What stands on the three shelves of Knowledge: manuals (skills), a sheet on a clipboard (instructions), a cabinet of cards (memory).
// Five muted tones with the light from the left, and the yellow once per drawing. Decoration: the tile's words carry the meaning.
import type { KnowledgeKind } from './kinds';

type Tone = 'K' | 'D' | 'M' | 'L' | 'P' | 'W' | 'G' | 'Y';
type Rect = readonly [Tone, number, number, number, number];

const TONES: Record<Tone, string> = { K: '#20242e', D: '#39425c', M: '#5d6c96', L: '#94a4cd', P: '#d9dfee', W: '#f6f4ea', G: '#b9b6a6', Y: '#eeff22' };

const box = (x: number, y: number, w: number, h: number, fill: Tone, lit: Tone, dark: Tone): Rect[] =>
  [['K', x, y, w, h], [fill, x + 1, y + 1, w - 2, h - 2], [lit, x + 1, y + 1, 1, h - 2], [dark, x + w - 2, y + 1, 1, h - 2]];
// The board runs on past the drawing on both sides, so it reaches the edges of a wide tile.
const BOARD: readonly Rect[] = [['L', -400, 40, 932, 1], ['M', -400, 41, 932, 2], ['D', -400, 43, 932, 1]];
const spine = (x: number, w: number, h: number, fill: Tone, lit: Tone, dark: Tone, band: Tone = 'P'): Rect[] =>
  [...box(x, 40 - h, w, h, fill, lit, dark), [band, x + 2, 40 - h + 4, w - 4, 3], [lit, x + 2, 35, w - 4, 1]];
const drawer = (x: number, y: number, open = false): Rect[] =>
  [...box(x, y, 22, 10, open ? 'L' : 'M', open ? 'P' : 'L', 'D'), ['W', x + 6, y + 2, 10, 3], ['K', x + 8, y + 7, 6, 1]];
const point = (y: number, i: number): Rect[] =>
  [['K', 55, y - 1, 4, 4], [i ? 'W' : 'Y', 56, y, 2, 2], ['D', 62, y, 14 - i * 2, 1], ['L', 62, y + 2, 9 + i * 2, 1]];

const DRAWN: Record<KnowledgeKind, readonly Rect[]> = {
  skills: [
    ...BOARD,
    ...spine(22, 9, 26, 'M', 'L', 'D'), ...spine(31, 7, 22, 'D', 'M', 'K'), ...spine(38, 10, 29, 'L', 'P', 'M', 'W'), ...spine(48, 8, 24, 'M', 'L', 'D'),
    ...spine(60, 9, 31, 'D', 'M', 'K', 'Y'), ...spine(69, 8, 26, 'M', 'L', 'D'), ...spine(77, 7, 20, 'L', 'P', 'M', 'W'),
    ...box(88, 34, 24, 6, 'M', 'L', 'D'), ['P', 92, 36, 8, 2], ...box(90, 28, 20, 6, 'D', 'M', 'K'), ['P', 94, 30, 6, 2],
  ],
  instructions: [
    ...BOARD,
    ...box(48, 5, 36, 35, 'D', 'M', 'K'), ['K', 51, 9, 30, 29], ['W', 52, 10, 28, 27], ['G', 79, 10, 1, 27], ['G', 52, 36, 28, 1],
    ['K', 58, 3, 16, 6], ['L', 59, 4, 14, 4], ['P', 59, 4, 14, 1], ['K', 65, 5, 2, 2],
    ...point(15, 0), ...point(21, 1), ...point(27, 2),
    ['K', 92, 36, 20, 4], ['M', 93, 37, 14, 2], ['L', 93, 37, 14, 1], ['W', 107, 37, 3, 2], ['K', 110, 37, 1, 2],
    ['K', 24, 30, 12, 10], ['M', 25, 31, 10, 8], ['L', 25, 31, 2, 8], ['K', 36, 32, 3, 5], ['D', 25, 31, 10, 1],
  ],
  memory: [
    ...BOARD,
    ['K', 41, 7, 50, 33], ['D', 42, 8, 48, 32], ['M', 42, 8, 48, 1],
    ...drawer(43, 9), ...drawer(67, 9), ...drawer(43, 19), ...drawer(67, 29), ...drawer(43, 29),
    ['K', 65, 13, 26, 10], ['W', 67, 14, 20, 7], ['G', 67, 16, 20, 1], ['W', 69, 11, 16, 4], ['K', 68, 10, 18, 1], ['Y', 71, 11, 5, 3], ['G', 78, 12, 6, 1],
    ...drawer(66, 19, true), ['K', 65, 19, 1, 11], ['K', 88, 19, 1, 11],
  ],
};

export function ShelfDrawing({ kind, className }: { kind: KnowledgeKind; className?: string }) {
  return (
    <svg className={className} viewBox="20 0 94 44" preserveAspectRatio="xMidYMax meet" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
      {DRAWN[kind].map(([tone, x, y, width, height], i) => <rect key={i} fill={TONES[tone]} x={x} y={y} width={width} height={height} />)}
    </svg>
  );
}
