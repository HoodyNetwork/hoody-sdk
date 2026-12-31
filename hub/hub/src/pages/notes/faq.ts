// The questions behind the "?" of Notes. Each answer was read off the Notes program: who a request acts as and who may read,
// the trash and its 30 days, what a restore keeps, what a note can hold and do (parts/NoteIntro.tsx says the same four things), and the command an agent gets (logic.ts agentCommand).
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

export const pageFaq = (t: Translate<typeof strings>): { items: FaqItem[] } => ({ items: [
  { id: 'can', q: t('faq.can.q'), a: t('faq.can.a'), group: t('faq.group.write') },
  { id: 'agent', q: t('faq.agent.q'), a: t('faq.agent.a'), group: t('faq.group.write') },
  { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.write') },
  { id: 'who', q: t('faq.who.q'), a: t('faq.who.a'), group: t('faq.group.share') },
  { id: 'readOnly', q: t('faq.readOnly.q'), a: t('faq.readOnly.a'), group: t('faq.group.share') },
  { id: 'passwords', q: t('faq.passwords.q'), a: t('faq.passwords.a'), group: t('faq.group.share') },
  { id: 'where', q: t('faq.where.q'), a: t('faq.where.a'), group: t('faq.group.keep') },
  { id: 'older', q: t('faq.older.q'), a: t('faq.older.a'), group: t('faq.group.keep') },
  { id: 'deleted', q: t('faq.deleted.q'), a: t('faq.deleted.a'), group: t('faq.group.keep') },
  { id: 'takeOut', q: t('faq.takeOut.q'), a: t('faq.takeOut.a'), group: t('faq.group.keep') },
  { id: 'computerGone', q: t('faq.computerGone.q'), a: t('faq.computerGone.a'), group: t('faq.group.keep') },
] });
