// "Pick atlas": makes a chat's own computer the one in the top bar, beside a message box's note that asks for exactly that (an agent
// can be signed in only while its computer is picked there). One press does what the sentence says, and the person stays on the page.
// Nothing is drawn when that computer is the picked one already, or is not in the top bar's list (another realm's): the sentence
// stands alone then.
import type { ReactElement } from 'react';
import { TextButton } from '../controls/Link';
import { useShellData } from '../hooks';
import { useStrings } from '../strings';
import strings from './Conversation.strings.en.json';

/** The button that picks the computer `id` in the top bar. */
export function PickComputer({ id }: { id: string }): ReactElement | null {
  const t = useStrings(strings);
  const { computers, computerId, setComputer } = useShellData();
  const it = computers.find((c) => c.id === id);
  if (!it || !setComputer || computerId === id) return null;
  return <TextButton literal onPress={() => setComputer(id)}>{t('agent.pickComputer', { computer: it.name })}</TextButton>;
}
