// PickField in the terminal: the kit's field frame around any part of this folder. A part there is named by words, not by element
// ids, so the frame hands them over as PickerField does (pickers/PickerField.term.tsx). Help stands at the end of the label's line.
import { FieldFrame } from '../forms/termField';
import { PickerField } from '../pickers/PickerField';
import type * as Web from './PickField';

export type { PickFieldLook, PickWordsProps } from './PickField';

/** Terminal PickField — draw a part's label, help and error. */
export const PickField: typeof Web.PickField = ({ label, labelHidden, help, description, errorMessage, children }) => {
  const framed = !!help && !labelHidden;
  const field = (
    <PickerField label={label} showLabel={!labelHidden && !framed} description={description} errorMessage={errorMessage}>
      {children({ label, isInvalid: !!errorMessage })}
    </PickerField>
  );
  return framed ? <FieldFrame label={label} labelEnd={help}>{field}</FieldFrame> : field;
};
