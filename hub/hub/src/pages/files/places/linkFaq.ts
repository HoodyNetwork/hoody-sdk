import type { FaqItem } from '@kit';
import type { FaqId } from '../faq';

/** The page's questions, each answer that names a place with the way there. Beside the list of places alone: the page without it, and
 *  the terminal, have no address for these places. */
export const linkFaq = (items: readonly FaqItem[], to: Partial<Record<FaqId, NonNullable<FaqItem['action']>>>): FaqItem[] =>
  items.map((x) => { const action = to[x.id as FaqId]; return action ? { ...x, action } : x; });
