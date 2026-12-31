// The scripts for the left menu: names, states and links. Loaded, and read, only while the Scripts page is open, from the
// list the page itself reads. Null: the list did not come (yet).
import { EXEC_DEFAULT } from '@core';
import { hubLocale, useSearchParam } from '@kit';
import { useExec, useOverview } from './data';
import { useScriptEntries, useScriptVerb } from './entries';
import { links } from './links';
import { itemAfterRename } from './logic';

const STATE = { failing: 'failed', working: 'running', off: 'stopped' } as const;

export function useMenuRows() {
  const { exec } = useExec();
  const { items, data } = useOverview(exec);
  const [sel] = useSearchParam('sel');
  const entries = useScriptEntries();
  const onAction = useScriptVerb(exec);
  if (!items) return null;
  const open = items.find((i) => i.id === sel) ?? itemAfterRename(items, sel);
  const names = new Map<string, number>();
  for (const i of items) names.set(i.name, (names.get(i.name) ?? 0) + 1);
  return [...items]
    // Failing first, then by name, as the page's table has them.
    .sort((x, y) => Number(y.status === 'failing') - Number(x.status === 'failing') || x.name.localeCompare(y.name, hubLocale()))
    .map((i) => ({
      key: i.id,
      // Two scripts of one name are told apart by their computer.
      name: (names.get(i.name) ?? 0) > 1 ? `${i.name} · ${i.compName}` : i.name,
      href: `${links.item(i.id)}${exec === EXEC_DEFAULT ? '' : `&exec=${exec}`}`,
      current: i === open,
      ...(i.status ? { state: STATE[i.status] } : {}),
      tip: i.compName,
      // The row opens it already.
      menu: entries(i, { computers: data?.computers ?? [], onAction }).filter((x) => x === '-' || x.id !== 'open'),
    }));
}
