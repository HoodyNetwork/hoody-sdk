// The scripts page's questions: the list pane lists them as its "Questions" section, New script shows them under its
// steps, and the Settings and Overview tabs link to single answers. The decisions stay where the person decides: the
// key-shown-once lines, what is hidden from the assistant, the public-link warnings, the delete consequences, the discard
// and held-change notices and the restore consent line.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

/** `settings`: the address of the open script's Settings; the two answers that name them lead there. Without an open script
 *  there is no one script to go to, and they have no button. */
export function pageFaq(t: T, settings?: string): {
  items: FaqItem[];
  byId: Record<'whatCan' | 'assistant' | 'schedule' | 'publicLink' | 'accessKey' | 'secrets' | 'settingsAtTop' | 'versionsAndDelete' | 'language' | 'others' | 'why' | 'remember' | 'limits', FaqItem>;
} {
  const items: FaqItem[] = [
    { id: 'whatCan', q: t('faq.whatCan.q'), a: t('faq.whatCan.a'), group: t('faq.group.start') },
    { id: 'assistant', q: t('faq.assistant.q'), a: t('faq.assistant.a'), group: t('faq.group.start') },
    { id: 'schedule', q: t('faq.schedule.q'), a: t('faq.schedule.a'), group: t('faq.group.start'), action: settings ? { label: t('tab.settings'), href: settings } : undefined },
    { id: 'publicLink', q: t('faq.publicLink.q'), a: t('faq.publicLink.a'), group: t('faq.group.access') },
    { id: 'accessKey', q: t('faq.accessKey.q'), a: t('faq.accessKey.a'), group: t('faq.group.access') },
    { id: 'secrets', q: t('faq.secrets.q'), a: t('faq.secrets.a'), group: t('faq.group.access'), action: settings ? { label: t('tab.settings'), href: settings } : undefined },
    { id: 'settingsAtTop', q: t('faq.settingsAtTop.q'), a: t('faq.settingsAtTop.a'), group: t('faq.group.settings') },
    { id: 'versionsAndDelete', q: t('faq.versionsAndDelete.q'), a: t('faq.versionsAndDelete.a'), group: t('faq.group.settings') },
    { id: 'language', q: t('faq.language.q'), a: t('faq.language.a'), group: t('faq.group.start') },
    { id: 'others', q: t('faq.others.q'), a: t('faq.others.a'), group: t('faq.group.access') },
    { id: 'why', q: t('faq.why.q'), a: t('faq.why.a'), group: t('faq.group.trouble') },
    { id: 'remember', q: t('faq.remember.q'), a: t('faq.remember.a'), group: t('faq.group.trouble') },
    { id: 'limits', q: t('faq.limits.q'), a: t('faq.limits.a'), group: t('faq.group.trouble') },
  ];
  return {
    items,
    byId: {
      whatCan: items[0]!,
      assistant: items[1]!,
      schedule: items[2]!,
      publicLink: items[3]!,
      accessKey: items[4]!,
      secrets: items[5]!,
      settingsAtTop: items[6]!,
      versionsAndDelete: items[7]!,
      language: items[8]!,
      others: items[9]!,
      why: items[10]!,
      remember: items[11]!,
      limits: items[12]!,
    },
  };
}
