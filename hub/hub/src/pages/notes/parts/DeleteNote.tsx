// Delete note: the confirm for one note, opened from its row menu or from the open note's menu. Notes deletes for good,
// so the dialog names the note and its computer and says so; nothing is sent before Delete note is pressed here.
//
// The unknown-outcome rule (rules in ../remove.ts): the delete is sent once and its attempt is a record under the note, kept outside this
// dialog. An unknown answer shows "This may have gone through" with Check again, which reads the captured note and sends
// nothing; closing the dialog keeps the record, and the note's Delete opens this dialog on it again. A read that finds the
// note still there, or that cannot tell, keeps it unknown; Stop tracking asks first (the kit's useStopQuestion, its question
// in the dialog's place) and its confirm frees exactly the attempt shown. The dialog is bound
// to the note it was opened for: the page mounts it per note (key) and closes it when that note's computer or notebook
// is no longer the one read (`allowed`), unless an attempt is on record. Every definite end is told to the page (onEnd),
// which says what happened in a toast. The dialog closes itself then, one render AFTER it stopped showing the unknown
// outcome: a dialog taken away while it still shows one would leave the kit's "may have gone through" toast behind.
import { ConfirmDialog, TextButton, useStopQuestion, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { RemoveApi } from '../api';
import { clean } from '../logic';
import { presentOf, type OnRemoveEnd, type RemoveAttempts, type RemoveTarget } from '../remove';
import strings from '../strings.en.json';

const PENDING = { kind: 'pending' } as const;

export interface DeleteNoteProps {
  /** The note this dialog was opened for, captured at the press. */
  target: RemoveTarget;
  api: RemoveApi;
  attempts: RemoveAttempts;
  /** The note's computer still lists the notebook the dialog opened with and a delete may be sent now. Asked again when
   *  Delete note is pressed. */
  allowed: () => boolean;
  onClose: () => void;
  /** A delete of this dialog (or its Check again) ended. */
  onEnd: OnRemoveEnd;
  stopRequested?: boolean;
  onStopChange?: (open: boolean) => void;
}

export function DeleteNote({ target: opened, api, attempts, allowed, onClose, onEnd, stopRequested, onStopChange }: DeleteNoteProps) {
  const t = useStrings(strings);
  useSyncExternalStore(attempts.subscribe, attempts.version, attempts.version);
  const attempt = attempts.get(opened.key);
  // The list may hold an older name (the note renamed in its own frame, or by somebody else): a new question reads the note
  // once and names it as it is called now. No answer leaves the list's name; the delete itself goes by the note's id.
  const [named, setNamed] = useState<string | null>(null);
  const asksNew = useRef(attempt === undefined);
  const { computer, nb, id } = opened;
  useEffect(() => {
    if (!asksNew.current) return;
    let on = true;
    void api.present(computer, nb, id).then((r) => {
      const name = on && presentOf(r, id) === 'there' && r.ok ? (r.body as { name?: unknown }).name : undefined;
      if (typeof name === 'string') setNamed(clean(name, 80));
    }, () => undefined);
    return () => { on = false; };
  }, [api, computer, nb, id]);
  // What a delete on record was sent for keeps the name it was asked with.
  const target = useMemo<RemoveTarget>(() => attempt?.target ?? (named === null ? opened : { ...opened, title: named }), [attempt, named, opened]);
  const ok = allowed();
  const unknown = attempt?.phase === 'unknown';
  // This dialog showed an attempt (its own send, or one on record when it opened), and one of its own sends or reads ended.
  const [had, setHad] = useState(attempt !== undefined);
  if (attempt && !had) setHad(true);
  const [over, setOver] = useState(false);
  const ended: OnRemoveEnd = (a, end) => {
    setOver(true);
    onEnd(a, end);
  };
  // It goes when the attempt it showed is over, or (nothing sent) when the note's computer or notebook changed under it.
  useEffect(() => {
    if (over || (!attempt && (had || !ok))) onClose();
  }, [over, attempt, had, ok, onClose]);

  // Stop tracking ONE attempt, the person's warned choice while its outcome is unknown (a read that found the note still there, or
  // reads that cannot tell, would otherwise hold it with no end): its record goes, nothing is sent, and Delete note can be pressed
  // again. Bound to the attempt shown, so it never frees a later delete of the same note.
  const stopTracking = (a: NonNullable<typeof attempt>) => () => { attempts.drop(a); };
  // Asked first, bound to the unknown attempt it was opened for: a read that settles it, or another attempt in its place,
  // drops the question, and its confirm ends that attempt only.
  const shownUnknown = attempt && unknown ? attempt : null;
  const stop = useStopQuestion(shownUnknown, shownUnknown !== null);
  // A direct link can only ask about the attempt already present on entry.
  const initialStop = useRef(stopRequested ? shownUnknown : null);
  useEffect(() => {
    const first = initialStop.current;
    initialStop.current = null;
    if (first && first === shownUnknown) stop.ask(() => attempts.drop(first));
  }, [attempts, shownUnknown, stop]);
  const note = target.title ? t('delete.noteNamed', { title: target.title }) : t('delete.noteUnnamed');
  const close = (o: boolean) => {
    if (!o) onClose();
  };

  const confirm = () => {
    // Read now, not from the render that drew the button.
    if (!allowed() || attempts.get(target.key)) return;
    attempts.send(target, api, ended);
  };

  // The question takes the dialog's place while it is open; Cancel (or Escape) brings the delete back as it was.
  if (stop.open && shownUnknown) {
    return (
      <ConfirmDialog
        overlayId="notes-delete-stop"
        sign="book"
        isOpen
        onOpenChange={(o) => { if (!o) { stop.close(); onStopChange?.(false); } }}
        title={t('delete.stopTitle')}
        body={t('delete.stopEffect')}
        confirmLabel={t('delete.dismiss')}
        onConfirm={stop.confirm}
      />
    );
  }
  // While the outcome is unknown: what a read saw (if it saw the note), the warning and Stop tracking.
  if (shownUnknown) {
    return (
      <ConfirmDialog
        overlayId="notes-delete-unsure"
        sign="book"
        isOpen
        onOpenChange={close}
        title={t('delete.title')}
        body={shownUnknown.seen === 'there' ? <>{t('toast.deleteThere', { note })} {t('delete.seenThere')}</> : t('delete.pending')}
        tone="danger"
        confirmLabel={t('delete.go')}
        outcome={PENDING}
        // The warning that describes Stop tracking, so it is heard however focus reaches the button.
        outcomeDetail={t('delete.dismissWarn')}
        outcomeActions={({ detailId }) => <TextButton aria-describedby={detailId} onPress={() => { stop.ask(stopTracking(shownUnknown)); onStopChange?.(true); }}>{t('delete.dismiss')}</TextButton>}
        onCheck={() => attempts.check(shownUnknown, ended)}
        confirmDisabled
        onConfirm={confirm}
      />
    );
  }
  return (
    <ConfirmDialog
      overlayId="notes-delete"
      sign="book"
      isOpen
      onOpenChange={close}
      title={t('delete.title')}
      body={target.title
        ? t(target.trash ? 'delete.trash' : 'delete.body', { title: target.title, computer: target.computer.name })
        : t(target.trash ? 'delete.trashUntitled' : 'delete.bodyUntitled', { computer: target.computer.name })}
      tone="danger"
      confirmLabel={t('delete.go')}
      busy={attempt?.phase === 'sending'}
      confirmDisabled={attempt !== undefined || !ok}
      onConfirm={confirm}
    />
  );
}
