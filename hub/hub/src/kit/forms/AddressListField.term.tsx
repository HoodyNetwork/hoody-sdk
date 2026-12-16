// AddressListField in the terminal: the kit TextField holds what is being typed; a comma, semicolon or space after an
// address, Enter and leaving the field add it (the web's rules, AddressListField.pure.ts: no repeats, the room left,
// a name being typed stays the draft). The addresses are listed under the box, each with its remove mark (x), an
// invalid one marked ✗ and a marked one ! (the mark reads in mono), then the mark's reason once and what was left out.
import { useEffect, useRef, useState } from 'react';
import type * as Web from './AddressListField';
import { Box, Text } from '@term/prim';
import { Pressable } from '../../term/prim';
import { focusInk } from '@term/kit';
import { Icon } from '../icons';
import { useStrings } from '../strings';
import { TextField } from './fields';
import { useFieldLock } from './lock';
import { addressRoom, isMailAddress, takeAddresses } from './AddressListField.pure';
import strings from './AddressListField.strings.en.json';

export type { AddressListFieldProps } from './AddressListField';
export { isMailAddress, splitAddresses } from './AddressListField.pure';

/** Terminal AddressListField — edit several addresses as one field. */
export const AddressListField: typeof Web.AddressListField = ({ label, value, onChange, description, errorMessage, isDisabled, isReadOnly = false, max, count, mark, markReason, onPendingChange, onPendingAddresses, onPendingInvalid }) => {
  const t = useStrings(strings);
  const locked = useFieldLock(isDisabled);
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
  // The typed pieces that are not an address, for a caller that names them to fix (the web's onPendingInvalid).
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
  const chips = value.map((address) => ({ address, state: !isMailAddress(address) ? 'invalid' : mark?.(address) === 'warn' ? 'warn' : 'ok' }));
  const invalid = chips.filter((c) => c.state === 'invalid').length;
  const marked = chips.some((c) => c.state === 'warn');
  const take = (text: string, final: boolean) => {
    const r = takeAddresses(value, text, { final, room });
    setDraft(r.draft);
    setLeft(r.left);
    if (r.next.length !== value.length) onChange(r.next);
  };
  const error = errorMessage ?? (invalid > 0 ? t('invalid', { count: invalid }) : undefined);
  const note = left > 0 ? t('left', { count: left, max: limit ?? 0 }) : '';
  return (
    <Box dir="column" shrink={0}>
      {/* A fixed list (isReadOnly): its label, its description and error, and the addresses; no entry box, no Remove. */}
      {isReadOnly ? (
        <Box dir="column" shrink={0}>
          <Text truncate>{label}</Text>
          {description ? <Text colour="muted">{description}</Text> : null}
          {error ? <Text colour="danger">{error}</Text> : null}
        </Box>
      ) : <TextField
        label={label}
        description={description}
        errorMessage={error}
        value={draft}
        placeholder={value.length === 0 && !locked ? t('placeholder') : undefined}
        isDisabled={locked}
        onChange={(v) => take(v, false)}
        onKeyDown={(e) => { if (e.key === 'Enter' && draft.trim() !== '') { e.preventDefault(); take(draft, true); } }}
        onFocusChange={(f) => { if (!f && draft.trim() !== '') take(draft, true); }}
      />}
      {chips.length > 0 ? (
        <Box dir="row" wrap gapX={2} sem={{ role: 'list', name: label }}>
          {chips.map((c, i) => (
            <Box key={`${i}-${c.address}`} dir="row" gap={1} shrink={0} sem={{ role: 'listitem', name: c.address }}>
              {c.state === 'invalid' ? <Icon name="error" tone="danger" /> : c.state === 'warn' ? <Icon name="warn" tone="warn" /> : null}
              <Text colour={c.state === 'invalid' ? 'danger' : c.state === 'warn' ? 'warn' : undefined}>{c.address}</Text>
              {/* A short "x" (as a removable Tag's): a labelled button printed "[Remove <address>]", the address twice. */}
              {isReadOnly ? null : (
                <Pressable dir="row" disabled={locked} onPress={() => { setLeft(0); onChange(value.filter((_, j) => j !== i)); }} sem={{ name: t('remove', { address: c.address }) }}>
                  {({ focused }) => <Text colour="muted" {...focusInk(focused)}>x</Text>}
                </Pressable>
              )}
            </Box>
          ))}
        </Box>
      ) : null}
      {marked && markReason ? (
        <Box dir="row" gap={1}>
          <Icon name="warn" tone="warn" />
          <Text colour="warn">{markReason}</Text>
        </Box>
      ) : null}
      {note ? <Text colour="muted">{note}</Text> : null}
    </Box>
  );
};
