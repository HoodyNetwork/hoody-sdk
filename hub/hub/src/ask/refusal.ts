// A turn refused on the person's Grok sign-in (logic.ts keeps it as one code): its words and the ways on, for the chat and the dock.
// Nothing here changes the model or takes a paid key by itself: each way is a button to the page where the person decides.
import { providers } from '@core';
import { GROK_USAGE, grokRefusal } from '@kit/pickers/grok';
import type { LineWay } from '@kit/agent/source';
import { links as aiLinks } from '../pages/ai/links';

export const refusalWords = (code: string): string | null => grokRefusal(code)?.text ?? null;

/** `switchHref`: where this chat's own model is changed, where it has such a place. `on`: the chat's computer, where its key or
 *  sign-in belongs. */
export function refusalWays(code: string, switchHref?: string, on?: LineWay['on']): readonly LineWay[] {
  return (grokRefusal(code)?.ways ?? []).map(({ way, label }): LineWay =>
    way === 'model' ? { label, href: switchHref || aiLinks.list, model: true }
      : way === 'usage' ? { label, href: GROK_USAGE }
        : { label, href: aiLinks.connect(providers.XAI), ...(on ? { on } : {}) });
}
