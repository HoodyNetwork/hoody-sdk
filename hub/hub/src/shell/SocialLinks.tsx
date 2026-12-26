// Hoody on X and the Hoody SDK on GitHub, as two quiet marks in the top bar: no frame, the muted ink, the full ink under
// the pointer and the keyboard focus, close together as one pair. They stand in the bar only while it has room for them
// beside a search field at its whole width; else the same two links are rows of the account menu (Switchers.tsx), so
// they are always at exactly one of the two places. Web only: the terminal Hub draws its own bar and account menu.
import { type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { Link as AriaLink } from 'react-aria-components';
import { Icon } from '@kit/icons';
import { Tooltip } from '@kit/overlays/Popover';
import { useStrings } from '@kit/strings';
import { SOCIAL } from './publicLinks';
import strings from './strings.en.json';
import s from './TopBar.module.css';

/** The search field's preferred width (TopBar.module.css `.search` takes the same number as its flex-basis). */
const SEARCH_WIDTH = 260;
/** The row's gap beside the pair (TopBar.module.css `.end`, --sp-2). */
const GAP = 8;

/**
 * Whether the bar has room for the pair: never at the cost of the search field, which gives up width before a picker
 * or a button does. `spacer` is the bar's empty middle; what it holds and what the field lacks of its whole width say
 * how much is free, so a long computer name, a longer language, a badge or the open AI panel all count. True where
 * nothing can be measured. `field`: whether the bar draws the search field now (a design may leave it out).
 */
export function useSocialRoom(search: RefObject<HTMLElement | null>, spacer: RefObject<HTMLElement | null>, field = true): boolean {
  const [room, setRoom] = useState(true);
  const shown = useRef(room);
  shown.current = room;
  useLayoutEffect(() => {
    const drawn = search.current;
    const middle = spacer.current;
    if (!drawn || !middle) return;
    const measure = () => {
      const box = drawn.getBoundingClientRect();
      if (box.width === 0) return;
      const free = middle.getBoundingClientRect().width + box.width - SEARCH_WIDTH;
      // Two square marks as tall as the bar's controls (the field is one). Shown, they already took their room, so the
      // two answers agree at every width and the pair never flickers; the pixel is for fractions.
      setRoom(shown.current ? free >= -1 : free >= 2 * box.height + GAP);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    // The field and the middle take up every change of the bar and of what stands in it.
    const ro = new ResizeObserver(measure);
    ro.observe(drawn);
    ro.observe(middle);
    return () => ro.disconnect();
  }, [search, spacer, field]);
  return room || !field;
}

/** The two marks, each named by its tooltip's words. */
export function SocialLinks() {
  const t = useStrings(strings);
  return (
    <span className={s.social}>
      {SOCIAL.map((x) => (
        <Tooltip key={x.id} placement="bottom" content={t(x.label)}>
          <AriaLink href={x.href} target="_blank" rel="noopener noreferrer" className={s.socialLink} aria-label={t(x.label)}>
            <Icon name={x.icon} size={x.id === 'x' ? 'sm' : 'md'} />
          </AriaLink>
        </Tooltip>
      ))}
    </span>
  );
}
