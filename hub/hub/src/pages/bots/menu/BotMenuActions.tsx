import { useCore } from '@core';
import { ActionMenu, showToast, useCopyEntry, useGo, useStrings, type MenuList } from '@kit';
import type { RefObject } from 'react';
import { useBots, useComputers, useLinkUrls } from '../data';
import { botLinks } from '../links';
import { useBotLogs, useComputerGoes } from '../parts/Bits.pure';
import strings from '../strings.en.json';
import { botActions } from './actions';
import { manageBotsHref } from './manage';
import { pinBot, useBotPins } from './places';

export interface BotMenuActionsProps {
  botKey: string;
  anchor: RefObject<Element | null>;
  onClose: () => void;
}

/** Mount only for the pressed row. The ordinary Bot routes own Settings, Stop and Delete,
 * including their capability checks, outcomes and confirmation targets. */
export function BotMenuActions({ botKey, anchor, onClose }: BotMenuActionsProps) {
  const { account, realm } = useCore();
  const t = useStrings(strings);
  const copyEntry = useCopyEntry();
  const go = useGo();
  const computers = useComputers();
  const bots = useBots();
  const urls = useLinkUrls();
  const computerGoes = useComputerGoes();
  const botLogs = useBotLogs();
  const pinned = useBotPins().includes(botKey);
  const row = bots.data?.find((r) => r.key === botKey);
  const computerOf = (id: string) => computers.data?.find((c) => c.id === id);
  const { rowMenu } = botActions({
    t, copyEntry, go, urls, computerGoes, botLogs, computerOf, webCards: false,
    select: (key) => go(botLinks.item(key)),
    pin: {
      id: 'pin', label: t(pinned ? 'menu.unpin' : 'menu.pin'),
      onAction: () => {
        if (!pinBot(account, realm, botKey, !pinned)) {
          // noDetails: the browser refused a local preference, with no server response.
          showToast({ title: t('menu.pinFailed'), tone: 'warn' });
        }
      },
    },
  });
  const loading = bots.isPending || computers.isPending || computers.data?.some((c) => c.reading);
  const items: MenuList = row && !row.locked ? rowMenu(row) : [
    { id: 'unavailable', label: t(row?.locked ? 'row.locked' : loading ? 'list.checking' : 'bot.loadError'), isDisabled: true, onAction: () => undefined },
    { id: 'manage', label: t('menu.manage'), onAction: () => go(manageBotsHref) },
  ];
  return (
    <ActionMenu trigger={null} anchor={anchor} isOpen onOpenChange={(open) => { if (!open) onClose(); }}
      title={row?.name} titleIsData label={row?.name ?? t('title')} items={items} />
  );
}
