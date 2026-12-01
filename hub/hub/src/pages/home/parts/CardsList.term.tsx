// The Customize drawer's list of cards in the terminal. The drawer holds this one list (no web widget can be added
// there) and its own title names it, so no section heading or rule is stacked under the drawer's. Under the list, one
// faint line says the keys that work in it.
import { EmptyState, useStrings } from '@kit';
import { Box, Text } from '@term/prim';
import { OrderList } from '../widgets';
import strings from '../strings.en.json';
import type * as Web from './CardsList';

export const CardsList: typeof Web.CardsList = ({ all, hiddenKeys, onToggle, onMove, onMoveTo }) => {
  const t = useStrings(strings);
  if (all.length === 0) return <EmptyState size="sm" icon="sliders" title={t('customize.none')} />;
  return (
    <Box dir="column" shrink={0}>
      <OrderList all={all} hiddenKeys={hiddenKeys} onToggle={onToggle} onMove={onMove} onMoveTo={onMoveTo} />
      <Text colour="faint">{t('customize.keys.term')}</Text>
    </Box>
  );
};
