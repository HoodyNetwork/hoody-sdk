// Outline in the terminal: the whole conversation or its results only. The list to jump by needs measured places of a page; here the
// log is walked with the keys.
import type * as Web from './Outline';
import { TextButton } from '../controls/Link';
import { useStrings } from '../strings';
import { Box, Text } from '../../term/prim';
import strings from './chat.strings.en.json';

export type { OutlineItem } from './Outline';

export const OUTLINE_SHOW: typeof Web.OUTLINE_SHOW = 'chat-outline-show';
/** Nothing is hidden here that a menu could offer. */
export const outlineHides: typeof Web.outlineHides = () => false;
export const useOutlineHides: typeof Web.useOutlineHides = () => false;

/** Terminal Outline — how much of the chat is shown. */
export const Outline: typeof Web.Outline = ({ items, short, onShort }) => {
  const t = useStrings(strings);
  if (items.length === 0) return null;
  return (
    <Box dir="row" gap={2} shrink={0} sem={{ role: 'group', name: t('outline.view') }}>
      <Text colour="muted">{short ? t('outline.results') : t('outline.full')}</Text>
      <TextButton onPress={() => onShort(!short)}>{short ? t('outline.full') : t('outline.results')}</TextButton>
    </Box>
  );
};
