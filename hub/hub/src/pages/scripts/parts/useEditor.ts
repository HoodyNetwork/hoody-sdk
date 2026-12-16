// The Code tab's state, held by the detail so the header (Save in the tab bar, the AI drawer) and the tab share it.
// The caller key never enters the text: it is put back into the file when the file is saved.
import { showToast } from '@kit';
import type { Target } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sameComputer, useFile, useRestore, useScriptsTarget, useValidate, useVersions, useWrite } from '../data';
import { changesOf, diff, expectRoute, folderOf, isConflict, itemKey, newOpId, routeOf, splitKey, verdictOf, withKeys, type Change, type Verdict } from '../logic';
import type { CompScripts, ScriptFile, ScriptItem } from '../types';
import { sentOf, useOpCheck } from './opcheck';
import { forScript, ofPath, useChange } from './ops';

const rand = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));

/** The file a draft was made from: its body (key taken out), the keys to put back, and the revision a save is checked against. */
interface Base {
  body: string;
  key: string | null;
  keys: string[];
  revision: string | null;
}
/** The text in the editor and the read it was based on. A save sends the base's revision, never a later read's: a newer file
 *  replaces a clean draft by itself, and a changed one meets the computer's revision check (Keep mine / Load the saved version). */
export interface Draft {
  text: string;
  base: Base;
}
/** Drafts kept while the person looks at another script of the page, by project, computer and full path (draftKey). Held by
 *  the page only (no storage): leaving Scripts drops them. */
export type DraftStore = Map<string, Draft>;

const baseOf = (f: ScriptFile): Base => {
  const s = splitKey(f.content);
  return { body: s.body, key: s.key, keys: s.keys, revision: f.revision };
};
/** The key of a kept draft: the project and computer the editor was opened on, and the script's full path. A container id
 *  alone is not unique across projects. */
export const draftKey = (target: Target | null, item: { compId: string; path: string }): string => `${target?.project.id ?? ''}\u0000${itemKey(item)}`;
const sameBase = (a: Base, b: Base): boolean => a.revision === b.revision && a.body === b.body && a.keys.join('\n') === b.keys.join('\n');

/** The Code tab can write this script (and shows its save bar): the computer keeps revisions, ownership is known, and no idea
 *  manages it. */
export function canWriteCode(item: Pick<ScriptItem, 'managed'>, comp: Pick<CompScripts, 'caps' | 'instances'>): boolean {
  return !!comp.caps?.revisions && comp.instances !== null && !item.managed;
}

export function useEditor(item: ScriptItem, comp: CompScripts, onSaved: () => void, t: (k: never, v?: Record<string, string | number>) => string, drafts?: DraftStore) {
  const file = useFile(item.id);
  const versions = useVersions(item.id, !!comp.caps?.history);
  const validate = useValidate();
  const write = useWrite();
  const restore = useRestore();
  const op = useOpCheck();
  // The computer the shell shows now, read when a step runs: a save binds the one shown at its press.
  const shown = useScriptsTarget();
  const shownRef = useRef<Target | null>(shown);
  shownRef.current = shown;
  // The computer (project and container) this editor was opened on: a save or restore goes only there, and its kept draft is
  // filed under it. The page keys the detail by it, so another project's same container id is another editor.
  const [opened] = useState<Target | null>(() => shown);
  const onOpened = useCallback((target: Target | null): target is Target => !!target && target.container.id === comp.id && sameComputer(target, opened), [comp.id, opened]);
  // Only this script's holds on this computer of this project show here and are freed by its Dismiss (the lock identity of
  // both is the path; the row records the project and container it was sent to).
  const mine = ofPath(item.path, comp.id, opened?.project.id);
  const scope = `${opened?.project.id ?? ''}\u0000${comp.id}\u0000${item.path}`;
  const save = useChange(scope, forScript(write, mine), forScript(restore, mine));
  const key = draftKey(opened, item);
  const [draft, setDraft] = useState<Draft | null>(() => drafts?.get(key) ?? null);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [conflict, setConflict] = useState(false);
  const [checking, setChecking] = useState(false);
  // A save from its press to its answer (validation included), or a read the editor waits on: the text is read-only meanwhile, so
  // nothing typed after the press is lost when the answer replaces the draft.
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  // The same two, set at once (a state lands only at the next render): the draft-changing actions refuse while either is on.
  const savingNow = useRef(false);
  const readingNow = useRef(0);
  // The newest read the editor waits on: only it installs its answer and ends the read-only time.
  const readSeq = useRef(0);
  // What the last save attempt left to say. `pending` is an outcome nobody knows yet: never worded or tagged as not sent.
  // `stale`: the save went through but the file could not be read back, so the editor still shows it against the old base.
  const [note, setNote] = useState<{ kind: 'not_sent' | 'failed' | 'pending' | 'stale'; text: string } | null>(null);
  // The text a save wrote whose read-back failed: the next read of the file holding exactly that text becomes the base.
  const savedBody = useRef<string | null>(null);
  // The send the warned close frees by its own hold (this mount's), and whether this mount has a send to Check at all.
  const holds = useRef<{ kind: 'write' | 'restore'; vars: never; p: Promise<string | undefined> } | null>(null);
  const sentHere = useRef(false);
  // A save or reload of this mount still owns the editor while its id is the current one (a newer press, or an unmount, ends it).
  const attempt = useRef(0);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const canWrite = canWriteCode(item, comp);
  const locked = save.locked || saving || reading;
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const busyNow = useCallback((): boolean => lockedRef.current || savingNow.current || readingNow.current > 0, []);

  // A read becomes the editable base only with a revision where the computer checks them: without one the next save would go
  // out create-only (ifRevision null) and could make again a file deleted since. Such a read installs nothing (a first one
  // shows the failed read, a later one keeps the draft on its own base), as a fresh read's install refuses it below.
  const fresh = useMemo(() => (file.data && (!canWrite || file.data.revision) ? baseOf(file.data) : null), [file.data, canWrite]);
  // The first read fills the editor. A later read replaces only a draft nobody changed (its text is still its base's body),
  // and never while a read the editor waits on is out (that read installs its own answer).
  // A draft that becomes clean again (Discard, or the last edit undone) takes the newest read the same way.
  const dirty = draft !== null && draft.text !== draft.base.body;
  // A draft whose save went through but was not read back takes the first read that holds the saved text, so it is clean again.
  useEffect(() => {
    if (!fresh || reading) return;
    const d0 = draftRef.current;
    const savedHere = d0 !== null && savedBody.current !== null && d0.text === savedBody.current && fresh.body === d0.text;
    if (savedHere) {
      savedBody.current = null;
      setNote((n) => (n?.kind === 'stale' ? null : n));
    }
    setDraft((d) => (d === null || (d.text === d.base.body && !sameBase(d.base, fresh)) || (savedHere && d === d0) ? { text: fresh.body, base: fresh } : d));
  }, [fresh, reading, dirty]);

  // Kept while the person opens another script of the page; a clean one is dropped.
  useEffect(() => () => {
    if (!drafts) return;
    const d = draftRef.current;
    // A deleted script's draft is gone with it (forget): a script opened later at the same path starts from its own read.
    if (d && d.text !== d.base.body) drafts.set(key, d);
    else drafts.delete(key);
  }, [drafts, key]);

  const text = draft?.text ?? null;
  const baseBody = draft?.base.body ?? null;
  const changes = useMemo<Change[]>(() => (dirty && baseBody !== null && text !== null ? changesOf(baseBody, text) : []), [dirty, baseBody, text]);
  const stat = useMemo(() => {
    if (!dirty || baseBody === null || text === null) return null;
    const d = diff(baseBody, text);
    return 'tooBig' in d ? null : d;
  }, [dirty, baseBody, text]);
  const errorLines = useMemo(() => new Set(verdict?.verdict === 'needs_fix' ? verdict.errors.flatMap((e) => (e.line ? [e.line] : [])) : []), [verdict]);

  /** Change the text (typing, an AI proposal). Refused while a save or a read the editor waits on is out, or a change of this
   *  script is held: the answer would replace it. Answers whether it was taken. */
  const setText = useCallback((next: string): boolean => {
    if (busyNow()) return false;
    setDraft((d) => (d ? { ...d, text: next } : d));
    return true;
  }, [busyNow]);

  /**
   * Read the file again and wait for that read. `install`: the fresh answer becomes the draft (`theirs`: text and base) or only
   * the base, the text kept (`mine`). A read that fails changes nothing (the draft and a conflict stay), so the cached file the
   * query still holds never fills the editor. Answers whether the fresh read arrived.
   */
  const readAgain = useCallback(async (install: 'theirs' | 'mine'): Promise<boolean> => {
    const id = ++readSeq.current;
    readingNow.current += 1;
    setReading(true);
    try {
      const r = await file.refetch().catch(() => null);
      const f = r && !r.isError ? r.data?.[item.id] : undefined;
      // Only the newest read installs, and only a file this editor can save against: its text, and a revision where the
      // computer checks revisions (a read without one would make the next save unconditional).
      if (!f || typeof f.content !== 'string' || (canWrite && !f.revision) || !live.current || readSeq.current !== id) return false;
      const b = baseOf(f);
      setDraft((d) => (install === 'mine' && d ? { text: d.text, base: b } : { text: b.body, base: b }));
      return true;
    } finally {
      readingNow.current -= 1;
      if (live.current && readSeq.current === id) setReading(false);
    }
  }, [file, item.id, canWrite]);

  const reload = useCallback(async (): Promise<boolean> => {
    setVerdict(null);
    return readAgain('theirs');
  }, [readAgain]);

  const doSave = useCallback(async () => {
    const d = draftRef.current;
    if (!d || saving || savingNow.current || readingNow.current > 0 || save.locked || !canWrite || d.text === d.base.body) return;
    // Bound at the press: the computer shown now (it must be the one this editor was opened on), the text and its base.
    const target = shownRef.current;
    if (!onOpened(target)) return setNote({ kind: 'not_sent', text: t('code.notShown' as never) });
    const id = ++attempt.current;
    const still = (): boolean => live.current && attempt.current === id && sameComputer(shownRef.current, target);
    setVerdict(null);
    setConflict(false);
    setNote(null);
    const placed = d.base.keys.length > 0 ? withKeys(d.text, d.base.keys) : { text: d.text, replaced: false };
    if ('error' in placed) return setVerdict({ verdict: 'needs_fix', errors: [{ line: null, message: t('code.keyUnplaceable' as never) }], blocking: [] });
    setSaving(true);
    savingNow.current = true;
    try {
      const v = await validate.mutateAsync({ code: placed.text, exec: folderOf(item.path), target, still }).catch(() => null);
      if (!still()) {
        if (live.current && attempt.current === id) setNote({ kind: 'not_sent', text: t('code.notShown' as never) });
        return;
      }
      const vv = verdictOf(v?.data ?? null);
      setVerdict(vv);
      if (vv.verdict === 'needs_fix') return;
      const opId = newOpId(rand);
      const r = await save.run(() => write.mutateAsync({ compId: comp.id, path: item.path, content: placed.text, ifRevision: d.base.revision, opId, expectRoute: expectRoute(routeOf(item.path), item.path), target, still }));
      if (!live.current) return;
      if (r?.outcome === 'pending') {
        const vars = { compId: comp.id, path: item.path, content: '', ifRevision: null, opId };
        // A press core refused because an earlier send of this lock is still held sent nothing under this op id: what was
        // recorded for the earlier send stays (sentOf answers undefined), so a Check never fences this id or frees that hold.
        const rec = sentOf(write, { compId: comp.id, path: item.path, opId, vars }, r);
        op.remember(rec, scope);
        if (rec) {
          sentHere.current = true;
          holds.current = { kind: 'write', vars: vars as never, p: rec.hold };
          await rec.hold;
        } else if (rec === undefined) setNote({ kind: 'pending', text: t('code.unknown' as never) });
      }
      if (isConflict(r)) setConflict(true);
      if (r?.outcome === 'done') {
        // The saved text is the draft now (what the person typed after the press could not be typed: the editor was locked);
        // the fresh read becomes its base.
        savedBody.current = d.text;
        if (await readAgain('theirs')) savedBody.current = null;
        else if (live.current) setNote({ kind: 'stale', text: t('code.savedNotRead' as never) });
        onSaved();
        showToast({ title: t('code.saved' as never), tone: 'ok' });
      }
    } finally {
      savingNow.current = false;
      if (live.current) setSaving(false);
    }
  }, [saving, save, canWrite, onOpened, comp.id, validate, write, item.path, op, scope, readAgain, onSaved, t]);

  const check = useCallback(async () => {
    // After a remount this mount sent nothing: the send to check is the one held row of this script on this computer, by the op
    // id its identity names (write and restore both record it). None, or more than one, and there is nothing to check by op.
    if (!sentHere.current) {
      const rows = (['write', 'restore'] as const).flatMap((kind) => ((kind === 'write' ? write : restore).held?.() ?? []).filter(mine).map((row) => ({ kind, row })));
      const only = rows.length === 1 ? rows[0] : undefined;
      const id = only && only.row.identity && typeof only.row.identity === 'object' ? (only.row.identity as { opId?: unknown }).opId : undefined;
      if (!only || typeof id !== 'string' || !id) return setNote({ kind: 'pending', text: t('code.unknown' as never) });
      const vars = only.kind === 'write' ? { compId: comp.id, path: item.path, content: '', ifRevision: null, opId: id } : { compId: comp.id, path: item.path, version: '', ifRevision: null, opId: id };
      const m = only.kind === 'write' ? write : restore;
      op.remember({ compId: comp.id, exec: folderOf(item.path), opId: id, m: m as never, vars: vars as never, hold: Promise.resolve(only.row.hold) }, scope);
      sentHere.current = true;
      holds.current = { kind: only.kind, vars: vars as never, p: Promise.resolve(only.row.hold) };
    }
    setChecking(true);
    // The shared Check (opcheck): the settle goes to the computer the held send was made on (its row's target), its own lost
    // settle is read back first, only an answer naming this op proves anything, and the hold is freed (awaited) before the
    // banner closes. No hold, a send replaced meanwhile, or no proof: unknown, and nothing is freed.
    const checked = holds.current;
    const v = await op.check(scope);
    if (!live.current) return;
    setChecking(false);
    // The proof is about the send this Check began with. Closed meanwhile (Close anyway, Stop tracking) or replaced by another
    // send, the answer changes nothing here: the closed banner stays closed, and a newer send keeps its own lock, recovery and
    // banner.
    if (holds.current !== checked) return;
    if (v === 'done') {
      // The op is settled: the change's own lock is released, then a fresh read of what it touched.
      sentHere.current = false;
      holds.current = null;
      save.settle();
      setNote(null);
      await reload();
      onSaved();
    } else if (v === 'not_sent') {
      sentHere.current = false;
      holds.current = null;
      save.settle();
      setNote({ kind: 'not_sent', text: t('code.notSent' as never) });
    } else if (v === 'failed') {
      sentHere.current = false;
      holds.current = null;
      save.settle();
      setNote({ kind: 'failed', text: t('code.refused' as never) });
    } else setNote({ kind: 'pending', text: t('code.unknown' as never) });
  }, [write, restore, mine, comp.id, item.path, op, scope, save, reload, onSaved, t]);

  const doRestore = useCallback(
    async (version: string | number) => {
      const d = draftRef.current;
      if (!d || !file.data || saving || savingNow.current || readingNow.current > 0 || save.locked || !canWrite) return;
      const target = shownRef.current;
      if (!onOpened(target)) return setNote({ kind: 'not_sent', text: t('code.notShown' as never) });
      const id = ++attempt.current;
      const still = (): boolean => live.current && attempt.current === id && sameComputer(shownRef.current, target);
      const opId = newOpId(rand);
      setSaving(true);
      savingNow.current = true;
      try {
        const r = await save.run(() => restore.mutateAsync({ compId: comp.id, path: item.path, version, ifRevision: d.base.revision, opId, target, still }));
        if (!live.current) return;
        if (r?.outcome === 'pending') {
          const vars = { compId: comp.id, path: item.path, version: '', ifRevision: null, opId };
          const rec = sentOf(restore, { compId: comp.id, path: item.path, opId, vars }, r);
          op.remember(rec, scope);
          if (rec) {
            sentHere.current = true;
            holds.current = { kind: 'restore', vars: vars as never, p: rec.hold };
            await rec.hold;
          } else if (rec === undefined) setNote({ kind: 'pending', text: t('code.unknown' as never) });
        }
        if (isConflict(r)) setConflict(true);
        if (r?.outcome === 'done') {
          await reload();
          void versions.refetch();
          onSaved();
          showToast({ title: t('code.restored' as never), tone: 'ok' });
        }
      } finally {
        savingNow.current = false;
        if (live.current) setSaving(false);
      }
    },
    [file.data, saving, save, canWrite, onOpened, restore, comp.id, item.path, op, scope, reload, versions, onSaved, t],
  );

  /** Keep mine: read the new revision, keep my text; the next save is made against it. A read that fails keeps the conflict. */
  const keepMine = useCallback(async () => {
    if (savingNow.current || readingNow.current > 0) return;
    if (await readAgain('mine')) setConflict(false);
  }, [readAgain]);
  /** Load the saved version: the fresh read replaces the draft. A read that fails keeps the draft and the conflict. */
  const loadTheirs = useCallback(async () => {
    if (savingNow.current || readingNow.current > 0) return;
    if (await reload()) setConflict(false);
  }, [reload]);

  return {
    file,
    versions,
    text,
    setText,
    dirty,
    canWrite,
    verdict,
    conflict,
    keepMine,
    loadTheirs,
    out: save.out,
    locked,
    busy: save.busy,
    dismiss: save.settle,
    save: doSave,
    /** Back to the base's text; refused like setText while a save or a read is out (the answer replaces the draft). */
    discard: () => {
      if (busyNow()) return;
      setDraft((d) => (d ? { ...d, text: d.base.body } : d));
      setVerdict(null);
    },
    check,
    /** The kit could not say (forgotten): the person closes the hold knowingly. */
    force: () => {
      // The hold the banner showed: this mount's own send by its captured hold; an earlier mount's by token (save.force).
      const h = holds.current;
      if (h) void h.p.then((hold) => (hold ? (h.kind === 'write' ? write : restore).settle(h.vars, hold) : undefined));
      holds.current = null;
      sentHere.current = false;
      op.remember(null, scope);
      save.force();
      setNote(null);
    },
    /** The script was deleted: its draft is dropped, so neither this page visit nor a script opened later at the same path
     *  starts from it. */
    forget: () => {
      draftRef.current = null;
      savedBody.current = null;
      drafts?.delete(key);
    },
    checking,
    note,
    setNote,
    restoreVersion: doRestore,
    changes,
    stat,
    errorLines,
    hasKey: draft?.base.key != null,
  };
}

export type EditorState = ReturnType<typeof useEditor>;
