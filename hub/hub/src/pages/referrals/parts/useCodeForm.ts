// The custom-code form's state, shared by CodeForm.tsx and CodeForm.term.tsx (each draws it its own way). The check runs
// 400 ms after typing stops, on the code as the server stores it, once it has 4 or more characters, and only the latest
// answer shows; the API's answer decides the words (no local shape rule). Create needs no confirm (the press is the
// intent): its variables are computed once at the press, so the body, the lock and the proof read the same code. A
// refusal saying the account can't make codes now hides the form and reads `me` again. A code made empties the field
// only while it still holds the draft that was sent: text typed while the create was out is the person's newer draft.
// The error words hook is the view's (kit's useErrorInfo, passed in): this file imports no values from '@kit'.
import type { ErrorInfo } from '@core';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { useCheck, type Say, type Write } from '../data';
import { changeNote, checkRefusalWords, checkWords, createVars, normCode, type CheckWords } from '../logic';

const CHECK_MS = 400;
/** The check's words said as an error under the field (the others are its description). */
export const ERROR_WORDS: ReadonlySet<CheckWords['k']> = new Set(['check.taken', 'check.invalid', 'check.reserved', 'check.failed']);
// A create refused for a reason about the code itself (the terminal says it again under the field).
export const FIELD_REFUSALS: ReadonlySet<string> = new Set(['check.taken', 'check.invalid', 'check.reserved']);

function useSettled(value: string): string {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), CHECK_MS);
    return () => clearTimeout(id);
  }, [value]);
  return v;
}

export interface CodeFormState {
  field: string;
  onChange: (v: string) => void;
  /** The code as the server stores it; empty turns Create off. */
  code: string;
  /** The account can't make codes now: the form is replaced by one line. */
  gone: boolean;
  /** The check's words for the code in the field now, or none. */
  words: CheckWords | null;
  info: ErrorInfo | null;
  /** A create refused for the code in the field now, for a reason about the code itself. */
  refusedK: CheckWords['k'] | null;
  /** True when the code in the field is the one the last create refused for the code itself (taken, invalid,
   *  reserved): sending it again is refused too. A refusal for going too fast is not about the code. */
  refusedNow: boolean;
  input: RefObject<HTMLInputElement | null>;
  press: () => Promise<void>;
}

export function useCodeForm({ create, onNote, onGone, useInfo }: { create: Write<{ code: string }>; onNote: Say; onGone: () => void; useInfo: (error: unknown) => ErrorInfo | null }): CodeFormState {
  const [field, setField] = useState('');
  // The field as typed now, read after an await (the press's closure holds the field of its own render).
  const now = useRef('');
  const [gone, setGone] = useState(false);
  // A create refused for this code is a newer answer than the check's: the check's line steps aside until the field changes.
  const [refused, setRefused] = useState<string | null>(null);
  const [refusedK, setRefusedK] = useState<CheckWords['k'] | null>(null);
  // A code made empties the field and turns Create off under the person's focus: the focus goes back to the field.
  const input = useRef<HTMLInputElement>(null);
  const code = normCode(field);
  const asked = useSettled(code.length >= 4 ? code : '');
  const check = useCheck(asked);
  const info = useInfo(check.isError ? check.error : null);
  // Only the answer for the code in the field now: an older one never shows. A failed re-check wins over the answer
  // the query keeps from before (TanStack keeps `data` on an error), so "can't make codes now" is never hidden.
  const live = asked !== '' && asked === code && refused !== code;
  const words: CheckWords | null = !live ? null : check.isError ? (info ? checkRefusalWords(info) : null) : check.data !== undefined ? checkWords(check.data) : null;
  const reread = words?.reread === true;
  useEffect(() => {
    if (reread) {
      setGone(true);
      onGone();
    }
  }, [reread, onGone]);
  const press = async () => {
    // The field as typed now: Enter can come in the same burst as the last key, before a render.
    const draft = now.current;
    const vars = createVars(draft);
    if (!vars.code) return;
    onNote(null);
    const r = await create.run(vars);
    const n = changeNote('create', r);
    if (r.outcome === 'done' && now.current === draft) {
      now.current = '';
      setField('');
      input.current?.focus();
    }
    // A refusal of the code itself (taken, invalid, reserved) is said at the field too, where it is typed again. Every
    // answer is said in the page's outcome note (a refusal with its Details), also when the form then closes because
    // the account can no longer make codes.
    if (n?.kind === 'words' && n.reread) {
      setGone(true);
      onGone();
    } else if (r.outcome === 'failed') {
      setRefused(vars.code);
      setRefusedK(n?.kind === 'words' && FIELD_REFUSALS.has(n.k) ? (n.k as CheckWords['k']) : null);
    }
    onNote('create', r);
  };
  const onChange = (v: string) => {
    now.current = v;
    setField(v);
    // Spaces around the code change nothing that is sent: the refusal stands until the code itself changes.
    if (normCode(v) === refused) return;
    setRefused(null);
    setRefusedK(null);
  };
  return { field, onChange, code, gone, words, info, refusedK: refusedK && refused === code ? refusedK : null, refusedNow: code !== '' && refused === code && refusedK !== null, input, press };
}
