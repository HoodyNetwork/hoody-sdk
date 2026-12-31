// A realm's colour in the terminal: its square in the shell's realm hex, and the same row of colours to pick from, each with its
// name beside the square, so that a terminal without colours still says which is which.
import { Button, ComputerMark, Fieldset, Row } from '@kit';
import { REALM_PALETTE } from '@core';
import { REALM_HEX } from '@term/prim';
import type * as Web from './ColourSquares';

/** The web paints a card's edge with it; a card in the terminal has no coloured edge. */
export const realmStyle: typeof Web.realmStyle = () => undefined;

export const RealmSquare: typeof Web.RealmSquare = ({ tint }) => (tint ? <ComputerMark color={REALM_HEX[tint]} plain /> : <></>);

export const ColourSquares: typeof Web.ColourSquares = ({ label, value, onChange, labelOf, isDisabled = false }) => (
  <Fieldset label={label}>
    <Row gap={2} wrap>
      {REALM_PALETTE.map((c) => (
        <Button key={c} literal size="sm" chip={false} pressed={c === value} isDisabled={isDisabled} onPress={() => onChange(c)}>
          <ComputerMark color={REALM_HEX[c]} plain />{' '}
          {labelOf(c)}
        </Button>
      ))}
    </Row>
  </Fieldset>
);
