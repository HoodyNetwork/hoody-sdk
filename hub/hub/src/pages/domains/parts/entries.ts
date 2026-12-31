// What one can do with a web address: the "..." of its row on the page and in the left menu.
import { aliasAtPort } from '@core';
import { openOutside, useGo, useStrings, type RowActionEntry } from '@kit';
import { links as computerLinks } from '../../computers/links';
import { useLogsEntry } from '../../logs/links';
import addressStrings from '../addresses/strings.en.json';
import strings from '../strings.en.json';
import { shortWindow, type Held } from './answers';

export function useAddressEntries(): (r: Held) => RowActionEntry[] {
  const t = useStrings(strings);
  const a = useStrings(addressStrings);
  const go = useGo();
  const logs = useLogsEntry();
  return (r) => {
    const open: RowActionEntry = { id: 'open', label: t('row.open', { name: r.name }), rowOpen: true, onAction: () => go(r.href) };
    const copy: RowActionEntry[] = r.url ? [{ id: 'copy', label: a('act.copy', { host: r.name }), icon: 'copy', hover: true, copy: r.url, onAction: () => undefined }] : [];
    const url = r.url;
    const visit: RowActionEntry[] = url && (r.answer === 'on' || r.answer === 'unsure') ? [{ id: 'visit', label: t('adr.visit', { name: r.name }), icon: 'external', hover: true, onAction: () => { openOutside(url); } }] : [];
    const { short } = r;
    const sel = r.behind?.sel;
    // The list has a column for it only where there is room.
    const who: RowActionEntry[] = sel ? [{ id: 'who', label: t('adr.who'), icon: 'lock', onAction: () => go(computerLinks.permissions(sel)) }] : [];
    // Every call to it stands in the log of the computer it runs on, found by the host the visitor used.
    const port = r.a && r.a.target.protocol !== 'exec' ? r.a.target.port : short && aliasAtPort(short) ? short.port : r.d?.point?.port ?? undefined;
    const log = logs(sel && url ? { computer: sel, host: new URL(url).host, from: r.href, ...(port === undefined ? {} : { behind: port }) } : null);
    if (short) {
      const to =(what: 'edit' | 'domain' | 'remove') => () => go(sel ? shortWindow(sel, what, short.id) : r.href);
      return [
        open, ...visit, ...copy, ...log, ...who,
        ...(sel ? [
          { id: 'domain', label: t('adr.short.domain'), icon: 'globe' as const, onAction: to('domain') },
          { id: 'edit', label: t('adr.short.edit', { name: short.name }), icon: 'pen' as const, onAction: to('edit') },
          '-' as const,
          { id: 'remove', label: t('adr.short.remove', { name: short.name }), icon: 'trash' as const, tone: 'danger' as const, opens: true, onAction: to('remove') },
        ] : []),
      ];
    }
    if (!r.d) return [open, ...visit, ...copy, ...log, ...who, { id: 'change', label: a('act.changeName', { host: r.name }), icon: 'pen', onAction: () => go(r.href) }];
    const { issue } = r;
    return [
      open,
      ...(issue ? [{ id: 'review', label: issue.action, inline: true, onAction: () => go(r.href + (issue.route ?? '')) }] : []),
      ...visit,
      ...copy,
      ...log,
      ...who,
      { id: 'dns', label: t('home.dns'), icon: 'globe', onAction: () => go(`${r.href}?tab=dns`) },
      { id: 'point', label: t('tab.point'), icon: 'computer', onAction: () => go(`${r.href}?tab=point`) },
      { id: 'orders', label: t('tab.orders'), icon: 'wallet', onAction: () => go(`${r.href}?tab=orders`) },
      { id: 'transfer', label: t('tab.transfer'), icon: 'arrow-right', onAction: () => go(`${r.href}?tab=transfer`) },
    ];
  };
}
