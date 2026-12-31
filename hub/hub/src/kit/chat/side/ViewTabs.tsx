// The tabs of the panel beside a talk, joined to the page under them as every row of tabs in the Hub (controls/joined.module.css). Each
// has its sign. The row is measured, not guessed, so it holds in every language and at every width the panel is drawn to. What gives way:
// first the words of the tabs that are not open (the sign stays, the word is its name and its tooltip), then the last tabs go into the
// menu at the row's end. Opening another tab never changes which of the three it is, and the open tab is as wide as the longest word needs,
// so the tabs after it stay where they are.
import { useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { hostEnv } from '@core';
import { cx } from '../../controls/Button';
import { joinedTabs } from '../../controls/joined';
import { useTabAir } from '../../controls/tabAir';
import { Tooltip } from '../../overlays/Overlays';
import { PixelSign, type PixelSignName } from '../../PixelSign';
import { fitTabs, type TabsFit } from './fit.pure';
import type { SideView } from './read.pure';
import { TabPress } from './TabPress';
import s from './side.module.css';

const VIEW_SIGN: Readonly<Record<SideView, PixelSignName>> = { changes: 'changes', terminal: 'terminal', browser: 'window', files: 'folder', desktop: 'screen', preview: 'preview', about: 'details' };

interface Props {
  views: readonly SideView[];
  view: SideView;
  /** Where something new came while another tab was open. */
  fresh: ReadonlySet<SideView>;
  label: string;
  word: (v: SideView) => string;
  /** The name of a tab with something new. */
  freshName: (v: SideView) => string;
  onPick: (v: SideView) => void;
  /** The row's end, with the menu that takes the tabs without room. */
  end: (rest: readonly SideView[]) => ReactNode;
}

const widths = (row: Element | null | undefined): number[] => [...(row?.children ?? [])].map((x) => x.getBoundingClientRect().width);

export function ViewTabs({ views, view, fresh, label, word, freshName, onPick, end }: Props) {
  const row = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLSpanElement>(null);
  const [fit, setFit] = useState<TabsFit>({ words: true, shown: Infinity, open: 0 });
  useLayoutEffect(() => {
    if (hostEnv().browserPage !== true) return undefined; // a terminal lays its rows out itself
    const look = () => {
      const room = row.current?.clientWidth;
      if (!room || !ruler.current) return; // not drawn
      const next = fitTabs(room, widths(ruler.current?.children[0]), widths(ruler.current?.children[1]));
      setFit((was) => (was.words === next.words && was.shown === next.shown && was.open === next.open ? was : next));
    };
    look();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const seen = new ResizeObserver(look);
    if (row.current) seen.observe(row.current);
    if (ruler.current) seen.observe(ruler.current); // the letters arrive, or another language
    return () => seen.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the tabs by their names
  }, [views.join()]);
  useTabAir(row, fit.words && fit.shown >= views.length);
  // The open one is always in the row: from the menu it takes the last place.
  const first = views.slice(0, fit.shown);
  const shown = first.includes(view) ? first : [...first.slice(0, -1), view];
  const rest = views.filter((v) => !shown.includes(v));
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? shown.length - 1 : (shown.indexOf(view) + (rtl ? -step : step) + shown.length) % shown.length;
    const next = shown[to];
    if (!next) return;
    onPick(next);
    row.current?.querySelector<HTMLElement>(`[data-view="${next}"]`)?.focus();
  };
  const look = cx(joinedTabs.tab, s.benchTab);
  return (
    <>
      <div ref={row} className={s.benchTabs} role="tablist" aria-label={label} tabIndex={-1} onKeyDown={keys} data-signs={fit.words ? undefined : ''} style={fit.words ? undefined : { '--open-tab': `${fit.open}px` } as CSSProperties}>
        {shown.map((v) => (
          <Tooltip key={v} content={word(v)} isDisabled={fit.words || v === view}>
            <TabPress onPress={() => onPick(v)}><button type="button" role="tab" data-view={v} aria-selected={v === view} aria-label={fresh.has(v) ? freshName(v) : word(v)} tabIndex={v === view ? 0 : -1} className={look}>
              <span className={s.sign}><PixelSign name={VIEW_SIGN[v]} size={18} />{fresh.has(v) && <span className={s.news} aria-hidden="true" />}</span>
              {(fit.words || v === view) && <span className={s.benchWord} data-word={word(v)}>{word(v)}</span>}
            </button></TabPress>
          </Tooltip>
        ))}
      </div>
      {/* What the tabs would need, with their words and without: drawn nowhere, and its words are only the style's. A terminal measures nothing. */}
      {hostEnv().browserPage === true && (
        <span ref={ruler} className={s.ruler} aria-hidden="true">
          {[true, false].map((words) => <span key={String(words)}>{views.map((v) => <span key={v} className={look}><span className={s.sign}><PixelSign name={VIEW_SIGN[v]} size={18} /></span>{words && <span className={s.benchWord} data-word={word(v)} />}</span>)}</span>)}
        </span>
      )}
      {end(rest)}
    </>
  );
}
