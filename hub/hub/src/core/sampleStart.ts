// sampleStart.ts: how the sample Hub (fixtures) starts.
//
// Contract, in plain words:
//   - Nothing is asked for (tests, pictures, the dev server): the sample world keeps one fixed date, each page starts in its
//     own first state, and the page being opened answers first. So a test or a picture gives the same result on every day.
//   - A page that people walk through can ask for more in its HTML, before the Hub starts:
//       <script type="application/json" id="hub-sample">{"today":true,"joined":true}</script>
//     `today`: the world's date is today's, in steps of ten minutes. `joined`: every page tells of the same world whichever
//     page was opened first, and lists start with all realms.
//   - Read once, when this file loads. A block that cannot be read counts as none. A terminal has no page:
//     it always starts as if nothing was asked for (sampleBlock.web.term.ts).
import { sampleBlock } from './sampleBlock.web';

export interface SampleStart { readonly today: boolean; readonly joined: boolean }

/** What the text of the page's block asks for. */
export function sampleStartOf(text: string | null | undefined): SampleStart {
  let asked: unknown = null;
  try { asked = JSON.parse(text ?? 'null'); } catch { /* counts as none */ }
  const has = (name: 'today' | 'joined') => typeof asked === 'object' && asked !== null && (asked as Record<string, unknown>)[name] === true;
  return { today: has('today'), joined: has('joined') };
}

/** What this page asks for. A build without the sample world never looks. */
export const SAMPLE_START: SampleStart = __HUB_FIXTURES__ ? sampleStartOf(sampleBlock()) : { today: false, joined: false };

const FIXED = Date.parse('2026-10-23T09:00:00Z');
const STEP_MS = 600_000;

/** The sample world's date for this start, in milliseconds. */
export const sampleNow = (start: SampleStart, clock: number): number => (start.today ? Math.floor(clock / STEP_MS) * STEP_MS : FIXED);
