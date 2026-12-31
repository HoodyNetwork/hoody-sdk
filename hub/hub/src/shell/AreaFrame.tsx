import { type ReactNode, useCallback, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useCore } from '@core';
import { IconButton, PaneSeparator, SectionMenuItem, SectionMenuList, useMedia, usePaneWidth, type PixelSignName } from '@kit';
import { AreaHere, AreaSlot } from '@kit/layouts/AreaList';
import { useStoredPaneFlag } from '@kit/layouts/paneWidth';
import { PagePlacesContext } from '@kit/look/places';
import { useLocationHash, usePathname, useSearch } from '@kit/nav';
import { hidesTail, type PageManifest, type SearchHide } from '@kit/page';
import { SearchHideProbes } from './search/hide';
import { makeT, useStrings } from '@kit/strings';
import { areaOf, standsAlone } from './areas';
import { openMenu, tellAreaHere } from './areaHere';
import { pageSign } from './nav';
import { openedProgram } from './openedFrom';
import own from './areas.strings.en.json';
import things from './areasThings.strings.en.json';
import strings from './strings.en.json';
import s from './AreaFrame.module.css';

const range = { min: 208, def: 256, max: 360 };
const NONE: readonly string[] = [];
const areas = {
  mail: ['mail'],
  files: ['files'],
  account: ['account', 'keys', 'vault', 'api', 'notifications'],
  billing: ['billing', 'referrals'],
};
const label = (p: PageManifest) => makeT(p.strings)(p.nav?.label ?? p.title);

interface Place {
  href: string;
  name: string;
  sign: PixelSignName;
  current: boolean;
  /** Set where the place is a whole page of its own: its id. */
  page?: string;
}

let out: HTMLElement | undefined;
/** Where a page's own list stands while the menu shows the same places. */
const away = () => (out ??= document.createElement('div'));

export function AreaFrame({ pages, id, inMenu = NONE, phone, inert, children }: {
  pages: readonly PageManifest[];
  id: string | undefined;
  /** Ids of the pages the menu lists itself. An area whose places all stand there draws no column: the same place is
   *  never offered twice. An area with places inside its page (Email, Files, Billing) keeps it. */
  inMenu?: readonly string[];
  phone: boolean;
  inert: boolean;
  children: ReactNode;
}) {
  const t = useStrings(strings);
  const a = useStrings(own);
  const m = useStrings(things);
  const path = usePathname();
  const query = useSearch();
  const hash = useLocationHash();
  const area = Object.entries(areas).find(([, ids]) => id && ids.includes(id))?.[0];
  const page = pages.find((p) => p.id === area);
  const account = useCore().account;
  const [restriction, setRestriction] = useState<{ id: string; hide: SearchHide } | null>(null);
  const onHide = useCallback((id: string, hide: SearchHide | null) => {
    setRestriction(hide ? { id, hide } : null);
  }, []);
  const hidden = restriction && restriction.id === id ? restriction.hide : null;
  const key = account ? 'area-' + account : undefined;
  const [width, setWidth] = usePaneWidth(key, 'width', range);
  const [fold, setFold] = useStoredPaneFlag(key, 'fold');
  const narrow = useMedia('(max-width: 1099px)');
  const [overlay, setOverlay] = useState(false);
  const [slot, setSlot] = useState<HTMLDivElement | null>(null);
  const [here, setHere] = useState<string | null>(null);
  useEffect(() => setOverlay(false), [path, query, narrow, account, phone]);
  const nav = useRef<HTMLElement>(null);
  // Page heads that open the places from their title (a phone): then no strip stands above the page.
  const [heads, setHeads] = useState(0);
  const take = useCallback(() => { setHeads((n) => n + 1); return () => setHeads((n) => n - 1); }, []);
  useEffect(() => {
    if (!overlay) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !nav.current?.contains(event.target) &&
        !document.querySelector('[aria-modal="true"]')) setOverlay(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || document.querySelector('[aria-modal="true"]')) return;
      setOverlay(false);
      nav.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [overlay]);
  useLayoutEffect(() => {
    if (!phone) return;
    const strip = nav.current;
    const here = strip?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!strip || !here) return;
    const bounds = strip.getBoundingClientRect();
    const row = here.getBoundingClientRect();
    if (row.left < bounds.left || row.right > bounds.right) {
      strip.scrollLeft += row.left - bounds.left - (bounds.width - row.width) / 2;
    }
  }, [phone, path, query, page, hidden]);
  const open = narrow ? overlay : !fold;
  const toggle = () => narrow ? setOverlay(!overlay) : setFold(!fold);
  const rows: Place[] = [];
  if (page && area) {
    const pt = makeT(page.strings);
    const add = (tail: string, name: string, sign: PixelSignName, current: boolean) =>
      rows.push({ href: page.path + tail, name, sign, current: id === area && current });
    if (area === 'mail') {
      const sub = path.slice(page.path.length + 1).split('/')[0];
      const tabs = { addresses: 'mail', domains: 'web', forwarding: 'plug', hooks: 'bolt', senders: 'shield' } as const;
      // Usage has no place of its own: its figures stand at the head of Addresses.
      const at = sub === 'usage' ? 'addresses' : sub;
      add('', a('allInboxes'), 'mail', !at || !Object.hasOwn(tabs, at));
      for (const [tab, sign] of Object.entries(tabs)) {
        if (!hidden?.commands?.includes(tab)) add('/' + tab, m(`mail.view.${tab as keyof typeof tabs}`), sign, at === tab);
      }
    }
    if (area === 'files') {
      add('', label(page), 'folder', !['transfers', 'pc'].includes(query.tab ?? ''));
      add('?tab=transfers', t('area.transfers'), 'signal', query.tab === 'transfers');
      if (!hidesTail(hidden, '?tab=pc')) add('?tab=pc', t('area.pc'), 'laptop', query.tab === 'pc');
    }
    if (area === 'billing') {
      // Without ?view= the page chooses between Wallet and Plans itself and says which.
      const at = query.view ? '?view=' + query.view : hash === 'usage' || hash === 'subscriptions' ? '?view=wallet' : here;
      // Servers is a view of this page too, but a place of Computers.
      if (at !== '?view=plans' && at !== '?view=servers') {
        add('?view=wallet', a('bill.wallet'), 'wallet', at === '?view=wallet');
        add('?view=documents', a('bill.documents'), 'list', at === '?view=documents');
      }
    }
    for (const member of areas[area as keyof typeof areas]) {
      if (member === area && area !== 'account') continue;
      const p = pages.find((item) => item.id === member);
      if (p) rows.push({ href: p.path, name: label(p), sign: pageSign[member] ?? 'hub', current: member === id, page: member });
    }
  }
  // On a phone the arrow of a page's title opens the menu at the page's area, the same one as "More". An opened thing keeps its
  // plain name: an arrow there would promise something about the thing.
  const thing = !!query.sel || path.startsWith('/ai/c/') || openedProgram(path) !== null;
  // Home, the Board and Notifications have no list there, so their title promises none.
  const door = phone && !!id && !thing && !standsAlone(areaOf(pages.find((p) => p.id === id)));
  // NO_COLUMN: the menu lists an area's places below the open page's row, so beside it there is no second column. A page's
  // own list goes out of the document then; a phone, whose menu is closed, keeps the strip and the list in the page.
  const listed = !phone && !!page;
  const shown = !!page && !listed && !rows.every((r) => r.page && inMenu.includes(r.page));
  const title = page ? label(page) : '';
  const list = <SectionMenuList>{rows.map((r) =>
    <SectionMenuItem key={r.href} href={r.href} pixel={r.sign} current={r.current} chevron={false}
      aria-current={r.current ? 'page' : undefined} onClick={() => setOverlay(false)}>{r.name}</SectionMenuItem>
  )}</SectionMenuList>;
  return <div className={s.frame} style={{ '--area-width': width + 'px' } as React.CSSProperties}>
    {page && page.id === id && (id === 'mail' || id === 'files') && <SearchHideProbes pages={[page]} onHide={onHide} />}
    {shown && !(phone && heads > 0) && <nav ref={nav} className={phone ? s.strip : open ? narrow ? s.overlay : s.column : s.folded}
      aria-label={title} inert={inert}>
      {!phone && <div className={s.head}>
        {open && <strong>{title}</strong>}
        <div data-area-toggle=""><IconButton icon={open ? 'chevron-left' : 'chevron-right'}
          label={t('area.toggle', { name: title })} aria-expanded={open} aria-keyshortcuts="]" onPress={toggle} /></div>
      </div>}
      {(phone || open) && list}
      {!phone && open && <div className={s.slot} ref={setSlot} />}
      {!phone && open && !narrow && <div className={s.grip}>
        <PaneSeparator dir={1} value={width} range={range} onChange={setWidth} label={t('area.width', { name: title })} />
      </div>}
    </nav>}
    <PagePlacesContext value={door ? { label: t('nav.label'), open: openMenu, take } : shown && phone && rows.length > 1 ? { label: title, list, take } : null}><AreaHere value={listed ? tellAreaHere : setHere}><AreaSlot value={listed ? away() : shown && !phone && open ? slot : null}>{children}</AreaSlot></AreaHere></PagePlacesContext>
  </div>;
}
