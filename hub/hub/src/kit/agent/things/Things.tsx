// Things: what a chat's agent worked on, by name, for the answers under it (things.pure.ts says which and when a name leads anywhere).
// A note's name is asked of its own Notes, once while the chat is open and again after the agent changed it, through the host (`noteName`); without an answer
// (deleted, no access, not reached) it has no name here, and the word in the answer stays a word. Nothing of it is drawn.
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { computerState, hostEnv } from '@core';
import { useLinkHost, type HostComputer, type LinkHostValue } from '../linkHost';
import type { ConvBlock, StepView } from '../source';
import { computerAt, noteKey, notesAt, NO_THINGS, thingsOf, touchedIn, waitingIn, workOn, type Thing, type Things as Known, type Touched } from './things.pure';

const Here = createContext<Known>(NO_THINGS);
export const useThings = (): Known => useContext(Here);

// Names cost a long chat nothing it does not show: an answer far from the screen keeps its plain words and is not drawn again when the
// names arrive. The object in this context stays the same all the while, so its readers are drawn again only when they are told.
interface NearNames {
  /** `tell` gets the things once `el` is near the screen, and again at each change. Returns how to sign off. */
  watch: (el: Element, what: string, tell: (x: Known) => void) => () => void;
  say: (x: Known) => void;
  /** The things, for words that were near the screen before. */
  known: (what: string) => Known | null;
}
const Near = createContext<NearNames | null>(null);
/** So far outside the log an answer gets its names, one screen each way: before one scrolls or tabs to it. */
const AHEAD = '100% 0%';
/** So many answers get their names in one idle moment. */
const AT_ONCE = 2;
/** Names wait for an idle browser at most this long, in ms. */
const LATEST = 500;

/** Anything to show: a name, or a changed note without one. */
const some = (x: Known): boolean => x.all.length + x.waits.size > 0;

function nearNames(): NearNames {
  // Nothing to look with: every answer counts as near, and has its names at once.
  const looks = hostEnv().browserPage === true && typeof IntersectionObserver !== 'undefined';
  let now = NO_THINGS;
  let eye: IntersectionObserver | null = null;
  let planned = false;
  const all = new Map<Element, { what: string; tell: (x: Known) => void }>(), near = new Set<Element>(), before = new Set<string>();
  /** Near and without names yet; and those that have names, after a change. */
  const late = new Set<Element>(), again = new Set<Element>();
  const came = (el: Element) => {
    late.delete(el);
    again.delete(el);
    eye?.unobserve(el);
    const x = all.get(el);
    if (!x) return;
    near.add(el);
    before.add(x.what);
    x.tell(now);
  };
  // The words, scrolling and typing go first: names come a few answers at a time, when the browser has nothing else to do.
  const work = () => {
    planned = false;
    for (const el of [...late, ...again].slice(0, AT_ONCE)) came(el);
    if (late.size + again.size > 0) plan();
  };
  const plan = () => {
    if (planned) return;
    planned = true;
    if (typeof requestIdleCallback === 'function') requestIdleCallback(work, { timeout: LATEST });
    else setTimeout(work, 30);
  };
  const look = (el: Element) => {
    if (!looks || before.has(all.get(el)?.what ?? '')) { came(el); return; }
    eye ??= new IntersectionObserver((seen) => {
      // A chat opens at its end: the last ones first. One that was only scrolled past goes off the list again: the answers one stops at never
      // wait behind it.
      for (const { target, isIntersecting } of [...seen].reverse()) { if (isIntersecting && all.has(target)) late.add(target); else late.delete(target); }
      if (late.size > 0) plan();
    }, { root: el.closest('[role="log"]'), rootMargin: AHEAD });
    eye.observe(el);
  };
  return {
    known: (what) => (before.has(what) ? now : null),
    watch: (el, what, tell) => {
      all.set(el, { what, tell });
      // A chat without a thing watches nothing.
      if (some(now)) look(el);
      return () => {
        all.delete(el);
        near.delete(el);
        late.delete(el);
        again.delete(el);
        eye?.unobserve(el);
        if (all.size === 0) { eye?.disconnect(); eye = null; }
      };
    },
    say: (x) => {
      const first = !some(now) && some(x);
      now = x;
      if (!looks) for (const el of near) came(el);
      else if (near.size > 0) { for (const el of near) again.add(el); plan(); }
      if (first) for (const el of all.keys()) if (!near.has(el)) look(el);
    },
  };
}

const NOBODY: readonly HostComputer[] = [];
const NONE_REST: ReadonlySet<string> = new Set();
const UNNAMED: ReadonlyMap<string, string | null> = new Map();

/** The things of a chat, for every answer in `children`. */
export function Things({ turns, children }: { turns: readonly (readonly ConvBlock[])[]; children: ReactNode }) {
  const host = useLinkHost();
  const runs = host?.runs ?? null, ask = host?.noteName, rows = host?.computers?.rows, want = host?.want;
  const others = useMemo<readonly HostComputer[]>(() => rows?.flatMap((r) => (r.project_id && r.name ? [{ id: r.id, project: r.project_id, name: r.name, ...(r.server_name ? { server: r.server_name } : {}) }] : [])) ?? NOBODY, [rows]);
  // A computer that is known not to run is not asked. It stays in `others`: a name two computers have leads nowhere, running or not.
  const rests = useMemo<ReadonlySet<string>>(() => (rows ? new Set(rows.filter((r) => r.status !== undefined && computerState(r.status) !== 'running').map((r) => r.id)) : NONE_REST), [rows]);
  const at = notesAt(turns), work = workOn(turns);
  const sig = at.map((x) => { const w = work.get(noteKey(x)); return `${noteKey(x)}|${x.notebook ?? ''}|${w?.times ?? 0}|${w?.changes ?? 0}`; }).join('\n');
  // By computer and id: a command may name its computer or leave it out, and it is one note. null: asked, and it has none.
  const [names, setNames] = useState<ReadonlyMap<string, string | null>>(UNNAMED);
  /** For each note asked for: how many changes of it were done by then. */
  const asked = useRef(new Map<string, number>());
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    if (!ask) return;
    const wanted = new Map<string, { computer: HostComputer; x: (typeof at)[number]; changes: number }>();
    for (const x of at) {
      const computer = computerAt(x.on, runs, others);
      if (!computer) { if (x.on !== '') want?.(); continue; }
      if (rests.has(computer.id)) continue;
      const key = `${computer.id}|${x.id}`, was = wanted.get(key), changes = work.get(noteKey(x))?.changes ?? 0;
      wanted.set(key, was ? { ...was, changes: was.changes + changes } : { computer, x, changes });
    }
    for (const [key, { computer, x, changes }] of wanted) {
      if (asked.current.get(key) === changes) continue;
      asked.current.set(key, changes);
      // The former name stands until the answer is there. An answer that a later question overtook says nothing.
      void ask(computer, x.notebook, x.id).then((name) => {
        if (!alive.current || asked.current.get(key) !== changes) return;
        setNames((was) => (was.get(key) === name ? was : new Map(was).set(key, name)));
        // Not answered: asked again when the agent works on this note, or another one, again. Until then it has no name here.
      }, () => { if (asked.current.get(key) === changes) asked.current.delete(key); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sig` names what `at` and `work` hold
  }, [sig, ask, runs, others, rests, want]);
  const named = new Map(at.flatMap((x) => {
    const computer = computerAt(x.on, runs, others), name = computer && names.get(`${computer.id}|${x.id}`);
    return computer && name ? [[noteKey(x), { name, computer }] as const] : [];
  }));
  const waits = new Map(at.flatMap((x) => {
    const computer = ask && computerAt(x.on, runs, others), key = computer ? `${computer.id}|${x.id}` : '';
    return computer && !names.get(key) ?[[noteKey(x), key] as const] : [];
  }));
  const now = thingsOf(turns, runs, named, waits);
  // The same things in new objects are no change: the answers are not drawn again.
  const says = now.all.map((x) => `${x.key}|${x.name}`).join('\n') + '\n\n' + [...now.notes.keys(), '', ...now.twice, '', ...now.waits.keys()].join('\n');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `says` names what `now` holds
  const things = useMemo(() => now, [says]);
  const [near] = useState(nearNames);
  useEffect(() => { near.say(things); }, [near, things]);
  return <Here.Provider value={things}><Near.Provider value={near}>{children}</Near.Provider></Here.Provider>;
}

/** The things, for an answer (or a row under one) whose box is `box`: none until it is near the screen, and from then on always the
 *  newest. The first drawing is the plain words, except of one that was near before (`what`: its words): a row of a long chat comes
 *  and goes, and comes back as it was. `on`: it wants them at all. */
export function useNearThings(box: RefObject<Element | null>, what: string, on = true): Known {
  const near = useContext(Near);
  const [things, setThings] = useState<Known>(() => near?.known(what) ?? NO_THINGS);
  useEffect(() => (on && near && box.current ? near.watch(box.current, what, setThings) : undefined), [on, near, box, what]);
  return on ? things : NO_THINGS;
}

/** Opens a thing, and nothing else: a note or a file beside the chat where there is a place for it, else the Hub's own page. */
export function openThing(x: Thing, host: LinkHostValue): void {
  if (x.kind === 'file' && x.path) { host.beside?.({ path: x.path, folder: false }); return; }
  if (x.kind === 'note' && x.id && host.beside) { host.beside({ note: { computer: x.computer, id: x.id, name: x.name, page: x.page, ...(x.notebook ? { notebook: x.notebook } : {}) } }); return; }
  host.openHub(x.page);
}
/** A file has no page of its own here: it opens beside the chat or not at all (its whole path has its own menu). */
export const opens = (x: Thing, host: LinkHostValue | null): host is LinkHostValue => host !== null && (x.kind !== 'file' || !!host.beside);

const NO_STEPS: readonly StepView[] = [];
/** The notes one answer's own steps changed. */
export function useTouched(steps: readonly StepView[] = NO_STEPS): readonly Touched[] {
  const things = useThings();
  return useMemo(() => touchedIn(steps, things), [steps, things]);
}
/** How many more notes they changed, whose name is not known (yet). */
export function useWaiting(steps: readonly StepView[] = NO_STEPS): number {
  const things = useThings();
  return useMemo(() => waitingIn(steps, things), [steps, things]);
}
