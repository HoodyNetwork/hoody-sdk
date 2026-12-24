// The summary above the computers list, in the terminal: ONE line (wrapping when the screen is narrow) in place of the
// kit StatStrip's three rows (label, number, detail). At 80x24 those rows left room for three computers on the first
// screen. Same words and numbers as the web strip: "Computers 8 · 4 running · 2 stopped · 1 failed · 1 starting    Servers 3".
// A label is never followed by a bare second number ("8 4 running"): the detail is joined with " · ".
import { UpgradeLink, useStrings } from '@kit';
import type { ReactNode } from 'react';
import { Box, Text } from '@term/prim';
import { links as billingLinks } from '../../billing/links';
import { serverKey, stripSplit } from '../logic';
import strings from '../strings.en.json';
import type * as Web from './StatStrip';
import { slotsOf, slotsUpgrade } from './upgrade';
import { useStripServers } from './useStripServers';

/** Between the counts of a detail in words (logic.ts stripSplit). */
const SEP = ' · ';

/** One count and what it splits into. Never wider than the pane (Agent open beside the list leaves it about 46 cells):
 *  a detail in words wraps between its counts, each count with its state ("· 1 starting"); the label and its number are
 *  one piece and never break. */
function Stat({ label, value, detail }: { label: string; value: string | number; detail?: ReactNode }) {
  return (
    <Box dir="row" wrap gapX={1} shrink={1} minWidth={0} maxWidth="100%">
      <Box dir="row" gapX={1} shrink={0}>
        <Text colour="muted" shrink={0}>{label}</Text>
        <Text bold shrink={0}>{String(value)}</Text>
      </Box>
      {typeof detail === 'string'
        ? detail.split(SEP).map((part) => <Text key={part} colour="muted" shrink={0}>{`· ${part}`}</Text>)
        : detail === undefined ? null : <Box dir="row" gapX={1} shrink={1} minWidth={0}><Text colour="muted" shrink={0}>·</Text>{detail}</Box>}
    </Box>
  );
}

export const StatStrip: typeof Web.StatStrip = ({ computers, servers }) => {
  const t = useStrings(strings);
  // Servers counted by id: a row's server name is the machine's, which every paid plan's server on it shares. A row
  // that names no server of its own (serverKey '') is not a server.
  const names = new Set(computers.map(serverKey).filter((k) => k !== ''));
  // The rows given plus each live paid plan's server (the servers list never holds one), so its slots count too.
  const rows = useStripServers(servers);
  const up = slotsUpgrade(rows);
  const slots = slotsOf(rows);
  return (
    <Box dir="row" wrap gapX={4} gapY={0} shrink={0} sem={{ role: 'group', name: t('strip.label') }}>
      <Stat label={t('strip.computers')} value={computers.length} detail={stripSplit(computers, t)} />
      <Stat label={t('strip.servers')} value={names.size} />
      {slots.max > 0 ? (
        <Stat
          label={t('strip.slots')}
          value={t('srv.capOf', { used: slots.used, max: slots.max })}
          detail={up.available === 'none' ? undefined : <UpgradeLink available={up.available} prominence={up.prominence} href={billingLinks.plans} label={t('srv.upgrade')} />}
        />
      ) : null}
    </Box>
  );
};
