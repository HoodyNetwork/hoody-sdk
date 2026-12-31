// Small shared pieces of the billing page: flat sections, money text, bands, a segmented choice.
export { say } from './Bits.pure';
export type { T } from './Bits.pure';
import { Lamp } from '@kit/chat/Lamp';
import { Band as KitBand, type BandTone, cx, type PixelSignName, type Tone } from '@kit';
import { Area } from '@kit/look';
import { type ReactNode, type RefObject, useLayoutEffect, useRef } from 'react';
import { cents } from '../logic';
import s from './look.module.css';

/** An amount of money. `sign="-"`: an amount taken off (a saving), drawn "−$24.00"; the sign and the figure are one
 *  left-to-right run (bdi), so a right-to-left page never moves the sign to the other end. */
export function Money({ cents: c, className, sign }: { cents: number | null | undefined; className?: string; sign?: '-' }) {
  const text = c === null || c === undefined ? '—' : `${sign && c !== 0 ? '\u2212' : ''}${cents(c)}`;
  return (
    <span className={cx(s.sum, className)}>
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
  /** The web's area: its sign, a last line inside it, and a body that runs to its edges (a table). */
  sign?: PixelSignName;
  foot?: ReactNode;
  flush?: boolean;
  /** The box the section's content stands in, for content that measures its own room. */
  bodyRef?: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}

/** A section of the page: an area of the shared look. The id is the in-page anchor and the title takes focus when asked
 *  (the #plans hand-off, the places beside the page). */
export function Section({ id, title, description, actions, titleRef, sign, foot, flush, bodyRef, children }: SectionProps) {
  const box = useRef<HTMLDivElement>(null);
  const given = useRef(titleRef);
  given.current = titleRef;
  // The shared area draws its own heading: made reachable here for the page's anchors and hand-offs.
  useLayoutEffect(() => {
    const heading = box.current?.querySelector('h2') ?? null;
    if (heading) {
      heading.tabIndex = -1;
      heading.dataset.hubHeading = '';
    }
    given.current?.(heading);
    return () => given.current?.(null);
  }, []);
  return (
    <div ref={box} id={id} data-section={id} className={s.section}>
      <Area title={title} sign={sign} note={description} action={actions} foot={foot} flush={flush}>
        {bodyRef ? <div ref={bodyRef} className={s.body}>{children}</div> : children}
      </Area>
    </div>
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
  /** It waits for the person: the yellow lamp with "!" stands in place of the tone's icon and colour (web). */
  needs?: boolean;
}

/** A page band: the kit Band (it sets its own role); the wrapper only carries the markers the shot scan and tests read. */
export function Band({ tone, children, actions, dataAttr, outcome, error, positive, needs }: BandProps) {
  const kit: BandTone = needs ? 'neutral' : tone === 'warn' ? 'warn' : tone === 'danger' ? 'danger' : tone === 'ok' && positive ? 'ok' : 'neutral';
  return (
    <div data-band={dataAttr} data-outcome={outcome} className={needs ? s.waits : undefined}>
      <KitBand tone={kit} icon={tone === 'ok' ? 'check-circle' : undefined} {...(needs ? { lead: <Lamp state="needs" size={12} /> } : {})} actions={actions} error={error}>
        {children}
      </KitBand>
    </div>
  );
}
