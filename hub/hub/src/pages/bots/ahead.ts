// What a Bot's page reads first, while the person still points at its link (shell/ahead.tsx): the same reads as the page's own, so its
// first render finds the Bot and its messages.
import { useBots, useBotView, useComputers, useLog } from './data';
import { parseBotKey } from './logic';

const botOf = (hash: string): string | undefined => {
  const sel = new URLSearchParams(hash.split('?')[1] ?? '').get('sel') ?? undefined;
  return parseBotKey(sel) ? sel : undefined;
};

export function BotAhead({ hash }: { hash: string }) {
  const key = botOf(hash);
  useComputers();
  useBots();
  useBotView(key);
  useLog(key, { poll: false });
  return null;
}
