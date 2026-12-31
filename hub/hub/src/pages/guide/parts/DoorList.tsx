// The ways to connect as a list of toggles beside their panel, each with its icon, in the look of the Guide's own index
// (the kit's section menu). The keys are the kit SideTabs' keys: the arrows, Home and End pick a way and focus it;
// left and right follow the text direction. The terminal draws SideTabs itself (DoorList.term.tsx).
import { SectionMenuItem, SectionMenuList, hubDir, type IconName, type PixelSignName } from '@kit';
import { useRef, type KeyboardEvent } from 'react';
import { ToolSign } from '@kit/look/ToolSign';
import type { ToolKey } from '@kit/look/toolSigns';
import type { DoorId } from '../logic';

/** The ways to connect are tools in their colours, as in the bar's Connect window; a Bot's doors keep the signs of the Hub. */
const TOOL: Partial<Record<DoorId, ToolKey>> = { ai: 'chat', coding: 'coding', cli: 'cli', sdk: 'sdk', http: 'http', ssh: 'ssh', browser: 'browser' };
const SIGN: Partial<Record<DoorId, PixelSignName>> = { boturl: 'bot', models: 'ai', mcp: 'plug', chat: 'chat' };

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
      {items.map((it) => {
        const tool = TOOL[it.id], sign = SIGN[it.id];
        return <SectionMenuItem
          key={it.id}
          {...(tool ? { figure: <ToolSign tool={tool} size="list" /> } : sign ? { pixel: sign } : {})}
          current={it.id === value}
          chevron={false}
          aria-pressed={it.id === value}
          data-side-tab={it.id}
          onKeyDown={onKeyDown}
          onClick={() => onChange(it.id)}
        >
          {it.label}
        </SectionMenuItem>;
      })}
    </SectionMenuList>
  );
}
