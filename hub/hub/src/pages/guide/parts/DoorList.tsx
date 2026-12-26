// The ways to connect as a list of toggles beside their panel, each with its icon, in the look of the Guide's own index
// (the kit's section menu). The keys are the kit SideTabs' keys: the arrows, Home and End pick a way and focus it;
// left and right follow the text direction. The terminal draws SideTabs itself (DoorList.term.tsx).
import { SectionMenuItem, SectionMenuList, hubDir, type IconName } from '@kit';
import { useRef, type KeyboardEvent } from 'react';
import type { DoorId } from '../logic';

export interface DoorListItem {
  id: DoorId;
  label: string;
  icon: IconName;
}

export interface DoorListProps {
  items: readonly DoorListItem[];
  value: DoorId;
  onChange: (id: DoorId) => void;
  /** The group's accessible name. */
  label: string;
}

export function DoorList({ items, value, onChange, label }: DoorListProps) {
  const list = useRef<HTMLDivElement>(null);

  const onKeyDown = (e: KeyboardEvent) => {
    const rtl = hubDir() === 'rtl';
    const at = items.findIndex((it) => it.id === value);
    let next: number;
    if (e.key === 'ArrowDown' || e.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) next = Math.min(at + 1, items.length - 1);
    else if (e.key === 'ArrowUp' || e.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) next = Math.max(at - 1, 0);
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
    <SectionMenuList ref={list} role="group" aria-label={label}>
      {items.map((it) => (
        <SectionMenuItem
          key={it.id}
          icon={it.icon}
          current={it.id === value}
          chevron={false}
          aria-pressed={it.id === value}
          data-side-tab={it.id}
          onKeyDown={onKeyDown}
          onClick={() => onChange(it.id)}
        >
          {it.label}
        </SectionMenuItem>
      ))}
    </SectionMenuList>
  );
}
