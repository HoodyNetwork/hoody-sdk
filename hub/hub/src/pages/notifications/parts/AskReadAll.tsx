// The question before the one request that marks the whole Inbox read (the Inbox's button, the Home widget's, and Try again
// of both). The request covers whatever the account holds when it arrives, a notice that came in after this list was read
// too, so no list read earlier can say that nothing in it matters: it is always asked. The Inbox's button sends no such
// request for a few notices that are all in sight: it marks those one by one, with no question (Inbox pressAll).
import { ConfirmDialog, useStrings } from '@kit';
import strings from '../strings.en.json';

export function AskReadAll({ isOpen, onClose, onYes, overlayId }: { isOpen: boolean; onClose: () => void; onYes: () => void; overlayId: string }) {
  const t = useStrings(strings);
  return (
    <ConfirmDialog
      isOpen={isOpen}
      onOpenChange={(o) => !o && onClose()}
      overlayId={overlayId}
      title={t('readAllAsk.title')}
      body={t('readAllAsk.body')}
      confirmIcon="check"
      confirmLabel={t('readAll')}
      onConfirm={() => {
        onClose();
        onYes();
      }}
    />
  );
}
