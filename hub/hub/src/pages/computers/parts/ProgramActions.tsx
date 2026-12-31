// What acts on one program's address at the end of its row (Connect's program links, Overview's "Open on <name>"): Copy
// stays in view, and what is wanted now and then (a QR code, Put on Board, a network drive) is in the row's menu, each
// by its name. The row itself opens the program.
import { ActionMenu, CopyButton, QrButton, useStrings, type MenuAction, type QrReach } from '@kit';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useBoardAddEntry } from '../../board/links';
import { subjectOf } from '../data';
import strings from '../strings.en.json';
import type { Computer } from '../types';
import { useAsCurrent } from './elsewhere';
import { RowActions } from './TabRows';

export function ProgramActions({ c, url, what, reach, board, off, extra = [], children }: {
  c: Computer;
  /** The program's address: what Copy and the QR code take. */
  url: string;
  /** The program's name ("Terminal"). */
  what: string;
  reach?: QrReach | undefined;
  /** The Board tile it makes; absent for a program with no page of its own. */
  board?: { program?: string | undefined; session?: number } | undefined;
  /** Why the program cannot be used now (the computer is not running): the entries that need it say so. */
  off?: string | undefined;
  /** Entries only some programs have (Files: Mount on your device), after the ones every program has. */
  extra?: readonly MenuAction[];
  /** What an extra entry opens (its dialog), drawn beside the menu. */
  children?: ReactNode;
}) {
  const t = useStrings(strings);
  const boardAdd = useBoardAddEntry();
  const asCurrent = useAsCurrent(c);
  const at = useRef<HTMLDivElement>(null);
  // The code's own surface opens at the row's actions; null while the address has no code: no entry then.
  const [qr, setQr] = useState<(() => void) | null>(null);
  const openRef = useCallback((f: (() => void) | null) => setQr(() => f), []);
  const block = off === undefined ? {} : { isDisabled: true, disabledReason: off };
  const items: MenuAction[] = [
    ...(qr ? [{ id: 'qr', label: t('use.qr'), icon: 'qr' as const, onAction: qr }] : []),
    ...(board ? boardAdd(subjectOf(c), { ...(board.program ? { program: board.program } : {}), session: board.session ?? 1 }).map((e) => ({ ...e, ...asCurrent.off, ...block })) : []),
    ...extra.map((e) => ({ ...e, ...block })),
  ];
  return (
    <RowActions label={t('use.actions', { what })} at={at}>
      <CopyButton text={url} label={t('copy.what', { what })} size="md" />
      {items.length > 0 ? <ActionMenu plain items={items} label={t('menu.actions', { name: what })} about={{ name: what, sign: 'program' }} /> : null}
      <QrButton url={url} name={what} {...(reach !== undefined ? { reach } : {})} resetKey={c.id} anchor={at} openRef={openRef} />
      {children}
    </RowActions>
  );
}
