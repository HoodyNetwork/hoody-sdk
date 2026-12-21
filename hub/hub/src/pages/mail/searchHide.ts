// What Jump to leaves out of the Email page now: every command for a key that can't read email, and every one but
// Open inbox while Email isn't offered to the account yet (each would land on the calm "not available yet" screen);
// Compose while the person's own sending is not part of their plan, held or reply-only (on every mailbox, a shared one
// included), the key can't send (or the account is paused), or
// there is no mailbox Compose could send from (none at all, or none this person may edit: Compose offers only those);
// New email address once every mailbox slot is used or changes are off (a paused account or a key without manage:
// Addresses keeps New mailbox off); New throwaway address with no mailbox to deliver to or changes off; Domains when
// custom domains are not included, Forwarding until it is released and allowed; Forwarding and Webhooks on a key
// limited to one realm (account-wide screens it cannot use).
import { useMailSummary } from '@core';
import type { SearchHide } from '@kit';
import { allows, heldEverywhere, limitState, parseSummary, sendingMode } from './logic';
import { mailNotYet, roleAllows, sharedToSendFrom, useMailCtx } from './parts/common';

/** Every command of the page manifest (page.ts `commands`; a test keeps the two in step). */
export const ALL_COMMANDS: readonly string[] = ['open', 'compose', 'newMailbox', 'addresses', 'throwaway', 'domains', 'forwarding', 'usage', 'senders', 'hooks'];

export default function useMailSearchHide(): SearchHide | null {
  // The page's own reads (shared with it): the plan, the key's rights with the account's state, every mailbox's role.
  const ctx = useMailCtx();
  const s = useMailSummary();
  // Known before the plan is read (a key without mail.read never reads it; an account not offered Email may not either).
  if (!ctx.canRead) return { hide: [], commands: ALL_COMMANDS };
  if (mailNotYet(ctx)) return { hide: [], commands: ALL_COMMANDS.filter((id) => id !== 'open') };
  const u = ctx.usage;
  // The plan not read (yet, or its read failed): what this key may never use is left out all the same; the rest waits
  // for the plan.
  if (!u) {
    const never = [...(ctx.canSend ? [] : ['compose']), ...(ctx.canManage ? [] : ['newMailbox', 'throwaway']), ...(ctx.realmLimited ? ['forwarding', 'hooks'] : [])];
    return never.length > 0 ? { hide: ctx.realmLimited ? ['/forwarding', '/hooks'] : [], commands: never } : null;
  }
  const sum = s.data === null ? null : parseSummary(s.data);
  const commands: string[] = [];
  const hide: string[] = [];
  const mode = sendingMode(u);
  // Mailboxes still reading (or not read): only the summary's word that there are none counts.
  const noneToSendFrom = ctx.mailboxes !== undefined && !ctx.mailboxes.some((m) => m.state === 'active' && roleAllows(m.role, 'edit'));
  // The person's own sending mode and holds count on every mailbox, one shared with them included (the API checks the
  // sender's own plan as well as the owner's). A mailbox shared with them still counts as one to send from when the
  // summary lists none of their own.
  // A hold leaves Compose when some mailbox is still free of it (heldEverywhere: the low-pool pause, with a shared one).
  const shared = sharedToSendFrom(ctx.mailboxes);
  if (!ctx.canSend || noneToSendFrom || mode === 'none' || mode === 'reply_only' || heldEverywhere(u, shared) || (!shared && sum?.mailboxes.length === 0)) commands.push('compose');
  const slots = u.items.get('max_mailboxes');
  if (limitState(slots) === 'full' || slots?.max === 0 || !ctx.canManage) commands.push('newMailbox');
  // A throwaway delivers to a mailbox: none yet, nothing to make one for (Addresses says "Create a mailbox first").
  if (sum?.mailboxes.length === 0 || !ctx.canManage) commands.push('throwaway');
  if (!allows(u, 'custom_domains_allowed')) {
    commands.push('domains');
    hide.push('/domains');
  }
  if (u.forwarding === 'off' || !allows(u, 'forwarding_allowed') || ctx.realmLimited) {
    commands.push('forwarding');
    hide.push('/forwarding');
  }
  if (ctx.realmLimited) {
    commands.push('hooks');
    hide.push('/hooks');
  }
  return { hide, commands };
}
