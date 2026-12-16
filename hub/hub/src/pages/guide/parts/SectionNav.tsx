// The sticky section index on the left (a plain horizontal tab strip on narrow screens), in the kit's section-menu
// look. On narrow viewports it drops item icons and trailing chevrons so active tabs stay underlined text without fills.
import { Kbd, RowNote, SectionMenuItem, useContainerNarrow, useStrings, type IconName } from '@kit';
import { useEffect, useRef } from 'react';
import { links } from '../links';
import type { SectionId } from '../logic';
import strings from '../strings.en.json';
import { IndexList } from './IndexList';
import s from './guide.module.css';

const STRIP_BELOW_PX = 760;

const sectionIcons: Record<SectionId, IconName> = {
  ask: 'sparkle', connect: 'terminal', skills: 'scripts', build: 'apps', links: 'link', bots: 'bot',
  tools: 'sliders', try: 'play', realms: 'globe', topics: 'guide', keys: 'command', look: 'settings',
};

interface Props {
  sections: readonly SectionId[];
  current: SectionId | undefined;
  onPick: (id: SectionId) => void;
}

/** Section navigation rail on wide screens and plain scrollable tab strip on narrow screens. */
export function SectionNav({ sections, current, onPick }: Props) {
  const t = useStrings(strings);
  const nav = useRef<HTMLElement>(null);
  const strip = useContainerNarrow(STRIP_BELOW_PX, nav);

  // On a phone the index is a strip: keep the current tab in view.
  useEffect(() => {
    const el = nav.current?.querySelector<HTMLElement>('[aria-current="location"]');
    if (el && nav.current && nav.current.scrollWidth > nav.current.clientWidth) {
      const item = el.getBoundingClientRect();
      const box = nav.current.getBoundingClientRect();
      // A relative distance works with both positive and negative scroll origins.
      const delta = item.left + item.width / 2 - (box.left + box.width / 2);
      nav.current.scrollBy({ left: delta, behavior: 'auto' });
    }
  }, [current]);

  return (
    <nav className={s.index} aria-label={t('sections.label')} ref={nav}>
      <IndexList>
        {sections.map((id) => (
          <SectionMenuItem
            key={id}
            href={`#${links.section(id)}`}
            current={id === current}
            // Strip tabs omit icons and trailing chevrons so the active tab stays a plain underlined tab, never a grey button.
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
