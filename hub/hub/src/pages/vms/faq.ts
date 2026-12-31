// The VMs page's questions, in three groups: getting started (what a VM is, what it needs, Windows), using one (its screen,
// ports, a restart of the computer) and keeping it safe. Why a VM failed stands on the VM itself, that the console line is not a terminal in its help.
import type { FaqItem, Translate } from '@kit';
import { links } from './links';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export type VmsFaqId = 'what' | 'bareMetal' | 'windows' | 'screen' | 'ports' | 'restart' | 'cost' | 'needOne' | 'many' | 'goBack' | 'delete';

/** `vm`: the only VM of the computer. Three answers name one of its tabs and then lead there; with several VMs the person
 *  picks one first, so those answers have no link. */
export function pageFaq(t: T, vm?: string): { items: FaqItem[]; byId: Record<VmsFaqId, FaqItem> } {
  const items = [
    { id: 'what', q: t('faq.what.q'), a: t('faq.what.a'), group: t('faq.group.start') },
    { id: 'bareMetal', q: t('faq.bareMetal.q'), a: t('faq.bareMetal.a'), group: t('faq.group.start') },
    { id: 'windows', q: t('faq.windows.q'), a: t('faq.windows.a'), group: t('faq.group.start') },
    { id: 'screen', q: t('faq.screen.q'), a: t('faq.screen.a'), action: vm === undefined ? undefined : { label: t('tab.screen'), href: `${links.item(vm)}?tab=screen` }, group: t('faq.group.use') },
    { id: 'ports', q: t('faq.ports.q'), a: t('faq.ports.a'), action: vm === undefined ? undefined : { label: t('tab.ports'), href: `${links.item(vm)}?tab=ports` }, group: t('faq.group.use') },
    { id: 'restart', q: t('faq.restart.q'), a: t('faq.restart.a'), action: vm === undefined ? undefined : { label: t('tab.settings'), href: `${links.item(vm)}?tab=settings` }, group: t('faq.group.use') },
    { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.start') },
    { id: 'needOne', q: t('faq.needOne.q'), a: t('faq.needOne.a'), group: t('faq.group.start') },
    { id: 'many', q: t('faq.many.q'), a: t('faq.many.a'), group: t('faq.group.use') },
    { id: 'goBack', q: t('faq.goBack.q'), a: t('faq.goBack.a'), group: t('faq.group.safe') },
    { id: 'delete', q: t('faq.delete.q'), a: t('faq.delete.a'), group: t('faq.group.safe') },
  ];
  return { items, byId: { what: items[0]!, bareMetal: items[1]!, windows: items[2]!, screen: items[3]!, ports: items[4]!, restart: items[5]!, cost: items[6]!, needOne: items[7]!, many: items[8]!, goBack: items[9]!, delete: items[10]! } };
}
