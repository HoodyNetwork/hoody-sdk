// "New" as the main button of a page: the list of what can be made in its area, the one the menu's "New" is made of (AreasMake.ts), so a
// page never keeps a second one.
import { hostEnv } from '@core';
import { ActionMenu, Button, useGo } from '@kit';
import { useStrings } from '@kit/strings';
import { grouped, useMake } from './AreasMake';
import own from './areas.strings.en.json';

/** Nothing where none of it can be made here. `quiet`: the page's one yellow button is another one (the next first step). */
export function NewMenu({ area, quiet = false }: { area: Parameters<typeof useMake>[0]; quiet?: boolean }) {
  const a = useStrings(own);
  const go = useGo();
  const items = useMake(area);
  if (items.length === 0) return null;
  // In a browser an entry is a link and leads there by itself; the terminal's menu only tells what was chosen.
  const follow = (href: string) => { if (hostEnv().browserPage !== true) go(href); };
  return <ActionMenu label={a('newMachine')} placement="bottom end" items={grouped(items, follow)} trigger={<Button variant={quiet ? 'secondary' : 'primary'} iconEnd="plus" chip={false}>{a('newMachine')}</Button>} />;
}
