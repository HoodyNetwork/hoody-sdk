// "Your servers" on the page Plans, as one line: how many there are, the one thing that needs the person with the step that solves it,
// and the way to all of them. The servers themselves stand under Computers, what they cost and how they renew in the wallet.
//   const have = useHave();
//   <Mine have={have} banned={banned} from={here()} orders={...} />
import { Button, LinkButton, PixelSign, Skeleton, TextButton, useGo, useStrings } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import { Surface } from '@kit/look';
import type { ReactNode } from 'react';
import { links as computersLinks } from '../../../computers/links';
import { links } from '../../links';
import { cents } from '../../logic';
import { dayOf, nameOf, useFact } from './facts';
import { useStep } from './Have';
import type { HaveRead } from './have.data';
import { lackOf, namesThatFit, needsYou, uncovered, type Machine } from './room.pure';
import { Said } from './Said';
import strings from './strings.en.json';
import s from './mine.module.css';

const TROUBLE = { servers: 'unread', part: 'part', stale: 'stale', computers: 'uncounted' } as const;

/** The whole machines ordered and not here yet, and where one reads them. */
export interface Ordered {
  coming: readonly Order[];
  /** There is an order at all, also a finished one. */
  any: boolean;
  href: (id?: string) => string;
  /** The orders could not be read, and this reads them again. */
  retry?: (() => void) | undefined;
}
interface Order { id: string; name: string; late: boolean; takes: string }

/** Nothing of one's own, and nothing left to say about it. */
export const hasNone = (have: HaveRead, orders: Ordered): boolean => !have.machines.length && !orders.coming.length && !orders.retry && !have.pending && !have.trouble;

export function Mine({ have, banned, from, orders }: { have: HaveRead; banned: boolean; /** The page's own address, which the step returns to. */ from: string; orders: Ordered }) {
  const w = useStrings(strings);
  const go = useGo();
  const { machines, trouble, pending } = have;
  const { coming } = orders;
  const count = machines.length + coming.length;
  // A part of the list is not counted: the number would say there are no others.
  const whole = !pending && trouble !== 'servers' && trouble !== 'part' && !orders.retry;
  // What the wallet lacks is one payment for all renewals; a suspended account pays nothing here.
  const lead = machines.find((m) => needsYou(m) && (banned || !uncovered(m)));
  const lack = banned || have.sum === 'reading' ? null : lackOf(machines);
  const least = have.sum === 'least' || lack?.least ? '.least' : '';
  const late = coming.find((x) => x.late);
  // One thing is said, the most urgent one. The rest waits on the servers' own page, which says it with each of them.
  const news: ReactNode = lead ? <Lead m={lead} banned={banned} from={from} />
    : lack ? <Says act={<Button size="sm" chip={false} icon="plus" onPress={() => go(links.funds(from))}>{w('next.funds')}</Button>}>
      {dayOf(lack.last) ? w(`lack${least}`, { amount: cents(lack.short), date: dayOf(lack.last) }) : w(`lack${least}.noDate`, { amount: cents(lack.short) })}
    </Says>
      : late ? <Says act={<Button size="sm" chip={false} aria-label={w('order.openNamed', { server: late.name })} onPress={() => go(orders.href(late.id), { keepScroll: true })}>{w('order.open')}</Button>}>
        <bdi className={s.name}>{late.name}</bdi>{' · '}{w('late')}
      </Says>
        : null;
  const names = [...machines.map((m) => nameOf(w, m)), ...coming.map((x) => x.name)];
  const fit = namesThatFit(names).join(', '), rest = names.length - namesThatFit(names).length;
  return (
    <Surface id="your-servers" label={w('title')} className={s.mine}>
      <PixelSign name="server" size={20} />
      <div className={s.head}><h2 className={s.title}>{w('title')}</h2>{whole && count ? <span className={s.count}>{count}</span> : null}</div>
      {news ?? (pending && !count ? <span className={s.wait}><Skeleton variant="text" rows={1} /></span>
        : <p className={s.quiet}>{count ? `${fit}${rest > 0 ? ` +${rest}` : ''}` : trouble || orders.retry ? '' : w('none')}</p>)}
      <div className={s.ways}>
        {orders.any && <TextButton onPress={() => go(orders.href(), { keepScroll: true })}>{w('orders')}</TextButton>}
        {(count > 0 || !!trouble) && <LinkButton size="sm" chip={false} href={computersLinks.servers} aria-label={w('openNamed', { server: w('title') })}>{whole && count > 1 ? w('all', { count }) : w('open')}</LinkButton>}
      </div>
      {trouble && <p className={s.trouble}>{w(TROUBLE[trouble])} {have.retry && <TextButton onPress={have.retry}>{w('again')}</TextButton>}</p>}
      {have.wallet && !banned && <p className={s.trouble}>{w('wallet.unread')} {have.wallet.again && <TextButton onPress={have.wallet.again}>{w('again')}</TextButton>}</p>}
      {orders.retry && <p className={s.trouble}>{w('orders.unread')} <TextButton onPress={orders.retry}>{w('again')}</TextButton></p>}
    </Surface>
  );
}

/** What needs the person, and the one press that solves it. */
function Says({ act, children }: { act?: ReactNode; children: ReactNode }) {
  return <div className={s.news}><Lamp state="needs" size={12} /><p>{children}</p>{act}</div>;
}

function Lead({ m, banned, from }: { m: Machine; banned: boolean; from: string }) {
  const go = useGo();
  const f = useFact(m, true);
  const step = useStep(m, banned, from, true);
  return (
    <Says act={step.urgent && <Button size="sm" variant="primary" chip={false} {...(step.icon ? { icon: step.icon } : {})} aria-label={step.name} onPress={step.again ?? (() => go(step.href))}>{step.label}</Button>}>
      <bdi className={s.name}>{f.name}</bdi>{f.next && <>{' · '}<Said tip={f.nextTip}>{f.next}</Said></>}
    </Says>
  );
}
