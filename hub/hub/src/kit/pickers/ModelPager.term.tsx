// ModelPager in the terminal: Previous · range · Next on one row; the buttons are disabled at the ends.
import type * as Web from './ModelPager';
import { Box, Text } from '../../term/prim';
import { Button } from '../controls/Button';

export type { ModelPagerProps } from './ModelPager';

export const ModelPager: typeof Web.ModelPager = ({ pg, navLabel, range, prev, next, onPage, idBase }) => (
  <Box dir="row" gap={2} shrink={0} sem={{ role: 'navigation', name: navLabel }}>
    <Button variant="ghost" size="sm" {...(idBase ? { id: `${idBase}-prev` } : {})} isDisabled={!pg.hasPrev} onPress={() => onPage(pg.page - 1)}>{prev}</Button>
    <Text colour="muted">{range}</Text>
    <Button variant="ghost" size="sm" {...(idBase ? { id: `${idBase}-next` } : {})} isDisabled={!pg.hasNext} onPress={() => onPage(pg.page + 1)}>{next}</Button>
  </Box>
);
