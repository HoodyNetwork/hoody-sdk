// The single highlighted summary on a screen shares its frame and colours with a state verdict.
import type { ReactNode } from 'react';
import { cx } from '../controls/Button';
import { Icon, type IconName } from '../icons';
import { CutFrame } from '../layouts/CutFrame';
import { Heading } from '../layouts/anatomy/Heading';
import v from './Verdict.module.css';
import s from './FeaturePlate.module.css';

/** A labelled reading. A status dot supplements the words in the label. */
export interface PlateStat {
  /** Supply a stable id if labels change or repeat. */
  id?: string;
  label: string;
  value: ReactNode;
  /** A meter or a short explanation below the value. */
  detail?: ReactNode;
  dot?: 'neutral' | 'ok' | 'warn' | 'danger';
}

/** A named summary. Omit the visible title when the surrounding tab already names it. */
export interface FeaturePlateProps {
  /** Accessible name, including when there is no heading. */
  label: string;
  /** Destination for a link to the summary. */
  id?: string;
  /** Title shown above the content. */
  title?: string;
  /** Trailing actions or a system label on the heading line. */
  tools?: ReactNode;
  /** A mark, name and supporting sentence before the figures. */
  identity?: ReactNode;
  /** Figures in reading order. */
  items?: readonly PlateStat[];
  /** Short inclusions such as the programs in a plan. */
  chips?: readonly { icon?: IconName; label: string }[];
  /** Visible heading and accessible name of the inclusions. */
  chipsLabel?: string;
  /** Supporting content below the figures. */
  children?: ReactNode;
  /** A closing action or filing information, separated by a rule. */
  footer?: ReactNode;
  /** Extra class for the component root. */
  className?: string;
}

/** A sentence accepts inline emphasis. A hero is a plain-text heading at the surrounding section's level. */
type PlateSentenceProps = { hero?: false; children: ReactNode } | { hero: true; children: string };

/** Lead a summary with a heading or a supporting sentence. */
export function PlateSentence({ children, hero }: PlateSentenceProps) {
  return hero ? <div className={s.hero}><Heading>{children}</Heading></div> : <p className={v.sentence}>{children}</p>;
}

/** Draw one named feature summary with optional readings and inclusions. */
export function FeaturePlate({ id, label, title, tools, identity, items, chips, chipsLabel, children, footer, className }: FeaturePlateProps) {
  return (
    <CutFrame id={id} role="group" aria-label={label} className={cx(v.stateFrame, className)} innerClassName={cx(v.verdict, v.tone_state)}>
      {(title != null || tools != null) && (
        <div className={s.head}>
          {title && <Heading>{title}</Heading>}
          {tools}
        </div>
      )}
      {identity != null && <div className={s.identity}>{identity}</div>}
      {items && items.length > 0 && (
        <dl className={s.figures}>
          {items.map(({ id: key, label: name, dot, value, detail }) => (
            <div key={key ?? name} className={s.stat}>
              <dt>{dot && <span className={cx(s.dot, dot !== 'neutral' && s[dot])} data-tone={dot} aria-hidden="true" />}{name}</dt>
              <dd>{value}</dd>
              {detail != null && <dd className={s.detail}>{detail}</dd>}
            </div>
          ))}
        </dl>
      )}
      {children}
      {chips && chips.length > 0 && (
        <div className={s.includes}>
          {chipsLabel}
          <ul className={s.chips} aria-label={chipsLabel}>
            {chips.map(({ icon, label: name }) => (
              <li key={name}>{icon && <Icon name={icon} size="sm" />}{name}</li>
            ))}
          </ul>
        </div>
      )}
      {footer != null && <div className={s.footer}>{footer}</div>}
    </CutFrame>
  );
}
