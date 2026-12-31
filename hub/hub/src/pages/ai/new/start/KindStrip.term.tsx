// The two tabs of the page "New" in the terminal: the kit's strip, and under it what both of them are, a line each. No figures.
import { Tabs, useStrings } from '@kit';
import { Box, Text } from '@term/prim';
import type * as Web from './KindStrip';
import strings from './start.strings.en.json';

export const KINDS: typeof Web.KINDS = ['bot', 'agent'];

export const KindStrip: typeof Web.KindStrip = ({ kind, onChoose, isDisabled }) => {
  const t = useStrings(strings);
  return (
    <Box dir="column">
      <Tabs label={t('kind')} value={kind} onChange={onChoose} items={KINDS.map((k) => ({ id: k, label: t(`kind.${k}`), isDisabled }))} />
      {KINDS.map((k) => <Text key={k}>{`${t(`kind.${k}`)}${k === 'bot' ? ` (${t('kind.bot.advised')})` : ''}:\u0020${t(`kind.${k}.says`)}`}</Text>)}
    </Box>
  );
};
