// The provider and form logic of Rename realms, shared by RenameRealms.tsx (web) and RenameRealms.term.tsx (terminal):
// the held rename, its Check again (a fresh read of the alias map, never a resend), leaving it, and the form's edit,
// cancel and save with the refusal words. The unknown-outcome rules are in RenameRealms.tsx's header. Each view keeps only its
// drawing, its keys and where focus goes. No DOM here (term/docs/naming.md, `X.hooks.ts`).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { errorInfo, outcomeOf, readRealmAliases, type RealmColor, useRealms } from '@core';
import { loadRealms, realmShortId, setRealmAlias, setRealmTint } from '@core/shell';
import type { OutcomeLike } from '@kit/outcome';
import type { OpenRenameRealms as Open } from '@kit/realmRename';
import { errorSentence } from '@kit/states/ErrorDetails';
import { useStrings } from '@kit/strings';
import strings from './strings.en.json';

/** A rename sent whose answer was lost: held until a fresh read of the alias map settles it. `prev` is the alias it
 *  replaced ('' = none), so a read can tell "didn't apply" from "renamed somewhere else". */
export interface Held {
  id: string;
  alias: string;
  prev: string;
  shown: string;
}
/** What a read found for a held rename: renamed, the old name still (not yet: the hold stays), another name now, or
 *  the person stopped waiting (`shown`: the name it shows). */
export interface Settled {
  kind: 'done' | 'old' | 'other' | 'left';
  shown: string;
}
/** The provider's one hold: the dialog of every open and the sticky toast act on it through these. */
export interface Holds {
  hold: Held | null;
  settled: Settled | null;
  lose: (h: Held) => void;
  check: (h: Held) => Promise<boolean>;
  clearSettled: () => void;
  /** Stop waiting on a held rename a read found not yet applied: frees the pens; the rename may still land. */
  leave: (h: Held) => void;
}

/** The held rename. It outlives one open of the dialog (the dialog remounts per open, for a fresh form), so it lives
 *  with the provider. The ref is the one current hold every Check again compares with, before it reads and when its
 *  read ends. */
export function useRenameHolds(): Holds {
  const [hold, setHold] = useState<Held | null>(null);
  const holdRef = useRef<Held | null>(null);
  const [settled, setSettled] = useState<Settled | null>(null);
  const lose = useCallback((h: Held) => {
    holdRef.current = h;
    setHold(h);
    setSettled(null);
  }, []);
  // Check again for one held rename. True once that rename is settled (by this read, or already by another), which
  // closes the sticky toast; a read that fails (an unreadable answer included) rejects and keeps the hold. The old
  // name still there settles nothing: the write may yet land, so the hold stays (false keeps the toast) and the
  // dialog says not yet.
  const check = useCallback((h: Held): Promise<boolean> => {
    if (holdRef.current !== h) return Promise.resolve(true);
    return readRealmAliases().then((map) => {
      if (holdRef.current !== h) return true;
      void loadRealms();
      const now = map[h.id] ?? '';
      if (now === h.prev && now !== h.alias) {
        setSettled({ kind: 'old', shown: now || realmShortId(h.id) });
        return false;
      }
      holdRef.current = null;
      setHold(null);
      setSettled(now === h.alias ? { kind: 'done', shown: h.shown } : { kind: 'other', shown: now || realmShortId(h.id) });
      return true;
    });
  }, []);
  const clearSettled = useCallback(() => setSettled(null), []);
  // The way out once a read found the old name: the hold ends unsettled (nothing is sent), with words that it may
  // still land and the names will show it.
  const leave = useCallback((h: Held) => {
    if (holdRef.current !== h) return;
    holdRef.current = null;
    setHold(null);
    setSettled({ kind: 'left', shown: h.shown });
    void loadRealms();
  }, []);
  return useMemo<Holds>(() => ({ hold, settled, lose, check, clearSettled, leave }), [hold, settled, lose, check, clearSettled, leave]);
}

/** The provider's state: the hold, whether the dialog is open, the realm it opens on, the per-open key, and the opener
 *  (null for a token session pinned to one realm, which cannot rename). */
export function useRenameProvider() {
  const view = useRealms();
  const [open, setOpen] = useState(false);
  const [first, setFirst] = useState<string | null>(null);
  const [seq, setSeq] = useState(0);
  const holds = useRenameHolds();
  const { clearSettled } = holds;
  const openFn = useCallback<Open>((realmId) => {
    setFirst(realmId ?? null);
    clearSettled();
    setSeq((n) => n + 1);
    setOpen(true);
  }, [clearSettled]);
  return { open, setOpen, first, seq, holds, can: view.pinned === null, openFn };
}

/** One open of the dialog: the rows, the form of the row being edited, and what Save does with its answer. */
export function useRenameForm(first: string | null, holds: Holds) {
  const { hold, settled, lose, check, clearSettled } = holds;
  const t = useStrings(strings);
  const view = useRealms();
  const rows = useMemo(() => view.rows ?? [], [view.rows]);
  const nameOf = useCallback((id: string) => {
    const r = rows.find((x) => x.id === id);
    return r && (r.name.kind === 'alias' || r.name.kind === 'short') ? r.name.text : realmShortId(id);
  }, [rows]);
  const aliasOf = (id: string) => {
    const r = rows.find((x) => x.id === id);
    return r?.name.kind === 'alias' ? r.name.text : '';
  };
  // Opened on one realm: straight into its form, unless a rename is held (every pen waits then).
  const [editing, setEditing] = useState<string | null>(!hold && first && rows.some((r) => r.id === first) ? first : null);
  const [name, setName] = useState(() => (editing ? aliasOf(editing) : ''));
  const [color, setColor] = useState<RealmColor | ''>(() => (editing ? rows.find((r) => r.id === editing)?.tint ?? '' : ''));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  // The row whose pen takes focus back once its form closes (each view moves the focus its own way).
  const [penBack, setPenBack] = useState<string | null>(null);
  // The outcome follows the provider's hold: pending while one is held (in any open of the dialog), with the not-yet
  // words once a read still found the old name.
  const outcome = useMemo<OutcomeLike | undefined>(() => (hold ? { kind: 'pending' } : undefined), [hold]);
  const notYetShown = !!hold && settled?.kind === 'old';
  const settledStatus = settled?.kind === 'done' ? t('rename.done', { name: settled.shown }) : settled?.kind === 'other' ? t('rename.elsewhere', { name: settled.shown }) : settled?.kind === 'left' ? t('rename.left') : '';
  // Check again bound to this hold: the sticky toast keeps it after the dialog closes.
  const checkHeld = useMemo(() => (hold ? () => check(hold) : undefined), [hold, check]);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const edit = (id: string) => {
    setEditing(id);
    setName(aliasOf(id));
    setColor(rows.find((r) => r.id === id)?.tint ?? '');
    setError(null);
    setStatus('');
    setPenBack(null);
    clearSettled();
  };
  const cancelEdit = () => {
    setPenBack(editing);
    setEditing(null);
    setError(null);
  };

  const words = (e: unknown): string => {
    const x = (e ?? {}) as { code?: string; reason?: string; word?: string };
    if (x.code === 'NAME_TAKEN') return t('rename.taken');
    if (x.code === 'ALIAS_INVALID') {
      if (x.reason === 'reserved') return t('rename.reserved', { word: x.word ?? name.trim() });
      if (x.reason === 'length') return t('rename.length');
      if (x.reason === 'control') return t('rename.control');
    }
    if (x.code === 'TOKEN_SESSION_REFUSED') return t('rename.cannot');
    // The realm-name map was read without a usable ETag (core setAlias): refused before any write, so nothing
    // was sent; the form and the typed name stay for Try again.
    if (x.code === 'CAS_REQUIRED') return t('rename.unsafe');
    // A rename made elsewhere since this tab read the map (the write's If-Match): nothing saved; the kit's
    // conflict sentence (reload, then try again). Never resent by itself; the typed name stays in the form.
    const info = errorInfo(e);
    if (x.code === 'PRECONDITION_FAILED' || info.status === 412) return errorSentence(info);
    return outcomeOf(e, true) === 'not_sent' ? t('rename.notSent') : t('rename.failed');
  };

  const save = () => {
    if (!editing || sending || hold) return;
    const id = editing;
    const r = rows.find((x) => x.id === id);
    // The colour is this browser's alone: kept at once, nothing sent.
    if (color && r && color !== r.tint) setRealmTint(id, color);
    const prev = aliasOf(id);
    const alias = name.trim();
    if (alias === prev) {
      setPenBack(id);
      setEditing(null);
      return;
    }
    const shown = alias || realmShortId(id);
    setSending(true);
    setError(null);
    setRealmAlias(id, alias).then(
      () => {
        if (!live.current) return;
        setSending(false);
        setPenBack(id);
        setEditing(null);
        setStatus(t('rename.done', { name: shown }));
      },
      (e: unknown) => {
        const lost = outcomeOf(e, true) === 'pending';
        if (lost) lose({ id, alias, prev, shown });
        if (!live.current) return;
        setSending(false);
        if (lost) {
          setEditing(null);
          return;
        }
        setError(words(e));
      },
    );
  };

  return {
    t, rows, nameOf, editing, name, setName, color, setColor, sending, error, status, outcome, notYetShown, settledStatus,
    checkHeld, penBack, setPenBack, edit, cancelEdit, save,
  };
}
