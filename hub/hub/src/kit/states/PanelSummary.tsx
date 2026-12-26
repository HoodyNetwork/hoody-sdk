// PanelSummary groups a panel’s current selection or purchase with its context.
import type { ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import { cx } from '../controls/Button';
import { CutFrame } from '../layouts/CutFrame';
import s from './PanelSummary.module.css';

export interface PanelSummaryProps {
  /** Label that identifies this control. */
  label: string;
  /** Primary value of the summary. */
  value: ReactNode;
  /** A small mark right after the value, on its middle line (SpeedBars). */
  beside?: ReactNode;
  /** Kit icon to show with the label. */
  icon?: IconName;
  /** A mark in the icon's place: whose the choice is (a provider's own mark). */
  mark?: ReactNode;
  /** A quoted amount, or a short description of the current choice. */
  meta?: { value: string; label?: string; inLedger?: boolean };
  /** Semantic treatment of the content. */
  tone?: 'purchase' | 'selection' | 'result';
  /** What this decision changes. Supporting ledgers follow the group. */
  children?: ReactNode;
}

/** The subject of a decision. No status inference, calculations or live announcements. */
export function PanelSummary({ label, value, beside, icon, mark, meta, tone = 'result', children }: PanelSummaryProps) {
  return (
    <div className={cx(s.summary, tone === 'selection' && s.selection)} data-tone={tone} data-purchase={tone === 'purchase' || undefined}>
      <div role="group" aria-label={label}>
        <CutFrame className={s.frame} innerClassName={s.face}>
          <div className={s.line}>
            {(mark ?? icon) && <span className={s.mark}>{mark ?? (icon && <Icon name={icon} />)}</span>}
            <div className={s.subject}>
              <span className={s.label}>{label}</span>
              {beside ? <span className={s.valueLine}><bdi className={s.value}>{value}</bdi>{beside}</span> : <bdi className={s.value}>{value}</bdi>}
            </div>
            {meta && (
              <div className={s.figure} aria-hidden={meta.inLedger}>
                {meta.label && <span className={s.label}>{meta.label}</span>}
                <bdi dir={tone === 'purchase' ? 'ltr' : 'auto'}>{meta.value}</bdi>
              </div>
            )}
          </div>
        </CutFrame>
        {children && <div className={s.detail}>{children}</div>}
      </div>
    </div>
  );
}

/** Keep the terms together with the input that acknowledges them. */
export function PanelNote({ icon, children }: { icon: IconName; children: ReactNode }) {
  return <div className={s.note}><Icon name={icon} /><div className={s.terms}>{children}</div></div>;
}

/** A reason or an amount in the start slot of a structured drawer footer. */
export function PanelHint({ icon, id, children }: { icon?: IconName; id?: string; children: ReactNode }) {
  return <span id={id} className={s.hint}>{icon && <Icon name={icon} size="sm" />}{children}</span>;
}
