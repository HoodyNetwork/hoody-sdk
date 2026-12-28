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

/** The way back and the title, over a view. */
function PanelHead({ title, label, onBack }: { title: string; label?: string | undefined; onBack: () => void }) {
  const t = useStrings(strings);
  return <div className={s.panelHead}><IconButton icon="arrow-left" label={label ?? t('panel.back')} onPress={onBack} /><div className={s.panelTitle} data-literal=""><Heading>{title}</Heading></div></div>;
}

/** A view in the place of the card, beside a Bot on a phone: the Feed stands in a drawer there, and no second one opens over it.
 *  While the view has a way back of its own (a draft that is open), that one stands alone. */
export function Instead({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  return (
    <div className={s.instead}>
      <PanelHead title={title} onBack={onBack} />
      {children}
    </div>
  );
}

export function Panel({ title, onBack, backLabel, primary, secondary, reason, outcome, children }: PanelProps) {
  return (
    <section className={s.panel} aria-label={title}>
      {onBack && <PanelHead title={title} label={backLabel} onBack={onBack} />}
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
