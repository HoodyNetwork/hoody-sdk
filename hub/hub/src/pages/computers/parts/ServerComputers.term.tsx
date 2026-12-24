// The computers on one server in the terminal: on one wrapping line, three cells apart, each its colour, its link and its
// state in words, as in every computer row. A line a computer pushed the server's facts off a 24-row screen once it held
// a dozen.
import { ComputerLetter, ComputerStatePill, Link, useStrings } from '@kit';
import { Box } from '@term/prim';
import strings from '../strings.en.json';
import { computerRowOf } from './computerRow';
import type * as Web from './ServerComputers';

export const ServerComputers: typeof Web.ServerComputers = ({ computers }) => {
  const t = useStrings(strings);
  return (
    <Box dir="row" wrap gapX={3} shrink={0} sem={{ role: 'list' }}>
      {computers.map(computerRowOf).map((c) => (
        <Box key={c.id} dir="row" gap={1} shrink={0} sem={{ role: 'listitem' }}>
          <Box shrink={0}><ComputerLetter name={c.name} color={c.color} /></Box>
          <Link variant="nav" href={c.href}>{`${c.name} ${t('nav.more')}`}</Link>
          <ComputerStatePill state={c.state} />
        </Box>
      ))}
    </Box>
  );
};
