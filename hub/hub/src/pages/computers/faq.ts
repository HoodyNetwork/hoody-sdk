// The computers page's questions: every view lists them as its "Questions" section, and the drawers link to
// single answers (a peek over the drawer). Consent and destructive lines stay where they are; this file holds the background only.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export type FaqId = 'whatYouGet' | 'realmsAndProjects' | 'firstProject' | 'projectAccess' | 'sharedProject' | 'projectRealm' | 'whoCanOpen' | 'firewall' | 'proxyAndExit' | 'ownDomain' | 'sshAndTerminal' | 'snapshotsAndBackups';

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<FaqId, FaqItem> } {
  const items = [
    { id: 'whatYouGet', q: t('faq.whatYouGet.q'), a: t('faq.whatYouGet.a') },
    { id: 'realmsAndProjects', q: t('faq.realmsAndProjects.q'), a: t('faq.realmsAndProjects.a') },
    { id: 'firstProject', q: t('faq.firstProject.q'), a: t('faq.firstProject.a.default') },
    { id: 'projectAccess', q: t('faq.projectAccess.q'), a: t('faq.projectAccess.a') },
    { id: 'sharedProject', q: t('faq.sharedProject.q'), a: t('faq.sharedProject.a') },
    { id: 'projectRealm', q: t('faq.projectRealm.q'), a: t('faq.projectRealm.a') },
    { id: 'whoCanOpen', q: t('faq.whoCanOpen.q'), a: t('faq.whoCanOpen.a') },
    { id: 'firewall', q: t('faq.firewall.q'), a: t('faq.firewall.a') },
    { id: 'proxyAndExit', q: t('faq.proxyAndExit.q'), a: t('faq.proxyAndExit.a') },
    { id: 'ownDomain', q: t('faq.ownDomain.q'), a: t('faq.ownDomain.a') },
    { id: 'sshAndTerminal', q: t('faq.sshAndTerminal.q'), a: t('faq.sshAndTerminal.a') },
    { id: 'snapshotsAndBackups', q: t('faq.snapshotsAndBackups.q'), a: t('faq.snapshotsAndBackups.a') },
  ];
  return {
    items,
    byId: {
      whatYouGet: items[0]!, realmsAndProjects: items[1]!, firstProject: items[2]!, projectAccess: items[3]!,
      sharedProject: items[4]!, projectRealm: items[5]!, whoCanOpen: items[6]!, firewall: items[7]!,
      proxyAndExit: items[8]!, ownDomain: items[9]!, sshAndTerminal: items[10]!, snapshotsAndBackups: items[11]!,
    },
  };
}
