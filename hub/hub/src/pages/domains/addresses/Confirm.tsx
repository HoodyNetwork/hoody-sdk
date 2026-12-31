// The question before an address stops opening: turned off, taken off its computer, or deleted. These always work, but they
// count as a change, so with none left the question says when it can be undone.
import { ConfirmDialog, useStrings } from '@kit';
import { useEffect } from 'react';
import { pressedTwice } from './data';
import { addressLimits } from './limits';
import type { Address } from './logic';
import strings from './strings.en.json';
import type { AddressChanges, useRefused } from './use';
import { at, detachText, lastChange, useLimitsNow } from './words';

export type AskKind = 'off' | 'detach' | 'delete';
export interface Ask { readonly kind: AskKind; readonly a: Address }

export function ConfirmAsk({ ask, computer, changes, refused, onClose, onDeleted }: {
  ask: Ask | null; computer: string | undefined; changes: AddressChanges; refused: ReturnType<typeof useRefused>; onClose: () => void; onDeleted: (id: string) => void;
}) {
  const t = useStrings(strings);
  const now = useLimitsNow();
  // Bound to its address: a change of it that may have gone through closes the question.
  const lost = ask !== null && changes.heldOn(ask.a.id);
  useEffect(() => { if (lost) onClose(); }, [lost, onClose]);
  // The page may have been open for hours: what the question says about the changes left is read again.
  const about = ask ? `${ask.kind} ${ask.a.id}` : null;
  useEffect(() => { if (about) void addressLimits.invalidate(); }, [about]);
  const kind = ask?.kind ?? 'off';
  const frozen = ask?.a.state === 'frozen';
  // What Hoody stopped can't be turned on, put on a computer or taken back, whatever changes are left.
  const what = frozen ? t(`${kind}.frozen`) : now.changeAt ? t(`${kind}.wait`, { at: at(now.changeAt) }) : lastChange(now) ? t('limit.last') : t(`${kind}.body`);
  const mayBeOpen = ask !== null && ask.a.enabled && ask.a.computerId !== null && !frozen;
  const go = async () => {
    if (!ask) return;
    const { id, host } = ask.a;
    const r = kind === 'delete' ? await changes.remove.run({ id, host }) : await changes.update.run({ id, host, set: kind === 'off' ? { enabled: false } : { computerId: null } });
    // The first press still waits for its answer, and the question with it.
    if (pressedTwice(r)) return;
    onClose();
    if (refused.settle(t(kind === 'delete' ? 'fail.delete' : 'fail.save'), r) && kind === 'delete') onDeleted(id);
  };
  return (
    <ConfirmDialog
      overlayId="addresses-confirm"
      tone="danger"
      isOpen={ask !== null}
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={t(`${kind}.title`, { host: ask?.a.host ?? '' })}
      body={mayBeOpen ? `${what} ${t('stop.open')}` : what}
      confirmLabel={kind === 'detach' ? detachText(t, computer) : t(`act.${kind}`)}
      busy={changes.running}
      onConfirm={() => void go()}
    />
  );
}
