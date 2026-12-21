// AddressListField: a list of email addresses as chips (To, Cc, Bcc), controlled by the caller.
//
// - Typing: a comma, semicolon, space or line end closes an address into a chip; Enter, leaving the field and a paste
//   take everything in the box. A paste of many ("a@x.com; Ada <b@y.com>", one per line) adds each. An address already
//   listed (in any case) is not added twice. Backspace in an empty box removes the last chip.
// - Each chip is data: the address as written, left to right (`dir="ltr"`, `data-literal`), with a Remove button.
// - Shape check (isMailAddress): a chip that is not an address is marked invalid (danger mark, words for a reader) and
//   the field says how many under itself. The caller refuses to send while any is invalid (`isMailAddress` is in
//   @kit/pure too).
// - `mark`: the caller's warning on an address (for example one outside Hoody while sending is limited to Hoody
//   addresses): the chip takes the warn mark and `markReason` shows once under the field.
// - `isReadOnly`: a list the person sees and never edits (the audience a reply goes to): the chips alone, no Remove and
//   no entry box; the chips stay in full ink (it is not off, only fixed).
// - Limits: `max` is this field's own; `count` is a count shared by several fields (`used` across all of them, this
//   one's included; the caller draws its total once, as in a compose summary). An address past the room left is not
//   added, and the field says how many were left out.
// - `onPendingAddresses`: the valid addresses typed but not a chip yet, so a caller can count and send them (a person
//   who types one address and presses Send is never told to add a recipient).
// - `onPendingInvalid`: the typed text that is not an address (not a chip yet), so a caller can name it to fix instead
//   of saying there is no recipient.
import { useEffect, useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react';
import { IconButton, cx } from '../controls/Button';
import { SR_ONLY } from '../controls/SrOnly';
import { Icon } from '../icons';
import { useStrings } from '../strings';
import { useFieldLock } from './lock';
import { isOwnEnter } from './ime';
import { addressRoom, isMailAddress, takeAddresses } from './AddressListField.pure';
import strings from './AddressListField.strings.en.json';
import b from './fieldBox.module.css';
import f from './fields.module.css';
import s from './AddressListField.module.css';

export { isMailAddress, splitAddresses } from './AddressListField.pure';

export interface AddressListFieldProps {
  /** The visible label ("To"). */
  label: string;
  /** The addresses, in order. */
  value: readonly string[];
  /** The whole new list after an add or a remove. */
  onChange: (next: string[]) => void;
  /** Help under the field. */
  description?: string;
  /** A refusal from the server about this field (shown as its error). */
  errorMessage?: string;
  /** Prevent interaction while keeping the control visible. */
  isDisabled?: boolean;
  /** Shown, never edited: the chips without Remove buttons and with no entry box. */
  isReadOnly?: boolean;
  /** The most addresses this field may hold. */
  max?: number;
  /** A count shared with other fields: `used` across all of them (this one's included), `max` for all of them. */
  count?: { used: number; max: number };
  /** The caller's warning on one address ('warn'), shown on its chip; `markReason` says why, once, under the field. */
  mark?: (address: string) => 'warn' | undefined;
  /** Why the marked chips are marked ("Outside Hoody: these addresses can't receive while sending is limited to
   *  Hoody addresses."). */
  markReason?: string;
  /** Called with true while some typed text waits in the box (not yet an address in the list) and with false once it is
   *  gone (it became a chip, was cleared, or the field left). A caller that asks before closing counts it as unsaved. */
  onPendingChange?: (pending: boolean) => void;
  /** Called with the valid addresses in the typed text that is not a chip yet (as Enter would add them; none while
   *  nothing valid waits). A caller counts them as recipients, so "add a recipient" is never said beside a typed
   *  address, and sends them with the chips. */
  onPendingAddresses?: (addresses: readonly string[]) => void;
  /** Called with the typed pieces that are not an address (as Enter would make them invalid chips; none while nothing
   *  invalid waits). A caller names them to fix ("Fix this address: ada@hoody") instead of "add a recipient". */
  onPendingInvalid?: (texts: readonly string[]) => void;
  /** More lines that describe the field (a Band attached to it, kit/states/Band.tsx `attach`): read before its own. */
  'aria-describedby'?: string;
}

type Chip = { address: string; state: 'invalid' | 'warn' | 'ok' };

/** Edit several addresses as one field. */
export function AddressListField({ label, value, onChange, description, errorMessage, isDisabled, isReadOnly = false, max, count, mark, markReason, onPendingChange, onPendingAddresses, onPendingInvalid, 'aria-describedby': outerDescribedBy }: AddressListFieldProps) {
  const t = useStrings(strings);
  const locked = useFieldLock(isDisabled);
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState('');
  const [left, setLeft] = useState(0);
  const pending = draft.trim() !== '';
  const told = useRef(onPendingChange);
  told.current = onPendingChange;
  useEffect(() => {
    told.current?.(pending);
  }, [pending]);
  useEffect(() => () => told.current?.(false), []);
  // The valid addresses waiting in the box, said once per change (and none once the field goes).
  const room = addressRoom(value.length, max, count);
  const taken = pending ? takeAddresses(value, draft, { final: true, room }).next.slice(value.length) : [];
  const waiting = taken.filter(isMailAddress);
  const waitingKey = waiting.join('\n');
  const invalidKey = taken.filter((a) => !isMailAddress(a)).join('\n');
  const toldAddresses = useRef(onPendingAddresses);
  toldAddresses.current = onPendingAddresses;
  useEffect(() => {
    toldAddresses.current?.(waitingKey === '' ? [] : waitingKey.split('\n'));
  }, [waitingKey]);
  useEffect(() => () => toldAddresses.current?.([]), []);
  const toldInvalid = useRef(onPendingInvalid);
  toldInvalid.current = onPendingInvalid;
  useEffect(() => {
    toldInvalid.current?.(invalidKey === '' ? [] : invalidKey.split('\n'));
  }, [invalidKey]);
  useEffect(() => () => toldInvalid.current?.([]), []);

  const ownBinds = max !== undefined && (count === undefined || max - value.length <= count.max - count.used);
  const limit = ownBinds ? max : count?.max;

  const chips: Chip[] = value.map((address) => ({ address, state: !isMailAddress(address) ? 'invalid' : mark?.(address) === 'warn' ? 'warn' : 'ok' }));
  const invalid = chips.filter((c) => c.state === 'invalid').length;
  const marked = chips.some((c) => c.state === 'warn');

  const take = (text: string, final: boolean) => {
    const r = takeAddresses(value, text, { final, room });
    setDraft(r.draft);
    setLeft(r.left);
    if (r.next.length !== value.length) onChange(r.next);
  };
  const remove = (i: number) => {
    setLeft(0);
    onChange(value.filter((_, j) => j !== i));
    inputRef.current?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // An input method's Enter (picking a candidate) is the composition's, not a chip.
    if (isOwnEnter(e) && draft.trim() !== '') {
      e.preventDefault();
      take(draft, true);
    } else if (e.key === 'Backspace' && draft === '' && value.length > 0 && e.currentTarget.selectionStart === 0) {
      e.preventDefault();
      remove(value.length - 1);
    }
  };
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text');
    if (!/[\s,;<]/.test(pasted)) return; // one plain address: the box takes it as typed
    e.preventDefault();
    const el = e.currentTarget;
    const at = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? at;
    take(`${draft.slice(0, at)} ${pasted} ${draft.slice(end)}`, true);
  };

  const descId = `${id}-desc`;
  const errId = `${id}-err`;
  const markId = `${id}-mark`;
  const noteId = `${id}-note`;
  const error = errorMessage ?? (invalid > 0 ? t('invalid', { count: invalid }) : undefined);
  const note = left > 0 ? t('left', { count: left, max: limit ?? 0 }) : room === 0 && limit !== undefined && draft !== '' ? t('full', { max: limit }) : '';
  // What the lines under the box say, tied to the entry box, or to the fixed list's group when there is no box.
  const describedBy = [outerDescribedBy ?? '', description ? descId : '', marked && markReason ? markId : '', error ? errId : '', note ? noteId : ''].filter(Boolean).join(' ') || undefined;

  return (
    <div className={f.field} data-invalid={error ? '' : undefined} data-disabled={locked ? '' : undefined}>
      <label className={f.label} id={`${id}-label`} htmlFor={isReadOnly ? undefined : `${id}-input`}>{label}</label>
      <div className={cx(b.box, f.slotBox, s.box)} data-disabled={locked ? '' : undefined} data-readonly={isReadOnly ? '' : undefined} {...(isReadOnly ? { role: 'group', 'aria-labelledby': `${id}-label`, 'aria-describedby': describedBy } : {})}>
        {chips.length > 0 && (
          <ul className={s.chips} aria-label={label}>
            {chips.map((c, i) => (
              <li key={`${i}-${c.address}`} className={cx(s.chip, c.state === 'invalid' && s.invalid, c.state === 'warn' && s.warn, isReadOnly && s.fixed)} data-state={c.state}>
                {c.state === 'invalid' && <Icon name="error" size="sm" tone="danger" />}
                {c.state === 'warn' && <Icon name="warn" size="sm" tone="warn" />}
                <span className={s.address} dir="ltr" data-literal="">{c.address}</span>
                {c.state === 'invalid' && <span className={SR_ONLY}>{t('invalidChip')}</span>}
                {c.state === 'warn' && <span className={SR_ONLY}>{t('markedChip')}</span>}
                {isReadOnly ? null : <IconButton icon="x" size="xs" variant="ghost" label={t('remove', { address: c.address })} isDisabled={locked} onPress={() => remove(i)} className={s.remove} />}
              </li>
            ))}
          </ul>
        )}
        {isReadOnly ? null : <input
          ref={inputRef}
          id={`${id}-input`}
          className={cx(f.boxInput, s.input)}
          type="text"
          inputMode="email"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          dir="ltr"
          value={draft}
          placeholder={value.length === 0 && !locked ? t('placeholder') : undefined}
          disabled={locked}
          data-disabled={locked ? '' : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => take(e.target.value, false)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onBlur={() => { if (draft.trim() !== '') take(draft, true); }}
        />}
      </div>
      {description && <p id={descId} className={cx(f.description, s.line)}>{description}</p>}
      {marked && markReason && (
        <p id={markId} className={cx(f.description, s.line, s.mark)}>
          <Icon name="warn" size="sm" tone="warn" />
          <span>{markReason}</span>
        </p>
      )}
      {error && <p id={errId} className={cx(f.error, s.line)}>{error}</p>}
      {/* The live line stays mounted for a reader; empty, it takes no room (no extra gap under the box). */}
      <p id={noteId} className={cx(f.description, s.line, note === '' && SR_ONLY)} role="status" aria-live="polite">{note}</p>
    </div>
  );
}
