// The level cards' row in the terminal: the kit grid's columns (three become two under 75 cells, one under 60), each
// card at its own height and top-aligned, so a short card never stretches to the row's tallest.
import { Box, useBoxSize } from '@term/prim';
import { Children } from 'react';
import type * as Web from './TierRow';

const GAP = 2;
const TWO_BELOW = 75;
const ONE_BELOW = 60;

export const TierRow: typeof Web.TierRow = ({ columns, children }) => {
  const [size, onSize] = useBoxSize();
  const items = Children.toArray(children);
  const width = size?.width ?? 0;
  const n = width <= 0 || items.length <= 1 ? 1 : width < ONE_BELOW ? 1 : columns === 3 && width < TWO_BELOW ? 2 : columns;
  const lines: (typeof items)[] = [];
  for (let i = 0; i < items.length; i += n) lines.push(items.slice(i, i + n));
  return (
    <Box dir="column" gap={1} shrink={0} width="100%" onSize={onSize}>
      {lines.map((line, y) => (
        <Box key={y} dir="row" gap={GAP} shrink={0} align="start">
          {/* Three columns at two: a lone last card takes the whole row, as the kit grid gives it. */}
          {Array.from({ length: columns === 3 && n === 2 && line.length === 1 ? 1 : n }, (_, x) => (
            <Box key={x} dir="column" grow={1} basis={0} shrink={1} minWidth={0}>
              {line[x] ?? null}
            </Box>
          ))}
        </Box>
      ))}
    </Box>
  );
};
