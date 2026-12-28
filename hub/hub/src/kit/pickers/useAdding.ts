// "Whoever picks from a list can also add to it", as one hook. A page that owns a kind of thing (a computer, a project, a
// mailbox) builds its own hook on this one and exports it from its links.ts, so every place that picks one offers the same form:
//   const adding = useNewComputer(setComputer);
//   <><Drawer ...><ComputerPicker ... add={adding.add} /></Drawer><Beside panel={adding.panel} /></>
// `add` is the picker's last line (AddRow); it is absent for a login that may not make one. `panel` is the real form, over what
// the person was doing: put it in a Beside next to the Drawer that holds the picker, never inside its Form. What was made comes back
// through the page's own `onMade` with its id. The picker shows it as soon as its list has it.
import { createElement, useCallback, useMemo, useState, type ReactNode } from 'react';
import { Beside } from '../overlays/Drawer.shared';
import type { PickerAdd } from './AddRow';

export interface Adding {
  /** For the picker's `add`; undefined: this login cannot make one, so nothing is offered. */
  add: PickerAdd | undefined;
  /** The form while it is open, null otherwise. */
  panel: ReactNode;
}

export interface AddingSpec {
  /** "New computer". */
  label: string;
  /** One quiet line under it, when making one costs money or waits for something. */
  note?: string | undefined;
  can?: boolean;
  /** Draws the real form, open; `close` closes it. */
  form: (close: () => void) => ReactNode;
}

export function useAdding({ label, note, can = true, form }: AddingSpec): Adding {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const add = useMemo<PickerAdd | undefined>(() => (can ? { label, ...(note ? { note } : {}), onPress: () => setOpen(true) } : undefined), [can, label, note]);
  return { add, panel: open && can ? createElement(Beside, null, form(close)) : null };
}
