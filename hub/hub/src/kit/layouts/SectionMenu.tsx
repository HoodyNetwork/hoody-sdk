// Section menus: the one look of a page's list of its own sections,
// SettingsPage's rail and the Guide's index. The list draws a 1 px solid rail on its start side; each item is a 34 px
// row in the muted text, ink on hover, no fill; the current item takes a 3 px ink bar over the rail and semibold weight.
// A caller changes the look only through these hooks, set on its own element (its phone strip sets them in its own
// query; never a class on the list or an item). Each default is the rail look, and each is set by a caller:
//   --section-menu-flow          list direction (column). Both strips: row.
//   --section-menu-gap           gap between items (0). Both strips: --sp-half.
//   --section-menu-marks         1 draws the rail and the current bar; 0 drops both and evens the padding. Both strips: 0.
//   --section-menu-row           item height (34 px, at least the touch minimum). SettingsPage strip 32 px, Guide strip 32 px (at least the touch minimum).
//   --section-menu-current-line  colour of a 2 px line under the current item (transparent). Both strips: --hx-selected-bar.
// sectionmenu.hooks.test.ts holds the defaults and the callers to this list.
import { type ComponentPropsWithRef, type ReactNode, useId } from 'react';
import { Icon, type IconName } from '../icons';
import { useRouter as useAriaRouter } from 'react-aria/private/utils/openLink';
import { anchorProps, cx } from '../controls/Button';
import s from './SectionMenu.module.css';

/** The column of items; draws the rail. */
export function SectionMenuList({ className, ...rest }: ComponentPropsWithRef<'div'>) {
  return <div {...rest} className={cx(s.list, className)} />;
}

interface ItemLook {
  icon?: IconName;
  summary?: string;
  state?: string;
  /** The section in view: the ink bar and semibold text. The caller still sets aria-current. */
  current?: boolean;
  /** False drops the current item's trailing chevron-right (a menu laid out as a horizontal strip, where the item is a
   *  chip, not a row that leads on). The expand chevron of an item with aria-expanded stays. Default true. */
  chevron?: boolean;
  className?: string;
  children: ReactNode;
}

export type SectionMenuItemProps =
  | (ItemLook & Omit<ComponentPropsWithRef<'button'>, 'className' | 'children' | 'type'> & { href?: undefined })
  | (ItemLook & Omit<ComponentPropsWithRef<'a'>, 'className' | 'children'> & { href: string });

/** One section: a button (SettingsPage scrolls to it) or, given href, a link (the Guide's anchors). */
export function SectionMenuItem(props: SectionMenuItemProps) {
  const detailId = useId();
  const { current, className, children, icon, summary, state, chevron = true, ...rest } = props;
  const detail = state || summary;
  const detailed = !!(icon || detail);
  const cls = cx(s.item, detailed && s.detailed, current && s.current, className);
  const describedBy = [rest['aria-describedby'], detail && detailId].filter(Boolean).join(' ') || undefined;
  const content = detailed ? (
    <>
      {icon && <Icon name={icon} />}
      <span className={s.words}>
        <span>{children}</span>
        {detail && <span id={detailId} data-summary={detail} aria-hidden="true" className={cx(s.detail, state && s.state)}>{detail}</span>}
      </span>
      {rest['aria-expanded'] !== undefined ? <Icon name={rest['aria-expanded'] ? 'chevron-up' : 'chevron-down'} size="sm" /> : current && chevron && <Icon name="chevron-right" size="sm" />}
    </>
  ) : children;
  if (typeof rest.href === 'string') {
    return <LinkItem {...rest} className={cls} aria-describedby={describedBy}>{content}</LinkItem>;
  }
  return <button {...rest} type="button" className={cls} aria-describedby={describedBy}>{content}</button>;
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
