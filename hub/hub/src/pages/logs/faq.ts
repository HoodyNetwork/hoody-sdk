// The questions behind the "?" of Logs. Each answer was read off the program that does it: how long a computer keeps its
// record (the log service's DEFAULT_LOG_CONFIG), what a filter asks for (rules.ts), what an export holds (export.ts).
import type { FaqItem, Translate } from '@kit';
import { links, logsLinkFor } from './links';
import type strings from './strings.en.json';

export function pageFaq(t: Translate<typeof strings>): { items: FaqItem[] } {
  return { items: [
    { id: 'printed', q: t('faq.printed.q'), a: t('faq.printed.a'), action: { label: t('faq.printed.go'), href: logsLinkFor({ source: 'programs' }) }, group: t('faq.group.read') },
    { id: 'failed', q: t('faq.failed.q'), a: t('faq.failed.a'), action: { label: t('faq.failed.go'), href: links.failed }, group: t('faq.group.read') },
    { id: 'why', q: t('faq.why.q'), a: t('faq.why.a'), group: t('faq.group.read') },
    { id: 'oneLine', q: t('faq.oneLine.q'), a: t('faq.oneLine.a'), group: t('faq.group.read') },
    { id: 'stopped', q: t('faq.stopped.q'), a: t('faq.stopped.a'), group: t('faq.group.read') },
    { id: 'keeps', q: t('faq.keeps.q'), a: t('faq.keeps.a'), group: t('faq.group.kept') },
    { id: 'stored', q: t('faq.stored.q'), a: t('faq.stored.a'), group: t('faq.group.kept') },
    { id: 'who', q: t('faq.who.q'), a: t('faq.who.a'), group: t('faq.group.kept') },
    { id: 'share', q: t('faq.share.q'), a: t('faq.share.a'), group: t('faq.group.kept') },
    { id: 'off', q: t('faq.off.q'), a: t('faq.off.a'), group: t('faq.group.kept') },
  ] };
}
