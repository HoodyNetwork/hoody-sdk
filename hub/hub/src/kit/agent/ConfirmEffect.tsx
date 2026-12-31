// A confirm that names the effect: what will happen, one line each, what it does not
// do, and, for a write that spends money-like work or cannot be undone, a typed name that arms the button. The kit's
// DangerConfirm is for deleting a thing and always reads as destructive; a tidy-up or a host recovery is typed or plain
// without that tone, so the tone is the caller's. The button stays disabled until the typed text equals `confirmText`
// exactly (outer spaces ignored); an empty `confirmText` never arms a typed confirm.
import { type ReactNode, useEffect, useState } from 'react';
import { TextField } from '../forms/fields';
import { ConfirmDialog } from '../overlays/Dialog';
import type { PixelSignName } from '../PixelSign';
import { useStrings } from '../strings';
import strings from './ConfirmEffect.strings.en.json';
import s from './ConfirmEffect.module.css';

export interface ConfirmEffectProps {
  /** Whether the surface is open. */
  isOpen: boolean;
  /** Receive a request to open or close. */
  onOpenChange: (open: boolean) => void;
  /** Title shown above the content. */
  title: string;
  /** The sign of the thing it is about, as its other windows show it. */
  sign?: PixelSignName;
  /** What will happen, one line each. */
  effects: readonly string[];
  /** What it does not do, or what stays unknown, one sentence. Words only, never a control. */
  note?: ReactNode;
  /** The text to type before the button arms (a project's name). Omit for a plain confirm. */
  confirmText?: string;
  /** Wording of the confirmation action. */
  confirmLabel: string;
  /** Semantic treatment of the content. */
  tone?: 'default' | 'danger';
  /** Run the confirmed action. */
  onConfirm: () => void;
}

/** Describe an action’s effect alongside its decision. */
export function ConfirmEffect({ isOpen, onOpenChange, title, sign, effects, note, confirmText, confirmLabel, tone = 'default', onConfirm }: ConfirmEffectProps) {
  const t = useStrings(strings);
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (!isOpen) setTyped('');
  }, [isOpen]);
  const needsText = confirmText !== undefined;
  const armed = !needsText || (confirmText.length > 0 && typed.trim() === confirmText);
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={title}
      {...(sign ? { sign } : {})}
      tone={tone}
      typed={needsText}
      confirmLabel={confirmLabel}
      confirmDisabled={!armed}
      onConfirm={() => { if (armed) onConfirm(); }}
      body={
        <>
          {effects.length > 0 && (
            <ul className={s.effects}>
              {effects.map((e) => <li key={e}>{e}</li>)}
            </ul>
          )}
          {note ? <p className={s.note}>{note}</p> : null}
        </>
      }
    >
      {needsText && (
        <TextField
          label={t('type', { text: confirmText })}
          value={typed}
          onChange={setTyped}
          autoComplete="off"
          spellCheck="false"
          mono
        />
      )}
    </ConfirmDialog>
  );
}
