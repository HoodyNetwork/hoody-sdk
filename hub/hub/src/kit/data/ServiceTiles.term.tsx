// ServiceTiles in the terminal: the same list, one line each: the name as a button, then its muted line. A terminal has no marks.
import type * as Web from './ServiceTiles';
import { Box, Text } from '../../term/prim';
import { Button } from '../controls/Button';

export type { ServiceTile, ServiceTilesProps } from './ServiceTiles';

/** Terminal ServiceTiles — services to choose from. */
export const ServiceTiles: typeof Web.ServiceTiles = ({ label, items, layout = 'over', onPress }) => (
  <Box dir="column" shrink={0} sem={{ role: 'list', name: label }}>
    {items.map((x) => (
      <Box key={x.id} dir="row" gap={1} gapY={0} wrap shrink={0} sem={{ role: 'listitem' }}>
        <Button literal variant="ghost" isDisabled={!!x.isDisabled} onPress={() => onPress(x.id)}>{x.name}</Button>
        {layout === 'beside' && x.line ? <Text colour="muted">{x.line}</Text> : null}
      </Box>
    ))}
  </Box>
);
