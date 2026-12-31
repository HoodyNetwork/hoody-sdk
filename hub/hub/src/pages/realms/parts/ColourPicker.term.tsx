// Realm colour swatches in the terminal: the same row of pressed-state chips as the web, each with a mark in the shell's
// realm hex (the colour the realm switcher draws) beside the colour's name.
import { Button, ComputerMark, Fieldset, Row } from '@kit';
import { REALM_PALETTE } from '@core';
import { REALM_HEX } from '@term/prim';
import type * as Web from './ColourPicker';

export type { ColourPickerProps } from './ColourPicker';

export const ColourPicker: typeof Web.ColourPicker = ({ label, description, value, onChange, labelOf }) => (
  <Fieldset label={label} {...(description ? { description } : {})}>
    <Row gap={2} wrap>
      {REALM_PALETTE.map((c) => (
        <Button key={c} literal size="sm" chip={false} pressed={c === value} onPress={() => onChange(c)}>
          <ComputerMark color={REALM_HEX[c]} plain />{' '}
          {labelOf(c)}
        </Button>
      ))}
    </Row>
  </Fieldset>
);
