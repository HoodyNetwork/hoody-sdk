// The sticky section index on the left (a plain horizontal tab strip on narrow screens), in the kit's section-menu
// look. On narrow viewports it drops item icons and trailing chevrons so active tabs stay underlined text without fills.
import { hostEnv } from '@core';
import { Kbd, RowNote, SectionMenuItem, useStrings, type IconName, type PixelSignName } from '@kit';
import { useEffect, useRef } from 'react';
import { links } from '../links';
import type { SectionId } from '../logic';
import strings from '../strings.en.json';
import { IndexList, useIndexStrip } from './IndexList';
import s from './guide.module.css';

const sectionIcons: Record<SectionId, IconName> = {
  ask: 'sparkle', connect: 'extension', skills: 'skill', build: 'file-code', links: 'link', bots: 'bot',
  tools: 'apps', try: 'play', realms: 'realm', topics: 'guide', keys: 'command', look: 'sun',
};

const signs: Record<SectionId, PixelSignName> = {
  ask: 'ai', connect: 'plug', skills: 'book', build: 'terminal', links: 'web', bots: 'bot',
  tools: 'hub', try: 'bolt', realms: 'office', topics: 'list', keys: 'laptop', look: 'window',
};

interface Props {
  sections: readonly SectionId[];
  current: SectionId | undefined;
  onPick: (id: SectionId) => void;
}

/** The rail item to keep shown: the rail link the keyboard is on, else the current item. */
function railItem(rail: HTMLElement): HTMLElement | null {
  const focused = rail.ownerDocument.activeElement as HTMLElement | null;
  if (focused && focused !== rail && rail.contains(focused)) return focused;
  return rail.querySelector<HTMLElement>('[aria-current="location"]');
}

/** When the rail scrolls itself (a short window, web only: the terminal's rail is not capped), scroll it by the least
 *  that shows its item (railItem). */
function revealInRail(rail: HTMLElement) {
  // Written as "not taller than it shows": where a size is not known (no layout), nothing moves.
  if (hostEnv().browserPage !== true || !(rail.scrollHeight > rail.clientHeight)) return;
  const el = railItem(rail);
  if (!el) return;
  const item = el.getBoundingClientRect();
  const box = rail.getBoundingClientRect();
  // Inside the rail's padding, which is the room its items' focus ring takes (guide.module.css).
  const style = hostEnv().browserPage === true ? getComputedStyle(rail) : null;
  const above = item.top - (box.top + (parseFloat(style?.paddingTop ?? '') || 0));
  const below = item.bottom - (box.bottom - (parseFloat(style?.paddingBottom ?? '') || 0));
  if (above < 0) rail.scrollBy({ top: above, behavior: 'auto' });
  else if (below > 0) rail.scrollBy({ top: below, behavior: 'auto' });
}

/** Section navigation rail on wide screens and plain scrollable tab strip on narrow screens. */
export function SectionNav({ sections, current, onPick }: Props) {
  const t = useStrings(strings);
  const nav = useRef<HTMLElement>(null);
  // The guide box's width, as the stylesheet's strip rule reads it; never the nav's own (always 192 px as a rail).
  const strip = useIndexStrip(nav);

  // Keep the current item in view. On a phone the index is a strip: centre the current tab. On a short window the rail
  // scrolls itself (it is never taller than the window): bring the current item just into view (the rail link the
  // keyboard is on comes first, as on a resize below), moving the rail only as far as needed. The index's own scroll
  // only, never the page's (scrollIntoView would move the page too).
  useEffect(() => {
    const el = nav.current?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!el || !nav.current) return;
    // In a browser the strip's list scrolls on the strip (guide.module.css); in a terminal the index itself does.
    const wide = [nav.current, nav.current.firstElementChild].find((x) => x && x.scrollWidth > x.clientWidth);
    if (wide) {
      const item = el.getBoundingClientRect();
      const box = wide.getBoundingClientRect();
      // A relative distance works with both positive and negative scroll origins.
      const delta = item.left + item.width / 2 - (box.left + box.width / 2);
      wide.scrollBy({ left: delta, behavior: 'auto' });
    } else revealInRail(nav.current);
  }, [current]);

  // The rail gets shorter with the window (its height is capped by the room it sticks in, web only): keep shown the rail
  // link the keyboard is on, else the current item. The terminal has no ResizeObserver (a strict global there).
  useEffect(() => {
    const el = nav.current;
    if (!el || hostEnv().browserPage !== true || typeof ResizeObserver === 'undefined') return;
    const keep = () => {
      if (el.scrollWidth <= el.clientWidth) revealInRail(el);
    };
    const ro = hostEnv().browserPage === true ? new ResizeObserver(keep) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  return (
    <nav className={s.index} aria-label={t('sections.label')} ref={nav}>
      <IndexList>
        {sections.map((id) => (
          <SectionMenuItem
            key={id}
            href={`#${links.section(id)}`}
            current={id === current}
            // Strip tabs omit icons and trailing chevrons so the active tab stays a plain underlined tab, never a grey button.
            pixel={!strip && hostEnv().browserPage === true ? signs[id] : undefined}
            icon={strip ? undefined : sectionIcons[id]}
            chevron={!strip}
            aria-current={id === current ? 'location' : undefined}
            onClick={(e) => {
              // A new tab, copy-link or modified click keeps the real URL.
              if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              onPick(id);
            }}
          >
            {t(`ix.${id}`)}
          </SectionMenuItem>
        ))}
      </IndexList>
      {!strip && (
        <div className={s.hint}>
          <RowNote>
            <Kbd>{t('ix.key.j')}</Kbd> <Kbd>{t('ix.key.k')}</Kbd> {t('ix.hintAfter')}
          </RowNote>
        </div>
      )}
    </nav>
  );
}
