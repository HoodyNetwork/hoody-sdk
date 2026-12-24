// Shell-level error boundaries. The reset must not depend on
// the themed shell:
// - a crash in a themed shell draws FULL's shell, with a fresh controller (a new mount), inside a second boundary;
// - if that fails too (the controller itself throws), a bare page: the page and the Reset button only;
// - the Reset button lives in its own tiny boundary, with no theme input and outside both shells;
// - a crash in a Composed page first falls back to FULL's arrangement for that page (ComposedBoundary);
// - the page boundary (app/pageRouter.tsx PageBoundary) stays the last line for a page's own crash.
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useStrings } from '@kit/strings';
import { resetHref } from './resetLoad';
import { endThemePreview } from './themePreview';
import strings from './strings.en.json';
import s from './AppShell.module.css';

interface Props {
  /** What draws instead, once the children threw. */
  fallback: ReactNode;
  /** Told once, when the children throw (tests, the console). */
  onFail?: (error: unknown) => void;
  /** Another value draws the children again (a different shell document: a preview starting or ending). */
  resetKey?: unknown;
  children: ReactNode;
}

/** A boundary that draws `fallback` once its children threw, until `resetKey` changes (the shell does not retry the
 *  same document: the next load does). */
export class FallbackBoundary extends Component<Props, { failed: boolean; key: unknown }> {
  override state = { failed: false, key: this.props.resetKey };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  static getDerivedStateFromProps(p: Props, st: { failed: boolean; key: unknown }): { failed: boolean; key: unknown } | null {
    return p.resetKey === st.key ? null : { failed: false, key: p.resetKey };
  }
  override componentDidCatch(error: unknown, _info: ErrorInfo): void {
    this.props.onFail?.(error);
    if (import.meta.env.MODE !== 'test') console.error('hub: shell part failed', error);
  }
  override render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** A preview drawing ends as 'reset' before the reset load (a failure here never stops the link). */
const endPreviewForReset = () => {
  try {
    endThemePreview('reset');
  } catch {
    /* the link still loads */
  }
};

/** Reloads this page as a reset load (`?hub-theme=default`). Plain HTML: no kit control, no theme token it needs. */
function ResetButton() {
  const t = useStrings(strings);
  return (
    <a className={s.reset} href={resetHref()} data-hub-reset="" onClick={endPreviewForReset}>
      {t('reset.defaultHub')}
    </a>
  );
}
/** The Reset button in its own boundary: a failure of anything else can't take it down. If even its strings fail, the
 *  English words. */
export function ResetPart() {
  return (
    <FallbackBoundary
      fallback={
        <a className={s.reset} href={resetHref()} data-hub-reset="" onClick={endPreviewForReset}>
          {strings['reset.defaultHub']}
        </a>
      }
    >
      <ResetButton />
    </FallbackBoundary>
  );
}

/** The last shell: the page and the Reset button only (no controller, no chrome, no theme). */
export function BarePage({ children }: { children: ReactNode }) {
  return (
    <div className={s.bare} data-hub-bare="">
      <ResetPart />
      <main id="hub-main" data-hub-content="" className={s.bareMain} tabIndex={-1}>
        <FallbackBoundary fallback={null}>{children}</FallbackBoundary>
      </main>
    </div>
  );
}

/**
 * The shell, boundaried. `themed` draws the themed shell (null: FULL is the shell already); `full` draws FULL's shell,
 * each call a fresh mount (a fresh controller). Both get the page as `children`.
 */
export function ShellBoundaries({ themed, themedKey, full, page, onFail }: { themed: (() => ReactNode) | null; themedKey?: unknown; full: () => ReactNode; page: ReactNode; onFail?: (stage: 'themed' | 'full', error: unknown) => void }) {
  // Both shapes are one boundary over one shell frame, so a switch between them (a preview starting or ending) keeps
  // the frame and the page mounted; the boundary's key draws its children again after a crash of another document.
  // Each factory runs inside its own boundary (Draw), so a throw while building a shell (reading FULL, resolving a
  // document) falls back as a throw while drawing it does.
  const fullShell = (key: unknown) => (
    <FallbackBoundary resetKey={key} fallback={<BarePage>{page}</BarePage>} onFail={(e) => onFail?.('full', e)}>
      <Draw draw={full} />
    </FallbackBoundary>
  );
  if (!themed) return fullShell(FULL_KEY);
  return (
    <FallbackBoundary resetKey={themedKey} fallback={fullShell(FULL_KEY)} onFail={(e) => onFail?.('themed', e)}>
      <Draw draw={themed} />
    </FallbackBoundary>
  );
}
const FULL_KEY = 'full';

/** Calls a shell factory during its own render (inside the boundary above it). */
function Draw({ draw }: { draw: () => ReactNode }) {
  return draw();
}

/** A Composed page (`<Composed>`): a crash in its themed arrangement draws FULL's arrangement for that page; the
 *  page boundary (pageRouter) still catches a crash of that one. */
export function ComposedBoundary({ full, children, onFail }: { full: () => ReactNode; children: ReactNode; onFail?: (error: unknown) => void }) {
  return (
    <FallbackBoundary fallback={full()} onFail={onFail}>
      {children}
    </FallbackBoundary>
  );
}
