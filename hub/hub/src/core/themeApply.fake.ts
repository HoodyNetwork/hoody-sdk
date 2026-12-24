// A test fake of the theme apply seam (core/themeApply.ts) for a theme editor's tests: it records every call, keeps
// one preview at a time like the shell does, and fires onEnded. Register it with registerThemeApply(fake.impl).
import type { Normalized } from '../kit/theme/v3/read';
import type { KeepDoc, KeepResult, PreviewEnd, PreviewHandle, PreviewOptions, ThemeApply } from './themeApply';

export interface FakeThemeApply {
  readonly impl: ThemeApply;
  /** Every call, in order. */
  readonly calls: Array<{ kind: 'preview'; doc: Normalized } | { kind: 'keep'; doc: KeepDoc } | { kind: 'ended'; why: PreviewEnd }>;
  /** The document drawing now, or null. */
  current(): Normalized | null;
  /** Ends the drawing preview as the shell would (an account change, a reset, the page going). */
  endCurrent(why: PreviewEnd): void;
  /** What the next keep answers (default 'kept'; 'kept' also ends the drawing preview with 'kept'). */
  keepAnswers(r: KeepResult): void;
}

export function createFakeThemeApply(): FakeThemeApply {
  const calls: FakeThemeApply['calls'] = [];
  let shown: { doc: Normalized; o: PreviewOptions; ended: boolean } | null = null;
  let answer: KeepResult = 'kept';
  const finish = (p: NonNullable<typeof shown>, why: PreviewEnd) => {
    if (p.ended) return;
    p.ended = true;
    if (shown === p) shown = null;
    calls.push({ kind: 'ended', why });
    try {
      p.o.onEnded?.(why);
    } catch {
      /* the caller's own */
    }
  };
  const impl: ThemeApply = {
    preview(doc, o): PreviewHandle {
      calls.push({ kind: 'preview', doc });
      if (shown) finish(shown, 'replaced');
      const mine = { doc, o, ended: false };
      shown = mine;
      return {
        end: () => finish(mine, 'ended'),
        get live() {
          return !mine.ended;
        },
      };
    },
    keep(doc) {
      calls.push({ kind: 'keep', doc });
      if (answer === 'kept' && shown) finish(shown, 'kept');
      return Promise.resolve(answer);
    },
  };
  return {
    impl,
    calls,
    current: () => shown?.doc ?? null,
    endCurrent: (why) => {
      if (shown) finish(shown, why);
    },
    keepAnswers: (r) => {
      answer = r;
    },
  };
}
