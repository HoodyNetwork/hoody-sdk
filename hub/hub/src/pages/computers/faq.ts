// The computers page's questions: every view lists them as its "Questions" section, and the drawers link to
// single answers (a peek over the drawer). Consent and destructive lines stay where they are; this file holds the background only.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export type FaqId = 'whatYouGet' | 'sshAndTerminal' | 'realmsAndProjects' | 'whoCanOpen' | 'projectAccess' | 'ownDomain' | 'proxyAndExit' | 'firewall' | 'snapshotsAndBackups';

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<FaqId, FaqItem> } {
  const items = [
    { id: 'whatYouGet', q: t('faq.whatYouGet.q'), a: t('faq.whatYouGet.a'), group: t('faq.group.start') },
    { id: 'sshAndTerminal', q: t('faq.sshAndTerminal.q'), a: t('faq.sshAndTerminal.a'), group: t('faq.group.start') },
    { id: 'realmsAndProjects', q: t('faq.realmsAndProjects.q'), a: t('faq.realmsAndProjects.a'), group: t('faq.group.start') },
    { id: 'whoCanOpen', q: t('faq.whoCanOpen.q'), a: t('faq.whoCanOpen.a'), group: t('faq.group.access') },
    { id: 'projectAccess', q: t('faq.projectAccess.q'), a: t('faq.projectAccess.a'), group: t('faq.group.access') },
    { id: 'ownDomain', q: t('faq.ownDomain.q'), a: t('faq.ownDomain.a'), group: t('faq.group.access') },
    { id: 'proxyAndExit', q: t('faq.proxyAndExit.q'), a: t('faq.proxyAndExit.a'), group: t('faq.group.access') },
    { id: 'firewall', q: t('faq.firewall.q'), a: t('faq.firewall.a'), group: t('faq.group.safety') },
    { id: 'snapshotsAndBackups', q: t('faq.snapshotsAndBackups.q'), a: t('faq.snapshotsAndBackups.a'), group: t('faq.group.safety') },
  ];
  return {
    items,
    byId: {
      whatYouGet: items[0]!, sshAndTerminal: items[1]!, realmsAndProjects: items[2]!, whoCanOpen: items[3]!,
      projectAccess: items[4]!, ownDomain: items[5]!, proxyAndExit: items[6]!, firewall: items[7]!,
      snapshotsAndBackups: items[8]!,
    },
  };
}
