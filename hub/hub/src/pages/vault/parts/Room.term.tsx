// How much is stored here, and how full the account's vault storage is, in the terminal: one row under the entries, so both stay
// in view on a small screen. It asks for the person only when little room is left.
import { formatBinaryBytes, useStrings } from '@kit';
import { StateWord, gaugeTone } from '@kit/look';
import { Box, Text } from '@term/prim';
import strings from '../strings.en.json';
import type * as Web from './Room';

/** Terminal Room — show how full the vault's storage is. */
export const Room: typeof Web.Room = ({ stats, name }) => {
  const t = useStrings(strings);
  const used = t('room.used', { percent: Math.round(stats.usedPercent), limit: stats.limitMb });
  return (
    <Box dir="row" wrap gapX={2} shrink={0}>
      <Text colour="muted">{t('room.list', { name, count: stats.totalKeys, size: formatBinaryBytes(stats.totalBytes) })}</Text>
      {gaugeTone({ share: stats.usedPercent }) ? <StateWord tone="wait" label={used} /> : <Text colour="muted">{used}</Text>}
    </Box>
  );
};
