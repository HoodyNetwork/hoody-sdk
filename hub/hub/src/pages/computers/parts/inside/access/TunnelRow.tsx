// The way in for the person's own PC: a tunnel. Its row leads to the page Tunnels, which shows the current computer: another one
// is made current first, and the row says so. How many ports are shared is known only for the current one while it runs.
import { chooseComputer, useCurrentComputer } from '@core';
import { Icon, Link, PixelSign, usePageLink, useStrings } from '@kit';
import { links, useTunnelCount } from '../../../../tunnels/links';
import { selOf } from '../../../logic';
import type { Computer } from '../../../types';
import { useElsewhere } from '../../elsewhere';
import s from './calm.module.css';
import strings from './strings.en.json';

export function TunnelRow({ c }: { c: Computer }) {
  const t = useStrings(strings);
  const page = usePageLink('tunnels')?.kind === 'hub';
  const current = useCurrentComputer()?.container.id === c.id;
  const elsewhere = useElsewhere(c) && !current;
  const count = useTunnelCount(c.id);
  if (!page) return null;
  const value = elsewhere ? t('pc.elsewhere') : !current ? t('pc.switches', { name: c.name }) : count === undefined ? null : count === 0 ? t('pc.none') : t('pc.ports', { count });
  const words = (
    <>
      <PixelSign name="tunnel" size={24} />
      <span className={s.name}>{t('row.pc')}</span>
      <span className={s.value}>{value}</span>
      <span className={s.turn} aria-hidden="true">{elsewhere ? null : <Icon name="chevron-right" size="sm" />}</span>
    </>
  );
  return (
    <h3 className={s.rowHead}>
      {elsewhere
        ? <span className={s.row} data-still="">{words}</span>
        : <Link variant="plain" className={s.row} href={links.of(selOf(c))} onPress={() => { if (!current) chooseComputer(c); }}>{words}</Link>}
    </h3>
  );
}
