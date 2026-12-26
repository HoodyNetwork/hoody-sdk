// Opens the shell's Ask dock, and remembers that the person has asked (the first-steps "Ask your agent" tick).
// With a question and onStart, the question is sent as the first message of a NEW conversation (the one open before
// stays in Recent, untouched) and onStart hears how that went; without, the dock opens on the current conversation.
// The question is for the computer Home names (`computer`): only that computer's panel takes it. The panel's code loads
// on its first opening, so another computer can be shown before it is taken: the start then ends as not sent, since no
// panel shown would take it.
import { useAskDock, type AskStartOutcome } from '@kit';
import { useEffect, useRef } from 'react';
import { useWidgetPrefs } from './useWidgetPrefs';

export function useAskPrefill(computer?: string): (question: string, onStart?: (o: AskStartOutcome) => void) => void {
  const dock = useAskDock();
  const { setFlag } = useWidgetPrefs();
  const shown = useRef(computer);
  useEffect(() => {
    const was = shown.current;
    shown.current = computer;
    if (!was || was === computer || !dock.draft?.start || dock.draft.computer !== was) return;
    dock.takeDraft(was)?.onStart?.('notSent');
  }, [computer, dock]);
  return (question, onStart) => {
    dock.open(question ? { text: question, source: 'home', start: !!onStart, onStart, ...(computer ? { computer } : {}) } : undefined);
    if (question) setFlag('asked');
  };
}
