// MessageFrom in the terminal: the door in words ("Telegram, Team"), quiet, where the web has the app's sign.
import { Text } from '@term/prim';
import { useStrings } from '@kit';
import strings from '../strings.en.json';
import type * as Web from './MessageFrom';
import { doorWord, useChatPlace } from './messageFromWords';

export const MessageFrom: typeof Web.MessageFrom = ({ from }) => <>{from.map((f, i) => <One key={i} from={f} />)}</>;

function One({ from }: { from: Parameters<typeof Web.MessageFrom>[0]['from'][number] }) {
  const t = useStrings(strings);
  const place = useChatPlace(from);
  const app = doorWord(t, from);
  return <Text colour="muted">{place?.kind === 'group' && place.name ? t('from.short', { app, chat: place.name }) : app}</Text>;
}
