// The scripts page's questions: the list pane lists them as its "Questions" section, New script shows them under its
// steps, and the Settings and Overview tabs link to single answers. The decisions stay where the person decides: the
// key-shown-once lines, what is hidden from the assistant, the public-link warnings, the delete consequences, the discard
// and held-change notices and the restore consent line.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): {
  items: FaqItem[];
  byId: Record<'whatCan' | 'assistant' | 'schedule' | 'publicLink' | 'accessKey' | 'secrets' | 'settingsAtTop' | 'versionsAndDelete', FaqItem>;
} {
  const items = [
    { id: 'whatCan', q: t('faq.whatCan.q'), a: t('faq.whatCan.a'), group: t('faq.group.start') },
    { id: 'assistant', q: t('faq.assistant.q'), a: t('faq.assistant.a'), group: t('faq.group.start') },
    { id: 'schedule', q: t('faq.schedule.q'), a: t('faq.schedule.a'), group: t('faq.group.start') },
    { id: 'publicLink', q: t('faq.publicLink.q'), a: t('faq.publicLink.a'), group: t('faq.group.access') },
    { id: 'accessKey', q: t('faq.accessKey.q'), a: t('faq.accessKey.a'), group: t('faq.group.access') },
    { id: 'secrets', q: t('faq.secrets.q'), a: t('faq.secrets.a'), group: t('faq.group.access') },
    { id: 'settingsAtTop', q: t('faq.settingsAtTop.q'), a: t('faq.settingsAtTop.a'), group: t('faq.group.settings') },
    { id: 'versionsAndDelete', q: t('faq.versionsAndDelete.q'), a: t('faq.versionsAndDelete.a'), group: t('faq.group.settings') },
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
    },
  };
}
