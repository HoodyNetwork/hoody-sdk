// PanelFrame gives a section a labelled header, optional tabs and a body.
import { useId, type ReactNode } from 'react';
import { Heading, HeadingLevel } from './anatomy/Heading';
import { cx } from '../controls/Button';
import { InfoTip } from '../overlays/InfoTip';
import s from './PanelFrame.module.css';

export interface PanelFrameProps {
  /** Title shown above the content. */
  title: string;
  /** What this is, in one or two sentences: behind the info sign right after the title, as a Section has it. */
  info?: string;
  /** Secondary information alongside the title. */
  meta?: ReactNode;
  /** Controls associated with this content. */
  actions?: ReactNode;
  /** A controlled Tabs strip. Put the selected content in children. */
  tabs?: ReactNode;
  /** Content supplied by the caller. */
  children: ReactNode;
  /** Content after the main region. */
  footer?: ReactNode;
  /** Extra class for the component root. */
  className?: string;
}

/** Only full-bleed strips need to borrow the frame's inset. A Tabs in the
 * already padded body starts on the same line without another gutter. */
export function PanelTabs({ children }: { children?: ReactNode }) {
  return children ? <div className={s.tabs}>{children}</div> : null;
}

/** A non-modal inspector. Its host owns placement, dismissal and focus return. */
export function PanelFrame({ title, info, meta, actions, tabs, children, footer, className }: PanelFrameProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cx(s.frame, className)}>
      <header className={s.head}>
        <div className={s.name}>
          <div className={s.titleLine}>
            <Heading id={id}>{title}</Heading>
            {info && <InfoTip text={info} subject={title} />}
          </div>
          {meta && <div className={s.meta}>{meta}</div>}
        </div>
        {actions && <div className={s.actions}>{actions}</div>}
      </header>
      <HeadingLevel>
        <PanelTabs>{tabs}</PanelTabs>
        <div className={s.body} data-panel-body="">{children}</div>
      </HeadingLevel>
      {footer && <footer className={s.footer}>{footer}</footer>}
    </section>
  );
}
