// The terminal groups all codes together. The web puts credit and the main link side by side,
// followed by Levels and People while earning (or People directly when not earning, since the level
// is folded into CreditCard and all codes live in one card).
import { LevelPath } from './LevelPath';
import type { ReactNode } from 'react';
import type { Me } from '../logic';
import s from './parts.module.css';
import type { T } from './types';

export interface EnrolledLayoutProps {
  t: T;
  me: Me;
  /** The account earns (codes copyable, levels shown as a path); otherwise the level sits inside CreditCard. */
  earning: boolean;
  links: ReactNode;
  codes?: ReactNode;
  credit: ReactNode;
  /** The sections below Row A. */
  levels: ReactNode;
  people: ReactNode;
  monthly: ReactNode;
}

export function EnrolledLayout({ t, me, earning, links, codes, credit, people, monthly }: EnrolledLayoutProps) {
  return (
    <>
      <div className={s.pair}>
        <div className={s.cell}>{credit}</div>
        <div className={s.cell}>{links}</div>
      </div>
      {earning ? (
        <div className={s.pair}>
          <div className={s.cell}><LevelPath t={t} me={me} /></div>
          <div className={s.cell}>{people}</div>
        </div>
      ) : (
        people
      )}
      {codes}
      {monthly}
    </>
  );
}
