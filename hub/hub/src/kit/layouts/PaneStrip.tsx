// A folded list as its rows' pictures (ListDetailPage listStrip): the list's own order, a line between its groups. What needs
// the person and what works differ by shape, not by colour alone, and the name with the state is said on hover and focus.
import type { ReactNode } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { useDisabledPressRef } from '../controls/disabledPress';
import { Tooltip } from '../overlays/Popover';
import s from './PaneStrip.module.css';

export interface PaneStripRow {
  key: string;
  name: string;
  /** Its state in words. */
  state: string;
  /** Its picture. */
  mark: ReactNode;
  /** Drawn on the picture: it needs the person, or it works. */
  sign?: 'needs' | 'works';
  /** Cannot be opened. It keeps the keyboard and its hint, so its name and state can still be read. */
  off?: boolean;
}

export interface PaneStripProps {
  /** The rows by group; an empty group draws nothing. */
  groups: readonly (readonly PaneStripRow[])[];
  /** The open row's key. */
  selected: string | undefined;
  /** Opens a row. */
  onPick: (key: string) => void;
}

/** The pictures of a folded list, one press each. */
export function PaneStrip({ groups, selected, onPick }: PaneStripProps) {
  // One ref for every row: it holds nothing itself, each button gets its own guard and its own undo.
  const guarded = useDisabledPressRef<HTMLButtonElement>();
  return (
    <>
      {groups.filter((g) => g.length > 0).map((rows, i) => (
        <ul key={i} className={s.group}>
          {rows.map((r) => ({ ...r, says: `${r.name}, ${r.state}` })).map((r) => (
            <li key={r.key}>
              <Tooltip content={r.says} placement="end">
                <AriaButton
                  ref={guarded}
                  className={s.row}
                  aria-label={r.says}
                  aria-current={r.key === selected ? 'true' : undefined}
                  aria-disabled={r.off || undefined}
                  onPress={r.off ? undefined : () => onPick(r.key)}
                >
                  {r.mark}
                  {r.sign === 'needs' && <span className={s.needs} aria-hidden="true" />}
                  {r.sign === 'works' && <span className={s.works} aria-hidden="true"><i /><i /><i /></span>}
                </AriaButton>
              </Tooltip>
            </li>
          ))}
        </ul>
      ))}
    </>
  );
}
