// The retry dialog asks how to handle an interrupted agent response.
import { ConfirmDialog } from '../overlays/Dialog';
import { useStrings } from '../strings';
import strings from './SessionView.strings.en.json';
import s from './SessionView.module.css';

export function RetryDialog({ computer, confirm, close }: { computer: string | undefined; confirm: () => Promise<unknown>; close: () => void }) {
  const t = useStrings(strings);
  return <ConfirmDialog
    isOpen
    onOpenChange={open => { if (!open) close(); }}
    title={t('sv.retryConfirmTitle')}
    body={t('sv.retryConfirmBody', { computer: computer?.trim() || t('computer.thisStart') })}
    bodyClassName={s.failureFrame}
    actionsClassName={s.failureActions}
    confirmLabel={t('sv.retry')}
    onConfirm={() => { close(); void confirm(); }}
  />;
}
