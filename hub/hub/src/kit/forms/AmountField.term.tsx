// AmountField in the terminal: the kit TextField with the sign before the typed amount and the code after it, its help
// or its error on the line under it, then the quick picks as a row of buttons in a group named by `picksLabel`. The pick
// the amount matches is pressed and drawn with the Button's "✓ " mark, so it reads without colour.
import type * as Web from './AmountField';
import { Box } from '@term/prim';
import { Button } from '../controls/Button';
import { isPickedAmount } from './AmountField.pure';
import { TextField } from './fields';
import { useFieldLock } from './lock';

export type { AmountFieldProps, AmountPick } from './AmountField';

/** Terminal AmountField — edit a decimal amount as text and highlight a matching preset. */
export const AmountField: typeof Web.AmountField = ({ label, value, onChange, sign, code, picks, picksLabel, onPick, description, errorMessage, placeholder = '0.00', isDisabled, autoFocus, inputRef }) => {
  const disabled = useFieldLock(isDisabled);
  const press = onPick ?? onChange;
  return (
    <Box dir="column" gap={1} shrink={0}>
      <TextField
        label={label}
        value={value}
        onChange={onChange}
        prefix={sign}
        suffix={code}
        description={errorMessage ? undefined : description}
        errorMessage={errorMessage}
        placeholder={placeholder}
        isDisabled={disabled}
        inputRef={inputRef}
        {...{ autoFocus }}
      />
      {picks && picks.length > 0 && (
        <Box dir="row" gap={1} wrap shrink={0} sem={{ role: 'group', name: picksLabel }}>
          {picks.map((p) => (
            <Button key={`${p.value} ${p.label}`} variant="secondary" size="sm" chip={false} literal pressed={isPickedAmount(value, p.value)} isDisabled={disabled} onPress={() => press(p.value)}>
              {p.label}
            </Button>
          ))}
        </Box>
      )}
    </Box>
  );
};
