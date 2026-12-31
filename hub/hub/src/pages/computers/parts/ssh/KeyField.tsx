// The one field a public SSH key comes in by: pasted, or made here (SshKeyHelp). In the SSH window of a computer (Drawers.tsx
// SshDrawer), and ready for New computer. It sends nothing: the form around it does, with what `check` gives. There is no
// list of saved keys to pick from, because the API keeps none and a key works on one computer only.
import { TextField, useStrings, useWipeOn } from '@kit';
import { useCallback, useState } from 'react';
import { SSH_KEY_TEXT_MAX, checkSshKey, secretLike } from '../../ssh-logic';
import strings from '../../strings.en.json';
import { SshKeyHelp } from '../SshKeyHelp';

/** A key made in the help: its public line and the file it was downloaded as. */
export interface MadeKey { line: string; file: string }

export interface KeyFieldState {
  text: string;
  error: string | undefined;
  /** An error from outside: the server's answer about this key. */
  setError: (error: string | undefined) => void;
  /** Checks what stands in the box. Gives the key as it is to be sent (its spaces made plain, shown so), or null with the
   *  error at the field. */
  check: () => string | null;
  /** The file of `key` when it was made here. */
  fileOf: (key: string | null) => string | null;
  clear: () => void;
  /** Counts the private keys (and pieces of one) refused. Each refusal gives the field a new editor, so the refused text
   *  goes with its undo; after the first one the field is strict (secretLike). */
  refusals: number;
  type: (v: string) => void;
  take: (made: MadeKey | null) => void;
}

/** What the field holds. `owner`: whose key it is (a computer's id); another one starts empty. */
export function useKeyField(owner: string | undefined): KeyFieldState {
  const t = useStrings(strings);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();
  const [refusals, setRefusals] = useState(0);
  const [made, setMade] = useState<MadeKey | null>(null);
  const clear = useCallback(() => {
    setText('');
    setError(undefined);
    setMade(null);
  }, []);
  const [was, setWas] = useState(owner);
  if (was !== owner) {
    setWas(owner);
    clear();
    setRefusals(0);
  }
  // A route change, page hide, the lock or the session ending drops what was typed: a private key pasted by mistake
  // is never left in the box.
  useWipeOn(clear, owner);
  const refuse = (why: 'private' | 'notkey' | 'empty') => {
    // A refused text may be a private key pasted by mistake: it does not stay in the box.
    setText('');
    if (why === 'private') setRefusals((n) => n + 1);
    setError(t(`ssh.error.${why}`));
  };
  return {
    text,
    error,
    setError,
    refusals,
    clear,
    check: () => {
      const r = checkSshKey(text);
      if (!r.ok) {
        refuse(r.why);
        return null;
      }
      setText(r.key);
      setError(undefined);
      return r.key;
    },
    // The same key: its key data (the comment after it may have been changed in the box).
    fileOf: (key) => (made && key?.split(' ')[1] === made.line.split(' ')[1] ? made.file : null),
    type: (v) => {
      // Size first: no key is that long, so none of it is read or kept.
      if (v.length > SSH_KEY_TEXT_MAX) return refuse('notkey');
      // A private key pasted by mistake is refused at once: it never stays on screen until Save. So is a piece of one with
      // no armour words and, once a private key was refused here, anything that does not start as a public key line.
      if (secretLike(v, refusals > 0)) return refuse('private');
      setText(v);
    },
    take: (m) => {
      setText(m?.line ?? '');
      setError(undefined);
      setMade(m);
    },
  };
}

export function KeyField({ field, computer, host, isDisabled, saveLabel, finishesAfterSave }: {
  field: KeyFieldState;
  /** The computer's name, also before it exists: a key made here is named after it. */
  computer?: string | undefined;
  /** Its SSH address; none before it exists. */
  host?: string | undefined;
  isDisabled?: boolean;
  /** What the form's button says, for the help's "then press ...". */
  saveLabel: string;
  /** The form shows the last steps (SshKeyFinish) once it saved. */
  finishesAfterSave?: boolean;
}) {
  const t = useStrings(strings);
  return (
    <>
      <TextField
        key={field.refusals}
        label={t('sshd.field')}
        multiline
        rows={5}
        mono
        value={field.text}
        isDisabled={isDisabled}
        onChange={field.type}
        description={t('sshd.fieldHelp')}
        errorMessage={field.error}
        focusOnError
        autoComplete="off"
        spellCheck="false"
        {...{ 'data-secret': 'masked' }}
      />
      <SshKeyHelp
        {...(host ? { host } : {})}
        computer={computer}
        isDisabled={isDisabled}
        value={field.text}
        saveLabel={saveLabel}
        finishesAfterSave={finishesAfterSave}
        onKey={(line, file) => field.take(line ? { line, file } : null)}
      />
    </>
  );
}
