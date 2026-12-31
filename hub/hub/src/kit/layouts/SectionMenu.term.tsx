// Section menus in the terminal (SettingsPage's menu, the Guide's index): a column of items on a rail. The current
// item carries the bar mark '▌' and bold text (the web's 3 px ink bar), so it reads in mono; the focused one is on
// the focus plate (focusInk). An item calls onClick, as the web button and link do; an item with href then navigates, unless the handler
// called preventDefault (a web link then stays put: the Guide's index jumps itself and keeps its query in the URL).
import { createContext, useContext, useLayoutEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type * as Web from './SectionMenu';
import { useGoTerm } from '../../term/app/nav';
import { Box, Pressable, Text } from '../../term/prim';
import { pressEvent, type TermEvent } from '../../term/jsx/element';
import { PixelSign } from '../PixelSign';
import { Monogram } from '../data/Display';
import { Icon } from '../icons';
import { focusInk } from '@term/kit';

export type { SectionMenuItemProps } from './SectionMenu';

/** What a web onClick handler receives here: the compat runtime's own keyboard click (pressEvent, detail 0), so a
 *  handler reading preventDefault, button or detail sees what a raw <button> or <a> press gives it. */
const click = (): TermEvent => pressEvent(null);

const Signs = createContext<{ reserve: boolean; count: Dispatch<SetStateAction<number>> } | null>(null);

/** Items can be supplied by a component, so only the mounted items know which have signs. */
export const SectionMenuList: typeof Web.SectionMenuList = ({ children, hidden }) => {
  const [total, count] = useState(0);
  if (hidden) return <></>;
  return (
    <Box dir="column" border={['left']} borderColour="line" shrink={0}>
      <Signs.Provider value={{ reserve: total > 0, count }}>{children}</Signs.Provider>
    </Box>
  );
};

/** Terminal SectionMenuItem — expose a section action in the overflow menu. */
export const SectionMenuItem: typeof Web.SectionMenuItem = (p) => {
  const go = useGoTerm();
  const list = useContext(Signs);
  const count = list?.count;
  const lead = p.pixel ? <PixelSign name={p.pixel} /> : p.icon ? <Icon name={p.icon} tone={p.iconTone} /> : p.monogram && <Monogram {...p.monogram} />;
  const signed = !!lead;
  useLayoutEffect(() => {
    if (!signed || !count) return;
    count(n => n + 1);
    return () => count(n => n - 1);
  }, [signed, count]);
  const { current, children, state, href, onClick } = p;
  // A row stays short here: its value only where the caller asks for the whole entry.
  const summary = p.shown === 'full' ? p.summary : undefined;
  // aria-current's own token when the caller names one ('page' for a link to the shown screen), as the web reads it.
  const ariaCurrent = p['aria-current'];
  // The accessible name: aria-label when the caller gives one (an item whose children are not plain text), else the text.
  const label = p['aria-label'];
  const name = typeof label === 'string' && label !== '' ? label : typeof children === 'string' ? children : undefined;
  const currentState = typeof ariaCurrent === 'string' && ariaCurrent !== 'true' && ariaCurrent !== 'false' ? ariaCurrent : true;
  const disabled = p.href === undefined && p.disabled === true;
  const press = (): void => {
    if (disabled) return;
    const e = click();
    onClick?.(e as never); // contract-any: a terminal press has no DOM MouseEvent; the compat click stands in
    if (typeof href === 'string' && !e.defaultPrevented) go(href);
  };
  return (
    <Pressable dir="row" disabled={disabled} hoverFill onPress={press}
      sem={{ role: typeof href === 'string' ? 'link' : 'button', ...(name !== undefined ? { name } : {}), ...(state || summary ? { description: state || summary } : {}), ...(current ? { current: currentState } : {}) }}>
      {({ focused }) => {
        // A label wider than the menu wraps under itself (two lines at most), never cut mid-word.
        const words = <Text maxLines={2} shrink={1} colour={disabled ? 'faint' : current ? 'ink' : 'muted'} bold={current} {...focusInk(focused)}>{children}{' '}</Text>;
        return (
          <>
            <Text shrink={0} colour={disabled ? 'faint' : current ? 'ink' : 'muted'} bold={current} {...focusInk(focused)}>{current ? '▌' : ' '}</Text>
            {(list?.reserve || lead) && <Box dir="row" width={2} shrink={0}>{lead}</Box>}
            {/* What is wrong or not saved in it, else what is set there now, in a line under the name. */}
            {state || summary ? <Box dir="column" shrink={1}>{words}<Text colour={state ? 'warn' : 'muted'} {...focusInk(focused)}>{state || summary}</Text></Box> : words}
            {p.shown === 'brief' && p.tail && <Text truncate shrink={1000} colour="muted">{p.tail}</Text>}
          </>
        );
      }}
    </Pressable>
  );
};
