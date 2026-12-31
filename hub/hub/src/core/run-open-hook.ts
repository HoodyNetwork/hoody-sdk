// run-open-hook.ts: useRunOpen(), the Apps Open step machine (core/run-open) bound to one computer.
//
// Contract, in plain words:
//   - The computer is the current one, or `target` when the caller passes it (a Board tile's computer, which may
//     not be the one the top bar shows). `target: null` means none.
//   - null while there is no computer; otherwise one machine for (computer, context generation). The computer is
//     compared by its ids and server name, so a caller that builds a new Target object on every render keeps its
//     machine. Its send is
//     runOpenSend over api(): declared kit rows only, never retried, never a fresh key (the machine owns the unknown-outcome rule).
//   - Every send carries the context captured when the machine was made. An account, realm or computer switch
//     makes a new machine; the old one's answers are dropped as stale and its new sends are refused unsent.
//   - Every launch-producing send (resolve, band create, band execute, replays included) checks, as it leaves,
//     that this session may still run things on the computer (can('computers.actions.exec')); without it the send
//     is refused unsent (send.ts mayLaunch). Status reads and Stop always go.
//   - An Open, a Stop or a Remove under way when its view goes (the window closes, the page moves on to the app) runs
//     to its end on the computer it was made for; cut off, it would leave an app half started and say the computer did
//     not answer. Reads (status, watch, find) end with the view, and a change asked for after it went is refused unsent.
//   - A press that has to wait before its Open can leave (a lock between tabs, a Restart's Stop) takes a `keep` at once:
//     an Open made through it leaves although the view went meanwhile, until the keep is released.
//   - An account or realm switch refuses its further sends at once, under way or not (alive).
//   - Once aborted, or after a switch, a dropped resolve answer has its secret values blanked (scrubResolveAnswer)
//     before it is discarded.
//   - Made in an effect, so the first render is null (and StrictMode's remount gets a live machine).
import { useEffect, useRef, useState } from 'react';
import { alive, capture, type Target } from './ctx';
import { useCurrentComputer } from './computer';
import { useCore } from './query';
import { can } from './token';
import { createRunOpen, scrubResolveAnswer, type RunOpen } from './run-open/index';
import { runOpenSend } from './run-open/send';

export interface UseRunOpenOptions {
  /** A server's "come back later", in ms, for the view to show, with the computer whose machine heard it (a request
   *  of a machine made for another computer, answered after a switch, names that computer, never the current one). */
  onRetryAfter?: (ms: number, target: Target) => void;
  /** The computer to open on, instead of the current one (undefined). null: none. */
  target?: Target | null;
}

/** One press's hold on the machine it was made on, from the press until `release`. */
export interface KeptOpen {
  /** An Open that leaves also when the view went after the press; once released it is refused unsent like any late one. */
  open: RunOpen['open'];
  /** A hold of its own for something that goes on after this one is released. null once released. */
  keep: () => KeptOpen | null;
  release: () => void;
}
/** The machine a view gets. */
export interface ViewRunOpen extends RunOpen {
  /** Holds the machine for a press whose Open leaves only after a wait. null once the view went. */
  keep?: () => KeptOpen | null;
}

// A computer without a project or computer id is none: the engine binds a machine only to a named computer (and throws
// for an unusable one), so no machine is made for it.
const named = (t: Target | null): t is Target => !!t && typeof t.project?.id === 'string' && t.project.id !== '' && typeof t.container?.id === 'string' && t.container.id !== '';
const targetKey = (t: Target | null): string => (named(t) ? `${t.project.id}\n${t.container.id}\n${t.container.server_name ?? ''}` : '');

/** Connects a page to the run opener. */
export function useRunOpen(o: UseRunOpenOptions = {}): ViewRunOpen | null {
  const current = useCurrentComputer();
  const target = o.target === undefined ? current : o.target;
  const key = targetKey(target);
  const latest = useRef(target);
  latest.current = target;
  const { gen } = useCore();
  const hold = useRef(o.onRetryAfter);
  hold.current = o.onRetryAfter;
  // The machine with the computer and generation it was made for: a render after a switch never hands out the old one.
  const [made, setMade] = useState<{ for: string; m: ViewRunOpen } | null>(null);
  const want = `${key}|${gen}`;
  useEffect(() => {
    const target = latest.current;
    if (!named(target)) { setMade(null); return; }
    const ctx = capture(target);
    const machine = (signal: AbortSignal): RunOpen => {
      const send = runOpenSend({
        ctx,
        target,
        signal,
        // A machine whose view ended (unmount, switch) is not alive: core refuses its sends unsent.
        alive: () => !signal.aborted && alive(ctx),
        onRetryAfter: (ms) => { hold.current?.(ms, target); },
        scrubDropped: (a) => { scrubResolveAnswer(a); },
        mayLaunch: () => can('computers.actions.exec'),
      });
      const guarded: typeof send = (t, m, p, q, b) => (signal.aborted || !alive(ctx) ? Promise.reject({ notSent: true, code: 'stale' }) : send(t, m, p, q, b));
      return createRunOpen({ send: guarded, computer: { project: target.project.id, computer_id: target.container.id } });
    };
    // Two machines: `view` ends with the view; `changes` carries what was asked for while the view stood, to its end.
    const gone = new AbortController();
    const done = new AbortController();
    const view = machine(gone.signal);
    const changes = machine(done.signal);
    // What still counts on `changes`: the changes under way and the presses that hold it.
    let out = 0;
    const over = () => { if (--out === 0 && gone.signal.aborted) done.abort(); };
    const whole = <A extends unknown[], R>(late: (...a: A) => Promise<R>, f: (...a: A) => Promise<R>) => async (...a: A): Promise<R> => {
      // Asked for after the view went: the ended machine refuses it unsent.
      if (gone.signal.aborted) return late(...a);
      out++;
      try { return await f(...a); } finally { over(); }
    };
    const keep = (): KeptOpen => {
      let held = true;
      out++;
      return {
        open: (...a) => (held ? changes : view).open(...a),
        keep: () => (held ? keep() : null),
        release: () => { if (held) { held = false; over(); } },
      };
    };
    setMade({ for: want, m: { ...view, keep: () => (gone.signal.aborted ? null : keep()), open: whole(view.open, changes.open), close: whole(view.close, changes.close), discard: whole(view.discard, changes.discard) } });
    return () => { gone.abort(); if (out === 0 || !alive(ctx)) done.abort(); };
  }, [want]);
  return key && made?.for === want ? made.m : null;
}
