// Realm colour swatches: one row of palette chips, each pairing its colour square with its name so the choice reads in
// mono and on the terminal as well as on the web. Uses kit Fieldset, Row, Button (pressed) and ComputerMark.
import { Button, ComputerMark, Fieldset, Row, useDocumentTheme } from '@kit';
import { REALM_PALETTE, type RealmColor } from '@core';
import { hexOf } from './realmHex';

export interface ColourPickerProps {
  /** Fieldset legend ("Colour"). */
  label: string;
  /** Short help line under the swatches. */
  description?: string;
  /** Currently picked realm colour. */
  value: RealmColor;
  /** Called when a colour swatch is pressed. */
  onChange: (value: RealmColor) => void;
  /** Resolves a realm colour key to its translated name. */
  labelOf: (color: RealmColor) => string;
}

/** Pick one of the seven realm palette colours from a wrapping row of pressed-state swatch chips. */
export function ColourPicker({ label, description, value, onChange, labelOf }: ColourPickerProps) {
  // Read again when the theme changes: its tokens are the swatches' colours.
  useDocumentTheme();
  return (
    <Fieldset label={label} {...(description ? { description } : {})}>
      <Row gap={2} wrap>
        {REALM_PALETTE.map((c) => (
          <Button key={c} literal size="sm" chip={false} pressed={c === value} onPress={() => onChange(c)}>
            <ComputerMark color={hexOf(c)} />{' '}
            {labelOf(c)}
          </Button>
        ))}
      </Row>
    </Fieldset>
  );
}
