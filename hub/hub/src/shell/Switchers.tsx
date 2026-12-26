// Realm and computer switchers and the account menu in the top bar.
import { type CSSProperties, type KeyboardEvent, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Autocomplete, Button as AriaButton, Dialog, Header, Heading, type Key, Link, Menu, MenuItem, MenuSection, MenuTrigger, Modal, ModalOverlay, Popover, Separator, SubmenuTrigger, Text, useFilter, useLocale } from 'react-aria-components';
import { useCan } from '@core';
import { useRealmCap } from '@core/realms';
import { isStandalone, servedHubUrl } from '@core/origin';
import { realmCapMore } from '@core/realmLimit';
import { lockNow, lockSettings } from '@core/shell';
import { Shortcut } from '@kit/controls/Kbd';
import { cx } from '@kit/controls/Button';
import { CountryFlag } from '@kit/controls/CountryFlag';
import { flagged } from '@kit/format';
import { SR_ONLY } from '@kit/controls/SrOnly';
import { IconButton } from '@kit/controls/Button';
import { ComputerLetter, ComputerStatePill, useComputerStateWord, useComputerStateWords } from '@kit/data/ComputerRow';
import { RowNote } from '@kit/data/Display';
import { SearchField } from '@kit/forms/fields';
import { Icon, type IconName } from '@kit/icons';
import { useMedia } from '@kit/media';
import { menuFooterSectionClass, menuSearchClass } from '@kit/overlays/Menu';
import { InfoTip } from '@kit/overlays/InfoTip';
import { menuFooterClass } from '@kit/overlays/MenuFooter';
import { Tooltip } from '@kit/overlays/Popover';
import overlayStrings from '@kit/overlays/strings.en.json';
import { useKeyshortcuts } from '@kit/keyshortcuts';
import { labelInNameProps } from '@kit/labelInName';
import { usePerf } from '@kit/perf';
import perfStrings from '@kit/perf.strings.en.json';
import { SEARCH_ABOVE } from '@kit/pickers/PickerPanel';
import { Spinner } from '@kit/states/States';
import { makeT, useStrings } from '@kit/strings';
import kitStrings from '@kit/strings.en.json';
import { chromeHidden, restoreChrome } from './chrome';
import { initials, type ShellComputer, shownStateOf, switchTarget, useShellData } from './context';
import { shownRealmName } from './realmName';
import { type PageLink, usePageLink, useServedPage, useServedPageLink } from './pageLinks';
import { OFFERED, type LookName } from './looks';
import { useShellPrefs } from './prefs';
import { SOCIAL } from './publicLinks';
import { OPEN_REALM } from './realmParam';
import { useRenameRealms } from './RenameRealms';
import strings from './strings.en.json';
import { ownIdOf, themeWordOf, type ThemeWord } from '@core/hubReadyTheme';
import { hubThemes } from '@core/hubThemes';
import type { Translate } from '@kit/strings';
import { useDrawnReadyTheme, usePageOnlyReadyTheme, useReadyShellTheme, useReadyTheme, useRecordedReadyTheme } from './readyTheme';
import { useThemePreviewLive } from '@core/themeApply';
import { endThemePreview, usePreviewTheme } from './themePreview';
import { resetHref, useResetLoad } from './resetLoad';
import { canKeepPick, canWriteReadyTheme, checkAgain, choosePageOnly, switchAgain, switchReadyTheme, undoThemeChange, useThemeSwitch, type SwitchRow } from './themeSwitch';
import s from './Switchers.module.css';

/** The name includes a confirmed state even when the narrow layout only draws its mark. */
function ComputerState({ computer, id }: { computer?: ShellComputer; id: string }) {
  const state = shownStateOf(computer);
  return state ? <ComputerStatePill state={state} wordId={id} wordClassName={s.stateText} /> : null;
}

/** Where a listed computer runs, under its name: the country's flag, the city and the server's name. */
function ComputerPlace({ computer: c }: { computer: ShellComputer }) {
  if (!c.location) return null;
  return <span className={s.itemSub}>{c.flag ? <CountryFlag code={c.flag}>{c.location}</CountryFlag> : <bdi>{c.location}</bdi>}</span>;
}

/** A listed computer's state at its row's end, all of the list starting in one line. `hidden`: the row is described by the
 *  word instead of holding it. */
function RowState({ computer, wordId, hidden }: { computer: ShellComputer; wordId?: string; hidden?: boolean }) {
  const states = useComputerStateWords(useShellData().computers.map(shownStateOf));
  const state = shownStateOf(computer);
  if (!state) return null;
  return <span className={s.running} aria-hidden={hidden || undefined}><ComputerStatePill state={state} columnLabels={states} wordId={wordId} /></span>;
}

/** `link` with a query or hash added. */
const withTail = (link: PageLink | null, tail: string): PageLink | null => (link ? { kind: 'hub', href: link.href + tail } : null);
/** The computers page's Get a computer drawer (its `?get=1`). Null while this load hides Computers, and for a
 *  session that cannot create one (a token session never has the account capability; the drawer would not open). */
const useGetComputerLink = (): PageLink | null => {
  const link = withTail(usePageLink('computers'), '?get=1');
  return useCan('account') ? link : null;
};
/** The menu key of Get a computer (computer ids are hex: no clash). */
const GET = 'hub:get-computer';
/** The menu key of All computers: no computer shown. */
const ALL = 'hub:all-computers';
/** The menu key of Try again: read the computer list again after a read that failed. */
const RETRY = 'hub:retry-computers';
/** The menu key of the loading line: a disabled item while the computer list reads. */
const LOADING = 'hub:loading-computers';

// Each mounted computer switcher (the top bar's, or the account menu's sheet in a design whose bar has none: `inMenu`)
// registers how to open it, so a page that needs a computer asks for a pick in place, and offers none where no switcher
// is mounted. The newest registration opens; one leaving takes only its own.
interface Opener {
  open: () => void;
  inMenu: boolean;
}
const openers: Opener[] = [];
const openerListeners = new Set<() => void>();
const onOpener = (l: () => void) => {
  openerListeners.add(l);
  return () => void openerListeners.delete(l);
};
function addOpener(open: () => void, inMenu = false): () => void {
  const own: Opener = { open, inMenu };
  openers.push(own);
  for (const l of openerListeners) l();
  return () => {
    const i = openers.indexOf(own);
    if (i >= 0) openers.splice(i, 1);
    for (const l of openerListeners) l();
  };
}

/** The switcher on screen: the top bar's on a wide screen, else the phone's realm and computer sheet chip. Its trigger
 *  takes focus first, so closing the menu or sheet returns focus to it, not to a hidden opener such as the More drawer. */
function openVisibleSwitcher(): void {
  const seen = (el: HTMLElement | null) => (el && (el.checkVisibility ? el.checkVisibility() : el.getClientRects().length > 0) ? el : null);
  const trigger = seen(document.querySelector<HTMLElement>('[data-hub-switch="computer"]')) ?? seen(document.querySelector<HTMLElement>('[data-hub-switch="context"]'));
  trigger?.focus({ preventScroll: true });
  trigger?.click();
}

/** Opens the computer switcher, as Alt+C does; in focus mode it brings the chrome back first. Without a mounted
 *  switcher it does nothing (useComputerSwitcherReady says so). */
export function openComputerSwitcher(): void {
  openers[openers.length - 1]?.open();
}

/** Opens the realm and computer sheet of a design whose top bar has no switchers; false, and nothing opened, in any
 *  other (Alt+R and Alt+C, keys.ts). */
export function openMenuSwitcher(): boolean {
  const last = openers[openers.length - 1];
  if (!last?.inMenu) return false;
  last.open();
  return true;
}

/** Whether a computer switcher is mounted for openComputerSwitcher to open. */
export function useComputerSwitcherReady(): boolean {
  return useSyncExternalStore(onOpener, () => openers.length > 0, () => false);
}

/** Whether that switcher is the account menu's: then no words may send the person to the top bar for a pick. */
export function useSwitcherInMenu(): boolean {
  return useSyncExternalStore(onOpener, () => openers[openers.length - 1]?.inMenu ?? false, () => false);
}
/** The account menu's key of the realm and computer row. */
const CONTEXT = 'context';
/** Its keys of the search and AI rows (a design whose bar has neither). */
const SEARCH_ROW = 'search';
const ASK_ROW = 'ask';
/** The menu key of Share this realm (realm ids are hex: no clash). */
const SHARE = 'hub:share-realm';
/** The Keys page's share drawer, for `realm` (none: All realms, the person picks). Only for a session that can share
 *  (an account) and only when this load serves the Keys page. */
const useShareRealmLink = (realm: string | undefined): string | null => {
  const keys = useServedPageLink('keys');
  const can = useCan('account');
  if (!keys || !can) return null;
  return `${keys.href}/shared?share=1${realm ? `&${OPEN_REALM}=${encodeURIComponent(realm)}` : ''}`;
};

/** The menu key of New realm. */
const NEW_REALM = 'hub:new-realm';
/** The menu key of Rename realms (the Rename realms dialog; null where renaming is not offered: a pinned token session). */
const RENAME = 'hub:rename-realms';
/** The menu key of the "No realm matches" line (a disabled row while the search matches no realm). */
const NO_MATCH = 'hub:no-realm-match';
/** The New realm flow: the realms page (path /realms/new). Only for an account session that may
 *  switch realms (a pinned token session has no setRealm) and only when this load serves the page. The flow ends in a
 *  link with ?open_realm=<id>, which the shell switches to (realmParam.tsx); the page never switches itself. */
const useNewRealmLink = (canSwitch: boolean): string | null => {
  const realms = useServedPageLink('realms');
  const can = useCan('account');
  return realms && can && canSwitch ? realms.href : null;
};

/** The Realm limit as the realm menu shows it, for a session that may make realms: the use beside New realm ("1/5",
 *  null while the API reports no count or no limit), its spoken name, the hint that opens from it, whether New realm
 *  is off (the API says the limit is reached) and its reason. The hint links to the plans only while a higher plan
 *  exists and this sign-in can open Billing (on the one-file Hub: the served Hub's). No cap: nothing shown, nothing off. */
interface RealmLimitShown {
  use: { text: string; name: string; hint: string; link: { href: string; label: string } | null } | null;
  reached: boolean;
  reason: string;
}
function useRealmLimit(): RealmLimitShown {
  const t = useStrings(strings);
  const cap = useRealmCap();
  const billing = usePageLink('billing');
  const account = useCan('account');
  const reached = cap.k !== 'none' && cap.reached;
  const href = realmCapMore(cap) && billing && account ? (isStandalone() ? servedHubUrl('/billing') : billing.href) : '';
  return {
    use: cap.k === 'use'
      ? {
          text: t('top.realmUseShort', { used: cap.used, max: cap.max }),
          name: t('top.realmUse', { used: cap.used, max: cap.max }),
          hint: t(href ? 'top.realmHintMore' : 'top.realmHint'),
          link: href ? { href, label: t('top.realmUpgrade') } : null,
        }
      : null,
    reached,
    reason: reached ? t('top.realmLimitReached') : '',
  };
}

/** The room New realm's line keeps free at its end for the number, by the number's length (a custom property: the
 *  style sheet sizes it). */
const capRoom = (limit: RealmLimitShown): CSSProperties | undefined => (limit.use ? ({ '--cap-ch': limit.use.text.length } as CSSProperties) : undefined);

/** The account's use against its Realm limit, at the end of the New realm line: the number is the hint's trigger. */
function RealmUse({ limit, onFollow, sheet }: { limit: RealmLimitShown; onFollow: () => void; sheet?: boolean }) {
  if (!limit.use) return null;
  return (
    <span className={cx(s.capNum, sheet && s.capNumSheet)} data-realm-use="">
      <InfoTip text={limit.use.hint} subject={limit.use.name} name={limit.use.name} link={limit.use.link ? { ...limit.use.link, onPress: onFollow } : undefined}>
        {limit.use.text}
      </InfoTip>
    </span>
  );
}

/** A menu item that is off but stays reachable (arrows and Tab still land on it, so its reason is read): the library's
 *  own disabled state would take it out of the focus order, so the element only says it is off. */
const softOff = (el: HTMLElement | null): void => { el?.setAttribute('aria-disabled', 'true'); };

/** The busy mark in place of a trigger's caret while a realm switch runs. */
function SwitchBusy() {
  return (
    <span className={s.busy} data-hub-switch-busy="" aria-hidden="true">
      <Spinner />
    </span>
  );
}

/** The busy mark in place of the computer trigger's caret while the computer list loads (not a realm switch). */
function ListBusy() {
  return (
    <span className={s.busy} data-hub-list-busy="" aria-hidden="true">
      <Spinner />
    </span>
  );
}

/** A realm's computer count: the number shown before a computer's mark, its words read out. */
function RealmCount({ n }: { n: number }) {
  const t = useStrings(strings);
  return (
    <>
      <span aria-hidden="true">{n}</span>
      <Icon name="computer" size="sm" />
      <span className={SR_ONLY}>{t('top.realmComputers', { count: n })}</span>
    </>
  );
}

/** Opens the realm menu with the current selection and realm actions. */
export function RealmSwitcher() {
  const t = useStrings(strings);
  const data = useShellData();
  const current = data.realms.find((r) => r.id === data.realmId);
  const shareLink = useShareRealmLink(current?.id);
  const newLink = useNewRealmLink(!!data.setRealm);
  const limit = useRealmLimit();
  const renameOpen = useRenameRealms();
  const rename = renameOpen && data.realms.length > 0 ? renameOpen : null;
  const share = shareLink && data.realms.length > 0 ? shareLink : null;
  const tk = useStrings(overlayStrings);
  const shownId = useId();
  const selfId = useId();
  const keys = useKeyshortcuts<HTMLButtonElement>('Alt+R');
  // Above SEARCH_ABOVE realms (PickerPanel's rule) a search row sits at the top of the menu: it
  // filters the realm choices (All realms included) by name, so the first match is the one Enter picks; Rename and the
  // footer's actions stay whatever is typed. A search that matches no choice shows a plain "No realm matches" line.
  const { contains } = useFilter({ sensitivity: 'base' });
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const searchable = data.realms.length > SEARCH_ABOVE;
  const choices = new Set(['all', ...data.realms.map((r) => r.id)]);
  // The realm choices the query keeps, in menu order: the first is what Enter picks.
  const matches = [...(data.setRealm && data.realms.length > 0 && contains(t('top.realmAll'), query) ? ['all'] : []), ...data.realms.filter((r) => contains(r.name, query)).map((r) => r.id)];
  const noMatch = searchable && query !== '' && matches.length === 0;
  // React Aria's virtual focus follows forward typing only (a paste, a deletion or an undo leaves no row focused) and
  // skips the disabled "No realm matches" row to Rename or the footer. So Enter after a query change picks the first
  // match itself, or nothing when none matches; a row the person reached with the arrows since then keeps Enter.
  const navigated = useRef(false);
  // The same rules as React Aria's useAutocomplete: keys of an IME composition are the composition's. Shift+Home/End
  // selects text when no row is focused and moves through the menu otherwise; React Aria decides that from its own
  // queued focus (the field's aria-activedescendant lags typing by a moment), and only a move cancels the key's default.
  // This capture handler runs before React Aria's, so the key is kept and read at the next key, once its dispatch has
  // ended (a browser can run microtasks between the capture and bubble listeners, so no earlier moment is safe).
  const heldShiftKey = useRef<Event | null>(null);
  const onSearchKey = (e: KeyboardEvent<HTMLElement>) => {
    if (heldShiftKey.current?.defaultPrevented) navigated.current = true;
    heldShiftKey.current = null;
    if (e.nativeEvent.isComposing) return;
    if ((e.key === 'Home' || e.key === 'End') && e.shiftKey) heldShiftKey.current = e.nativeEvent;
    else if (['ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) navigated.current = true;
    if (e.key !== 'Enter' || navigated.current || query === '') return;
    e.preventDefault();
    e.stopPropagation();
    const first = matches[0];
    if (first === undefined) return;
    data.setRealm?.(first);
    setOpen(false);
    setQuery('');
  };
  // An account with no realm yet still gets the menu when it can make one.
  if (data.realms.length === 0 && !newLink) return null;
  // While core checks a picked realm, the trigger keeps the realm the page shows (page actions still go there),
  // takes a busy mark, and its name says where the Hub is going. react-aria's Button passes no aria-busy, and
  // isPending would block it: a newer pick supersedes the running switch. The menu keeps the realm shown.
  // Its name is the realm it shows, then this label (Label in Name).
  const going = switchTarget(data, t('top.realmAll'));
  // The selection stays on the menu itself, so opening it lands on the realm shown; Rename and the footer's actions sit
  // in sections without selection: plain items, never a realm choice. Escape never clears the selection: with the search
  // row (virtual focus) React Aria would otherwise spend every Escape on the fixed selection and the menu could not close.
  const menu = (
    <Menu
      className={s.menu}
      aria-label={t('top.realm')}
      selectionMode="single"
      selectedKeys={new Set([data.realmId])}
      escapeKeyBehavior="none"
      onAction={(k) => {
        if (k === RENAME) rename?.();
        else if (k !== SHARE && k !== NEW_REALM) data.setRealm?.(String(k));
      }}
    >
      {/* All realms is a realm choice like the others ('all' is core's own selection), first in the list. A pinned
          token session cannot switch (no setRealm), and with no realm listed there is nothing to widen to. */}
      {data.setRealm && data.realms.length > 0 && (
        <MenuItem id="all" className={s.item} textValue={t('top.realmAll')}>
          {({ isSelected }) => (
            <>
              <Icon name="realm" size="sm" />
              <span className={s.itemText}>{t('top.realmAll')}</span>
              {isSelected && <Icon name="check" size="sm" className={s.check} />}
            </>
          )}
        </MenuItem>
      )}
      {data.realms.map((r) => (
        <MenuItem key={r.id} id={r.id} className={s.item} textValue={r.name}>
          {({ isSelected }) => (
            <>
              <span className={cx(s.realmDot, r.color && `rc-${r.color}`)} aria-hidden="true" />
              {/* The name labels the row; its computer count describes it. The description is there (empty) while
                  the count is unknown: react-aria wires a description only when the row first renders one, and a
                  count that arrives with the menu open must still be read out. */}
              <Text slot="label" className={s.itemText}>
                {r.name}
              </Text>
              <Text slot="description" className={s.itemCount}>
                {typeof r.computers === 'number' && <RealmCount n={r.computers} />}
              </Text>
              {isSelected && <Icon name="check" size="sm" className={s.check} />}
            </>
          )}
        </MenuItem>
      ))}
      {noMatch && (
        <MenuItem id={NO_MATCH} isDisabled className={s.item} textValue={t('top.realmNoMatch')}>
          <span className={s.itemText}>{t('top.realmNoMatch')}</span>
        </MenuItem>
      )}
      {/* Rename realms ends the list (the footer holds at most two actions), in a section of its own. No rule above it:
          the footer draws one right below, and a single row between two rules reads as a leftover. */}
      {rename && (
        <MenuSection selectionMode="none">
          <MenuItem id={RENAME} className={s.item} textValue={t('top.renameRealms')}>
            <Icon name="pen" size="sm" />
            <span className={s.itemText}>{t('top.renameRealms')}</span>
          </MenuItem>
        </MenuSection>
      )}
      {/* The footer: Share this realm and New realm stay at the bottom of the scrolling menu, its last
          section, so arrows, typeahead and Enter reach them as any item. It draws its own hairline. */}
      {(share || newLink) && (
        <MenuSection selectionMode="none" aria-label={tk('menuActions')} className={menuFooterSectionClass} data-menu-footer="">
          {share ? (
            <MenuItem id={SHARE} href={share} className={s.item} textValue={t(current ? 'top.shareRealm' : 'top.shareARealm')}>
              <Icon name="share" size="sm" />
              <span className={s.itemText}>{t(current ? 'top.shareRealm' : 'top.shareARealm')}</span>
            </MenuItem>
          ) : null}
          {newLink && !limit.reached ? (
            <MenuItem id={NEW_REALM} href={newLink} className={cx(s.item, limit.use && s.itemCap)} style={capRoom(limit)} textValue={t('top.newRealm')}>
              <Icon name="plus" size="sm" />
              <span className={s.itemText}>{t('top.newRealm')}</span>
            </MenuItem>
          ) : null}
          {/* At or over the limit New realm is off but stays reachable, its reason on the same line; nothing is sent. */}
          {newLink && limit.reached ? (
            <MenuItem id={NEW_REALM} ref={softOff} shouldCloseOnSelect={false} className={cx(s.item, s.itemOff, limit.use && s.itemCap)} style={capRoom(limit)} textValue={t('top.newRealm')} data-realm-limit="">
              <Icon name="plus" size="sm" />
              <span className={s.itemLine}>
                <span>{t('top.newRealm')}</span>
                <span className={s.itemSub}>{limit.reason}</span>
              </span>
            </MenuItem>
          ) : null}
        </MenuSection>
      )}
    </Menu>
  );
  const label = !going ? t('top.realm') : going.name !== null ? t('top.realmSwitching', { realm: going.name }) : t('top.realmSwitchingUnnamed');
  return (
    <MenuTrigger
      isOpen={open}
      onOpenChange={(isOpen) => {
        setOpen(isOpen);
        navigated.current = false;
        heldShiftKey.current = null;
        if (isOpen) data.refreshRealms?.();
        else setQuery('');
      }}
    >
      <AriaButton
        id={selfId}
        ref={keys}
        className={cx(s.trigger, s.realmPart)}
        {...labelInNameProps({ shownId, selfId, label })}
        data-hub-switch="realm"
      >
        {current ? <span className={cx(s.realmDot, current.color && `rc-${current.color}`)} aria-hidden="true" /> : <Icon name="realm" size="sm" />}
        <span id={shownId} className={cx(s.triggerText, s.realmName)}>{shownRealmName(data, t('top.realmAll'), t('top.realmThis'))}</span>
        {going ? <SwitchBusy /> : <Icon name="chevron-down" size="sm" className={s.caret} />}
      </AriaButton>
      <Popover className={s.popover} placement="bottom start">
        {searchable ? (
          // The search row is the popover's first child, so it stays at the top of the scrolling list; the Menu keeps
          // its keys (arrows, Enter) through the field, and the first Escape clears the field, the next one closes.
          <Autocomplete
            inputValue={query}
            onInputChange={(q) => {
              navigated.current = false;
              heldShiftKey.current = null;
              setQuery(q);
            }}
            filter={(text, input, node) => !choices.has(String(node.key)) || contains(text, input)}
          >
            <div className={menuSearchClass} onKeyDownCapture={onSearchKey}>
              {/* The menu was opened to find a realm: the field takes focus. */}
              {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
              <SearchField label={t('top.realmSearch')} placeholder={t('top.realmSearch')} autoFocus />
            </div>
            {menu}
          </Autocomplete>
        ) : (
          menu
        )}
        {/* The use against the Realm limit sits at the end of New realm's line, the menu's last: a control of its own
            after the menu (a menu holds only its items), so Tab reaches it and a press or a hover opens its hint. */}
        {newLink && limit.use ? (
          <div className={s.capSlot}>
            <RealmUse limit={limit} onFollow={() => setOpen(false)} />
          </div>
        ) : null}
      </Popover>
    </MenuTrigger>
  );
}

/** Opens the computer menu and handles unavailable lists. */
export function ComputerSwitcher() {
  const t = useStrings(strings);
  const data = useShellData();
  const getLink = useGetComputerLink();
  const tk = useStrings(overlayStrings);
  const word = useComputerStateWord();
  const current = data.computers.find((c) => c.id === data.computerId);
  const any = data.computers.length > 0;
  // A list the shell does not know is never "No computers yet": it reads as loading, or as not loaded with Try
  // again. Listed computers win (a read of a known list running again). Try again, and the loading after it, keep
  // the switcher on screen even without Get a computer.
  const read = any ? undefined : data.computersRead;
  const retry = read === 'unknown' ? data.retryComputers : undefined;
  const shows = any || !!getLink || (read !== undefined && !!data.retryComputers);
  const textId = useId();
  const tipId = useId();
  const selfId = useId();
  const keys = useKeyshortcuts<HTMLButtonElement>('Alt+C');
  useEffect(() => {
    if (!shows) return;
    // In focus mode the trigger shows once the chrome is back, a frame later; a switcher that goes first drops it.
    let frame = 0;
    const open = () => {
      if (!chromeHidden()) return openVisibleSwitcher();
      restoreChrome();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        frame = 0;
        openVisibleSwitcher();
      });
    };
    const off = addOpener(open);
    return () => {
      off();
      cancelAnimationFrame(frame);
    };
  }, [shows]);
  if (!shows) return null;
  const all = any && data.clearComputer !== undefined;
  const onAction = (k: Key) => {
    // Get a computer is a link (its href): nothing to do here.
    if (k === GET) return;
    if (k === ALL) data.clearComputer?.();
    else if (k === RETRY) retry?.();
    else data.setComputer?.(String(k));
  };
  // The shown computer's facts on hover or focus: name, its realm when one realm is shown (All realms
  // lists computers of several), where it runs, and its state. None while no listed computer is shown.
  // The visible name and state precede "Computer". The description adds the realm and location.
  const realm = data.realmId === 'all' ? undefined : data.realms.find((r) => r.id === data.realmId);
  const place = current && flagged(current.flag, current.location);
  const location = [realm?.name, place].filter((f): f is string => !!f);
  const state = shownStateOf(current);
  const known = state !== undefined;
  const facts = current ? [current.name, ...location, ...(state ? [word(state)] : [])] : [];
  const trigger = (
    <AriaButton
      id={selfId}
      className={cx(s.trigger, s.computerPart)}
      {...labelInNameProps({ shownId: known ? `${textId} ${textId}-state` : textId, selfId, label: t('top.computer') })}
      aria-describedby={current && location.length ? tipId : undefined}
      ref={keys}
      data-hub-switch="computer"
    >
      {current && <ComputerLetter name={current.name} color={current.color} />}
      {current?.flag && (
        <span className={s.flag} aria-hidden="true">
          <CountryFlag code={current.flag} />
        </span>
      )}
      {/* Its own direction (dir="auto"), so a Latin name cut short in a right-to-left page loses its end, not its start. */}
      <span id={textId} dir="auto" className={cx(s.triggerText, s.computerName)}>
        {current ? current.name :
          t(read === 'loading' ? 'top.computerLoading' : read === 'unknown' ? 'top.computerNotLoaded' : !any ? 'top.computerNoneYet' : data.computerId ? 'top.computerUnlisted' : 'top.computerAll')}
      </span>
      {known && ' '}
      <ComputerState computer={current} id={`${textId}-state`} />
      {read === 'loading' ? <ListBusy /> : <Icon name="chevron-down" size="sm" className={s.caret} />}
      {current && (
        <span id={tipId} className={SR_ONLY}>
          {location.join(', ')}
        </span>
      )}
    </AriaButton>
  );
  return (
    <MenuTrigger>
      {/* One fact per line. Always mounted, off while no listed computer is shown: a wrapper that came and went would
          remount the trigger and drop its focus. Turned off, the kit tip forgets it was open, so one open from the
          keyboard when the shown computer left the list never comes back unfocused when it returns. */}
      <Tooltip content={facts[0] ?? ''} lines={facts.slice(1)} placement="bottom" isDisabled={!current} data-hub-computer-tip="">
        {trigger}
      </Tooltip>
      <Popover className={s.popover} placement="bottom start">
        {/* The selection is the menu's own, so opening it lands on the computer shown (or All computers, only when
            none is: a shown computer missing from the list checks nothing); Get a computer sits in the footer, a section
            without selection: a plain item. */}
        <Menu
          className={s.menu}
          aria-label={t('top.computer')}
          selectionMode="single"
          selectedKeys={new Set([data.computerId ?? ALL])}
          onAction={onAction}
        >
          {all && (
            <MenuItem id={ALL} className={s.item} textValue={t('top.computerAll')}>
              {({ isSelected }) => (
                <>
                  <Icon name="computer" size="sm" />
                  <span className={s.itemText}>{t('top.computerAll')}</span>
                  {isSelected && <Icon name="check" size="sm" className={s.check} />}
                </>
              )}
            </MenuItem>
          )}
          {data.computers.map((c, index) => (
            <MenuItem key={c.id} id={c.id} className={s.item} textValue={c.name}
              aria-describedby={shownStateOf(c) ? `${textId}-status-${index}` : undefined}>
              {({ isSelected }) => (
                <>
                  <ComputerLetter name={c.name} color={c.color} />
                  <span className={s.itemText}>
                    <span>{c.name}</span>
                    {c.location && ' '}
                    <ComputerPlace computer={c} />
                  </span>
                  <RowState computer={c} wordId={`${textId}-status-${index}`} hidden />
                  {isSelected && <Icon name="check" size="sm" className={s.check} />}
                </>
              )}
            </MenuItem>
          ))}
          {read === 'loading' && (
            <MenuSection selectionMode="none">
              <MenuItem id={LOADING} isDisabled className={s.item} textValue={t('top.computerLoading')}>
                <span className={s.itemText}>{t('top.computerLoading')}</span>
              </MenuItem>
            </MenuSection>
          )}
          {retry && (
            <MenuSection selectionMode="none">
              <MenuItem id={RETRY} className={s.item} textValue={t('top.computerRetry')}>
                <Icon name="reload" size="sm" />
                <span className={s.itemText}>{t('top.computerRetry')}</span>
              </MenuItem>
            </MenuSection>
          )}
          {/* The footer: Get a computer stays at the bottom of the scrolling menu; Try again and the loading
              line are states of the list and stay in it. */}
          {getLink && (
            <MenuSection selectionMode="none" aria-label={tk('menuActions')} className={menuFooterSectionClass} data-menu-footer="">
              <MenuItem id={GET} href={getLink.href} className={s.item} textValue={t('top.getComputer')}>
                <Icon name="plus" size="sm" />
                <span className={s.itemText}>{t('top.getComputer')}</span>
              </MenuItem>
            </MenuSection>
          )}
        </Menu>
      </Popover>
    </MenuTrigger>
  );
}

/** Lock now, only while a passcode is set here. A component of its own so the record is read
 *  when the menu opens (its items render then), not when the account button rendered. */
function LockNowItem({ label }: { label: string }) {
  if (!lockSettings()) return null;
  return (
    <MenuItem id="lock" className={s.item} textValue={label}>
      <Icon name="lock" size="sm" />
      <span className={s.itemText}>{label}</span>
    </MenuItem>
  );
}

/** Each look's name in the Style rows (shell/looks.ts). */
const LOOK_LABEL = {
  hoody: 'look.hoody',
  console: 'look.console',
  paper: 'look.paper',
  aurora: 'look.aurora',
  swiss: 'look.swiss',
  studio: 'look.studio',
  fresh: 'look.fresh',
} as const satisfies Record<LookName, keyof typeof strings>;
/** The account menu's rows are outlines, as Billing and Performance mode: a page's solid mark stays with the side bar. */
const PAGE_ROW_ICON: Readonly<Record<string, IconName>> = { support: 'message', keys: 'key', vault: 'lock' };
/** Each look's icon in the Style rows, so their names line up with the theme rows' (an icon before each name). */
const LOOK_ICON = {
  hoody: 'logo',
  console: 'terminal',
  paper: 'notes',
  aurora: 'sprout',
  swiss: 'columns',
  studio: 'pen',
  fresh: 'globe',
} as const satisfies Record<LookName, IconName>;
/** A look row's menu key: the look's name behind a prefix, so it never meets the account menu's own keys. */
const LOOK_ITEM = 'look-';
/** The menu key of the Style row (it opens the looks) and of the in-place list's Back row. */
const STYLE = 'style';
const STYLE_BACK = 'style-back';
/** A token's length in px as the page draws it (kit/tokens.css); NaN when it is not drawn or not a px length. */
function tokenPx(name: string): number {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return /^\d+(\.\d+)?px$/.test(v) ? parseFloat(v) : NaN;
}
/**
 * Where the looks open in place of the menu's rows rather than in a submenu beside it: below the width of the account
 * menu (--popover-w) and the submenu (--popover-w-sm) side by side, with a --sp-5 margin at each window edge (640 px
 * with today's tokens); a submenu there would overlap the menu or be cut off. A phone is inside it. Read from the
 * tokens the two menus are drawn with, in px as they are, so it moves with them and not with the browser's font size
 * (an em query would). None of them is a token a look sets (kit/theme/geometry.ts KEPT_GEOMETRY). Where they are not
 * drawn (no stylesheet), a query that never matches: the submenu.
 */
function styleInPlaceQuery(): string {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return 'not all';
  const need = tokenPx('--popover-w') + tokenPx('--popover-w-sm') + 2 * tokenPx('--sp-5');
  return Number.isFinite(need) ? `(width < ${need}px)` : 'not all';
}

/** The looks, one checked row each (the current one carries the check), for the Style submenu and the in-place list. */
function LookRows({ current }: { current: LookName }) {
  const t = useStrings(strings);
  return OFFERED.map((look) => (
    <MenuItem key={look} id={LOOK_ITEM + look} className={s.item} textValue={t(LOOK_LABEL[look])}>
      <Icon name={LOOK_ICON[look]} size="sm" />
      <span className={s.itemText}>{t(LOOK_LABEL[look])}</span>
      {current === look && (
        <span className={s.check}>
          <Icon name="check" size="sm" />
        </span>
      )}
    </MenuItem>
  ));
}

/**
 * The Style submenu's looks, drawn when the submenu opens. The focus goes into them (React Aria's own autoFocus, landing
 * on the checked look), so Escape closes the looks alone and the arrows move through them: for a press, and for a
 * hover's open unless a key was pressed after the hover began and the focus is on another row (its open comes 200 ms
 * late). Then the focus goes back to that row once React Aria's popover has taken it, and React Aria closes the looks
 * (a focus on another row of the menu closes an open submenu). A key's open is React Aria's own (it focuses the looks).
 */
function StyleSubmenu({ byPress, keyedSinceHover, current, onPick }: { byPress: boolean; keyedSinceHover: boolean; current: LookName; onPick: (keys: 'all' | Set<Key>) => void }) {
  const t = useStrings(strings);
  // Read once, as the looks open: where the focus is then, and whether the keys moved it since the hover began.
  const [opened] = useState(() => {
    const at = typeof document === 'undefined' ? null : document.activeElement;
    const onStyle = at instanceof HTMLElement && at.dataset.key === STYLE;
    const keysMoved = !byPress && !onStyle && keyedSinceHover && at instanceof HTMLElement && !!at.closest('[role="menu"]');
    return { at: keysMoved ? at : null, focusIn: !keysMoved };
  });
  useEffect(() => {
    const at = opened.at;
    if (!at) return;
    const id = window.setTimeout(() => {
      if (at.isConnected && document.activeElement !== at) at.focus();
    }, 0);
    return () => window.clearTimeout(id);
  }, [opened]);
  const focusIn = opened.focusIn;
  return (
    // eslint-disable-next-line jsx-a11y/no-autofocus -- a submenu takes the focus it was opened for, as a key gives it
    <Menu className={s.menu} aria-label={t('account.style')} autoFocus={focusIn ? 'first' : undefined} selectionMode="single" disallowEmptySelection selectedKeys={[LOOK_ITEM + current]} onSelectionChange={onPick}>
      <LookRows current={current} />
    </Menu>
  );
}

/** Collects account links, preferences and session actions in one menu. */
// ---- the Theme rows (under Appearance; web only, the terminal draws Full natively) ----
// - Full Hub and Simple, the drawn one checked; their second line says where a pick applies ("On all your devices", or
//   "This page only" in a session that cannot write). Disabled while a switch is out.
// - One status row under them, the only theme feedback (no toasts): "Switching…", "Undo theme change", "Changed on
//   another device · Use X", "Reconnect to switch", "Couldn't confirm · Check again", "Use X on this page only", "Using X
//   on this page only"; and on a reset load whose account holds another theme, "Default Hub for this visit · Keep it"
//   (Keep switches the account to Full for real). While a theme preview draws: "Previewing a theme · End preview", the
//   Theme rows disabled. The switching itself is themeSwitch.ts.
// - With __HUB_DESIGNER__ the person's own themes that stand in Home's place follow, by their names (core/hubThemes.ts).
const READY: readonly { id: ThemeWord; label: 'readyTheme.full' | 'readyTheme.simple'; icon: IconName }[] = [
  { id: 'full', label: 'readyTheme.full', icon: 'apps' },
  { id: 'simple', label: 'readyTheme.simple', icon: 'home' },
];
const READY_KEY = 'ready-';
interface ThemeRow { readonly id: ThemeWord; readonly label: string; readonly icon: IconName }
const ownRows = (): ThemeRow[] =>
  (hubThemes().list?.entries ?? []).flatMap((e) => (e.gone === null && !e.draft && e.place === 'home' ? [{ id: `own:${e.id}` as const, label: e.name, icon: 'eye' as const }] : []));
const ownName = (word: ThemeWord): string | undefined => hubThemes().list?.entries.find((e) => e.id === ownIdOf(word))?.name;

function ThemeRows() {
  const t = useStrings(strings);
  const sw = useThemeSwitch();
  const drawn = useDrawnReadyTheme() ?? 'full';
  const drawnAccount = useReadyTheme();
  const recorded = useRecordedReadyTheme();
  const pageOnly = usePageOnlyReadyTheme();
  const writable = canWriteReadyTheme() || (__HUB_DESIGNER__ && canKeepPick());
  const name = (id: ThemeWord) => (__HUB_DESIGNER__ ? ownName(id) : undefined) ?? t(id === 'simple' ? 'readyTheme.simple' : 'readyTheme.full');
  const rows: ThemeRow[] = [...READY.map((r) => ({ ...r, label: t(r.label) })), ...(__HUB_DESIGNER__ ? ownRows() : [])];
  const reset = useResetLoad();
  // A reset load draws FULL and its hooks answer null, yet the account still holds its value: the Keep row below is
  // about that value, so a reset load reads the recorded one (useReadyTheme alone never let the Keep row show). Only a
  // session that can store Full for the account is offered to keep it.
  const account = reset ? recorded : drawnAccount;
  const accountReady = (account?.read.kind === 'value' ? themeWordOf(account.read) : null) ?? 'full';
  // The account holds a theme this Hub does not know: Full is drawn for it and no row is checked, so either can be picked.
  const unknown = account?.read.kind === 'value' && account.read.unknown === true;
  const checked = unknown && pageOnly === null ? null : drawn;
  // "Using X on this page only" where the account could hold it (a session that cannot write says so on every row).
  const shownPageOnly = writable && !reset && pageOnly !== null && pageOnly !== accountReady ? pageOnly : null;
  // While a theme preview draws (core/themeApply; the designer's), the Theme rows are disabled and the one status row
  // says so and ends it (its editor keeps Keep; the rail toggle and Light/Dark are paused meanwhile, prefs.ts).
  const previewing = useThemePreviewLive();
  const status = previewing
    ? { kind: 'previewing', text: t('readyTheme.previewing'), icon: 'eye' as IconName, act: () => endThemePreview('ended') }
    : themeStatus(sw.row, sw.busy, t, name, shownPageOnly, reset && writable && (unknown || accountReady !== 'full'));
  // No rows until the account's theme was read: an API without hub_ready_theme (or a token that may not read the account)
  // answers without it, and the menu is then a Hub's that never had ready-made themes.
  if (recorded?.read.kind !== 'value') return null;
  return (
    <>
      <MenuSection
        selectionMode="single"
        disallowEmptySelection
        selectedKeys={checked ? [READY_KEY + checked] : []}
        onSelectionChange={(keys) => {
          const k = keys === 'all' ? undefined : [...keys][0];
          const pick = rows.find((r) => READY_KEY + r.id === k);
          if (pick) void switchReadyTheme(pick.id);
        }}
      >
        <Header className={s.menuHead}>{t('readyTheme.head')}</Header>
        {rows.map((r) => (
          <MenuItem key={r.id} id={READY_KEY + r.id} className={s.item} textValue={r.label} isDisabled={sw.busy || previewing}>
            <Icon name={r.icon} size="sm" />
            {/* The line under the name, not beside it: beside, a long translation left the name one letter wide on a phone. */}
            <span className={s.itemText}>
              <span dir={ownIdOf(r.id) === null ? undefined : 'auto'}>{r.label}</span>
              <Text slot="description" className={s.itemSub}>
                {t(writable ? 'readyTheme.everywhere' : 'readyTheme.pageOnly')}
              </Text>
            </span>
            {checked === r.id && (
              <span className={s.check}>
                <Icon name="check" size="sm" />
              </span>
            )}
          </MenuItem>
        ))}
      </MenuSection>
      {status && (
        <MenuSection aria-label={t('readyTheme.head')}>
          <MenuItem id="theme-row" className={s.item} textValue={status.text} isDisabled={!status.act} onAction={status.act ?? undefined} data-hub-theme-row={status.kind}>
            <Icon name={status.icon} size="sm" />
            <span className={s.itemText}>{status.text}</span>
          </MenuItem>
        </MenuSection>
      )}
    </>
  );
}

/** "Theme: reset to default" while a design of the person's own draws, kept or tried out: the way back a design can not
 *  take away. The search's row and its way (CommandPalette.tsx RESET_THEME): a preview ends as 'reset', then this page loads
 *  again as a reset load, nothing stored. It does not wait for the account's theme rows, which can be missing. */
function OwnThemeReset() {
  const t = useStrings(strings);
  const preview = usePreviewTheme();
  const own = ownIdOf(useDrawnReadyTheme()) !== null;
  const drawn = useReadyShellTheme();
  if (!preview && !(own && drawn)) return null;
  const reset = () => {
    endThemePreview('reset');
    window.location.assign(resetHref());
  };
  return (
    <MenuItem id="reset-theme" className={s.item} textValue={t('palette.resetTheme')} onAction={reset}>
      <Icon name="reload" size="sm" />
      <span className={s.itemText}>{t('palette.resetTheme')}</span>
    </MenuItem>
  );
}

interface ThemeStatus {
  kind: string;
  text: string;
  icon: IconName;
  act: (() => void) | null;
}
function themeStatus(row: SwitchRow | null, busy: boolean, t: Translate<typeof strings>, name: (id: ThemeWord) => string, pageOnly: ThemeWord | null, resetHeld: boolean): ThemeStatus | null {
  if (busy) return { kind: 'switching', text: t('readyTheme.switching'), icon: 'reload', act: null };
  if (row) {
    switch (row.kind) {
      case 'undo':
      case 'undoKept':
      case 'undoLocal':
        return { kind: 'undo', text: t('readyTheme.undo'), icon: 'history', act: () => void undoThemeChange() };
      case 'changed':
        return { kind: 'changed', text: t('readyTheme.changed', { name: name(row.want) }), icon: 'reload', act: () => void switchAgain() };
      case 'reconnect':
        return { kind: 'reconnect', text: t('readyTheme.reconnect'), icon: 'warn', act: () => void checkAgain() };
      case 'unconfirmed':
        return { kind: 'unconfirmed', text: t('readyTheme.unconfirmed'), icon: 'warn', act: () => void checkAgain() };
      case 'pageOnlyOffer': {
        const want = row.want;
        return { kind: 'pageOnlyOffer', text: t('readyTheme.offerPageOnly', { name: name(want) }), icon: 'pane-single', act: () => choosePageOnly(want) };
      }
    }
  }
  if (pageOnly) return { kind: 'pageOnly', text: t('readyTheme.usingPageOnly', { name: name(pageOnly) }), icon: 'pane-single', act: null };
  if (resetHeld) return { kind: 'reset', text: t('readyTheme.resetVisit'), icon: 'apps', act: () => void switchReadyTheme('full') };
  return null;
}

/** The AI row of a menu whose bar has no AI button. `note`: what the button says beside its word (a chat that waits for an
 *  answer, how many run). While the menu is closed the bar says beside its button that a chat waits (TopBar.tsx). */
export interface AskRow {
  onPress: () => void;
  note?: string;
}

/** `social`: Hoody on X and GitHub as two rows, for a bar without room for their marks (TopBar.tsx). `skills`: the phone's
 *  way to Skills / SDK, whose button its bar has no room for: one row to the guide's section. `onSearch`, `ask` and
 *  `context`: one row each, the first ones, for the search, AI, and the realm and the computer, in a design whose bar leaves
 *  them out; the last opens PhoneContext's sheet. */
export function AccountMenu({ onOpenShortcuts, compact, social, skills, context, onSearch, ask }: { onOpenShortcuts?: () => void; compact?: boolean; social?: boolean; skills?: boolean; context?: boolean; onSearch?: () => void; ask?: AskRow }) {
  const t = useStrings(strings);
  const tkit = useStrings(kitStrings);
  const data = useShellData();
  const prefs = useShellPrefs();
  const perf = usePerf();
  const tp = useStrings(perfStrings);
  const { direction } = useLocale();
  // The looks (shell/looks.ts) sit behind one Style row under Appearance, naming the current look. On a wide window it
  // opens React Aria's submenu beside the menu (ArrowRight, Enter or a hover open it; ArrowLeft or Escape close it and
  // focus the Style row again). A narrow one (styleInPlaceQuery, phones too) has no room beside the menu: the row swaps
  // the menu's rows for a Back row and the looks, in the same popover; Back, Escape or ArrowLeft (ArrowRight right to
  // left) swap them back and focus Style.
  const [inPlaceQuery] = useState(styleInPlaceQuery);
  const inPlace = useMedia(inPlaceQuery);
  const [pane, setPane] = useState<'menu' | 'style'>('menu');
  // A window that turns wide or narrow while the menu is open starts again from the menu's rows (a list opened in place
  // is not shown again when it turns narrow once more).
  const [paneWidth, setPaneWidth] = useState(inPlace);
  // The row the rows drawn next take focus on: Back when the looks come in, Style when the menu comes back.
  const focusNext = useRef<string | null>(null);
  if (paneWidth !== inPlace) {
    setPaneWidth(inPlace);
    // The looks were in place: the menu's rows come back on Style (else React Aria's first focus of the menu drawn
    // again, its first or last row, would stand).
    if (pane === 'style') focusNext.current = STYLE;
    setPane('menu');
  }
  const stylePane = inPlace && pane === 'style';
  const paneRef = useRef<HTMLDivElement>(null);
  const styleNameId = useId();
  // Whether a key was pressed in the menu since a hover on the Style row began (StyleSubmenu: a hover's late open).
  const [keyedSinceHover, setKeyedSinceHover] = useState(false);
  useEffect(() => {
    const key = focusNext.current;
    if (key === null) return;
    focusNext.current = null;
    // After React Aria's own first focus of the rows drawn again (no autoFocus: the effect moves it, as kit menus do).
    const id = window.setTimeout(() => paneRef.current?.querySelector<HTMLElement>(`[data-key="${key}"]`)?.focus(), 0);
    return () => window.clearTimeout(id);
  }, [stylePane]);
  // A window turning narrow or wide with the menu open swaps the submenu for the in-place row (or the list for the
  // menu's rows) and drops the focus with the rows it was on: it goes back to the Style row, so the keys still work.
  // (On the first draw the menu is closed: no rows, nothing to do.)
  useEffect(() => {
    const id = window.setTimeout(() => {
      const box = paneRef.current;
      if (!box) return;
      const at = document.activeElement;
      if (at && at !== document.body && box.contains(at)) return;
      box.querySelector<HTMLElement>(`[data-key="${STYLE}"]`)?.focus();
    }, 0);
    return () => window.clearTimeout(id);
  }, [inPlace]);
  const showLooks = () => {
    focusNext.current = STYLE_BACK;
    setPane('style');
  };
  const showMenu = () => {
    focusNext.current = STYLE;
    setPane('menu');
  };
  const pickLook = (keys: 'all' | Set<Key>) => {
    const k = keys === 'all' ? undefined : [...keys][0];
    const look = typeof k === 'string' && k.startsWith(LOOK_ITEM) ? OFFERED.find((l) => LOOK_ITEM + l === k) : undefined;
    if (look) prefs.setLook(look);
  };
  const backKey = direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
  const openKey = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
  // The in-place list's keys: Escape and the back arrow go back to the menu instead of closing it; on the Style row the
  // forward arrow opens the list, as the submenu's does.
  const onPaneKey = (e: KeyboardEvent<HTMLElement>) => {
    if (!keyedSinceHover) setKeyedSinceHover(true);
    if (!inPlace) return;
    const onStyle = e.target instanceof HTMLElement && e.target.dataset.key === STYLE;
    if (pane === 'style' && (e.key === 'Escape' || e.key === backKey)) {
      e.preventDefault();
      e.stopPropagation();
      showMenu();
    } else if (pane === 'menu' && onStyle && e.key === openKey) {
      e.preventDefault();
      e.stopPropagation();
      showLooks();
    }
  };
  const initial = initials(data.account?.name);
  // Each entry is a link (its href, routed by the Hub); a page this load hides has no entry.
  const settingsLink = usePageLink('account');
  const billingLink = usePageLink('billing');
  // The referral program: its own page, linked under Billing while this load serves it.
  const earnLink = usePageLink('referrals');
  // The guide's Ways to connect section (CLI, SDK, MCP, API keys, SSH): the content lives there, not here.
  const guideLink = usePageLink('guide');
  const connectLink = withTail(guideLink, '#connect');
  const skillsLink = skills ? withTail(guideLink, '#skills') : null;
  const support = useServedPage('support');
  const keys = useServedPage('keys');
  const vault = useServedPage('vault');
  const demo = useServedPage('demo');
  const own = [keys, vault, demo].filter((p) => !!p);
  const hasOwn = !!settingsLink || !!billingLink || !!earnLink || own.length > 0;
  const hasHelp = !!connectLink || !!support || !!social;
  /** A served page's own row: its nav label and icon. */
  const pageRow = (page: NonNullable<typeof support>) => {
    const label = makeT(page.strings)(page.nav?.label ?? page.title);
    return (
      <MenuItem key={page.id} id={`page-${page.id}`} href={page.path} className={s.item} textValue={label}>
        <Icon name={PAGE_ROW_ICON[page.id] ?? page.nav?.icon ?? 'apps'} size="sm" />
        <span className={s.itemText}>{label}</span>
      </MenuItem>
    );
  };
  const canSwitch = useComputerSwitcherReady();
  const switches = !!context && canSwitch;
  const onAction = (k: Key) => {
    if (k === 'signout') data.signOut?.();
    else if (k === CONTEXT) openComputerSwitcher();
    else if (k === SEARCH_ROW) onSearch?.();
    else if (k === ASK_ROW) ask?.onPress();
    else if (k === 'lock') lockNow();
    else if (k === 'keys') onOpenShortcuts?.();
  };
  // The Style row: the current look's icon and name, and the chevron of a row that opens more rows. Named "Style" (so
  // is the submenu it opens, named by its row), the look's name its description (muted, as a row's second line is).
  // In a submenu React Aria marks it as opening a menu; in place it says so itself, and opens the list on a press (a row
  // marked so runs no menu action: React Aria leaves it to the submenu).
  const styleRowParts = (
    <>
      <Icon name={LOOK_ICON[prefs.look]} size="sm" />
      <span className={s.itemText}>{t('account.style')}</span>
      <Text slot="description" className={cx(s.itemSub, s.itemValue)}>
        {t(LOOK_LABEL[prefs.look])}
      </Text>
      <Icon name="chevron-right" size="sm" tone="muted" />
    </>
  );
  // Whether a press opened the submenu (a click, a tap or a key; StyleSubmenu puts the focus in the looks for one). A
  // hover starting on the row forgets an earlier press. Each press draws the looks afresh (`n`, their key), so a press
  // on looks a hover already opened still puts the focus in them.
  const [stylePress, setStylePress] = useState({ n: 0, on: false });
  const styleRow = inPlace ? (
    <MenuItem id={STYLE} className={s.item} aria-label={t('account.style')} textValue={t('account.style')} aria-haspopup="menu" aria-expanded="false" onPress={showLooks}>
      {styleRowParts}
    </MenuItem>
  ) : (
    <MenuItem id={STYLE} className={s.item} aria-label={t('account.style')} textValue={t('account.style')} onPress={() => setStylePress((p) => ({ n: p.n + 1, on: true }))} onHoverStart={() => {
      setKeyedSinceHover(false);
      setStylePress((p) => (p.on ? { n: p.n, on: false } : p));
    }}>
      {styleRowParts}
    </MenuItem>
  );
  // The in-place list of looks, in place of the menu's rows: Back first, then the looks under the Style title. Named
  // Style by a hidden line (the menu trigger would name it Account menu).
  const lookList = (
    <Menu key="style" className={s.menu} aria-labelledby={styleNameId} onAction={(k) => { if (k === STYLE_BACK) showMenu(); }}>
      <MenuItem id={STYLE_BACK} className={s.item} textValue={tkit('action.back')} shouldCloseOnSelect={false}>
        <Icon name="chevron-left" size="sm" />
        <span className={s.itemText}>{tkit('action.back')}</span>
      </MenuItem>
      <MenuSection selectionMode="single" disallowEmptySelection selectedKeys={[LOOK_ITEM + prefs.look]} onSelectionChange={pickLook}>
        <Header className={s.menuHead}>{t('account.style')}</Header>
        <LookRows current={prefs.look} />
      </MenuSection>
    </Menu>
  );
  return (
    <MenuTrigger onOpenChange={(open) => { if (!open) setPane('menu'); }}>
      {/* Where the bar has no switchers this button stands in for them: the focus of a cancelled realm switch lands here. */}
      <AriaButton className={s.avatarBtn} aria-label={t('top.account')}>
        <span className={s.avatar} aria-hidden="true" data-hub-switch={context ? 'menu' : undefined}>
          {initial}
        </span>
        {!compact && <Icon name="chevron-down" size="sm" />}
      </AriaButton>
      <Popover className={cx(s.popover, s.accountPop)} placement="bottom end">
        {/* The rows' own box (no box of its own on the page: display contents), for the in-place list's keys and focus. */}
        <div ref={paneRef} className={s.pane} onKeyDownCapture={onPaneKey}>
        {stylePane && (
          <span id={styleNameId} hidden>
            {t('account.style')}
          </span>
        )}
        {stylePane && lookList}
        {/* The name/email head opens Account: the menu's first item, named by the name and
            described by the email. A load that hides Account keeps it a plain heading above the menu. */}
        {!stylePane && data.account && !settingsLink && (
          <div className={s.accountHead}>
            <strong className={s.accountName}>{data.account.name}</strong>
            {data.account.detail && <span className={s.itemSub}>{data.account.detail}</span>}
          </div>
        )}
        {!stylePane && (
        <Menu key="menu" className={s.menu} aria-label={t('top.account')} onAction={onAction}>
          {data.account && settingsLink && (
            <MenuItem id="head" href={settingsLink.href} className={cx(s.item, s.accountHeadItem)} textValue={data.account.name}>
              <span className={s.avatar} aria-hidden="true">{initial}</span>
              <Text slot="label" className={s.accountName}>
                {data.account.name}
              </Text>
              {data.account.detail && (
                <Text slot="description" className={s.itemSub}>
                  {data.account.detail}
                </Text>
              )}
            </MenuItem>
          )}
          {data.account && settingsLink && <Separator className={s.separator} />}
          {/* What the bar of this design leaves out, each with the key that opens it from anywhere. */}
          {onSearch && (
            <MenuItem id={SEARCH_ROW} className={s.item} textValue={t('top.search')}>
              <Icon name="search" size="sm" />
              <Text slot="label" className={s.itemText}>{t('top.search')}</Text>
              <Shortcut keys="Mod+K" aria-hidden />
            </MenuItem>
          )}
          {ask && (
            <MenuItem id={ASK_ROW} className={s.item} textValue={t('top.ask')}>
              <Icon name="sparkle" size="sm" />
              <Text slot="label" className={s.itemText}>{t('top.ask')}</Text>
              {ask.note && <Text slot="description" className={cx(s.itemSub, s.itemValue)}>{ask.note}</Text>}
              <Shortcut keys="Mod+J" aria-hidden />
            </MenuItem>
          )}
          {/* The realm and the computer, naming the one shown as the phone's chip does (a computer, else the realm). */}
          {switches && (
            <MenuItem id={CONTEXT} className={s.item} textValue={t('top.context')}>
              <Icon name="realm" size="sm" />
              <Text slot="label" className={s.itemText}>{t('top.context')}</Text>
              <Text slot="description" className={cx(s.itemSub, s.itemValue)}>
                {data.computers.find((c) => c.id === data.computerId)?.name ?? shownRealmName(data, t('top.realmAll'), t('top.realmThis'))}
              </Text>
            </MenuItem>
          )}
          {(switches || onSearch || ask) && <Separator className={s.separator} />}
          {settingsLink && (
            <MenuItem id="settings" href={settingsLink.href} className={s.item}>
              <Icon name="account" size="sm" />
              <span className={s.itemText}>{t('account.settings')}</span>
            </MenuItem>
          )}
          {billingLink && (
            <MenuItem id="billing" href={billingLink.href} className={s.item}>
              <Icon name="wallet" size="sm" />
              <span className={s.itemText}>{t('account.billing')}</span>
            </MenuItem>
          )}
          {earnLink && (
            <MenuItem id="earn" href={earnLink.href} className={s.item} textValue={t('account.earn')}>
              <Icon name="gift" size="sm" />
              <span className={s.itemText}>{t('account.earn')}</span>
            </MenuItem>
          )}
          {own.map(pageRow)}
          {/* What belongs to the account stands first; how to connect and where to ask follow in a block of their own. */}
          {hasOwn && hasHelp && <Separator className={s.separator} />}
          {connectLink && (
            <MenuItem id="connect" href={connectLink.href} className={s.item} textValue={t('account.connect')}>
              <Icon name="link" size="sm" />
              <span className={s.itemText}>{t('account.connect')}</span>
            </MenuItem>
          )}
          {skillsLink && (
            <MenuItem id="skills" href={skillsLink.href} className={s.item} textValue={t('account.skills')}>
              <Icon name="skill" size="sm" />
              <span className={s.itemText}>{t('account.skills')}</span>
            </MenuItem>
          )}
          {support && pageRow(support)}
          {/* Hoody on X and GitHub, only while the bar has no room for their marks; each opens in a new tab. */}
          {social && SOCIAL.map((x) => (
            <MenuItem key={x.id} id={`social-${x.id}`} href={x.href} target="_blank" rel="noopener noreferrer" className={s.item} textValue={t(x.label)}>
              <Icon name={x.icon} size="sm" />
              <span className={s.itemText}>{t(x.label)}</span>
            </MenuItem>
          ))}
          {(hasOwn || hasHelp) && <Separator className={s.separator} />}
          {/* The theme: one of Light, Dark and System, framed as chosen (System when nothing is saved). Three tiles in one
              row; the arrow keys still go through them one by one, as through the menu's other items. */}
          <MenuSection
            className={s.themeTiles}
            selectionMode="single"
            disallowEmptySelection
            selectedKeys={[prefs.choice]}
            onSelectionChange={(keys) => {
              const k = keys === 'all' ? undefined : [...keys][0];
              if (k === 'light' || k === 'dark' || k === 'system') prefs.setTheme(k);
            }}
          >
            <Header className={s.menuHead}>{t('account.appearance')}</Header>
            <MenuItem id="light" className={cx(s.item, s.themeTile)} textValue={t('theme.light')}>
              <Icon name="sun" size="sm" />
              <span>{t('theme.light')}</span>
            </MenuItem>
            <MenuItem id="dark" className={cx(s.item, s.themeTile)} textValue={t('theme.dark')}>
              <Icon name="moon" size="sm" />
              <span>{t('theme.dark')}</span>
            </MenuItem>
            {/* System, the default: the device's light or dark, followed live. */}
            <MenuItem id="system" className={cx(s.item, s.themeTile)} textValue={t('theme.system')}>
              <Icon name="devices" size="sm" />
              <span>{t('theme.system')}</span>
            </MenuItem>
          </MenuSection>
          {/* The account's ready-made theme (Full Hub, Simple) and its one status row (ThemeRows above); none in a Hub
              built without ready-made themes (__HUB_READY_THEMES__ off: the menu is a Hub's that never had them). */}
          {__HUB_READY_THEMES__ && <ThemeRows />}
          {__HUB_DESIGNER__ && <OwnThemeReset />}
          {/* The look (shell/looks.ts): one Style row under the theme rows, naming the current look (Hoody when nothing
              is saved); it opens the offered looks, the current one checked. Shown once there is a look besides the
              default. Web only: the terminal's menu has no theme or Style rows. */}
          {OFFERED.length > 1 &&
            (inPlace ? (
              styleRow
            ) : (
              <SubmenuTrigger>
                {styleRow}
                <Popover className={s.popover}>
                  <StyleSubmenu key={stylePress.n} byPress={stylePress.on} keyedSinceHover={keyedSinceHover} current={prefs.look} onPick={pickLook} />
                </Popover>
              </SubmenuTrigger>
            ))}
          {/* Performance mode: a checkbox item, on or off for this browser; a toast says which. */}
          <MenuSection
            selectionMode="multiple"
            selectedKeys={perf.on ? ['perf'] : []}
            onSelectionChange={(keys) => perf.set(keys !== 'all' && keys.has('perf'))}
          >
            <MenuItem id="perf" className={s.item} textValue={tp('perf.label')}>
              <Icon name="bolt" size="sm" />
              <span className={s.itemText}>{tp('perf.label')}</span>
              {perf.on && <Icon name="check" size="sm" className={s.check} />}
            </MenuItem>
          </MenuSection>
          <Separator className={s.separator} />
          <MenuItem id="keys" className={s.item} textValue={t('account.shortcuts')}>
            <Icon name="command" size="sm" />
            <span className={s.itemText}>{t('account.shortcuts')}</span>
            <Shortcut keys="?" />
          </MenuItem>
          <LockNowItem label={t('lock.now')} />
          <MenuItem id="signout" className={s.item} isDisabled={!data.signOut}>
            <Icon name="logout" size="sm" />
            <span className={s.itemText}>{t('account.signOut')}</span>
          </MenuItem>
        </Menu>
        )}
        </div>
      </Popover>
    </MenuTrigger>
  );
}

/**
 * Phone (< 768): one chip (realm square, state dot, flag, computer; the realm when there is no computer). With a
 * computer the chip does not name the realm; a listed realm's name is in the sheet.
 * Tapping opens a full-screen sheet with two sections, Realm then Computer.
 * `inMenu`: a design whose bar has no switchers. No chip then, at any width: the sheet alone, opened by the account
 * menu's row, by a page's Pick a computer and by Alt+R and Alt+C; on a window wider than a phone it is a panel at the side.
 */
export function PhoneContext({ inMenu = false }: { inMenu?: boolean }) {
  const t = useStrings(strings);
  const data = useShellData();
  const uid = useId();
  const shownId = useId();
  const selfId = useId();
  const [open, setOpen] = useState(false);
  // The realm whose list Try again last read again from this sheet.
  const [retriedIn, setRetriedIn] = useState<string | null>(null);
  const getLink = useGetComputerLink();
  const realm = data.realms.find((r) => r.id === data.realmId);
  const computer = data.computers.find((c) => c.id === data.computerId);
  // Without a computer the chip names the realm, by the top bar's one rule (shownRealmName): never "All realms" for a
  // realm missing from the list. With a computer it shows the realm as its square alone.
  const realmName = shownRealmName(data, t('top.realmAll'), t('top.realmThis'));
  const shareLink = useShareRealmLink(realm?.id);
  const newLink = useNewRealmLink(!!data.setRealm);
  const limit = useRealmLimit();
  const renameOpen = useRenameRealms();
  const sheetShare = shareLink && data.realms.length > 0 ? shareLink : null;
  const tk = useStrings(overlayStrings);
  // Get a computer (Computers served, account) or New realm (Realms served, account) keeps the chip even with no realm
  // and no computer: either is a way on for an empty account.
  const going = switchTarget(data, t('top.realmAll'));
  // The computer list not known: its line shows (loading, or not loaded with Try again), never "none". Try
  // again, and the loading after it, keep the chip (and an open sheet) even with no realm and no Get a computer.
  const listRead = data.computers.length > 0 ? undefined : data.computersRead;
  // Try again shows for a list not loaded, and stays (pending) through the read it started, so a keyboard press keeps
  // its focus. A load the sheet did not ask for (the first read, another realm's) has no Try again.
  const retry = listRead === 'unknown' || (listRead === 'loading' && retriedIn === data.realmId) ? data.retryComputers : undefined;
  const shows = data.realms.length > 0 || data.computers.length > 0 || !!getLink || !!newLink || !!(listRead && data.retryComputers);
  const openSheet = () => {
    setOpen(true);
    data.refreshRealms?.();
  };
  // Registered once, whatever is drawn again: an opener that leaves and comes back would take the menu's row with it.
  const opens = useRef(openSheet);
  useEffect(() => {
    opens.current = openSheet;
  });
  useEffect(() => (inMenu && shows ? addOpener(() => opens.current(), true) : undefined), [inMenu, shows]);
  if (!shows) return null;
  const retryHere = () => {
    setRetriedIn(data.realmId);
    retry?.();
  };
  const getComputer = () => {
    // A link (its href) does the navigation; the sheet only closes.
    setOpen(false);
  };
  const pick = (fn: ((id: string) => void) | undefined, id: string) => {
    fn?.(id);
    setOpen(false);
  };
  return (
    <>
      {!inMenu && (
        <AriaButton
          id={selfId}
          className={s.phoneChip}
          // Named by the computer or realm it shows, then what it is for (Label in Name).
          {...labelInNameProps({ shownId: shownStateOf(computer) ?`${shownId} ${uid}-current` : shownId, selfId, label: !going ? t('top.context') : going.name !== null ? t('top.contextSwitching', { realm: going.name }) : t('top.contextSwitchingUnnamed') })}
          onPress={openSheet}
          data-hub-switch="context"
        >
          {realm ? <span className={cx(s.realmDot, realm.color && `rc-${realm.color}`)} aria-hidden="true" /> : <Icon name="realm" size="sm" />}
          {computer && <ComputerLetter name={computer.name} color={computer.color} className={s.chipLetter} />}
          {computer?.flag && (
            <span className={s.flag} aria-hidden="true">
              <CountryFlag code={computer.flag} />
            </span>
          )}
          <span id={shownId} dir="auto" className={cx(s.triggerText, s.computerName)}>{computer?.name ?? realmName}</span>
          {shownStateOf(computer) && ' '}
          <ComputerState computer={computer} id={`${uid}-current`} />
          {going ? <SwitchBusy /> : <Icon name="chevron-down" size="sm" className={s.caret} />}
        </AriaButton>
      )}
      <ModalOverlay isOpen={open} onOpenChange={setOpen} isDismissable className={s.sheetScrim}>
        <Modal className={cx(s.sheet, inMenu && s.sheetSide)}>
          <Dialog className={s.sheetDialog} aria-label={t('top.context')}>
            <header className={s.sheetHead}>
              <IconButton icon="arrow-left" label={t('top.contextClose')} onPress={() => setOpen(false)} />
              <Heading slot="title" className={s.sheetTitle}>
                {t('top.context')}
              </Heading>
            </header>
            <div className={s.sheetBody}>
              <h3 className={s.menuHead}>{t('top.realm')}</h3>
              <ul className={s.sheetList}>
                {data.setRealm && data.realms.length > 0 && (
                  <li>
                    <AriaButton className={cx(s.sheetItem, data.realmId === 'all' && s.sheetCurrent)} aria-current={data.realmId === 'all' ? 'true' : undefined} onPress={() => pick(data.setRealm, 'all')}>
                      <Icon name="realm" size="sm" />
                      <span className={s.itemText}>{t('top.realmAll')}</span>
                      {data.realmId === 'all' && <Icon name="check" size="sm" className={s.check} />}
                    </AriaButton>
                  </li>
                )}
                {data.realms.map((r) => {
                  const counted = typeof r.computers === 'number';
                  return (
                    <li key={r.id}>
                      <AriaButton
                        className={cx(s.sheetItem, r.id === data.realmId && s.sheetCurrent)}
                        aria-current={r.id === data.realmId ? 'true' : undefined}
                        aria-labelledby={counted ? `${uid}-n-${r.id}` : undefined}
                        aria-describedby={counted ? `${uid}-c-${r.id}` : undefined}
                        onPress={() => pick(data.setRealm, r.id)}
                      >
                        <span className={cx(s.realmDot, r.color && `rc-${r.color}`)} aria-hidden="true" />
                        <span className={s.itemText} id={`${uid}-n-${r.id}`}>
                          {r.name}
                        </span>
                        {counted && (
                          <span className={s.itemCount} id={`${uid}-c-${r.id}`}>
                            <RealmCount n={r.computers as number} />
                          </span>
                        )}
                        {r.id === data.realmId && <Icon name="check" size="sm" className={s.check} />}
                      </AriaButton>
                    </li>
                  );
                })}
                {renameOpen && data.realms.length > 0 && (
                  <li>
                    <AriaButton
                      className={s.sheetItem}
                      onPress={() => {
                        setOpen(false);
                        renameOpen();
                      }}
                    >
                      <Icon name="pen" size="sm" />
                      <span className={s.itemText}>{t('top.renameRealms')}</span>
                    </AriaButton>
                  </li>
                )}
              </ul>
              <h3 className={s.menuHead}>{t('top.computer')}</h3>
              <ul className={s.sheetList}>
                {data.computers.length > 0 && data.clearComputer && (
                  <li>
                    <AriaButton
                      className={cx(s.sheetItem, !data.computerId && s.sheetCurrent)}
                      aria-current={data.computerId ? undefined : 'true'}
                      onPress={() => {
                        data.clearComputer?.();
                        setOpen(false);
                      }}
                    >
                      <Icon name="computer" size="sm" />
                      <span className={s.itemText}>{t('top.computerAll')}</span>
                      {!data.computerId && <Icon name="check" size="sm" className={s.check} />}
                    </AriaButton>
                  </li>
                )}
                {data.computers.map((c) => (
                  <li key={c.id}>
                    <AriaButton
                      className={cx(s.sheetItem, c.id === data.computerId && s.sheetCurrent)} aria-current={c.id === data.computerId ? 'true' : undefined} onPress={() => pick(data.setComputer, c.id)}>
                      <ComputerLetter name={c.name} color={c.color} />
                      <span className={s.itemText}>
                        <span>{c.name}</span>
                        {c.location && ' '}
                        <ComputerPlace computer={c} />
                      </span>
                      {' '}
                      <RowState computer={c} />
                      {c.id === data.computerId && <Icon name="check" size="sm" className={s.check} />}
                    </AriaButton>
                  </li>
                ))}
                {listRead === 'loading' && (
                  <li className={s.sheetNote}>
                    <span className={s.busy} data-hub-list-busy="" aria-hidden="true">
                      <Spinner />
                    </span>
                    <RowNote>{t('top.computerLoading')}</RowNote>
                  </li>
                )}
                {listRead === 'unknown' && (
                  <li className={s.sheetNote}>
                    <Icon name="warn" size="sm" />
                    <RowNote>{t('top.computerNotLoaded')}</RowNote>
                  </li>
                )}
                {retry && (
                  <li>
                    {/* The sheet stays open, and Try again stays where it is while the list reads again: pending, so it
                        refuses presses and keeps the focus a keyboard press gave it. */}
                    <AriaButton className={s.sheetItem} isPending={listRead === 'loading'} onPress={retryHere}>
                      <Icon name="reload" size="sm" />
                      <span className={s.itemText}>{t('top.computerRetry')}</span>
                    </AriaButton>
                  </li>
                )}
                {getLink && (
                  <li>
                    <Link className={s.sheetItem} href={getLink.href} onPress={getComputer}>
                      <Icon name="plus" size="sm" />
                      <span className={s.itemText}>{t('top.getComputer')}</span>
                    </Link>
                  </li>
                )}
              </ul>
            </div>
            {/* The footer: Share this realm and New realm stay below the scrolling lists, after them in Tab
                order. A group of links; Get a computer ends the computer list. */}
            {(sheetShare || newLink) && (
              <div role="group" aria-label={tk('menuActions')} className={cx(menuFooterClass, s.sheetFoot)} data-menu-footer="">
                {sheetShare && (
                  <Link className={s.sheetItem} href={sheetShare} onPress={() => setOpen(false)}>
                    <Icon name="share" size="sm" />
                    <span className={s.itemText}>{t(realm ? 'top.shareRealm' : 'top.shareARealm')}</span>
                  </Link>
                )}
                {newLink && (
                  <span className={s.capRow}>
                    {limit.reached ? (
                      <AriaButton className={cx(s.sheetItem, s.itemOff)} aria-disabled="true" data-realm-limit="">
                        <Icon name="plus" size="sm" />
                        <span className={s.itemLine}>
                          <span>{t('top.newRealm')}</span>
                          <span className={s.itemSub}>{limit.reason}</span>
                        </span>
                      </AriaButton>
                    ) : (
                      <Link className={s.sheetItem} href={newLink} onPress={() => setOpen(false)}>
                        <Icon name="plus" size="sm" />
                        <span className={s.itemText}>{t('top.newRealm')}</span>
                      </Link>
                    )}
                    <RealmUse limit={limit} onFollow={() => setOpen(false)} sheet />
                  </span>
                )}
              </div>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  );
}
