// Each screen owns its header. Keep the same Select and portal target as the header changes.
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const Slot = createContext<ReactNode>(null);
export function useSectionSlot(): ReactNode {
  return useContext(Slot);
}

export function SectionStrip({ chooser, children }: { chooser: ReactNode; children: ReactNode }) {
  const [host] = useState(() => document.createElement('div'));
  const focus = useRef<HTMLElement | null>(null);
  const attach = useCallback((place: HTMLDivElement | null) => {
    if (!place) {
      const active = host.ownerDocument.activeElement;
      focus.current = active instanceof HTMLElement && host.contains(active) ? active : null;
      return;
    }
    place.append(host);
    focus.current?.focus({ preventScroll: true });
    focus.current = null;
  }, [host]);
  return (
    <Slot.Provider value={chooser ? <div ref={attach} /> : null}>
      {chooser && createPortal(chooser, host)}
      {children}
    </Slot.Provider>
  );
}
