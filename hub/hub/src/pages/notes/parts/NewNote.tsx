// The New note dialog: a title, Create, and the unknown-outcome answer inside the dialog where the action was. A note proven to
// exist (created, or found by Check again) ends the dialog: the page opens that note (onCreated); there is no
// "created" screen. Closing and opening belong to THIS dialog while it is on screen: an answer that comes after it
// went (a Check again pressed on its toast, a create answered after the page was left) only has the notes read again,
// so it never closes a newer New note or moves the page. The dialog first draws itself settled (phase done), then
// goes: its pending outcome never moves to a "may have gone through" toast once the note is proven.
// "Check again" only reads (flows.checkNote); a note that may have been added is never sent a second time.
// The hold is the Notes store's (holds.ts), shared with the Board's New page and other tabs: a create is sent only once
// the store confirms this dialog's claim on the computer, never over a hold put there since the dialog opened.
export { notesUrl } from './NewNote.pure';
import { ConfirmDialog, Dialog, IconButton, LinkButton, TextButton, TextField, formatDateTime, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import type { Api } from '../api';
import { checkNote, createNote, type CreateResult } from '../flows';
import { checkTitle } from '../logic';
import strings from '../strings.en.json';
import type { HeldNote } from '../holds';
import type { Computer, Me, SentNote } from '../types';
import { notesUrl } from './NewNote.pure';
import { HOLD_ENDS_AT_CLOSE, QUICK_TITLE_SHORT } from './notesPlan';
import s from './parts.module.css';

export interface NewNoteProps {
  api: Api;
  computer: Computer;
  me: Me;
  place: { parentId: string; section: string };
  /** The create held for this computer, as the store holds it now (an unknown answer from here, the Board or another
   *  tab): check it again, or stop tracking it. It is never sent a second time from here. */
  held?: HeldNote | null;
  /** The held create's send is out right now (its shared record says sending): no Check again, no Stop tracking. */
  sendingOut?: boolean;
  onClose: () => void;
  /** `note` is proven to exist (the create answered created, or Check again read it back) and this dialog is still
   *  the one on screen: the page reads the computer's notes again, closes this dialog and opens the note, as `userId` (the
   *  person's id in the notebook the note went to: a recovered hold's own, never the current notebook's). Never called
   *  for an unknown outcome, and never once this dialog has gone. */
  onCreated: (note: SentNote, userId: string) => void;
  /** A note was proven to exist after this dialog had gone: read the computer's notes again, nothing else. */
  onAdded: () => void;
  /** Takes the computer's hold for a new note before its send (true once the store keeps it); false: not sent. The
   *  hold is written before the send, so no way of leaving loses it. */
  onClaim: (sent: HeldNote) => Promise<boolean>;
  /** Moves this create's hold from `from` to a new id (the first was taken): true once the store keeps it; false: the
   *  new id is not sent. */
  onMove: (from: string, sent: HeldNote) => Promise<boolean>;
  /** This dialog's send of `note` answered unknown: its record stops saying sending; it stays held. */
  onAnswered: (note: string) => void;
  /** This dialog's own create of `note` answered (created, definitely not sent, refused): its hold goes, only while it
   *  is still that note's. */
  onSettle: (note: string) => void;
  /** Check again found `note`, or the person allowed creating again: its hold goes only while it is still that note's
   *  and its send is not out (the store decides, on every rebase). */
  onRelease: (note: string) => void;
}

type Phase =
  | { k: 'idle' }
  | { k: 'sending' }
  | { k: 'checking'; sent: SentNote }
  | { k: 'result'; r: Exclude<CreateResult, { kind: 'created' }> }
  | { k: 'done'; sent: SentNote; uid: string }
  // `blind`: Check again could not read (a held create kept without the notebook it went to).
  | { k: 'unsure'; sent: SentNote; blind?: boolean }
  | { k: 'notClaimed' };

export function NewNote({ api, computer, me, place, held = null, sendingOut = false, onClose, onCreated, onAdded, onClaim, onMove, onAnswered, onSettle, onRelease }: NewNoteProps) {
  const t = useStrings(strings);
  const [title, setTitle] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>(held ? { k: 'unsure', sent: held } : { k: 'idle' });
  // The held record now, for answers that come after a render (Check again's).
  const heldRef = useRef(held);
  heldRef.current = held;
  // This dialog's own create whose answer is unknown (sent to me.notebookId). Shown held even when the store does not keep
  // it; it goes only when Check again proves it or the person stops tracking it here.
  const [mine, setMine] = useState<SentNote | null>(null);
  const mineRef = useRef(mine);
  mineRef.current = mine;
  // Whether the store took this dialog's unknown create: its claim (or move) was confirmed, which is the store saying
  // it holds that note. A create the store kept follows the store: once its hold goes (Check again or Stop tracking in
  // another tab or on the Board), it is no longer shown held here, whether or not this dialog drew that hold in between
  // (one let go before the unknown answer was drawn would otherwise stay locked here for good). One the store never
  // kept stays shown.
  const mineStored = useRef(false);
  useEffect(() => {
    if (!mine || !mineStored.current) return;
    if (held?.id === mine.id) return;
    mineStored.current = false;
    setMine(null);
    setPhase((p) => (p.k === 'checking' || p.k === 'sending' || p.k === 'done' ? p : { k: 'idle' }));
  }, [held, mine]);
  // On screen: false once this dialog has gone (closed, the page left). Answers that come later check it.
  const here = useRef(false);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  // A proven note: on screen, the dialog draws itself settled first (done), then hands over to the page, once.
  const proven = (sent: SentNote, uid: string) => {
    if (here.current) setPhase({ k: 'done', sent, uid });
    else onAdded();
  };
  const created = useRef(onCreated);
  created.current = onCreated;
  const handed = useRef(false);
  useEffect(() => {
    if (phase.k !== 'done' || handed.current) return;
    handed.current = true;
    created.current(phase.sent, phase.uid);
  }, [phase]);

  const create = async () => {
    if (phase.k === 'sending' || phase.k === 'checking') return;
    const c = checkTitle(title);
    if ('err' in c) return setErr(t(`err.${c.err}`));
    setErr(null);
    setPhase({ k: 'sending' });
    // The note this create holds (the one its answer is about; a 409 sends a second), once the store kept it.
    let cur: string | undefined;
    let refused = false;
    // Each note is sent only once the store holds it for this create: the first by a claim (a new create), a second
    // (the id was taken) by moving the hold to it.
    const holdBeforeSend = async (sent: SentNote): Promise<boolean> => {
      if (sent.id === cur) return true;
      // The hold carries the notebook this create goes to, so Check again reads there whatever the computer says later.
      // And the person's id there, so a recovered note opens with it.
      const held: HeldNote = { ...sent, nb: me.notebookId, uid: me.userId };
      const kept = cur !== undefined ? await onMove(cur, held) : await onClaim(held);
      if (kept) { cur = sent.id; return true; }
      refused = true;
      // A new id is let go, only while it is this create's (a write kept but not confirmed in time), never a hold
      // another tab put there.
      onSettle(sent.id);
      return false;
    };
    const r = await createNote(api, computer, { nb: me.notebookId, parentId: place.parentId }, c.value, undefined, { hold: holdBeforeSend });
    if (cur !== undefined) {
      if (r.kind === 'unknown') onAnswered(cur);
      else onSettle(cur);
    }
    if (r.kind === 'created') return proven(r.sent, me.userId);
    if (r.kind === 'unknown') {
      // The store confirmed holding this very note (the last claim or move kept): only then does it follow the store.
      mineStored.current = cur === r.sent.id;
      setMine(r.sent);
    }
    setPhase(r.kind === 'notSent' && refused ? { k: 'notClaimed' } : { k: 'result', r });
  };
  const check = async (sent: SentNote): Promise<boolean> => {
    if (phase.k === 'sending' || phase.k === 'checking') return false;
    // A check of the store's hold reads the notebook that hold went to; one of this dialog's own unknown create, the
    // notebook it sent to. A hold kept without its notebook has no known destination: nothing is read (it stays held).
    const stored = heldRef.current?.id === sent.id;
    const own = !stored && mineRef.current?.id === sent.id;
    const nb = stored ? heldRef.current?.nb : own ? me.notebookId : undefined;
    // The person's id in that notebook, to open the note with: a hold kept without it is not opened by a guess. One kept
    // with its notebook only (written before holds kept the id) takes the id Notes gives for that same notebook now.
    const uid = stored ? (heldRef.current?.uid ?? (nb !== undefined && nb === me.notebookId ? me.userId : undefined)) : own ? me.userId : undefined;
    if (nb === undefined || uid === undefined) {
      setPhase({ k: 'unsure', sent, blind: true });
      return false;
    }
    setPhase({ k: 'checking', sent });
    const m = await checkNote(api, computer, nb, sent);
    // The store no longer holds this note (stopped or replaced elsewhere): the answer is dropped. A check begun on the
    // store's hold needs that same hold still there; one of this dialog's own unkept create, no other hold in its place.
    const h = heldRef.current;
    if (stored ? h?.id !== sent.id : h && h.id !== sent.id) {
      setPhase({ k: 'idle' });
      return false;
    }
    if (m === 'matching') {
      onRelease(sent.id);
      if (mineRef.current?.id === sent.id) setMine(null);
      proven(sent, uid);
      return true;
    }
    setPhase({ k: 'unsure', sent });
    return false;
  };
  // The hold was written before the send, so closing (or Back, or a reload) at any moment keeps it.
  const close = (open: boolean) => {
    if (!open) onClose();
  };
  // The explicit way out of a hold whose create never applied: never free, the person says so.
  // The note the warning was opened for: confirming lets go of that note only (never one held in its place since).
  const [warn, setWarn] = useState<string | null>(null);
  // A send that starts elsewhere while the warning is open closes it: there is nothing to stop tracking yet.
  useEffect(() => { if (sendingOut) setWarn(null); }, [sendingOut]);
  const allowAgain = () => {
    const note = warn;
    setWarn(null);
    // Only the note the warning was opened for, while the store still holds it (a hold put in its place since stays).
    if (note === null || sendingOut || (held && held.id !== note)) return;
    onRelease(note);
    if (mine?.id === note) setMine(null);
    setTitle(sentOf?.name ?? held?.name ?? title);
    setPhase({ k: 'idle' });
  };

  // The create shown held: the store's record now (sent here, on the Board or in another tab); an unknown answer of this
  // dialog the store did not keep is still shown. While this dialog sends, none.
  const sentOf = phase.k === 'sending' || phase.k === 'done' ? null : held ?? mine;
  // The title can be typed while nothing is out or held: before a send, after one that definitely did not apply or was
  // not kept, and once a hold this dialog showed was let go elsewhere (its Check again or Stop tracking there).
  const editable = !sentOf && phase.k !== 'sending' && phase.k !== 'checking' && phase.k !== 'done';

  let outcome: { kind: 'pending' | 'failed' | 'not_sent'; message: string } | undefined;
  // Where a held note lasts only while the Hub is open (notesPlan HOLD_ENDS_AT_CLOSE), the warning says so: closing it
  // forgets the note, and creating it again could make a second one.
  const keepOpen = HOLD_ENDS_AT_CLOSE ? ` ${t('new.keepOpen')}` : '';
  if (sentOf) outcome = { kind: 'pending', message: t(sendingOut ? 'new.sendingOut' : phase.k === 'unsure' && phase.sent.id === sentOf.id ? (phase.blind ? 'new.cantCheck' : 'new.unsure') : 'new.pending') + keepOpen };
  else if (phase.k === 'notClaimed') outcome = { kind: 'not_sent', message: t('new.notClaimed') };
  else if (phase.k === 'result') {
    const r = phase.r;
    if (r.kind === 'notSent') outcome = { kind: 'not_sent', message: t('new.notSent') };
    else if (r.kind === 'final') outcome = { kind: 'failed', message: t(`new.${r.outcome}`) };
  }

  const body = place.section ? t('new.body', { computer: computer.name, section: place.section }) : t('new.bodyNoSection', { computer: computer.name });
  // A refusal the same Create would only meet again (no right to add, no place, the notebook gone): Create is off, and
  // the outcome says why. A protected Notes is signed in to in Notes itself (Open Notes), then Create tries again.
  const refusal = phase.k === 'result' && phase.r.kind === 'final' ? phase.r.outcome : null;
  const repeats = editable && (refusal === 'cantAdd' || refusal === 'noPlace' || refusal === 'gone') ? refusal : null;
  const notesAt = refusal === 'protected' || refusal === 'noPlace' ? notesUrl(computer) : null;
  // The clock button's name, and the field help where that name is the short one (notesPlan QUICK_TITLE_SHORT).
  const quickLabel = QUICK_TITLE_SHORT ? t('new.quickTitleShort') : t('new.quickTitleName');
  const quickHelp = QUICK_TITLE_SHORT ? t('new.quickTitleName') : undefined;

  return (
    <>
    <Dialog
      isOpen
      onOpenChange={close}
      title={t('new.title')}
      body={body}
      // A held create has no primary: its outcome is unknown, so the one thing to do is Check again (in the outcome
      // block); a button that could never be pressed is not drawn.
      {...(sentOf ? {} : { primaryLabel: t('new.create'), onPrimary: () => void create() })}
      primaryDisabled={phase.k === 'sending' || phase.k === 'checking' || phase.k === 'done' || repeats !== null}
      {...(repeats ? { primaryDisabledReason: t(`new.${repeats}`) } : {})}
      // A held create's dialog has nothing to cancel: its way out is Close (the hold stays).
      {...(sentOf ? { cancelLabel: t('new.close') } : {})}
      busy={phase.k === 'sending' || phase.k === 'done'}
      {...(outcome ? { outcome } : {})}
      {...(sentOf && !sendingOut ? { onCheck: () => check(sentOf), checking: phase.k === 'checking' && phase.sent.id === sentOf.id } : {})}
      // Stop tracking comes after the warning that explains it and after Check again, on the outcome itself. Short words:
      // the whole one fits no phone dialog as a chip button; its own dialog says allow creating again.
      {...(sentOf
        ? { outcomeActions: <TextButton isDisabled={phase.k === 'checking' || sendingOut} onPress={() => setWarn(sentOf.id)}>{t('new.allowAgainShort')}</TextButton> }
        : {})}
    >
      {sentOf ? (
        // The held create stays where it was typed: the Title field, off, holding the name that is out.
        <TextField label={t('new.field')} value={sentOf.name} onChange={() => undefined} isDisabled />
      ) : (
        <div className={s.stack}>
          <TextField
            label={t('new.field')}
            value={title}
            onChange={setTitle}
            isDisabled={!editable}
            {...(err ? { errorMessage: err } : {})}
            // The title that is wrong takes the focus with its reason, so the next keys fix it (Create again would only
            // say the same thing).
            focusOnError
            // The error's row is kept while it may come; with an answer shown under the field, that answer is the line.
            reserveError={!outcome}
            {...(editable && quickHelp ? { description: quickHelp } : {})}
            // A quick note needs no name of its own: the clock inside the field's end names it from the date and time
            // (as New Bot's re-roll). It replaces what is there; only while the title can be typed.
            {...(editable ? { suffix: <IconButton icon="clock" size="sm" label={quickLabel} onPress={() => { setTitle(t('new.quickTitle', { when: formatDateTime(Date.now()) })); setErr(null); }} /> } : {})}
          />
          {/* Notes itself is where a protected computer is signed in to, or a note is added when Notes gives no place. */}
          {notesAt ? (
            <LinkButton literal href={notesAt} iconEnd="external">
              {t('action.openNotesOn', { computer: computer.name })}
            </LinkButton>
          ) : null}
        </div>
      )}
    </Dialog>
    <ConfirmDialog isOpen={warn !== null} onOpenChange={(o) => { if (!o) setWarn(null); }} title={t('new.allowAgain')} body={t('new.allowAgainBody')} confirmLabel={t('new.allowAgainConfirm')} tone="danger" onConfirm={allowAgain} />
    </>
  );
}
