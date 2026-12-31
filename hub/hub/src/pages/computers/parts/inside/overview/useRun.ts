// Runs one command on a computer: the rules of the Run tab (parts/Run.tsx) without its form. An uncertain result stays held.
import { onAuthPurge, usePrefUpdate } from '@core';
import type { OutcomeKind } from '@kit';
import { useRef, useState } from 'react';
import { addHistory, check, checkFolder, destructive, historyDoc, isCwdCode, readHistory, type CwdCode } from '../../../cmd-logic';
import { subjectOf, useRunCommand } from '../../../data';
import { bucket } from '../../../logic';
import type { CommandResult, Computer } from '../../../types';
import { asUnknown, useHeldChangeOf } from '../../runner';

// The last commands per computer: core's account preference (the hub_qcmd_v1 document), the one the Run tab keeps.
type Doc = { v: 1; c: string[] };
const parseHistory = (raw: unknown): Doc => ({ v: 1, c: readHistory(raw) });

/** `sent`: the folder the run asked for, which the result's own folder is compared with. */
export type Shown = { kind: 'none' } | { kind: 'running' } | { kind: 'result'; result: CommandResult; sent: string } | { kind: 'outcome'; outcome: OutcomeKind; error?: unknown };
export interface Asked { command: string; cwd: string }

// The folder and a command that was typed and not run, per computer, for this visit only: a command may hold a password, and
// the next account may have the same computer shared with it.
const folders = new Map<string, string>();
const commands = new Map<string, string>();
onAuthPurge(() => { folders.clear(); commands.clear(); });
/** Tests: what this visit keeps, by computer id. */
export const keptForTests = { folders, commands };

export function useRun(c: Computer) {
  const run = useRunCommand();
  const running = bucket(c.status) === 'running';
  const heldChange = useHeldChangeOf('computer.run', (i) => i.computer === c.id);
  const held = !!heldChange;
  const [text, setTextNow] = useState(() => commands.get(c.id) ?? '');
  const [folder, setFolderNow] = useState(() => folders.get(c.id) ?? '');
  const [refused, setRefused] = useState<{ code: CwdCode; cwd: string } | null>(null);
  const [shown, setShown] = useState<Shown>({ kind: 'none' });
  // The question about a destructive command keeps the command and folder of the press: confirming sends exactly those.
  const [confirm, setConfirm] = useState<Asked | null>(null);
  const { value, update } = usePrefUpdate<Doc>('hub_qcmd_v1', parseHistory, { scope: 'account+computer', part: c.id });
  const changeHistory = (fn: (list: readonly string[]) => string[]) => update((d) => historyDoc(fn(d.c)));
  const checked = check(text);
  const folderChecked = checkFolder(folder);

  // One run at a time from this tab: a second press before the first render never asks core for a second send.
  const out = useRef(false);
  async function send({ command, cwd }: Asked) {
    if (out.current) return;
    out.current = true;
    try {
      setShown({ kind: 'running' });
      setRefused(null);
      commands.delete(c.id);
      // Kept before the answer: a Clear while it runs is never undone by it.
      changeHistory((list) => addHistory(list, command));
      const r = asUnknown(await run.mutateAsync({ ...subjectOf(c), command, cwd }).catch(() => ({ outcome: 'pending' as OutcomeKind, code: undefined, data: undefined })));
      // A refused folder is the program's answer before anything ran: a definite failure.
      if (r.outcome === 'failed' && isCwdCode(r.code)) setRefused({ code: r.code, cwd });
      if (r.outcome === 'done' && r.data) setShown({ kind: 'result', result: r.data as CommandResult, sent: cwd });
      else setShown({ kind: 'outcome', outcome: r.outcome === 'done' ? 'pending' : r.outcome, ...(r.outcome === 'failed' ? { error: r } : {}) });
    } finally {
      out.current = false;
    }
  }

  return {
    running, held, shown, confirm, checked, folderChecked, text, folder,
    busy: shown.kind === 'running',
    canRun: running && !held && shown.kind !== 'running' && checked.ok && folderChecked.ok,
    history: value.c,
    /** The refusal stands only while the field holds the folder it was about. */
    refused: refused && folderChecked.ok && folderChecked.cwd === refused.cwd ? refused.code : null,
    setText: (v: string) => { commands.set(c.id, v); setTextNow(v); },
    setFolder: (v: string) => { const f = v.replace(/^\/+/, ''); folders.set(c.id, f); setFolderNow(f); },
    submit: () => {
      if (!running || held || shown.kind === 'running' || !checked.ok || !folderChecked.ok) return;
      const ask = { command: checked.command, cwd: folderChecked.cwd };
      if (destructive(ask.command)) setConfirm(ask); else void send(ask);
    },
    cancel: () => setConfirm(null),
    confirmed: () => { const ask = confirm; setConfirm(null); if (ask) void send(ask); },
    clearHistory: () => changeHistory(() => []),
    /** Reads what the held or uncertain run did; one that is proved leaves the field free. */
    readBack: async () => { if (await run.readBack().catch(() => false)) setShown({ kind: 'none' }); },
    dismissHeld: async () => {
      const hold = heldChange?.hold;
      if (!hold) return;
      const v = { ...subjectOf(c), command: '', cwd: '' };
      // Another page's change is never this page's to forget.
      if (await run.heldByOther(v).catch(() => true)) return;
      await run.dismiss(v, hold);
      setShown({ kind: 'none' });
    },
  };
}
