// A short list needs no search, no filters and no count above it: the entries are all in sight. Reading it again then stands in the
// page's head. As soon as there are more, or a search or a filter is set (from a link), the list's own tools are there.
import { IconButton, useStrings, type DataView } from '@kit';
import strings from './cards.strings.en.json';

const FEW = 6;

/** Also while the list is read for the first time: tools that come and go would move the page. */
export const isFew = <T,>(view: DataView<T>): boolean => !view.error && !view.isFiltered && view.q === '' && (view.isLoading || (view.matched > 0 && view.matched <= FEW));

export function ReadAgain({ onPress }: { onPress: () => void }) {
  const t = useStrings(strings);
  return <IconButton icon="reload" label={t('refresh')} onPress={onPress} />;
}
