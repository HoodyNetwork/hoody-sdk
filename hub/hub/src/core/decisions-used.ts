// How much of the account's quick decisions was used, as the Hub last happened to read it. The allowance is read where a person
// looks at it (the AI page, Wallet & usage, the Servers cards); each of those reads leaves its decisions lane here. This file reads
// nothing by itself: whoever wants to spend a decision on something nice (the live status) asks here first, and no reading means no.
import { readLanes, type Lane, type UsageLaneWire } from './ai-usage';
import { localSetting, type LocalSetting } from './prefs';
import { isRecord } from './shape';

const LANE: Lane = 'decisions';
let made: LocalSetting | null = null;
const kept = (): LocalSetting => (made ??= localSetting('hub.v3.live.used'));

/** The highest use of the decisions lane over the account's servers (percent, in steps of 10), from an answer of
 *  GET /users/me/free-ai-usage. The Bot's own server is not known here, so the fullest one counts. null: a server that could not be
 *  read, a lane without a reading, a cut list, or no server with decisions: nobody can then say how much is left. */
export function decisionsUsedOf(raw: unknown): number | null {
  const d = isRecord(raw) && isRecord(raw.data) ? raw.data : null;
  if (!d || !Array.isArray(d.servers) || d.truncated === true) return null;
  let most: number | null = null;
  for (const s of d.servers) {
    if (!isRecord(s) || s.status !== 'ok') return null;
    const lane = readLanes(s.lanes as Readonly<Record<string, UsageLaneWire | undefined>>).find((l) => l.lane === LANE);
    if (!lane) return null;
    if (lane.off) continue;
    if (lane.pct === null) return null;
    most = Math.max(most ?? 0, lane.pct);
  }
  return most;
}

/** Called by each read of the allowance with its answer as it came. An answer that does not say takes the last reading away. */
export function noteDecisionsUsed(raw: unknown, now: number = Date.now()): void {
  const pct = decisionsUsedOf(raw);
  try { kept().set(pct === null ? null : `${pct}|${now}`); } catch { /* a page without the store keeps no reading */ }
}

/** The last reading and when it was made (epoch ms); null: none in this browser since the sign-in. */
export function decisionsUsed(): { pct: number; at: number } | null {
  let text: string | null = null;
  try { text = kept().get(); } catch { return null; }
  const m = /^(\d{1,3})\|(\d{1,16})$/.exec(text ?? '');
  return m ? { pct: Number(m[1]), at: Number(m[2]) } : null;
}
