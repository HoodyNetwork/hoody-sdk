// A long form in a window as two columns, so that it is seen whole: what one chooses at the start, what follows from it at the end.
// The window that holds this is wider by itself (Dialog.module.css and Drawer.module.css, [data-window-broad]). Where there is no
// room for two columns, and on a phone, they stand one under the other in the same order, which is also the order of the Tab key.
import type { ReactNode } from 'react';
import s from './WindowColumns.module.css';

export interface WindowColumnsProps {
  /** Two WindowColumn. */
  children: ReactNode;
  /** The first column shows a list now and takes the whole width. The columns stay where they are, so a field in them keeps its focus. */
  whole?: boolean;
}

export function WindowColumns({ children, whole = false }: WindowColumnsProps) {
  return <div className={s.columns} data-window-broad="" data-whole={whole ? '' : undefined}>{children}</div>;
}

export function WindowColumn({ children }: { children?: ReactNode }) {
  return <div className={s.column} data-window-column="">{children}</div>;
}
