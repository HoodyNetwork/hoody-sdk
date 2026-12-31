// What is in the person's own menu: who they are and what they have, this Hub's own settings, then the ways out in named groups. What the
// wide bar shows beside the icon (Connect, the bell, GitHub) is not in it a second time. How it is drawn: kit/person/GroupMenu.tsx. Loaded
// by PersonMenu.tsx when the menu is first wanted, with the two windows its rows open. Web only.
import { useState, type RefObject } from 'react';
import type { Key } from 'react-aria-components';
import { HUB_FILE_NAME, hubFileUrl } from '@core';
import { lockNow, lockSettings } from '@core/shell';
import { chooseLanguage } from '@kit/chooseLanguage';
import type { IconName } from '@kit/icons';
import { hubLanguage, LANGUAGE_FLAGS, languageName } from '@kit/lang';
import { LookPicture, LookPopover } from '@kit/look/LookRow';
import type { PageManifest } from '@kit/page';
import { usePerf } from '@kit/perf';
import perfStrings from '@kit/perf.strings.en.json';
import { GroupMenu, GroupMenuGroup, GroupMenuHead, GroupMenuLine, GroupMenuPicture, GroupMenuRow, GroupMenuTile, GroupMenuUnder } from '@kit/person/GroupMenu';
import { LanguageMenu } from '@kit/pickers/LanguageMenu';
import languageStrings from '@kit/pickers/LanguageMenu.strings.en.json';
import { makeT, useStrings } from '@kit/strings';
import { Money } from '../bar/money';
import { bellCount, countText, initials, useShellData } from '../context';
import { OFFERED, type LookName } from '../looks';
import { NavCountProbe } from '../navCount';
import { usePageLink, useServedPage } from '../pageLinks';
import { useShellPrefs } from '../prefs';
import { HOODY_DOCS, HOODY_NEWS, HUB_REPO, SOCIAL } from '../publicLinks';
import shell from '../strings.en.json';
import { AccountThemes } from '../Switchers';
import { TopBarParts } from '../TopBarParts';
import type { PersonMenuProps } from './PersonMenu';
import strings from './strings.en.json';

type Window = 'language' | 'look';
export interface PersonBodyProps {
  place: PersonMenuProps['place'];
  /** Whether GitHub has a row: not while the bar shows its mark. */
  github: boolean;
  onOpenShortcuts: PersonMenuProps['onOpenShortcuts'] | undefined;
  board: PersonMenuProps['board'] | undefined;
  onWindow: (which: Window) => void;
}

/** Under the heading "Hoody" the names of the two places are enough; a screen reader hears them whole. */
const SHORT = { x: 'X', github: 'GitHub' } as const;

/** How many looks stand in the menu itself; the row above them opens them all. */
const PICTURES = 4;
/** The first looks, with the present one among them. */
const shown = (look: LookName): readonly LookName[] => {
  const first = OFFERED.slice(0, PICTURES);
  return first.includes(look) ? first : [...first.slice(0, -1), look];
};

/** Every row has an outline sign, so they read as one set; a page's solid mark stays with the left menu. */
const ICON: Readonly<Record<string, IconName>> = { keys: 'key', api: 'scripts', referrals: 'gift', notifications: 'bell', guide: 'guide', support: 'message' };

export function PersonBody({ place, github, onOpenShortcuts, board, onWindow }: PersonBodyProps) {
  const t = useStrings(strings);
  const h = useStrings(shell);
  const tp = useStrings(perfStrings);
  const lang = useStrings(languageStrings);
  const [replies, setReplies] = useState<number | null>(null);
  const data = useShellData();
  const prefs = useShellPrefs();
  const perf = usePerf();
  const account = usePageLink('account');
  const billing = usePageLink('billing');
  const guideLink = usePageLink('guide');
  const ai = usePageLink('ai');
  const keys = useServedPage('keys');
  const api = useServedPage('api');
  const referrals = useServedPage('referrals');
  const notifications = useServedPage('notifications');
  const guide = useServedPage('guide');
  const support = useServedPage('support');
  const bar = place === 'bar';
  const file = hubFileUrl();
  const page = (p: PageManifest | null, n?: number | null, capped?: boolean) => {
    if (!p) return null;
    const label = makeT(p.strings)(p.nav?.label ?? p.title);
    const count = n ? countText(n, capped) : null;
    return <GroupMenuRow id={`page-${p.id}`} icon={ICON[p.id] ?? p.nav?.icon ?? 'apps'} label={label} href={p.path} count={count} {...(count ? { name: h('nav.badge.unread', { name: label, count }) } : {})} />;
  };
  const onAction = (k: Key) => {
    if (k === 'signout') data.signOut?.();
    else if (k === 'language' || k === 'look') onWindow(k);
    else if (k === 'lock') lockNow();
    else if (k === 'keys') onOpenShortcuts?.();
    else if (k === 'board') board?.onPress();
  };
  return (
    <>
      {data.account && (
        <GroupMenuHead letters={initials(data.account.name)} name={data.account.name}>
          {data.account.detail && <GroupMenuLine>{data.account.detail}</GroupMenuLine>}
          <Money>{({ wallet }) => wallet && <GroupMenuLine>{t('balance', { amount: wallet })}</GroupMenuLine>}</Money>
        </GroupMenuHead>
      )}
      <GroupMenu label={h('top.account')} onAction={onAction}>
        <GroupMenuGroup as="pair" title={t('you')}>
          {account && <GroupMenuRow id="settings" icon="account" label={h('account.settings')} href={account.href} />}
          {billing && <GroupMenuRow id="billing" icon="wallet" label={h('account.billing')} href={billing.href} />}
          {!bar && page(notifications, bellCount(data), data.unreadCapped)}
        </GroupMenuGroup>
        <GroupMenuGroup as="tiles" title={t('hub')} choose="one" chosen={[prefs.choice]}
          onChoose={([k]) => { if (k === 'light' || k === 'dark' || k === 'system') prefs.setTheme(k); }}>
          <GroupMenuTile id="light" icon="sun" label={h('theme.light')} />
          <GroupMenuTile id="dark" icon="moon" label={h('theme.dark')} />
          <GroupMenuTile id="system" icon="devices" label={h('theme.system')} />
        </GroupMenuGroup>
        {OFFERED.length > 1 && <GroupMenuRow id="look" icon="sliders" label={h('account.style')} name={h('account.style')} value={h(`look.${prefs.look}`)} />}
        {OFFERED.length > 1 && (
          <GroupMenuGroup as="pictures" label={t('looks')} choose="one" chosen={[prefs.look]} onChoose={([k]) => { if (k !== undefined) prefs.setLook(k as LookName); }}>
            {shown(prefs.look).map((name) => (
              <GroupMenuPicture key={name} id={name} label={h(`look.${name}`)}><LookPicture look={name} theme={prefs.theme} /></GroupMenuPicture>
            ))}
          </GroupMenuGroup>
        )}
        <AccountThemes />
        <GroupMenuRow id="language" flag={LANGUAGE_FLAGS[hubLanguage()]} label={h('account.language')} value={languageName(hubLanguage())}
          name={lang('language.named', { name: languageName(hubLanguage()) })} />
        <GroupMenuGroup label={tp('perf.label')} choose="each" chosen={perf.on ? ['perf'] : []} onChoose={(on) => perf.set(on.has('perf'))}>
          <GroupMenuRow id="perf" icon="bolt" label={tp('perf.label')} isOn={perf.on} />
        </GroupMenuGroup>
        {board && <GroupMenuRow id="board" icon="board" label={board.label} />}
        <GroupMenuGroup second title={t('developers')}>
          {page(keys)}
          {page(api)}
          <GroupMenuRow id="sdk" icon="extension" label={t('sdk')} href={HUB_REPO} out />
          {ai && <GroupMenuRow id="ai-accounts" icon="ai" label={h('account.ai')} href={`${ai.href}/models?section=accounts`} />}
          {!bar && guideLink && <GroupMenuRow id="connect" icon="link" label={h('account.connect')} href={`${guideLink.href}#connect`} />}
          {place === 'phone' && ai && <GroupMenuRow id="own-github" icon="github" label={h('account.ownGithub')} href={`${ai.href}/connections`} />}
        </GroupMenuGroup>
        <GroupMenuGroup title={t('help')}>
          <GroupMenuRow id="docs" icon="book" label={t('docs')} href={HOODY_DOCS} out />
          {page(guide)}
          {page(support, replies)}
          <GroupMenuRow id="keys" icon="command" label={h('account.shortcuts')} shortcut="?" />
        </GroupMenuGroup>
        <GroupMenuGroup as="line" title={t('hoody')}>
          <GroupMenuRow id="news" icon="sparkle" label={t('news')} href={HOODY_NEWS} out />
          {SOCIAL.filter((x) => x.id !== 'github' || github).map((x) => <GroupMenuRow key={x.id} id={`social-${x.id}`} icon={x.icon} label={SHORT[x.id]} name={h(x.label)} href={x.href} out />)}
          {page(referrals)}
        </GroupMenuGroup>
        <GroupMenuGroup as="foot" button={file !== null} label={t('leave')}>
          {lockSettings() && <GroupMenuRow id="lock" icon="lock" label={h('lock.now')} />}
          <GroupMenuRow id="signout" icon="logout" label={h('account.signOut')} isDisabled={!data.signOut} />
          {file && <GroupMenuRow id="file" icon="download" label={t('file')} href={file} download={HUB_FILE_NAME} />}
        </GroupMenuGroup>
      </GroupMenu>
      {!bar && <GroupMenuUnder><TopBarParts /></GroupMenuUnder>}
      {support && <NavCountProbe page={support} onTotal={setReplies} />}
    </>
  );
}

export interface PersonWindowsProps {
  anchor: RefObject<HTMLButtonElement | null>;
  which: Window | null;
  onClose: () => void;
  placement: 'top start' | 'bottom end';
}

/** What the rows Language and Look open, at the menu's own button once the menu has closed. */
export function PersonWindows({ anchor, which, onClose, placement }: PersonWindowsProps) {
  const change = (open: boolean) => { if (!open) onClose(); };
  return (
    <>
      <LanguageMenu trigger={null} anchor={anchor} isOpen={which === 'language'} onOpenChange={change} onChange={chooseLanguage} placement={placement} />
      <LookPopover anchor={anchor} isOpen={which === 'look'} onOpenChange={change} placement={placement} />
    </>
  );
}
