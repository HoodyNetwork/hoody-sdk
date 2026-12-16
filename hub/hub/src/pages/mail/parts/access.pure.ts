// Why a change or a send is off for this session: the account's own state first (frozen or being deleted: the person's
// sign-in is fine, the account takes no changes), then a key without the right. One order on every Email screen; the
// words are short (a button's reason), and the paused band (StoppedBand) says the rest with the way to support.
// A pure module, so the page anatomy rule follows each call to the words it can show.
import type { Translate } from '@kit';
import type strings from '../strings.en.json';

type T = Translate<typeof strings>;
type Stopped = 'frozen' | 'purging' | undefined;

/** Why a change is off for this session, or undefined while changes may go. */
export function manageOff(t: T, ctx: { readonly canManage: boolean; readonly stopped: Stopped }): string | undefined {
  if (ctx.stopped === 'frozen') return t('account.stopped.why.frozen');
  if (ctx.stopped === 'purging') return t('account.stopped.why.purging');
  if (!ctx.canManage) return t('tok.manage');
  return undefined;
}

/** Why sending is off for this session, in the same order as manageOff: the account's state, then the key. */
export function sendOff(t: T, ctx: { readonly canSend: boolean; readonly stopped: Stopped }): string | undefined {
  if (ctx.stopped === 'frozen') return t('account.stopped.why.frozen');
  if (ctx.stopped === 'purging') return t('account.stopped.why.purging');
  if (!ctx.canSend) return t('tok.send');
  return undefined;
}
