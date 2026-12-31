// pathActions.ts: the menu of a path in a chat (PathMark), decided on the conversation's computer. Once the menu opens, the path
// is stat'ed there (core fileStat, read-only); a `~/` path is first written against that computer's agent home folder (core
// agentHome, read once per computer), never the browser's. What the menu then offers, its words and its order are kit/path
// pathMenu.ts, the one menu of every path in the Hub.
//
// Each Hub page opens through the host; the terminal is Files' own Open terminal here, which the person still confirms. Without the
// chat's computer, in another realm than the Hub shows, on a computer that is off, or when the check or the home folder can't
// answer, only Copy path is offered, with one line saying why.
import { useCallback, useEffect, useRef, useState } from 'react';
import { agentHome, computerState, expandHome, fileStat, statParts, statProblem, useCan, useCore, useCurrentComputer, type PathKind, type StatProblem, type Target } from '@core';
import { askOn, openAskDock } from '../ask';
import type { MenuAbout, MenuList } from '../overlays/Overlays';
import { useLinkAsk, type LinkQuestion } from '../path/LinkAsk';
import { nameOf } from '../path/links.pure';
import { useCanOneFile } from '../path/oneFile';
import { openOneFile } from '../path/oneFileAsk';
import { copyPathItem, pathMenu } from '../path/pathMenu';
import pathStrings from '../path/path.strings.en.json';
import { openOutside } from '../states/openOutside';
import { useStrings } from '../strings';
import { clean, scrubSecrets } from './code';
import { useLinkHost, type HostComputer } from './linkHost';
import { codePath } from './paths';
import strings from './LinkMark.strings.en.json';

export type PathCheck =
  | { readonly k: 'checking' }
  | { readonly k: 'none'; readonly why: 'noComputer' | 'otherRealm' | 'home' | 'off' | StatProblem | 'other' }
  | { readonly k: 'ok'; readonly kind: Exclude<PathKind, 'other'>; readonly path: string };

const targetOf = (c: HostComputer): Target | null => (c.server ? { project: { id: c.project }, container: { id: c.id, server_name: c.server } } : null);
const none = (why: Extract<PathCheck, { k: 'none' }>['why']): PathCheck => ({ k: 'none', why });

/** Where `path` would be checked, read with no request: the conversation's computer, and `pre`, the answer when there is nothing
 *  to check there (no computer, another realm, a computer the list says is off), so no probe is mounted. */
export interface PathPlace { readonly computer: HostComputer | null; readonly target: Target | null; readonly realm: string; readonly who: 'open' | 'rules' | null; readonly pre: PathCheck | null }

export function usePathPlace(): PathPlace {
  const host = useLinkHost();
  const shown = useCore().realm;
  const c = host?.runs ?? null;
  const target = c ? targetOf(c) : null;
  const row = c ? host?.computers?.rows?.find((r) => r.id === c.id) : undefined;
  // Files opens the computer the link names by its exact id (cid), and drops the ask with "can't tell which computer" when
  // that id is not a computer of the realm shown (pages/files); All realms holds every one. The chat's list of computers is a
  // hint only: nothing missing from it refuses the menu, a twin with the same handle included, as the exact id tells them apart.
  const pre = !c || !target ? none('noComputer') : shown !== 'all' && host!.realm !== shown ? none('otherRealm')
    : row && !host?.computers?.failed && typeof row.status === 'string' && computerState(row.status) === 'stopped' ? none('off') : null;
  // Rows kept from before a failed read prove nothing about who can open it now, or that the computer is still off.
  return { computer: c, target, realm: host?.realm ?? '', who: host?.computers?.failed ? null : row?.who ?? null, pre };
}

/** The check of `path` on the place's computer (a place with no `pre`): its home folder first for a `~/` path, then a stat.
 *  Called only by PathMark's probe, mounted while the menu is open, so nothing is read before a person opens it. */
export function usePathProbe(path: string, target: Target, realm: string): PathCheck {
  const tilde = path === '~' || path.startsWith('~/');
  const home = agentHome.use({ target, realm }, { enabled: tilde });
  const homePath = tilde ? (home.data ?? null) : null;
  const parts = tilde ? null : statParts(path);
  const abs = tilde ? (homePath ? expandHome(path, homePath) : null) : parts ? '/' + parts.join('/') : null;
  const stat = fileStat.use({ target, path: abs ?? '/' }, { enabled: abs !== null });
  if (tilde && home.isError) return none('home');
  if (tilde && home.isPending) return { k: 'checking' };
  if (abs === null) return none(tilde ? 'home' : 'failed');
  if (stat.isError) return none(statProblem(stat.error));
  if (stat.data === undefined) return { k: 'checking' };
  return stat.data === 'other' ? none('other') : { k: 'ok', kind: stat.data, path: abs };
}

/** What one probe's answer is for: this opening of the menu, on this computer and realm, for this path. An answer for any
 *  other (an earlier opening, another path or computer) is never shown: the menu says it is checking until its own lands. */
export const probeKey = (opening: number, place: PathPlace, path: string): string =>
  JSON.stringify([opening, place.target?.container.id ?? null, place.target?.container.server_name ?? null, place.realm, path]);

/** A probe's answer, bound to the probe it came from (probeKey). */
export interface Probed { readonly key: string; readonly check: PathCheck; /** A link to this one file can be made (kit/path/oneFile.ts). */ readonly one?: boolean }

/** Two answers say the same of the same probe (a probe's state is set only when that changes). */
export const sameProbed = (a: Probed | null, b: Probed): boolean => !!a && a.key === b.key && !!a.one === !!b.one && JSON.stringify(a.check) === JSON.stringify(b.check);

/** Whether a path the Hub was given can be pressed as it is: whole, and drawn exactly as it is (no key hidden, no odd character). */
export const pressable = (path: string): boolean => /^~?\/./.test(path) && clean(scrubSecrets(path), 1024).text === path;

/** The check of the path, mounted only while its menu is open. */
export function PathProbe({ at, path, target, realm, onCheck }: NonNullable<PathMenu['probe']>): null {
  const check = usePathProbe(path, target, realm);
  const account = useCan('account');
  const one = useCanOneFile(target, account && check.k === 'ok' && check.kind !== 'folder');
  useEffect(() => onCheck((prev) => {
    const next = { key: at, check, one };
    return sameProbed(prev, next) ? prev : next;
  }));
  return null;
}

export interface PathMenu {
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
  readonly items: MenuList;
  /** The question before an open link is copied, for `<LinkAsk>`; null while nothing is asked. */
  readonly asks: LinkQuestion['asks'];
  readonly about: MenuAbout;
  readonly label: string;
  readonly hint: string;
  /** What the probe checks while the menu is open (`at`: which check it is, probeKey); null when there is nothing to check. */
  readonly probe: { readonly at: string; readonly path: string; readonly target: Target; readonly realm: string; readonly onCheck: (f: (prev: Probed | null) => Probed | null) => void } | null;
}

/** The state of one path's menu, for the web and the terminal. `target`: the path as written, with its `:line[:col]`; `exact`: it is
 *  a path the Hub was given, never a text to read a line number from. */
export function usePathMenu(target: string, exact = false): PathMenu {
  const t = useStrings(pathStrings);
  const tl = useStrings(strings);
  const host = useLinkHost();
  const account = useCan('account');
  const runs = useCan('computers.actions.exec');
  const current = useCurrentComputer();
  const [open, setOpenState] = useState(false);
  const [all, setAll] = useState(false);
  const [copiedNow, setCopiedNow] = useState(false);
  // Each opening of the menu is its own check: an answer from an earlier one is never reused.
  const [opening, setOpening] = useState(0);
  const isOpen = useRef(false);
  const want = host?.want;
  const setOpen = useCallback((v: boolean) => {
    if (v && !isOpen.current) {
      setOpening((n) => n + 1);
      setAll(false);
      setCopiedNow(false);
      // The realm's list says whether the computer runs and who can open its addresses.
      want?.();
    }
    isOpen.current = v;
    setOpenState(v);
  }, [want]);
  // The path alone (no `:line[:col]`) is what is checked and opened; Copy keeps the target as written.
  const read = exact ? null : codePath(target);
  const path = read?.path ?? target;
  const place = usePathPlace();
  const question = useLinkAsk(place.computer, place.who);
  const key = probeKey(opening, place, path);
  const [probed, setProbed] = useState<Probed | null>(null);
  const check: PathCheck = place.pre ?? (probed?.key === key ? probed.check : { k: 'checking' });
  const c = place.computer;
  const name = c?.name ?? '';
  let items: MenuList;
  if (check.k !== 'ok' || !host || !c || copiedNow) {
    const why = check.k === 'checking' ? tl('path.checking', { name }) : check.k === 'none' ? (check.why === 'off' ? t('why.off', { name }) : tl(`path.why.${check.why}`, { name })) : undefined;
    // A row of its own while the check runs: it goes when the whole list comes, and the keyboard lands on that list's first row. Once
    // pressed it stays and says "Copied" until the menu closes, whatever the check answers meanwhile.
    items = [{ ...copyPathItem(t, target, why), ...(check.k === 'checking' || copiedNow ? { id: 'copy-now', onAction: () => setCopiedNow(true) } : {}) }];
    // The chat's computer is not known and is not asked for by itself any more: one press asks, and the menu then says what it finds.
    if (check.k === 'none' && check.why === 'noComputer' && host?.again) items = [...items, { id: 'again', label: tl('local.again'), icon: 'reload', stays: true, relists: true, onAction: host.again }];
  } else {
    // The side chat takes words only for the computer it is on.
    const ask = !host.ask && askOn() && current?.container.id === c.id ? (text: string) => void openAskDock({ computer: c.id, text }) : undefined;
    const on = place.target;
    const oneFile = on && probed?.key === key && probed.one ? (file: string) => openOneFile({ target: on, name, path: file }) : undefined;
    items = pathMenu(
      { computer: c, path: check.path, folder: check.kind === 'folder', line: read?.line, written: target },
      { openHub: host.openHub, openTab: (url) => void openOutside(url), beside: host.beside, boardAdd: host.boardAdd, message: host.ask, ask, who: place.who, guard: question.guard, oneFile, account, runs },
      t, { all, onAll: () => setAll(true) },
    );
  }
  const folder = check.k === 'ok' ? check.kind === 'folder' : path.endsWith('/');
  return {
    open, setOpen, items, asks: question.asks,
    about: { name: nameOf(path.replace(/\/+$/, '')) || path, sign: folder ? 'folder' : 'list', ...(name ? { fact: t('on', { name }) } : {}) },
    label: t('menu', { path: target }), hint: t('hint'),
    probe: open && !place.pre && place.target ? { at: key, path, target: place.target, realm: place.realm, onCheck: setProbed } : null,
  };
}
