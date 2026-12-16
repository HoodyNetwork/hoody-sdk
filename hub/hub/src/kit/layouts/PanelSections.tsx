// PanelSections renders grouped destinations and identifies the selected section.
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Icon, type IconName } from '../icons';
import { cx } from '../controls/Button';
import { useContainerNarrow } from '../media';
import { CardScope } from './CardEdge';
import { SectionMenuItem, SectionMenuList } from './SectionMenu';
import s from './PanelSections.module.css';

export interface PanelSection<K extends string> {
  id: K;
  label: string;
  icon?: IconName;
  summary?: string;
  /** A draft or unresolved write replaces the saved value. */
  state?: string;
  isDisabled?: boolean;
  disabledReason?: string;
}

interface PanelSectionsProps<K extends string> {
  label: string;
  selectedKey: K;
  items: readonly PanelSection<K>[];
  groups?: ReadonlyArray<{ label: string; ids: readonly K[] }>;
  /** At narrow widths, keep a short set of destinations visible or expand the active panel in place. */
  compact?: 'menu' | 'grid' | 'accordion';
  onSelect: (id: K) => void;
  /** Optional strip within the selected section, sharing its content inset. */
  tabs?: ReactNode;
  children: ReactNode;
}

/** One list at every size. Keep the section mounted while the disclosure is open. */
export function PanelSections<K extends string>({ label, selectedKey: active, items: sections, groups, compact = 'menu', onSelect, tabs, children }: PanelSectionsProps<K>) {
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const narrow = useContainerNarrow(700, root);
  const [expanded, setExpanded] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const accordion = narrow && compact === 'accordion';
  const disclosure = narrow && compact === 'menu';
  const body = useId();
  const previous = useRef(active);
  const menu = useId();
  const current = sections.find((x) => x.id === active);
  useLayoutEffect(() => {
    if (!narrow || active !== previous.current) setExpanded(false);
    if (active !== previous.current) {
      setCollapsed(false);
      const scroller = root.current?.closest?.('[data-drawer-body], [data-dialog-scroll], [data-panel-body]');
      if (scroller && !accordion) scroller.scrollTop = 0;
      previous.current = active;
    }
  }, [active, narrow, accordion]);
  // Keep this keyed sibling in the same parent across all three compact presentations.
  const content = (
    <div key="body" id={body} hidden={accordion && collapsed} className={s.content}>
      <CardScope panelSections>{tabs}{children}</CardScope>
    </div>
  );
  const item = (section: PanelSection<K>) => (
    <SectionMenuItem
      key={`section-${section.id}`}
      current={section.id === active}
      aria-current={section.id === active ? 'true' : undefined}
      aria-label={section.label}
      disabled={section.isDisabled}
      aria-expanded={accordion ? section.id === active && !collapsed : undefined}
      aria-controls={accordion && section.id === active ? body : undefined}
      icon={section.icon ?? (accordion ? 'apps' : undefined)}
      summary={section.summary}
      state={section.isDisabled && section.disabledReason ? section.disabledReason : section.state}
      onClick={() => {
        if (accordion && section.id === active) {
          setCollapsed(!collapsed);
          return;
        }
        if (disclosure) {
          setExpanded(false);
          toggle.current?.focus();
          const scroller = root.current?.closest?.('[data-drawer-body], [data-dialog-scroll], [data-panel-body]');
          if (scroller) scroller.scrollTop = 0;
        }
        onSelect(section.id);
      }}
    >
      {section.label}
    </SectionMenuItem>
  );
  const grouped = new Set(groups?.flatMap((g) => g.ids));
  const tail = sections.filter((x) => !grouped.has(x.id));
  const entries = [
    ...(groups ?? []).flatMap((g) => [
      <span key={`group-${g.label}`} className={s.group}>{g.label}</span>,
      ...g.ids.flatMap((id) => sections.filter((x) => x.id === id)),
    ]),
    ...(groups?.length && tail.length ? [<span key="divider" className={s.divider} aria-hidden="true" />] : []),
    ...tail,
  ];
  const items = entries.flatMap((entry) => {
    if (!('id' in entry)) return [entry];
    return accordion && entry.id === active ? [item(entry), content] : [item(entry)];
  });
  const nav = (
      <nav key="nav" className={s.rail} aria-label={label}>
        {disclosure && (
          <button type="button" ref={toggle} className={cx(s.toggle, expanded && s.expanded)} aria-expanded={expanded} aria-controls={menu}
            onClick={() => setExpanded(!expanded)}>
            <Icon name={current?.icon ?? 'apps'} />
            <span className={s.scope}>{label}</span>
            <span className={s.active}>{current?.label}</span>
            <Icon name={expanded ? 'chevron-up' : 'chevron-down'} />
          </button>
        )}
        <SectionMenuList id={menu} className={s.menu} hidden={disclosure && !expanded}>
          {items}
        </SectionMenuList>
      </nav>
  );
  return (
    <div ref={root} className={cx(s.layout, accordion && s.accordion, narrow && compact === 'grid' && s.grid)} data-panel-sections="" data-compact={narrow || undefined}
      data-mode={narrow ? compact : undefined} role={accordion ? 'group' : undefined} aria-label={accordion ? label : undefined}>
      {accordion ? (current ? items : [...items, content]) : [nav, content]}
    </div>
  );
}
