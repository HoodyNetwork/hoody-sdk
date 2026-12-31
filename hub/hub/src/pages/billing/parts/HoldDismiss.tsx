import { Button, ConfirmDialog } from '@kit';
import { useEffect, useState, type ReactNode } from 'react';
import type { Held } from '../data';
import type { T } from './Bits';

/**
 * The person's way out of a held change that may have gone through. It reads which sends core holds now (their holds) when
 * pressed, asks first, then frees exactly those. The next press is a new send, so the question says to check the list before
 * trying again. When core holds nothing any more there is nothing to free: the page only reads again.
 */
export function HoldDismiss({
  t,
  find,
  onDismiss,
  children,
}: {
  t: T;
  /** The sends core holds for this setting now. */
  find: () => Promise<readonly Held[]>;
  /** Frees the holds the person was asked about (possibly none), then reads again. */
  onDismiss: (held: readonly Held[]) => void;
  /** Draws the way to the question itself (the menu of LostAnswer) in place of the button. */
  children?: (ask: () => void) => ReactNode;
}) {
  const [held, setHeld] = useState<readonly Held[] | null>(null);
  // Asked by a press only, never by an address: the browser's Back must not bring this question up by itself.
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) setHeld(null);
  }, [open]);
  const press = () => {
    void find().then((h) => {
      if (!h.length) return onDismiss(h);
      setHeld(h);
      setOpen(true);
    });
  };
  return (
    <>
      {children ? children(press) : (
        <Button size="sm" variant="ghost" onPress={press}>
          {t('hold.dismiss')}
        </Button>
      )}
      <ConfirmDialog
        sign="shield"
        overlayId="billing-hold-dismiss"
        isOpen={open && held !== null}
        onOpenChange={setOpen}
        title={t('hold.dismissTitle')}
        body={t('hold.dismissBody')}
        confirmIcon="x"
        confirmLabel={t('hold.dismissConfirm')}
        tone="danger"
        onConfirm={() => {
          const shown = held ?? [];
          setOpen(false);
          onDismiss(shown);
        }}
      />
    </>
  );
}
