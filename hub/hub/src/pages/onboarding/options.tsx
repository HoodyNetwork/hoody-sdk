// The first steps under the arrival card, in one list. Once the computer runs: every step (logic.ts NEXT), what the
// first question's answers name first. Before that: only the ones that work without a computer. The Hub app's install
// card stands below. Referrals is not among them: before a paid purchase that page can only say no. It stays in the menu.
import { isFramed, useCan } from '@core';
import { CHAT_SLOTS, ChatNames, Heading, lazyPanel, LinkRows, Stack, usePageLink, useStrings, type IconName, type LinkRow } from '@kit';
import { links as ai } from '../ai/links';
import { links as bots } from '../bots/links';
import { links as computers } from '../computers/links';
import { links as domains } from '../domains/links';
import { links as guide } from '../guide/links';
import { links as keys } from '../keys/links';
import { links as mail } from '../mail/links';
import { links as programs } from '../programs/links';
import { useOptions } from './data';
import { FIRST_GOAL_NEXT, NEXT_PAGE, nextActions, promoted, type NextId, type Stage } from './logic';
import strings from './strings.en.json';

// An offer: the page is whole without it.
const InstallApp = lazyPanel(() => import('@shell/install/InstallApp'), 'InstallApp', { failed: 'nothing' });

const ICON: Readonly<Record<NextId, IconName>> = {
  bot: 'bot',
  chat: 'message',
  program: 'programs',
  terminal: 'terminal',
  ai: 'sparkle',
  key: 'key',
  mail: 'mail',
  domains: 'globe',
  guide: 'guide',
};

const NO_PICKS: readonly string[] = [];

/** What each first step is called, in one place: this list's rows, and the same step on Home's "Start here" card. */
export function useStepWords(): Readonly<Record<NextId, string>> {
  const t = useStrings(strings);
  return {
    bot: t('next.bot'),
    chat: t('next.chat'),
    program: t('next.program'),
    terminal: t('next.terminal'),
    ai: t('do.ai'),
    key: t('next.key'),
    mail: t('do.mail'),
    domains: t('do.domains'),
    guide: t('next.guide'),
  };
}

/** The first steps as one list of large rows, then the app install card. `picks` are the first question's answers. */
export function Opportunities({ stage, picks = NO_PICKS }: { stage?: Stage; picks?: readonly string[] }) {
  const t = useStrings(strings);
  const words = useStepWords();
  const mayAct = useCan('account');
  const account = mayAct && !isFramed();
  const canRead = useCan('mail.read');
  const canManage = useCan('mail.manage');
  const pages: Readonly<Record<string, unknown>> = {
    ai: usePageLink('ai'),
    bots: usePageLink('bots'),
    computers: usePageLink('computers'),
    domains: usePageLink('domains'),
    guide: usePageLink('guide'),
    keys: usePageLink('keys'),
    mail: usePageLink('mail'),
    programs: usePageLink('programs'),
  };
  const { mailbox, domain, waiting } = useOptions(account && !!pages[NEXT_PAGE.mail] && canRead && canManage, account && !!pages[NEXT_PAGE.domains]);

  const rows: LinkRow[] = [];
  if (stage?.kind === 'ready') {
    const href: Readonly<Record<NextId, string>> = {
      bot: bots.newBot(),
      chat: bots.list,
      program: programs.list,
      terminal: computers.item(stage.computer.handle),
      ai: ai.connect(),
      key: keys.create,
      mail: mail.newMailbox,
      domains: domain === 'find' ? domains.find : domains.list,
      guide: guide.guide,
    };
    const ids = nextActions({ stage, served: (p) => !!pages[p], mayAct, account, mailbox, domain: !!domain });
    for (const id of promoted<NextId>(ids, picks, FIRST_GOAL_NEXT)) {
      rows.push({ id, icon: ICON[id], label: id === 'domains' && domain === 'find' ? t('do.find') : words[id], href: href[id], ...(id === 'chat' ? { note: <ChatNames text={t('tour.telegram', CHAT_SLOTS)} /> } : {}) });
    }
  } else if (account) {
    // Models & keys needs a running computer. The Guide's AI connection instructions work before one exists.
    if (pages.guide) rows.push({ id: 'ai', icon: ICON.ai, label: t('do.aiGuide'), href: guide.door('ai') });
    if (mailbox) rows.push({ id: 'mail', icon: ICON.mail, label: t('do.mail'), href: mail.newMailbox });
    if (domain) rows.push({ id: 'domains', icon: ICON.domains, label: t(domain === 'find' ? 'do.find' : 'do.domains'), href: domain === 'find' ? domains.find : domains.list });
  }
  const ready = stage?.kind === 'ready';
  return (
    <>
      {/* The two reads that add a row come first: a row that arrived later would move the others under the finger. */}
      {!waiting && rows.length > 0 && (
        <Stack gap={2}>
          <Heading>{t(ready ? 'next.title' : 'do.title')}</Heading>
          <LinkRows label={t(ready ? 'next.label' : 'do.title')} rows={rows} />
        </Stack>
      )}
      {/* Behind the same reads: standing there first, it was pushed down by the list. */}
      {account && !waiting && <InstallApp placement="home" />}
    </>
  );
}
