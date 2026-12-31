// App marks, row menus and the shared browser and terminal launch picker.
import { hostEnv } from '@core';
import { ActionMenu, DataTable, Icon, useStrings, type DataTableProps, type MenuEntry } from '@kit';
import type { ReactNode } from 'react';
import strings from '../strings.en.json';
import { agentById } from '../agents';
import { appIcon } from '../categories';
import { AppLogo } from '../shelf/AppLogo';
import { markOf } from '../shelf/things';
import type { LauncherCards } from './AppLauncher';
import type { LaunchPick, PickHost } from './pick';
import l from './launch.module.css';

/** An app's one mark, the same in every list: an agent's logo, the icon that fits the app, or the icon of any program. */
export function AppMark({ name, id, agent }: { name: string; id?: string | undefined; agent?: string | undefined }) {
  return <Icon name={agentById(agent)?.mark ?? appIcon(id, name) ?? 'programs'} size="lg" tone="ink" />;
}

/** The mark on a host's tile: the app's own logo as on the shelf, else the same icon as above, else the one calm
 *  sign of the apps without a logo (the terminal has the host's letter). */
export function cardMark(cards: LauncherCards, name: string, id?: string, agent?: string): ReactNode {
  if (markOf(agent, id, name)) return <AppLogo names={[agent, id, name]} size={24} />;
  const icon = agentById(agent)?.mark ?? appIcon(id, name);
  if (icon) return cards.mark(icon);
  return hostEnv().browserPage === true ? <AppLogo names={[name]} size={24} /> : cards.letter(name);
}

/** The rail normally reveals its dots on hover. This picker keeps them visible alongside the
 *  state. The picker forwards the table’s menu keys to this trigger. */
export function LaunchEnd({ name, items, children }: { name: string; items: readonly MenuEntry[]; children: ReactNode }) {
  const t = useStrings(strings);
  if (hostEnv().browserPage !== true) return children;
  return (
    <span className={l.endCell}>
      {children}
      <span className={l.menu} data-launch-menu="">
        <ActionMenu label={t('act.menu', { name })} about={{ name, sign: 'apps' }} items={items} plain />
      </span>
    </span>
  );
}

type Props<T> = DataTableProps<T> & {
  pick: PickHost | undefined;
  choice: (row: T) => LaunchPick;
  confirm: (row: T, choice: LaunchPick) => void;
};

/** One active row across the drawer. The rail reserves the lead for the app's mark. The terminal keeps
 *  its native single-choice controls and keys. Both paths confirm through the same guarded launch. */
export function LaunchList<T>({ pick, choice, confirm, countLabel, ...table }: Props<T>) {
  const t = useStrings(strings);
  const appCount = countLabel ?? ((count: number) => t('count', { count }));
  if (!pick) return <DataTable {...table} countLabel={appCount} />;
  const rows = table.view?.rows ?? table.data ?? [];
  const choose = (row: T, open = false) => {
    const value = choice(row);
    pick.onPick(value);
    if (open && pick.canRun(value)) confirm(row, value);
  };
  if (hostEnv().browserPage !== true) {
    return (
      <DataTable {...table} countLabel={appCount} presentation="list" selectable="pickOne"
        selectedIds={new Set(pick.picked ? [pick.picked] : [])}
        onSelectionChange={(ids) => {
          const row = rows.find((r) => ids.has(choice(r).key));
          if (row) choose(row);
        }}
        onPickConfirm={(row) => choose(row, true)}
      />
    );
  }

  // DataTable handles focus movement and clicks; a click opens the row, once for a double click. Space only picks it.
  // Only a gesture on the row itself can confirm. Leave controls inside a row, group headings and events from portalled menus alone.
  // The web list renders these actions in LaunchEnd. Other hosts use the table's menu.
  const { actions: _actions, ...rail } = table;
  const rowFor = (target: Element) => {
    const key = target.closest<HTMLElement>('tr[data-row-id]')?.dataset.rowId;
    return key ? rows.find((r) => choice(r).key === key) : undefined;
  };
  return (
    <div
      onKeyDownCapture={(e) => {
        if (e.metaKey || e.ctrlKey || e.altKey || !(e.target instanceof Element) ||
          !e.currentTarget.contains(e.target) || !e.target.matches('tr[data-row-id]')) return;
        if (e.key === '.' || e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
          e.preventDefault();
          e.stopPropagation();
          e.target.querySelector<HTMLButtonElement>('[data-launch-menu] button')?.click();
          return;
        }
        if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'x') return;
        const row = rowFor(e.target);
        if (!row) return;
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) choose(row, e.key === 'Enter');
      }}
    >
      <DataTable {...rail} countLabel={appCount} className={l.choices} presentation="list" railLayout={{ standalone: true }}
        {...(pick.picked ? { activeId: pick.picked } : {})} onRowAction={(row) => choose(row, true)} />
    </div>
  );
}
