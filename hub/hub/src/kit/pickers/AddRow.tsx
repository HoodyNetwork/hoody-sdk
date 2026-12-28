// The last line of a list a person picks from: "New ...". It makes the thing that is not in the list yet, right there. The list
// closes, the real form opens over what the person was doing (Beside, overlays/Drawer.shared.ts), nothing typed is lost, and what
// was made comes back picked. A picker takes it as `add`; the words and the form belong to the page that owns the thing
// (pages/computers/links.ts useNewComputer), so every place that picks one offers the same form.
// The line is always there, also when the list is empty or a search finds nothing. It is no option: the arrows of a PickerPanel
// reach it after the last row, Tab reaches it in a Select.
import { Button as AriaButton } from 'react-aria-components';
import { useDisabledPressRef } from '../controls/disabledPress';
import { Icon } from '../icons';
import { afterFrames } from '../overlays/shared';
import s from './AddRow.module.css';

export interface PickerAdd {
  /** "New computer". */
  label: string;
  /** One quiet line under it, when making one costs money or waits for something. */
  note?: string;
  /** Opens the form. Called once the list is gone and the focus is back on the field, so closing the form returns there. */
  onPress: () => void;
}

/** Draws a picker's `add`; `close` closes the list. */
export function AddRow({ add, close, isDisabled }: { add: PickerAdd; close: () => void; isDisabled?: boolean }) {
  // A form's lock turns it off and on again in place.
  const pressRef = useDisabledPressRef<HTMLButtonElement>();
  return (
    <AriaButton ref={pressRef} className={s.row} data-add-row=""isDisabled={isDisabled} onPress={() => { close(); afterFrames(add.onPress); }}>
      <Icon name="plus" size="sm" />
      <span className={s.words}>
        <span className={s.name}>{add.label}</span>
        {add.note ? <>{' '}<span className={s.note}>{add.note}</span></> : null}
      </span>
    </AriaButton>
  );
}
