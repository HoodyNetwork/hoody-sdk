// A link to one section of a computer's tab (`&at=<name>`, links.ts): the tab opens with that section in view and its heading
// focused, so a screen reader says where the person is. The key is read once and dropped (replace), so Back leads to where the
// link was. Network does the same for its Firewall, with its own wait for the diagram above it.
import { focusSection, useSearchParam } from '@kit';
import { useEffect } from 'react';

const EVERY_MS = 100;
/** How long the section is waited for: the tab's reads may still be out. */
const TRIES = 50;
/** How many tries the content above it gets to settle, when `settled` never says so. */
const SETTLE = 10;

export function useLanding(name: string, section: string, settled: boolean): void {
  const [at, setAt] = useSearchParam('at');
  useEffect(() => {
    if (at !== name) return undefined;
    let timer: ReturnType<typeof setTimeout>;
    const land = (tries: number): void => {
      if ((settled || tries >= SETTLE) && focusSection(section)) setAt(undefined, { replace: true });
      else if (tries < TRIES) timer = setTimeout(land, EVERY_MS, tries + 1);
    };
    timer = setTimeout(land, EVERY_MS, 1);
    return () => clearTimeout(timer);
  }, [at, setAt, name, section, settled]);
}
