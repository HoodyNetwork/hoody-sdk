// Section menus: the one look of a page's list of its own sections,
// SettingsPage's rail and the Guide's index. The list draws a 1 px solid rail on its start side; each item is a 34 px
// row in the muted text, ink on hover, no fill; the current item takes a 3 px ink bar over the rail and semibold weight.
// A caller changes the look only through these hooks, set on its own element (its phone strip sets them in its own
// query; never a class on the list or an item). Each default is the rail look, and each is set by a caller:
//   --section-menu-flow          list direction (column). Both strips: row.
//   --section-menu-wrap          white-space of an item (normal: a long name goes on in the next line). Both strips: nowrap.
//   --section-menu-gap           gap between items (0). Both strips: --sp-half.
//   --section-menu-marks         1 draws the rail and the current bar; 0 drops both and evens the padding. Both strips: 0.
//   --section-menu-row           item height (34 px, at least the touch minimum). SettingsPage strip 32 px, Guide strip 32 px (at least the touch minimum).
//   --section-menu-shift         start margin of the list in a look that draws no rail (0). A card: the item's padding back.
//   --section-menu-current-line  colour of a 2 px line under the current item (transparent). Both strips: --hx-selected-bar.
// sectionmenu.hooks.test.ts holds the defaults and the callers to this list.
import { type ComponentPropsWithRef, type ReactNode, useId } from 'react';
import { Focusable } from 'react-aria-components';
import { Icon, type IconName, type IconTone } from '../icons';
import { useRouter as useAriaRouter } from 'react-aria/private/utils/openLink';
import { anchorProps, cx } from '../controls/Button';
import { PixelSign, type PixelSignName } from '../PixelSign';
import display from '../data/Display.module.css';
import { Monogram } from '../data/Display';
import { Tooltip } from '../overlays/Popover';
import s from './SectionMenu.module.css';

/** The column of items; draws the rail. */
export function SectionMenuList({ className, ...rest }: ComponentPropsWithRef<'div'>) {
  return <div {...rest} className={cx(s.list, className)} />;
}

interface ItemLook {
  /** The leading pixel sign takes precedence over the icon and monogram. */
  pixel?: PixelSignName;
  icon?: IconName;
  /** A drawing of its own in the sign's place, before all of them (a tool in its colours, look/ToolSign). Decoration. */
  figure?: ReactNode;
  summary?: string;
  state?: string;
  /** The section in view: the ink bar and semibold text. The caller still sets aria-current. */
  current?: boolean;
  /** False drops the current item's trailing chevron-right (a menu laid out as a horizontal strip, where the item is a
   *  chip, not a row that leads on). The expand chevron of an item with aria-expanded stays. `always`: every item has it,
   *  current or not, for a list that has the page to itself, where a row leads to another page (a phone). Default true. */
  chevron?: boolean | 'always';
  /** The icon's colour; muted by default. */
  iconTone?: IconTone;
  /** A letter tile in the icon's place, for a thing of the person's own that has no mark (Monogram: its name, and the key that
   *  gives it the same tint everywhere). `icon` wins when both are given. */
  monogram?: { name: string; tintKey: string };
  /** Two or three quiet words at the row's end, drawn in `brief` alone: what the label does not say by itself. */
  tail?: string;
  /** An icon at the row's end that says the item needs a look. Decoration, as `tail`: `state` or `summary` says it in words. */
  sign?: { icon: IconName; tone?: IconTone };
  /** How much of the item is drawn. `full`: the label with its detail (`state`, else `summary`) under it. `brief`: one line, the
   *  detail in a tip on hover and focus. `mark`: the icon or tile alone with `sign` on its corner (a folded rail), the label (a
   *  string) and the detail in the tip. The name and the description a screen reader gets are the same in all three. A list that
   *  changes between them gives it from the start, so an item keeps its element and its focus. Absent: `full`, with no tip. */
  shown?: 'full' | 'brief' | 'mark';
  className?: string;
  children: ReactNode;
}

export type SectionMenuItemProps =
  | (ItemLook & Omit<ComponentPropsWithRef<'button'>, 'className' | 'children' | 'type'> & { href?: undefined })
  | (ItemLook & Omit<ComponentPropsWithRef<'a'>, 'className' | 'children'> & { href: string });

/** One section: a button (SettingsPage scrolls to it) or, given href, a link (the Guide's anchors). */
export function SectionMenuItem(props: SectionMenuItemProps) {
  const detailId = useId();
  const { current, className, children, pixel, icon, figure, summary, state, chevron = true, iconTone, monogram, tail, sign, shown, ...rest } = props;
  const detail = state || summary;
  const lead = figure ?? (pixel ? <PixelSign name={pixel} className={display.rowPixel} /> : icon ? <Icon name={icon} tone={iconTone} /> : monogram && <Monogram {...monogram} />);
  const detailed = !!(lead || detail || sign || shown);
  const mark = shown === 'mark';
  const short = mark || shown === 'brief';
  const words = shown === 'brief' ? tail : undefined;
  const cls = cx(s.item, detailed && s.detailed, shown === 'brief' && s.brief, mark && s.mark, current && s.current, className);
  const describedBy = [rest['aria-describedby'], detail && detailId].filter(Boolean).join(' ') || undefined;
  const label = mark && typeof children === 'string' ? children : undefined;
  const content = detailed ? (
    <>
      {mark && lead && <span className={cx(display.rowSign, s.lead)}>{lead}</span>}
      {/* Left out of sight, the detail still describes the item (aria-describedby reads a hidden element). */}
      {mark ? (detail && <span id={detailId} hidden>{detail}</span>) : (
        <span className={cx(display.signText, s.menuBody)}>
          {lead && <span className={cx(display.rowSign, s.lead)}>{lead}</span>}
          <span className={s.words}>
            <span className={s.said}>{children}</span>
            {detail && <span id={detailId} data-summary={detail} aria-hidden="true" hidden={short} className={cx(s.detail, state && s.state)}>{detail}</span>}
          </span>
        </span>
      )}
      {(words || sign) && (
        <span className={s.end} aria-hidden="true" {...(sign ? { 'data-sign': sign.icon } : {})}>
          {words && <span className={s.tail}>{words}</span>}
          {sign && <Icon name={sign.icon} size="sm" {...(sign.tone ? { tone: sign.tone } : {})} />}
        </span>
      )}
      {rest['aria-expanded'] !== undefined ? <Icon name={rest['aria-expanded'] ? 'chevron-up' : 'chevron-down'} size="sm" /> : (current || chevron === 'always') && chevron && !mark && <Icon name="chevron-right" size="sm" />}
    </>
  ) : <span className={s.menuBody}>{children}</span>;
  const more = { className: cls, 'aria-describedby': describedBy, ...(label !== undefined ? { 'aria-label': label } : {}), ...(shown ? { 'data-shown': shown } : {}) };
  const item = typeof rest.href === 'string'
    ? <LinkItem {...rest} {...more}>{content}</LinkItem>
    : <button {...rest} type="button" {...more}>{content}</button>;
  if (!shown) return item;
  return (
    <Tooltip content={label ?? detail ?? ''} lines={label !== undefined && detail ? [detail] : []} placement="end" isDisabled={!short || !(label ?? detail)}>
      <Focusable>{item}</Focusable>
    </Tooltip>
  );
}

type LinkItemProps = ItemLook & Omit<ComponentPropsWithRef<'a'>, 'className' | 'children'> & { href: string };

/** A link item renders the href every kit link renders: React Aria's router resolves it (in the Hub, hubHref: a '#/'
 *  route, an /auth page and an http(s) URL as given, a '/x' path, '//host' too, as the in-Hub hash '#/x', anything else,
 *  another scheme included, as '#/'), and an http(s) URL opens a new tab without opener, as a kit Link's does. */
function LinkItem({ className, children, href, ...rest }: LinkItemProps) {
  const shown = useAriaRouter().useHref(href);
  return (
    <a {...rest} {...anchorProps(shown, rest)} className={className}>
      {children}
    </a>
  );
}
