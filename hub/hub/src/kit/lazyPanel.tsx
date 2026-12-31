// lazyPanel: a panel (a Drawer or Dialog body, a sheet) or a part of a page (a tab, a section) whose code arrives the
// first time it is drawn. The helper keeps the component's own props type, generics included (React.lazy erases them),
// and wraps its own Suspense.
//
//   const CodeSheet = lazyPanel(() => import('./parts/CodeSheet'), 'CodeSheet');
//   {open && <CodeSheet<Kind> … />}
//
// Code that does not arrive (the connection is gone, a deploy took the file away) never takes the page down: only the
// panel says that it didn't load, with Try again. A panel the person can close says it in a drawer of its own, any other
// part in its place. A panel that is drawn while closed (`open` or `isOpen` false, or `closed` says so) says nothing until
// it is opened, and opening it loads again. Where another try cannot help, the button offers a reload of the page instead:
// never by itself, a draft can be lost. An error of the panel's own code goes on to the page: one thrown while it draws, and a
// programming error thrown while its file runs (any other error thrown there is taken for code that did not arrive).
//
// A panel mounted only while open cannot keep state while closed (a held change, a draft): draw it closed, or import it
// statically. Call lazyPanel at module level, never in a render (each call is a new component).
import { Component, type ComponentType, createElement, type ReactNode, Suspense, useEffect, useReducer, useState } from 'react';
import { Button } from './controls/Button';
import { comesAhead } from './lazyPanel.ahead';
import { canReload, reloadPage } from './lazyPanel.reload';
import ownStrings from './lazyPanel.strings.en.json';
import { PanelWaits } from './lazyPanel.waits';
import { Drawer } from './overlays/Drawer';
import { ErrorState } from './states/States';
import { useStrings } from './strings';
import strings from './strings.en.json';

/** The loader's module, holding `name` as a component. */
type PanelModule<K extends string> = { readonly [P in K]: ComponentType<never> };

export interface LazyPanelOptions {
  /** Drawn while the code loads. Default: a panel the person can close (`onClose`, `onOpenChange`) says "Loading…" under the
   *  top bar when that takes noticeably long (lazyPanel.waits), and any other part draws nothing. */
  fallback?: ReactNode;
  /** For a panel drawn while closed whose own word for it is neither `open` nor `isOpen`. */
  closed?: (props: Readonly<Record<string, unknown>>) => boolean;
  /** `nothing`: a part the page is whole without (a hint, an offer) is left out when its code does not arrive. */
  failed?: 'say' | 'nothing';
  /** `false`: the code comes with the first open only, never ahead of it: a large part that few people open. */
  ahead?: boolean;
}

/** What `load()` rejected with, so that an error the panel's own code throws is told from code that did not arrive. */
const notArrived = new WeakSet<object>();

type Part = ComponentType<object>;
interface BoundaryProps { closed: boolean; newest: () => Part; draw: (part: Part) => ReactNode; failed: (again: (fault?: object) => void, error: unknown) => ReactNode }
interface BoundaryState { closed: boolean; error: unknown; part: Part }

class PanelBoundary extends Component<BoundaryProps, BoundaryState> {
  // `part`: the component of this one try. React draws a failed part once more by itself; a newer one taken there would load
  // again without end while the browser is offline.
  override state: BoundaryState = { closed: this.props.closed, error: undefined, part: this.props.newest() };
  static getDerivedStateFromError(error: unknown): Partial<BoundaryState> {
    return { error };
  }
  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): Partial<BoundaryState> | null {
    if (props.closed === state.closed) return null;
    if (props.closed) return { closed: true };
    // Opened: the newest one, which loads again if the last load failed and is the same one otherwise.
    return { closed: false, error: undefined, part: props.newest() };
  }
  override render(): ReactNode {
    const { error, closed, part } = this.state;
    if (error === undefined) return this.props.draw(part);
    if (typeof error !== 'object' || error === null || !notArrived.has(error)) throw error;
    return closed ? null : this.props.failed((fault) => this.setState({ error: fault, part: this.props.newest() }), error);
  }
}

/** A style file of the panel failed. Vite's loader counts it as loaded from then on: a second import would bring the panel
 *  without its look, so only a reload of the page brings it whole. */
const styleLost = (e: unknown): boolean => e instanceof Error && /Unable to preload CSS/i.test(e.message);

/** The file came and its own code failed while it ran. Browsers name a file that did not come a TypeError too, with words of
 *  their own (as shell/staleChunk.ts isChunkLoadError). */
const ownFault = (e: unknown): boolean =>
  e instanceof Error &&
  (/^(ReferenceError|SyntaxError|RangeError|TermGlobalError)$/.test(e.name) ||
    (e.name === 'TypeError' && !/dynamically imported module|module script|JavaScript MIME type|script load denied/i.test(e.message)));

/** The panel's place while its code has not arrived. `load` again first, then `again` draws the panel, or hands the page the
 *  error of the panel's own code. Many browsers keep a failed import and never ask for that file again: a second failure offers a
 *  reload instead. */
function NotArrived({ props, error, load, again }: { props: Readonly<Record<string, unknown>>; error: unknown; load: () => Promise<unknown>; again: (fault?: object) => void }) {
  const t = useStrings(strings);
  const own = useStrings(ownStrings);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(() => styleLost(error) && canReload());
  const retry = () => {
    setBusy(true);
    load().then(() => again(), (e: object) => {
      if (!notArrived.has(e)) return again(e); // the file came now and its own code failed: the page gets that error, without another load
      setBusy(false);
      setReload(canReload());
    });
  };
  const press = reload ? reloadPage : retry;
  const label = reload ? own('reload') : t('action.retry');
  const body = reload ? own('failed') : t('state.errorBody');
  const { onClose, onOpenChange } = props;
  const close = typeof onClose === 'function' ? () => void onClose() : typeof onOpenChange === 'function' ? () => void onOpenChange(false) : undefined;
  // One button for both, so that the focus stays on it when it changes.
  if (!close) return <ErrorState body={body} secondary={<Button icon="reload" busy={busy} onPress={press}>{label}</Button>} />;
  return (
    <Drawer
      overlayId="kit-lazy-panel"
      resizeKey="kit-lazy-panel"
      isOpen
      onOpenChange={(open) => { if (!open) close(); }}
      title={t('state.errorTitle')}
      size="sm"
      height="fit"
      primary={<Button variant="primary" busy={busy} onPress={press}>{label}</Button>}
    >
      <p role="alert">{body}</p>
    </Drawer>
  );
}

/** A component that renders `module[name]` once `load()` resolves, typed exactly as that export. */
export function lazyPanel<M extends PanelModule<K>, K extends string>(load: () => Promise<M>, name: K, options: LazyPanelOptions = {}): M[K] & { preload: () => Promise<void> } {
  const closedIn = (props: Readonly<Record<string, unknown>>): boolean => (options.closed ? options.closed(props) : props.open === false || props.isOpen === false);
  /** Whether this panel says "Loading…": open, one the person can close, and without a placeholder of its own. */
  const says = (props: Readonly<Record<string, unknown>>): boolean =>
    options.fallback === undefined && options.failed !== 'nothing' && !closedIn(props) && (typeof props.onClose === 'function' || typeof props.onOpenChange === 'function');
  let loading: Promise<M> | null = null;
  let arrived: M | null = null;
  const fetchModule = () =>
    (loading ??= load().then((m) => (arrived = m), (e: unknown) => {
      if (!styleLost(e)) loading = null; // a failed load (a stale chunk after a deploy) may be tried again
      const error = typeof e === 'object' && e !== null ? e : new Error(String(e));
      if (!ownFault(error)) notArrived.add(error);
      throw error;
    }));
  // One try. Not React.lazy: that shows itself 300 ms after its placeholder at the earliest, however fast the code comes.
  // A try keeps its failure for good, so a failed load also makes a new one, and the next mount (or a preload) tries again.
  const make = (): Part => {
    let failure: object | null = null;
    let trying: Promise<void> | null = null;
    const start = () =>
      (trying ??= fetchModule().then(() => undefined, (e: object) => {
        failure = e;
        Try = make();
      }));
    return function Arriving(props) {
      const [, drawAgain] = useReducer((n: number) => n + 1, 0);
      const waits = arrived === null && failure === null;
      if (waits) void start();
      useEffect(() => {
        if (!waits) return undefined;
        let there = true;
        void start().then(() => { if (there) drawAgain(); });
        return () => { there = false; };
      }, [waits]);
      // Code that was there from the first drawing has nothing to say. Otherwise both keep their places from now on: the panel its
      // state, and the words the time they stay.
      const [hadToWait] = useState(arrived === null);
      const part = arrived === null ? null : createElement(arrived[name] as ComponentType<object>, props);
      if (part === null && failure !== null) throw failure;
      return hadToWait ? <>{part ?? options.fallback}{says(props as Readonly<Record<string, unknown>>) && <PanelWaits waiting={part === null} />}</> : part;
    };
  };
  let Try = make();
  const newest = () => Try;
  function LazyPanel(props: Record<string, unknown>) {
    return (
      <PanelBoundary
        closed={closedIn(props)}
        newest={newest}
        draw={(Part) => <Suspense fallback={options.fallback ?? null}><Part {...props} /></Suspense>}
        failed={(again, error) => (options.failed === 'nothing' ? null : <NotArrived props={props} error={error} load={fetchModule} again={again} />)}
      />
    );
  }
  LazyPanel.displayName = `lazyPanel(${name})`;
  /** Start loading before the first open (a hover or focus on the control that opens it). */
  LazyPanel.preload = () => fetchModule().then(() => undefined);
  // The shell asks for it once the page has come to rest, so that the first press does not wait for the network.
  if (options.ahead !== false) comesAhead(() => (loading ? Promise.resolve() : LazyPanel.preload()));
  return LazyPanel as unknown as M[K] & { preload: () => Promise<void> };
}
