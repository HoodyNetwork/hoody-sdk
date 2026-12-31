// What can be made in each area: the rows of its "New" in the menu (AreasNew.tsx) and on its page (NewMenu.tsx), the most used first. A row
// stands only where its page is served, and leads to the page's own window for it.
import type { MenuList, PixelSignName } from '@kit';
import { useStrings } from '@kit/strings';
import { useShellData } from './context';
import { usePageLink } from './pageLinks';
import { useGetComputerLink } from './Switchers';
import own from './areas.strings.en.json';

export interface NewItem { id: string; label: string; /** The word on its button, a part of the label, where "New" does not say it. */ short?: string; current?: boolean; says?: string; href: string; /** The one yellow button of the page. */ main?: boolean; /** In the menu: the thing's own sign, large. */ sign?: PixelSignName; /** In the menu: the title of the group it stands in. */ group?: string }

/** The entries under their titles, in the order given; a single group needs no title. `follow`: told where one leads. */
export function grouped(items: readonly NewItem[], follow: (href: string) => void): MenuList {
  const entry = (i: NewItem) => ({ id: i.id, label: i.label, ...(i.sign ? { sign: i.sign } : {}), ...(i.says ? { description: i.says } : {}), href: i.href, onAction: () => follow(i.href) });
  const titles = [...new Set(items.map((i) => i.group ?? ''))];
  if (titles.length < 2) return items.map(entry);
  return titles.map((title) => ({ id: 'group-' + title, ...(title ? { label: title } : {}), items: items.filter((i) => (i.group ?? '') === title).map(entry) }));
}

type Made = 'chat' | 'bot' | 'role' | 'workflow' | 'schedule' | 'feed' | 'computer' | 'vm' | 'program' | 'storage' | 'server' | 'address' | 'device' | 'key' | 'password' | 'ticket';
export function useMake(area: 'work' | 'computers' | 'web' | 'account', server?: string): NewItem[] {
  const a = useStrings(own);
  const get = useGetComputerLink();
  // What runs on a computer needs one.
  const any = useShellData().computers.length > 0;
  const page = {
    vms: usePageLink('vms'), programs: usePageLink('programs'), files: usePageLink('files'), ai: usePageLink('ai'),
    schedules: usePageLink('schedules'), feed: usePageLink('feed'), domains: usePageLink('domains'), tunnels: usePageLink('tunnels'),
    keys: usePageLink('keys'), vault: usePageLink('vault'), support: usePageLink('support'), bots: usePageLink('bots'),
  };
  const row = (id: Made, sign: PixelSignName, href: string | false | null | undefined): NewItem[] =>
    href ? [{ id, label: a(`make.${id}`), says: a(`make.${id}.says`), sign, href }] : [];
  const at = (id: keyof typeof page, tail: string) => page[id] && page[id].href + tail;
  // Behind "New" on the overview of AI & Bots (NewMenu.tsx). The menu's own "New" opens the page that has the chat and the Bot side by
  // side, with the others under "Make something else".
  if (area === 'work') return [
    ...row('chat', 'chat', at('ai', '/new')),
    ...row('bot', 'bot', page.bots && (page.ai ? at('ai', '/new?make=bot') : at('bots', '?drawer=new'))),
    ...row('workflow', 'steps', at('ai', '/auto/workflows?win=new-workflow')),
    ...row('schedule', 'schedule', at('schedules', '?edit=new')),
    ...row('feed', 'feed', at('feed', '?begin=1')),
    ...row('role', 'ai', at('ai', '/agents?new=1')),
  ];
  if (area === 'computers') return [
    ...row('computer', 'computer', get?.href),
    ...row('vm', 'vm', any && at('vms', '?new=1')),
    ...row('program', 'program', any && at('programs', '?new=1')),
    ...row('storage', 'disk', any && at('files', '?place=add')),
    ...row('server', 'server', server),
  ];
  if (area === 'web') return [
    ...row('address', 'web', at('domains', '?add=1')),
    ...row('device', 'tunnel', at('tunnels', '?setup=new')),
  ];
  return [
    ...row('key', 'key', at('keys', '?new=1')),
    ...row('password', 'lock', at('vault', '?edit=new')),
    ...row('ticket', 'headset', at('support', '?new=1')),
  ];
}
