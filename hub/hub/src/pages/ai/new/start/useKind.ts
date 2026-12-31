// Which of the two is made on the page "New": a Bot or an agent's chat. The address says it (`make`). Without it the page is New chat, as
// for everything in the Hub that leads to a new chat. `last` is what the menu's "New" asks for: the one the person chose last in this
// browser, a Bot while nobody has chosen; the address then names it.
import { usePageLink, useSearchParam, useStoredPaneFlag } from '@kit';
import { useEffect } from 'react';

export type Kind = 'agent' | 'bot';

export function useKind(): { kind: Kind; /** False where this Hub shows no Bots: there is nothing to choose. */ both: boolean; choose: (kind: Kind) => void } {
  const both = usePageLink('bots') !== null;
  const [make, setMake] = useSearchParam('make');
  const [wasAgent, setWasAgent] = useStoredPaneFlag('ai-new-agent', 'fold');
  const isBot = both && (make === 'bot' || (make === 'last' && !wasAgent));
  const kind: Kind = isBot ? 'bot' : 'agent';
  useEffect(() => {
    if (make === 'last') setMake(kind, { replace: true, keepScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per address
  }, [make]);
  return {
    kind, both,
    choose: (next) => {
      setWasAgent(next === 'agent');
      setMake(next, { replace: true, keepScroll: true });
    },
  };
}
