// The programs page's questions, in three groups: programs, addresses (ports and aliases) and the sandbox. Every tab of the page
// lists them all. The start-time and Keep it / Run once fields of New program link to single answers. The decisions stay where the
// person decides: the system-program stop and restart confirms (what stops), the restart and remove consequences of a sandbox, the
// unconfined and missing-sandbox notices, the environment-values note, and the held-change notices and their Stop tracking dialogs
// (these alone say what Check again and Stop tracking do). The sandbox editor explains each network choice next to it.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): {
  items: FaqItem[];
  byId: Record<
    | 'whatIsProgram' | 'keepOrOnce' | 'startDone' | 'systemPrograms'
    | 'whoCanOpen' | 'whichPorts' | 'portOrAlias' | 'ownDomain'
    | 'sandboxLimits' | 'sandboxApply',
    FaqItem
  >;
} {
  const items = [
    { id: 'whatIsProgram', q: t('faq.whatIsProgram.q'), a: t('faq.whatIsProgram.a'), group: t('faq.group.programs') },
    { id: 'keepOrOnce', q: t('faq.keepOrOnce.q'), a: t('faq.keepOrOnce.a'), group: t('faq.group.programs') },
    { id: 'startDone', q: t('faq.startDone.q'), a: t('faq.startDone.a'), group: t('faq.group.programs') },
    { id: 'systemPrograms', q: t('faq.systemPrograms.q'), a: t('faq.systemPrograms.a'), group: t('faq.group.programs') },
    { id: 'whoCanOpen', q: t('faq.whoCanOpen.q'), a: t('faq.whoCanOpen.a'), group: t('faq.group.addresses') },
    { id: 'whichPorts', q: t('faq.whichPorts.q'), a: t('faq.whichPorts.a'), group: t('faq.group.addresses') },
    { id: 'portOrAlias', q: t('faq.portOrAlias.q'), a: t('faq.portOrAlias.a'), group: t('faq.group.addresses') },
    { id: 'ownDomain', q: t('faq.ownDomain.q'), a: t('faq.ownDomain.a'), group: t('faq.group.addresses') },
    { id: 'sandboxLimits', q: t('faq.sandboxLimits.q'), a: t('faq.sandboxLimits.a'), group: t('faq.group.sandbox') },
    { id: 'sandboxApply', q: t('faq.sandboxApply.q'), a: t('faq.sandboxApply.a'), group: t('faq.group.sandbox') },
  ];
  return {
    items,
    byId: {
      whatIsProgram: items[0]!,
      keepOrOnce: items[1]!,
      startDone: items[2]!,
      systemPrograms: items[3]!,
      whoCanOpen: items[4]!,
      whichPorts: items[5]!,
      portOrAlias: items[6]!,
      ownDomain: items[7]!,
      sandboxLimits: items[8]!,
      sandboxApply: items[9]!,
    },
  };
}
