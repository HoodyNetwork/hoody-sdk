// lazyPanel: a panel (a Drawer or Dialog body, a sheet) whose code arrives the first time it is drawn. A page mounts
// such a panel only while it is open, so its module is a natural on-first-open chunk. The helper keeps the
// component's own props type, generics included (React.lazy erases them), and wraps its own Suspense.
//
//   const CodeSheet = lazyPanel(() => import('./parts/CodeSheet'), 'CodeSheet');
//   {open && <CodeSheet<Kind> … />}
//
// A panel that keeps state while closed (a held change, a draft) must stay a static import: it has to be mounted to
// keep it. Call lazyPanel at module level, never in a render (each call is a new component).
import { type ComponentType, lazy, type LazyExoticComponent, type ReactNode, Suspense } from 'react';

/** The loader's module, holding `name` as a component. */
type PanelModule<K extends string> = { readonly [P in K]: ComponentType<never> };

export interface LazyPanelOptions {
  /** Drawn while the code loads (default nothing: the panel's own frame appears with its content). */
  fallback?: ReactNode;
}

/** A component that renders `module[name]` once `load()` resolves, typed exactly as that export. */
export function lazyPanel<M extends PanelModule<K>, K extends string>(load: () => Promise<M>, name: K, options: LazyPanelOptions = {}): M[K] & { preload: () => Promise<void> } {
  let loading: Promise<M> | null = null;
  const fetchModule = () =>
    (loading ??= load().catch((e: unknown) => {
      loading = null; // a failed load (a stale chunk after a deploy) may be tried again
      throw e;
    }));
  // React keeps a lazy component's rejection for good: after a failed load the next open would throw it again without
  // calling `load()`. So a failed load also makes a new lazy component, and the next mount (or a preload) tries again.
  const make = (): LazyExoticComponent<ComponentType<object>> =>
    lazy(() =>
      fetchModule().then(
        (m) => ({ default: m[name] as ComponentType<object> }),
        (e: unknown) => {
          Lazy = make();
          throw e;
        },
      ),
    );
  let Lazy = make();
  const fallback = options.fallback ?? null;
  function LazyPanel(props: object) {
    return (
      <Suspense fallback={fallback}>
        <Lazy {...props} />
      </Suspense>
    );
  }
  LazyPanel.displayName = `lazyPanel(${name})`;
  /** Start loading before the first open (a hover or focus on the control that opens it). */
  LazyPanel.preload = () => fetchModule().then(() => undefined);
  return LazyPanel as unknown as M[K] & { preload: () => Promise<void> };
}
