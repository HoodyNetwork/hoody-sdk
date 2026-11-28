// A delete that may have gone through for a computer the list no longer shows (it was deleted, then the answer was
// lost and the page reloaded, or it moved out of this realm). Its row is gone, so the delete dialog that carries its
// band cannot open: the page shows the band itself, by the computer id the hold captured, with the same Check again
// (the computer's own 404 on the base host, computerGone) and the same warned Stop tracking. One band at a time, this
// tab's own holds first: when it is settled the next one shows.
import { heldChanges, useChangesVersion, useShownRealm, type HeldChange } from '@core';
import { HeldBand, useStrings } from '@kit';
import { useMemo } from 'react';
import { computerGone, heldBy, useRemove, useRemoveExpired } from '../data';
import strings from '../strings.en.json';
import { useRunner } from './runner';

const computerOf = (h: HeldChange): string | undefined => {
  const id = (h.identity as { computer?: unknown } | null)?.computer;
  return typeof id === 'string' && id !== '' ? id : undefined;
};
const sentBy = (h: HeldChange): 'remove' | 'removeExpired' | undefined =>
  heldBy('removeExpired', h) === 'self' ? 'removeExpired' : heldBy('remove', h) === 'self' ? 'remove' : undefined;

/** The held deletes whose computer is not in `listed` (undefined while the list is not read: none), this tab's own
 *  first, each computer once, with the change that sent it (undefined: another page's). Only the holds the band's
 *  runner can act on: those of the realm shown (`realm`, the same filter as useRunner), so a hold filed in another
 *  realm never takes the one band slot and hides this realm's. */
export function unlistedDeletes(listed: readonly string[] | undefined, realm: string): { id: string; change: 'remove' | 'removeExpired' | undefined }[] {
  if (!listed) return [];
  const shown = new Set(listed);
  const out = new Map<string, 'remove' | 'removeExpired' | undefined>();
  for (const h of heldChanges('computer.remove', { realm })) {
    const id = computerOf(h);
    if (id === undefined || shown.has(id)) continue;
    const change = sentBy(h);
    if (!out.has(id) || (out.get(id) === undefined && change !== undefined)) out.set(id, change);
  }
  return [...out].map(([id, change]) => ({ id, change })).sort((a, b) => Number(a.change === undefined) - Number(b.change === undefined));
}

export function HeldDeletes({ listed, onDone }: { listed: readonly string[] | undefined; onDone: () => void }) {
  const version = useChangesVersion();
  const realm = useShownRealm();
  // "Not read" and an empty list are different keys: a list read empty (its last computer deleted) shows the band.
  const key = listed ? `list:${listed.join(',')}` : 'unread';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const first = useMemo(() => unlistedDeletes(listed, realm)[0], [version, key, realm]);
  return first ? <HeldDelete key={first.id} id={first.id} expired={first.change === 'removeExpired'} onDone={onDone} /> : null;
}

function HeldDelete({ id, expired, onDone }: { id: string; expired: boolean; onDone: () => void }) {
  const t = useStrings(strings);
  const live = useRemove();
  const gone = useRemoveExpired();
  const remove = useRunner(expired ? gone : live, { lock: 'computer.remove', change: expired ? 'removeExpired' : 'remove', pick: (i) => i.computer === id, vars: (i) => ({ id: String(i.computer ?? '') }) });
  const check = async () => {
    if (await remove.prove(async () => (await computerGone(id)) === true)) onDone();
  };
  return remove.held ? (
    <HeldBand
      overlayId="computers-held-deletes-dismiss"
      text={t('held.removeUnlisted')}
      readOnly={!!remove.elsewhere}
      attempt={remove.hold}
      onCheck={check}
      onDismiss={remove.dismiss}
      dismissTitle={t('held.dismissTitle')}
      dismissBody={t('held.dismissBodyChange')}
      dismissGo={t('held.dismissGo')}
    />
  ) : null;
}
