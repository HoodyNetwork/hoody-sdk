// EnvRows in the terminal: the legend, the help, one row per variable (name field, masked value through SecretInput,
// Remove), the caller's error line, then Add. The Form lock (useFieldLock) also holds Add and Remove. A value is never
// written anywhere but its own masked input.
import { useEffect, useRef } from 'react';
import type * as Web from './EnvRows';
import { buttonCells } from '@term/kit';
import { Box, Text } from '@term/prim';
import { Button, IconButton } from '../controls/Button';
import { useStrings } from '../strings';
import formStrings from './forms.strings.en.json';
import { SecretInput } from './Secret';
import { TextField } from './fields';
import { useFieldLock } from './lock';
import { FIELD_MIN } from './termField';

export type { EnvRow, EnvRowsProps } from './EnvRows';

/** Terminal EnvRows — edit environment entries as name and value pairs. */
export const EnvRows: typeof Web.EnvRows = ({ rows, onEdit, onRemove, onAdd, helpBelow, labels, isDisabled, labelHidden = false, valuesShown = false, ...words }) => {
  const legend = words.label ?? words.legend;
  const help = words.description ?? words.help;
  const error = words.errorMessage ?? words.error;
  const locked = useFieldLock(isDisabled);
  const held = isDisabled ? { isDisabled: true } : {};
  // Add puts the cursor into the new row's name, as on the web.
  const names = useRef(new Map<number, { focus: () => void }>());
  const addedTo = useRef<readonly Web.EnvRow[] | null>(null);
  useEffect(() => {
    const was = addedTo.current;
    addedTo.current = null;
    const fresh = was && rows.find((r) => !was.some((x) => x.id === r.id));
    if (fresh) names.current.get(fresh.id)?.focus();
  }, [rows]);
  const tf = useStrings(formStrings);
  // The least a value takes: its input's gutter, pad and four cells of text (6), a gap, and SecretInput's Show/Hide
  // toggle (a small Button, measured as the kit draws its face; the wider of the two words in this language). Four
  // cells, not one: the room past the least is shared 1:2, so at one cell the Create drawer at 80 columns showed the
  // value hint cut ("val…").
  const valueMin = 6 + 1 + Math.max(buttonCells({ label: tf('secretInput.show') }), buttonCells({ label: tf('secretInput.hide') }));
  return (
    <Box dir="column" shrink={0} gap={0}>
      {labelHidden ? null : <Text bold>{legend}</Text>}
      {!helpBelow && <Text colour="muted">{help}</Text>}
      {rows.map((r, i) => (
        // One line while the name, the value and Remove fit at their least; in a narrower row (a drawer resized toward
        // its 45 columns) Remove, then the value, take a line of their own. The order, and so the focus order, stays.
        <Box key={r.id} dir="row" wrap gap={1} align="start">
          {/* An unsized TextField is never drawn narrower than FIELD_MIN, so its box is not either: a smaller box (it was
              12) let the row hand the name less than it draws, and its last cell was lost (Create drawer at 80x24). The
              value's box is never narrower than its toggle and four cells of input, so in a tight row it is the masked
              input that gives way, cutting its own text with "…", never the toggle. Both start from 0 and share what
              is left 1:2, so typing a long value never moves the row's layout. */}
          <Box grow={1} basis={0} minWidth={FIELD_MIN}>
            <TextField inputRef={(el: { focus: () => void } | null) => { if (el) names.current.set(r.id, el); else names.current.delete(r.id); }} aria-label={labels.key(i + 1)} value={r.key} onChange={(v) => onEdit(r.id, { key: v })} placeholder={labels.keyHint} mono {...held} />
          </Box>
          <Text colour="faint" shrink={0}>=</Text>
          <Box grow={2} basis={0} minWidth={valueMin}>
            {valuesShown
              ? <TextField aria-label={labels.value(i + 1)} value={r.value} onChange={(v) => onEdit(r.id, { value: v })} placeholder={labels.valueHint} {...held} />
              : <SecretInput aria-label={labels.value(i + 1)} value={r.value} onChange={(v) => onEdit(r.id, { value: v })} placeholder={labels.valueHint} {...held} />}
          </Box>
          <IconButton icon="trash" size="sm" variant="ghost" label={labels.remove(i + 1)} isDisabled={locked} onPress={() => !locked && onRemove(r.id)} />
        </Box>
      ))}
      {helpBelow && <Text colour="muted">{help}</Text>}
      {error ? <Text colour="danger">✗ {error}</Text> : null}
      <Box dir="row">
        <Button size="sm" isDisabled={locked} onPress={() => { if (locked) return; addedTo.current = rows; onAdd(); }}>{labels.add}</Button>
      </Box>
    </Box>
  );
};
