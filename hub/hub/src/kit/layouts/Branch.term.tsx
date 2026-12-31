import type * as Web from './Branch';
import { Box, Text } from '../../term/prim';

export const Branch: typeof Web.Branch = ({ label, children }) => <Box dir="column"><Text>{label}</Text>{children}</Box>;
