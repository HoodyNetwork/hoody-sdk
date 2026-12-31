// Clear vault: every entry of ONE partition goes. The button arms only once the partition's name is typed
// exactly (kit DangerConfirm); the dialog says how many entries go and how many of them Hoody's tools use.
// The list on the page can be older than the vault, so the press reads it again first: other names than the ones counted here
// send nothing, the counts become the vault's own and the person decides again; a read that fails sends nothing either.
// The result shows on the page: done (the list empties in place), a hold banner (pending), or a plain line.
import { hostEnv } from '@core';
import { DangerConfirm, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { clearPartition, readListFresh, type Change } from '../data';
import { ALIAS_KEY, GLOBAL, isHoodyKey, type Partition, type VaultRow } from '../logic';
import strings from '../strings.en.json';

export interface ClearDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  partition: Partition;
  partitionName: string;
  rows: readonly VaultRow[];
  /** A Retry-After is still running: nothing is sent. */
  waiting: boolean;
  /** The vault holds other names than the page's list: the page reads it again, so its table and the next opening agree. */
  onListMoved: () => void;
  onResult: (c: Change) => void;
}

/** The same names in both lists, in any order. */
function sameNames(a: readonly VaultRow[], b: readonly VaultRow[]): boolean {
  const names = new Set(a.map((r) => r.key));
  return names.size === b.length && b.every((r) => names.has(r.key));
}

export function ClearDialog({ isOpen, onOpenChange, partition, partitionName, rows: listed, waiting, onListMoved, onResult }: ClearDialogProps) {
  const t = useStrings(strings);
  const [busy, setBusy] = useState(false);
  // What the last press read when it was not what this dialog said, and why that press sent nothing.
  const [read, setRead] = useState<readonly VaultRow[] | null>(null);
  const [unsent, setUnsent] = useState<'changed' | 'unread' | null>(null);
  const rows = read ?? listed;
  // This opening of the dialog: a read that answers after it was closed (or shows another partition) sends nothing.
  const opening = useRef(0);
  useEffect(() => {
    opening.current++;
    setRead(null);
    setUnsent(null);
    return () => { opening.current++; };
  }, [isOpen, partition]);
  const hoody = rows.filter((r) => isHoodyKey(r.key)).length;
  const consequences = [
    t('clear.count', { count: rows.length }),
    ...(hoody ? [t('clear.hoody', { count: hoody })] : []),
    ...(rows.some((r) => r.key === ALIAS_KEY) ? [t('clear.alias')] : []),
  ];
  const run = async () => {
    if (busy || waiting) return;
    setBusy(true);
    setUnsent(null);
    const mine = opening.current;
    try {
      const now = await readListFresh(partition);
      if (now.kind === 'stale' || mine !== opening.current) return;
      if (now.kind === 'error') return setUnsent('unread');
      if (!sameNames(rows, now.rows)) {
        setRead(now.rows);
        onListMoved();
        return setUnsent('changed');
      }
      const c = await clearPartition(partition);
      if (mine === opening.current) onOpenChange(false);
      onResult(c);
    } finally {
      setBusy(false);
    }
  };
  const why = unsent ? t(unsent === 'changed' ? 'clear.changed' : 'clear.unread') : undefined;
  // The web shows what goes and what stays in parts of their own; a terminal says it in the body.
  const web = hostEnv().browserPage === true;
  const what = partition === GLOBAL ? t('clear.bodyGlobal') : t('clear.bodyRealm', { partition: partitionName });
  return (
    <DangerConfirm
      overlayId="vault-clear"
      sign="lock"
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('clear.titleAll')}
      {...(web
        ? { why: partition === GLOBAL ? t('win.global') : t('win.realm', { name: partitionName }), body: why, lose: consequences, stays: t(partition === GLOBAL ? 'clear.staysGlobal' : 'clear.staysRealm') }
        : { body: why ? `${why} ${what}` : what, consequences, consequenceIcons: ['trash' as const, ...(hoody ? ['settings' as const] : []), 'realm' as const] })}
      confirmText={partitionName}
      confirmLabel={t('clear.confirm')}
      busy={busy}
      onConfirm={() => void run()}
    />
  );
}
