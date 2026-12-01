// An enrolled account's page body in the terminal. Under WALLET_ROW_PX of content the cards stack (Your links first, the
// page's action), so Referral credit would open below the first screen: one credit line goes first, with Available, On
// hold, Owed (only above zero) and the level, each the API's own value (usdText of its string, a dash for none). From
// WALLET_ROW_PX Your links takes the room and the right column holds Referral credit with People you invited under it
// (no void beside the taller wallet); Levels and Monthly follow across the page. While the account does not earn, the
// level is a line in the credit card (CreditCard.term), not a tile of its own.
import { commerceRules } from '@core';
import { useContainerNarrow } from '@kit';
import { Box, Text } from '@term/prim';
import { Fragment } from 'react';
import { BLOCK_GAP, ROW_A, SECTIONS, WALLET_ROW_PX } from '../layout';
import { above0, type Me } from '../logic';
import type * as Web from './EnrolledLayout';
import { levelText } from './LevelLadder';
import type { T } from './types';

export type { EnrolledLayoutProps } from './EnrolledLayout';

/** The right column's width beside Your links: the web's 280 to 340 px column reads too narrow for the credit notes in
 *  cells, so it takes two fifths of the row, within these bounds. */
const SIDE_MIN = 44;
const SIDE_MAX = 64;

function Amount({ label, value, tone }: { label: string; value: string; tone?: 'warn' | 'muted' }) {
  return (
    <Text>
      <Text colour="muted">{label} </Text>
      <Text bold {...(tone ? { colour: tone } : {})}>{value}</Text>
    </Text>
  );
}

/** One line of Referral credit for the first screen: the amounts as the API sends them, never a sum or a guess. */
function CreditLine({ t, me }: { t: T; me: Me }) {
  const c = me.credit;
  // Three blank cells part the amounts: a "·" would read as part of the level ("Referrer · 5%").
  return (
    <Box dir="row" wrap gapX={3} shrink={0}>
      <Amount label={t('credit.available')} value={commerceRules.usdText(c.available)} {...(above0(c.available) ? {} : { tone: 'muted' as const })} />
      <Amount label={t('credit.pending')} value={commerceRules.usdText(c.pending)} />
      {above0(c.owed) && <Amount label={t('credit.owed')} value={commerceRules.usdText(c.owed)} tone="warn" />}
      <Amount label={t('level.title')} value={levelText(t, me)} />
    </Box>
  );
}

export const EnrolledLayout: typeof Web.EnrolledLayout = ({ t, me, earning, links, credit, levels, people, monthly }) => {
  const narrow = useContainerNarrow(WALLET_ROW_PX);
  const gap = BLOCK_GAP;
  const card = (k: (typeof ROW_A)[number]) => (k === 'links' ? links : credit);
  const section = (k: (typeof SECTIONS)[number]) => (k === 'levels' ? levels : k === 'people' ? people : monthly);
  // While the account does not earn, the level is a line in the credit card: no tile of its own.
  const shown = SECTIONS.filter((k) => earning || k !== 'levels');
  if (narrow) {
    return (
      <Box dir="column" gap={gap} shrink={0}>
        <CreditLine t={t} me={me} />
        {ROW_A.map((k) => (
          <Fragment key={k}>{card(k)}</Fragment>
        ))}
        {shown.map((k) => (
          <Fragment key={k}>{section(k)}</Fragment>
        ))}
      </Box>
    );
  }
  return (
    <Box dir="column" gap={gap} shrink={0}>
      <Box dir="row" gap={2} align="start" shrink={0}>
        <Box dir="column" grow={3} shrink={1} basis={0} minWidth={0}>
          {links}
        </Box>
        <Box dir="column" gap={gap} grow={2} shrink={1} basis={0} minWidth={SIDE_MIN} maxWidth={SIDE_MAX}>
          {credit}
          {people}
        </Box>
      </Box>
      {shown.filter((k) => k !== 'people').map((k) => (
        <Fragment key={k}>{section(k)}</Fragment>
      ))}
    </Box>
  );
};
