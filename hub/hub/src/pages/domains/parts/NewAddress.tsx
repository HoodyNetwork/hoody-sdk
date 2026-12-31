// New address: which kind of name a program gets. Every kind shows how such an address looks, and where only so many are possible, how
// many there are. Each way leads to the form that makes it.
import { Dialog, FreePlanAvailability, useGo, useStrings } from '@kit';
import { computerSel, proxyDomain, routingNode, useCurrentComputer, type useComputersAll } from '@core';
import { useState } from 'react';
import { PickTiles, type PickTile } from '../../../kit/pick';
import { links as computerLinks } from '../../computers/links';
import { links as tunnelLinks } from '../../tunnels/links';
import { useAddressLimits } from '../addresses/limits';
import addressStrings from '../addresses/strings.en.json';
import { useAliasRoomWords } from '../aliasRoom';
import { useBuyable } from '../buying';
import { links } from '../links';
import strings from '../strings.en.json';
import s from './Board.module.css';

type Way = 'free' | 'alias' | 'buy' | 'own' | 'device';

/** `own`: a link asked for the domain registered elsewhere, so that way is chosen as the window opens. `noServer`: only a domain can
 *  be had then, the other ways need a computer. */
export function NewAddress({ free, own = false, noServer, computers, onClose }: { free: boolean; own?: boolean; noServer: boolean; computers: ReturnType<typeof useComputersAll>['rows']; onClose: () => void }) {
  const t = useStrings(strings);
  const a = useStrings(addressStrings);
  const go = useGo();
  const buyable = useBuyable();
  const [picked, setWay] = useState<Way>();
  const way = noServer ? 'buy' : picked ?? (own ? 'own' : free ? 'free' : 'buy');
  // An address of one computer, also the one a domain registered elsewhere points to, is made on the computer in use.
  const c = useCurrentComputer()?.container;
  const row = computers?.find((r) => r.id === c?.id);
  const name = typeof row?.name === 'string' && row.name ? row.name : undefined;
  const sel = c && name ? computerSel({ id: c.id, name }) : undefined;
  // Without one, any computer shows how such an address looks.
  const node = routingNode(row ?? computers?.find((r) => routingNode(r) !== ''));
  const limits = useAddressLimits();
  const domain = limits?.domains.find((d) => d.usable)?.name;
  const allUsed = limits !== null && limits.used !== null && limits.used >= limits.total;
  const room = useAliasRoomWords(row, name);
  const buy: PickTile<Way> = { value: 'buy', sign: 'web', label: t('eg.buy'), description: t('new.buy.why') };
  const ways: PickTile<Way>[] = noServer ? [buy] : [
    ...(free ? [{
      value: 'free' as const, sign: 'sign' as const, label: domain ? t('eg.app', { rest: domain }) : t('ways.free'),
      description: !allUsed ? t('new.free') : (limits.used ?? 0) > limits.total ? t('room.accountOver', { used: limits.used ?? 0, max: limits.total }) : t('room.accountFull'),
      ...(limits ? { aside: { text: limits.used === null ? t('room.accountMax', { max: limits.total }) : t('room.account', { used: limits.used, max: limits.total }) } } : {}),
    }] : []),
    {
      value: 'alias', sign: 'computer', label: node && proxyDomain() ? t('eg.app', { rest: `${node}.${proxyDomain()}` }) : t('new.alias'),
      description: room.what ?? t('new.alias.why'),
      ...(room.limit ? { aside: { text: room.limit } } : {}),
    },
    buy,
    { value: 'own', sign: 'key', label: t('eg.own'), description: t('new.own.why') },
    { value: 'device', sign: 'tunnel', label: t('new.device'), description: t('new.device.why') },
  ];
  const make = { label: name ? t('own.go', { name }) : t('own.pick'), to: sel ? computerLinks.alias(sel) : computerLinks.list };
  // Where none is left, the way on is the list of those there are.
  const alias = room.full && sel ? { label: t('room.see', { name: name ?? '' }), to: computerLinks.aliases(sel) } : make;
  const next: Record<Way, { label: string; to: string }> = {
    free: allUsed ? { label: a('title'), to: links.addresses } : { label: a('get'), to: links.newAddress },
    alias,
    buy: { label: t(buyable ? 'buy.domain' : 'find.go'), to: links.find },
    own: alias,
    device: { label: t('new.device.go'), to: `${tunnelLinks.list}?setup=new` },
  };
  return (
    <Dialog isOpen onOpenChange={(open) => { if (!open) onClose(); }} size="lg" title={t('adr.new')} body={t('new.ask')} primaryLabel={next[way].label} onPrimary={() => go(next[way].to)}>
      <div className={s.new}>
        <PickTiles stacked label={t('new.ask')} options={ways} value={way} onChange={setWay} />
        {way === 'own' ? (
          <ol className={s.steps}>
            {(['1', '2', '3'] as const).map((n) => (
              <li key={n}><span className={s.num} aria-hidden="true">{n}</span><b>{t(`own.${n}`)}</b><p>{t(`own.${n}.why`)}</p></li>
            ))}
          </ol>
        ) : null}
        {noServer && <FreePlanAvailability compact onFollow={onClose} />}
      </div>
    </Dialog>
  );
}
