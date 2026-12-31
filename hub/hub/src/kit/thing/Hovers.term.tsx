// The cards of a Bot, a realm and a mailbox in the terminal: nothing hovers there. The words stay as the page draws them.
import type * as Web from './Hovers';

export type { NamedHoverProps } from './Hovers';

/** Terminal BotHover: the words alone. */
export const BotHover: typeof Web.BotHover = ({ children }) => <>{children}</>;

/** Terminal RealmHover: the words alone. */
export const RealmHover: typeof Web.RealmHover = ({ children }) => <>{children}</>;

/** Terminal MailboxHover: the words alone. */
export const MailboxHover: typeof Web.MailboxHover = ({ children }) => <>{children}</>;
