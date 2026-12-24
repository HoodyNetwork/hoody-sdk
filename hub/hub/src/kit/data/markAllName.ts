// The words of a message list's one marking press, "Mark all read (25)": the button (MarkAllRead, web and terminal) and
// the view menu's item (DataTable, when its toolbar has no room for the button) say the same.
import { formatNumber } from '../format';
import { useStrings } from '../strings';
import strings from './MessageRows.strings.en.json';

export function useMarkAllName(count: number, label: string | undefined): string {
  const t = useStrings(strings);
  const n = formatNumber(count);
  return label === undefined ? t('messages.markAll', { n }) : t('messages.markAllOf', { label, n });
}
