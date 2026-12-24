// themeApply.ts: the seam a theme editor (kit, the designer) uses to show a theme in the live shell and to keep it,
// without importing the shell (kit cannot). The shell registers the implementation once at boot
// (shell/themePreview.ts installThemeApply); only it calls registerThemeApply.
// - previewTheme(doc, { onEnded }) draws a normalized document in the shell now: nothing is stored or synced. One
//   preview at a time: a new one ends the old with 'replaced'. It ends with 'identity' on an account, realm or target
//   change, 'reset' when the person resets to the default Hub, 'unload' when the page goes, 'kept' when keepTheme saved
//   it, and 'ended' when the caller ends it (end() is idempotent) or when no shell can draw it.
// - keepTheme({ canonical, normalized }) saves the CANONICAL document (the strict one, compact JSON = the stored text,
//   which readStored reads back) as the account's theme; `normalized` is the same document as drawn, for the shell's
//   own preview while it saves. 'kept', 'changed' (the account's theme moved meanwhile), 'failed' (refused, nothing can
//   save yet, or the implementation threw before anything was sent) or 'unknown' (the save may or may not have
//   happened: the implementation's promise rejected). The caller never retries an 'unknown'.
// - Before registration: previewTheme answers live false and tells onEnded('ended'); keepTheme resolves 'failed'.
// - themePreviewLive() / useThemePreviewLive(): a preview is drawing. While it is, nothing writes a preference or a
//   table's saved view (the shell's prefs, DataTable's preview), so a look the person only tries leaves no trace.
import { useSyncExternalStore } from 'react';
import type { Normalized } from '../kit/theme/v3/read';
import type { Json } from '../kit/theme/v3/walk';

export type PreviewEnd = 'ended' | 'replaced' | 'kept' | 'identity' | 'unload' | 'reset';
export type KeepResult = 'kept' | 'changed' | 'failed' | 'unknown';

export interface PreviewOptions {
  /** Told once, when this preview stops drawing, with why. Never told twice; a throw here is the caller's own. */
  onEnded?(why: PreviewEnd): void;
}
export interface PreviewHandle {
  /** Stops this preview and restores what was drawn before it; a second call does nothing. */
  end(): void;
  /** Whether this preview is drawing now. */
  readonly live: boolean;
}
/** What keepTheme saves: the canonical document (stored as canonicalText(canonical)) and its normalized form. */
export interface KeepDoc {
  readonly canonical: Json;
  readonly normalized: Normalized;
}
export interface ThemeApply {
  preview(doc: Normalized, o: PreviewOptions): PreviewHandle;
  keep(doc: KeepDoc): Promise<KeepResult>;
}

let impl: ThemeApply | null = null;
let live = false;
const liveListeners = new Set<() => void>();

const tell = (o: PreviewOptions, why: PreviewEnd) => {
  try {
    o.onEnded?.(why);
  } catch {
    /* the caller's own */
  }
};

/** The shell's implementation (shell/themePreview.ts, once at boot). Returns the removal (tests). */
export function registerThemeApply(next: ThemeApply): () => void {
  impl = next;
  return () => {
    if (impl === next) impl = null;
  };
}

/** Draws `doc` in the shell now (see the contract above). */
export function previewTheme(doc: Normalized, o: PreviewOptions = {}): PreviewHandle {
  if (!impl) {
    tell(o, 'ended');
    return { end() {}, live: false };
  }
  return impl.preview(doc, o);
}

/** Saves `doc.canonical` as the account's theme (see the contract above). Never rejects: a synchronous throw (nothing
 *  sent) is 'failed', a rejection (the outcome unknown) is 'unknown'. */
export function keepTheme(doc: KeepDoc): Promise<KeepResult> {
  if (!impl) return Promise.resolve('failed');
  let sent: Promise<KeepResult>;
  try {
    sent = impl.keep(doc);
  } catch {
    return Promise.resolve('failed');
  }
  return Promise.resolve(sent).catch((): KeepResult => 'unknown');
}

/** The implementation says whether a preview is drawing (only the shell's implementation calls it). */
export function setThemePreviewLive(on: boolean): void {
  if (live === on) return;
  live = on;
  for (const l of [...liveListeners]) l();
}
/** A preview is drawing now: preference and saved-view writes are skipped. */
export const themePreviewLive = (): boolean => live;
/** The same, for a component. */
export function useThemePreviewLive(): boolean {
  return useSyncExternalStore(
    (l) => {
      liveListeners.add(l);
      return () => liveListeners.delete(l);
    },
    () => live,
    () => false,
  );
}
