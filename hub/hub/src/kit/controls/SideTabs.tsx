// SideTabs is a vertical list of choices next to a shared panel. A start bar marks the active choice.
// Use Tabs for a horizontal strip or SegmentedControl for a choice with no panel.
// Each row is a toggle. Arrow keys, Home and End select and focus a row. Horizontal keys follow text direction.
import { useRef } from 'react';
import { Button as AriaButton, type ButtonProps as AriaButtonProps } from 'react-aria-components';
import { Icon, type IconName } from '../icons';
import { cx } from './Button';
import { passKeys } from './Button.pure';
import s from './SideTabs.module.css';

export interface SideTabItem<K extends string = string> {
  id: K;
  /** A resolved string. */
  label: string;
  /** A sign before the words (decoration: the words name the row). All rows of a list have one, or none has. */
  icon?: IconName;
}

export interface SideTabsProps<K extends string = string> {
  /** Entries in display order. */
  items: readonly SideTabItem<K>[];
  /** Current controlled value. */
  value: K;
  /** Receive the next value after a user edit. */
  onChange: (id: K) => void;
  /** The group's accessible name (a resolved string). */
  label: string;
  /** Extra class for the component root. */
  className?: string;
}

/** Present tab navigation beside the active panel. */
export function SideTabs<K extends string>({ items, value, onChange, label, className }: SideTabsProps<K>) {
  const list = useRef<HTMLDivElement>(null);

  const onKeyDown: NonNullable<AriaButtonProps['onKeyDown']> = (e) => {
    const rtl = list.current ? getComputedStyle(list.current).direction === 'rtl' : false;
    const back = e.key === 'ArrowUp' || e.key === (rtl ? 'ArrowRight' : 'ArrowLeft');
    const forward = e.key === 'ArrowDown' || e.key === (rtl ? 'ArrowLeft' : 'ArrowRight');
    const i = items.findIndex((it) => it.id === value);
    let next: number;
    if (forward) next = Math.min(i + 1, items.length - 1);
    else if (back) next = Math.max(i - 1, 0);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    else return;
    e.preventDefault();
    const target = items[next];
    if (!target) return;
    if (target.id !== value) onChange(target.id);
    list.current?.querySelectorAll<HTMLElement>('[data-side-tab]')[next]?.focus();
  };

  return (
    <div className={cx(s.rail, className)} role="group" aria-label={label} ref={list}>
      {items.map((it) => (
        <AriaButton
          key={it.id}
          className={s.row}
          data-side-tab={it.id}
          aria-pressed={it.id === value}
          data-picked={it.id === value ? '' : undefined}
          onKeyDown={passKeys(onKeyDown)}
          onPress={() => onChange(it.id)}
        >
          {it.icon && <Icon name={it.icon} />}
          {it.label}
        </AriaButton>
      ))}
    </div>
  );
}
