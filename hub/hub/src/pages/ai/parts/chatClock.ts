// The clock of the chat lists: one for all computers. Each computer's chats have a reader of their own (AllReads.tsx); with a clock
// each, eight of them drew the page eight times in every STATE_MS, one after the other.
import { useNow } from '@kit/hooks';
import { STATE_MS } from './data.pure';

/** The time now (epoch ms), moving every STATE_MS, for all lists in the same moment. One that is opened or comes back has the time at once. */
export const useChatClock = (): number => useNow(true, STATE_MS, true);
