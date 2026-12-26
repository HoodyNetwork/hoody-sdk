// The AI theme designer in the gallery (/_kit?tab=designer): the real Settings → Theme entry, with a canned wiring so
// nothing is sent anywhere. Like the Account page, it goes through ThemeDesignerEntry, so it follows the build flag
// (__HUB_DESIGNER__): with the flag off, as in every build today, the tab draws nothing; turning the flag on shows the
// whole panel here (pick a model, send, a card with a layout summary, Preview, Keep, Discard) for hub:shots to frame.
// The card is the first worked layout example of the prompt (designer/layoutExamples.ts), with the lines its summary
// gives against the Full Hub (layoutSummary.test.ts holds the same lines).
import { ThemeDesignerEntry, type DesignerWiring } from '../theme/designer/Entry';
import { layoutExamples } from '../theme/designer/layoutExamples';
import type { DesignerSession, Line, MessageOutcome, ModelChoice } from '../theme/designer/session';

const SPEC = 'gallery/designer';
const MODELS: readonly ModelChoice[] = [{ spec: SPEC, label: SPEC, price: { in: 0.3, out: 1.2 } }];
const WHERE = '#where.home.main-dashboard';
const SUMMARY: readonly Line[] = [
  { key: 'summary.lookKept' },
  { key: 'summary.navKept' },
  { key: 'summary.shellDefault' },
  { key: 'summary.pages', vars: { count: '1', screens: '1' } },
  { key: 'summary.page', vars: { page: '#page.home', count: '1' } },
  { key: 'summary.against' },
  { key: 'summary.variant', vars: { where: WHERE, value: '#variant.grid' } },
  { key: 'summary.columns', vars: { where: WHERE, count: '2' } },
  { key: 'summary.resized', vars: { where: WHERE, count: '1' } },
  { key: 'summary.reordered', vars: { where: WHERE } },
];

function cannedSession(): DesignerSession {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let settle: ((o: MessageOutcome) => void) | null = null;
  const stop = (): void => {
    if (timer) clearTimeout(timer);
    timer = null;
    settle?.({ k: 'stale' });
    settle = null;
  };
  return {
    models: async () => MODELS,
    computer: () => ({ id: 'gallery-atlas', name: 'atlas', running: true }),
    estimate: () => ({ key: 'estimate.price', vars: { amount: '$0.01' } }),
    send: (_wish, _spec) => new Promise<MessageOutcome>((resolve) => {
      stop();
      settle = resolve;
      const ex = layoutExamples()[0]!;
      const doc = ex.doc as { name: string; reason: string };
      timer = setTimeout(() => {
        settle = null;
        resolve({ k: 'card', doc: ex.doc, name: doc.name, reason: doc.reason, summary: SUMMARY, notes: [], usage: { lines: [{ key: 'cost.free' }] } });
      }, 800);
    }),
    cancel: stop,
    changed: stop,
    startOver: stop,
    close: stop,
  };
}

// Preview and Keep answer locally: a preview "starts" and ends on Discard; Keep answers as the Hub does today, with no
// durable store yet ('failed'), so the bar's retry state is on show too.
const WIRING: DesignerWiring = {
  open: cannedSession,
  preview: () => () => undefined,
  keep: async () => 'failed',
};

export default function ThemeDesignerTab() {
  return <ThemeDesignerEntry wiring={WIRING} />;
}
