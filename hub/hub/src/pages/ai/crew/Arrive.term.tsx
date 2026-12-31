// Arrive.tsx in the terminal: the way to a new chat as one line. As two parts the arrow fell on a line of its own.
import { Link } from '@kit';
import { Box } from '@term/prim';
import type * as Web from './Arrive';

export const Arrive: typeof Web.Arrive = ({ ask, href }) => <Box dir="row" padX={1}><Link href={href}>{[ask, '→'].join(' ')}</Link></Box>;
