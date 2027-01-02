// Search pages, commands, current shortcuts, realms and computers. Deep results load
// on open and respect each page's visibility rules. The shell handles navigation,
// context switches and account actions just as it does for its own menus.
import { type ReactElement, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Autocomplete,
  Dialog,
  Header,
  Input,
  MenuSection,
  Modal,
  ModalOverlay,
  SearchField,
  Text,
} from 'react-aria-components';
import { computerHref, computerSel, computersMeant, hubFileUrl, isFramed, useCan, useSetupState, whatHere } from '@core';
import { lockNow, lockSettings } from '@core/shell';
import { themePreviewLive } from '@core/themeApply';
import { IconButton, cx } from '@kit/controls/Button';
import { usePanelViewport } from '@kit/overlays/usePanelViewport';
import { Kbd } from '@kit/controls/Kbd';
import { RowNote } from '@kit/data/Display';
import { Icon } from '@kit/icons';
import { useGo, usePathname, useSearch } from '@kit/nav';
import { hidesTail, type PageManifest, type SearchFound, type SearchHide } from '@kit/page';
import { foundByBoth } from '@kit/placeNames';
import { makeT, useStrings } from '@kit/strings';
import { useShellData } from './context';
import { JUMPS } from './keys';
import { ReaderBox } from './lazyReader';
import { LongMenu, MenuRow } from './LongMenu';
import { NavItemsProbes } from './navCount';
import { runPageShortcut, usePageShortcutGroups } from './pageShortcuts';
import { servesPath } from './pageLinks';
import { loadDeep } from './search/deep';
import { OFFERED, type LookName } from './looks';
import { useShellPrefs } from './prefs';
import { resetHref } from './resetLoad';
import { endThemePreview } from './themePreview';
import { takeTyped } from './typedAhead';
import { SearchFindProbes } from './search/find';
import { SearchHideProbes } from './search/hide';
import { asksForLooks, withLooks } from './search/looks';
import { isSentence, prepare, score, search, words as searchWords, type Prepared, type SearchKind } from './search/match';
import type { DeepEntry } from './search/types';
import strings from './strings.en.json';
import groupLook from '@kit/overlays/groupHead.module.css';
import s from './CommandPalette.module.css';
import menus from './Switchers.module.css';
import words from './navigation/strings.en.json';
import { copyText, openOutside, PixelSign, showToast } from '@kit';
import { AllTools } from './AllTools';
import { PLANS_TAIL, pageSign } from './nav';
import { OWN_SERVERS } from './serversOpen';
import { useFieldPlace } from './bar/fieldPlace';
import { askOn, focusAskDock, openAskDock } from '@kit/ask';
import { useMedia } from '@kit/media';
import frame from './bar/find/frame.module.css';
import { AddressProbe, HoldersProbe } from './bar/find/Addresses';
import { findHeld } from './bar/find/FindFrame';
import { FindWindow, type FindRow, type FindSection } from './bar/find/FindWindow';
import { PASTE_ALL, PASTE_COPY, PASTE_OPEN, asksHolders, pastedOf, type Holders, type OwnAddress } from './bar/find/pasted';
import { askedComputer } from './bar/find/named';
import { HeldProbe, NOTHING, onWord, PageProbes, placeName, SAYS, type Held } from './bar/find/Things';
import { GROUPS, inScope, namedIn, placeOf, sameThing, saysPlace, type Group, type PageFound, type Scope, type Thing } from './bar/find/find.pure';
import bar from './bar/strings.en.json';
import { useSwitchHere } from './way/way';
import { useServerStep } from '@kit/states/FreePlanAvailability';
import { noServerYet } from '@kit/states/serverStep.pure';
import serverWords from '@kit/states/strings.en.json';
import { PLANS_PATH } from '@kit/plansAddress';
import account from './account/strings.en.json';
import { saveHubFile } from './install/saveHubFile';
import { HUB_REPO } from './publicLinks';

/** Hands the typed words to the AI panel. */
const ASK = 'do:ask';

/** A page shows the drawn sign it has in the left menu; everything else its small icon. */
function EntryMark({ entry }: { entry: Entry }) {
  const sign = entry.id.startsWith('page:') ? pageSign[entry.id.slice(5)] : entry.id.startsWith('computer:') ? 'computer' : entry.id === ASK ? 'chat' : undefined;
  return sign ? <PixelSign name={sign} size={20} /> : <Icon name={entry.icon} />;
}

/** The palette's one action entry (not a page or a page command). */
const LOCK_NOW = 'lock:now';
/** Sign out: run in place through the shell's sign-out (ShellData.signOut), never a route. */
const SIGN_OUT = 'do:sign-out';
const RESET_THEME = 'do:reset-theme';
/** The account menu's two for who builds: the Hub as one file, and the SDK's public repository in a new tab. */
const HUB_FILE = 'do:hub-file';
const SDK = 'do:sdk';
/** Get a computer: the Computers page's own drawer. */
const GET_COMPUTER = 'do:get-computer';
const GET_COMPUTER_TO = '/computers?get=1';
/** A realm row: `realm:<id>` (or `realm:all`), run in place through ShellData.setRealm, never a route. */
const REALM = 'realm:';
/** A style (shell/looks.ts) or light, dark, system: drawn at once, never a route. */
const LOOK = 'look:';
const MODE = 'mode:';
/** What a page's searchFind reader found: its rows' ids, and its place beside the page's named things. */
const FOUND = 'found:';

interface Entry {
  id: string;
  kind: SearchKind;
  label: string;
  /** Where it goes; none for the actions run in place (Lock now, This page keys). */
  to: string;
  icon: NonNullable<PageManifest['nav']>['icon'];
  keywords: string;
  /** A page's name in the menu, where its title is another: typed whole it is the page's own name too. */
  also?: string;
  /** The two-key jump to this page (['g', 'h'], …), when there is one. */
  jump?: readonly string[];
  /** A deep entry's place: its page, and the section a setting row sits in. */
  where?: string;
  /** The section a setting sits in (matched, counts less than the label). */
  under?: string;
  /** Help and answer words (matched, count least, never shown). */
  body?: string;
  /** A deep entry's page id and tail (after the page's path), read against the page's searchHide. */
  deep?: { page: string; tail: string };
  /** A manifest command's page id and command id, read against the page's searchHide `commands`. */
  cmd?: { page: string; id: string };
  /** One of the person's things: a Bot, a chat, a computer, a file, a note, an email. */
  thing?: Thing;
}

/** Rows of one kind shown while everything is searched; the kind itself shows them all. */
const FEW: Readonly<Record<Group, number>> = { bots: 4, computers: 4, files: 3, notes: 3, mail: 3, pages: 3, settings: 3, actions: 3 };
/** Shows all of one kind: `more:<kind>`. */
const MORE = 'more:';
/** Reads the chats of the computers the shell does not ask by itself; the window stays open. */
const MORE_CHATS = 'do:more-chats';
const NEW_BOT_TAIL = '?drawer=new';
const groupOf = (e: Entry): Group => e.thing?.group ?? (e.kind === 'page' || e.id.startsWith('item:') ? 'pages' : e.deep ? 'settings' : 'actions');

const lateEntry = (group: 'notes' | 'mail', x: PageFound): Entry => {
  const thing: Thing = { id: `${group}:${x.id}`, group, name: x.name, to: x.to, mark: { kind: 'sign', sign: group === 'notes' ? 'book' : 'mail' }, ...(x.line ? { line: x.line } : {}), ...(x.text ? { text: x.text } : {}) };
  return { id: thing.id, kind: 'command', label: x.name, to: x.to, icon: 'apps', keywords: '', thing };
};

/** The most rows a search shows: past these the list is a scroll nobody reads. */
const RESULTS = 50;

const DEEP_ICON: Record<DeepEntry['kind'], Entry['icon']> = { section: 'arrow-right', setting: 'sliders', tab: 'arrow-right', faq: 'help' };

/** A setting of one AI program shows that program's logo: two programs may have a setting of the same name. By page id and tail. */
const SETTING_OF: Readonly<Record<string, Entry['icon']>> = {
  'ai/models?section=claude': 'claude',
  'ai/models?section=antigravity': 'gemini',
  'ai/models?section=allowance': 'hoody-ai',
};
const deepIcon = (d: DeepEntry): Entry['icon'] => (d.kind === 'setting' ? SETTING_OF[`${d.page}${d.to}`] : undefined) ?? DEEP_ICON[d.kind];

/** Deep entries are listed from this many typed characters on: one letter would list most of the Hub. */
const DEEP_FROM = 2;

export interface CommandPaletteProps {
  pages: readonly PageManifest[];
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  /** A theme draws (a preview, a given shell or the account's ready-made theme): "Theme: reset to default" is offered
   *  (it reloads this page as a reset load, shellBoundary's Reset link). FULL drawn: not offered, as today. */
  themed?: boolean;
  tools?: boolean;
  /** Where an address really leads: AI & Bots opens the latest chat (lastChat.ts). */
  toChat?: (to: string) => string;
}
const asIs = (to: string) => to;
const UNASKED = { query: '', edit: 0 };

/** Whether the starts wait for a server; `claim`: a free one can be claimed now. */
type Needs = boolean | 'claim';

/** Draws nothing: whether the account has no server and none on its way (it never had one, or the last one ended). */
function ServerProbe({ onNeeds }: { onNeeds: (needs: Needs) => void }) {
  const step = useServerStep()?.mode;
  const noComputer = useShellData().computers.length === 0;
  const account = useCan('account');
  const setup = useSetupState({ enabled: noComputer && account }).data;
  const needs: Needs = step === 'claim' ? 'claim' : noServerYet(step) || (noComputer && setup?.kind === 'expired' && !setup.standing && !setup.reserved && !setup.reservedUnread);
  useEffect(() => { onNeeds(needs); return () => onNeeds(false); }, [needs, onNeeds]);
  return null;
}

/** Show the keyboard search dialog and run the selected result. */
export function CommandPalette({ pages, isOpen, onOpenChange, tools = false, themed = false, toChat = asIs }: CommandPaletteProps) {
  const t = useStrings(strings);
  const n = useStrings(words);
  const b = useStrings(bar);
  const a = useStrings(account);
  const viewport = usePanelViewport(isOpen);
  useFieldPlace(viewport, isOpen);
  const offers = useStrings(serverWords);
  // What works without a server comes first then, and the starts that run on a computer stand under "Needs a server" (ServerProbe).
  // A free server to claim now is the one start: it stands in their place, before the rest.
  const [needsServer, setNeedsServer] = useState<Needs>(false);
  const go = useGo();
  const pathname = usePathname();
  const search_ = useSearch();
  // What is searched (Tab in the field), the lists the shell holds, and what the pages find for the words.
  const [scope, setScope] = useState<Scope>('all');
  const [held, setHeld] = useState<Held>(NOTHING);
  const [late, setLate] = useState<Readonly<Partial<Record<Group, readonly PageFound[]>>>>({});
  if (!isOpen && scope !== 'all') setScope('all');
  // The person's own web addresses, read while one is in the field (bar/find/Addresses.tsx); undefined: not read yet.
  const [addresses, setAddresses] = useState<readonly OwnAddress[] | null>();
  if (!isOpen && addresses !== undefined) setAddresses(undefined);
  // The projects and servers, read while an id is in the field that no computer has.
  const [holders, setHolders] = useState<Holders | null>();
  if (!isOpen && holders !== undefined) setHolders(undefined);
  const [allChats, setAllChats] = useState(0);
  if (!isOpen && allChats !== 0) setAllChats(0);
  // The field's text, so the list can be told to make its first match the active row (below).
  // The search window's field may be ahead of it (FindWindow); `edit` counts the changes there.
  const [{ query, edit }, setAsked] = useState(UNASKED);
  const setQuery = (text: string, n = 0) => setAsked({ query: text, edit: n });
  // A closed palette forgets it: each open starts on an empty field.
  if (!isOpen && (query !== '' || edit !== 0)) setAsked(UNASKED);
  // What was typed while the search loaded (typedAhead.ts) stands before what the field got since.
  const [ahead, setAhead] = useState<{ text: string; keys: readonly string[] } | null>(null);
  if (!isOpen && ahead) setAhead(null);
  useLayoutEffect(() => takeTyped((text, keys) => { setAhead({ text, keys }); setAsked((since) => ({ ...since, query: text + since.query })); }), []);
  // The frame before the window holds words already: they come with the caret in a moment, so the rows for an empty field are not
  // drawn first. Should the field be emptied before that, they are drawn a moment later.
  const [looked, look] = useState(0);
  const coming = isOpen && !tools && query === '' && edit === 0 && !ahead && !!findHeld()?.text();
  useEffect(() => {
    if (!coming) return undefined;
    const id = requestAnimationFrame(() => look((n) => n + 1));
    return () => cancelAnimationFrame(id);
  }, [coming, looked]);
  // The list, read when a page's searchHide answers: which row was active then (below).
  const menuRef = useRef<HTMLDivElement>(null);
  // The row that was active when a page's searchHide answered (its key; top: it was the first row shown), until this
  // render has judged it; null: no answer since.
  const [wasActive, setWasActive] = useState<{ key: string | null; top: boolean } | null>(null);
  // Bumped to make a new list whose first row is the active one (the Menu key below).
  const [rebuilt, setRebuilt] = useState(0);
  // The rebuilt list that starts on its first row although the field is empty (the row arrowed to there was left out),
  // until the text changes or the palette closes: an empty field otherwise makes no row active.
  const [emptyFirst, setEmptyFirst] = useState<number | null>(null);
  if (emptyFirst !== null && (!isOpen || query !== '')) setEmptyFirst(null);
  const [deep, setDeep] = useState<readonly DeepEntry[]>([]);
  useEffect(() => {
    // Also while it is closed: it is mounted closed only to be ready (findWarm.ts). Asked for again at an opening if it did not come.
    if (deep.length > 0) return;
    let live = true;
    loadDeep().then(
      (d) => live && setDeep(d),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [isOpen, deep.length]);
  // What each page's view leaves out now, by page id (search/hide). Reported while the palette is open, from its open:
  // the empty field's Commands list no command a page's view would not open (Turn on two-step sign-in while it is on),
  // and typed results leave out such commands and places from the first letter. The readers may read (a page's own
  // identity, two-step or referral record, page 1 of the computer list), so an open reads too, each read at most once
  // per its freshness window (core/query.ts staleTime). The trade-off: for the time a reader takes to answer, a command
  // or place it will leave out shows, then goes (the active row stays by its key; see the lists below). The probes go
  // when the palette closes, and so does this.
  const [hides, setHides] = useState<Readonly<Record<string, SearchHide>>>({});
  // What each reader said last: an answer that says the same again draws nothing.
  const told = useRef(new Map<string, string>());
  const isNews = useCallback((from: string, answer: unknown): boolean => {
    const says = JSON.stringify(answer);
    if ((told.current.get(from) ?? 'null') === says) return false;
    told.current.set(from, says);
    return true;
  }, []);
  const onHide = useCallback((page: string, hide: SearchHide | null) => {
    if (!isNews(`hide:${page}`, hide)) return;
    // The list on screen is still the one from before this answer: React Aria marks its active row data-focused (the
    // focus is virtual, the caret stays in the field, so no focus event tells it).
    const rows = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    const row = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"][data-focused="true"]') ?? null;
    setWasActive((w) => w ?? { key: row?.dataset.key ?? null, top: row !== null && row === rows?.[0] });
    setHides((prev) => {
      if (hide === null) {
        if (!(page in prev)) return prev;
        const next = { ...prev };
        delete next[page];
        return next;
      }
      return { ...prev, [page]: hide };
    });
  }, [isNews]);

  // The named things each page's navCount reader holds now (a named Board), by page id. Read only while text is typed,
  // like the hides above; the reader is the left menu's own (stored Boards: no request). The reader answers a render
  // after the text, so its rows can arrive on a list that had none (a pasted name, one letter): the answer is judged
  // like a searchHide's (which row was active then), and with no row active the new list's first row becomes the
  // active one, so Enter opens it.
  const [navItems, setNavItems] = useState<Readonly<Record<string, readonly SearchFound[]>>>({});
  const onItems = useCallback((page: string, items: readonly SearchFound[] | null) => {
    if (!isNews(`items:${page}`, items)) return;
    const rows = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    const row = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"][data-focused="true"]') ?? null;
    setWasActive((w) => w ?? { key: row?.dataset.key ?? null, top: row !== null && row === rows?.[0] });
    setNavItems((prev) => {
      if (items === null) {
        if (!(page in prev)) return prev;
        const next = { ...prev };
        delete next[page];
        return next;
      }
      return { ...prev, [page]: items };
    });
  }, [isNews]);
  // What each page's searchFind reader finds for the typed words (an app of the computer shown), judged as the named
  // things are and kept beside them.
  const onFound = useCallback((page: string, found: readonly SearchFound[] | null) => onItems(FOUND + page, found), [onItems]);

  // Notes and emails come after the first rows and never push the first one away: only a list without any other hit starts on them.
  const onLate = useCallback((group: Group, found: readonly PageFound[] | null) => {
    if (!isNews(`late:${group}`, found?.length ? found : null)) return;
    const rows = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    const row = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"][data-focused="true"]') ?? null;
    setWasActive((w) => w ?? { key: row?.dataset.key ?? null, top: row !== null && row === rows?.[0] });
    setLate((prev) => ({ ...prev, [group]: found ?? [] }));
  }, [isNews]);

  // The shell's lists may change under the active row too: the row that reads more chats goes once they are there.
  // The same lists as at the last opening draw nothing again.
  const heldText = useRef<string | undefined>(undefined);
  const onHeld = useCallback((next: Held, text?: string) => {
    if (text !== undefined && text === heldText.current) return;
    heldText.current = text;
    const rows = menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]');
    const row = menuRef.current?.querySelector<HTMLElement>('[role="menuitem"][data-focused="true"]') ?? null;
    if (row) setWasActive((w) => w ?? { key: row.dataset.key ?? null, top: row === rows?.[0] });
    setHeld(next);
  }, []);

  // The entries of the pages this load serves, folded for the matcher once per page list and index, never per keystroke.
  const { pageEntries, commandEntries, prepared, deepPrepared } = useMemo(() => {
    const pageEntries: Entry[] = pages
      .filter((p) => tools || p.nav || p.id === 'market')
      .map((p) => {
        if (p.id === 'market') return { id: 'page:market', kind: 'page', label: t('nav.rent'), to: p.path, icon: 'host', keywords: n('rentSearch') };
        const pt = makeT(p.strings);
        const aliases = p.id === 'referrals' ? n('referralSearch') : p.id === 'account' ? n('accountSearch') : '';
        const key = Object.keys(JUMPS).find((k) => JUMPS[k] === p.id);
        const jump = key ? ['g', key] : undefined;
        const nav = p.nav ? pt(p.nav.label) : '';
        return { id: `page:${p.id}`, kind: 'page', label: pt(p.title), to: p.path, icon: p.nav?.icon ?? 'apps', keywords: `${p.id} ${nav} ${aliases}`, also: nav, jump };
      });
    const commandEntries: Entry[] = pages.flatMap((p) => {
      const pt = makeT(p.strings);
      // A command that points into a page this load hides is left out (never a Not Found jump).
      return (p.commands ?? []).filter((c) => servesPath(pages, c.to ?? p.path)).map((c) => ({
        id: `cmd:${p.id}:${c.id}`,
        kind: 'command' as const,
        label: pt(c.label),
        to: c.to ?? p.path,
        // An action into the page: its own icon or an outline, never the page's filled brand icon (that marks the page).
        icon: c.icon ?? 'arrow-right',
        keywords: [p.id, ...(c.keywords ?? [])].join(' '),
        cmd: { page: p.id, id: c.id },
      }));
    });
    // Both destinations stay searchable regardless of the current footer offer.
    const billing = pages.find((p) => p.id === 'billing');
    if (billing) commandEntries.push({ id: 'do:upgrade', kind: 'command', label: n('upgrade'), icon: 'arrow-up', to: billing.path + PLANS_TAIL, keywords: '' });
    if (billing && tools) commandEntries.push({ id: 'do:servers', kind: 'command', label: t('nav.servers'), icon: 'host', to: OWN_SERVERS, keywords: n('rentSearch') });
    // The deep index names pages by id: only pages this load serves, and only places they serve.
    const byId = new Map(pages.map((p) => [p.id, p]));
    const deepEntries: Entry[] = deep.flatMap((d, i) => {
      const p = byId.get(d.page);
      if (!p) return [];
      const to = `${p.path}${d.to}`;
      if (!servesPath(pages, to)) return [];
      const title = makeT(p.strings)(p.title);
      return [{ id: `deep:${i}`, kind: d.kind, label: d.label, to, icon: deepIcon(d), keywords: '', under: d.under, body: d.words, where: d.under ? `${title} · ${d.under}` : title, deep: { page: d.page, tail: d.to } }];
    });
    return { pageEntries, commandEntries, prepared: [...pageEntries, ...commandEntries].map(prepare), deepPrepared: deepEntries.map(prepare) };
  }, [pages, deep, n, t, tools]);
  // The computers the shell lists (the top bar's menu), found by name once text is typed: each opens that computer on
  // the Computers page. None while this load hides that page. A list the shell has not read adds no row and claims nothing.
  const switching = useSwitchHere();
  const { computers, computersRead, computersMore, computerId, setComputer, signOut, realms, realmId, setRealm, switchingTo } = useShellData();
  const computerEntries = useMemo(
    () =>
      computers.flatMap((c) => {
        const to = computerHref(computerSel(c));
        if (!c.name || !servesPath(pages, to)) return [];
        return [prepare<Entry>({ id: `computer:${c.id}`, kind: 'command', label: c.name, to, icon: 'hoody-virtual-server', keywords: '', where: t('top.computer') })];
      }),
    [computers, pages, t],
  );
  const thingEntries = useMemo(
    // None whose page this load hides. A computer's line is its city: found by both its names.
    () => held.things.filter((x) => servesPath(pages, x.to)).map((x) => prepare<Entry>({ id: x.id, kind: 'page', label: x.name, to: x.to, icon: 'apps', keywords: x.state?.word ?? '', under: foundByBoth(x.line ?? ''), thing: x } as Entry)),
    [held.things, pages],
  );
  const anyTyped = query.trim() !== '';
  const placeEntries = useMemo(
    // Thousands with hundreds of computers: made with the first letter, not with the window.
    () => (anyTyped ? held.places : []).filter((x) => servesPath(pages, x.to)).map((x) => ({ owner: searchWords(x.line ?? ''), place: searchWords(`${x.name} ${x.says ?? ''}`), entry: prepare<Entry>({ id: x.id, kind: 'page', label: `${x.line} ${x.name}`, to: x.to, icon: 'apps', keywords: x.says ?? '', thing: x } as Entry) })),
    [held, pages, anyTyped],
  );
  // The words for what a computer has, by name or as people say it.
  const placeWords = useMemo(() => new Set(searchWords([...(['terminal', 'desktop', 'files', 'programs', 'storage', 'connect', 'logs', 'settings'] as const).map((k) => Object.values(placeName(`find.on.${k}`)).join(' ')), SAYS['terminal'], SAYS['desktop'], SAYS['files']].join(' '))), []);
  const onWords = useMemo(() => new Set(searchWords(onWord())), []);
  // The realms the shell lists (the realm menu's), found by name once text is typed: each switches to that realm
  // through the shell's one switch. Not the realm shown now; All realms only while one realm is shown. None for a
  // session that cannot switch (a token session pinned to its realm has no setRealm) or while a switch is under way.
  const realmEntries = useMemo(
    () =>
      !setRealm || switchingTo !== undefined || realms.length === 0
        ? []
        : [...(realmId === 'all' ? [] : [{ id: 'all', name: t('top.realmAll') }]), ...realms.filter((r) => r.id !== realmId && r.id !== 'all')].flatMap((r) =>
            r.name.trim() ? [prepare<Entry>({ id: `${REALM}${r.id}`, kind: 'command', label: r.name, to: '', icon: 'realm', keywords: '', where: t('top.realm') })] : [],
          ),
    [realms, realmId, setRealm, switchingTo, t],
  );
  // A page's own named things (a named Board), found by name once text is typed: each opens at the route its page gave
  // (at or below that page's path, checked by the probe). None for a page this load does not serve. A page's finds
  // (searchFind) stand with them, each with its own mark and place.
  const itemEntries = useMemo(
    () =>
      pages.flatMap((p) => [
        ...(navItems[p.id] ?? []).flatMap((it) =>
          servesPath(pages, it.to)
            ? [prepare<Entry>({ id: `item:${p.id}:${it.id}`, kind: 'command', label: it.label, to: it.to, icon: p.nav?.icon ?? 'arrow-right', keywords: '', under: makeT(p.strings)(p.title), where: makeT(p.strings)(p.title) })]
            : [],
        ),
        ...(navItems[FOUND + p.id] ?? []).flatMap((it) =>
          servesPath(pages, it.to) ? [prepare<Entry>({ id: `${FOUND}${p.id}:${it.id}`, kind: 'command', label: it.label, to: it.to, icon: it.icon ?? p.nav?.icon ?? 'arrow-right', keywords: it.words ?? '', where: it.where })] : [],
        ),
      ]),
    [pages, navItems],
  );
  // The current page's own commands (usePageShortcuts rows meant for the palette: not moving around),
  // first: they act on what is on screen. One item per row, shown with its first way to press it.
  const pageKeys = usePageShortcutGroups().flatMap((g) => g.rows.filter((r) => r.palette));
  // Get a computer, as the top bar's computer menu offers it: only while this load serves the Computers page; not beside the
  // Computers page's own "Get a computer" key (This page). A session that cannot make one (a token session never has the account
  // capability) is told so in the row, which leads to Account. Sign out only where the shell has a sign-out (the account menu's rule).
  const mayGet = useCan('account');
  const getLabel = t('top.getComputer');
  const getTo = mayGet ? GET_COMPUTER_TO : '/account';
  const getEntry: Entry | null =
    servesPath(pages, GET_COMPUTER_TO) && servesPath(pages, getTo) && !pageKeys.some((r) => r.label === getLabel)
      ? { id: GET_COMPUTER, kind: 'command', label: getLabel, to: getTo, icon: 'plus', keywords: 'new create add rent buy', ...(mayGet ? {} : { where: t('top.getComputerKey') }) }
      : null;
  const signOutEntry: Entry | null = signOut ? { id: SIGN_OUT, kind: 'command', label: t('account.signOut'), to: '', icon: 'logout', keywords: 'logout leave' } : null;
  const resetEntry: Entry | null = themed ? { id: RESET_THEME, kind: 'command', label: t('palette.resetTheme'), to: '', icon: 'reload', keywords: 'default full hub theme reset' } : null;
  // No file to offer (an older Hoody, or this Hub is that file): no row.
  const file = hubFileUrl();
  const buildEntries: Entry[] = [
    ...(file ? [{ id: HUB_FILE, kind: 'command', label: a('file'), to: '', icon: 'download', keywords: 'download hub html one single file offline save' } satisfies Entry] : []),
    { id: SDK, kind: 'command', label: t('social.github'), to: '', icon: 'extension', keywords: 'sdk github repository repo source code library npm' },
  ];
  // The styles and light, dark, system, as the account menu has them: found by name and by the words for it, but not the ones drawn now.
  const prefs = useShellPrefs();
  const modeRows = useMemo(
    () => (['light', 'dark', 'system'] as const).map((mode) => prepare<Entry>({ id: MODE + mode, kind: 'command', label: t(`theme.${mode}`), to: '', icon: mode === 'light' ? 'sun' : mode === 'dark' ? 'moon' : 'devices', ...(mode === 'system' ? { keywords: '', body: n('systemSearch') } : { keywords: n(mode === 'dark' ? 'darkSearch' : 'lightSearch') }), where: t('account.appearance') })),
    [t, n],
  );
  const lookEntries = useMemo(
    () => (OFFERED.length > 1 ? OFFERED : []).filter((look) => look !== prefs.look).map((look) => prepare<Entry>({ id: LOOK + look, kind: 'command', label: n('styleNamed', { name: t(`look.${look}`) }), to: '', icon: 'sliders', keywords: n('styleSearch') })),
    [prefs.look, t, n],
  );
  // Read at each open (the palette renders again when it opens): a passcode set since the last open shows.
  const lockable = isOpen && lockSettings() !== null;
  const typed = query.trim();
  const typedWords = searchWords(typed);
  // Where one of them has every word as typed ("dark mode"), also the one drawn now, no other is offered for a single word of
  // it or for a slip ("night" is one letter from "light").
  const hasWords = (e: Prepared<Entry>) => searchWords(typed).every((w) => [...e.labelWords, ...e.keyWords, ...e.bodyWords].some((x) => x.startsWith(w)));
  const modeNamed = typed !== '' && modeRows.some(hasWords);
  const modeEntries = modeRows.filter((e) => e.item.id !== MODE + prefs.choice && (!modeNamed || hasWords(e)));
  const phone = useMedia('(width < 768px)');
  // The last row hands the words to the AI panel, as a draft: nothing is sent until the person sends it. With no match it is
  // the only row, so Enter leads on.
  const hereName = computers.find((c) => c.id === computerId)?.name ?? '';
  // A question that names one computer goes to that one, not to the one in use.
  // A link or an id shows the thing itself (bar/find/pasted.ts).
  const meant = useMemo(() => whatHere(typed), [typed]);
  const readsAddresses = !tools && isOpen && meant.kind === 'host' && meant.sure;
  const pasted = useMemo(() => (tools || typed === '' ? null : pastedOf(meant, {
    computers, realms, realmId, things: held === NOTHING ? undefined : held.things, addresses, holders, loading: computersRead === 'loading' || switchingTo !== undefined, unread: computersRead === 'unknown', more: !!computersMore, mayAll: !!setRealm,
    serves: (to) => servesPath(pages, to),
  }, b)), [tools, typed, meant, computers, realms, realmId, held, addresses, holders, computersRead, switchingTo, computersMore, setRealm, pages, b]);
  const readsHolders = isOpen && !!pasted && !pasted.found.length && asksHolders(meant);
  // Nothing else is looked up with a link or an id, and it is no question: it stays in this field.
  const shut = !!pasted?.only;
  const askedOf = setComputer && typed !== '' ? namedIn(typed, computers.filter((c) => c.lifecycle !== 'gone')) ?? (meant.kind === 'program' ? computersMeant(meant, computers)[0] : undefined) : undefined;
  const askEntry: Entry[] = !tools && typed !== '' && !shut && askOn() ? [{ id: ASK, kind: 'command', label: b('field.ask', { words: typed, name: askedOf?.name || hereName || b('find.agent') }), to: '', icon: 'sparkle', keywords: '' }] : [];
  // The page has matched these to the words already.
  const lateEntries: Entry[] = tools || typed === '' ? [] : (['notes', 'mail'] as const).filter((g) => inScope(scope, g)).flatMap((g) => (late[g] ?? []).map((x) => lateEntry(g, x)));
  const ranked: Entry[] =
    typed === '' || shut
      ? []
      : [...withLooks([...search(
          [
            // This page's keys act on what is on screen: first among equal matches.
            ...pageKeys.map((r) => prepare<Entry>({ id: `key:${r.id}`, kind: 'command', label: r.label, to: '', icon: 'command', keywords: '', jump: r.alts[0] })),
            ...(lockable ? [prepare<Entry>({ id: LOCK_NOW, kind: 'command', label: t('lock.now'), to: '', icon: 'lock', keywords: 'passcode' })] : []),
            ...(getEntry ? [prepare(getEntry)] : []),
            ...(signOutEntry ? [prepare(signOutEntry)] : []),
            ...(resetEntry ? [prepare(resetEntry)] : []),
            ...buildEntries.map((e) => prepare(e)),
            ...prepared.filter((p) => !(p.item.cmd && hides[p.item.cmd.page]?.commands?.includes(p.item.cmd.id))),
            ...(tools ? computerEntries : thingEntries),
            ...(tools ? [] : placeEntries.filter((p) => saysPlace(typedWords, p.owner, p.place)).map((p) => p.entry)),
            ...realmEntries,
            ...itemEntries,
            // Before the limit, so a place the page does not draw takes no row a drawn one would get.
            ...(typed.length < DEEP_FROM ? [] : deepPrepared.filter((p) => !(p.item.deep && hidesTail(hides[p.item.deep.page], p.item.deep.tail)))),
            // Last among equal matches. A preview keeps the look until it ends.
            ...(themePreviewLive() ? [] : modeEntries),
          ] satisfies Prepared<Entry>[],
          typed,
          tools ? RESULTS : 4 * RESULTS,
        ).filter((e) => inScope(scope, groupOf(e))), ...lateEntries],
        // A look is found by all the words typed, never by one of them ("dark theme" means Dark).
        themePreviewLive() ? [] : search(lookEntries.filter((e) => score(e, typed) > 0), typed).filter((e) => inScope(scope, groupOf(e))), typed, n('styleSearch'), (e) => e.id.startsWith(MODE)), ...askEntry];
  // A page or a thing with that name comes before a setting of the same name.
  const says = tools || !ranked[0]?.deep ? [] : searchWords(typed);
  const named = says.length > 0 ? ranked.find((e) => (e.thing || e.kind === 'page') && says.every((w) => searchWords(e.label).some((x) => x.startsWith(w)))) : undefined;
  // "files on borealis": that computer's files, or its own page while it has none (it is off). Where no such computer is listed, the
  // list of computers comes first: Files, Terminal and their like open the computer in use, which is not the one that was named.
  const hasStart = (list: readonly string[], w: string) => list.some((x) => x.startsWith(w));
  const pageOfAll = prepared.filter((p) => p.item.id === 'page:computers');
  const askedFor = tools || typed === '' || pasted || !(scope === 'all' || scope === 'computers') ? undefined : askedComputer(typed, computers, {
    on: onWords,
    places: placeWords,
    thing: (w) => search(pageOfAll, w).length > 0 || thingEntries.some((p) => hasStart(p.labelWords, w)),
    called: (name) => thingEntries.some((p) => p.label.startsWith(name)),
    any: (w) => [...prepared, ...realmEntries, ...itemEntries, ...deepPrepared].some((p) => [p.labelWords, p.keyWords, p.everydayWords, p.abroadWords, p.underWords, p.bodyWords].some((l) => hasStart(l, w))),
    together: (list) => [...prepared, ...itemEntries, ...deepPrepared].some((p) => score(p, list.join(' ')) > 0),
  });
  const ownRows = (list: readonly { id: string }[]) => thingEntries.map((p) => p.item).filter((e) => list.some((c) => e.id === `computer:${c.id}`));
  const missing = askedFor?.missing;
  const rest = missing === undefined ? ranked : ranked.filter((e) => !e.thing?.computer);
  // Where the words name no listed computer: the list of computers, and right below it what the words find otherwise ("terminal on
  // startup" may be no name at all).
  const front: Entry[] = !askedFor ? [] : missing !== undefined
    ? [...pageOfAll.map((p) => p.item), ...rest.filter((e) => e.id !== ASK && e.id !== 'page:computers').slice(0, 1), ...ownRows(askedFor.close), ...realmEntries.map((p) => p.item).filter((e) => e.id === `${REALM}all`)]
        .filter((e, i, all) => all.findIndex((x) => x.id === e.id) === i)
    : askedFor.named.length === 0 ? []
    : [...ranked.filter((e) => e.thing?.computer && e.id !== `computer:${e.thing.computer}` && askedFor.named.some((c) => c.id === e.thing!.computer)), ...ownRows(askedFor.named)];
  const results: Entry[] = front.length > 0 ? [...front, ...rest.filter((e) => !front.some((f) => f.id === e.id))] : named ? [named, ...ranked.filter((e) => e !== named)] : ranked;
  // The computers are on their way, from the server or from the shell into these rows, and so far only the agent answers to the words.
  // One that is being deleted never gets a row, and none does where this load has no Computers page: nothing to wait for then.
  const reading = typed !== '' && !pasted && (results[0]?.id ?? ASK) === ASK
    && (computersRead === 'loading' || switchingTo !== undefined || held === NOTHING
      || (computerEntries.length > 0 && computers.some((c) => c.name && c.lifecycle !== 'gone') && !held.things.some((x) => x.computer)));
  // A project may be called "Notes" or "Billing": what the search finds for the word itself stays the one Enter opens.
  const pastedBelow = !!pasted?.named && results.some((e) => e.id !== ASK);
  // Only a list that has been read can tell that a computer is not in it.
  const shownRealm = realmId === 'all' ? '' : realms.find((r) => r.id === realmId)?.name ?? '';
  const notListed = missing === undefined || computersRead || front.length === 0 ? '' : shownRealm ? b('find.noComputerIn', { name: missing, realm: shownRealm }) : b('find.noComputer', { name: missing });
  // The empty field's Commands: the pages' commands their searchHide does not name now.
  const shownCommands = commandEntries.filter((e) => !(e.cmd && hides[e.cmd.page]?.commands?.includes(e.cmd.id)));
  const here = pages.find((p) => p.path === pathname)?.id;
  // A page's searchHide (or its named things) answering rebuilds the results. The active row keeps its place by its key when it is still
  // listed: a row the person arrowed to stays the one Enter acts on. A new list, its first row active, only when that
  // row is gone (React Aria would leave no row active), or when the active row was the first one and another is first
  // now (the best match stays the one Enter acts on, as when the text changes). The empty field has no best match and
  // makes no row active: its list is rebuilt only when the row the person arrowed to is gone (left out now), and that
  // new list starts on its first row, as a typed one does (the field would otherwise still name the gone row).
  const judge = () => {
    if (wasActive === null) return;
    setWasActive(null);
    const first = pasted && !pastedBelow ? (pasted.found[0] ?? pasted.ways[0])?.id : results[0]?.id;
    // The search window has rows that are no result ("More in Pages"), and does not draw every result.
    const drawnNow = (key: string) => (tools ? results.some((e) => e.id === key) : sectionsOf().some((x) => x.rows.some((r) => r.id === key)));
    const kept =
      typed === ''
        ? wasActive.key === null || !wasActive.key.startsWith('cmd:') || shownCommands.some((e) => e.id === wasActive.key)
        : wasActive.key !== null && (wasActive.top ? first === wasActive.key : drawnNow(wasActive.key));
    if (!kept) {
      setRebuilt((n) => n + 1);
      if (typed === '') setEmptyFirst(rebuilt + 1);
    }
  };
  // The entry a row's key names, looked up when a row is run (never built per render: the deep index is long). The
  // last source naming a key wins, as a map built from them in this order would have it.
  const entryOf = (k: string): Entry | undefined => {
    const sources = [pageEntries, commandEntries, deepPrepared.map((p) => p.item), computerEntries.map((p) => p.item), itemEntries.map((p) => p.item), thingEntries.map((p) => p.item), placeEntries.map((p) => p.entry.item), lateEntries, getEntry ? [getEntry] : []].flat();
    for (let i = sources.length - 1; i >= 0; i--) if (sources[i]!.id === k) return sources[i];
    return undefined;
  };

  const run = (k: string) => {
    if (k === MORE_CHATS) {
      if (!held.more?.reading) setAllChats((asked) => asked + 1);
      return;
    }
    if (k.startsWith(MORE)) {
      setScope(k.slice(MORE.length) as Scope);
      return;
    }
    if (k === PASTE_ALL) {
      // The window stays: the same text is looked for in the longer list.
      switching(() => setRealm?.('all'));
      return;
    }
    if (k === PASTE_OPEN || k === PASTE_COPY) {
      onOpenChange(false);
      if (k === PASTE_OPEN) { if (pasted?.open) openOutside(pasted.open); }
      else if (pasted?.copy) void copyText(pasted.copy).then((ok) => { showToast({ id: 'find-copied', tone: ok ? 'ok' : 'warn', title: b(ok ? 'find.p.copied' : 'find.p.notCopied') }); });
      return;
    }
    if (places.has(k)) {
      onOpenChange(false);
      go(toChat(places.get(k)!));
      return;
    }
    // What waits and has no address waits in the AI panel.
    if (k.startsWith('wait:')) {
      onOpenChange(false);
      requestAnimationFrame(() => { openAskDock(); focusAskDock(); });
      return;
    }
    if (k === ASK) {
      onOpenChange(false);
      if (askedOf && askedOf.id !== computerId) switching(() => setComputer?.(askedOf.id));
      // After the search has closed, so the panel's field can take the focus.
      requestAnimationFrame(() => { openAskDock(askedOf ? { text: typed, computer: askedOf.id } : typed); focusAskDock(); });
      return;
    }
    if (k === LOCK_NOW) {
      onOpenChange(false);
      lockNow();
      return;
    }
    if (k.startsWith(LOOK) || k.startsWith(MODE)) {
      onOpenChange(false);
      if (k.startsWith(LOOK)) prefs.setLook(k.slice(LOOK.length) as LookName);
      else prefs.setTheme(k.slice(MODE.length) as 'light' | 'dark' | 'system');
      return;
    }
    if (k === RESET_THEME) {
      onOpenChange(false);
      // The Reset link's way (shellBoundary.tsx): a drawing preview ends as 'reset', then this page loads
      // again as a reset load (`?hub-theme=default`, nothing stored).
      endThemePreview('reset');
      window.location.assign(resetHref());
      return;
    }
    if (k === HUB_FILE || k === SDK) {
      onOpenChange(false);
      if (k === SDK) openOutside(HUB_REPO);
      else if (file) saveHubFile(file);
      return;
    }
    if (k === SIGN_OUT) {
      onOpenChange(false);
      // After the palette has closed, so the sign-out's own question can open.
      requestAnimationFrame(() => signOut?.());
      return;
    }
    if (k.startsWith(REALM)) {
      onOpenChange(false);
      // After the palette has closed, so the switch's own line (and its check) is what the person sees.
      requestAnimationFrame(() => switching(() => setRealm?.(k.slice(REALM.length))));
      return;
    }
    if (k.startsWith('key:')) {
      onOpenChange(false);
      // After the palette has closed, so the page's own overlay can open.
      requestAnimationFrame(() => runPageShortcut(k.slice(4)));
      return;
    }
    const e = entryOf(k);
    if (!e) return;
    if (!tools) onOpenChange(false);
    // A command to another section of the page already open leaves the scroll alone: the router's reset or restore
    // would undo the landing the page makes on that section itself (the AI page's "See what AI cost").
    const [path = '', query = ''] = e.to.split('#')[0]!.split('?');
    go(toChat(e.to), { keepScroll: path === pathname && new URLSearchParams(query).has('section') });
  };

  // The new window's rows. Built only while it is open.
  const places = new Map<string, string>();
  const rowOf = (e: Entry): FindRow => {
    if (e.thing) return e.thing;
    const page = e.id.startsWith('page:') ? e.id.slice(5) : '';
    // A setting of one AI program keeps that program's logo (deepIcon), any other place has the sign of its page.
    const logo = e.deep && e.kind === 'setting' && e.icon !== DEEP_ICON.setting;
    const sign = logo ? undefined : pageSign[page || (e.deep && e.kind !== 'faq' ? e.deep.page : '')];
    const ways = page ? commandEntries.filter((c) => c.cmd?.page === page && c.to !== e.to && !hides[page]?.commands?.includes(c.cmd.id)).slice(0, 6).map((c) => ({ label: c.label, to: c.to })) : [];
    return { id: e.id, name: e.label, mark: sign ? { kind: 'sign', sign } : e.id === ASK ? { kind: 'sign', sign: 'chat' } : { kind: 'icon', icon: e.icon },
      ...(e.where ? { line: e.where } : {}), ...(e.jump ? { keys: e.jump } : {}), ...(ways.length ? { ways } : {}), ...(e.id === ASK ? { text: b('find.askWhat') } : {}) };
  };
  const placed = (row: FindRow, id: string, to: string): FindRow => { places.set(id, to); return { ...row, id }; };
  const sectionsOf = (): FindSection[] => {
    const title = (g: Group) => b(`find.g.${g}`);
    if (typed !== '') {
      const own: FindSection[] = [];
      if (pasted) for (const [id, to] of pasted.to) places.set(id, to);
      if (pasted && !pastedBelow) {
        const [first, ...more] = pasted.found;
        if (first) own.push({ id: 'pasted', title: pasted.title, look: 'best', rows: [first] });
        // What is said of a link that leads nowhere stands above the one way on.
        if (pasted.ways.length) own.push({ id: 'pastedWays', title: first ? b('find.inside') : pasted.title, told: !first, rows: pasted.ways });
        if (more.length) own.push({ id: 'pastedMore', title: b('find.close'), rows: more });
        if (shut) return own;
      }
      const has = new Set(pasted?.found.map((r) => r.id.replace(/^paste:/, '')));
      const [best, ...others] = results.filter((e, i) => e.id !== ASK && ((pastedBelow && i === 0) || !has.has(e.id)));
      const out: FindSection[] = own.length ? [...own, ...(best ? [{ id: 'best', title: b('find.best'), rows: [rowOf(best)] }] : [])] : best ? [{ id: 'best', title: notListed || b('find.best'), told: notListed !== '', look: 'best', rows: [rowOf(best)] }] : [];
      const below = pastedBelow ? pasted!.found.filter((r) => r.id !== 'paste:' + best?.id) : [];
      if (below.length) out.push({ id: 'pasted', title: b('find.close'), rows: below });
      // A sentence names no kind of thing: its next two hits stand right below the best one, whatever they are.
      // A word for the looks (theme, style) asks for them: all of them stand there, not three and a "more".
      const close = asksForLooks(typed, n('styleSearch')) ? others.filter((e) => e.id.startsWith(MODE) || e.id.startsWith(LOOK))
        // In their own order, not by kind: the second row is one arrow key away.
        : missing !== undefined && front.length > 0 ? others.slice(0, front.length - 1)
        : isSentence(typed) ? others.slice(0, 2) : [];
      if (close.length) out.push({ id: 'close', title: b('find.close'), rows: close.map(rowOf) });
      const rest = others.filter((e) => !close.includes(e));
      for (const g of GROUPS) {
        const rows = rest.filter((e) => groupOf(e) === g);
        const few = scope === 'all' ? FEW[g] : RESULTS;
        if (rows.length) out.push({ id: g, title: title(g), rows: [...rows.slice(0, few).map(rowOf),
          ...(rows.length > few && scope === 'all' ? [{ id: MORE + (inScope(g as Scope, g) && g !== 'settings' && g !== 'actions' ? g : 'pages'), name: b('find.more', { kind: title(g) }), mark: { kind: 'icon', icon: 'chevron-down' } } satisfies FindRow] : [])] });
      }
      // Not for a computer that is not listed: the agent on the one in use is not the one that was named.
      if (askEntry[0] && !(best && missing !== undefined)) out.push({ id: 'ask', title: b(best ? 'find.agent' : 'find.noMatch'), look: 'last', rows: [rowOf(askEntry[0])] });
      // The shell reads the chats of a few computers by itself. Where more run, the search says so, and reads the others when asked.
      const more = inScope(scope, 'bots') ? held.more : undefined;
      if (more) out.push({ id: 'more', title: b(best ? 'find.g.bots' : 'find.noMatch'), look: 'quiet', rows: [{ id: MORE_CHATS, name: b(more.reading ? 'find.moreChatsReading' : 'find.moreChats', { count: more.left }), mark: { kind: 'sign', sign: 'chat' } }] });
      return out;
    }
    if (scope === 'pages') {
      const keys: FindRow[] = pageKeys.map((r) => ({ id: `key:${r.id}`, name: r.label, mark: { kind: 'icon', icon: 'command' }, ...(r.alts[0] ? { keys: r.alts[0] } : {}) }));
      const own = shownCommands.filter((e) => here && e.cmd?.page === here);
      const others = [...shownCommands.filter((e) => !here || e.cmd?.page !== here), ...(getEntry ? [getEntry] : []), ...buildEntries, ...(signOutEntry ? [signOutEntry] : [])];
      const lock: FindRow[] = lockable ? [{ id: LOCK_NOW, name: t('lock.now'), mark: { kind: 'icon', icon: 'lock' } }] : [];
      return [
        { id: 'here', title: t('palette.page'), rows: [...keys, ...own.map(rowOf)] },
        { id: 'pages', title: t('palette.pages'), rows: pageEntries.map(rowOf) },
        { id: 'actions', title: t('palette.commands'), rows: [...lock, ...others.map(rowOf)] },
      ].filter((x) => x.rows.length > 0);
    }
    if (scope !== 'all') {
      const rows = scope === 'notes' || scope === 'mail' ? (late[scope] ?? []).map((x) => rowOf(lateEntry(scope, x))) : held.things.filter((x) => x.group === scope);
      if (scope === 'notes' || scope === 'mail') for (const x of late[scope] ?? []) places.set(`${scope}:${x.id}`, x.to);
      return rows.length ? [{ id: scope, title: b(scope === 'bots' || scope === 'computers' ? `find.g.${scope}` : 'find.lastUsed'), rows }] : [];
    }
    // Nothing typed: where one was, what waits, three starts. A place without a name the Hub knows now is its page.
    const now = placeOf(pathname, search_);
    const last: FindRow[] = [];
    const named = new Set<string>();
    for (const to of held.visits) {
      if (to === now || last.length === 4) continue;
      const [path = '', q = ''] = to.split('?');
      const thing = held.things.find((x) => x.group !== 'files' && sameThing(x.to, to));
      const folder = path === '/files' ? new URLSearchParams(q).get('path') : null;
      const page = pageEntries.filter((p) => path === p.to || path.startsWith(p.to + '/')).sort((x, y) => y.to.length - x.to.length)[0];
      if (!thing && (!page || !servesPath(pages, to))) continue;
      const base = thing ?? rowOf(page!);
      const row: FindRow = folder && folder !== '/' ? { ...base, name: folder.slice(folder.lastIndexOf('/') + 1), line: folder } : base;
      const key = `${row.name}\n${row.line ?? ''}`;
      if (named.has(key) || (!thing && page!.to === pathname)) continue;
      named.add(key);
      last.push(placed(row, `last:${to}`, to));
    }
    const waits = held.waiting.slice(0, 3).map((w): FindRow => {
      const thing = w.to ? held.things.find((x) => x.to === w.to) : undefined;
      if (w.to) places.set(w.id, w.to);
      return { ...(thing ?? { name: w.name, mark: w.mark }), id: w.id, line: w.note, act: w.act };
    });
    const bots = pages.find((p) => p.id === 'bots'), files = pages.find((p) => p.id === 'files'), notes = pages.find((p) => p.id === 'notes');
    const start = (id: string, name: string, line: string, sign: 'bot' | 'computer' | 'folder' | 'book' | 'web' | 'mail' | 'plans', to: string): FindRow => { places.set(id, to); return { id, name, line, mark: { kind: 'sign', sign } }; };
    const claims = needsServer === 'claim' && servesPath(pages, PLANS_PATH) && !isFramed(); // Plans does not load in a frame
    const starts: FindRow[] = claims ? [
      start('start:claim', offers('availability.claim'), offers('availability.plansNext'), 'plans', `${PLANS_PATH}?setup=1${realmId === 'all' ? '' : '&open_realm=all'}`),
    ] : [
      ...(askOn() ? [{ id: ASK, name: b('find.start.ask'), line: hereName ? b('find.start.askOn', { name: hereName }) : b('find.start.askAny'), mark: { kind: 'sign', sign: 'chat' } } satisfies FindRow] : []),
      ...(bots ? [start('start:bot', b('find.start.bot'), b('find.start.botWhat'), 'bot', bots.path + NEW_BOT_TAIL)] : []),
      ...(mayGet && servesPath(pages, GET_COMPUTER_TO) ? [start('start:computer', getLabel, b('find.start.computerWhat'), 'computer', GET_COMPUTER_TO)] : []),
      ...(files ? [start('start:files', b('way.files'), b('find.start.filesWhat'), 'folder', files.path)] : []),
      ...(notes ? [start('start:note', b('find.start.note'), b('find.start.noteWhat'), 'book', notes.path)] : []),
    ].slice(0, 3);
    const first: FindSection = { id: 'last', title: b('find.last'), rows: last };
    const second: FindSection = { id: 'waits', title: b('work.waiting'), rows: waits, ...(held.waiting.length > 3 ? { count: held.waiting.length } : {}) };
    const third: FindSection = { id: 'starts', title: b(needsServer && !claims ? 'find.start.needsServer' : 'find.starts'), ...(claims ? {} : { look: 'tiles' as const }), rows: starts }; // the claim as a line: a tile cuts its words
    const free: FindRow[] = !needsServer ? [] : [
      ...(bots ? [start('free:ready', b('find.free.ready'), b('find.free.readyWhat'), 'bot', bots.path + '/ready')] : []),
      ...(servesPath(pages, '/domains/new') ? [start('free:domain', b('find.free.domain'), b('find.free.domainWhat'), 'web', '/domains/new')] : []),
      ...(servesPath(pages, '/mail') ? [start('free:mail', b('find.free.mail'), b('find.free.mailWhat'), 'mail', '/mail')] : []),
    ];
    const works: FindSection = { id: 'free', title: b('find.free'), look: 'tiles', rows: free };
    // Under a thumb the starts come first: the phone's bar has no AI button.
    const begin = claims ? [third, works] : [works, third];
    return (phone ? [...begin, second, first] : [first, second, ...begin]).filter((x) => x.rows.length > 0);
  };
  judge();

  // The contents are a function the overlay calls only while it is drawn: the palette stays mounted while closed (its
  // index stays warm) and renders again on every page change, so a closed palette must not build its hundred rows. Built
  // once per render: the overlay calls the function again on its own redraws (its entering animation), and the same
  // element lets React skip the list there, as plain children would.
  const browse = tools && typed === '';
  let contents: ReactElement | undefined;
  const drawn = () =>
    (contents ??= !tools ? (
      <Modal className={frame.window}>
        <Dialog className={s.finder} data-hub-find-window="" aria-label={t('palette.label')}>
          <FindWindow query={query} onQuery={setQuery} scope={scope} onScope={setScope} sections={coming ? [] : sectionsOf()} menuRef={menuRef}
            ahead={ahead} edit={edit} listKey={`${held === NOTHING ? '' : scope}\n${query}\n${edit}\n${rebuilt}`} onRun={run} onClose={() => onOpenChange(false)} reading={reading}
            none={shut && pasted ? pasted.title : typed === '' ? b(`find.none.${scope === 'all' ? 'pages' : scope}`) : b('find.noMatch')}>
            {/* These draw nothing: they read while the window is open. One that fails adds no rows; pages and settings are still found. */}
            <ReaderBox><HeldProbe onHeld={onHeld}allChats={allChats} /></ReaderBox>
            <ReaderBox><ServerProbe onNeeds={setNeedsServer} /></ReaderBox>
            {!shut && <ReaderBox><PageProbes query={typed} scope={scope} onFound={onLate} /></ReaderBox>}
            {readsAddresses && <ReaderBox><AddressProbe onAddresses={setAddresses} /></ReaderBox>}
            {readsHolders && <ReaderBox><HoldersProbe onHolders={setHolders} /></ReaderBox>}
            <SearchHideProbes pages={pages} onHide={onHide} />
            {typed !== '' && !shut && <NavItemsProbes pages={pages} onItems={onItems} />}
            {typed !== '' && !shut && <SearchFindProbes pages={pages} query={typed} onFound={onFound} />}
          </FindWindow>
        </Dialog>
      </Modal>
    ) : (
      <Modal className={cx(s.modal, tools && s.tools)}>
        <Dialog className={s.dialog} aria-label={t(tools ? 'nav.tools' : 'palette.label')}>
          {tools && <div className={s.toolsHead}>
            <strong><PixelSign name="hub" />{t('nav.tools')}</strong>
            <IconButton icon="x" label={t('palette.close')} onPress={() => onOpenChange(false)} />
          </div>}
          {/* Draw nothing: they read, while the palette is open, what each page's view leaves out now. */}
          <SearchHideProbes pages={pages} onHide={onHide} />
          {typed !== '' && <NavItemsProbes pages={pages} onItems={onItems} />}
          {typed !== '' && <SearchFindProbes pages={pages} query={typed} onFound={onFound} />}
          {/* No filter here: the list below is already the search's, in its order. */}
          <Autocomplete inputValue={query} onInputChange={setQuery}>
            {/* Escape in a field with text is the search field's own clear; the palette closes on that same press
                (otherwise it would take two presses). An empty field's Escape closes it through the overlay, as before. */}
            {/* The palette exists to be typed into: focus its field on open. */}
            {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
            <SearchField className={s.field} aria-label={t('palette.label')} autoFocus onClear={() => onOpenChange(false)}>
              <Icon name="search" tone="faint" />
              <Input className={s.input} placeholder={tools || !askOn() ? t('palette.placeholder') : b('field.search')} />
            </SearchField>
            {/* Phones get the palette full screen with no scrim or Esc to leave by: a Close button. */}
            {!tools && <span className={s.close}>
              <IconButton icon="x" label={t('palette.close')} onPress={() => onOpenChange(false)} />
            </span>}
            {/* Whenever the field holds text, its first match is the active row, so Enter acts on it. React Aria makes the
                first match active only when typing forward changes the list; a letter that leaves the list as it was, a
                Backspace or a paste leaves no row active and Enter does nothing. A new list per text, focusing its first row,
                covers every way the text changes. A page's searchHide answering
                keeps the active row by its key, or makes a new list when it must (above). */}
            {!browse && <LongMenu
              ref={menuRef}
              key={`${query}\n${rebuilt}`}
              // eslint-disable-next-line jsx-a11y/no-autofocus -- the active row is virtual: the caret stays in the field
              autoFocus={query === '' && emptyFirst !== rebuilt ? undefined : 'first'}
              className={s.menu}
              renderEmptyState={() => (
                <div className={s.empty}>
                  <Icon name="search" size="lg" tone="muted" />
                  <Text className={s.itemLabel}>{t('palette.empty')}</Text>{' '}
                  <RowNote>{t('palette.emptyHint')}</RowNote>
                </div>
              )}
              onAction={(key) => run(String(key))}
            >
              {typed !== '' && results.length > 0 && (
                <MenuSection className={s.section}>
                  <Header className={cx(groupLook.head, menus.menuHead, s.head)}>{t('palette.results')}</Header>
                  {results.map((e) => (
                    // A question is read, not run: its words are lighter than a page's or an action's.
                    <MenuRow key={e.id} id={e.id} textValue={e.label} className={cx(s.item, e.kind === 'faq' && s.question)}>
                      <EntryMark entry={e} />
                      {e.where ? (
                        <span className={s.itemText}>
                          <span className={s.itemLabel}>{e.label}</span>
                          <span className={s.where}>{e.where}</span>
                        </span>
                      ) : (
                        <span className={s.itemLabel}>{e.label}</span>
                      )}
                      {e.jump && (
                        <span className={s.keys} aria-hidden="true">
                          {e.jump.map((k) => (
                            <Kbd key={k}>{k}</Kbd>
                          ))}
                        </span>
                      )}
                    </MenuRow>
                  ))}
                </MenuSection>
              )}
            </LongMenu>}
          </Autocomplete>
          {browse ? <AllTools pages={pages} commands={shownCommands} hides={hides} /> : <div className={s.guide} aria-hidden="true">
            <RowNote><Kbd>{t('keyname.ArrowDown')}</Kbd><Kbd>{t('keyname.ArrowUp')}</Kbd>{t('keys.move')}</RowNote>
            <RowNote><Kbd>{t('keyname.Enter')}</Kbd>{t('keys.open')}</RowNote>
            <RowNote><Kbd>{t('keyname.Escape')}</Kbd>{t('palette.close')}</RowNote>
          </div>}
        </Dialog>
      </Modal>
    ));

  return (
    <>
      {/* Drawn closed to be ready: the lists are taken over once, so the first opening draws its rows once and not twice. */}
      {!isOpen && !tools && held === NOTHING && <ReaderBox><HeldProbe onHeld={onHeld} /></ReaderBox>}
      <ModalOverlay ref={viewport} isOpen={isOpen} onOpenChange={onOpenChange} isDismissable className={tools ? s.overlay : frame.overlay}>
        {drawn}
      </ModalOverlay>
    </>
  );
}
