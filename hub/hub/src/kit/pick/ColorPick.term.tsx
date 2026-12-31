// ColorPick in the terminal: the kit's colour field, its label left out as the web's field leaves it to the caller. A code still being typed
// is never handed on.
import { useState } from 'react';
import { ColorPicker } from '../forms/ColorPicker';
import { normalizeHexColor } from '../forms/hexColor';
import type * as Web from './ColorPick';

export type { ColorPickProps } from './ColorPick';

/** Terminal ColorPick — a ready colour, or a typed code. */
export const ColorPick: typeof Web.ColorPick = ({ label, value, onChange, presets, accepts, canClear, isDisabled }) => {
  const [text, setText] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setText(value); }
  const type = (next: string) => {
    setText(next);
    const reads = next === '' ? (canClear ? '' : null) : normalizeHexColor(next) ?? (accepts?.(next.trim()) ? next.trim() : null);
    if (reads !== null && reads !== value) { setSeen(reads); onChange(reads); }
  };
  return <ColorPicker label={label} labelHidden value={text} onChange={type} isDisabled={!!isDisabled} {...(presets ? { presets } : {})} {...(accepts ? { accepts } : {})} />;
};
