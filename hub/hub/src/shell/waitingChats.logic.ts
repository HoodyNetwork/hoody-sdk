// Which chats wait for the person, on every running computer: the one source of the number at "AI & Bots", in the top bar, at the
// bell and on Home. Beside it stands the number of Bots that wait, so a Bot is counted once, together with the agents it started.
import type { ChatGate, ChatSession } from '@core';

/** What is known of one computer. A list that was not read, or whose last read failed, is null: it says nothing. */
export interface WaitingIn {
  id: string;
  handle: string;
  sessions: readonly ChatSession[] | null;
  gates: readonly ChatGate[] | null;
  /** The gates were read after the sessions: a request that is in none of them has been answered. */
  gatesNewer: boolean;
  /** Its chats that are open here and ask something now (`<realm>/<sid>`), whatever the lists said last. */
  open?: readonly string[];
  /** `waits`: it is counted already. `tasks`: how many of its agents wait, as it says itself. */
  bots: readonly { id: string; uid: string; realm: string; waits: boolean; tasks: number }[];
}
export interface WaitingRow { computer: string; id: string; realm: string; sid: string; title: string }

/** `realm`: the chosen one, 'all', or which ones count. */
export function waitingRows(computers: readonly WaitingIn[], realm: string | ((r: string) => boolean), o: { waits: (s: ChatSession) => boolean; title: (s: ChatSession) => string }): WaitingRow[] {
  const shown = typeof realm === 'function' ? realm : (r: string) => realm === 'all' || r === realm;
  return computers.flatMap((c) => {
    const out: WaitingRow[] = [];
    const row = (r: string, sid: string, title: string) => out.push({ computer: c.handle, id: c.id, realm: r, sid, title });
    const keyOf = (r: string, sid: string) => r + '/' + sid;
    const asked = new Set([...(c.open ?? []), ...(c.gates ?? []).filter((g) => g.agent !== 'bot').map((g) => keyOf(g.realm, g.sid))]);
    const known = new Set<string>();
    const said = new Set<string>();
    // The agents a waiting Bot speaks of and that no list has shown yet.
    let unseen = c.bots.reduce((n, b) => n + (b.waits ? b.tasks : 0), 0);
    for (const x of c.sessions ?? []) {
      const key = keyOf(x.realm, x.id);
      if (known.has(key)) continue;
      known.add(key);
      if (x.agent === 'bot' || !shown(x.realm)) continue;
      const answered = c.gatesNewer && x.pendingGate && x.state !== 'parked' && x.cardStatus !== 'waiting' && !asked.has(key);
      if (!asked.has(key) && (answered || !o.waits(x))) continue;
      const from = x.origin;
      const bot = from && c.bots.find((b) => b.id === from.botId && b.realm === from.realm && b.uid === from.uid);
      if (bot?.waits) { unseen--; continue; }
      if (bot) {
        const name = keyOf(bot.realm, bot.id);
        if (said.has(name)) continue;
        said.add(name);
      }
      row(x.realm, x.id, o.title(x));
    }
    for (const g of c.gates ?? []) {
      const key = keyOf(g.realm, g.sid);
      if (g.agent === 'bot' || known.has(key) || !shown(g.realm)) continue;
      known.add(key);
      // Its row is not read, so whose agent it is is not known: it may be one a waiting Bot has counted.
      if (unseen > 0) { unseen--; continue; }
      row(g.realm, g.sid, '');
    }
    return out;
  });
}
