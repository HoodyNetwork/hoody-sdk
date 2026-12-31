// A further part of the server's window, folded: its name, the one thing most people want of it at the right, and the rest under it.
import { Disclosure } from '@kit';
import type { ReactNode } from 'react';
import s from './ServerFold.module.css';

export interface ServerFoldProps {
  id: string;
  title: string;
  /** What is inside in a few words, readable without opening it. */
  brief?: string | null | undefined;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

export function ServerFold({ id, title, brief, isOpen, onOpenChange, children }: ServerFoldProps) {
  return (
    <Disclosure id={id} className={s.fold ?? ''} title={title} {...(brief ? { description: brief } : {})} isExpanded={isOpen} onExpandedChange={onOpenChange}>
      {children}
    </Disclosure>
  );
}
