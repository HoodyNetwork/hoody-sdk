// CountTiles in the terminal: one press per count, on as many lines as they need. The count and its words are the press, the
// note is the quiet text after it, and what a press does is its description, as on the web.
import { registerInlineIdText } from '@term/kit';
import { Box, Text } from '@term/prim';
import { useEffect, useId } from 'react';
import type * as Web from './CountTiles';
import { Button } from '../controls/Button';
import { formatNumber } from '../format';

export type { CountTile, CountTilesProps } from './CountTiles';

function Tile({ tile: x }: { tile: Web.CountTile }) {
  const id = useId();
  useEffect(() => registerInlineIdText(id, x.does), [id, x.does]);
  const words = `${formatNumber(x.count)} ${x.label}`;
  return (
    <Box dir="row" gap={1} shrink={0}>
      <Button literal size="sm" chip={false} pressed={x.isOn} aria-describedby={id} onPress={x.onPress} isDisabled={x.isDisabled} disabledReason={x.disabledReason}>
        {words}
      </Button>
      {x.note && <Text colour="muted">{x.note}</Text>}
    </Box>
  );
}

/** Terminal CountTiles: up to four counts over a list, each a press that shows what it counts. */
export const CountTiles: typeof Web.CountTiles = ({ label, items }) => (
  <Box dir="row" gap={2} wrap shrink={0} sem={{ role: 'group', name: label }}>
    {items.map((x) => <Tile key={x.id} tile={x} />)}
  </Box>
);
