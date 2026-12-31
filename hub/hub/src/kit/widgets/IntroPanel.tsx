// The intro panel of a dashboard: what the product is in one line (or that a computer is ready), its first actions, and one
// of the kit's drawings beside the words, under Hide and with its end edge. A drawing much wider than it is tall stands
// under the words where the panel is narrow. The drawing is a picture (aria-hidden): the page names the computer and its
// state in its own header.
// The panel can carry one quiet call: a short mono caption over one link button whose own icon is the single brand mark. It
// stands frameless at the bottom end, or on a line of its own under the words and the drawing where there is less room.
import { forwardRef, type ReactNode, type Ref } from 'react';
import { cx } from '../controls/Button';
import { Drawing } from '../drawings/Drawing';
import type { Art } from '../drawings/shapes';
import { Widget } from '../layouts/Layouts';
import { phraseLines } from './IntroPanel.pure';
import s from './IntroPanel.module.css';

export interface IntroPanelProps {
  /** The id of the line, for the panel's name. */
  labelId: string;
  /** Short label preceding the title. */
  eyebrow: string;
  /** The one line; it is set in phrase lines (a break after each comma or full stop). */
  lead: string;
  /** The first actions, under the line. */
  actions: ReactNode;
  /** The Hide control, on its plate at the top end corner. */
  hide: ReactNode;
  /** The picture: one of the kit's drawings (`art…`). */
  art: Art;
  /** The page's own picture in the drawing's place. */
  shot?: ReactNode;
  /** A quiet call beside the drawing: one short caption naming what `calloutAction` is for. */
  calloutLine?: string;
  /** The call's one button (a secondary link button carrying the brand mark with `chip={false}`). */
  calloutAction?: ReactNode;
}

/** Introduce a feature with supporting information and actions. */
export const IntroPanel = forwardRef<HTMLElement, IntroPanelProps>(function IntroPanel({ labelId, eyebrow, lead, actions, hide, art, shot, calloutLine, calloutAction }, ref) {
  const calloutId = `${labelId}-callout`;
  // Twice as wide as tall and more: it needs a line of its own where the panel is narrow.
  const wide = art.size[0] > 2 * art.size[1];
  const called = !!calloutLine && !!calloutAction;
  return (
    <Widget size="l" flush fit className={s.card}>
      <div ref={ref as Ref<HTMLDivElement>} role="group" className={cx(s.root, wide && s.wide, wide && !called && s.roomy)} aria-labelledby={labelId} tabIndex={-1}>
        <div className={s.text}>
          <p className={s.eyebrow}>{eyebrow}</p>
          {/* One text, a line break after each phrase (the CSS keeps the breaks). */}
          <p id={labelId} className={s.lead}>
            {phraseLines(lead).join('\n')}
          </p>
          <div className={s.actions}>{actions}</div>
          {/* After the actions, so Tab goes Open, the tour, then Hide; drawn on its plate at the top end corner. */}
          <span className={s.hide}>{hide}</span>
        </div>
        <div className={s.picture} aria-hidden="true" data-intro-picture="">{shot ?? <Drawing art={art} />}</div>
        {called && (
          <div role="group" className={s.callout} aria-labelledby={calloutId} data-intro-callout="">
            <p id={calloutId} className={s.calloutLine}>
              {calloutLine}
            </p>
            <div className={s.calloutAction}>{calloutAction}</div>
          </div>
        )}
      </div>
    </Widget>
  );
});
