// The list of Bots and chats for the web's left menu and a phone. The terminal has its own menu, and below 80 columns it draws no page
// (a phone's list would need fewer), so nothing is drawn here.
import type * as Web from './menu';

export type { ChatsMenuProps, MenuFlags } from './menu';

export const ChatsMenu: typeof Web.ChatsMenu = () => <></>;
