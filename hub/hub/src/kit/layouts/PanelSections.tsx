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
  /** What is wrong in it: said in place of the value, with a warning sign at the entry's end. */
  fault?: string | undefined;
  isDisabled?: boolean;
  disabledReason?: string;
}

interface PanelSectionsProps<K extends string> {
  label: string;
  /** None is chosen only in `steps`, where the list then has the panel to itself. */
  selectedKey: K | undefined;
  items: readonly PanelSection<K>[];
  groups?: ReadonlyArray<{ label: string; ids: readonly K[] }>;
  /** At narrow widths, keep a short set of destinations visible or expand the active panel in place. `steps`: the list alone,
   *  then the chosen section alone; the window's own back arrow leads to the list again (`onSteps` says when it is so). */
  compact?: 'menu' | 'grid' | 'accordion' | 'steps';
  /** With `steps`: whether the list and the section now take turns. */
  onSteps?: (steps: boolean) => void;
  onSelect: (id: K) => void;
  /** Out of view while another step of the window shows; everything in it stays as it is. */
  hidden?: boolean;
  /** Optional strip within the selected section, sharing its content inset. */
  tabs?: ReactNode;
  children: ReactNode;
}

/** One list at every size. Keep the section mounted while the disclosure is open. */
export function PanelSections<K extends string>({ label, selectedKey: active, items: sections, groups, compact = 'menu', onSteps, onSelect, hidden = false, tabs, children }: PanelSectionsProps<K>) {
  const root = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const narrow = useContainerNarrow(700, root);
  const [expanded, setExpanded] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const accordion = narrow && compact === 'accordion';
  const disclosure = narrow && compact === 'menu';
  const steps = narrow && compact === 'steps';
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
  const tellSteps = useRef(onSteps);
  tellSteps.current = onSteps;
  useLayoutEffect(() => { tellSteps.current?.(steps); }, [steps]);
  // What was pressed is out of view after a step: the focus goes on to the section, and back to its entry in the list. Before the
  // next frame, so a caller that leads to one field in it (a frame later) has the last word.
  const stepped = useRef(active);
  useLayoutEffect(() => {
    const from = stepped.current;
    stepped.current = active;
    if (!steps || from === active) return;
    if (active !== undefined) root.current?.querySelector?.<HTMLElement>('[data-section-body]')?.focus?.({ preventScroll: true });
    else if (from !== undefined) root.current?.querySelector?.<HTMLElement>(`nav [data-section="${from}"]`)?.focus?.();
  }, [active, steps]);
  // As a step of a window it takes the focus when it comes into view: what opened it is gone. On the whole of it, so the next Tab
  // reaches the list first.
  useLayoutEffect(() => {
    const el = root.current;
    if (compact === 'steps' && !hidden && el && !el.contains?.(document.activeElement)) el.focus?.({ preventScroll: true });
  }, [compact, hidden]);
  // In a low window the list scrolls by itself: an address that opens a late section shows its entry too.
  useLayoutEffect(() => {
    if (!narrow) root.current?.querySelector?.('nav [aria-current="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [active, narrow]);
  // Keep this keyed sibling in the same parent across all three compact presentations.
  const content = (
    <div key="body" id={body} hidden={(accordion && collapsed) || (steps && active === undefined)} className={s.content}
      {...(compact === 'steps' ? { 'data-section-body': '', tabIndex: -1, role: 'region', 'aria-label': current?.label } : {})}>
      <CardScope panelSections>{tabs}{children}</CardScope>
    </div>
  );
  const item = (section: PanelSection<K>) => (
    <SectionMenuItem
      key={`section-${section.id}`}
      {...(compact === 'steps' ? { 'data-section': section.id } : {})}
      current={section.id === active}
      aria-current={section.id === active ? 'true' : undefined}
      aria-label={section.label}
      disabled={section.isDisabled}
      aria-expanded={accordion ? section.id === active && !collapsed : undefined}
      aria-controls={accordion && section.id === active ? body : undefined}
      icon={section.icon ?? (accordion ? 'apps' : undefined)}
      summary={section.summary}
      {...(compact === 'accordion' ? { shown: 'full' as const } : {})}
      state={section.fault ?? (section.isDisabled && section.disabledReason ? section.disabledReason : section.state)}
      {...(section.fault ? { sign: { icon: 'warn' as const, tone: 'danger' as const } } : {})}
      // Beside its panel the chosen row is told by its surface: an arrow would take room from its words, and they would wrap anew.
      chevron={steps ? 'always' : narrow}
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
      <nav key="nav" className={s.rail} aria-label={label} hidden={steps && active !== undefined}>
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
    <div ref={root} className={cx(s.layout, accordion && s.accordion, narrow && compact === 'grid' && s.grid)} data-panel-sections={hidden ? undefined : ''} data-compact={narrow || undefined}
      data-mode={narrow ? compact : undefined} hidden={hidden} tabIndex={compact === 'steps' ? -1 : undefined}
      role={accordion || compact === 'steps' ? 'group' : undefined} aria-label={accordion || compact === 'steps' ? label : undefined}>
      {accordion ? (current ? items : [...items, content]) : [nav, content]}
    </div>
  );
}
