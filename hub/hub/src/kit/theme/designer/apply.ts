// The panel's Preview and Keep over core's theme apply seam (core/themeApply.ts: the shell registers the real one at
// boot). Preview hands over the card's NORMALIZED document; the shell resolves it with its own inputs and owns every
// rule of a live preview (one at a time, never stored, ended by an identity change or Reset, the route kept, the
// designer's Keep/Discard bar left on top). Keep hands over the CANONICAL document (what is saved: canonicalText of it
// is the stored text, which readStored reads back) with its normalized form beside it. Both take along what stands behind
// the design's own data, and Keep where the design is shown.
// Keeping is never retried: a throw before anything was sent is 'failed', a rejection is 'unknown'.
import type { KeepDoc, KeepResult, PreviewHandle, PreviewOptions } from '@core/themeApply';
import { canonicalText, type Normalized } from '../v3/read';

/** The seam's two calls as the designer uses them: core's previewTheme and keepTheme (not core's ThemeApply, which
 *  is the shell's registered implementation). */
export interface DesignerApply {
  previewTheme(doc: Normalized, o: PreviewOptions): PreviewHandle;
  keepTheme(doc: KeepDoc): Promise<KeepResult>;
}

export type { KeepDoc, KeepResult };

/** The panel's two steps over the seam. `docsOf` gives a card's two forms; `accountOf` names the account a keep is for
 *  (core's shown account). `preview` answers null when no preview started (no shell registered yet).
 *  A keep whose outcome was 'unknown' may have been saved, so the same canonical document is never sent again for that
 *  account from these steps: a later keep of it (another card, another preview, the panel opened again) answers
 *  'unknown' at once, with nothing sent. (Until the theme store can be read back, nothing reconciles it.) Two keeps of
 *  the same document for the same account at once make one write: the second takes the first's answer. */
export function panelSteps(apply: DesignerApply, docsOf: (doc: unknown) => KeepDoc, accountOf: () => string = () => '') {
  const uncertain = new Set<string>();
  const pending = new Map<string, Promise<KeepResult>>();
  return {
    preview(doc: unknown, onEnded?: () => void): (() => void) | null {
      let started = false;
      let selfEnded = false;
      let told = false;
      const { normalized, connections } = docsOf(doc);
      const h = apply.previewTheme(normalized, {
        ...(connections ? { connections } : {}),
        onEnded: (why) => {
          // The panel's own end (Discard, Esc, close: `selfEnded`, set before it asks) and a keep it asked for need no
          // callback. Every other end does, 'ended' included: the seam also says 'ended' when the SHELL ends a preview
          // (its own End preview, or a themed shell that cannot draw), and the panel must then drop its bar. An end
          // before previewTheme returned is a preview that never started (answered null below). Once per preview.
          if (!started || told || why === 'kept' || (why === 'ended' && selfEnded)) return;
          told = true;
          onEnded?.();
        },
      });
      if (!h.live) return null;
      started = true;
      return () => {
        selfEnded = true;
        h.end();
      };
    },
    keep(doc: unknown): Promise<KeepResult> {
      let key: string;
      let docs: KeepDoc;
      try {
        const { canonical, normalized, place, connections } = docsOf(doc);
        docs = { canonical, normalized, ...(place ? { place } : {}), ...(connections ? { connections } : {}) };
        key = JSON.stringify([accountOf(), place ?? '', connections ?? null, canonicalText(canonical)]);
      } catch {
        return Promise.resolve('failed');
      }
      if (uncertain.has(key)) return Promise.resolve('unknown');
      // A keep of the same document for the same account still in flight: this one waits for its answer (one write).
      const running = pending.get(key);
      if (running) return running;
      // Reserved before it is sent: a second keep asked for while keepTheme runs (it draws, so it can call back here)
      // waits for this answer too.
      let settle!: (r: KeepResult) => void;
      const answer = new Promise<KeepResult>((resolve) => { settle = resolve; });
      pending.set(key, answer);
      const done = (r: KeepResult): void => {
        pending.delete(key);
        if (r === 'unknown') uncertain.add(key);
        settle(r);
      };
      try {
        Promise.resolve(apply.keepTheme(docs)).then(done, () => done('unknown'));
      } catch {
        done('failed');
      }
      return answer;
    },
  };
}
