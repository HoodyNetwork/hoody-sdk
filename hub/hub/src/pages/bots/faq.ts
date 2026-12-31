// The Bots page's questions: the list lists them as its "Questions" section, and the empty list, the Link tab, the
// link drawers, the chat-app setup and the Settings drawer link to single answers. They stand in three groups: the Bot itself,
// its link and keys, its chat apps. saveHtml says what the chat page's saved file is (Save as HTML: the Link tab's chat page
// row, a new key's codes). The decision text (the Auto-approve confirms, revoke and delete dialogs, outcome notices) stays where
// the person decides. The key count in the answers is the one logic.ts enforces (KEYS_MAX); faq.test.ts fails when they
// part. The call limits stand at their fields. `group` stands last: the search list reads id, q and a in this order.
import type { FaqItem, Translate } from '@kit';
import type strings from './strings.en.json';

type T = Translate<typeof strings>;

/** `places`: the open Bot's own places, so an answer that names one leads there. Without a Bot no answer has a way. */
export function pageFaq(t: T, places?: { apps: string; helpers: string }): {
  items: FaqItem[];
  byId: Record<'whatIsBot' | 'runsOn' | 'models' | 'autoApprove' | 'linkKeys' | 'corsLimits' | 'saveHtml' | 'chatOwner' | 'groupChats' | 'telegramPrivacy' | 'cost' | 'laptopOff' | 'paused' | 'undo', FaqItem>;
} {
  const items: FaqItem[] = [
    { id: 'whatIsBot', q: t('faq.whatIsBot.q'), a: t('faq.whatIsBot.a'), group: t('faq.group.bot') },
    { id: 'runsOn', q: t('faq.runsOn.q'), a: t('faq.runsOn.a'), group: t('faq.group.bot') },
    { id: 'models', q: t('faq.models.q'), a: t('faq.models.a'), ...(places ? { action: { label: t('workers.title'), href: places.helpers } } : {}), group: t('faq.group.bot') },
    { id: 'autoApprove', q: t('faq.autoApprove.q'), a: t('faq.autoApprove.a'), group: t('faq.group.bot') },
    { id: 'linkKeys', q: t('faq.linkKeys.q'), a: t('faq.linkKeys.a'), group: t('faq.group.link') },
    { id: 'corsLimits', q: t('faq.corsLimits.q'), a: t('faq.corsLimits.a'), group: t('faq.group.link') },
    { id: 'saveHtml', q: t('faq.saveHtml.q'), a: t('faq.saveHtml.a'), group: t('faq.group.link') },
    { id: 'chatOwner', q: t('faq.chatOwner.q'), a: t('faq.chatOwner.a'), ...(places ? { action: { label: t('tab.apps'), href: places.apps } } : {}), group: t('faq.group.apps') },
    { id: 'groupChats', q: t('faq.groupChats.q'), a: t('faq.groupChats.a'), group: t('faq.group.apps') },
    { id: 'telegramPrivacy', q: t('faq.telegramPrivacy.q'), a: t('faq.telegramPrivacy.a'), group: t('faq.group.apps') },
    { id: 'cost', q: t('faq.cost.q'), a: t('faq.cost.a'), group: t('faq.group.bot') },
    { id: 'laptopOff', q: t('faq.laptopOff.q'), a: t('faq.laptopOff.a'), group: t('faq.group.bot') },
    { id: 'paused', q: t('faq.paused.q'), a: t('faq.paused.a'), group: t('faq.group.bot') },
    { id: 'undo', q: t('faq.undo.q'), a: t('faq.undo.a'), group: t('faq.group.bot') },
  ];
  return {
    items,
    byId: {
      whatIsBot: items[0]!,
      runsOn: items[1]!,
      models: items[2]!,
      autoApprove: items[3]!,
      linkKeys: items[4]!,
      corsLimits: items[5]!,
      saveHtml: items[6]!,
      chatOwner: items[7]!,
      groupChats: items[8]!,
      telegramPrivacy: items[9]!,
      cost: items[10]!,
      laptopOff: items[11]!,
      paused: items[12]!,
      undo: items[13]!,
    },
  };
}
