import { botKeyOf, computerHref, computerSel } from '@core';
import { askOn, focusAskDock, useAskDock } from '@kit/ask';
import { cx } from '@kit/controls/Button';
import { ComputerHover } from '@kit/controls/ComputerHover';
import { isApplePlatform, Shortcut } from '@kit/controls/Kbd';
import { useComputerStateWord } from '@kit/data/ComputerRow';
import { ShutOutNote } from '@kit/data/ShutOut';
import { Icon } from '@kit/icons';
import { useKeyshortcuts } from '@kit/keyshortcuts';
import { Popover } from '@kit/overlays/Popover';
import { makeT, useStrings } from '@kit/strings';
import { BotHover } from '@kit/thing/Hovers';
import { Button, Link } from 'react-aria-components';
import { useAskActivityLabel, useAskWaiting } from '../ask';
import { warmAsk } from './askWarm';
import { bellCount, countText, shownStateOf, useShellData } from './context';
import { botHref, chatTail, useMenuChats, usePanelWaiting, useUnanswered } from './menuWork';
import { usePageLink, useServedPage } from './pageLinks';
import { PixelSign } from '@kit';
import type { ReactNode } from 'react';
import { useGo } from '@kit/nav';
import glance from '@kit/layouts/anatomy/strings.en.json';
import words from './navigation/strings.en.json';
import strings from './strings.en.json';
import s from './TopBar.module.css';

function RunningRows({ close, label }: { close: () => void; label: string }) {
  const t = useStrings(strings);
  const n = useStrings(words);
  const ask = useAskDock();
  const ai = usePageLink('ai');
  const data = useShellData();
  const computer = data.computers.find((c) => c.id === data.computerId);
  const chats = useMenuChats().filter((r) => r.active);
  const keys = useKeyshortcuts<HTMLButtonElement>(isApplePlatform() ? 'Meta+J' : 'Control+J');
  return <div className={s.rows}>
    {ai && chats.map((chat) => (
      <Link key={chat.tail} href={ai.href + chat.tail} onPress={close} className={s.statusRow}>
        <PixelSign name="chat" size={18} /><bdi>{chat.title}</bdi>
      </Link>
    ))}
    {ai && <Link href={ai.href} onPress={close} onFocus={warmAsk} onHoverStart={warmAsk} className={s.statusRow}>
      <PixelSign name="ai" size={18} />
      <span>{computer ? n('fullAIOn', { name: computer.name }) : n('fullAI')}<small>{label}</small></span>
    </Link>}
    {askOn() && <Button ref={keys} className={s.statusRow} onPress={() => {
      close();
      if (ask.isOpen) requestAnimationFrame(focusAskDock);
      else ask.open();
    }} onFocus={warmAsk} onHoverStart={warmAsk}>
      <Icon name="panel-right" size="sm" />{t('top.openPanel')} <Shortcut keys="Mod+J" aria-hidden />
    </Button>}
  </div>;
}

function Unanswered({ close }: { close: () => void }) {
  const t = useStrings(strings);
  const { silent: count, shut } = useUnanswered();
  return <>
    {count > 0 && <div className={s.unanswered}>{t('top.noAnswer', { count })}</div>}
    {shut.length > 0 && <div className={s.unanswered}><ShutOutNote computers={shut} onFollow={close} /></div>}
  </>;
}

const LIMIT = 8;

export function FrameStatus({ phone, search, onFollow }: { phone: boolean; search: ReactNode; onFollow?: () => void }) {
  const t = useStrings(strings);
  const g = useStrings(glance);
  const go = useGo();
  const data = useShellData();
  const ask = useAskDock();
  const keys = useKeyshortcuts<HTMLButtonElement>(isApplePlatform() ? 'Meta+J' : 'Control+J');
  const panel =usePanelWaiting(useAskWaiting()) && askOn();
  const { activity, label } = useAskActivityLabel();
  const bots = useServedPage('bots');
  const inbox = usePageLink('notifications');
  const ai = usePageLink('ai');
  const computers = usePageLink('computers');
  const word = useComputerStateWord();
  const computer = data.computers.find((c) => c.id === data.computerId);
  const runs = activity?.running ?? 0;
  const running = runs > 0 && computer?.name ? t('top.running', { count: runs, name: computer.name }) : '';

  const botRows = bots ? (data.botsNeedingYou ?? []).map((b) => {
    const key = botKeyOf(b.computerId, b.realm, b.id);
    return { key, href: botHref(bots.path, key, b.realm, data.realmId), name: b.name, computer: b.computerName, elsewhere: b.elsewhere?.realm };
  }) : [];
  const chats = (data.waitingChats ?? []).flatMap((chat) => {
    const tail = chatTail(chat);
    return ai && tail ? [{ href: ai.href + tail, title: chat.title || t('top.ask'), elsewhere: chat.elsewhere }] : [];
  });
  const failed = computers ? data.computers.filter((c) => shownStateOf(c) === 'failed') : [];
  const count = botRows.length + chats.length + Number(panel) + failed.length;
  const capped = botRows.length > 0 && (data.botsWaitingAtLeast || data.botsWaiting !== botRows.length);
  const unread = inbox ? bellCount(data) : undefined;
  const notifications = t('top.notifications');
  const bell = unread !== undefined ? t('top.notificationsCount', { count: data.unreadCapped ? countText(unread, true) : unread }) : notifications;
  const needs = t('top.needs', { count });
  const shown = needs.replace(String(count), countText(count, capped));
  const spoken = capped ? g('glance.atLeast', { value: needs }) : needs;
  const moreBots = (botRows.length > LIMIT || !inbox) && bots;
  const moreHref = moreBots ? moreBots.path : inbox?.href ?? computers?.href ?? ai?.href;

  const bellContents = <>
    <span className={s.bellIcon} aria-hidden="true">
      <Icon name="bell" />

    </span>
    {unread !== undefined && <span aria-hidden="true">{countText(unread, data.unreadCapped)}</span>}
  </>;
  const attention = count > 0 && <Popover label={spoken} placement="bottom end" flush phone="sheet" trigger={
      <Button className={s.status} aria-label={spoken}>
        <span className={s.orange} aria-hidden="true" />
        {onFollow ? shown : <>
          <span className={s.needsWords}>{shown}</span>
          <span className={s.needsNumber}>{countText(count, capped)}</span>
        </>}
      </Button>
    }>
      {(dismiss) => {
        const close = () => { dismiss(); onFollow?.(); };
        return <div className={s.rows}>
        {[
          ...botRows.slice(0, LIMIT).map((b) => <BotHover key={b.href} bot={b.key}><Link className={s.statusRow} href={b.href} onPress={close}>
            <PixelSign name="bot" size={18} /><span><bdi>{b.name}</bdi><small><bdi>{b.computer}</bdi>{b.elsewhere && <> · <bdi>{b.elsewhere}</bdi></>}</small></span>
          </Link></BotHover>),
          ...chats.slice(0, LIMIT).map((chat) => <Link key={chat.href} className={s.statusRow} href={chat.href} onPress={close}>
            <PixelSign name="chat" size={18} />{chat.elsewhere ? <span><bdi>{chat.title}</bdi><small><bdi>{chat.elsewhere}</bdi></small></span> : <bdi>{chat.title}</bdi>}
          </Link>),
          ...(panel ? [<Button key="panel" className={s.statusRow} onPress={() => {
            close();
            if (ask.isOpen) requestAnimationFrame(focusAskDock);
            else ask.open();
          }}><PixelSign name="ai" size={18} />{t('top.ask')}</Button>] : []),
          ...failed.slice(0, LIMIT).map((c) => <ComputerHover key={c.id} id={c.id} name={c.name}><Link href={computerHref(computerSel(c))} className={s.statusRow} onPress={close}>
            <PixelSign name="computer" size={18} /><bdi>{c.name}</bdi><span className={s.figure}>{word('failed')}</span>
          </Link></ComputerHover>),
        ].slice(0, LIMIT)}
        {count > LIMIT && moreHref && <Link className={s.statusRow} href={moreHref} onPress={close}>
          {moreBots ? makeT(moreBots.strings)(moreBots.nav?.label ?? moreBots.title) : inbox ? notifications : t('bottom.more')}
          <span className={s.figure}>{t('announce.more', { count: count - LIMIT })}</span>
        </Link>}
        {data.computersRead === 'unknown' ? <div className={s.unanswered}>{t('top.computerNotLoaded')}</div> :
          bots && <Unanswered close={close} />}
        {inbox && <Link className={s.statusRow} href={inbox.href} onPress={close}>
          <PixelSign name="bell" size={18} />{t('top.allNotifications')}
          {unread !== undefined && <span className={s.figure}>{countText(unread, data.unreadCapped)}</span>}
        </Link>}
      </div>;
      }}
    </Popover>;
  if (onFollow) return attention;
  return <>
    {running && (ai || askOn()) && <Popover label={running} placement="bottom end" flush phone="sheet" trigger={
      <Button className={cx(s.status, s.runSlot)} aria-label={running}>
        <span className={s.green} aria-hidden="true" />
        <span className={s.runWords}>{running}</span><span className={s.runNumber}>{runs}</span>
      </Button>
    }>
      {(close) => <RunningRows close={close} label={label} />}
    </Popover>}
    {!phone && attention}
    {askOn() && <Button ref={keys} className={s.status} aria-pressed={ask.isOpen}
      onPress={ask.toggle} onHoverStart={warmAsk} onFocus={warmAsk} onPressStart={warmAsk}>
      <PixelSign name="chat" size={18} />{t('top.ask')}
    </Button>}
    {search}
    {inbox && <Button className={cx(s.status, s.inbox)} aria-label={bell} onPress={() => go(inbox.href)}>
      {bellContents}
    </Button>}
  </>;
}
