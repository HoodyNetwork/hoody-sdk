// The lower part of every Servers page: what each server comes with, in the Hub's own illustrations, and the open
// comparison of the plans and bare metal. The policies are one quiet line after it, outside the cards (Policies).
import { Button, Link, useLocationHash, useStrings, useWindow } from '@kit';
import { Area } from '@kit/look';
import { useEffect, type ReactNode } from 'react';
import { Illustration } from '../../../../kit/illus/Illustration';
import type { PlanCard } from '../../logic';
import { SITE } from '../../plans-compare-logic';
import type { BareFacts } from '../../plans-next';
import type { T } from '../Bits';
import { Compare } from './Compare';
import { VersusVps } from './VersusVps';
import strings from './strings.en.json';
import s from './included.module.css';

export type ServerKind = 'plus' | 'pro' | 'bare';
export const kindOf = (p: PlanCard): ServerKind => (p.tier === 'pro' ? 'pro' : 'plus');

export interface IncludedProps {
  /** The plans on sale, in the catalogue's order. */
  plans: readonly PlanCard[];
  /** One whole read of the machines for rent; null without one. */
  bare: BareFacts | null;
  /** The page's own drawing of a machine. */
  draw: (kind: ServerKind) => ReactNode;
  /** A month's price of the term the page shows, by plan id and 'bare', where it is not the monthly one. */
  prices?: Readonly<Record<string, number | null>>;
  /** The page's own part under the six (the security signs). */
  children?: ReactNode;
}

const GIVEN = [['kit', 'apps'], ['bots', 'newbot'], ['ai', 'agent'], ['https', 'web'], ['saves', 'snapshot'], ['access', 'vault']] as const;

export function Included({ plans, bare, draw, prices, children }: IncludedProps) {
  const w = useStrings(strings);
  const [open, setOpen] = useWindow('vs-vps');
  // A link to #included or #compare lands there, once the page's reads have given it its height.
  const anchor = useLocationHash();
  const ready = plans.length > 0 && bare !== null;
  useEffect(() => {
    if (ready && (anchor === 'included' || anchor === 'compare')) document.getElementById(anchor)?.scrollIntoView({ block: 'start' });
  }, [anchor, ready]);
  return (
    <>
      <Area id="included" className={s.block!}title={w('title')} action={<Button variant="secondary" size="sm" onPress={() => setOpen(true)}>{w('vs')}</Button>}>
        <ul className={s.given}>
          {GIVEN.map(([id, art]) => (
            <li key={id}>
              <Illustration name={art} px={72} />
              <div><h3>{w(id)}</h3><p>{w(`${id}.line`)}</p></div>
            </li>
          ))}
        </ul>
        {children}
      </Area>
      <Compare plans={plans} bare={bare} draw={draw} prices={prices} />
      {open && <VersusVps plans={plans} draw={draw} onClose={() => setOpen(false)} />}
    </>
  );
}

/** The policies, last on the page. The billing docs stand in the page head's menu. */
export function Policies({ t }: { t: T }) {
  const w = useStrings(strings);
  return (
    <nav className={s.policies} aria-label={w('legal')}>
      {(['infrastructure', 'terms', 'privacy', 'aup', 'subprocessors'] as const).map((id) => <Link key={id} variant="plain" href={SITE[id]}>{t(`plans.more.link.${id}`)}</Link>)}
    </nav>
  );
}
