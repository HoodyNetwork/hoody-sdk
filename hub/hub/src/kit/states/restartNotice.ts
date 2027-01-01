// The restart that updates a computer stands first on a page, over its rows. Its version is often read after the rows: then a row over
// them would push away what one is about to press. Such a one is said at the page's edge (the kit's toast), in the same words and
// with its Restart, until it is closed or the computer restarts. The next time the page is opened it is known, and stands first.
import { hostEnv, restartView, subscribeRestart } from '@core';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useStrings } from '../strings';
import strings from './RestartComputer.strings.en.json';
import { closeToast, showToast, whenToastCloses } from './Toast.store';

/** Which of `ready` may stand over the rows: those known when the rows were first drawn. One that goes and comes back is a late one.
 *  `drawn`: the rows stand on the page shown. A terminal draws its rows anew, there every one stands. */
export function useStood(drawn: boolean, ready: readonly string[]): (id: string) => boolean {
  const [stood, setStood] = useState<readonly string[] | null>(null);
  if (!drawn) { if (stood) setStood(null); } else if (!stood) setStood(ready);
  else if (stood.some((id) => !ready.includes(id))) setStood(stood.filter((id) => ready.includes(id)));
  // A page that is left is kept as it was and may never be drawn as hidden: the next time it is opened is a first drawing again.
  useEffect(() => () => setStood(null), []);
  const everywhere = hostEnv().browserPage !== true;
  return (id) => everywhere || !stood || stood.includes(id);
}

/** The versions of several projects come one after the other: this long after the last one they are said, once for all. */
export const GATHER_MS = 600;

/** Says the late ones at the page's edge. `onRestart` opens the question about the ones it names. What the person closed is not said again on this page; closing
 *  is no "Later": the "!" stays, and the row stands first when the page is opened again. Its Restart is no closing either: while a question is open (`asking`, also
 *  one about another computer) or a restart goes on nothing is said, and after a "Not now" or a refusal it is said again. */
export function useRestartNotice(late: readonly { id: string; name: string }[], onRestart: (ids: readonly string[]) => void, asking: boolean): void {
  const t = useStrings(strings);
  const [closed, setClosed] = useState<readonly string[]>([]);
  const press = useRef(onRestart);
  useEffect(() => { press.current = onRestart; });
  const waiting = () => JSON.stringify(asking ? [] : late.filter((c) => !closed.includes(c.id) && !['working', 'ready'].includes(restartView(c.id).at)).map((c) => [c.id, c.name]));
  const says = useSyncExternalStore(subscribeRestart, waiting, waiting);
  useEffect(() => {
    const of = JSON.parse(says) as [string, string][];
    const [first] = of;
    if (!first) return undefined;
    let leave = () => {};
    const gather = setTimeout(() => {
      let pressed = false;
      const key = showToast({
        tone: 'warn', needsYou: true, clearOfBoxes: true,
        title: of.length === 1 ? t('update.one', { name: first[1] }) : t('update.many', { count: of.length }),
        body: t('update.why'),
        action: { label: t('ask.go'), onAction: () => { pressed = true; press.current(of.map(([id]) => id)); } },
      });
      const off = whenToastCloses(key, () => { if (!pressed) setClosed((was) => [...was, ...of.map(([id]) => id)]); });
      leave = () => { off(); closeToast(key); };
    }, GATHER_MS);
    return () => { clearTimeout(gather); leave(); };
  }, [says, t]);
}
