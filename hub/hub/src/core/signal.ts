// The live signal of a server: how long an answer takes between this browser and the server the chosen computer runs on.
// The rules alone, without a screen or a network of their own: `ask` measures once, watchSignal says when and what counts.
//   One answer is {"ip","received","sent"}. The two times are information only and never lower the figure: a busy server stamps
//   `received` late, so their difference says nothing about its own share.
//   One round: one request that opens the line, then three that count. The smallest counts: a delay only ever adds. A line that does not open
//   is the round's answer: none.
//   Five bars up to 30 ms, four up to 50, three up to 80 (100 on a paid server), two up to 180, one above. Two and one are slow.
//   A step back to the better comes only 10 ms lower (5 ms up to 50). Two rounds in a row agree before the step changes; the second comes 10 s later.
//   Nothing is shown before the first answer: a server whose edge has no such address looks the same as no answer.
//   After an answer, three failed rounds say "can't measure". "Too many" (429) is no answer and no failure.
//   Nothing is asked while the tab is out of sight. On another network, or from another address, everything known goes at once.

/** How many of the five bars are lit. */
export type SignalBars = 1 | 2 | 3 | 4 | 5;
/** One request: its milliseconds, null where none came, 'busy' where it says nothing (429, or the browser gave no time). */
export type SignalSample = number | null | 'busy';
/** What a page shows: nothing, a step with its milliseconds, or that it can't be measured now. */
export type Signal = { readonly kind: 'none' } | { readonly kind: 'lost' } | { readonly kind: 'step'; readonly bars: SignalBars; readonly ms: number };

/** Where five, four, three and two bars end, and where a worse signal comes back to them. */
const EDGES = (free: boolean) => [[30, 25], [50, 45], free ? [80, 70] : [100, 90], [180, 170]] as const;
const COUNTED = 3;
const LOST_AFTER = 3;
const MOVED_MS = 30_000;
/** ms. `again`: the second look at a change; `every`: while nothing happens; `away`: gone this long, a return measures at once. */
export const SIGNAL_TIMES = { again: 10_000, every: 300_000, away: 300_000 } as const;

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});

/** One answer read: `figure` is the browser's own responseStart - requestStart in ms, `body` what the server wrote. `ip` is the
 *  address it saw this browser come from: an answer without it is not this address's. One without a figure says nothing but that. */
export function readSignalAnswer(figure: number | undefined, body: unknown): { sample: SignalSample; ip: string } {
  const { ip } = rec(body);
  if (typeof ip !== 'string' || !ip) return { sample: 'busy', ip: '' };
  if (figure === undefined || !Number.isFinite(figure) || figure <= 0) return { sample: 'busy', ip };
  return { sample: figure, ip };
}

/** The bars of a figure. `was`: what stands on the screen, null before the first. */
export function signalBars(ms: number, was: SignalBars | null, free: boolean): SignalBars {
  const over = EDGES(free).filter(([up, back], i) => ms > (was !== null && was < 5 - i ? back : up)).length;
  return (5 - over) as SignalBars;
}

/** What the card says under the figure. `same`: both ends are in one country. `far`: their countries lie far apart
 *  (countriesFar.ts). `known`: both countries are known; while one is not, the figure stands without an offer. `buys`: this person can take a plan here. Another place is offered only where it can help. */
export type SignalWords = 'plain' | 'vpn' | 'same' | 'far' | 'offer';
export function signalWords(shown: Signal, at: { known: boolean; free: boolean; vpn: boolean; same: boolean; far: boolean; buys: boolean }): SignalWords {
  if (!signalSlow(shown)) return 'plain';
  if (at.vpn) return 'vpn';
  if (at.same) return 'same';
  if (!at.known || !at.free || !at.buys) return 'plain';
  return at.far ? 'far' : 'offer';
}

/** Slow enough for a word about it, and for the offer of another place. */
export const signalSlow = (shown: Signal): boolean => shown.kind === 'step' && shown.bars <= 2;

/** The round's result: the smallest time, null where nothing answered, 'busy' where no request says anything. */
export function signalRound(samples: readonly SignalSample[]): SignalSample {
  const times = samples.filter((x): x is number => typeof x === 'number');
  if (times.length) return Math.round(Math.min(...times));
  return samples.includes('busy') ? 'busy' : null;
}

export interface SignalState { readonly shown: Signal; readonly bars: SignalBars | null; readonly next: SignalBars | null; readonly failed: number }
export const NO_SIGNAL: SignalState = { shown: { kind: 'none' }, bars: null, next: null, failed: 0 };

export function afterSignalRound(s: SignalState, round: SignalSample, free: boolean): SignalState {
  if (round === 'busy') return s;
  if (round === null) {
    const failed = s.failed + 1;
    return s.bars !== null && failed >= LOST_AFTER ? { shown: { kind: 'lost' }, bars: null, next: null, failed } : { ...s, next: null, failed };
  }
  const bars = signalBars(round, s.bars, free);
  // The milliseconds change with their step alone: "190 ms" never stands beside five bars.
  if (s.bars === null || s.bars === bars || s.next === bars) return { shown: { kind: 'step', bars, ms: round }, bars, next: null, failed: 0 };
  return { ...s, next: bars, failed: 0 };
}

/** A change, or an answer that stayed out, is looked at again soon; everything else can wait. */
const unsure = (s: SignalState): boolean => s.next !== null || (s.bars !== null && s.failed > 0);

export interface SignalWatch {
  ask: () => Promise<SignalSample>;
  /** Its server is a free one: then it is slow above 80 ms, else above 100. */
  free: boolean;
  onChange: (shown: Signal) => void;
  /** Whether the tab is in sight now. */
  inSight: () => boolean;
  times?: { readonly again: number; readonly every: number; readonly away: number };
}

/** Watches one server until `stop`. `sight`: the tab came or went. `network`: the browser is on another network. `moved`: an answer saw it come
 *  from another address (a VPN went on); where that happens again within half a minute, the next round waits its usual time. */
export function watchSignal({ ask, free, onChange, inSight, times = SIGNAL_TIMES }: SignalWatch) {
  let state = NO_SIGNAL;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let over = false;
  let round = 0;
  let last = -Infinity;
  let movedAt = -Infinity;
  const put = (next: SignalState) => {
    const before = state.shown;
    state = next;
    if (next.shown !== before) onChange(next.shown);
  };
  const measure = async () => {
    const mine = ++round;
    clearTimeout(timer);
    const samples: SignalSample[] = [];
    for (let i = 0; i <= COUNTED; i += 1) {
      const sample = await ask().catch(() => null);
      // The end, a newer round or a hidden tab: this one counts for nothing.
      if (over || mine !== round) return;
      if (i > 0 || sample === null) samples.push(sample);
      if (sample === 'busy' || (i === 0 && sample === null)) break;
    }
    last = Date.now();
    put(afterSignalRound(state, samples.length ? signalRound(samples) : 'busy', free));
    timer = setTimeout(() => void measure(), unsure(state) ? times.again : times.every);
  };
  const forget = () => {
    round += 1;
    clearTimeout(timer);
    last = -Infinity;
    put(NO_SIGNAL);
  };
  if (inSight()) void measure();
  return {
    sight: () => {
      clearTimeout(timer);
      if (over) return;
      if (!inSight()) { round += 1; return; }
      const gone = Date.now() - last;
      if (gone >= times.away || unsure(state)) void measure();
      else timer = setTimeout(() => void measure(), times.every - gone);
    },
    network: () => {
      if (over) return;
      forget();
      if (inSight()) void measure();
    },
    moved: () => {
      if (over) return;
      const often = Date.now() - movedAt < MOVED_MS;
      movedAt = Date.now();
      forget();
      // Counted from now, also where the tab goes and comes back meanwhile (`sight`).
      if (often) last = movedAt;
      if (!inSight()) return;
      if (often) timer = setTimeout(() => void measure(), times.every);
      else void measure();
    },
    stop: () => { over = true; clearTimeout(timer); },
  };
}
