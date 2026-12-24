// The unread emails of a folder, for "Mark all read": the API marks named emails only, so they are read first, one
// mailbox after another (a list of every mailbox at once can be refused as too long), and then sent like any other
// selection (MailList runBulk). Reads only.
import { api, type Ctx } from '@core';
import type { MsgRef } from '../data';
import { dataOf, parseMessage, parsePaged, type Folder, type MessageRow } from '../logic';
import { routes } from '../routes';

/** The API's largest page. */
const PAGE = 100;
/** The most pages one press reads (10,000 emails). What is left keeps its number on the button, for the next press. */
export const MARK_ALL_PAGES = 100;

/** Every unread email of `folder` in these mailboxes, newest first in each, as runBulk takes a selection. Throws what a
 *  read failed with: nothing was changed then. `ctx`: the account that pressed; every read is made as that one. */
export async function unreadMessages(mailboxes: readonly string[], folder: Folder, ctx: Ctx): Promise<{ ref: MsgRef; row: MessageRow }[]> {
  const found = new Map<string, { ref: MsgRef; row: MessageRow }>();
  let pages = 0;
  for (const mailbox of mailboxes) {
    let cursor: string | undefined;
    const asked = new Set<string>();
    do {
      if (pages++ >= MARK_ALL_PAGES) return [...found.values()];
      const raw = await api(routes.messages, { query: { mailbox_id: mailbox, folder, unread: 'true', limit: String(PAGE), ...(cursor === undefined ? {} : { cursor }) }, ctx });
      const page = parsePaged(dataOf(raw), parseMessage);
      if (!page) throw new Error('mail: unread emails not readable');
      // Only what is asked for is ever sent: an unread email of this folder.
      for (const m of page.items) if (m.unread && m.folder === folder) found.set(m.key, { ref: { mb: m.mailboxId, mid: m.messageId }, row: m });
      cursor = page.next ?? undefined;
      // An answer that repeats itself ends the list here.
      if (cursor !== undefined && asked.has(cursor)) break;
      if (cursor !== undefined) asked.add(cursor);
    } while (cursor !== undefined);
  }
  return [...found.values()];
}
