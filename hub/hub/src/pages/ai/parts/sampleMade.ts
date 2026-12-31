// Sample data only: the Bots made with New Bot in this visit. The samples of the Bots page and of the AI pages both list the same Bots, so
// both read it: a new Bot stands in the menu on every page (as sampleStops.ts for a stopped one).
export interface SampleMade {
  readonly id: string;
  readonly uid: string;
  readonly name: string;
  readonly realm: string;
  /** When its conversation last got a message (ISO); null: nobody wrote to it yet. */
  lastActivity: string | null;
  /** It works on what it was told until then (ms). */
  busyUntil: number;
}

export const sampleMade: SampleMade[] = [];

/** One of them as GET /bots lists it. */
export const madeOnWire = (b: SampleMade) => ({
  id: b.id, uid: b.uid, name: b.name, realm: b.realm, session_id: '', allowed_agents: [],
  turn_running: Date.now() < b.busyUntil, last_activity: b.lastActivity, queued: 0, pending_gate: null, waiting_delegates: 0, autonomy: { used: 0, max: 20 },
});
