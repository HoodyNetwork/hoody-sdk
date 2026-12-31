import { Link } from 'react-aria-components';
import { useCore } from '@core';
import { ActionMenu, PixelSign } from '@kit';
import { hidesTail, type PageManifest, type SearchHide } from '@kit/page';
import { makeT, useStrings } from '@kit/strings';
import { ACCOUNT_ROWS, FOOT_ROWS, FULL_ROWS, pageSign, TOOL_ROWS } from './nav';
import { PINS_MAX } from './areas';
import { FIRST_PAGE } from '@kit/firstPage';
import areaWords from './areas.strings.en.json';
import { useShellPrefs } from './prefs';
import { OWN_SERVERS } from './serversOpen';
import strings from './strings.en.json';
import s from './CommandPalette.module.css';

const related: Record<string, string[]> = {
  board: ['dashboards'],
  computers: ['vms'],
  domains: ['tunnels'],
  programs: ['apps', 'scripts', 'logs'],
  account: ['keys', 'api', 'notifications', 'realms', 'onboarding'],
  billing: ['referrals'],
  servers: ['market'],
};

interface Command {
  label: string;
  to: string;
  cmd?: { page: string; id: string };
}

export function AllTools({ pages, commands, hides }: {
  pages: readonly PageManifest[];
  commands: readonly Command[];
  hides: Readonly<Record<string, SearchHide>>;
}) {
  const t = useStrings(strings);
  const a = useStrings(areaWords);
  const owner = useCore().account ?? '';
  const prefs = useShellPrefs();
  const flags = prefs.branches?.[owner] ?? [];
  const byId = new Map(pages.map((p) => [p.id, p]));
  const order: string[] = [...FULL_ROWS.flat(), ...FOOT_ROWS, 'account'];
  order.splice(order.indexOf('programs'), 0, 'servers');
  const destination = (id: string) => byId.get(id === 'servers' ? 'computers' : id);
  const children = order.flatMap((id) => destination(id) ? related[id] ?? [] : []);
  const ids = [...order, ...pages.map((p) => p.id).filter((id) => !order.includes(id) && !children.includes(id))];
  const name = (p: PageManifest) => makeT(p.strings)(p.nav?.label ?? p.title);
  const pin = (p: PageManifest, id = p.id) => {
    if (id === 'servers' || p.nav) {
      const pinned = flags.includes('pin:' + id);
      const full = !pinned && flags.filter((f) => f.startsWith('pin:')).length >= PINS_MAX;
      return <ActionMenu size="sm" label={t('nav.actions', { name: id === 'servers' ? t('nav.servers') : name(p) })} about={{ name: id === 'servers' ? t('nav.servers') : name(p) }} items={[
        { id: 'pin', label: pinned ? a('unpin') : t('nav.pin'), isDisabled: full, disabledReason: full ? a('pinFull') : undefined, onAction: () => prefs.toggleBranch(owner, 'pin:' + id) },
        ...(id === FIRST_PAGE ? [] : [{ id: 'hide', label: flags.includes('hide:' + id) ? a('show') : t('nav.hide'), onAction: () => prefs.toggleBranch(owner, 'hide:' + id) }]),
      ]} />;
    }
    if (id !== 'servers' && (!p.nav || FOOT_ROWS.includes(id))) return null;
    const extra = TOOL_ROWS.includes(p.id) || ACCOUNT_ROWS.includes(p.id);
    const flag = (extra ? 'pin:' : 'hide:') + id;
    const visible = extra === flags.includes(flag);
    return <ActionMenu size="sm" label={t('nav.actions', { name: id === 'servers' ? t('nav.servers') : name(p) })} about={{ name: id === 'servers' ? t('nav.servers') : name(p) }} items={[
      { id: 'pin', label: t(visible ? 'nav.hide' : 'nav.pin'), onAction: () => prefs.toggleBranch(owner, flag) },
    ]} />;
  };
  return <div className={s.catalogue}>
    {ids.map((id) => {
      const p = destination(id);
      if (!p) return null;
      const title = id === 'servers' ? t('nav.servers') : name(p);
      const href = id === 'servers' ? OWN_SERVERS : p.path;
      const key = 'tools.' + id;
      const pt = makeT(p.strings);
      const links: { to: string; label: string }[] = [];
      const add = (tail: string, label: string) => {
        if (!hidesTail(hides[id], tail)) links.push({ to: p.path + tail, label });
      };
      if (id === 'ai') {
        add('/agents', t('area.agents'));
        add('/auto/workflows', t('area.automations'));
        add('/knowledge/skills', t('area.knowledge'));
      }
      if (id === 'computers') add('/projects', pt('views.projects'));
      if (id === 'files') {
        add('?tab=transfers', t('area.transfers'));
        add('?tab=pc', t('area.pc'));
        add('?tab=storage', t('area.storage'));
      }
      for (const c of commands) {
        if (c.cmd?.page !== id || c.to === href) continue;
        if (id === 'mail' && !c.to.includes('?')) add('/' + c.cmd.id, pt('tab.' + c.cmd.id));
        if (id === 'ai' && c.cmd.id === 'models') add('/models', a('ai.models'));
        if (id === 'billing' && c.to.includes('?view=') && !/view=(plans|servers)/.test(c.to)) links.push(c);
      }
      return <section key={id} className={s.block}>
        <div className={s.toolName}>
          <Link href={href}><PixelSign name={pageSign[id] ?? 'hub'} />{title}</Link>
          {pin(p, id)}
        </div>
        <p>{Object.hasOwn(strings, key) && key !== 'tools.other' ? makeT(pickWords)(key) : t('tools.other', { name: title })}</p>
        <div className={s.destinations}>
          {(related[id] ?? []).map((sub) => {
            const child = byId.get(sub);
            return child && <span key={sub}><Link href={child.path}>{name(child)}</Link>{pin(child)}</span>;
          })}
          {links.map((c) => <Link key={c.to} href={c.to}>{c.label}</Link>)}
        </div>
      </section>;
    })}
  </div>;
}

const pickWords: Record<string, string> = strings;
