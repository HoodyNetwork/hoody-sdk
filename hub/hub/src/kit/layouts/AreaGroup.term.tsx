import type * as Web from './AreaGroup';
import { Box, Text } from '../../term/prim';

export type { AreaGroupProps, AreaGroupRowProps } from './AreaGroup';

export const AreaGroup: typeof Web.AreaGroup = ({ name, count, children }) => <Box dir="column"><Text bold>{count ? `${name} ${count}` : name}</Text>{children}</Box>;
export const AreaGroupRow: typeof Web.AreaGroupRow = ({ name, end }) => <Text>{end ? `${name} ${end}` : name}</Text>;
export const AreaGroupPlain: typeof Web.AreaGroupPlain = ({ title, children }) => <Box dir="column">{title && <Text>{title}</Text>}{children}</Box>;
export const AreaGroupPart: typeof Web.AreaGroupPart = ({ title, children }) => <Box dir="column"><Text>{title}</Text>{children}</Box>;
export const AreaRest: typeof Web.AreaRest = ({ title, children }) => <Box dir="column"><Text>{title}</Text>{children}</Box>;
export const AreaRestRow: typeof Web.AreaRestRow = ({ name, state }) => <Text>{`${name}: ${state}`}</Text>;
