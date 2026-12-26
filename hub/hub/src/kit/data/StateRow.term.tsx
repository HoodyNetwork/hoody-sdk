// StateRow in the terminal: one line, the name first, then its state and its facts; what waits on the person wraps on lines of
// its own under it, and so do the row's own lines.
import type * as Web from './StateRow';
import { Box, Text } from '@term/prim';
import { Icon } from '../icons';
import { ActionControl } from '../layouts/anatomy/ActionBar';
import { StatusPill } from './Display';
import { Flow } from './termFlow';

export type { StateRowProps } from './StateRow';

/** Terminal StateRow — a thing's name, state and facts on one line. */
export const StateRow: typeof Web.StateRow = ({ icon, iconLabel, name, state, tone = 'neutral', live = false, waits = false, facts = [], why = [], still = false, children, action }) => (
  <Box dir="column" shrink={0}>
    <Box dir="row" gap={1} shrink={0}>
      <Icon name={icon} size="lg" {...(iconLabel !== undefined ? { label: iconLabel } : {})} />
      {typeof name === 'string' ? <Text truncate bold={!still} {...(still ? { colour: 'muted' as const } : {})}>{name}</Text> : name}
      {state !== undefined && <StatusPill tone={tone} {...(waits ? { icon: 'warn' as const } : { dot: true, live })}>{state}</StatusPill>}
      {facts.map((fact, i) => (fact === null || fact === undefined || fact === '' || fact === false ? null : <Box key={i} shrink={1}>{typeof fact === 'string' ? <Text truncate colour="muted">{fact}</Text> : fact}</Box>))}
      {action !== undefined && <ActionControl action={action} variant="secondary" size="sm" />}
    </Box>
    {why.map((line) => <Flow key={line}>{line}</Flow>)}
    {children}
  </Box>
);
