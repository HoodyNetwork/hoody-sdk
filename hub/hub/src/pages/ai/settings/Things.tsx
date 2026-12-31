// A few connected things, large: a GitHub account, a tool server, an account of a model provider. Its mark, its name, in words what it is
// allowed or how it is used, at one straight right edge its state and the one thing to do with it, the rest in "...". A press on the row
// opens it. Draws only: every value and action is the caller's, the same entries its table takes (a longer list stays a table).
import { ActionMenu, Button, type RowAction, type RowActionEntry } from '@kit';
import { PressWords } from '@kit/controls/PressWords';
import type { ReactNode } from 'react';
import s from './Things.module.css';

/** Up to here the things stand large; more of them are compared in a table. */
export const FEW = 5;

export interface ThingProps {
  mark: ReactNode;
  name: ReactNode;
  /** The name as text, for the menu and a screen reader. */
  text: string;
  /** In words: what agents may do with it. */
  says?: ReactNode;
  /** Quieter, under it: where it runs, where it sends. */
  where?: ReactNode;
  state?: ReactNode;
  /** The control at the right edge (a switch), in place of the entry of that id in the menu. */
  control?: { node: ReactNode; ids: readonly string[] };
  actions?: readonly RowActionEntry[];
  /** The entry a press on the row runs; it is not listed again unless it is off. */
  opens?: string;
}

const isAction = (e: RowActionEntry): e is RowAction => e !== '-';

export function Things({ label, children }: { label: string; children: ReactNode }) {
  return <ul className={s.things} aria-label={label}>{children}</ul>;
}

export function Thing({ mark, name, text, says, where, state, control, actions = [], opens }: ThingProps) {
  const entries = actions.filter(isAction);
  const open = entries.find((a) => a.id === opens && !a.isDisabled);
  const inline = entries.filter((a) => a.inline);
  const menu = entries.filter((a) => a !== open && !a.inline && !control?.ids.includes(a.id));
  return (
    <li className={s.thing} data-opens={open ? '' : undefined}>
      <span className={s.mark} aria-hidden="true">{mark}</span>
      <div className={s.words}>
        {open ? <PressWords className={s.open} label={`${text}, ${open.label}`} onPress={() => open.onAction()}>{name}</PressWords> : <span className={s.name}>{name}</span>}
        {says && <span className={s.says}>{says}</span>}
        {where && <span className={s.where}>{where}</span>}
      </div>
      <div className={s.end}>
        {state && <span className={s.state}>{state}</span>}
        {inline.map((a) => (
          <Button key={a.id} variant="secondary" chip={false} isDisabled={a.isDisabled} {...(a.disabledReason ? { disabledReason: a.disabledReason } : {})} onPress={() => a.onAction()}>{a.label}</Button>
        ))}
        {control?.node}
        {menu.length > 0 && <span data-row-menu=""><ActionMenu items={menu} title={text} titleIsData /></span>}
      </div>
    </li>
  );
}

/** A thing without a mark of its own: its first letter. */
export const Letter = ({ of }: { of: string }) => <span className={s.letter}>{[...of.trim()][0]?.toUpperCase() ?? ''}</span>;
