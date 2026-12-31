// The vault page's questions: the list lists them as its "Questions" section, and the entry panel, the New/Replace
// drawer and the Export dialog link to single answers.
import { hostEnv } from '@core';
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

export function pageFaq(t: T): { items: FaqItem[]; byId: Record<'vaultFor' | 'scope' | 'showValue' | 'encrypt' | 'valueInput' | 'metadata' | 'export' | 'hoody' | 'undo' | 'fromApp' | 'dotenv' | 'keyRights', FaqItem> } {
  const items = [
    { id: 'vaultFor', q: t('faq.vaultFor.q'), a: t('faq.vaultFor.a'), group: t('faq.group.entries') },
    { id: 'showValue', q: t('faq.showValue.q'), a: t('faq.showValue.a'), group: t('faq.group.entries') },
    { id: 'valueInput', q: t('faq.valueInput.q'), a: t('faq.valueInput.a'), group: t('faq.group.entries') },
    { id: 'scope', q: t('faq.scope.q'), a: t('faq.scope.a'), group: t('faq.group.entries') },
    { id: 'encrypt', q: t('faq.encrypt.q'), a: t('faq.encrypt.a'), group: t('faq.group.protection') },
    { id: 'metadata', q: t('faq.metadata.q'), a: t('faq.metadata.a'), group: t('faq.group.protection') },
    // Export saves a file to the device; a terminal has no download and its menu has no Export (view.tsx), so the
    // answer there says where Export is.
    { id: 'export', q: t('faq.export.q'), a: hostEnv().browserPage === true ? t('faq.export.a') : t('faq.export.a.terminal'), group: t('faq.group.protection') },
    { id: 'hoody', q: t('faq.hoody.q'), a: t('faq.hoody.a'), group: t('faq.group.protection') },
    { id: 'undo', q: t('faq.undo.q'), a: t('faq.undo.a'), group: t('faq.group.protection') },
    { id: 'fromApp', q: t('faq.fromApp.q'), a: t('faq.fromApp.a'), group: t('faq.group.use') },
    { id: 'dotenv', q: t('faq.dotenv.q'), a: t('faq.dotenv.a'), group: t('faq.group.use') },
    { id: 'keyRights', q: t('faq.keyRights.q'), a: t('faq.keyRights.a'), group: t('faq.group.use') },
  ];
  return { items, byId: { vaultFor: items[0]!, showValue: items[1]!, valueInput: items[2]!, scope: items[3]!, encrypt: items[4]!, metadata: items[5]!, export: items[6]!, hoody: items[7]!, undo: items[8]!, fromApp: items[9]!, dotenv: items[10]!, keyRights: items[11]! } };
}
