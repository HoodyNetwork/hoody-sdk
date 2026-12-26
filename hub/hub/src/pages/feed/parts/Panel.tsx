// A view of the Feed (Map, Made, Learned, Settings) inside the right frame of a wide page. On a phone the same view is a
// kit Drawer over the card; each view decides that itself, from `inline`.
import { Heading, IconButton, useStrings } from '@kit';
import type { ReactNode } from 'react';
import strings from '../strings.en.json';
import s from '../feed.module.css';

export interface PanelProps {
  title: string;
  /** Inside the view: a way back to its list. Then the title stands there as well; else the tab is the title. */
  onBack?: (() => void) | undefined;
  backLabel?: string | undefined;
  primary?: ReactNode;
  secondary?: ReactNode;
  /** Why the primary button cannot act, beside it. */
  reason?: string | undefined;
  outcome?: ReactNode;
  children: ReactNode;
}

export function Panel({ title, onBack, backLabel, primary, secondary, reason, outcome, children }: PanelProps) {
  const t = useStrings(strings);
  return (
    <section className={s.panel} aria-label={title}>
      {onBack && <div className={s.panelHead}><IconButton icon="arrow-left" label={backLabel ?? t('panel.back')} onPress={onBack} /><div className={s.panelTitle} data-literal=""><Heading>{title}</Heading></div></div>}
      <div className={s.panelBody}>{children}</div>
      {(primary || outcome) && (
        <div className={s.panelFoot}>
          {outcome}
          {primary && <div className={s.panelDo}>{primary}{secondary}{reason && <span className={s.why}>{reason}</span>}</div>}
        </div>
      )}
    </section>
  );
}
