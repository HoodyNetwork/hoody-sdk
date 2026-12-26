// "Back to the Feed" over a Bot the Feed opened (fromFeed.ts says when, and where to). The Bot under it stays the same element with
// the line and without it, so choosing another Bot draws nothing anew.
import { LinkButton, useStrings } from '@kit';
import type { ReactNode } from 'react';
import strings from '../strings.en.json';
import s from './pane.module.css';

export interface BackToFeedProps {
  /** Where it leads; nothing for a Bot opened any other way. */
  href: string | undefined;
  /** The Bot shown, whose place in its scroll is kept (the terminal). */
  botKey: string;
  children: ReactNode;
}

export function BackToFeed({ href, children }: BackToFeedProps) {
  const t = useStrings(strings);
  return (
    <>
      {href !== undefined && (
        <div className={s.fromFeed}>
          <LinkButton variant="ghost" size="sm" icon="chevron-left" href={href}>{t('bot.backToFeed')}</LinkButton>
        </div>
      )}
      {children}
    </>
  );
}
