// The person's own menu: the account icon (top bar), the person's row (left menu), and on a phone. What is in it (PersonBody.tsx) loads
// when it is first wanted, not with the Hub. Web only: the terminal draws the same groups as a list (term/shell/Menus.tsx).
import { useLayoutEffect, useRef, useState } from 'react';
import { lazyPanel } from '@kit/lazyPanel';
import { PersonButton, PersonWaits } from '@kit/person/PersonButton';
import { useStrings } from '@kit/strings';
import { bellCount, initials, useShellData } from '../context';
import { useServedPage } from '../pageLinks';
import shell from '../strings.en.json';

export interface PersonMenuProps {
  /** Where it stands: the foot of the left menu, a phone's bar, or the end of the wide bar. */
  place: 'foot' | 'phone' | 'bar';
  compact?: boolean;
  onOpenShortcuts?: () => void;
  /** Puts the open page on the Board; absent where the page can't be a tile. */
  board?: { label: string; onPress: () => void };
}

const load = () => import('./PersonBody');
const PersonBody = lazyPanel(load, 'PersonBody', { fallback: <PersonWaits /> });
const PersonWindows = lazyPanel(load, 'PersonWindows', { closed: (p) => p.which === null });
// Both, so that a window opens in the same moment its row is pressed. Code that does not arrive is said by the menu itself, once opened.
const warm = () => { Promise.all([PersonBody.preload(), PersonWindows.preload()]).catch(() => {}); };
/** The bar's GitHub mark, wherever this menu stands: a narrow bar drops it (bar/connect.module.css), a phone's has none. */
const barMark = () => document.querySelector('header [data-bar-github]');

export function PersonMenu({ place, compact, onOpenShortcuts, board }: PersonMenuProps) {
  const h = useStrings(shell);
  const [open, setOpen] = useState(false);
  // The two windows a row opens in the menu's place: there, closed, from the first time the menu opens.
  const [which, setWhich] = useState<'language' | 'look' | null>(null);
  const [wanted, setWanted] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const data = useShellData();
  const notifications = useServedPage('notifications');
  const foot = place === 'foot';
  // While the bar shows its GitHub mark the menu has no row for it. Looked at as the menu opens, and again whenever the bar gets
  // another width while it is open: GitHub stands in exactly one of the two.
  const [markGone, setMarkGone] = useState(false);
  useLayoutEffect(() => {
    if (!open) return undefined;
    const look = () => {
      const mark = barMark();
      setMarkGone(!mark || getComputedStyle(mark).display === 'none');
    };
    look();
    const head = barMark()?.closest('header') ?? anchor.current?.closest('header');
    if (!head || typeof ResizeObserver === 'undefined') return undefined;
    const size = new ResizeObserver(look);
    size.observe(head);
    return () => size.disconnect();
  }, [place, open]);
  const name = data.account?.name ?? h(foot && !compact ? 'nav.group.account' : 'top.account');
  return (
    <>
      <PersonButton anchor={anchor} letters={initials(data.account?.name)} name={name} foot={foot} compact={!!compact} sheet={place === 'phone'}
        label={foot && !compact ? [name, h('top.account')].join(', ') : h('top.account')}
        dot={foot && !!notifications && !!bellCount(data)} isOpen={open} onNear={warm}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) { warm(); setWanted(true); }
        }}>
        <PersonBody place={place} github={markGone} onOpenShortcuts={onOpenShortcuts} board={board} onWindow={setWhich} />
      </PersonButton>
      {wanted && <PersonWindows anchor={anchor} which={which} onClose={() => setWhich(null)} placement={foot ? 'top start' : 'bottom end'} />}
    </>
  );
}
