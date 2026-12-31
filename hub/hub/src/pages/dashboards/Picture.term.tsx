// A dashboard's picture in the terminal: the names of its first tiles in one sentence. The web draws where each stands and what
// kind it is as small shapes, which left names with empty places under them here.
import { Box, Text } from '@term/prim';
import type * as Web from './Picture';

export type { Kind, Shape } from './Picture';

export const Picture: typeof Web.Picture = ({ shapes }) => {
  const names = shapes.map((x) => x.title).filter((x): x is string => !!x);
  return names.length ? <Box dir="column" shrink={0}><Text colour="muted">{names.join(' · ')}</Text></Box> : <></>;
};
