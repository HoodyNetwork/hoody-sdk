// One rule or one hook as one sentence. A rule changes in place: a press on its words opens them for writing where they stand, and what it
// does (stops it, asks first, advice, steps) is the choice at the right edge. Which tools and agents it is for stay in the window ("...").
// Draws and keeps what is being typed; what may change, the checks and the one guarded write are the caller's (Rules.tsx, Hooks.tsx).
import { ActionMenu, Button, Select, TextField, useKeptWords, type RowAction, type RowActionEntry } from '@kit';
import { PressWords } from '@kit/controls/PressWords';
import { useState, type ReactNode } from 'react';
import s from './Sentence.module.css';

/** Up to here each stands as a sentence; a longer list is compared in the table, with its search. */
export const FEW_LINES = 8;

const isAction = (e: RowActionEntry): e is RowAction => e !== '-';

export function Sentences({ label, children }: { label: string; children: ReactNode }) {
  return <ul className={s.list} aria-label={label}>{children}</ul>;
}

export interface RuleSentenceProps<K extends string> {
  text: string;
  /** For whom and when, in words. */
  about: ReactNode;
  kind: K;
  kinds: readonly { value: K; label: string }[];
  words: { change: string; save: string; cancel: string; kind: string; /** Said while other words are written: the rule says this now, not what they began from. */ changed: (now: string) => string };
  /** This rule's own name for the kit's kept words: what is being written stands here again when the person comes back. */
  keep: string;
  /** Why it cannot change now ('' when it can). */
  why: string;
  actions: readonly RowActionEntry[];
  onKind: (to: K) => void;
  /** What is wrong with the new words, or null. */
  problem: (text: string) => string | null;
  /** Save the new words; true when the field may close. */
  onText: (text: string) => Promise<boolean>;
}

/** Between the words a change began from and the new ones, in the one text that is kept. */
const CUT = '\u0000';

export function RuleSentence<K extends string>({ text, about, kind, kinds, words, keep, why, actions, onKind, problem, onText }: RuleSentenceProps<K>) {
  const [kept, setKept] = useKeptWords(keep);
  const cut = kept.indexOf(CUT);
  // The words being written, or null while the sentence stands as it is.
  const draft = cut < 0 ? null : kept.slice(cut + 1);
  const from = cut < 0 ? text : kept.slice(0, cut);
  const setDraft = (next: string | null) => setKept(next === null ? '' : `${from}${CUT}${next}`);
  // Opened by a press here: the field takes the keys. One that stands open again when the page comes back does not.
  const [pressed, setPressed] = useState(false);
  const [busy, setBusy] = useState(false);
  const off = why !== '';
  const wrong = draft === null || draft.trim() === text ? null : problem(draft.trim());
  const save = () => {
    if (draft === null || busy) return;
    if (draft.trim() === text) return setDraft(null);
    if (wrong !== null || off) return;
    setBusy(true);
    void onText(draft.trim()).then((closed) => { if (closed) setDraft(null); }).finally(() => setBusy(false));
  };
  return (
    <li className={s.row} data-writing={draft !== null ? '' : undefined}>
      {draft !== null ? (
        <div className={s.write} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setDraft(null); } }}>
          <TextField aria-label={words.change} autoFocus={pressed} value={draft} onChange={setDraft} multiline rows={2} {...(from !== text ? { description: words.changed(text) } : {})} {...(wrong ? { errorMessage: wrong } : {})} />
          <div className={s.writeActs}>
            <Button variant="primary" chip={false} busy={busy} isDisabled={wrong !== null || off} onPress={save}>{words.save}</Button>
            <Button variant="ghost" onPress={() => setDraft(null)}>{words.cancel}</Button>
          </div>
        </div>
      ) : (
        <div className={s.words}>
          {off ? <span className={s.text}>{text}</span> : <PressWords className={s.press} label={`${words.change}: ${text}`} onPress={() => { setPressed(true); setDraft(text); }}>{text}</PressWords>}
          <span className={s.about}>{about}</span>
        </div>
      )}
      <div className={s.end}>
        <div className={s.kind}>
          <Select letters={false} aria-label={`${words.kind}: ${text}`} options={kinds} value={kind} isDisabled={off || busy || draft !== null} onChange={(v) => { if (v !== kind) onKind(v); }} />
        </div>
        <span data-row-menu=""><ActionMenu items={actions.filter(isAction)} title={text} titleIsData /></span>
      </div>
    </li>
  );
}

/** A hook: when it runs and what it runs, one sentence, its switch at the right edge; a press opens it. */
export function HookSentence({ text, when, name, command, more, state, control, actions, opens }: {
  text: string; when: ReactNode; name?: ReactNode; command: ReactNode; more?: string; state?: ReactNode; control: ReactNode; actions: readonly RowActionEntry[]; opens: string;
}) {
  const entries = actions.filter(isAction);
  const open = entries.find((a) => a.id === opens && !a.isDisabled);
  return (
    <li className={s.row} data-opens={open ? '' : undefined}>
      <div className={s.words}>
        {open ? <PressWords className={s.press} label={`${text}, ${open.label}`} onPress={() => open.onAction()}>{when}</PressWords> : <span className={s.text}>{when}</span>}
        {name && <span className={s.about}>{name}</span>}
        {command}
        {more && <span className={s.about}>{more}</span>}
      </div>
      <div className={s.end}>
        {state}
        {control}
        <span data-row-menu=""><ActionMenu items={entries.filter((a) => a !== open && a.id !== 'toggle')} title={text} titleIsData /></span>
      </div>
    </li>
  );
}
