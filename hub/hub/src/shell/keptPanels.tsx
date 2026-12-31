// The left menu's lists are built once. The panel of an area that was open only goes out of sight, beside Home and the Board, folded, or
// behind another area's: it comes back as it was left, its folds and its place with it. It is not drawn again meanwhile (the very same
// element). Another account or realm keeps none of them.
import { Activity, cloneElement, useRef, type HTMLAttributes, type ReactElement, type ReactNode, type RefObject } from 'react';
import { useCore } from '@core';
import { useKeptScroll } from '@kit/keptScroll';
import { AREAS, type AreaId } from './areas';

/** `data-kept` is on a panel out of sight: a page that looks for its place in the menu passes over it (pages/notes useMenuPlace). */
type Panel = ReactElement<HTMLAttributes<HTMLDivElement> & { 'data-column'?: string | undefined; 'data-kept'?: string }>;
/** The places in a panel's head that the area's own things are drawn into. */
interface Slots { tools: HTMLElement | null; row: HTMLElement | null }

/** `slots`: the places of the shown panel, also in the moment it comes back and has not told them again (each says its area with
 *  `data-of`). `panels`: draws the shown panel, or none (false), and the kept ones out of sight. */
export function useKeptPanels(shown: AreaId, tools: HTMLElement | null, row: HTMLElement | null): { slots: Slots; panels: (now: Panel | false) => ReactNode } {
  const core = useCore();
  const who = `${core.account ?? ''}\n${core.realm}`;
  const kept = useRef({ who, panels: new Map<AreaId, Panel>(), slots: new Map<AreaId, Slots>() });
  if (kept.current.who !== who) kept.current = { who, panels: new Map(), slots: new Map() };
  const { panels, slots } = kept.current;
  const was = slots.get(shown);
  const own = (el: HTMLElement | null, before: HTMLElement | null | undefined) => (el?.dataset.of === shown ? el : before?.isConnected ? before : null);
  const now: Slots = { tools: own(tools, was?.tools), row: own(row, was?.row) };
  slots.set(shown, now);
  return {
    slots: now,
    panels: (panel) => {
      if (panel) panels.set(shown, panel);
      return AREAS.map(({ id }) => {
        const it = panels.get(id), on = !!panel && id === shown;
        return it && <Activity key={id} mode={on ? 'visible' : 'hidden'}>{on ? it : cloneElement(it, { 'data-column': undefined, 'data-kept': '' })}</Activity>;
      });
    },
  };
}

/** Stands behind the list, so the list is there when it looks for it. */
export function KeptPlace({ of }: { of: RefObject<HTMLDivElement | null> }) {
  useKeptScroll(of);
  return null;
}
