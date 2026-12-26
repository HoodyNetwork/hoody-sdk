// showing.ts: the steps of showing the AI a picture of one's screen, for one composer and one chat. No React and no DOM: the browser
// and the clock come in as `deps`, so every rule here has a test that runs without a browser.
//
// The rules it keeps:
//   - The person decides every time. It starts only from a press and from the browser's own window; nothing is remembered for the
//     next one, and end() (another chat, the composer leaves) forgets everything.
//   - One picture: the sharing has ended when the picture is here (screen.ts takePicture).
//   - Nothing leaves the browser from here. The one way out is `add` (files for the composer's own add path: chips), on the press.
//   - The person's no is not an error: the step just closes. The system's no is said, once.
// A promise that ends after its step is over is dropped (`run`).
import { fit } from './fit';
import { applyEdits, type Edit, type Pixels } from './pixels';
import { whyOf, type ScreenPort } from './screen';

export type Step =
  | { readonly k: 'none' }
  /** The browser's own window is open. */
  | { readonly k: 'asking' }
  | { readonly k: 'picture'; readonly px: Pixels; readonly edits: readonly Edit[]; readonly whole: boolean; readonly busy: boolean }
  /** How to take a screenshot and paste it. */
  | { readonly k: 'paste' };
/** Why there is no picture: the system's no, no picture came, or it is too large for the chat. */
export type Said = 'system' | 'failed' | 'large';
export interface ShowState { readonly step: Step; readonly said: Said | null }

export interface ShowDeps {
  readonly port: ScreenPort;
  now(): number;
  /** The composer's own add path. */
  add(files: readonly File[]): void;
  /** Nothing is open any more, and what had the focus is gone: the person goes on where they were writing. */
  back(): void;
}

const NONE: Step = { k: 'none' };
const two = (n: number): string => String(n).padStart(2, '0');
/** The local second as a file's name can hold it: no colon. */
export function stamp(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}-${two(d.getMinutes())}-${two(d.getSeconds())}`;
}

export class Showing {
  private state: ShowState = { step: NONE, said: null };
  private subs = new Set<() => void>();
  /** The step's own signal: a promise that comes back to another one is dropped, and a sharing still open is ended with it. */
  private run = new AbortController();

  constructor(private readonly deps: ShowDeps) {}

  readonly subscribe = (fn: () => void): (() => void) => { this.subs.add(fn); return () => { this.subs.delete(fn); }; };
  readonly read = (): ShowState => this.state;
  private set(step: Step, said: Said | null = null): void { this.state = { step, said }; for (const f of [...this.subs]) f(); }
  private next(): AbortSignal { this.run.abort(); this.run = new AbortController(); return this.run.signal; }

  /** Asks for the screen and takes one picture, from the press itself. In the preview this is "Take again": the picture that stands
   *  there stays until the new one has come. Pressed again while the browser asks, the newer press counts. */
  async picture(): Promise<void> {
    const before = this.state.step;
    if (before.k === 'picture' && before.busy) return;
    const run = this.next();
    this.set(before.k === 'picture' ? { ...before, busy: true } : { k: 'asking' });
    try {
      const shot = await this.deps.port.takePicture(run);
      if (!run.aborted) this.set({ k: 'picture', ...shot, edits: [], busy: false });
    } catch (e) {
      if (run.aborted) return;
      const why = whyOf(e);
      this.set(before.k === 'picture' ? before : NONE, why === 'closed' ? null : why);
      if (before.k !== 'picture') this.deps.back();
    }
  }
  paste(): void { this.next(); this.set({ k: 'paste' }); }

  edit(e: Edit): void { const s = this.state.step; if (s.k === 'picture' && !s.busy) this.set({ ...s, edits: [...s.edits, e] }); }
  undo(): void { const s = this.state.step; if (s.k === 'picture' && !s.busy) this.set({ ...s, edits: s.edits.slice(0, -1) }); }

  /** The picture as it stands in the preview becomes a chip of the message. The original is forgotten with the step. */
  async use(): Promise<void> {
    const s = this.state.step;
    if (s.k !== 'picture' || s.busy) return;
    const run = this.next();
    this.set({ ...s, busy: true });
    const blob = await fit(applyEdits(s.px, s.edits), this.deps.port.paint).catch(() => null);
    if (run.aborted) return;
    if (!blob) { this.set(s, 'large'); return; }
    this.set(NONE);
    this.deps.add([new File([blob], `screen ${stamp(this.deps.now())}.${blob.type === 'image/png' ? 'png' : 'jpg'}`, { type: blob.type })]);
  }

  /** The sentence above the box is taken off, and its button with it. */
  dismiss(): void { this.set(this.state.step); this.deps.back(); }
  /** Cancel, the x, Escape, another chat, the composer leaves: the step is over and nothing of it is kept. */
  end(): void { this.next(); this.set(NONE); }
}
