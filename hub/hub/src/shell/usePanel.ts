// A window of the shell whose code comes with its first opening.
import { startTransition, useEffect, useState } from 'react';
import { findHeld } from './bar/find/FindFrame';
import { chunkLoadFailed, inTime } from './staleChunk';
import { holdTyping } from './typedAhead';

/** `field`: the name of the field the panel opens on. What is typed while the panel loads is kept for it (typedAhead.ts).
 *  `early`: the panel is there before it is opened, drawn closed when nothing else is to be drawn. */
export function usePanel<C>(open: boolean, setOpen: (open: boolean) => void, load: () => Promise<C>, field?: string, early = false) {
  const [Panel, setPanel] = useState<C | null>(null);
  useEffect(() => {
    if (!early || open || Panel) return undefined;
    let live = true;
    // A failure says nothing: the opening tries again, and says it.
    load().then((component) => { if (live) startTransition(() => setPanel(() => component)); }, () => undefined);
    return () => { live = false; };
  }, [early, open, Panel, load]);
  useEffect(() => {
    if (!open || Panel) return;
    let live = true;
    let shown = false;
    const held = field === undefined ? undefined : findHeld() ?? holdTyping(field);
    const cancel = (event: KeyboardEvent) => {
      // Escape inside a word being composed ends that word, not the panel.
      if (event.key === 'Escape' && !event.isComposing) setOpen(false);
    };
    window.addEventListener('keydown', cancel);
    void inTime(load()).then(async (component) => {
      await held?.settled();
      return component;
    }).then(
      (component) => {
        if (!live) return;
        shown = true;
        setPanel(() => component);
      },
      (error: unknown) => {
        if (!live) return;
        held?.keep();
        setOpen(false);
        void chunkLoadFailed(error);
      },
    );
    return () => {
      live = false;
      window.removeEventListener('keydown', cancel);
      if (!shown) held?.drop();
    };
  }, [Panel, open, setOpen, load, field]);
  return Panel;
}
