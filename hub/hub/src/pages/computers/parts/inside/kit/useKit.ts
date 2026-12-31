// The programs of the Hoody Kit on one computer: what a press does, what is open now, why one can't be used, and its options.
import { chooseComputer } from '@core';
import { openOutside, qrReachOf, useGo, usePageLink, useStrings, type MenuEntry, type PixelSignName, type QrReachKind } from '@kit';
import { links as aiLinks } from '../../../../ai/links';
import { links as api } from '../../../../api/links';
import { programViewPath, useBoardAddEntry } from '../../../../board/links';
import { links as schedules } from '../../../../schedules/links';
import { links as scripts } from '../../../../scripts/links';
import { links as tunnels } from '../../../../tunnels/links';
import { links as vms } from '../../../../vms/links';
import { subjectOf, usePrograms } from '../../../data';
import { boardSession, KIT_PROGRAMS, links } from '../../../links';
import { bucket, handleOf, selOf, withoutKit } from '../../../logic';
import type { Computer } from '../../../types';
import { desktopUrl, kitProgramUrl } from '../../../urls';
import { useAsCurrent } from '../../elsewhere';
import { useRestartOff } from '../../restarting';
import { useDesktopsSeen, useOpenedHere } from '../overview/reads';
import { KIT_LIST, type KitGroup, type KitKey } from './list';
import strings from './strings.en.json';

export interface KitItem {
  key: KitKey;
  name: string;
  /** What a person uses it for, in a few words. */
  what: string;
  sign: PixelSignName;
  group: KitGroup;
  /** Something of it is open, or it does not work. Nothing at all where the computer does not say. */
  state?: { lamp: 'working' | 'failed'; label: string };
  /** Why it can't be opened now. */
  off?: string;
  onPress: () => void;
  options: MenuEntry[];
  /** Its address, for the QR code. */
  url: string;
  reach: QrReachKind;
}

/** The programs a Board or a program view of the Hub can show (board/embed/catalog.ts). */
const VIEWS = { terminal: 'terminal', browser: 'browser', code: 'code', sqlite: 'sqlite' } as const;

/** null: made without the Hoody Kit, so there is none. `onQr`: shows the code of that program's address. */
export function useKit(c: Computer, onQr: (key: KitKey) => void): { items: KitItem[]; note: string | undefined } | null {
  const t = useStrings(strings);
  const go = useGo();
  const running = bucket(c.status) === 'running';
  const down = useRestartOff(c.id) !== null;
  const on = running && !down && !withoutKit(c);
  const opened = useOpenedHere(c.id, on);
  const desktops = useDesktopsSeen(c.id, on);
  const programs = usePrograms(c, on);
  const asCurrent = useAsCurrent(c);
  const boardAdd = useBoardAddEntry();
  const has = {
    board: usePageLink('board')?.kind === 'hub', files: usePageLink('files')?.kind === 'hub', notes: usePageLink('notes')?.kind === 'hub',
    ai: usePageLink('ai')?.kind === 'hub', exec: usePageLink('scripts')?.kind === 'hub', cron: usePageLink('schedules')?.kind === 'hub',
    vms: usePageLink('vms')?.kind === 'hub', tunnels: usePageLink('tunnels')?.kind === 'hub', api: usePageLink('api')?.kind === 'hub',
  };
  if (withoutKit(c)) return null;
  const sel = selOf(c);
  const handle = handleOf(c);
  const note = c.server_expired ? t('off.expired', { name: c.name }) : on ? undefined : t('off.note', { name: c.name });
  const notNow = c.server_expired ? note : on ? undefined : t('off', { name: c.name });

  /** The page of the Hub that shows it for this computer. `current`: that page follows the computer in use. */
  const placeOf = (key: KitKey): { href: string; current: boolean } | null => {
    if (key === 'screen') return { href: links.desktop(sel), current: false };
    if (key === 'files') return has.files ? { href: `/files?${new URLSearchParams({ computer: sel, cid: c.id, path: '/' }).toString()}`, current: false } : null;
    if (key === 'notes') return has.notes ? { href: '/notes', current: true } : null;
    if (key === 'ai') return has.ai ? { href: aiLinks.newChat, current: true } : null;
    if (key === 'exec') return has.exec ? { href: scripts.list, current: true } : null;
    if (key === 'cron') return has.cron ? { href: schedules.computer(sel), current: true } : null;
    if (key === 'vms') return has.vms ? { href: vms.list, current: true } : null;
    if (key === 'tunnels') return has.tunnels ? { href: tunnels.of(sel), current: true } : null;
    if (Object.hasOwn(VIEWS, key)) return has.board ? { href: programViewPath({ handle, program: VIEWS[key as keyof typeof VIEWS], session: 1 }), current: true } : null;
    return null;
  };

  const items = KIT_LIST.flatMap((e): KitItem[] => {
    const program = KIT_PROGRAMS.find((p) => p.key === e.key);
    const url = program ? kitProgramUrl(c, program.slug) : '';
    const place = placeOf(e.key);
    const code = e.group === 'code';
    const reference = has.api && e.api ? () => go(`${api.api}?service=${e.api}`) : undefined;
    // No address of its own and no page for it in this Hub: there is nothing to offer.
    if (!place && !program) return [];
    const name = t(`name.${e.key}`);
    // A page of the computer in use can't show one of another realm: its own address still opens.
    const here = place && !(place.current && asCurrent.why) ? place : null;
    const open = here ? () => (here.current ? asCurrent.first(() => go(here.href)) : go(here.href)) : undefined;
    const tab = url && program?.use === 'open' ? () => openOutside(url) : undefined;
    const failed = program && programs.data?.find((p) => p.system && p.name === `hoody-${program.slug}` && p.state === 'failed');
    const count = e.key === 'terminal' ? opened?.terminals ?? 0 : e.key === 'screen' ? desktops?.size ?? 0 : 0;
    const off = code ? (reference ? undefined : t('off.noAddress'))
      : notNow ?? (e.key === 'vms' && c.kvm === false ? t('off.kvm', { name: c.name }) : open || tab ? undefined : asCurrent.why ?? t('off.noAddress'));
    const closed = off && !code ? { isDisabled: true, disabledReason: off } : {};
    const nextDesktop = desktops ? [1, 2, 3, 4, 5, 6, 7, 8, 9].find((n) => !desktops.has(n)) : undefined;
    const nextTerminal = opened ? opened.nextTerminal : undefined;
    const groups: MenuEntry[][] = [
      [
        ...(open ? [{ id: 'open', label: t('do.open'), icon: 'arrow-right' as const, ...closed, onAction: open }] : []),
        ...(tab ? [{ id: 'tab', label: t('do.tab'), icon: 'external' as const, ...closed, onAction: tab }] : []),
        ...(e.key === 'terminal' && open && nextTerminal ? [{ id: 'more', label: t('do.terminal', { n: nextTerminal }), icon: 'plus' as const, ...closed, onAction: () => asCurrent.first(() => go(programViewPath({ handle, program: 'terminal', session: nextTerminal }))) }] : []),
        ...(e.key === 'screen' && nextDesktop && desktopUrl(c, nextDesktop) ? [{ id: 'more', label: t('do.desktop', { n: nextDesktop }), icon: 'plus' as const, ...closed, onAction: () => openOutside(desktopUrl(c, nextDesktop)) }] : []),
        ...(program?.use === 'open' ? boardAdd(subjectOf(c), { program: e.key, session: boardSession(e.key) }).map((x) => ({ ...x, ...asCurrent.off, ...closed })) : []),
      ],
      [
        ...(program ? [{ id: 'access', label: t('do.access'), icon: 'lock' as const, onAction: () => go(links.permissions(sel)) }] : []),
        ...(reference ? [{ id: 'api', label: t('do.api'), icon: 'hoody-api' as const, onAction: reference }] : []),
      ],
      // Last, where every long menu of the Hub has what hands the thing on (kit titledGroups).
      [
        ...(url ? [{ id: 'copy', label: t('do.copy'), icon: 'copy' as const, copy: url, onAction: () => undefined }] : []),
        ...(url ? [{ id: 'qr', label: t('do.qr'), icon: 'qr' as const, onAction: () => onQr(e.key) }] : []),
      ],
    ];
    return [{
      key: e.key, name, what: t(`what.${e.key}`), sign: e.sign, group: e.group, url,
      reach: qrReachOf(program?.slug ?? ''),
      ...(failed ? { state: { lamp: 'failed' as const, label: t('failed') } } : count > 0 ? { state: { lamp: 'working' as const, label: t('open', { n: count }) } } : {}),
      ...(off ? { off } : {}),
      onPress: (code ? reference : open ?? tab) ?? (() => undefined),
      options: groups.filter((g) => g.length).flatMap((g, i): MenuEntry[] => (i ? ['-', ...g] : g)),
    }];
  });
  // Some are off because of the realm: said once over the open list too, not only at each of them.
  return { items, note: note ?? (asCurrent.why && items.some((x) => x.off === asCurrent.why) ? t('off.realm', { why: asCurrent.why }) : undefined) };
}
