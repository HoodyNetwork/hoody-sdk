// The list's name cell, called from view.tsx column cells. The terminal draws it with NameCell.term.tsx.
import { RowNote } from '@kit';
import type { ReactNode } from 'react';
import s from './NameCell.module.css';

export interface NameCellProps {
  /** The row needs attention (used by the terminal's mark gutter; on web the State column carries the one signal). */
  attention: boolean;
  /** The mark's spoken label. */
  attentionLabel: string;
  name: string;
  scope?: string;
  startup?: string;
  /** A secondary label after the name. */
  after?: ReactNode;
}

/** Renders the program name and optional startup meta without letter tiles or duplicate problem icons. */
export function nameCell({ name, startup, after }: NameCellProps): ReactNode {
  return (
    <span className={s.identity}>
      <span className={s.words}>
        <bdi><strong>{name}</strong></bdi>
        {startup && <RowNote>{startup}</RowNote>}
      </span>
      {after}
    </span>
  );
}
