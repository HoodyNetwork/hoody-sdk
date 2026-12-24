// The shell's side of the theme apply seam (core/themeApply.ts): a previewed document draws in the live shell, and
// nothing about it is stored or synced.
// - One preview at a time; a new one ends the old with 'replaced'. The shell draws usePreviewShell() over the account's
//   or the page's theme, also on a reset load (the person started it after load); its end returns to what was drawn
//   before (the reset view on a reset load), in the same render: the shell frame stays mounted, so no flash and no
//   page remount. The tier comes from the shell's own media at every render (grid/shellGrid.ts), so a preview follows
//   a tier change as any theme does.
// - Ends: an account or realm change (the core teardown, every reason; any core generation move, a realm fallback
//   included) or a computer target change 'identity'; the Reset link 'reset'; the page
//   going (pagehide) 'unload'; a crash of the previewed shell 'ended' (the boundary draws FULL's shell).
// - The route never moves: a preview whose nav leaves out the shown page still shows it.
// - While a preview draws, core's themePreviewLive() is on: shell/prefs.ts writes no preference and DataTable keeps
//   no saved view. The preview sets no inert and moves no focus of its own, and opens no top-layer element.
// - keepTheme answers 'failed': nothing can save a theme yet (the account's theme write comes with the theme store).
import { useSyncExternalStore } from 'react';
import { hostEnv } from '@core/host-env';
import { onBump } from '@core/ctx';
import { onTeardown, snapshot, subscribe } from '@core/shell';
import { registerThemeApply, setThemePreviewLive, type PreviewEnd, type PreviewHandle, type PreviewOptions, type ThemeApply } from '@core/themeApply';
import type { Normalized } from '@kit/theme/v3/read';
import { shellThemeOf, type ShellTheme } from './shellTheme';

interface Shown {
  readonly theme: ShellTheme;
  readonly o: PreviewOptions;
  /** The computer target's key when it began (targetKey): a change ends it. */
  readonly target: string;
  ended: boolean;
}
let shown: Shown | null = null;
const listeners = new Set<() => void>();
const notify = () => {
  setThemePreviewLive(shown !== null);
  for (const l of [...listeners]) l();
};

function finish(p: Shown, why: PreviewEnd): void {
  if (p.ended) return;
  p.ended = true;
  if (shown === p) {
    shown = null;
    notify();
  }
  try {
    p.o.onEnded?.(why);
  } catch {
    /* the caller's own */
  }
}

/** Ends the drawing preview, if any, with `why` (the shell's own ends: Reset, a crash). */
export function endThemePreview(why: PreviewEnd): void {
  if (shown) finish(shown, why);
}

const shellThemeApply: ThemeApply = {
  preview(doc: Normalized, o: PreviewOptions): PreviewHandle {
    let theme: ShellTheme;
    try {
      theme = shellThemeOf(doc, true);
    } catch {
      // A document the shell cannot resolve never draws; the one drawing stays.
      try {
        o.onEnded?.('ended');
      } catch {
        /* the caller's own */
      }
      return { end() {}, live: false };
    }
    const mine: Shown = { theme, o, target: targetKey(), ended: false };
    const before = shown;
    shown = mine;
    if (before) {
      before.ended = true;
      try {
        before.o.onEnded?.('replaced');
      } catch {
        /* the caller's own */
      }
    }
    notify();
    return {
      end: () => finish(mine, 'ended'),
      get live() {
        return !mine.ended;
      },
    };
  },
  keep: () => Promise.resolve('failed'),
};

/** The computer target's key ('' for none): a preview ends when it changes (a new target object for the same computer
 *  is no change). Read only while a preview draws, never at install: app/main.tsx installs at module load, before
 *  shared.js has loaded, where the core snapshot throws and the Hub would never draw. */
function targetKey(): string {
  const t = snapshot().target;
  return t ? `${t.project.id}\n${t.container.id}` : '';
}

let installed: (() => void) | null = null;
/** Registers the shell's implementation (app/main.tsx, at boot). Returns the removal (tests). */
export function installThemeApply(): () => void {
  if (!installed) {
    const offs = [
      registerThemeApply(shellThemeApply),
      onTeardown(() => endThemePreview('identity')),
      // Any generation move (a realm fallback moves it without a teardown) and a computer target change end it too.
      onBump(() => endThemePreview('identity')),
      subscribe(() => {
        if (shown && targetKey() !== shown.target) finish(shown, 'identity');
      }),
      hostEnv().onLifecycle('pagehide', () => endThemePreview('unload')),
    ];
    installed = () => {
      for (const off of offs) off();
      installed = null;
      endThemePreview('ended');
    };
  }
  return installed;
}

/** The previewed theme drawing now (its shell and frame), or null. */
export function usePreviewTheme(): ShellTheme | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => shown?.theme ?? null,
    () => null,
  );
}
