// Small shared pieces of the billing page: flat sections, money text, bands, a segmented choice.
export { say } from './Bits.pure';
export type { T } from './Bits.pure';
import { Band as KitBand, type BandTone, SR_ONLY, cx, type Tone } from '@kit';
import type { ReactNode } from 'react';
import { cents } from '../logic';
import shop from '../concept/Showroom.module.css';
import s from './parts.module.css';

/** An amount of money. `sign="-"`: an amount taken off (a saving), drawn "−$24.00"; the sign and the figure are one
 *  left-to-right run (bdi), so a right-to-left page never moves the sign to the other end. */
export function Money({ cents: c, className, sign }: { cents: number | null | undefined; className?: string; sign?: '-' }) {
  const text = c === null || c === undefined ? '—' : `${sign && c !== 0 ? '\u2212' : ''}${cents(c)}`;
  return (
    <span className={cx(s.money, className)}>
      <bdi dir="ltr">{text}</bdi>
    </span>
  );
}

export interface SectionProps {
  id: string;
  title: string;
  /** The title is for a screen reader and the page's focus only (a page tab or the content right under it already says
   *  it): it takes no room. */
  titleHidden?: boolean;
  description?: ReactNode;
  actions?: ReactNode;
  titleRef?: (el: HTMLElement | null) => void;
  children: ReactNode;
}

/** A section of the main column, in the settings pages' section look (Account, AI models): the heading in the heading
 * grey and size, a description under it, a hairline below. The id is the in-page anchor and the title takes focus when
 * asked (the #plans hand-off). */
export function Section({ id, title, titleHidden, description, actions, titleRef, children }: SectionProps) {
  // A visible heading is a stable link target even as the table below it loads.
  // A visually hidden heading needs its section to provide the scroll position.
  const headingId = titleHidden ? `billing-${id}-title` : id;
  return (
    <section id={titleHidden ? id : undefined} data-section={id} className={s.section} aria-labelledby={headingId}>
      <header className={titleHidden ? SR_ONLY : s.sectionHead}>
        <span className={s.sectionTitleRow}>
          <h2 id={headingId} className={cx(s.sectionTitle, !titleHidden && shop.anchor)} ref={titleRef} tabIndex={-1}>
            {title}
          </h2>
          {actions && <span className={s.sectionActions}>{actions}</span>}
        </span>
        {description && <p className={s.sectionDesc}><span className={shop.intro}>{description}</span></p>}
      </header>
      {children}
    </section>
  );
}

export interface BandProps {
  tone: Tone;
  children: ReactNode;
  actions?: ReactNode;
  dataAttr?: string;
  /** The kit's Outcome kind this band shows, for the shot scan and tests. */
  outcome?: 'pending' | 'failed';
  /** The failed request behind the band (the kit Band offers its details); none when it explains no request. */
  error?: unknown;
  /** An `ok` band in the kit's positive colour: only the payment-received band, the one place money arrived. Every
   *  other `ok` band stays neutral with its check mark. */
  positive?: boolean;
}

/** A page band: the kit Band (it sets its own role); the wrapper only carries the markers the shot scan and tests read. */
export function Band({ tone, children, actions, dataAttr, outcome, error, positive }: BandProps) {
  const kit: BandTone = tone === 'warn' ? 'warn' : tone === 'danger' ? 'danger' : tone === 'ok' && positive ? 'ok' : 'neutral';
  return (
    <div data-band={dataAttr} data-outcome={outcome}>
      <KitBand tone={kit} icon={tone === 'ok' ? 'check-circle' : undefined} actions={actions} error={error}>
        {children}
      </KitBand>
    </div>
  );
}
