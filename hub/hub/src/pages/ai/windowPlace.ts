// A question in the address (?win=agent-delete) belongs to the computer and realm it was asked on. The address says neither, so choosing
// another computer, or going Back to it afterwards, would ask it again there, and a yes would go to the wrong computer. Here the
// question is closed instead. Forms for something new are not questions: they say themselves that the computer changed, or open empty.
import { useLocationEntry, useSearchParam } from '@kit';
import { useEffect } from 'react';
import { useAiRealm } from './aiRealm';

const QUESTION = /^(?:agent-(?:reset|delete)|hooks-(?:switch|trust)|(?:hook-(?:edit|delete)|rule-(?:edit|remove)|mcp-(?:edit|on|remove)|github-logout)\..+)$/;
export const isQuestion = (win: string | undefined): win is string => win !== undefined && QUESTION.test(win);

/** Where each step of the browser's history had its question open: its entry and window, and the place. */
const askedAt = new Map<string, string>();

/** True while the address holds a question asked at another place: the page draws nothing until it is taken out of the address. */
export function useForeignQuestion(computer: string | undefined): boolean {
  const [win, setWin] = useSearchParam('win');
  const entry = useLocationEntry();
  const { realm, deciding } = useAiRealm();
  const place = computer && !deciding ? `${computer}\u0000${realm}` : null;
  const step = isQuestion(win) ? `${entry}\u0000${win}` : null;
  const was = step === null ? undefined : askedAt.get(step);
  const foreign = place !== null && was !== undefined && was !== place;
  useEffect(() => {
    if (step === null || place === null) return;
    if (foreign) setWin(undefined, { replace: true, keepScroll: true });
    else askedAt.set(step, place);
  }, [step, place, foreign, setWin]);
  return foreign;
}
