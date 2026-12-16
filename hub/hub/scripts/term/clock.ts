// A frozen clock for golden frames: "in 3 minutes", "Today 16:54" and log times must not change from run to run.
// Date.now() and `new Date()` answer one fixed instant; timers keep running on the real clock (setTimeout), and the
// runners measure their own waits with performance.now. Call before the Hub's modules read the time.
const Real = Date;

/** The instant golden frames are drawn at (a weekday morning, UTC). */
export const GOLDEN_NOW = Date.UTC(2026, 10, 11, 9, 0, 0);

let frozen = false;
// Who keeps the fixture clock: `pinned` = a runner process or a test file that froze it for good (freezeClock,
// seedRandom, fixtureClock; a test file gives it back with thawClock in its afterAll); `holds` = open renderPage
// sessions (holdFixtureClock). The real clock and randomness come back when neither keeps them: a test file that drew
// a page must not leave the next file of the same bun process on a frozen Date.now (timing tests read 0 ms) or on a
// seeded randomUUID.
let pinned = false;
let holds = 0;
let savedTz: string | undefined;
function installClock(at: number): void {
  if (frozen) return;
  frozen = true;
  savedTz = process.env.TZ;
  process.env.TZ = 'UTC';
  // A Proxy of the real constructor: `new Date()` and `Date()` (the call form, a string) answer `at`; any argument is
  // passed through; Date.now() is `at`; instanceof, Date.UTC/parse and the prototype stay the real ones.
  const FrozenDate: DateConstructor = new Proxy(Real, {
    construct: (T, a: unknown[], nt): object => Reflect.construct(T, a.length === 0 ? [at] : a, nt === FrozenDate ? T : nt),
    apply: () => new Real(at).toString(),
    get: (T, k, r) => (k === 'now' ? () => at : Reflect.get(T, k, r)),
  });
  (globalThis as { Date: DateConstructor }).Date = FrozenDate;
}
export function freezeClock(at = GOLDEN_NOW): void {
  pinned = true;
  installClock(at);
}

/** The fixture clock and seeded randomness for one renderPage session; the returned release gives them back when no
 *  other session holds them and nothing pinned them. Releasing twice is a no-op. */
export function holdFixtureClock(): () => void {
  installClock(GOLDEN_NOW);
  installRandom();
  holds++;
  let done = false;
  return () => {
    if (done) return;
    done = true;
    holds--;
    if (holds === 0 && !pinned) restoreReal();
  };
}

/** A test file that pinned the clock (freezeClock, fixtureClock) gives it back: in its afterAll. Sessions still open
 *  keep it until they close. */
export function thawClock(): void {
  pinned = false;
  if (holds === 0) restoreReal();
}

function restoreReal(): void {
  if (frozen) {
    frozen = false;
    (globalThis as { Date: DateConstructor }).Date = Real;
    if (savedTz === undefined) delete process.env.TZ; else process.env.TZ = savedTz;
  }
  if (seeded) {
    seeded = false;
    Math.random = realRandom;
    const c = globalThis.crypto as unknown as Record<string, unknown>;
    for (const [k, d] of realCrypto) { if (d) Object.defineProperty(c, k, d); else delete c[k]; }
  }
}

/** Whether this process draws on the fixture clock (freezeClock ran). */
export const clockFrozen = (): boolean => frozen;

/**
 * THE fixture clock of every runner that draws fixture frames (render.ts renderPage: goldens, the render CLI, tests;
 * dev.ts: the shots via termshot): one frozen instant (GOLDEN_NOW, UTC) for Date and Intl, and seeded randomness.
 * Relative times and day groups ("Yesterday", "20 days ago") then draw the same at any real time
 * (fixture-clock.term.test.ts). Idempotent. performance.now stays real: the Hub uses it for durations only.
 */
export function fixtureClock(): void {
  freezeClock();
  seedRandom();
}

// Seeded randomness for golden frames: a generated name ("gentle-amber-gecko"), a picked colour or a random id must
// draw the same in every run. Math.random, crypto.getRandomValues and crypto.randomUUID answer from PRNGs reseeded at
// the start of each case (reseedRandom, called by render.ts), so a case's frames do not depend on the cases before it.
// Separate streams, so one consumer's draws never move another's values:
//   - Math.random: one stream of its own. Board's count reader making a first board (16 draws), the router and the
//     style sheets draw here, never from the crypto streams a suggested name comes from.
//   - crypto: one stream per file that asks (the first stack frame outside this file, keyed relative to the hub or
//     node_modules, so every checkout draws the same). A suggested name (core suggestName, suggestAliasName) then
//     depends only on how often its own file drew in the case, never on the vault opening (its key id and base key,
//     however late it opens), on a change's key drawn per render, or on the order parts mount in.
// Golden runs only (fixture data): never installed in a shipped process.
let seeded = false;
const SEED = 0x9e3779b9;
type Stream = { state: number };
const mathStream: Stream = { state: SEED };
const cryptoStreams = new Map<string, Stream>();
const next32 = (s: Stream): number => {
  // xorshift32
  let x = s.state;
  x ^= x << 13; x >>>= 0;
  x ^= x >>> 17;
  x ^= x << 5; x >>>= 0;
  s.state = x;
  return x;
};
const HUB_ROOT = import.meta.dir.replace(/\\/g, '/').replace(/\/scripts\/term$/, '/');
const THIS_FILE = /\/scripts\/term\/clock\.ts$/;
/** The file that drew (the first stack frame outside this file): node_modules/<pkg path>, or its path in the hub. */
export function drawnFrom(stack: string): string {
  for (const line of stack.split('\n').slice(1)) {
    const m = /(?:\(|at )((?:file:\/\/)?\/[^()]*?):\d+(?::\d+)?\)?\s*$/.exec(line.trim());
    const f = m?.[1]?.replace(/^file:\/\//, '').replace(/\\/g, '/');
    if (!f || THIS_FILE.test(f)) continue;
    const nm = f.lastIndexOf('/node_modules/');
    if (nm >= 0) return f.slice(nm + 1);
    return f.startsWith(HUB_ROOT) ? f.slice(HUB_ROOT.length) : f;
  }
  return '';
}
function cryptoStream(): Stream {
  const key = drawnFrom(new Error().stack ?? '');
  let s = cryptoStreams.get(key);
  if (!s) {
    // FNV-1a of the key, mixed into SEED (never 0: xorshift would stay 0).
    let h = 0x811c9dc5;
    for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0;
    s = { state: (SEED ^ h) >>> 0 || SEED };
    cryptoStreams.set(key, s);
  }
  return s;
}
const realRandom = Math.random;
const realCrypto: [string, PropertyDescriptor | undefined][] = ['getRandomValues', 'randomUUID'].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis.crypto, k)]);
export function seedRandom(): void {
  pinned = true;
  installRandom();
}
function installRandom(): void {
  if (seeded) return;
  seeded = true;
  mathStream.state = SEED;
  cryptoStreams.clear();
  Math.random = () => next32(mathStream) / 0x100000000;
  const c = globalThis.crypto as Crypto;
  const fill = <T extends ArrayBufferView | null>(a: T, from: Stream): T => {
    if (a) { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i++) b[i] = next32(from) & 0xff; }
    return a;
  };
  Object.defineProperty(c, 'getRandomValues', { value: <T extends ArrayBufferView | null>(a: T): T => fill(a, cryptoStream()), configurable: true, writable: true });
  Object.defineProperty(c, 'randomUUID', {
    configurable: true, writable: true,
    value: () => {
      const b = fill(new Uint8Array(16), cryptoStream());
      b[6] = (b[6]! & 0x0f) | 0x40; b[8] = (b[8]! & 0x3f) | 0x80;
      const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
      return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    },
  });
}
/** Restarts every sequence (each case). A no-op unless seeded randomness is installed. */
export function reseedRandom(): void { if (seeded) { mathStream.state = SEED; cryptoStreams.clear(); } }
