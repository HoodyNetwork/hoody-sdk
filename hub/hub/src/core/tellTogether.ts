// tellTogether.ts: many answers, few drawings.
//
// Contract:
//   - In a large account hundreds of answers of the same kind come one after the other, and telling the pages of each draws them anew.
//     tellTogether(tell) answers a function to call at every answer: the first call tells at once, those that follow within
//     TOGETHER_MS are told together at its end. The last call is always told.
//   - It holds back the telling only: what was learnt is stored by the caller before, and a page that is drawn meanwhile reads it.
//   - Each call that waits sets a timer of its own, and the first to fire tells for all: no lost timer stops the calls after it.
import { notifyManager } from '@tanstack/react-query';

export const TOGETHER_MS = 250;

export function tellTogether(tell: () => void): () => void {
  let at = -Infinity;
  let owed = false;
  const now = () => { owed = false; at = Date.now(); tell(); };
  return () => {
    const left = at + TOGETHER_MS - Date.now();
    // More than the whole span left: the computer's clock was set back.
    if (left <= 0 || left > TOGETHER_MS) { now(); return; }
    owed = true;
    // By the same way as every answer, so that the pause after a slow drawing (answersTogether.ts) holds for these too.
    setTimeout(() => notifyManager.schedule(() => { if (owed) now(); }), left);
  };
}
