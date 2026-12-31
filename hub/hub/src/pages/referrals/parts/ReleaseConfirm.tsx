// The web row menu opens the confirmation directly. The terminal retains
// its own named button. Both confirm the code captured from the listing.
import { Button, ConfirmDialog, InfoTip } from '@kit';
import { useState } from 'react';
import type { Say, Write } from '../data';
import type { T } from './types';

export function ReleaseButton({ t, code, release, onNote, onClose }: { onClose?: () => void; t: T; code: string; release: Write<{ code: string }>; onNote: Say }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const close = () => onClose ? onClose() : setOpen(false);
  const go = async () => {
    close();
    setBusy(true);
    onNote(null);
    try {
      onNote('release', await release.run({ code }));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {!onClose && (
        <>
          <Button variant="secondary" size="sm" aria-label={t('release.label', { code })} aria-haspopup="dialog" busy={busy} onPress={() => setOpen(true)}>
            {t('release.action')}
          </Button>
          <InfoTip text={t('tip.release')} subject={t('tip.release.subject')} />
        </>
      )}
      <ConfirmDialog
        overlayId="referrals-release"
        isOpen={!!onClose || open}
        onOpenChange={(next) => { if (!next) close(); }}
        tone="danger"
        title={t('release.title', { code })}
        sign="key"
        why={t('tip.code.custom')}
        body={t('release.never')}
        confirmIcon="lock"
        consequenceIcons={['x', 'info', 'share']}
        consequences={[t('release.gone'), t('release.counts'), t('release.kept')]}
        confirmLabel={t('release.confirm')}
        cancelLabel={t('release.keep')}
        onConfirm={() => void go()}
      />
    </>
  );
}
