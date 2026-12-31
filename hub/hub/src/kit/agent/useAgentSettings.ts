// The data behind Details → Session (SessionTab): the computer's catalogue, Claude Code's set there (and Antigravity's, from the
// same read), and (with a conversation) its settings. A change is sent once and decided by reading the conversation back (core agent sendField + the read).
//
// One thing at a time, one generation:
//   - the hook runs one operation at a time: the reads (catalogue, Claude Code, conversation), or one change with its
//     read-back, or one Check again. While any runs, `busy` is true and every control is disabled, so nothing
//     overlaps. The reads also report themselves one by one (`catalogueReading`, `claudeReading`), and `busyNoCat` is
//     `busy` without a catalogue read that is the only thing still running: a control that does not depend on the
//     Hoody catalogue (a Claude Code chat's model) is not held by a slow catalogue. `retryClaude` reads Claude Code's
//     set alone, under a generation of its own (an older answer of that read never replaces a newer one);
//   - every request captures the hook's generation, and an answer from another generation is dropped. Each new
//     operation, and a new computer or conversation, starts a new generation;
//   - an answer that core reports stale (its context ended while the hook stays) ends the operation: an unconfirmed
//     change becomes "may have gone through" with Check again, never done or failed, and the reads run once more.
// Attempts bind to their target (as useLiveSession): a change is captured at send (computer, the conversation's realm as
// its link names it, conversation, field and value) and kept outside the render, in this module, keyed by
// account|computer|realm|conversation (the account signed in at send: another account in this process never sees it).
// An ordinary read that began before the attempt changed (another mount sent, checked or proved it) is read again, not
// shown: it may predate the change. Until the read-back shows it or the agent definitely refuses it, it stays there across an
// unmount and a remount (another Details tab, Details closed), its own answer settles it whenever it comes, and that
// conversation offers only Check again for it (reading the captured target, never the current props); no second change
// is sent meanwhile. Another conversation, computer or realm never sees it. Every call carries the conversation's realm,
// so a chat opened from All realms reads and changes its settings in its own realm.
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { agent, capture, onBump, providers, type Target } from '@core';
import { useWanted } from '../pickers/useModelDetails';
import { onLiveEnded } from './useLiveSession';

export type FieldState = { kind: 'running' | 'done' | 'pending' | 'failed' | 'not_sent'; code?: string; details?: providers.Outcome['details']; change: agent.FieldValue } | null;

export interface AgentData {
  /** loading: the reads are out; failed: the catalogue read failed (rows show what is known). */
  phase: 'none' | 'loading' | 'done' | 'failed';
  cat: providers.Catalogue | null;
  catError: unknown;
  claude: agent.ClaudeSet | null;
  /** Antigravity on the computer, from the same read as Claude Code's set (an Antigravity chat's models and efforts); null
   *  until that read answers. */
  agy: agent.AgySet | null;
  settings: agent.SessionSettings | null;
  /** The conversation read failed (settings stay null). */
  settingsError: unknown;
  fields: Record<agent.Field, FieldState>;
  /** An operation is running: every control waits. */
  busy: boolean;
  /** `busy`, except while the catalogue read is the only thing still running (see the header). */
  busyNoCat: boolean;
  /** The catalogue read is out. */
  catalogueReading: boolean;
  /** Claude Code's set is being read (the reads' or `retryClaude`'s). */
  claudeReading: boolean;
  /** An operation is running, from the moment it starts (`busy` lags a render). */
  active(): boolean;
  retry(): void;
  /** The same reads after a saved change: the conversation is read again, the list of models is taken as read a moment ago. */
  reread(): void;
  /** Read Claude Code's set again, alone: no other read, no change. Does nothing while that read is out. */
  retryClaude(): void;
  save(change: agent.FieldValue): void;
  check(field: agent.Field): Promise<boolean>;
  /** The conversation's change whose outcome is unknown, as the identity a Stop tracking question is bound to; null when
   *  there is none (or it is being sent or read back now). */
  held: unknown;
  /** Stop tracking: ends `held` (the change shown when the person asked) only while it is still this conversation's change
   *  and its outcome still unknown; nothing is sent or read. True when it ended. The one way out of a change no read will
   *  ever prove (its request lost before the agent, or another value set since), which otherwise holds every control. */
  stopTracking(held: unknown): boolean;
}

const NO_FIELDS: Record<agent.Field, FieldState> = { effort: null, verbosity: null, yolo: null };

// ── The unproven changes, by target ──────────────────────────────────────────────────

interface Attempt {
  /** The account signed in at send: only its session reads the attempt back. */
  account: string;
  target: Target;
  realm: string;
  session: string;
  change: agent.FieldValue;
  /** running: sent, or read back, now; pending: its outcome is unknown until a read shows it. */
  kind: 'running' | 'pending';
  /** running as a Check again: the field still shows "may have gone through" (its Check again shows as checking). */
  checking?: boolean;
}
const attempts = new Map<string, Attempt>();
// How many times a key's attempt has changed (sent, checked, proven, refused), as in useLiveSession, kept only while a
// conversation read of the key is out (`watch`): a read compares it at its answer and at its end. Numbers come from one
// process-wide count, so a key's record that went and came back never repeats a number a read captured.
const epochs = new Map<string, { n: number; readers: number }>();
let epochSeq = 0;
const epochOf = (key: string) => epochs.get(key)?.n ?? 0;
/** A read of `key` starts: its epoch is kept until the returned end. */
function watch(key: string): () => void {
  const e = epochs.get(key) ?? { n: 0, readers: 0 };
  e.readers += 1;
  epochs.set(key, e);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    e.readers -= 1;
    if (e.readers <= 0 && epochs.get(key) === e) epochs.delete(key);
  };
}
/** Epoch records held now (tests: none is left once no read is out). */
export const epochRecordsForTests = (): number => epochs.size;
const listeners = new Set<() => void>();
/** Put `next` at `key`, replacing `prev` only while `prev` is still the attempt there (null: only when there is none). */
function settle(key: string, prev: Attempt | null, next: Attempt | null) {
  if ((attempts.get(key) ?? null) !== prev) return;
  if (next) attempts.set(key, next);
  else attempts.delete(key);
  const e = epochs.get(key);
  if (e) e.n = ++epochSeq;
  for (const f of [...listeners]) f();
}
/** Tests only: forget every attempt. */
export function forgetFieldAttempts() {
  attempts.clear();
  epochs.clear();
  for (const f of [...listeners]) f();
}
/** The account signed in now ('' before core holds a session: a host that mounts the tab without one). */
const accountNow = (): string => {
  try { return capture().account ?? ''; } catch { return ''; }
};
/** 0 where core has no session yet, as `accountNow` says ''. */
const generationNow = (): number => {
  try { return capture().gen; } catch { return 0; }
};
/** Every account change moves core's generation: the hook reads the account again then. */
const onAccount = (f: () => void) => onBump(() => f());
/** The attempt's account is still the one signed in (core's context now, not a render's). */
const owned = (a: Attempt) => accountNow() === a.account;
const keyOf = (account: string, target: Target | null, realm: string, session: string | null) =>
  target && session ? `${account}|${target.project.id}|${target.container.id}|${target.container.server_name ?? ''}|${realm}|${session}` : '';

type State = Omit<AgentData, 'active' | 'retry' | 'reread' | 'retryClaude' | 'save' | 'check' | 'held' | 'stopTracking'>;
const EMPTY: State = {
  phase: 'none', cat: null, catError: null, claude: null, agy: null, settings: null, settingsError: null, fields: NO_FIELDS,
  busy: false, busyNoCat: false, catalogueReading: false, claudeReading: false,
};

/** `session`: the conversation, or null for a draft. `realm`: the conversation's realm as its link names it ('global' or
 *  its id, never a display name): every agent call carries it, and it is part of an unproven change's key.
 *  `level`: only the conversation's thinking level is wanted (the message box, on every open chat). The conversation is read first, then
 *  only what the levels of its model stand on: the computer's plans for a chat on one, else the catalogue, and not even that when the host
 *  has it already ('given'). */
export function useAgentSettings(target: Target | null, session: string | null, claudeCode: boolean, realm = '', level?: 'read' | 'given'): AgentData {
  const where = target ? `${target.project.id}|${target.container.id}|${target.container.server_name ?? ''}` : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `where` and the realm are the target's identity
  const apis = useMemo(() => (target ? { p: providers.providersApi(target), a: agent.agentApi(target, realm || undefined) } : null), [where, realm]);
  // The account signed in now: an attempt belongs to the account that sent it.
  const account = useSyncExternalStore(onAccount, accountNow, accountNow);
  const generation = useSyncExternalStore(onAccount, generationNow, generationNow);
  const key = keyOf(account, target, realm, session);
  const keyRef = useRef(key);
  keyRef.current = key;
  const [, setTick] = useState(0);
  useEffect(() => {
    const f = () => setTick((n) => n + 1);
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, []);
  const attempt = key ? (attempts.get(key) ?? null) : null;
  // Sent, or read back, now (by this or an earlier mount): nothing else starts meanwhile.
  const inFlight = attempt?.kind === 'running';
  const gen = useRef(0);
  const live = useRef(true);
  const running = useRef(false);
  // Claude Code's set is read by the reads and by retryClaude: the newest request of the two decides, and one at a time.
  const claudeGen = useRef(0);
  const claudeOut = useRef(false);
  const initial = useMemo(() => {
    const held = target && level === undefined ? providers.heldCatalogue(capture(target)) : null;
    return { ...EMPTY, cat: held?.cat ?? null };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- where identifies the target
  }, [where, generation, level, session, account, realm]);
  const [st, setSt] = useState<State>(initial);

  /** `catOnly`: this operation is the reads and none of them but the catalogue's will be running. */
  const start = (nonCat = true): number => {
    running.current = true;
    setSt((x) => ({ ...x, busy: true, busyNoCat: nonCat }));
    return ++gen.current;
  };
  const current = (g: number) => live.current && g === gen.current;
  const end = (g: number) => {
    if (!current(g)) return;
    running.current = false;
    setSt((x) => ({ ...x, busy: false, busyNoCat: false, catalogueReading: false }));
  };

  /** Claude Code's set, newest request wins; `g`: the operation that asked (null: retryClaude alone). */
  const readClaudeSet = (g: number | null): Promise<unknown> => {
    const cg = ++claudeGen.current;
    claudeOut.current = true;
    setSt((x) => ({ ...x, claudeReading: true }));
    return agent.readClaude(apis!.a).then((r) => {
      if (!live.current || cg !== claudeGen.current) return;
      claudeOut.current = false;
      setSt((x) => ({ ...x, claudeReading: false, ...(!r.stale && (g === null || g === gen.current) ? { claude: r.set, agy: r.agy } : {}) }));
    }, () => {
      if (!live.current || cg !== claudeGen.current) return;
      claudeOut.current = false;
      setSt((x) => ({ ...x, claudeReading: false }));
    });
  };

  const settingsFrom = (r: Awaited<ReturnType<typeof agent.readSettings>>) =>
    (x: State): State => (r.settings ? { ...x, settings: r.settings, settingsError: null } : { ...x, settingsError: r.err && !r.err.ok ? r.err.err : true });

  /** The reads, as one operation. `force`: run even while another operation is marked running (its recovery). */
  const read = (force = false, fresh = false) => {
    if (!apis || (running.current && !force)) return;
    const g = start(claudeCode || !!session);
    setSt((x) => ({ ...x, phase: 'loading', catalogueReading: level === undefined }));
    const readCatalogue = () => apis.p.catalogue([], fresh).then((r) => {
      if (current(g)) setSt((x) => ({ ...x, phase: r.ok ? 'done' : 'failed', cat: r.ok ? r.body : x.cat, catError: r.ok ? null : r.err, catalogueReading: false }));
    });
    const catalogue = level === undefined ? readCatalogue() : null;
    const others: Promise<unknown>[] = [];
    if (claudeCode && level === undefined) others.push(readClaudeSet(g));
    // A read that began before the conversation's attempt changed (another mount's change settled meanwhile) may show
    // the value from before it: it is read again once this operation ends, never shown.
    const k = keyRef.current;
    const unwatch = watch(k);
    const ep = epochOf(k);
    let again = false;
    if (session) {
      others.push(agent.readSettings(apis.a, session).then((r) => {
        if (!current(g) || r.stale) return;
        if (epochOf(k) !== ep) again = true;
        else setSt(settingsFrom(r));
        if (level === undefined || again || !r.settings) return;
        if (r.settings.backend !== 'hoody') return readClaudeSet(g);
        return level === 'read' ? readCatalogue() : undefined;
      }));
    }
    // Without the catalogue the operation is no longer holding what does not depend on it.
    void Promise.all(others).then(() => { if (current(g)) setSt((x) => ({ ...x, busyNoCat: false })); }, () => { if (current(g)) setSt((x) => ({ ...x, busyNoCat: false })); });
    // At the end the epoch is compared again: a change another mount settled after the conversation's answer was shown
    // (while the catalogue was still out, when the settle listener left the running read alone) is read too.
    const done = () => {
      const mineNow = current(g);
      const changed = epochOf(k) !== ep;
      unwatch();
      end(g);
      // Without the catalogue's read nothing else ends the loading.
      if (mineNow && level !== undefined) setSt((x) => (x.phase === 'loading' ? { ...x, phase: 'done' } : x));
      if (mineNow && (again || changed) && keyRef.current === k) read();
    };
    void Promise.all([catalogue, ...others]).then(done, done);
  };

  const retryClaude = () => {
    if (!apis || !claudeCode || claudeOut.current) return;
    void readClaudeSet(null);
  };

  // A new computer, conversation or account starts over: nothing of the old one is kept (an attempt the old account
  // sent stays in the store under its own key; only this mount's operation and shown state go).
  useEffect(() => {
    live.current = true;
    gen.current += 1;
    claudeGen.current += 1;
    claudeOut.current = false;
    running.current = false;
    setSt({ ...initial, phase: apis ? 'loading' : 'none' });
    read();
    return () => {
      live.current = false;
      gen.current += 1;
      claudeGen.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read is this render's; the Api, conversation and account decide
  }, [apis, session, claudeCode, account, level, initial]);

  // A change another mount had in flight was settled (its read-back or its refusal): read the conversation again. One
  // this mount runs settles itself (`mine`: the key and operation it runs under), but only while that operation is still
  // this mount's current one for the same conversation: after a switch away and back its read-back no longer reaches
  // the hook, so its settling is read like anyone else's.
  const wasInFlight = useRef(inFlight);
  const mine = useRef<{ k: string; g: number } | null>(null);
  useEffect(() => {
    const was = wasInFlight.current;
    wasInFlight.current = inFlight;
    if (!was || inFlight) return;
    const m = mine.current;
    mine.current = null;
    if (m && m.k === keyRef.current && m.g === gen.current) return;
    if (!running.current) read();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read is this render's; it follows the store's attempt
  }, [inFlight]);

  // The chat's model was changed (Details → Session): the levels in the message box are the new model's. A read that is out then may
  // still show the old one, so it is told, and reads once more at its end. Details reads again by itself.
  const readNow = useRef(read);
  readNow.current = read;
  useEffect(() => (level === undefined ? undefined : onLiveEnded((k) => {
    if (k !== keyRef.current) return;
    const out = epochs.get(k);
    if (running.current && out) out.n = ++epochSeq;
    else readNow.current();
  })), [level]);

  const setField = (field: agent.Field, fs: FieldState) => setSt((x) => ({ ...x, fields: { ...x.fields, [field]: fs } }));

  /** This operation still belongs to the hook, and the hook still shows the attempt's conversation. */
  const here = (g: number, k: string) => current(g) && keyRef.current === k;

  /** Core said stale: the change may have gone through. The attempt stays; the hook (if it is still here) reads once more. */
  const lost = (g: number, k: string, a: Attempt) => {
    settle(k, a, { ...a, kind: 'pending', checking: false });
    if (!here(g, k)) return;
    setField(a.change.field, null);
    gen.current += 1;
    running.current = false;
    read(true);
  };

  /** Read the captured target back for `a` and settle it. Resolves true only when the read showed it. */
  const readBack = async (g: number, k: string, a: Attempt): Promise<boolean> => {
    // Another account signed in meanwhile: it neither reads this attempt back nor settles it (unknown, as stale).
    if (!owned(a)) {
      lost(g, k, a);
      return false;
    }
    const r = await agent.readSettings(agent.agentApi(a.target, a.realm || undefined), a.session);
    if (r.stale || !owned(a)) {
      lost(g, k, a);
      return false;
    }
    const saved = r.settings !== null && r.settings[a.change.field] === a.change.value;
    settle(k, a, saved ? null : { ...a, kind: 'pending', checking: false });
    if (!here(g, k)) return saved;
    // An unknown outcome lives in the store, which the returned fields read.
    setSt((x) => ({ ...settingsFrom(r)(x), fields: { ...x.fields, [a.change.field]: saved ? { kind: 'done', change: a.change } : null } }));
    end(g);
    return saved;
  };

  const save = (change: agent.FieldValue) => {
    if (!apis || !session || !key || running.current || attempts.has(key)) return;
    const k = key;
    const a: Attempt = { account, target: target!, realm, session, change, kind: 'running' };
    settle(k, null, a);
    const g = start();
    mine.current = { k, g };
    setField(change.field, null);
    void agent.sendField(apis.a, session, change).then((r) => {
      if (r.state === 'stale') return lost(g, k, a);
      if (r.state === 'failed') {
        // A definite refusal: nothing changed, the attempt is settled.
        settle(k, a, null);
        if (!here(g, k)) return;
        setField(change.field, { kind: r.err.kind === 'not_sent' ? 'not_sent' : 'failed', code: r.err.code, details: r.err.details, change });
        end(g);
        return;
      }
      void readBack(g, k, a);
    });
  };

  // Check again: one read of the captured target, nothing sent. True only when the read proved the change.
  const check = async (field: agent.Field): Promise<boolean> => {
    const a = key ? attempts.get(key) : undefined;
    if (!a || a.kind !== 'pending' || a.change.field !== field || running.current || !owned(a)) return false;
    const k = key;
    // The check is the attempt's operation now, for every mount: no second check or change meanwhile.
    const reading: Attempt = { ...a, kind: 'running', checking: true };
    settle(k, a, reading);
    const g = start();
    mine.current = { k, g };
    return readBack(g, k, reading);
  };

  const stopTracking = (h: unknown): boolean => {
    const k = keyRef.current;
    const a = k ? attempts.get(k) : undefined;
    if (!a || a !== h || a.kind !== 'pending') return false;
    settle(k, a, null);
    return true;
  };

  // The store's attempt shows in its field, whichever mount sent it.
  const fields: Record<agent.Field, FieldState> = attempt ? { ...st.fields, [attempt.change.field]: { kind: attempt.checking ? ('pending' as const) : attempt.kind, change: attempt.change } } : st.fields;
  const cat = useWanted(st.cat, level === 'read' ? [st.settings?.model ?? ''] : []);
  return {
    ...st,
    cat,
    fields,
    busy: st.busy || inFlight,
    busyNoCat: st.busyNoCat || inFlight,
    active: () => running.current || attempts.get(keyRef.current)?.kind === 'running',
    retry: () => read(false, true),
    reread: () => read(),
    retryClaude,
    save,
    check,
    held: attempt?.kind === 'pending' ? attempt : null,
    stopTracking,
  };
}
