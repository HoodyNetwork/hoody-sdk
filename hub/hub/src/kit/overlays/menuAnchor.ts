// An open menu without a trigger of its own (ActionMenu with `anchor`) and the element it stands at: a window opened from such a
// menu gives focus back there. The menu's own hidden button can't take it.
import type { RefObject } from 'react';

export const menuAnchors = new WeakMap<Element, RefObject<Element | null>>();
