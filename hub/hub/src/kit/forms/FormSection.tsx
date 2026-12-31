// FormSection: one group of fields inside a form (a dialog, a drawer, a wizard step).
//
// A form with more than a handful of fields is cut into sections, and every section is this part, so a group always
// reads the same way:
//   - its title is a heading in the group type (--t-group) on a grey band from edge to edge of the form's surface, the
//     same band as a SubSection's: one step above the field labels under it, never a field label itself;
//   - one description line sits directly under the title, on the band, before the fields it explains;
//   - the fields inside keep one gap (--form-field-gap);
//   - a titled section keeps one large gap above its band and draws no rule; an untitled one that follows another
//     section draws a rule above itself and keeps the section gap on both sides of it. The gap
//     is the same whatever holds the sections: a Stack, a Form and a Dialog body publish their own gap
//     (--form-gap) and the section takes it off.
//   - `kind="summary"` is the closing block (limits, what the action will do, where it is saved): always the last
//     section, with a rule above it. In a Dialog or a Drawer, from 600 px wide, it stays whole above the footer while
//     the fields scroll under it; on a phone, and in a form on the page, it scrolls with the form. `docked` makes that
//     summary in a Drawer one plate flush with the footer, edge to edge: only for a short summary the fields change as
//     they are typed (Domains' "Edit records as text", Mail's compose summary). A long create form's review of the
//     whole choice is a titled section in normal flow instead, never pinned (Get a computer's "You get"; HUB-GUIDE
//     "What you get").
//
// Put sections side by side as direct children of the form's column. A section holds fields and their notes, never
// another section. An untitled section is the leading group (a name, a kind); give it a `label`.
import { useFieldAboveFoot } from '../layouts/fieldAboveFoot';
import { useId, type ReactNode } from 'react';
import { cx } from '../controls/Button';
import { Heading } from '../layouts/anatomy/Heading';
import s from './FormSection.module.css';

/** Where a docked summary is not kept in view (a phone, or a window under 800 px tall): it is the form's last section
 *  then, so a page that keeps its primary off names what is missing in the footer while this matches (useMedia). */
export const DOCKED_SCROLLS: string = '(width < 600px), (height < 800px)';

export interface FormSectionProps {
  /** The group's name: a heading one type step above the field labels. Leave it out only for the leading group. */
  title?: string;
  /** One line about the whole group, directly under the title (or first, without one). */
  description?: ReactNode;
  /** `group` (default): fields. `summary`: the form's closing block, kept whole above the footer. */
  kind?: 'group' | 'summary';
  /**
   * A summary in a Drawer, from 600 px wide: drawn as one plate flush on the footer, edge to edge, rather than a block
   * inside the body's padding. Give it to the summary that is a direct child of the body's column. No effect on a
   * group, in a Dialog, on a phone or on a page. It also fills the space under a short form (its column fills the
   * body), and in a window under 800 px tall it scrolls with the form (DOCKED_SCROLLS).
   */
  docked?: boolean;
  /** The accessible name of an untitled section. */
  label?: string;
  /** The section is one question, answered by picking one of the radios in it: it is itself the radio group, with the
   *  title as its name and the description as what to know first (never a second group of the same name inside it).
   *  'off': the whole choice is locked. */
  choice?: 'on' | 'off';
  /** Extra class for the component root. */
  className?: string;
  /** Content supplied by the caller. */
  children: ReactNode;
}

/** Group fields under a heading and optional instructions. */
export function FormSection({ title, description, kind = 'group', docked = false, label, choice, className, children }: FormSectionProps) {
  const summary = useFieldAboveFoot(undefined, { within: '[role=dialog]' });
  const titleId = useId();
  const descId = useId();
  const named = Boolean(title || label);
  return (
    <div
      ref={kind === 'summary' ? summary : undefined}
      className={cx(s.section, title && kind === 'group' && s.titled, kind === 'summary' && s.summary, kind === 'summary' && docked && s.docked, className)}
      data-form-section={kind}
      // Drawer.module.css lets a docked summary's column fill the body (the plate then sits on the footer).
      data-form-docked={kind === 'summary' && docked ? '' : undefined}
      role={choice ? 'radiogroup' : named ? 'group' : undefined}
      aria-disabled={choice === 'off' || undefined}
      aria-labelledby={title ? titleId : undefined}
      aria-label={title ? undefined : label}
      aria-describedby={description ? descId : undefined}
    >
      {(title || description) && (
        <div className={s.head}>
          {title && <Heading id={titleId}>{title}</Heading>}
          {description && (
            <p id={descId} className={s.description}>
              {description}
            </p>
          )}
        </div>
      )}
      <div className={s.body}>{children}</div>
    </div>
  );
}
