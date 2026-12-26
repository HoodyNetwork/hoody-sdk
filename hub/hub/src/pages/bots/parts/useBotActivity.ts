// The Bot pane's activity line, as React state: the connection as the person can trust it, and the line held steady by
// activityTiming's rules (one timer, only while a change waits). The pure parts are activityState.ts and activityTiming.ts.
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { hostEnv } from '@core';
import type { Conn, LineTarget } from '../activityState';
import { drawnLine, LINE_NONE, openLine, stepLine, type LineState } from '../activityTiming';
import { browserOnline } from './online.web';

/** The browser's online and offline events (the host env's: a terminal session reports none and reads online; its reads'
 *  own failures then say the computer does not answer). Starts from what the browser says now: a page opened offline says
 *  so at once. */
export function useOnline(): boolean {
  const [v, setV] = useState(browserOnline);
  useEffect(() => {
    const a = hostEnv().onLifecycle('online', () => setV(true));
    const b = hostEnv().onLifecycle('offline', () => setV(false));
    return () => {
      a();
      b();
    };
  }, []);
  return v;
}

/** Whether the page is in sight (the host env's: a terminal session is always in sight). */
function usePageVisible(): boolean {
  const [v, setV] = useState(() => hostEnv().visible());
  useEffect(() => hostEnv().onVisibilityChange(() => setV(hostEnv().visible())), []);
  return v;
}

/** A stream that was open and dropped is said only when it stays down this long with no read answering since. */
export const RECONNECT_SAY_MS = 1500;

/** The connection as the line says it: back after it was lost (`conn` ok again), what runs is read again at once
 *  (`readView`), and until a view read since answers (`viewAt`, when the view last answered) the line still says
 *  `reconnecting`, however long that takes (time alone proves nothing; a failed read says the Bot cannot be reached). Set in
 *  a layout effect, so no frame of the line says "back" on what the old view said. It only informs: the card's choices, Send
 *  and Stop wait on `useOnline` alone (they are not held while the line says `reconnecting`). Another Bot
 *  opened in this pane after the connection came back whose view was last read before that is caught up the same way. No
 *  view read yet: nothing old to say (its first read is under way). `backAt`: when the connection last came back in this
 *  pane (0: never). */
export function useReconciled(botKey: string, conn: Conn, viewAt: number, readView: (join: boolean) => void): { conn: Conn; backAt: number } {
  const [back, setBackAt] = useState(0);
  const was = useRef<{ key: string; conn: Conn; viewAt: number } | null>(null);
  useLayoutEffect(() => {
    const w = was.current;
    was.current = { key: botKey, conn, viewAt };
    if (w === null || w.key !== botKey || w.conn === 'ok' || conn !== 'ok') return;
    // A failed view read, then one that answered: that answer is the word on what runs now, with nothing left to read again.
    // Back as of just before it.
    if (w.conn === 'unreachable' && viewAt > w.viewAt) {
      setBackAt(viewAt - 1);
      return;
    }
    setBackAt(Date.now());
    // A read sent on the lost connection may never answer: a new one in its place.
    readView(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of the connection or of the Bot starts it
  }, [conn, botKey]);
  const reconciling = back > 0 && viewAt > 0 && viewAt <= back;
  // Another Bot, read last before the connection came back: asked in an effect, not in the layout effect above, where the
  // view's query still reads the last Bot (React Query takes the new key in its own effect, before this one); it joins the
  // read the query may have started by itself.
  const shown = useRef(botKey);
  useEffect(() => {
    if (shown.current === botKey) return;
    shown.current = botKey;
    if (conn === 'ok' && reconciling) readView(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only another Bot starts it
  }, [botKey]);
  return { conn: conn === 'ok' && reconciling ? 'reconnecting' : conn, backAt: back };
}

/** Whether a reply still drawn as streaming was cut off by a lost connection: its text last moved (`movedAt`) no later than
 *  the connection came back (`backAt`), and a view read since (`viewAt`) says no turn runs. Then it is not being written
 *  (no "Writing the reply…", not drawn live) until its row or its stream says more. */
export const replyCut = (movedAt: number | null, backAt: number, viewAt: number, turnRunning: boolean): boolean =>
  movedAt !== null && backAt > 0 && movedAt <= backAt && viewAt > backAt && !turnRunning;

/** The connection: offline from the browser at once; the computer not answering when its view read failed under a view
 *  already shown; reconnecting when the log's stream, open before on this Bot, stays down RECONNECT_SAY_MS and no log read
 *  has answered since it dropped (a stream the budget refused while reads answer is not news: the reads keep the chat).
 *  A hidden page closes its stream on purpose (useLogStream) and pauses its reads: that is no drop, so nothing is said and
 *  the stream counts as not open until it opens again in sight. */
export function useConn(botKey: string, o: { online: boolean; streamLive: boolean; viewFailed: boolean; logReadAt: number; logFailed: boolean }): Conn {
  const [down, setDown] = useState<{ key: string; was: boolean; at: number | null }>({ key: botKey, was: false, at: null });
  const visible = usePageVisible();
  const cur = down.key === botKey ? down : { key: botKey, was: false, at: null };
  // Adjusted in the render: the stream opening marks this Bot's stream as seen open; its drop starts the clock.
  const next = !visible ? (cur.was || cur.at !== null || cur !== down ? { key: botKey, was: false, at: null } : cur)
    : o.streamLive ? (cur.was && cur.at === null && cur === down ? cur : { key: botKey, was: true, at: null })
    : cur.was && cur.at === null ? { ...cur, at: Date.now() } : cur;
  if (next !== down) setDown(next);
  const [, wakeUp] = useReducer((n: number) => n + 1, 0);
  const at = next.at;
  const answeredSince = at !== null && o.logReadAt > at && !o.logFailed;
  const waiting = at !== null && !answeredSince && Date.now() - at < RECONNECT_SAY_MS;
  useEffect(() => {
    if (!waiting || at === null) return undefined;
    const id = setTimeout(wakeUp, Math.max(0, at + RECONNECT_SAY_MS - Date.now()) + 1);
    return () => clearTimeout(id);
  }, [waiting, at]);
  if (!o.online) return 'offline';
  if (o.viewFailed) return 'unreachable';
  if (at !== null && !answeredSince && !waiting) return 'reconnecting';
  return 'ok';
}

/** When what runs now began, for the line's running time: `found` (the thread's own word, activityState turnStartOf), else when
 *  this page first saw it. One time for one `run` of one Bot (the turn's id; a message just taken and the turn it starts count
 *  as one, so the clock does not start again): it only ever moves back, to an earlier start the thread names. null: nothing
 *  runs. */
export function useRunStart(botKey: string, run: string | null, found: number | null): number | null {
  const [held, setHeld] = useState<{ key: string; run: string; at: number } | null>(null);
  if (run === null) {
    if (held !== null) setHeld(null);
    return null;
  }
  const same = held !== null && held.key === botKey && (held.run === run || held.run === RUN_TAKEN);
  const known = same ? held.at : Date.now();
  const at = found !== null && found < known ? found : known;
  if (held === null || held.key !== botKey || held.run !== run || held.at !== at) setHeld({ key: botKey, run, at });
  return at;
}
/** The run of a message the Bot has taken, before a read names its turn. */
export const RUN_TAKEN = 'taken';

/** The line to draw, held steady (activityTiming). Scoped to one Bot: another Bot starts from
 *  nothing in the same render. `target` undefined: the Bot is not read yet (nothing is drawn); its first read is drawn at
 *  once (openLine), later changes by the timing rules. */
export function useSteadyLine(botKey: string, target: LineTarget | null | undefined): LineTarget | null {
  const [held, setHeld] = useState<{ key: string; s: LineState; known: boolean }>({ key: botKey, s: LINE_NONE, known: false });
  const [, wakeUp] = useReducer((n: number) => n + 1, 0);
  const mine = held.key === botKey;
  const known = mine && held.known;
  const now = Date.now();
  const { s, wake } = target === undefined ? { s: mine ? held.s : LINE_NONE, wake: null }
    : known ? stepLine(held.s, target, now) : { s: openLine(target, now), wake: null };
  const nextKnown = target !== undefined || known;
  if (s !== held.s || !mine || nextKnown !== held.known) setHeld({ key: botKey, s, known: nextKnown });
  useEffect(() => {
    if (wake === null) return undefined;
    const id = setTimeout(wakeUp, Math.max(0, wake - Date.now()) + 1);
    return () => clearTimeout(id);
  }, [wake]);
  return drawnLine(s, target ?? null);
}
