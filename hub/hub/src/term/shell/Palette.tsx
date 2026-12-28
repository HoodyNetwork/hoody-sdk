// Ctrl+K in the terminal: the web palette's sources and matcher (shell/CommandPalette.tsx, shell/search/match.ts).
// Empty field: Recent (what this session ran from here, newest first; a page's named thing is not kept), This page (its usePageShortcuts rows meant for
// the palette), Pages (with their g-jump), Commands (Lock now while a passcode is set, Agent with its Alt+J, manifest commands). Typed text:
// one list, best match first: this page's keys, Lock now, pages, commands, the pages' own named things (Email's
// mailboxes, a named Board: their navCount reader's items, read only while text is typed, as the web's) and, from two
// letters, the deep index when this build carries it. Enter runs the active row (the first match after each change), a click runs a row.
// Every list leaves out what a page's view does not draw now (its manifest searchHide, read by the web's own probes,
// shell/search/hide.tsx): a command that would open nothing (Turn on two-step sign-in while it is on) and a deep place
// the view does not draw. The probes read while the palette is open, the empty field too: its Commands and Recent are
// filtered as well, where the web filters typed results only. While a reader loads, fails or answers null, nothing of
// its page is left out.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hidesTail, type PageManifest, type SearchFound, type SearchHide } from '@kit/page';
import { makeT, useStrings } from '@kit/strings';
import { lockNow, lockSettings } from '@core/shell';
import { askOn } from '@kit/ask';
import { ASK_CHORD } from './keymap';
import { JUMPS } from '../../shell/keys.pure';
import { runPageShortcut, usePageShortcutGroups } from '../../shell/pageShortcuts';
import { servesPath } from '../../shell/pageLinks';
import { prepare, search, type Prepared, type SearchKind } from '../../shell/search/match';
import { loadDeep } from '../../shell/search/deep';
import { SearchHideProbes } from '../../shell/search/hide';
import { SearchFindProbes } from '../../shell/search/find';
import { NavItemsProbes } from '../../shell/navCount';
import type { DeepEntry } from '../../shell/search/types';
import shellStrings from '../../shell/strings.en.json';
import strings from './strings.en.json';
import { Text, useTerminalSize } from '../prim';
import { firstPickable, LineView, listMove, Modal, PickList, type PickItem, useLineEdit, MODAL_HEAD_ROWS } from './layer';
import type { HubKey } from './hubKey';

interface Entry {
  id: string;
  kind: SearchKind;
  label: string;
  to: string;
  keywords: string;
  jump?: readonly string[];
  where?: string;
  under?: string;
  body?: string;
  /** A manifest command's page id and command id, read against the page's searchHide `commands`. */
  cmd?: { page: string; id: string };
  /** A deep entry's page id and tail (after the page's path), read against the page's searchHide. */
  deep?: { page: string; tail: string };
}

const LOCK_NOW = 'lock:now';
const ASK_TOGGLE = 'shell:ask';
const RESULTS = 50;
const DEEP_FROM = 2;
const RECENT_MAX = 5;

/** What this session ran from the palette, newest first (ids; a palette per shell keeps its own). */
export interface Recents { ids: string[] }
/** The id prefix of a row in the Recent section (the entry's own id follows it). */
const RECENT = 'recent:';
/** The id prefix of a page's named thing (its navCount reader's items), never kept in Recent. */
const ITEM = 'item:';
/** After ITEM: a page's finds for the typed words (its searchFind reader's), never kept in Recent either. */
const FOUND = 'found:';

export interface PaletteProps {
  pages: readonly PageManifest[];
  open: boolean;
  onClose: () => void;
  go: (to: string) => void;
  recents: Recents;
  /** To Agent (the Ask dock), or back from it to the page; absent: no Agent row. */
  onAsk?: () => void;
}

/** Lists and dispatches terminal commands. */
export function Palette({ pages, open, onClose, go, recents, onAsk }: PaletteProps) {
  const t = useStrings(shellStrings);
  const { height } = useTerminalSize();
  const tt = useStrings(strings);
  const edit = useLineEdit();
  const [active, setActive] = useState(0);
  // Keys that wait for the list of the text typed last (onKey below), the text of the list drawn last, and whether a row has
  // been run since that draw.
  const held = useRef<HubKey[]>([]);
  const listOf = useRef('');
  const ran = useRef(false);
  const [, setDraws] = useState(0);
  const redraw = () => setDraws((n) => n + 1);
  const [deep, setDeep] = useState<readonly DeepEntry[]>([]);
  // Each open starts on an empty field.
  useEffect(() => { if (!open) { edit.set(''); setActive(0); } }, [open]);
  useEffect(() => {
    if (!open || deep.length > 0) return;
    let live = true;
    loadDeep().then((d) => live && setDeep(d), () => {});
    return () => { live = false; };
  }, [open, deep.length]);
  // What each page's view leaves out now, by page id (shell/search/hide.tsx). The probes report while the palette is
  // open and take it back when it closes (their cleanup), so each open starts with nothing left out.
  const [hides, setHides] = useState<Readonly<Record<string, SearchHide>>>({});
  const onHide = useCallback((page: string, hide: SearchHide | null) => {
    setHides((prev) => {
      if (hide === null) {
        if (!(page in prev)) return prev;
        const next = { ...prev };
        delete next[page];
        return next;
      }
      return JSON.stringify(prev[page]) === JSON.stringify(hide) ? prev : { ...prev, [page]: hide };
    });
  }, []);

  // The named things each page's navCount reader holds now, by page id (shell/navCount.tsx NavItemsProbes).
  const [navItems, setNavItems] = useState<Readonly<Record<string, readonly SearchFound[]>>>({});
  const onItems = useCallback((page: string, list: readonly SearchFound[] | null) => {
    setNavItems((prev) => {
      if (list === null) {
        if (!(page in prev)) return prev;
        const next = { ...prev };
        delete next[page];
        return next;
      }
      return JSON.stringify(prev[page]) === JSON.stringify(list) ? prev : { ...prev, [page]: list };
    });
  }, []);
  // What each page's searchFind reader finds for the typed words (an app of the computer shown), beside its named things.
  const onFound = useCallback((page: string, found: readonly SearchFound[] | null) => onItems(FOUND + page, found), [onItems]);
  const itemPrepared = useMemo(
    () =>
      pages.flatMap((p) => [
        ...(navItems[p.id] ?? []).flatMap((it) =>
          servesPath(pages, it.to) ? [prepare<Entry>({ id: `${ITEM}${p.id}:${it.id}`, kind: 'command', label: it.label, to: it.to, keywords: '', under: makeT(p.strings)(p.title), where: makeT(p.strings)(p.title) })] : [],
        ),
        ...(navItems[FOUND + p.id] ?? []).flatMap((it) =>
          servesPath(pages, it.to) ? [prepare<Entry>({ id: `${ITEM}${FOUND}${p.id}:${it.id}`, kind: 'command', label: it.label, to: it.to, keywords: '', ...(it.where ? { where: it.where } : {}) })] : [],
        ),
      ]),
    [pages, navItems],
  );

  const { pageEntries, commandEntries, prepared, deepPrepared } = useMemo(() => {
    const pageEntries: Entry[] = pages.filter((p) => p.nav).map((p) => {
      const pt = makeT(p.strings);
      const key = Object.keys(JUMPS).find((k) => JUMPS[k] === p.id);
      return { id: `page:${p.id}`, kind: 'page', label: pt(p.title), to: p.path, keywords: `${p.id} ${p.nav ? pt(p.nav.label) : ''}`, ...(key ? { jump: ['g', key] } : {}) };
    });
    const commandEntries: Entry[] = pages.flatMap((p) => {
      const pt = makeT(p.strings);
      return (p.commands ?? []).filter((c) => servesPath(pages, c.to ?? p.path)).map((c) => ({
        id: `cmd:${p.id}:${c.id}`, kind: 'command' as const, label: pt(c.label), to: c.to ?? p.path, keywords: [p.id, ...(c.keywords ?? [])].join(' '),
        cmd: { page: p.id, id: c.id },
      }));
    });
    const byId = new Map(pages.map((p) => [p.id, p]));
    const deepEntries: Entry[] = deep.flatMap((d, i) => {
      const p = byId.get(d.page);
      if (!p) return [];
      const to = `${p.path}${d.to}`;
      if (!servesPath(pages, to)) return [];
      const title = makeT(p.strings)(p.title);
      return [{ id: `deep:${i}`, kind: d.kind, label: d.label, to, keywords: '', ...(d.under ? { under: d.under } : {}), body: d.words, where: d.under ? `${title} · ${d.under}` : title, deep: { page: d.page, tail: d.to } }];
    });
    return { pageEntries, commandEntries, prepared: [...pageEntries, ...commandEntries].map(prepare), deepPrepared: deepEntries.map(prepare) };
  }, [pages, deep]);

  const pageKeys = usePageShortcutGroups().flatMap((g) => g.rows.filter((r) => r.palette));
  const lockable = open && lockSettings() !== null;
  const typed = edit.value.trim();
  const keyEntries: Entry[] = pageKeys.map((r) => ({ id: `key:${r.id}`, kind: 'command', label: r.label, to: '', keywords: '', jump: r.alts[0] }));
  const lockEntry: Entry = { id: LOCK_NOW, kind: 'command', label: t('lock.now'), to: '', keywords: 'passcode' };
  const askEntry: Entry | null = onAsk && askOn() ? { id: ASK_TOGGLE, kind: 'command', label: t('keys.ask'), to: '', keywords: 'agent ask chat open close', jump: [ASK_CHORD] } : null;
  const shellCmds = [...(lockable ? [lockEntry] : []), ...(askEntry ? [askEntry] : [])];
  // Not left out by its page's searchHide now (a manifest command or a deep place; every other row always shows).
  const shown = (e: Entry): boolean =>
    !(e.cmd && hides[e.cmd.page]?.commands?.includes(e.cmd.id)) && !(e.deep && hidesTail(hides[e.deep.page], e.deep.tail));
  const all = new Map<string, Entry>([...pageEntries, ...commandEntries, ...keyEntries, lockEntry, ...(askEntry ? [askEntry] : []), ...itemPrepared.map((p) => p.item), ...deepPrepared.map((p) => p.item)].map((e) => [e.id, e]));

  const items: PickItem[] = [];
  const add = (e: Entry, section?: string) => items.push({ id: e.id, label: e.label, ...(e.where ? { detail: e.where } : {}), ...(e.jump ? { keys: e.jump } : {}), ...(section ? { section } : {}) });
  if (typed === '') {
    const recent = recents.ids.map((id) => all.get(id)).filter((e): e is Entry => !!e && shown(e) && (e.id !== LOCK_NOW || lockable) && (e.id !== ASK_TOGGLE || !!askEntry));
    // A Recent row is its own row: the same entry is listed again below (Pages, Commands), and a list keys its rows
    // by id (two rows with one id is a React key clash, and one of them may be dropped).
    recent.forEach((e, i) => add({ ...e, id: RECENT + e.id }, i === 0 ? tt('palette.recent') : undefined));
    keyEntries.forEach((e, i) => add(e, i === 0 ? t('palette.page') : undefined));
    pageEntries.forEach((e, i) => add(e, i === 0 ? t('palette.pages') : undefined));
    const cmds = [...shellCmds, ...commandEntries.filter(shown)];
    cmds.forEach((e, i) => add(e, i === 0 ? t('palette.commands') : undefined));
  } else {
    const results = search(
      [
        ...keyEntries.map((e) => prepare(e)),
        ...shellCmds.map((e) => prepare(e)),
        ...prepared.filter((p) => shown(p.item)),
        ...itemPrepared,
        // Before the limit, so a place the page does not draw takes no row a drawn one would get.
        ...(typed.length < DEEP_FROM ? [] : deepPrepared.filter((p) => shown(p.item))),
      ] satisfies Prepared<Entry>[],
      typed,
      RESULTS,
    );
    results.forEach((e, i) => add(e, i === 0 ? t('palette.results') : undefined));
  }
  // The active row: the first one after each text change (useEffect below), moved by the arrows.
  const at = active < items.length ? active : firstPickable(items);
  useEffect(() => { setActive(0); }, [typed]);

  const runAt = (i: number) => {
    const item = items[i];
    if (!item) return;
    const e = all.get(item.id.startsWith(RECENT) ? item.id.slice(RECENT.length) : item.id);
    if (!e || ran.current) return;
    // Once: a second Enter that comes before the palette is gone runs nothing.
    ran.current = true;
    held.current = [];
    redraw();
    // A page's named thing (an Email mailbox, a named Board) is never kept: its reader is read only while text is typed,
    // so on the empty field it could not be listed, yet it would hold one of Recent's slots.
    if (!e.id.startsWith(ITEM)) recents.ids = [e.id, ...recents.ids.filter((x) => x !== e.id)].slice(0, RECENT_MAX);
    onClose();
    if (e.id === LOCK_NOW) { lockNow(); return; }
    if (e.id === ASK_TOGGLE) { onAsk?.(); return; }
    // After the palette has closed, so the page's own overlay can open.
    if (e.id.startsWith('key:')) { setTimeout(() => runPageShortcut(e.id.slice(4)), 0); return; }
    go(e.to);
  };

  const press = (k: HubKey) => {
    if (k.key === 'Enter') { runAt(at); return; }
    const moved = listMove(k, at, items);
    if (moved !== null) { setActive(moved); return; }
    edit.onKey(k);
  };
  const onKey = (k: HubKey) => {
    if (k.key === 'Escape') { onClose(); return; }
    // Ctrl+K again closes it: the palette key toggles, as on the web (shell/AppShell.tsx).
    if (k.ctrlKey && !k.altKey && !k.metaKey && k.code === 'KeyK') { onClose(); return; }
    // The text typed last is not drawn yet, so `items` is still the list of the text before it: Enter would run a row nobody
    // asked for. Such a key, and every key after it, waits for the list of that text.
    if (held.current.length > 0 || (edit.now() !== edit.value && (k.key === 'Enter' || listMove(k, at, items) !== null))) { held.current.push(k); return; }
    press(k);
  };
  // The waiting keys, one for each draw, in the order they came. A closed palette forgets them.
  useEffect(() => {
    ran.current = false;
    const fresh = listOf.current !== typed;
    listOf.current = typed;
    if (!open) { held.current = []; return; }
    if (held.current.length === 0 || edit.now() !== edit.value) return;
    // The first draw of a new text still has the row chosen in the list before it: from the next one on it is the first row.
    if (!fresh) press(held.current.shift()!);
    redraw();
  });

  if (!open) return null;
  return (
    <>
      {/* Draw nothing: they read what each page's view leaves out now. */}
      <SearchHideProbes pages={pages} onHide={onHide} />
      {typed !== '' && <NavItemsProbes pages={pages} onItems={onItems} />}
      {typed !== '' && <SearchFindProbes pages={pages} query={typed} onFound={onFound} />}
      <Modal onKey={onKey} title={t('palette.label')} width={76} onClose={onClose} footer={items.length > 0 ? tt('palette.hint') : undefined}>
        <LineView edit={edit} placeholder={t('palette.placeholder')} />
        {items.length === 0 ? <Text colour="muted">{'  ' + t('palette.empty')}</Text> : <PickList items={items} active={at} onPick={runAt} onHover={setActive} rows={Math.max(3, Math.min(16, height - 8 - MODAL_HEAD_ROWS))} />}
      </Modal>
    </>
  );
}
