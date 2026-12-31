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
import { hostEnv } from '@core';
import { ConfirmDialog, Dialog, FormSection, IconButton, Link, RowNote, TextButton, TextField, formatDateTime, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import type { Api } from '../api';
import { checkNote, createNote, type CreateResult } from '../flows';
import { checkTitle, createTarget, openRefusal } from '../logic';
import strings from '../strings.en.json';
import type { HeldNote } from '../holds';
import type { SectionRefusal } from '../sections';
import type { Computer, Me, Section, SentNote } from '../types';
import { notesUrl } from './NewNote.pure';
import { useMakeSection } from './NewSection';
import { NoteComputer } from './NoteComputer';
import { NEW, NoteSection } from './NoteSection';
import { HOLD_ENDS_AT_CLOSE, QUICK_TITLE_SHORT } from './notesPlan';

export interface NewNoteProps {
  api: Api;
  computer: Computer;
  me: Me | null;
  /** A title typed before another computer was picked. */
  title?: string | undefined;
  /** The computers a note can be made on now: with more than one, the window asks which. */
  computers?: readonly Computer[];
  onComputer?: (id: string, title: string) => void;
  place: { parentId: string; section: string } | null;
  /** The computer's sections; undefined where they are not known: the note goes to `place` then. */
  sections?: readonly Section[] | undefined;
  /** The section it was asked for in; else `place`. */
  section?: string | undefined;
  /** A section was made here. */
  onSection?: ((section: Section) => void) | undefined;
  /** The create held for this computer, as the store holds it now (an unknown answer from here, the Board or another
   *  tab): check it again, or stop tracking it. It is never sent a second time from here. */
  held?: HeldNote | null;
  /** The held create's send is out right now (its shared record says sending): no Check again, no Stop tracking. */
  sendingOut?: boolean;
  stopRequested?: boolean;
  onStopChange?: (open: boolean) => void;
  onClose: () => void;
  /** `note` is proven to exist (the create answered created, or Check again read it back) and this dialog is still
   *  the one on screen: the page reads the computer's notes again, closes this dialog and opens the note, as `userId` (the
   *  person's id in the notebook the note went to, `nb`: a recovered hold's own, never the current notebook's). Never
   *  called for an unknown outcome, and never once this dialog has gone. */
  onCreated: (note: SentNote, userId: string, nb: string) => void;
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
  | { k: 'done'; sent: SentNote; uid: string; nb: string }
  // `blind`: Check again could not read (a held create kept without the notebook it went to).
  | { k: 'unsure'; sent: SentNote; blind?: boolean }
  | { k: 'notClaimed' }
  | { k: 'noSection'; why: SectionRefusal };

export function NewNote({ api, computer, me: initialMe, title: initialTitle = '', computers = [], onComputer, place: initialPlace, sections: known, section: asked, onSection, held = null, sendingOut = false, stopRequested, onStopChange, onClose, onCreated, onAdded, onClaim, onMove, onAnswered, onSettle, onRelease }: NewNoteProps) {
  const t = useStrings(strings);
  const [destination, setDestination] = useState({ me: initialMe, place: initialPlace });
  const { me, place } = destination;
  // The place Notes gives stands in the list also where the list doesn't name it.
  const sections = known && place && !known.some((x) => x.id === place.parentId) ? [{ id: place.parentId, name: place.section, canAdd: true, open: false }, ...known] : known;
  const [chosen, setChosen] = useState(asked);
  const into = chosen ?? place?.parentId;
  const makes = !!sections && into === NEW;
  const makeSection = useMakeSection(api, computer);
  const [sectionName, setSectionName] = useState('');
  const [sectionErr, setSectionErr] = useState<string | null>(null);
  const [title, setTitle] = useState(initialTitle);
  // The name the clock wrote: one press, not typed text.
  const [quick, setQuick] = useState('');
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
  const proven = (sent: SentNote, uid: string, nb: string) => {
    if (here.current) setPhase({ k: 'done', sent, uid, nb });
    else onAdded();
  };
  const created = useRef(onCreated);
  created.current = onCreated;
  const handed = useRef(false);
  useEffect(() => {
    if (phase.k !== 'done' || handed.current) return;
    handed.current = true;
    created.current(phase.sent, phase.uid, phase.nb);
  }, [phase]);

  // Set at once: a second press can come before the first is drawn, and no hold stops it while the notebook opens.
  const opening = useRef(false);
  const create = async () => {
    if (opening.current || phase.k === 'sending' || phase.k === 'checking') return;
    const c = checkTitle(title);
    if ('err' in c) return setErr(t(`err.${c.err}`));
    setErr(null);
    const named = makes ? checkTitle(sectionName) : null;
    if (named && 'err' in named) return setSectionErr(t(named.err === 'empty' ? 'section.nameFirst' : `err.${named.err}`));
    setSectionErr(null);
    setPhase({ k: 'sending' });
    let target = destination;
    if (!target.me) {
      opening.current = true;
      const loaded = await api.load(computer, 'create').finally(() => { opening.current = false; });
      if (!here.current) return;
      const opened = createTarget(loaded);
      if (!opened?.me) {
        const outcome = openRefusal(loaded);
        return setPhase({ k: 'result', r: outcome ? { kind: 'final', outcome } : { kind: 'notSent' } });
      }
      setDestination(opened);
      target = opened;
    }
    const { me, place } = target;
    if (!me || !place) return setPhase({ k: 'result', r: { kind: 'notSent' } });
    let parentId = sections && into && into !== NEW ? into : place.parentId;
    if (named) {
      const made = await makeSection(me.notebookId, named.value);
      if (made.k !== 'ok') return setPhase({ k: 'noSection', why: made.k });
      onSection?.(made.section);
      parentId = made.section.id;
      // Made: a second Create after a refusal puts the note into it, and makes no other one.
      setChosen(parentId);
      if (!here.current) return;
    }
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
    const r = await createNote(api, computer, { nb: me.notebookId, parentId }, c.value, undefined, { hold: holdBeforeSend });
    if (cur !== undefined) {
      if (r.kind === 'unknown') onAnswered(cur);
      else onSettle(cur);
    }
    if (r.kind === 'created') return proven(r.sent, me.userId, me.notebookId);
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
    const nb = stored ? heldRef.current?.nb : own ? me?.notebookId : undefined;
    // The person's id in that notebook, to open the note with: a hold kept without it is not opened by a guess. One kept
    // with its notebook only (written before holds kept the id) takes the id Notes gives for that same notebook now.
    const uid = stored ? (heldRef.current?.uid ?? (nb !== undefined && nb === me?.notebookId ? me.userId : undefined)) : own ? me?.userId : undefined;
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
      proven(sent, uid, nb);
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
  const [warn, setWarn] = useState<string | null>(() => stopRequested && !sendingOut && held ? held.id : null);
  const changeWarning = (id: string | null) => {
    setWarn(id);
    onStopChange?.(id !== null);
  };
  // A send that starts elsewhere while the warning is open closes it: there is nothing to stop tracking yet.
  useEffect(() => { if (sendingOut) setWarn(null); }, [sendingOut]);
  const allowAgain = () => {
    const note = warn;
    changeWarning(null);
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

  const untitled = hostEnv().browserPage === true && editable && title.trim() === '';

  let outcome: { kind: 'pending' | 'failed' | 'not_sent'; message: string } | undefined;
  // Where a held note lasts only while the Hub is open (notesPlan HOLD_ENDS_AT_CLOSE), the warning says so: closing it
  // forgets the note, and creating it again could make a second one.
  const keepOpen = HOLD_ENDS_AT_CLOSE ? ` ${t('new.keepOpen')}` : '';
  const notSentInline = !sentOf && phase.k === 'result' && phase.r.kind === 'notSent';
  if (sentOf) outcome = { kind: 'pending', message: t(sendingOut ? 'new.sendingOut' : phase.k === 'unsure' && phase.sent.id === sentOf.id ? (phase.blind ? 'new.cantCheck' : 'new.unsure') : 'new.pending') + keepOpen };
  else if (phase.k === 'notClaimed') outcome = { kind: 'not_sent', message: t('new.notClaimed') };
  else if (phase.k === 'noSection') outcome = { kind: phase.why === 'notSent' ? 'not_sent' : 'failed', message: t(`section.${phase.why}`) };
  else if (phase.k === 'result') {
    const r = phase.r;
    if (r.kind === 'final') outcome = { kind: 'failed', message: t(`new.${r.outcome}`) };
  }

  const target = makes ? undefined : sections?.find((x) => x.id === into);
  const sectionTo = target ? target.name : place?.section;
  const body = makes ? undefined
    : target && !target.open && known?.includes(target) && target.name ? t('new.bodyShared', { computer: computer.name, section: target.name })
      : sectionTo ? t('new.body', { computer: computer.name, section: sectionTo }) : t('new.bodyNoSection', { computer: computer.name });
  // A refusal the same Create would only meet again (no right to add, no place, the notebook gone): drop Create and
  // leave one Close button — the outcome already explains why. A protected Notes puts Open Notes inside the outcome.
  const refusal = phase.k === 'result' && phase.r.kind === 'final' ? phase.r.outcome : null;
  const repeats = editable && (refusal === 'cantAdd' || refusal === 'noPlace' || refusal === 'gone') ? refusal : null;
  const notesAt = refusal === 'protected' || refusal === 'noPlace' ? notesUrl(computer) : null;
  // The clock button's name, and the field help where that name is the short one (notesPlan QUICK_TITLE_SHORT).
  const quickLabel = QUICK_TITLE_SHORT ? t('new.quickTitleShort') : t('new.quickTitleName');
  // A phone never shows the button's tip, so the line under the field says that it replaces a title already typed.
  const quickHelp = QUICK_TITLE_SHORT ? t('new.quickTitleName') : t('new.clockHelp');
  const isChecking = !!sentOf && phase.k === 'checking' && phase.sent.id === sentOf.id;

  return (
    <>
    <Dialog
      overlayId="notes-new"
      why={editable && !repeats ? t('new.why') : undefined}
      {...(phase.k === 'sending' || phase.k === 'done' ? {} : { guardParams: ['win', 'computer'] })}
      isOpen
      onOpenChange={close}
      title={t('new.title')}
      body={body}
      // On a held create, wire Dialog's own Check again (reads only, never resends, and moves to the close toast).
      // On a fatal refusal (`repeats`), omit Create and leave one Close button.
      {...(sentOf
        ? !sendingOut
          ? { onCheck: () => check(sentOf), checking: isChecking }
          : {}
        : repeats
          ? {}
          : { primaryLabel: t('new.create'), onPrimary: () => void create() })}
      // As in every window: Create waits for a title and says so. The terminal keeps the press that answers under the field.
      primaryDisabled={phase.k === 'sending' || isChecking || phase.k === 'done' || untitled}
      {...(untitled ? { primaryDisabledReason: t('err.empty') } : {})}
      // A held create or fatal refusal has nothing to cancel: its way out is Close.
      {...(sentOf || repeats ? { cancelLabel: t('new.close') } : {})}
      // A title typed and not sent. One that is out or held is kept with its note, so closing then loses nothing.
      dirty={editable && !repeats && ((title.trim() !== '' && title !== quick) || (makes && sectionName.trim() !== ''))}
      busy={phase.k === 'sending' || phase.k === 'done'}
      {...(outcome ? { outcome } : {})}
      // Keep Stop tracking on the pending outcome, and place Open Notes inside protected/noPlace failed outcomes.
      {...(sentOf
        ? { outcomeActions: <TextButton isDisabled={isChecking || sendingOut} onPress={() => changeWarning(sentOf.id)}>{t('new.allowAgainShort')}</TextButton> }
        : notesAt && outcome
          ? {
              outcomeDetail: (
                <>
                  {outcome.message}{' '}
                  <Link href={notesAt} variant="inline" iconEnd="external">
                    {t('action.openNotesOn', { computer: computer.name })}
                  </Link>
                </>
              ),
            }
          : {})}
    >
      {sentOf ? (
        // The held create stays where it was typed: the Title field, off, holding the name that is out.
        <TextField label={t('new.field')} value={sentOf.name} onChange={() => undefined} isDisabled />
      ) : (
        <FormSection label={t('new.title')}>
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
            reserveError={!outcome && !notSentInline}
            {...(editable && quickHelp ? { description: quickHelp } : {})}
            // A quick note needs no name of its own: the clock inside the field's end names it from the date and time
            // (as New Bot's re-roll). It replaces what is there; only while the title can be typed.
            {...(editable ? { suffix: <IconButton icon="clock" size="sm" label={quickLabel} onPress={() => { const name = t('new.quickTitle', { when: formatDateTime(Date.now()) }); setTitle(name); setQuick(name); setErr(null); }} /> } : {})}
          />
          {notSentInline && <RowNote>{t('new.notSentLine')}</RowNote>}
          {onComputer && computers.length > 1 && editable && (
            <NoteComputer label={t('new.on')} value={computer.id} computers={computers} onChange={(id) => { if (id !== computer.id) onComputer(id, title); }} />
          )}
          {sections && editable && (
            <NoteSection sections={sections} value={into} onChange={(id) => { setChosen(id); setSectionErr(null); if (phase.k !== 'idle') setPhase({ k: 'idle' }); }} name={sectionName} onName={(name) => { setSectionName(name); setSectionErr(null); }} nameError={sectionErr} />
          )}
        </FormSection>
      )}
    </Dialog>
    <ConfirmDialog overlayId="notes-new-stop" sign="book" isOpen={warn !== null} onOpenChange={(o) => { if (!o) changeWarning(null); }} title={t('new.allowAgain')} body={t('new.allowAgainBody')} confirmLabel={t('new.allowAgainConfirm')} tone="danger" onConfirm={allowAgain} />
    </>
  );
}
