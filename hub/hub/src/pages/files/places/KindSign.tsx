// What kind of file it is, as a sign in the Hub's own hand (kit/pro/HandSign: `kind-<name>`).
import { HandSign } from '@kit';
import type { ReactNode } from 'react';
import type { displayKind } from '../kind';
import s from './KindSign.module.css';

type Kind = Exclude<ReturnType<typeof displayKind>, 'folder'>;

export function KindSign({ kind, label, size }: { kind: Kind; label: string; size: number }): ReactNode {
  return <span role="img" aria-label={label} className={s.sign}><HandSign name={`kind-${kind}`} size={size} /></span>;
}
