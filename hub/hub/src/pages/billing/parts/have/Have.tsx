// The steps one can take with a server of one's own, wherever it is named: the one that fits it now, and its whole menu.
import { useCopyEntry, useGo, useStrings, type IconName, type MenuEntry } from '@kit';
import { links as computersLinks } from '../../../computers/links';
import { useKindsRead } from '../../data';
import { links } from '../../links';
import { priceShort } from '../../logic';
import { useMayBuy } from '../MayBuy';
import { nameOf, priceFor, type Words } from './facts';
import { uncovered, type Machine } from './room.pure';
import { anotherHref, largerHref } from './steps';
import strings from './strings.en.json';

export { useHave, type HaveRead } from './have.data';

/** From ten on the wallet lists the servers in a table with search and filters. */
export const TEN = 10;

/** Where its name leads: the server's own page, or, before it has one, its payment. */
export const homeOf = (m: Machine): string => (m.serverId ? computersLinks.server(m.serverId) : m.row.kind === 'plan' ? links.walletOf(m.row.id) : links.subscriptions);
const newOn = (id: string | null): string => `${computersLinks.create}&server=${encodeURIComponent(id ?? '')}`;

interface StepOf { id: string; label: string; name: string; href: string; /** It leads nowhere, it reads something again. */ again?: () => void; icon?: 'plus'; /** It solves what the line says. */ urgent?: boolean }

/** The one step on the line: what solves its trouble, else a computer where there is room, else a larger plan, else its page.
 *  `summed`: the list has one Add funds for all renewals, so a line has none of its own. */
export function useStep(m: Machine, banned: boolean, from: string, summed = false): StepOf {
  const w = useStrings(strings);
  const may = useMayBuy();
  const kinds = useKindsRead();
  const { next, row, serverId, up } = m;
  const server = nameOf(w, m);
  const open: StepOf = { id: 'open', label: w('open'), name: w('openNamed', { server }), href: homeOf(m) };
  const computer: StepOf = { id: 'computer', label: w('next.computer'), name: w('next.computerNamed', { server }), href: newOn(serverId) };
  if (banned || !next) return open;
  switch (next.k) {
    case 'pay': return may.plan ? { id: 'pay', urgent: true, label: w(next.retry ? 'next.retry' : 'next.pay'), name: w(next.retry ? 'next.retryNamed' : 'next.payNamed', { server }), href: links.checkout('pay', { sub: row.id, view: 'plans', from }) } : open;
    // The Wallet with this server open: its switch stands there.
    case 'renew': return may.plan ? { id: 'renew', urgent: true, label: w('next.renew'), name: w('next.renewNamed', { server }), href: links.walletOf(row.id) } : open;
    // The Wallet lists it with its new price and the button that accepts it.
    // Without the price there is no such button there, so the price is read again first; an access key that may not see prices
    // would read the same again.
    case 'accept': return next.unread ? !may.prices ? open : { id: 'accept', urgent: true, label: w('again'), name: w('accept.againNamed', { server }), href: homeOf(m), again: () => void kinds.refetch() }
      : may.extend ? { id: 'accept', urgent: true, label: w('next.accept'), name: w('next.acceptNamed', { server }), href: links.walletOf(row.id) } : open;
    case 'extend': return may.extend ? { id: 'extend', urgent: true, label: w('next.extend'), name: w('next.extendNamed', { server }), href: links.extend(next.rental, { from }) } : open;
    case 'funds': return summed && uncovered(m) ? (m.room || (m.max === null && m.used !== undefined) ? computer : open) : { id: 'funds', urgent: true, label: w('next.funds'), name: w('next.funds'), href: links.funds(from), icon: 'plus' };
    case 'computer': return computer;
    case 'larger': return may.plan ? { id: 'upgrade', label: w('next.larger'), name: upgradeName(w, server, up), href: largerHref(row.id, next.plan, 'plans', from) } : open;
    default: return open;
  }
}

const upPrice = (w: Words, up: Machine['up']): string | undefined => (up?.k === 'to' && up.cents !== null ? priceFor(w, priceShort(up.cents), up.months) : undefined);
function upgradeName(w: Words, server: string, up: Machine['up']): string {
  if (up?.k !== 'to' || !up.name) return w('next.largerNamed', { server });
  const price = upPrice(w, up);
  return price ? w('up.toFor', { server, plan: up.name, price }) : w('up.to', { server, plan: up.name });
}

/** The whole menu of a server that has no line and no button here (a row of the left list): its one step first, then the rest. */
export function useServerMenu(m: Machine, banned: boolean, from: string): MenuEntry[] {
  const go = useGo();
  const step = useStep(m, banned, from);
  const rest = useMenu(m, banned, from, step.id);
  const icon = STEP_ICONS[step.id];
  return [{ id: step.id, label: step.label, ...(icon ? { icon } : {}), onAction: step.again ?? (() => go(step.href)) }, ...rest];
}
const STEP_ICONS: Readonly<Record<string, IconName>> = { open: 'server', pay: 'wallet', renew: 'reload', extend: 'clock', accept: 'wallet', funds: 'plus', computer: 'plus', upgrade: 'arrow-up' };

/** Everything one can do with it but `step`, which its button does already. */
function useMenu(m: Machine, banned: boolean, from: string, step: string): MenuEntry[] {
  const w = useStrings(strings);
  const go = useGo();
  const may = useMayBuy();
  const copyEntry = useCopyEntry();
  const { next, row, serverId, up } = m;
  const items: (MenuEntry | false)[] = [
    step !== 'open' && { id: 'open', label: w('openNamed', { server: nameOf(w, m) }), icon: 'server', onAction: () => go(homeOf(m)) },
    // Where one more fits: counted, or a whole machine that takes new ones and has no fixed number.
    !banned && ((m.room ?? 0) > 0 || (m.max === null && (next?.k === 'computer' || (uncovered(m) && m.used !== undefined)))) && step !== 'computer' && { id: 'computer', label: w('next.computer'), icon: 'plus', onAction: () => go(newOn(serverId)) },
    // This one is full: a new computer goes to the one with the most room.
    !banned && next?.k === 'elsewhere' && { id: 'elsewhere', label: w('next.computerNamed',{ server: next.server }), icon: 'plus', onAction: () => go(newOn(next.serverId)) },
    !banned && next?.k === 'another' && (may.plan || may.machine) && { id: 'another', label: w('next.another'), icon: 'plus', onAction: () => go(anotherHref(from)) },
    !banned && may.plan && step !== 'upgrade' && up?.k === 'to' && {
      id: 'upgrade', label: up.name ? w('up.name', { plan: up.name }) : w('next.larger'), icon: 'arrow-up', ...(upPrice(w, up) ? { description: upPrice(w, up)! } : {}), onAction: () => go(largerHref(row.id, up.plan, 'plans', from)),
    },
    !banned && may.plan && up?.k === 'no' && { id: 'upgrade', label: w('next.larger'), icon: 'arrow-up', isDisabled: true, disabledReason: w(`why.${up.why}`), onAction: () => undefined },
    // A rental can be extended at any time, not only when its end is near (then the line's own button says it).
    !banned && may.extend && step !== 'extend' && row.kind === 'metal' && !!row.rentalId && { id: 'extend', label: w('next.extend'), icon: 'clock', onAction: () => go(links.extend(row.rentalId!, { from })) },
    !banned && may.plan && row.kind === 'plan' && row.switchable.length > 1 && { id: 'term', label: w('pay.term'), icon: 'calendar', onAction: () => go(links.termSwitch(row.id, { from })) },
    row.kind !== 'free' && { id: 'renewal', label: w('pay.settings'), icon: 'wallet', onAction: () => go(links.walletOf(row.id)) },
  ];
  // Its technical name is known by a computer on it, as the API lists them.
  return [...items.filter((x): x is MenuEntry => x !== false), ...copyEntry([{ kind: 'serverName', value: m.computers.find((c) => c.node)?.node, field: 'name' }, { kind: 'serverId', value: serverId, field: 'id' }])];
}
