// The facts on the Your computer card's first line are plain words in a terminal: a faint middle dot sets them apart
// ("atlas ● Running · SG n12 · Up 5d 0h"), where the web has its row gap and shapes.
import { Text } from '@term/prim';
import type * as Web from './FactSep';

export const FactSep = (() => <Text colour="faint">·</Text>) as unknown as typeof Web.FactSep;
