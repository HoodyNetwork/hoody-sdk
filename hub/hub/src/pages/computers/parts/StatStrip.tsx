// The summary above the full-width list: computers by state, servers, and the slots left (kit StatStrip, 56 px). The slots
// item carries the room upgrade.
import { keepUnits, Link, StatStrip as KitStatStrip, UpgradeLink, useStrings } from '@kit';
import { links as billingLinks } from '../../billing/links';
import { selOf, serverKey, stateGroup, stripSplit } from '../logic';
import { links } from '../links';
import strings from '../strings.en.json';
import type { Computer, Server } from '../types';
import { slotsOf, slotsUpgrade } from './upgrade';
import { useStripServers } from './useStripServers';

/** `servers`: the servers list; each live paid plan's server is added here (useStripServers). */
export function StatStrip({ computers, servers }: { computers: Computer[]; servers: Server[] | undefined }) {
  const t = useStrings(strings);
  // Servers counted by id: a row's server name is the machine's, which every paid plan's server on it shares. A row
  // that names no server of its own (serverKey '') is not a server.
  const names = new Set(computers.map(serverKey).filter((k) => k !== ''));
  const problems = computers.filter((c) => stateGroup(c.status, c.server_expired) === 'problems');
  const single = problems.length === 1 ? problems[0] : undefined;
  // The rows given plus each live paid plan's server (the servers list never holds one), so its slots count too.
  const rows = useStripServers(servers);
  const up = slotsUpgrade(rows);
  const slots = slotsOf(rows);
  return (
    <KitStatStrip
      label={t('strip.label')}
      narrow="rows"
      items={[
        ...(problems.length ? [{
          status: 'danger' as const,
          label: t('filter.state.problems'),
          value: problems.length,
          detail: <Link variant="nav" href={single ? links.item(selOf(single)) : links.problems}>
            {single ? t('strip.review', { name: single.name }) : t('strip.reviewAll')}
          </Link>,
        }] : []),
        { icon: 'computer', label: t('strip.computers'), value: computers.length, detail: keepUnits(stripSplit(computers, t)) },
        { icon: 'server', label: t('strip.servers'), value: names.size, detail: <Link variant="nav" href={links.servers}>{t('strip.viewServers')}</Link> },
        ...(slots.max > 0
          ? [
              {
                label: t('strip.slots'),
                value: t('srv.capOf', { used: slots.used, max: slots.max }),
                detail: up.available === 'none' ? undefined : <UpgradeLink available={up.available} prominence={up.prominence} href={billingLinks.plans} label={t('srv.upgrade')} />,
              },
            ]
          : []),
      ]}
    />
  );
}
