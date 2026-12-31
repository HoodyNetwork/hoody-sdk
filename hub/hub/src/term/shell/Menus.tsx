// The shell's menus, drawn at the shell root over the page when open (menus-store.ts): the realm and computer
// switchers and the account menu with the web's rows and rules (shell/Switchers.tsx), and the page list of a narrow
// terminal (the web's phone drawer). Rows are picked with the arrows and Enter, or a click; Esc closes.
// Left out here (web has them): the theme and performance rows of the account menu (a terminal has neither). Rename
// realms ends the realm list, as on the web.
import { useEffect, useState } from 'react';
import { useCan } from '@core';
import { lockNow, lockSettings } from '@core/shell';
import { useRealmCap } from '@core/realms';
import type { PageManifest } from '@kit/page';
import { PX_GLYPHS } from '@kit/icons.glyphs';
import { HUB_LOCALE, localeName } from '@kit/locales';
import { openOnWeb, openOutside } from '@kit/states/openOutside';
import { makeT, useStrings } from '@kit/strings';
import { useComputerStateWord } from '@kit/data/ComputerRow.pure';
import { shownStateOf, useComputerLight, useShellData } from '../../shell/context';
import { useRenameRealms } from '@kit/realmRename';
import { realmHex } from './realmColour';
import { OPEN_REALM } from '../../shell/realmParam';
import { usePageLink, useServedPage, useServedPageLink } from '../../shell/pageLinks';
import areasStrings from '../../shell/areas.strings.en.json';
import helpStrings from '../../shell/realmHelp.strings.en.json';
import accountStrings from '../../shell/account/strings.en.json';
import { HOODY_DOCS, HOODY_NEWS, HUB_FILE_PATH, HUB_REPO, SOCIAL } from '../../shell/publicLinks';
import shellStrings from '../../shell/strings.en.json';
import strings from './strings.en.json';
import { firstPickable, LineView, listMove, Modal, PickList, type PickItem, useLineEdit, MODAL_HEAD_ROWS } from './layer';
import type { HubKey } from './hubKey';
import { accountShortcuts, closeMenu, useOpenMenu } from './menus-store';
import { fold } from '../../shell/search/match';
import { lineNow, menuLines } from './areas';
import { useBadge, useFootLines, useLineName, useTermNavTotals } from './Sidebar';
import { Text, useTerminalSize } from '../prim';

/** Above this many realms the realm menu has a search line (the web's PickerPanel SEARCH_ABOVE). */
export const SEARCH_ABOVE = 7;

/** Lines kept for a menu's sentence (`about`), in the longest language. */
const ABOUT_ROWS = 3;

interface Row extends PickItem { run: () => void }

/** One menu: a list of rows, an optional search line filtering the rows marked `filter`. Exported for its tests. */
export function MenuFrame({ title, about, rows, open, search, initial, width = 56, most = 14 }: { /** How many lines the list takes at most, where the terminal has them. */ most?: number; title: string; /** One sentence over the rows. */ about?: string; rows: Row[]; open: boolean; search?: { placeholder: string; filter: (r: Row, q: string) => boolean; none: string }; initial?: string; width?: number }) {
  const t = useStrings(strings);
  const { height } = useTerminalSize();
  const edit = useLineEdit();
  const q = edit.value.trim();
  const shown = search && q ? rows.filter((r) => search.filter(r, q)) : rows;
  const list: Row[] = shown.length > 0 || !search ? shown : [{ id: 'none', label: search.none, disabled: true, run: () => {} }];
  // The cursor is a ROW (its id), never an index: a refresh that adds, removes or turns off rows (the realm list read again,
  // New realm off once the limit is reached) leaves it on the row the person chose, so Enter never runs another row.
  const [activeId, setActiveId] = useState<string | null>(initial ?? null);
  const idAt = (items: readonly Row[], i: number): string | null => items[i]?.id ?? null;
  const setActive = (i: number) => setActiveId(idAt(list, i));
  // Opening clears the search, so the row to start on is found in the FULL list.
  useEffect(() => { if (open) { edit.set(''); setActiveId(idAt(rows, Math.max(0, firstPickable(rows, Math.max(0, rows.findIndex((r) => r.id === initial)))))); } }, [open]);
  useEffect(() => { if (q) setActiveId(idAt(list, firstPickable(list))); }, [q]);
  // The chosen row, or none when it is gone: Enter then does nothing, and the arrows start again from the top. A row that
  // turned off under the cursor keeps it, and Enter on it does nothing.
  const at = activeId === null ? -1 : list.findIndex((r) => r.id === activeId);
  const pick = (i: number) => {
    const r = list[i];
    if (!r || r.disabled) return;
    closeMenu();
    r.run();
  };
  const onKey = (k: HubKey) => {
    if (k.key === 'Escape') { if (edit.value) edit.set(''); else closeMenu(); return; }
    if (k.key === 'Enter') { pick(at); return; }
    const moved = listMove(k, at, list);
    if (moved !== null) { setActive(moved); return; }
    if (search) edit.onKey(k);
  };
  if (!open) return null;
  return (
    <Modal onKey={onKey} title={title} width={width} onClose={closeMenu} footer={t(edit.value ? 'menu.hintClear' : 'menu.hint')} frame="single">
      {about && <Text colour="muted">{about}</Text>}
      {search && <LineView edit={edit} placeholder={search.placeholder} />}
      <PickList items={list} active={at} onPick={pick} onHover={setActive} rows={Math.max(3, Math.min(most, height - 8 - MODAL_HEAD_ROWS - (about ? ABOUT_ROWS : 0)))} />
    </Modal>
  );
}

const contains = (text: string, q: string) => fold(text).includes(fold(q));

function RealmMenu({ go }: { go: (to: string) => void }) {
  const t = useStrings(shellStrings), a = useStrings(areasStrings), h = useStrings(helpStrings);
  const data = useShellData();
  const open = useOpenMenu() === 'realm';
  const current = data.realms.find((r) => r.id === data.realmId);
  const keys = useServedPageLink('keys');
  const realmsPage = useServedPageLink('realms');
  const account = useCan('account');
  const cap = useRealmCap();
  useEffect(() => { if (open) data.refreshRealms?.(); }, [open]);
  const rows: Row[] = [];
  if (data.setRealm && data.realms.length > 0) rows.push({ id: 'all', label: t('top.realmAll'), checked: data.realmId === 'all', run: () => data.setRealm?.('all') });
  for (const r of data.realms) {
    rows.push({ id: r.id, label: r.name, ...(realmHex(r.color) ? { swatch: realmHex(r.color)! } : {}), checked: r.id === data.realmId, ...(typeof r.computers === 'number' ? { detail: t('top.realmComputers', { count: r.computers }) } : data.setRealm ? { detail: h('uncounted') } : {}), run: () => data.setRealm?.(r.id) });
  }
  const share = keys && account && data.realms.length > 0 ? `${keys.href}/shared?share=1${current ? `&${OPEN_REALM}=${encodeURIComponent(current.id)}` : ''}` : null;
  const newLink = realmsPage && account && data.setRealm ? `${realmsPage.href}/new` : null;
  const footer: Row[] = [];
  if (share) footer.push({ id: 'hub:share', label: t(current ? 'top.shareRealm' : 'top.shareARealm'), run: () => go(share) });
  // The account's Realm limit, as the web's New realm (Switchers useRealmLimit): the use beside it ("3/5"), and while the API
  // says the limit is reached the row is off, with its reason.
  const use = cap.k === 'use' ? t('top.realmUseShort', { used: cap.used, max: cap.max }) : null;
  const reached = cap.k !== 'none' && cap.reached;
  const capDetail = reached ? [t('top.realmLimitReached'), use].filter(Boolean).join(' ') : use;
  if (newLink) footer.push({ id: 'hub:new', label: '+ ' + t('top.newRealm'), ...(capDetail ? { detail: capDetail } : {}), ...(reached ? { disabled: true } : {}), run: () => { if (!reached) go(newLink); } });
  if (footer[0]) footer[0] = { ...footer[0], section: '—' };
  // The web's "?" beside the sentence: here a row that goes to the realms page's own answer.
  if (realmsPage && account) rows.push({ id: 'hub:what', label: h('title'), section: '—', run: () => go(`${realmsPage.href}#faq-whatIs`) });
  // Rename realms ends the realm list in a section of its own (as the web Switchers do), above the footer.
  const rename = useRenameRealms();
  if (rename && data.realms.length > 0) rows.push({ id: 'hub:rename-realms', label: t('top.renameRealms'), ...(realmsPage && account ? {} : { section: '—' }), run: () => rename() });
  return (
    <MenuFrame
      title={t('top.realm')}
      about={a('realms.tip')}
      open={open}
      initial={data.realmId}
      rows={[...rows, ...footer]}
      {...(data.realms.length > SEARCH_ABOVE ? { search: { placeholder: t('top.realmSearch'), none: t('top.realmNoMatch'), filter: (r: Row, q: string) => r.id.startsWith('hub:') || contains(r.label, q) } } : {})}
    />
  );
}

function ComputerMenu({ go }: { go: (to: string) => void }) {
  const t = useStrings(shellStrings);
  const word = useComputerStateWord();
  const lightOf = useComputerLight();
  const data = useShellData();
  const open = useOpenMenu() === 'computer';
  const page = usePageLink('computers');
  const getLink = useCan('account') && page ? `${page.href}?get=1` : null;
  const any = data.computers.length > 0;
  const read = any ? undefined : data.computersRead;
  const rows: Row[] = [];
  if (any && data.clearComputer) rows.push({ id: 'hub:all', label: t('top.computerAll'), checked: !data.computerId, run: () => data.clearComputer?.() });
  for (const c of data.computers) {
    const state = lightOf(shownStateOf(c), c.id);
    rows.push({
      id: c.id,
      // The run state is a mark: ● running, ○ not running. Its word ends the row, after where the computer runs.
      // No country flag: its width differs between terminals (see Switchers.term.tsx).
      label: `${(state ? state === 'running' : c.running) ? '●' : '○'} ${c.name}`,
      // In the semantics tree the computer's name alone; the place and the state in words are its description.
      name: c.name,
      checked: c.id === data.computerId,
      ...(c.location ? { detail: c.location } : {}),
      // At the row's end and never cut: a long name or place gives way to it.
      ...(state ? { end: word(state) } : {}),
      run: () => data.setComputer?.(c.id),
    });
  }
  if (read === 'loading') rows.push({ id: 'hub:loading', label: t('top.computerLoading'), disabled: true, run: () => {} });
  if (read === 'unknown' && data.retryComputers) rows.push({ id: 'hub:retry', label: '↻ ' + t('top.computerRetry'), run: () => void data.retryComputers?.() });
  if (getLink) rows.push({ id: 'hub:get', label: '+ ' + t('top.getComputer'), section: '—', run: () => go(getLink) });
  return <MenuFrame title={t('top.computer')} open={open} initial={data.computerId ?? 'hub:all'} rows={rows} />;
}

function AccountMenuOverlay({ go, onShortcuts, onLeave }: { go: (to: string) => void; onShortcuts: () => void; onLeave: () => void }) {
  const t = useStrings(shellStrings);
  const tt = useStrings(strings);
  const data = useShellData();
  const open = useOpenMenu() === 'account';
  const settings = usePageLink('account');
  const billing = usePageLink('billing');
  const earn = usePageLink('referrals');
  const guide = usePageLink('guide');
  const ai = usePageLink('ai');
  const keysPage = useServedPage('keys');
  const apiPage = useServedPage('api');
  const guidePage = useServedPage('guide');
  const supportPage = useServedPage('support');
  const g = useStrings(accountStrings);
  // The web menu's groups (shell/account/PersonMenu.tsx), in its order. A group whose first row is not served still has its heading.
  const rows: Row[] = [];
  const group = (section: string, list: readonly (Row | null)[]) => rows.push(...list.filter((r) => r !== null).map((r, i) => (i ? r : { ...r, section })));
  const page = (p: PageManifest | null): Row | null => p && { id: p.id, label: makeT(p.strings)(p.nav?.label ?? p.title), run: () => go(p.path) };
  const away = PX_GLYPHS.external;
  const out = (id: string, label: string, href: string): Row => ({ id, label, ...(away.kind === 'glyph' ? { detail: away.glyph } : {}), run: () => openOutside(href) });
  if (data.account) rows.push({ id: 'head', label: data.account.name, ...(data.account.detail ? { detail: data.account.detail } : {}), disabled: !settings, run: () => settings && go(settings.href) });
  group(g('you'), [
    settings && { id: 'settings', label: t('account.settings'), run: () => go(settings.href) },
    billing && { id: 'billing', label: t('account.billing'), run: () => go(billing.href) },
  ]);
  // The language in use, as the web menu's Language row names it; nothing to choose yet, so the row is not a choice.
  group(g('hub'), [{ id: 'language', label: t('account.language'), detail: tt('account.languageSoon', { name: localeName(HUB_LOCALE) }), disabled: true, run: () => {} }]);
  group(g('developers'), [
    page(keysPage), page(apiPage), out('sdk', g('sdk'), HUB_REPO),
    ai && { id: 'ai-accounts', label: t('account.ai'), run: () => go(`${ai.href}/models?section=accounts`) },
    guide && { id: 'connect', label: t('account.connect'), run: () => go(`${guide.href}#connect`) },
  ]);
  group(g('help'), [
    out('docs', g('docs'), HOODY_DOCS), page(guidePage), page(supportPage),
    { id: 'shortcuts', label: t('account.shortcuts'), keys: ['?'], run: () => (accountShortcuts() ?? onShortcuts)() },
  ]);
  group(g('hoody'), [
    out('news', g('news'), HOODY_NEWS), ...SOCIAL.map((x) => out(`social-${x.id}`, t(x.label), x.href)),
    earn && { id: 'earn', label: t('account.earn'), run: () => go(earn.href) },
  ]);
  // The terminal never signs the CLI out: the item leaves the Hub, as q does (asking first when
  // something is at stake). Signing out stays `hoody logout`.
  group('—', [
    // The browser saves the file; without one its address is copied and shown (kit openOutside). Leave stays the last row.
    { ...out('file', g('file'), HUB_FILE_PATH), run: () => openOnWeb(HUB_FILE_PATH) },
    open && lockSettings() ? { id: 'lock', label: t('lock.now'), run: () => lockNow() } : null,
    { id: 'leave', label: tt('account.leave'), run: () => onLeave() },
  ]);
  return <MenuFrame title={t('top.account')} open={open} rows={rows} initial={settings ? 'settings' : 'shortcuts'} most={28} />;
}

/** The page list of a narrow terminal (`[` or the ≡ trigger): the sidebar's lines, in its order, with its
 *  badges (the unread notices, the Bots waiting) after the label. Below SIDEBAR_MIN_COLS the sidebar is hidden and the
 *  top bar has no bell, so this list is where the counts show. */
function NavMenu({ pages, current, go }: { pages: readonly PageManifest[]; current: string | undefined; go: (to: string) => void }) {
  const t = useStrings(strings);
  const open = useOpenMenu() === 'nav';
  const { totals, probes } = useTermNavTotals(pages);
  const badge = useBadge(totals);
  const name = useLineName();
  const foot = useFootLines();
  const lines = menuLines(pages);
  const now = lineNow(lines, pages, current);
  const rows: Row[] = [
    ...lines.map((l): Row => {
      const count = l.page && badge(l.page);
      return { id: l.id, label: (l.head ? '' : '  ') + name(l), checked: l.id === now, ...(count ? { detail: count } : {}), run: () => go(l.to) };
    }),
    // The sidebar's foot, under a rule.
    ...foot.map((f, i): Row => ({ id: f.id, label: f.mark + f.name, checked: f.id === current, ...(i === 0 && lines.length ? { section: '—' } : {}), run: () => go(f.to) })),
  ];
  return (
    <>
      {/* Draw nothing: they read the pages' own counts (only while the list is open). */}
      {open && probes}
      <MenuFrame title={t('nav.title')} open={open} rows={rows} initial={now} width={40} />
    </>
  );
}

/** Every shell menu; only the open one draws. */
export function Menus({ pages, current, go, onShortcuts, onLeave }: { pages: readonly PageManifest[]; current: string | undefined; go: (to: string) => void; onShortcuts: () => void; onLeave: () => void }) {
  return (
    <>
      <RealmMenu go={go} />
      <ComputerMenu go={go} />
      <AccountMenuOverlay go={go} onShortcuts={onShortcuts} onLeave={onLeave} />
      <NavMenu pages={pages} current={current} go={go} />
    </>
  );
}
