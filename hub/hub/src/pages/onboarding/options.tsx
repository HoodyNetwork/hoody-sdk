// The first steps under the arrival card, in one list. Once the computer runs: every step (logic.ts NEXT), what the
// first question's answers name first. Before that: only the ones that work without a computer. The Hub app's install
// card stands below. Referrals is not among them: before a paid purchase that page can only say no. It stays in the menu.
import { useState } from 'react';
import { hostEnv, isFramed, isStandalone, useCan } from '@core';
import { Button, CHAT_SLOTS, ChatNames, Heading, lazyPanel, LinkRows, Stack, usePageLink, useStrings, type IconName, type LinkRow, type PixelSignName } from '@kit';
import { Area, ThingTiles } from '@kit/look';
import { links as ai } from '../ai/links';
import { links as bots } from '../bots/links';
import { links as computers } from '../computers/links';
import { links as domains } from '../domains/links';
import { links as guide } from '../guide/links';
import { links as keys } from '../keys/links';
import { links as mail } from '../mail/links';
import { links as programs } from '../programs/links';
import s from './arrival.module.css';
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

const SIGN: Readonly<Record<NextId, PixelSignName>> = {
  bot: 'bot', chat: 'chat', program: 'program', terminal: 'terminal', ai: 'ai', key: 'key', mail: 'mail', domains: 'web', guide: 'book',
};
/** This many tasks stand open; the rest is one press away. */
const FIRST = 6;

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
  const web = hostEnv().browserPage === true;
  const [all, setAll] = useState(false);
  const words = useStepWords();
  // 'find' means buying is switched on (data.ts). The terminal and the one-file Hub take no payment: there it is only a search.
  const findWord = t(web && !isStandalone() ? 'do.buy' : 'do.find');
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
      rows.push({ id, icon: ICON[id], label: id === 'domains' && domain === 'find' ? findWord : words[id], href: href[id], ...(id === 'chat' ? { note: <ChatNames text={t('tour.telegram', CHAT_SLOTS)} /> } : {}) });
    }
  } else if (account) {
    // Only what this person can finish now. An AI has nothing to work on before a computer runs, in the Hub or connected from outside.
    if (mailbox) rows.push({ id: 'mail', icon: ICON.mail, label: t('do.mail'), href: mail.newMailbox });
    if (domain) rows.push({ id: 'domains', icon: ICON.domains, label: domain === 'find' ? findWord : t('do.domains'), href: domain === 'find' ? domains.find : domains.list });
  }
  const ready = stage?.kind === 'ready';
  return (
    <>
      {/* The two reads that add a row come first: a row that arrived later would move the others under the finger. */}
      {!waiting && rows.length > 0 && (
        web ? (
          <Area title={t(ready ? 'next.title' : 'do.title')} sign={ready ? 'bolt' : 'clock'}
            action={rows.length > FIRST + 1 ? <Button variant="ghost" onPress={() => setAll(!all)}>{all ? t('next.fewer') : t('next.more', { n: rows.length - FIRST })}</Button> : undefined}>
            <div className={s.tasks}>
              <ThingTiles label={t(ready ? 'next.label' : 'do.title')} items={(all || rows.length <= FIRST + 1 ? rows : rows.slice(0, FIRST)).map((row) => ({
                id: row.id, sign: SIGN[row.id as NextId], name: row.label, href: row.href, ...(row.note ? { words: row.note } : {}),
              }))} />
            </div>
          </Area>
        ) : (
          <Stack gap={2}>
            <Heading sign={{ pixel: ready ? 'bolt' : 'clock' }}>{t(ready ? 'next.title' : 'do.title')}</Heading>
            <LinkRows label={t(ready ? 'next.label' : 'do.title')} rows={rows} />
          </Stack>
        )
      )}
      {/* Behind the same reads: standing there first, it was pushed down by the list. */}
      {account && !waiting && <InstallApp placement="home" />}
    </>
  );
}
