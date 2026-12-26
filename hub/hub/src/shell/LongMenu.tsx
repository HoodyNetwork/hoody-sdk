// LongMenu and MenuRow: the command search's React Aria Menu of about a hundred rows, in which one step of the mouse or of an
// arrow key draws only the two rows it changes.
//
// React Aria makes a new menu state each time the active row moves, and each of its own MenuItems reads that state from a
// context, so one step draws every row of the menu again. In an Autocomplete it does so twice: once for the active row, and
// once more when the field is told that row's id. Here the second time never reaches the menu (LongMenu), and the first draws
// a row only while it is the active one, when it becomes it or stops being it, and when the list itself changed (MenuRow).
// How a row behaves (hover makes it active, press, Enter, touch, what a screen reader hears) is React Aria's own useMenuItem,
// as in its MenuItem.
//
// Use the two together. The rows are plain ones: no submenu, no link, no choice (selectionMode), no filter of an Autocomplete.
import { type ContextType, type ForwardedRef, type ReactNode, type RefAttributes, memo, useCallback, useContext, useLayoutEffect, useRef, useState } from 'react';
import { mergeProps, useHover, useMenuItem } from 'react-aria';
import { type Key, Menu, type MenuProps, MenuStateContext, SelectableCollectionContext, createLeafComponent } from 'react-aria-components';
import type { Node } from 'react-stately';

type FromField = ContextType<typeof SelectableCollectionContext>;

/** Whether two answers of an Autocomplete to its list say the same, field by field. */
function saysSame(was: FromField, is: FromField): boolean {
  if (was === is) return true;
  if (!was || !is) return false;
  const a = Object.entries(was);
  return a.length === Object.keys(is).length && a.every(([k, v]) => Object.is(v, (is as Record<string, unknown>)[k]));
}

/** Hands the menu the object it already has from its Autocomplete while nothing in it changed: the Autocomplete makes a new
 *  one with the same things in it each time its field is told the active row. */
function Steady({ children }: { children: ReactNode }) {
  const now = useContext(SelectableCollectionContext);
  const [kept, keep] = useState(now);
  const value = saysSame(kept, now) ? kept : now;
  if (value !== kept) keep(value);
  return <SelectableCollectionContext.Provider value={value}>{children}</SelectableCollectionContext.Provider>;
}

export type LongMenuProps = Omit<MenuProps<object>, 'onAction' | 'selectionMode'> & RefAttributes<HTMLDivElement> & {
  /** A row was pressed, or Enter ran it. */
  onAction: (key: Key) => void;
};

/** React Aria's Menu for many MenuRows. */
export function LongMenu({ onAction, ...menu }: LongMenuProps) {
  // A row that was not drawn again still has the function it was drawn with: one function for good, which does what the menu
  // was last told to do.
  const last = useRef(onAction);
  useLayoutEffect(() => { last.current = onAction; });
  const run = useCallback((key: Key) => last.current(key), []);
  return <Steady><Menu {...menu} onAction={run} /></Steady>;
}

export interface MenuRowProps {
  /** The row's key, given to the menu's `onAction`. */
  id: string;
  /** What typing in the menu finds the row by. */
  textValue: string;
  className?: string;
  children: ReactNode;
}

type MenuState = NonNullable<ContextType<typeof MenuStateContext>>;

/** The row as the list gives it back: its id is the key of the list's entry, no longer one of the row's props. */
type ListedRow = Pick<MenuRowProps, 'className' | 'children'>;

interface DrawnProps {
  id: Key;
  row: ListedRow;
  state: MenuState;
  active: boolean;
}

/** Nothing to draw: the row is not the active one before or after the step, and the list is the same. */
const same = (was: DrawnProps, is: DrawnProps): boolean => !was.active && !is.active && was.row === is.row && was.state.collection === is.state.collection;

const Drawn = memo(function Drawn({ id, row, state }: DrawnProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { menuItemProps, isFocused, isFocusVisible, isPressed, isDisabled } = useMenuItem({ key: id }, state, ref);
  const { hoverProps, isHovered } = useHover({ isDisabled });
  return (
    <div
      {...mergeProps(menuItemProps, hoverProps)}
      ref={ref}
      className={row.className}
      data-rac=""
      data-disabled={isDisabled || undefined}
      data-hovered={isHovered || undefined}
      data-focused={isFocused || undefined}
      data-focus-visible={isFocusVisible || undefined}
      data-pressed={isPressed || undefined}
    >
      {row.children}
    </div>
  );
}, same);

/** A row of a LongMenu, in place of React Aria's MenuItem. */
export const MenuRow: (props: MenuRowProps & RefAttributes<HTMLDivElement>) => ReactNode = createLeafComponent('item', function MenuRow(row: MenuRowProps, _ref: ForwardedRef<HTMLDivElement>, { key }: Node<unknown>) {
  const state = useContext(MenuStateContext);
  // The focus is read as it is now, not as it was when the state was made (React Stately keeps it in a ref).
  return state && <Drawn id={key} row={row} state={state} active={state.selectionManager.focusedKey === key} />;
});
