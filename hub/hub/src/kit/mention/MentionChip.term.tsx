// MentionChip.term: a mention in cells: its name and the computer it is on, one to a line. In a sent message's words it stays the text it
// was typed as.
import type * as Web from './MentionChip';
import { Box, Text } from '@term/prim';
import { useStrings } from '../strings';
import { mentionPieces, type Mentioned } from './mention.pure';
import strings from './strings.en.json';

export const useMentionPlace: typeof Web.useMentionPlace = () => {
  const t = useStrings(strings);
  return (m) => (m.kind === 'computer' ? `${t('kind.computer')}: ${m.computer.name}` : `${t(`kind.${m.kind}`)}, ${t('chip.on', { computer: m.computer.name })}: ${m.path ?? m.name}`);
};

export const MentionChip: typeof Web.MentionChip = ({ mention: m }) => {
  const t = useStrings(strings);
  return (
    <Box dir="row" gap={1} shrink={0}>
      <Text colour="blueText">{`@${m.name}`}</Text>
      {m.kind !== 'computer' ? <Text colour="muted">{t('chip.on', { computer: m.computer.name })}</Text> : null}
    </Box>
  );
};

export const MentionChips: typeof Web.MentionChips = ({ list }) => (list.length === 0 ? null : (
  <Box dir="column" shrink={0}>{list.map((m) => <MentionChip key={m.text} mention={m} />)}</Box>
));

export const MentionText: typeof Web.MentionText = ({ words, list }) => mentionPieces(words, list).map((x: string | Mentioned) => (typeof x === 'string' ? x : x.text)).join('');
