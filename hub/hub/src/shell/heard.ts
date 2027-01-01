// Whether everything that can need the person has answered: the chats and Bots of every running computer, the notices and Billing. One
// answer for every sentence that says there is nothing (kit/states/HeardLine.tsx). Pages reach it through kit/heard.ts.
import type { Heard } from '@kit/states/heardWords';
import { useStrings } from '@kit/strings';
import { useChatsUnheard, useShellData } from './context';
import strings from './strings.en.json';

/** The chats and Bots. `unasked`: the computers past those that are read are named too. */
function useChatsHeard(unasked: boolean): Heard {
  const t = useStrings(strings);
  const { computers, computersRead, computersMore, counting, chatsAtLeast, botsWaitingAtLeast } = useShellData();
  const chats = useChatsUnheard();
  return {
    reading: !!counting || chats.asking,
    unread: [
      // Without their list nobody knows which computers there are, so none of them has a name. `counting` is the wait for a list that is
      // on its way; one that is still not there after it, or is asked for again after it failed, is not known either.
      ...(computersRead === 'unknown' || (computersRead === 'loading' && !counting) ? [t('bottom.computers')] : []),
      ...computers.filter((c) => chats.unread.includes(c.id) || (unasked && chats.unasked.includes(c.id))).map((c) => c.name),
    ],
    unsure: !!chatsAtLeast || !!botsWaitingAtLeast || !!computersMore,
  };
}

/** Of who works. */
export const useWorkHeard = (): Heard => useChatsHeard(true);

/** Which computers do not answer, for a sentence about the computers themselves: how many chats and Bots there are is not its matter. */
export function useAnswersHeard(): Pick<Heard, 'reading' | 'unread'> {
  const { reading, unread } = useChatsHeard(false);
  return { reading, unread };
}

/** Of what needs the person. With more computers than are read nothing is said: it would stand there for good, and nothing is wrong. */
export function useHeard(): Heard {
  const t = useStrings(strings);
  const { bellCounting, noticesUnread, dueUnknown } = useShellData();
  const chats = useChatsHeard(false);
  return {
    ...chats,
    reading: chats.reading || !!bellCounting,
    unread: [...chats.unread, ...(noticesUnread ? [t('top.notifications')] : [])],
    dueUnread: !!dueUnknown,
  };
}
