// The VMs page's questions, in two groups: getting started (what a VM is, what it needs, Windows) and using one (its screen,
// ports, a restart of the computer). Why a VM failed stands on the VM itself, that the console line is not a terminal in its help.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export type VmsFaqId = 'what' | 'bareMetal' | 'windows' | 'screen' | 'ports' | 'restart';

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<VmsFaqId, FaqItem> } {
  const items = [
    { id: 'what', q: t('faq.what.q'), a: t('faq.what.a'), group: t('faq.group.start') },
    { id: 'bareMetal', q: t('faq.bareMetal.q'), a: t('faq.bareMetal.a'), group: t('faq.group.start') },
    { id: 'windows', q: t('faq.windows.q'), a: t('faq.windows.a'), group: t('faq.group.start') },
    { id: 'screen', q: t('faq.screen.q'), a: t('faq.screen.a'), group: t('faq.group.use') },
    { id: 'ports', q: t('faq.ports.q'), a: t('faq.ports.a'), group: t('faq.group.use') },
    { id: 'restart', q: t('faq.restart.q'), a: t('faq.restart.a'), group: t('faq.group.use') },
  ];
  return { items, byId: { what: items[0]!, bareMetal: items[1]!, windows: items[2]!, screen: items[3]!, ports: items[4]!, restart: items[5]! } };
}
