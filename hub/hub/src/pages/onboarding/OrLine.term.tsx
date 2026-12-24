// The "or" line in the terminal: the word between two short rules on a line of its own, as the log list marks a day.
import { Text } from '@term/prim';
import type * as Web from './OrLine';

export const OrLine: typeof Web.OrLine = ({ children }) => <Text colour="muted" sem={{ role: 'text', name: children }}>{`── ${children} ──`}</Text>;
