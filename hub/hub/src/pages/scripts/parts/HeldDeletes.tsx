// Script deletes core holds (the answer was lost) whose script the page does not list: each with its Check and, once a
// Check could not confirm it, the person's warned Stop tracking. The script's own Settings tab shows the same hold while
// the script is listed; a script that is gone (the delete went through), unreadable or on another computer has no tab,
// so the hold is shown here and never left without a way to end it. Check reads the scripts again and never sends the
// delete again; only a whole list without the script frees the hold (data.ts goneFromList).
import { OutcomeBanner, showToast, useStrings } from '@kit';
import { EXEC_DEFAULT } from '@core';
import { useState } from 'react';
import type { HeldDelete, useHeldDeletes } from '../data';
import { execOf } from '../logic';
import strings from '../strings.en.json';

const shownPath = (path: string): string => path.replace(/^default\/[1-9][0-9]{0,3}\//, '') || path;

export function HeldDeletes({ held, computers }: { held: ReturnType<typeof useHeldDeletes>; computers: readonly { id: string; name: string }[] }) {
  const t = useStrings(strings);
  const { rows, check, dismiss } = held;
  const [checking, setChecking] = useState<string | null>(null);
  // The holds a Check could not confirm, by token: Stop tracking is offered for those, and for a record naming no script.
  const [kept, setKept] = useState<Record<string, true>>({});
  if (rows.length === 0) return null;
  // A script outside folder 1 is named with its folder: the same path may be another script there.
  const said = (path: string): string => { const n = execOf(path); return n !== null && n !== EXEC_DEFAULT ? `${shownPath(path)} (${t('folder.chip', { n })})` : shownPath(path); };
  const onCheck = (h: HeldDelete) => {
    const id = h.row.hold;
    setChecking(id);
    void check(h).then((proved) => {
      setChecking(null);
      if (proved) showToast({ title: t('heldDelete.gone', { path: said(h.path) }), tone: 'ok' });
      else setKept((k) => ({ ...k, [id]: true }));
    });
  };
  return (
    <>
      {rows.map((h) => {
        const name = computers.find((c) => c.id === h.computer)?.name;
        const unnamed = h.path === '';
        const stoppable = unnamed || kept[h.row.hold] === true;
        const title = unnamed ? t('heldDelete.unnamedTitle') : name ? t('heldDelete.title', { path: said(h.path), computer: name }) : t('heldDelete.titleAny', { path: said(h.path) });
        return (
          <OutcomeBanner
            key={h.row.hold}
            kind="pending"
            attempt={h.row.hold}
            title={title}
            known={unnamed ? t('heldDelete.unnamedKnown') : kept[h.row.hold] ? t('heldDelete.kept') : t('heldDelete.known')}
            {...(unnamed ? {} : { checkLine: t('heldDelete.checkLine'), onCheck: () => onCheck(h), checking: checking === h.row.hold })}
            {...(stoppable ? { stopLine: t('heldDelete.stop'), onDismiss: () => void dismiss(h) } : {})}
            /* noDetails: an unknown outcome, not a rejection; the line says why the delete is still held */
          />
        );
      })}
    </>
  );
}
