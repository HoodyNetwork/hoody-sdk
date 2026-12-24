// LinkRows in the terminal: the same list, one line each: the icon's mark, the words as a link, then the muted note.
import type * as Web from './LinkRows';
import { Box, Text } from '../../term/prim';
import { Link } from '../controls/Link';
import { Icon } from '../icons';

export type { LinkRow, LinkRowsProps } from './LinkRows';

/** Terminal LinkRows — a short list of places to go. */
export const LinkRows: typeof Web.LinkRows = ({ label, rows }) => (
  <Box dir="column" shrink={0} sem={{ role: 'list', name: label }}>
    {rows.map((r) => (
      <Box key={r.id} dir="row" gap={1} gapY={0} wrap shrink={0} sem={{ role: 'listitem' }}>
        <Icon name={r.icon} />
        <Link variant="plain" href={r.href}>{r.label}</Link>
        {r.note !== undefined && <Text colour="muted">{r.note}</Text>}
      </Box>
    ))}
  </Box>
);
