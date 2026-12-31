// The page's view switch: one page with several views, each its own layout (Plans & billing).
// The page owns the value and the switch. The strip stands in the full-width header when it fits.

import type { ReactNode } from 'react';
import { HeadSlot } from './headSlot';
import { Tabs, type TabItem } from '../controls/Tabs';

/** One view: a tab with no panel and no link of its own (the page switches the view in `onChange`). The fields are
 * forbidden in the type and dropped by the strip, so a TabItem passed as a view cannot draw a tabpanel or a link. */
export type PageView<K extends string = string> = Pick<TabItem<K>, 'id' | 'label' | 'badge' | 'badgeUnit' | 'isDisabled'> & {
  content?: never;
  href?: never;
};

export interface PageViews<K extends string = string> {
  /** Accessible name of the view bar. */
  label: string;
  items: readonly PageView<K>[];
  shown?: number;
  /** The open view. */
  value: K;
  /** The page switches the view (a search parameter or another route). */
  onChange: (id: K) => void;
  /** Route views: each view's own address. The strip then draws every view as a link (a middle-click, Ctrl/Cmd-click or
   * Copy link on a tab works), and `onChange` still switches. The address comes from here, never from an item: a view
   * item stays bare. */
  hrefOf?: (id: K) => string;
}

/** The view bar: bar-only Tabs, the open view's layout being the page itself. */
export function ViewStrip<K extends string>({ views, className }: { views: PageViews<K>; className?: string }): ReactNode {
  return (
    <HeadSlot place="tabs">
      <div className={className}>
        <Tabs
          label={views.label}
          shown={views.shown}
          items={views.items.map(({ id, label, badge, badgeUnit, isDisabled }) => ({ id, label, badge, badgeUnit, isDisabled, href: views.hrefOf?.(id) }))}
          value={views.value}
          onChange={views.onChange}
        />
      </div>
    </HeadSlot>
  );
}
