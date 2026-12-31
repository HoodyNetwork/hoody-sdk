// The terminal draws no picture: the words and the way on stand alone.
import type * as Web from './WaitingScreen';
import { Box } from '@term/prim';

export type { WaitingScreenProps } from './WaitingScreen';

export const WaitingScreen: typeof Web.WaitingScreen = ({ children }) => <Box dir="column" gap={1} shrink={0}>{children}</Box>;
