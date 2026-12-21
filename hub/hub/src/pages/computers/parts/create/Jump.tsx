import { TextButton } from '@kit';
import type { ReactNode } from 'react';

type Field = 'source' | 'name' | 'color' | 'server' | 'project' | 'ssh' | 'kvm' | 'comment' | 'env';

// The footer lives outside the form. Scope every jump to its own drawer. Focus a control without
// activating it, even when the destination is the inline project form or a recovery action.
export function jumpReason(words: string, field: Field, expand?: () => void): ReactNode {
  return (
    <TextButton literal onPress={({ target }) => {
      const drawer = target.closest('[role="dialog"]');
      const focus = () => {
        const row = drawer?.querySelector<HTMLElement>(`[data-create-row="${field}"]`);
        if (!row) return;
        const control = row.querySelector<HTMLElement>('input[aria-invalid="true"], textarea[aria-invalid="true"]')
          ?? row.querySelector<HTMLElement>('[role="alert"] button:not(:disabled), [role="alert"] a[href]')
          ?? row.querySelector<HTMLElement>('input:not([type="hidden"]):not(:disabled), textarea:not(:disabled)')
          ?? row.querySelector<HTMLElement>('[role="radio"][tabindex="0"]:not([aria-disabled="true"]), a[href], button:not(:disabled)');
        control?.focus({ preventScroll: true });
        (control ?? row).scrollIntoView?.({ block: 'center' });
      };
      if (expand) {
        expand();
        requestAnimationFrame(focus);
      } else focus();
    }}>{words}</TextButton>
  );
}
