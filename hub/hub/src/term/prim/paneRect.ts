// The shell's content pane as a rectangle on the screen: what is left of the terminal beside the sidebar, under the top
// bar and above the status line. The shell says which of its edges are taken (PaneEdges: it knows whether its sidebar
// shows); a side sheet reads usePaneRect() and stays inside it, so the top bar, the status line and the whole sidebar
// stay in view beside an open drawer. Outside a shell (a component drawn alone) the pane is the whole terminal.
import { createContext, createElement, useContext, useMemo, type ReactElement, type ReactNode } from 'react';
import { useTerminalSize } from './size';

/** Cells the shell keeps for itself on each side of the content pane. */
export interface PaneEdgesValue { left: number; top: number; bottom: number }
/** The content pane on the screen, in cells. */
export interface PaneRect { left: number; top: number; width: number; height: number }

const Ctx = createContext<PaneEdgesValue | null>(null);

/** Set by the shell around everything it draws: the columns of its sidebar (0 while hidden) and the rows of its bars. */
export function PaneEdges({ left, top, bottom, children }: PaneEdgesValue & { children?: ReactNode }): ReactElement {
  const value = useMemo(() => ({ left, top, bottom }), [left, top, bottom]);
  return createElement(Ctx.Provider, { value }, children);
}

/** The content pane's rectangle; re-renders the caller when the terminal's size or the shell's edges change. */
export function usePaneRect(): PaneRect {
  const edges = useContext(Ctx);
  const { width, height } = useTerminalSize();
  return useMemo(() => {
    const left = Math.min(Math.max(0, edges?.left ?? 0), Math.max(0, width - 1));
    const top = Math.min(Math.max(0, edges?.top ?? 0), Math.max(0, height - 1));
    const bottom = Math.max(0, edges?.bottom ?? 0);
    return { left, top, width: Math.max(1, width - left), height: Math.max(1, height - top - bottom) };
  }, [edges, width, height]);
}
