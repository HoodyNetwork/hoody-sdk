// Limits in the terminal: the figure with its words and the kit's own bar after it; a list has one line for each name.
import { Box } from '@term/prim';
import { Link } from '../controls/Link';
import { StatusPill } from '../data/Display';
import { Meter } from '../widgets/Widgets';
import type * as Web from './Gauges';
import { Reading, Rows, ThingRow } from './parts';

export type { GaugeBar, GaugeProps, GaugeRow } from './Gauges';

/** The warning colour of a limit: from 90 % on, unless being full is normal. */
export const gaugeTone: typeof Web.gaugeTone = ({ share, calm }) => (!calm && share >= 90 ? 'warn' : undefined);

/** Terminal Bar — show the kit's own bar. */
export const Bar: typeof Web.Bar = (bar) => <Meter value={bar.share} label={bar.says} words={bar.says} tone={gaugeTone(bar) ?? 'neutral'} />;

/** Terminal Gauges — list a few limits, one under the other. */
export const Gauges: typeof Web.Gauges = ({ children, items, label }) => <Rows label={label}>{items?.map(({ id, ...x }) => <Gauge key={id} {...x} />)}{children}</Rows>;

/** Terminal Gauge — show how much of a limit is used. */
export const Gauge: typeof Web.Gauge = ({ value, of, label, warns, href, share, ...bar }) => (
  <Box dir="row" wrap gapX={2} shrink={0} sem={{ role: 'listitem' }}>
    <Reading value={value} of={of} label={href && typeof label === 'string' ? <Link href={href} variant="plain">{label}</Link> : label} {...(share !== undefined && gaugeTone({ ...bar, share }) ? { tone: 'warn' as const } : {})} />
    {warns && <StatusPill tone="warn" dot>{warns}</StatusPill>}
    {share !== undefined && <Bar {...bar} share={share} />}
  </Box>
);

/** Terminal GaugeRows — list names with their amounts and bars. */
export const GaugeRows: typeof Web.GaugeRows = ({ items, label }) => (
  <Rows label={label}>
    {items.map(({ id, name, line, amount, bar, state, href }) => <ThingRow key={id} name={name} line={line} {...(href ? { href } : {})} end={<>{state}{amount} {bar && <Bar {...bar} />}</>} />)}
  </Rows>
);
