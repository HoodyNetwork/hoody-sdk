import { hostEnv } from '@core';
import { usePresentation, type Presentation } from '@kit';

/** Cards or List for Computers, Servers and Projects: one remembered choice, Cards until one is made. The third says whether cards
 *  are drawn: the terminal draws rows for either choice, so what a card has as a button belongs in the row's menu there. */
export function useMachinesView(): [Presentation, (p: Presentation) => void, boolean] {
  const [present, set] = usePresentation('machines', 'cards');
  return [present, set, present === 'cards' && hostEnv().browserPage === true];
}
