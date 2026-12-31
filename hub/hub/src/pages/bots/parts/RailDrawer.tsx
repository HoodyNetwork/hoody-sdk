// A large drawer with a section rail (the kit section menu): one section at a time, the rest a click away.
// The four chat sections stay one press away at every width. Keep their content mounted on resize.
import { CardScope, Drawer, PanelSections, SectionMenuItem, type DrawerProps, type PanelSection } from "@kit";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { hostEnv } from "@core";
import s from "./pane.module.css";

export type RailSection<K extends string> = PanelSection<K>;

interface Props<K extends string> extends Omit<
  DrawerProps,
  "size" | "children"
> {
  sections: readonly RailSection<K>[];
  active: K;
  onSelect: (id: K) => void;
  /** Accessible name of the rail. */
  railLabel: string;
  /** Labels over sections that belong together, in rail order; sections in no group follow them. The ids and the drawer URL do not change. */
  groups?: ReadonlyArray<{ label: string; ids: readonly K[] }>;
  quickSections?: boolean;
  children: ReactNode;
}

export function RailDrawer<K extends string>({
  sections,
  active,
  onSelect,
  railLabel,
  groups,
  quickSections,
  children,
  ...drawer
}: Props<K>) {
  const start = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const body = start.current?.closest?.('[data-drawer-body]');
    if (body) body.scrollTop = 0;
  }, [active]);
  return (
    <Drawer {...drawer}{...(sections.length === 1 ? { size: 'md' as const, height: 'fit' as const } : { size: 'lg' as const })}>
      {sections.length === 1 ? (
        <div ref={start}><CardScope panelSections>{children}</CardScope></div>
      ) : quickSections && hostEnv().browserPage === true ? (
        <div ref={start} className={s.appPanel} data-panel-sections="">
          <div role="group" aria-label={railLabel} className={s.appNav}>
            {sections.map((item) => (
              <SectionMenuItem key={item.id} aria-label={item.label} icon={item.icon}
                summary={item.summary} state={item.state} disabled={item.isDisabled}
                current={active === item.id} aria-current={active === item.id || undefined}
                onClick={() => onSelect(item.id)}>
                {item.label}
              </SectionMenuItem>
            ))}
          </div>
          <div className={s.appContent}><CardScope panelSections>{children}</CardScope></div>
        </div>
      ) : (
      <PanelSections label={railLabel} selectedKey={active} items={sections} groups={groups} onSelect={onSelect}>
        {children}
      </PanelSections>
      )}
    </Drawer>
  );
}
