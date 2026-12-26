// What this page sent for the open gate, held by the Bot pane. The card is drawn at the end of the
// thread on the Messages tab only, so a tab change remounts it: the decision it sent lives
// above it, and a remount never offers a second send.
import { useCallback, useState } from 'react';
import type { Answer, GateView } from '@kit';
import type { LogKind, LogRow } from '../data';
import type { GateSent } from '../model-adapters';

/** An answer the person typed for a question that had already taken another one. `card`: the card it was typed in. */
export interface UnusedAnswer { card: string; bot: string; gate: GateView; answer: Answer }

type Kept = UnusedAnswer & { n: number };
/** The kept answers of every Bot, by Bot. The page holds it, not the pane: on a phone the pane goes when the person looks at the list,
 *  and the words are there again when they come back. */
export type UnusedAnswers = Map<string, readonly Kept[]>;
const NONE: readonly Kept[] = [];
let lastKept = 0;

/** The answers of one Bot's questions that were not used, until the person closes each: in this page's memory only (they may hold a
 *  secret), whatever the next read of the Bot says, on every tab. Another Bot's stay with that Bot. Each has a number of its own
 *  (`n`): two cards can have the same name (a reset Bot session counts its questions from 1 again). */
export function useUnusedAnswers(store: UnusedAnswers, botKey: string): { unused: readonly Kept[]; keep: (a: UnusedAnswer) => void; close: (n: number) => void } {
  const [, redraw] = useState(0);
  const keep = useCallback((a: UnusedAnswer) => {
    lastKept += 1;
    store.set(a.bot, [...(store.get(a.bot) ?? NONE), { ...a, n: lastKept }]);
    redraw((x) => x + 1);
  }, [store]);
  const close = useCallback((n: number) => {
    store.set(botKey, (store.get(botKey) ?? NONE).filter((x) => x.n !== n));
    redraw((x) => x + 1);
  }, [store, botKey]);
  return { unused: store.get(botKey) ?? NONE, keep, close };
}

/** The rows after which the thread has gone on past a decision: a message, the Bot's or a person's, or a turn that ended without
 *  one. What tasks and chat apps write beside it does not say what came of the decision. */
const GOES_ON: ReadonlySet<LogKind> = new Set<LogKind>(['user', 'bot', 'error', 'provider']);
/** The newest such row of the thread, -1 for none; null while the thread is not read. */
export function newestSaid(rows: readonly Pick<LogRow, 'seq' | 'kind'>[] | undefined): number | null {
  return rows ? rows.reduce((m, r) => (GOES_ON.has(r.kind) && r.seq > m ? r.seq : m), -1) : null;
}

/** What this page's own decision on an approval was, once the approval is gone from the Bot: the line in its place says it until the
 *  thread goes on (`newest`, newestSaid) or the turn is over (`over`). `now`: the open approval's decision, taken here; the card says
 *  it itself while it stands. A new request, or another Bot, ends it. */
export function useDecided(p: { botKey: string; gateKey: string; now: 'once' | 'deny' | null; newest: number | null; over: boolean }): 'once' | 'deny' | null {
  const [held, setHeld] = useState<{ bot: string; gate: string; kind: 'once' | 'deny'; seq: number | null } | null>(null);
  let is = held;
  if (is && (is.bot !== p.botKey || p.over || (p.gateKey !== '' && p.now === null) || (is.seq !== null && p.newest !== null && p.newest > is.seq))) is = null;
  if (p.gateKey !== '' && p.now !== null && (is === null || is.gate !== p.gateKey)) is = { bot: p.botKey, gate: p.gateKey, kind: p.now, seq: p.newest };
  else if (is && is.seq === null && p.newest !== null) is = { ...is, seq: p.newest };
  if (is !== held) setHeld(is);
  return is && p.gateKey === '' ? is.kind : null;
}

/**
 * The decision sent for one Bot's one gate (`gateKey`: id and generation; '' for none). It ends with its gate: another Bot,
 * or a read of this Bot (`read`) that shows another gate or none, drops it, so a later gate that reuses the id (a reset Bot
 * session counts from 1 again) starts unsent. A Bot not read yet (loading) keeps it.
 */
export function useGateSent(botKey: string, gateKey: string, read: boolean): [GateSent | null, (v: GateSent) => void] {
  const key = gateKey ? `${botKey}\n${gateKey}` : '';
  const [sent, setSent] = useState<{ key: string; v: GateSent | null }>({ key: '', v: null });
  if (sent.key !== '' && sent.key !== key && (read || !sent.key.startsWith(`${botKey}\n`))) setSent({ key: '', v: null });
  return [key !== '' && sent.key === key ? sent.v : null, (v) => setSent({ key, v })];
}
