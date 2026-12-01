// An enrolled account's page body: Row A (Your links beside Referral credit, layout.ts order; under 1060 px of content
// the two join the page's stack), then the sections in layout.ts order. The spacing between them is the page stack's.
// Its .term sibling arranges the same blocks for a terminal (a credit line on the first screen when the cards stack).
import type { ReactNode } from 'react';
import type { Me } from '../logic';
import s from './parts.module.css';
import type { T } from './types';

export interface EnrolledLayoutProps {
  t: T;
  me: Me;
  /** The account earns (codes copyable, the levels as cards); otherwise the level is the plain tile. */
  earning: boolean;
  /** Row A's cards. */
  links: ReactNode;
  credit: ReactNode;
  /** The sections below Row A. */
  levels: ReactNode;
  people: ReactNode;
  monthly: ReactNode;
}

export function EnrolledLayout({ links, credit, levels, people, monthly }: EnrolledLayoutProps) {
  // Written out in layout.ts order (ROW_A, then SECTIONS; levels.test pins both).
  return (
    <>
      <div className={`${s.cols} ${s.walletCols}`}>
        <div className={s.span8}>{links}</div>
        <div className={s.span4}>{credit}</div>
      </div>
      {levels}
      {people}
      {monthly}
    </>
  );
}
