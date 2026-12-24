// What a choice changed, in the terminal: words nobody sees take no row. The kit's StatusLine keeps one, which with the
// blank rows around it stood as three empty rows between the billing term and the plans.
import { Box } from '@term/prim';
import type * as Web from './Announced';

/** Terminal Announced: a status an agent reads by name, out of the flow. */
export const Announced: typeof Web.Announced = ({ words }) =>
  words === null ? <></> : <Box width={0} height={0} raw={{ position: 'absolute', top: 0, left: 0 }} sem={{ role: 'status', name: words }} />;
