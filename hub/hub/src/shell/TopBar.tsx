// One context picker on small screens, two on desktop. AI shares its place between
// the dock and the full page. The bell, resources and account stay reachable on phones.
import { useLayoutEffect, useRef } from 'react';
import { Button as AriaButton, Link as AriaLink } from 'react-aria-components';
import { askOn, useAskDock } from '@kit/ask';
import { useAskActivityLabel, useAskWaiting } from '../ask';
import { Button, IconButton, LinkButton, cx } from '@kit/controls/Button';
import { Kbd } from '@kit/controls/Kbd';
import { SR_ONLY } from '@kit/controls/SrOnly';
import { Icon } from '@kit/icons';
import { useKeyshortcuts } from '@kit/keyshortcuts';
import { type RowNeed, useMedia, useRowFit } from '@kit/media';
import { chooseLanguage } from '@kit/chooseLanguage';
import { hubLanguage } from '@kit/lang';
import { useGo, usePathname, useSearch } from '@kit/nav';
import { Tooltip } from '@kit/overlays/Popover';
import words from './navigation/strings.en.json';
import { LanguageMenu } from '@kit/pickers/LanguageMenu';
import { makeT, useStrings } from '@kit/strings';
import { askButtonName } from './askName';
import { warmAsk } from './askWarm';
import { bellCount, countText, useShellData } from './context';
import { CountMark } from './CountMark';
import { labelText, type DrawnTab } from './navDoc';
import { followPageLink, segment, usePageLink, useServedPages } from './pageLinks';
import { Bar } from './bar/Bar';
import { useKeepTrail } from './way/way';
import { SocialLinks, useSocialRoom } from './SocialLinks';
import { AccountMenu, type AskRow, ComputerSwitcher, PhoneContext, RealmSwitcher } from './Switchers';
import strings from './strings.en.json';
import s from './TopBar.module.css';

/** The field's short word: the first word of its own words in the page's language ("Search…", "Suchen…"); none for a
 *  language that writes no space between words, whose field goes from its words to the icon and the key. */
export function shortSearch(words: string): string | null {
  const parts = words.trim().split(/\s+/);
  if (parts.length < 2) return null;
  const first = (parts[0] ?? '').replace(/[.…:]+$/u, '');
  return first ? `${first}…` : null;
}

/** The width the search field needs at its current step: its words' full width where they are cut, and anything (the
 *  key hint) that runs past its box. */
const SEARCH_NEED: RowNeed = (el) => {
  const words = el.querySelector<HTMLElement>(`.${s.searchText}`);
  const cut = words ? Math.max(0, words.scrollWidth - words.clientWidth) : 0;
  return Math.max(el.scrollWidth, el.clientWidth + cut);
};

export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

export interface TopBarProps {
  onOpenPalette: () => void;
  onOpenShortcuts: () => void;
  className?: string;
  /** Under a phone's full-screen Ask sheet: out of the tab order and the accessibility tree. */
  inert?: boolean;
  /** The parts a design wants in the bar: "context" the pickers, "palette" the search field, "actions" AI and the
   *  language, "brand" Hoody's own links. The matching page contributions live in the account menu. What it leaves out is a row of the
   *  account menu: the realm and the computer, the search, AI, X and GitHub (the language: Account). None given: all. Two are always there, whatever is named: the bell, and the account menu, the way back
   *  out of a design. */
  zones?: readonly string[];
  /** Home, where neither a menu nor a tab bar leads there (navDoc.ts homeForBar): then its button is the bar's first thing on
   *  every page, whatever `zones` names. */
  home?: DrawnTab | null;
}

/** The way Home of a design without a menu: its word where the bar has room, else its icon and a tip. */
function HomeButton({ home, narrow, phone }: { home: DrawnTab; narrow: boolean; phone: boolean }) {
  const { page, label, icon } = home;
  const word = labelText(label, hubLanguage()) ?? makeT(page.strings)(page.nav?.label ?? page.title);
  const path = usePathname();
  return (
    <span className={s.home}>
      <Tooltip placement="bottom" content={word} isDisabled={!narrow}>
        <LinkButton literal href={page.path} icon={icon} variant={phone ? 'ghost' : 'secondary'} data-hub-home="" aria-label={narrow ? word : undefined} aria-current={path === '/' || path === page.path ? 'page' : undefined}>
          {narrow ? undefined : word}
        </LinkButton>
      </Tooltip>
    </span>
  );
}

export function TopBar(props: TopBarProps) {
  return props.zones || props.home ? <ThemedBar {...props} /> : <FullBar {...props} />;
}

/** The Hub's own bar: one field for everything (shell/bar). */
function FullBar({ className, inert, onOpenPalette, onOpenShortcuts }: TopBarProps) {
  return <Bar className={className} inert={inert} onOpenPalette={onOpenPalette} onOpenShortcuts={onOpenShortcuts} />;
}

/** A design's own bar still honours the zones of its active tier. */
function ThemedBar({ onOpenPalette, onOpenShortcuts, className, inert = false, zones, home }: TopBarProps) {
  // The Hub's own bar keeps it in shell/bar: Back's scroll places and the last place (g g) need it under a design's bar too.
  useKeepTrail();
  const has = (zone: string) => !zones || zones.includes(zone);
  const context = has('context');
  const search = has('palette');
  const actions = has('actions');
  const brand = has('brand');
  const t = useStrings(strings);
  const ask = useAskDock();
  const waiting = useAskWaiting();
  // How many conversations run now, from the agent's own state; shown while the panel is closed, never
  // when not known.
  const act = useAskActivityLabel();
  const running = !ask.isOpen && act.label ? act.activity?.running ?? 0 : 0;
  const askName = askButtonName({ ask: t('top.ask'), waiting: t('top.askWaiting') }, waiting, running ? act.label : '', !!act.activity?.waiting);
  const go = useGo();
  const n = useStrings(words);
  const ai = usePageLink('ai');
  const data = useShellData();
  const computer = data.computers.find((c) => c.id === data.computerId);
  const aiName = computer ? n('fullAIOn', { name: computer.name }) : n('fullAI');
  // A bar without the actions has AI in the account menu, with what its button would say.
  const askRow: AskRow | undefined = actions || !(askOn() || ai) ? undefined : {
    onPress: () => { if (askOn()) ask.toggle(); else if (ai) followPageLink(ai, go); },
    note: waiting ? t('nav.waiting') : running > 0 ? act.label : undefined,
  };

  const unread = bellCount(data) ?? 0;
  // The visual mark stops at 99+. Announce the exact total when the server knows it.
  const unreadLabel = data.unreadCapped ? countText(unread, true) : String(unread);
  const inbox = usePageLink('notifications');
  const paletteKey = t(IS_MAC ? 'kbd.paletteMac' : 'kbd.paletteOther');
  const searchRef = useRef<HTMLButtonElement>(null);
  const searchKeys = useKeyshortcuts<HTMLButtonElement>(IS_MAC ? 'Meta+K' : 'Control+K', searchRef);
  // The field steps down as it narrows, never showing cut words: its whole words and the key, then the short word and the
  // key, then the icon and the key, then the icon alone. Measured (SEARCH_NEED), so a longer language steps sooner. Its
  // accessible name stays the whole words and the key at every step.
  const searchWords = t('top.search');
  const searchShort = shortSearch(searchWords);
  const searchStep = useRowFit(searchRef, 3, `${searchWords}\u0001${paletteKey}`, search, SEARCH_NEED);
  // The width under which search and Ask are icons (TopBar.module.css takes the same number for the search field).
  const narrow = useMedia('(width < 1024px)');
  // The phone bar (TopBar.module.css takes the same number): no frames there, so the bell is the frameless icon button.
  const phone = useMedia('(width < 768px)');
  // Hoody on X and GitHub: in the bar while it has room for them, else rows of the account menu. One place at a time.
  const spacerRef = useRef<HTMLSpanElement>(null);
  const socialRoom = useSocialRoom(searchRef, spacerRef, search);
  const social = brand && socialRoom && !narrow;
  // Across that width the AI button is replaced by another element (worded button, icon button). The render that
  // crosses it still sees the old button in the DOM: if it had focus, the new one takes it once committed, so a
  // keyboard user resizing or zooming keeps their place.
  const askBox = useRef<HTMLSpanElement>(null);
  const shownNarrow = useRef(narrow);
  const askRefocus = useRef(false);
  if (shownNarrow.current !== narrow) askRefocus.current = !!askBox.current?.contains(document.activeElement);
  useLayoutEffect(() => {
    shownNarrow.current = narrow;
    if (!askRefocus.current) return;
    askRefocus.current = false;
    askBox.current?.querySelector<HTMLButtonElement>('button')?.focus();
  }, [narrow]);
  return (
    <header className={cx(s.bar, className)} inert={inert}>
      {home && <HomeButton home={home} narrow={narrow} phone={phone} />}
      {context ? (
        <div className={s.context}>
          <RealmSwitcher />
          <ComputerSwitcher />
          <PhoneContext />
        </div>
      ) : (
        <PhoneContext inMenu />
      )}
      {/* Named by the words it shows, the key hint included (Label in Name), also below 1024 where only the icon shows.
          A space keeps the words apart in the text tools read (a flex box draws none). */}
      {search && (
        <AriaButton ref={searchKeys} className={s.search} data-step={searchStep} onPress={onOpenPalette} aria-label={t('top.searchNamed', { key: paletteKey })}>
          <Icon name="search" size="sm" />
          {(searchStep === 0 || (searchStep === 1 && searchShort)) && <span className={s.searchText}>{searchStep === 0 ? searchWords : searchShort}</span>}{' '}
          {searchStep < 3 && <Kbd>{paletteKey}</Kbd>}
        </AriaButton>
      )}
      <span ref={spacerRef} className={s.spacer} />
      <div className={s.end}>
        {actions && (askOn() || ai) && (
          <div className={s.assistant}>
            {askOn() && (
              <span ref={askBox} className={s.ask}>
                {/* Below 1024 the bar has no room for the word: the kit's framed icon button, toggled while the dock is open. */}
                {narrow ? (
                  <IconButton icon="sparkle" label={askName} variant="secondary" pressed={ask.isOpen} aria-keyshortcuts={IS_MAC ? 'Meta+J' : 'Control+J'} onPress={ask.toggle} onHoverStart={warmAsk} onFocus={warmAsk} onPressStart={warmAsk} />
                ) : (
                  <Button literal variant="ghost" icon="sparkle" aria-label={askName} pressed={ask.isOpen} aria-keyshortcuts={IS_MAC ? 'Meta+J' : 'Control+J'} onPress={ask.toggle} onHoverStart={warmAsk} onFocus={warmAsk} onPressStart={warmAsk}>
                    {/* The space keeps the two words apart in the text tools read, as in the search field. */}
                    {t('top.ask')}{waiting && ' '}
                    {waiting && <span className={s.waiting} aria-hidden="true">{t('nav.waiting')}</span>}
                  </Button>
                )}
                {running > 0 ? <CountMark n={running} tone="accent" className={s.count} /> : waiting && <span className={s.askDot} aria-hidden="true" />}
              </span>
            )}
            {ai && (
              <Tooltip placement="bottom" content={aiName}>
                <AriaLink href={ai.href} data-topbar-arrow="" className={s.fullAI} aria-label={aiName} onHoverStart={warmAsk} onFocus={warmAsk}>
                  <Icon name={askOn() ? 'maximize' : 'hoody-ai'} size="sm" />
                </AriaLink>
              </Tooltip>
            )}
          </div>
        )}
        {/* In every design, also one that leaves the actions out: a payment or a stopped computer is never missed. No bell
            where this load hides Notifications: there is no inbox to open. */}
        {inbox && (
          <span className={s.bell}>
            <IconButton icon="bell" label={unread > 0 ? t('top.notificationsCount', { count: unreadLabel }) : t('top.notifications')} variant={phone ? 'ghost' : 'secondary'} onPress={() => followPageLink(inbox, go)} />
            {unread > 0 && <CountMark n={unread} capped={!!data.unreadCapped} tone="accent" className={s.bellCount} />}
          </span>
        )}
        {social && <SocialLinks />}
        {/* The language: its flag and short code. Not on a phone, where the bar has no room: Account has the row. */}
        {actions && !phone && <LanguageMenu compact onChange={chooseLanguage} placement="bottom end" />}
        <span className={s.account}>
          <AccountMenu compact={narrow} social={!social} parts={{ actions, brand }} context={!context} onSearch={search ? undefined : onOpenPalette} ask={askRow} onOpenShortcuts={onOpenShortcuts} />
          {askRow && waiting && !ask.isOpen && <span className={s.askDot}><span className={SR_ONLY}>{t('top.askWaiting')}</span></span>}
        </span>
      </div>
    </header>
  );
}
