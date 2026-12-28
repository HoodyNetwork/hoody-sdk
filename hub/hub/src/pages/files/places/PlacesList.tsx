// The list of places: a line over it while files wait or did not get through somewhere, and none while nothing needs the person;
// then the first computer (the one in the top bar) with everything that holds files on it and the way to add one, then the other
// computers and what they share. What is open changes nothing in it but the mark on its row: a computer that is opened shows its own
// places under its name, and keeps them while the page is open, so every place stays where it was. One quiet line says what each
// place is; where something needs the person (files that did not get through, a folder that isn't working) that line says so
// instead, in the warning colour, and a mark stands at the row's end.
//   More than five places take one line each, the rest of it on hover and focus; what a row's name alone does not say (whose
// folder it is, which of two alike, why it can't be opened) stays in sight. Folded, each place is its icon or letter alone.
//   A press goes to the files, or to the place's page when its files can't be opened now. Where the list has the page to itself (a
// phone) every row that leads somewhere has an arrow, and the page scrolls it to its last row.
import { IconButton, Row, RowNote, SectionMenuItem, SectionMenuList, Stack, useGo, useMedia, useSearch, useStrings, type RailNavItem, type SectionMenuItemProps } from '@kit';
import { useEffect, useMemo, useState, type MouseEvent, type ReactNode } from 'react';
import { isPaused, stateOf, type FilesComputer, type FilesComputers } from '../data';
import { sharesUiOn } from '../shares/flag';
import storageStrings from '../storage/strings.en.json';
import transfersStrings from '../transfers/transfers.strings.en.json';
import { WAITING, pageHref, placeHref, searchAt, tabHref, unsent, type Asked, type Place, type Standing } from './places.pure';
import { uploadWords, useComputerPlaces, useNames, usePlaces, type PlacesRead } from './usePlaces';
import strings from './strings.en.json';
import s from './places.module.css';

type Shown = 'full' | 'brief' | 'mark';
/** Whether a row that leads somewhere shows it (the kit's `chevron`). */
type Arrow = 'always' | false;
/** The most places whose second line stays under the name. */
export const FULL_MAX = 5;

/** A real link (a new tab, copy the address); a plain press stays in the page. */
function useTo(): (href: string) => { href: string; onClick: (e: MouseEvent<HTMLAnchorElement>) => void } {
  const go = useGo();
  return (href) => ({
    href,
    onClick: (e) => {
      if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      go(href);
    },
  });
}
const nowAt = (on: boolean) => (on ? { current: true, 'aria-current': 'page' as const } : {});

export interface PlacesListProps {
  /** The computer the list starts with, and the ones opened beside it so far. */
  anchor: FilesComputer;
  opened: readonly FilesComputer[];
  computers: FilesComputers;
  /** The computer that is open, its places as the page reads them, and the key of the place that is open. */
  c: FilesComputer;
  read: PlacesRead;
  current: string | undefined;
  /** Folded to a strip; `nav`: the page's two tabs, which the strip carries itself. */
  folded: boolean;
  nav: readonly RailNavItem[];
  /** What each computer has said so far, how the uploads of all of them stand, and where a computer read here says it. */
  told: ReadonlyMap<string, Asked>;
  standing: Standing;
  tell: (a: Asked) => void;
  /** Folds or unfolds; absent where the list has the page to itself. */
  onFold?: () => void;
}

export function PlacesList({ anchor, opened, computers, c, read, current, folded, nav, told, standing, tell, onFold }: PlacesListProps) {
  const t = useStrings(strings);
  const tt = useStrings(transfersStrings);
  const search = useSearch();
  const to = useTo();
  const rows = useMemo(() => {
    const all = computers.rows ?? [];
    // One a link names by id may be past what the page lists of the realm: it stands last.
    return (all.some((x) => x.id === c.id) ? all : [...all, c]).filter((x) => x.id !== anchor.id);
  }, [computers.rows, anchor.id, c]);
  const others = useComputerPlaces(rows);
  const shownOnes = [anchor, ...opened.filter((x) => x.id !== anchor.id)];
  // The row height changes once at most while storage is still being read: until then it stays as it was.
  const listed = shownOnes.map((x) => told.get(x.id));
  const count = listed.reduce((n, a) => n + (a?.places.length ?? 0), 0);
  const settled = listed.every((a) => a && a.state !== 'reading');
  const [brief, setBrief] = useState(false);
  const many = count > FULL_MAX;
  useEffect(() => { if (settled || many) setBrief(many); }, [settled, many]);
  // Where nothing hovers (a touch screen, a phone with the list alone) the second line has no other place to stand.
  const touch = useMedia('(hover: none)');
  const shown: Shown = folded ? 'mark' : brief && onFold && !touch ? 'brief' : 'full';
  // With the page to itself each row leads to another page, and shows it.
  const arrow = onFold ? false : 'always';
  const group = (x: FilesComputer, more: ReactNode = null) => <Group key={x.id} c={x} computers={computers} read={x.id === c.id ? read : undefined} current={x.id === c.id ? current : undefined} shown={shown} arrow={arrow} open={c.id} tell={tell} more={more} />;
  const about = [c, ...rows, anchor].find((x) => x.id === standing.about?.computer) ?? c;
  // Shared folders are the first computer's: they stand under its places, and their line does not change with what is open.
  const shares = told.get(anchor.id)?.shared;
  const sharedWords = shares ? [shares.received ? t('shared.gets', { count: shares.received, name: anchor.name }) : '', shares.given ? t('shared.gives', { count: shares.given, name: anchor.name }) : ''].filter(Boolean).join(', ') : '';
  const share = sharesUiOn() ? (
    <SectionMenuItem {...to(pageHref(searchAt(search, c.id, anchor), 'shared'))} icon="share" chevron={arrow} shown={shown} {...nowAt(current === 'shared')} summary={sharedWords || t('shared.invite')}>
      {t('shared')}
    </SectionMenuItem>
  ) : null;
  return (
    <div className={folded ? s.strip : onFold ? s.places : s.alone} {...(onFold ? {} : { 'data-list-alone': '' })}>
      <Stack gap={folded ? 3 : 5} {...(folded ? { align: 'center' as const } : {})}>
        {folded && onFold ? <IconButton icon="sidebar-left" size="sm" label={t('unfold')} tooltipPlacement="end" onPress={onFold} /> : null}
        {unsent(standing) > 0 ? <div data-uploads=""><UploadsLine standing={standing} about={about} folded={folded} arrow={arrow} open={c.id} /></div> : null}
        <Stack gap={2}>
          {folded ? null : (
            <Row gap={2} align="center" justify="between">
              <span className={s.edge}><RowNote>{anchor.name}</RowNote></span>
              {onFold ? <IconButton icon="sidebar-left" size="sm" label={t('fold')} onPress={onFold} /> : null}
            </Row>
          )}
          {group(anchor, share)}
        </Stack>
        {others.length > 0 ? (
          <Stack gap={2}>
            {folded ? null : <span className={s.edge}><RowNote>{t('list.others')}</RowNote></span>}
            <SectionMenuList role="group" aria-label={t('list.others')}>
              {others.map((p) => {
                const x = p.computer!;
                return (
                  <div key={p.key}>
                    <PlaceRow place={p} c={x} shown={shown} arrow={arrow} open={c.id} current={false} />
                    {shownOnes.some((o) => o.id === x.id) ? <div className={folded ? undefined : s.nested}>{group(x)}</div> : null}
                  </div>
                );
              })}
            </SectionMenuList>
          </Stack>
        ) : null}
        {folded ? (
          <SectionMenuList role="group" aria-label={tt('tabs.label')}>
            {nav.map((x) => <SectionMenuItem key={x.id} {...to(x.href)} icon={x.icon} shown="mark" chevron={false} {...nowAt(x.current === true)} {...(x.mark ? { sign: { icon: 'upload' as const } } : {})}>{x.label}</SectionMenuItem>)}
          </SectionMenuList>
        ) : null}
      </Stack>
    </div>
  );
}

/** One computer's places. It reads them itself unless the page has them already (`read`, for the computer that is open). `more`:
 *  a row about this computer's places as a whole, after them. */
function Group({ c, computers, read: given, current, shown, arrow, open, tell, more }: { c: FilesComputer; computers: FilesComputers; read: PlacesRead | undefined; current: string | undefined; shown: Shown; arrow: Arrow; open: string; tell: (a: Asked) => void; more: ReactNode }) {
  const t = useStrings(strings);
  const ts = useStrings(storageStrings);
  const search = useSearch();
  const to = useTo();
  const own = usePlaces(c, computers, given ? 'nothing' : 'all');
  const read = given ?? own;
  const { asked, here, storage } = read;
  useEffect(() => tell(asked), [tell, asked]);
  const alike = (p: Place) => p.kind === 'storage' && here.some((x) => x !== p && x.name === p.name);
  const stopped = stateOf(c) === 'stopped';
  return (
    <>
      <SectionMenuList role="group" aria-label={c.name}>
        {here.map((p) => <PlaceRow key={p.key} place={p} c={c} shown={shown} arrow={arrow} open={open} current={current === p.key} tail={alike(p)} />)}
        {storage === 'failed' ? <SectionMenuItem icon="reload" shown={shown} summary={ts('held.check')} onClick={read.retry}>{t('unread', { name: c.name })}</SectionMenuItem> : null}
        {more}
        <SectionMenuItem {...to(pageHref(searchAt(search, open, c), 'add'))} icon="plus" chevron={arrow} shown={shown} summary={t('add.note')} {...nowAt(current === 'add')}>{t('add')}</SectionMenuItem>
      </SectionMenuList>
      {/* What brings the storage back; a computer that starts or needs attention says so in the folder beside the list. */}
      {shown !== 'mark' && (storage === 'reading' || stopped) ? <span className={s.edge}><RowNote>{!stopped ? t('reading', { name: c.name }) : isPaused(c) ? ts('paused.body') : t('asleep', { name: c.name })}</RowNote></span> : null}
    </>
  );
}

/** `tail`: another place has the same name, so what tells this one apart stays on the line. */
function PlaceRow({ place: p, c, shown, arrow, open, current, tail = false }: { place: Place; c: FilesComputer; shown: Shown; arrow: Arrow; open: string; current: boolean; tail?: boolean }) {
  const search = useSearch();
  const to = useTo();
  const own = p.kind === 'shared' || (p.kind === 'storage' && p.icon !== 'google');
  const words = tail || p.kind === 'shared' || p.why ? p.loud || p.note : '';
  const sign = signOf(p);
  return (
    <SectionMenuItem
      {...to(placeHref(searchAt(search, open, c), c, p))}
      {...(own ? { monogram: { name: p.name, tintKey: p.tint } } : { icon: p.icon })}
      shown={shown}
      chevron={arrow}
      {...nowAt(current)}
      {...(words ? { tail: words } : {})}
      {...(sign ? { sign } : {})}
      {...(p.loud ? { state: p.loud } : p.note ? { summary: p.note } : {})}
    >
      {p.name}
    </SectionMenuItem>
  );
}

/** The sign of a place that needs the person, or whose files are on their way. The row's line says the same in words. */
function signOf(p: Place): SectionMenuItemProps['sign'] {
  if (p.up.failed) return { icon: 'warn', tone: 'danger' };
  if (p.up.held || p.loud) return { icon: 'warn', tone: 'warn' };
  return p.up.moving || p.up.busy ? { icon: 'upload' } : undefined;
}

/** One line over all places, and only while files wait or did not get through: how many, and where. It leads to where something can
 *  be done: the one place it is about; for more than one, or for files whose storage is gone, everything that waits on the first
 *  computer (`about`); and Transfers for what this browser was sending to a folder of the computer's own. */
export function UploadsLine({ standing: u, about, folded, arrow, open }: { standing: Standing; about: FilesComputer; folded: boolean; arrow: Arrow; open: string }) {
  const t = useStrings(strings);
  const search = useSearch();
  const to = useTo();
  const list = useNames();
  const where = list(u.where.map((x) => (x.place === undefined ? x.computer : t('up.at', { place: x.place, name: x.computer }))));
  const first = u.about?.place;
  const key = first === null || (first?.kind === 'storage' && u.where.length > 1) ? WAITING : first?.kind === 'storage' ? first.key : null;
  const href = key !== null ? pageHref(searchAt(search, open, about), key) : tabHref(search, 'transfers');
  return (
    <SectionMenuItem {...to(href)} icon="warn" iconTone={u.failed ? 'danger' : 'warn'} chevron={arrow} shown={folded ? 'mark' : 'full'} {...(where ? { summary: where } : {})}>
      {uploadWords(t, u)}
    </SectionMenuItem>
  );
}
