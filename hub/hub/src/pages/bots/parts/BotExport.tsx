import { ChatExport, useChatExport } from '@kit';
import { restartTarget } from '../data';
import { parseBotKey } from '../logic';

function chatOf(botKey: string, name: string) {
  const key = parseBotKey(botKey);
  // The Bot's own computer, once its address is known; the fixtures' atlas has one there too.
  const target = key && restartTarget(key.computerId);
  return target ? [{ target, kind: 'bot' as const, id: key.id, realm: key.realm, title: name, bot: name }] : [];
}

/** Export in the line on top of a Bot's chat. */
export function BotExport({ botKey, name }: { botKey: string; name: string }) {
  const chats = chatOf(botKey, name);
  return chats.length > 0 ? <ChatExport quiet chats={chats} /> : null;
}

/** The same in the Bot's menu: its entry (none while the computer's address is not known) and the window. */
export function useBotExport(botKey: string, name: string) {
  const chats = chatOf(botKey, name);
  const { open, label, exportWindow } = useChatExport(chats, { returnFocus: () => null });
  return { exportEntry: chats.length > 0 ? [{ id: 'export', label, icon: 'download' as const, opens: true, onAction: open }] : [], exportWindow };
}
