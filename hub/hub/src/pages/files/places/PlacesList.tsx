// The list of places: a line over it while files wait or did not get through somewhere, and none while nothing needs the person;
// then the first computer (the one in the top bar) with everything that holds files on it and the way to add one, then the other
// computers and what they share. What is open changes nothing in it but the mark on its row: a computer that is opened shows its own
// places under its name, and keeps them while the page is open, so every place stays where it was.
//   A rail row keeps its detail in a tip and its state at the end. On touch screens the detail stays under the name.
//   A press goes to the files, or to the place's page when its files can't be opened now. Where the list has the page to itself (a
// phone) every row that leads somewhere has an arrow, and the page scrolls it to its last row.
import { IconButton, PixelSign, Row, RowNote, SectionMenuItem, SectionMenuList, Stack, useGo, useMedia, useSearch, useShutErrors, useStrings, type SectionMenuItemProps } from '@kit';
import { useEffect, useMemo, type MouseEvent, type ReactNode } from 'react';
import { StorageMark } from '@kit/data/StorageMark';
import { isPaused, stateOf, type FilesComputer, type FilesComputers } from '../data';
import { sharesUiOn } from '../shares/flag';
import storageStrings from '../storage/strings.en.json';
import { WAITING, pageHref, placeHref, searchAt, tabHref, unsent, type Asked, type Place, type Standing } from './places.pure';
import { uploadWords, useComputerPlaces, useNames, usePlaces, type PlacesRead } from './usePlaces';
import strings from './strings.en.json';
import s from './places.module.css';

type Shown = 'full' | 'brief' | 'mark';
/** Whether a row that leads somewhere shows it (the kit's `chevron`). */
type Arrow = 'always' | false;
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
  /** Only the local rail can fold to a strip. */
  folded: boolean;
  hosted?: boolean;
  /** What each computer has said so far, how the uploads of all of them stand, and where a computer read here says it. */
  told: ReadonlyMap<string, Asked>;
  standing: Standing;
  tell: (a: Asked) => void;
  /** What stands beside the list says itself why this computer could not be read. */
  noticed: boolean;
  /** Folds or unfolds; absent where the list has the page to itself. */
  onFold?: () => void;
}

export function PlacesList({ anchor, opened, computers, c, read, current, folded, hosted, told, standing, tell, noticed, onFold }: PlacesListProps) {
  const t = useStrings(strings);
  const search = useSearch();
  const to = useTo();
  const rows = useMemo(() => {
    const all = computers.rows ?? [];
    // One a link names by id may be past what the page lists of the realm: it stands last.
    return (all.some((x) => x.id === c.id) ? all : [...all, c]).filter((x) => x.id !== anchor.id);
  }, [computers.rows, anchor.id, c]);
  const others = useComputerPlaces(rows);
  const shownOnes = [anchor, ...opened.filter((x) => x.id !== anchor.id)];
  // Where nothing hovers (a touch screen, a phone with the list alone) the second line has no other place to stand.
  const touch = useMedia('(hover: none)');
  const shown: Shown = folded ? 'mark' : (hosted || onFold) && !touch ? 'brief' : 'full';
  // With the page to itself each row leads to another page, and shows it.
  const arrow = hosted || onFold ? false : 'always';
  const group = (x: FilesComputer, more: ReactNode = null) => <Group key={x.id} c={x} computers={computers} read={x.id === c.id ? read : undefined} current={x.id === c.id ? current : undefined} shown={shown} arrow={arrow} open={c.id} tell={tell} noticed={noticed} more={more} />;
  const about = [c, ...rows, anchor].find((x) => x.id === standing.about?.computer) ?? c;
  // Shared folders are the first computer's: they stand under its places, and their line does not change with what is open.
  const shares = told.get(anchor.id)?.shared;
  const sharedWords = shares ? [shares.received ? t('shared.gets', { count: shares.received, name: anchor.name }) : '', shares.given ? t('shared.gives', { count: shares.given, name: anchor.name }) : ''].filter(Boolean).join(', ') : '';
  const share = sharesUiOn() ? (
    <SectionMenuItem {...to(pageHref(searchAt(search, c.id, anchor), 'shared'))} pixel="share" chevron={arrow} shown={shown} {...nowAt(current === 'shared')} summary={sharedWords || t('shared.invite')}>
      {t('shared')}
    </SectionMenuItem>
  ) : null;
  return (
    <div className={folded ? s.strip : onFold ? s.places : s.alone} {...(hosted || onFold ? {} : { 'data-list-alone': '' })}>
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
      </Stack>
    </div>
  );
}

/** One computer's places. It reads them itself unless the page has them already (`read`, for the computer that is open). `more`:
 *  a row about this computer's places as a whole, after them. */
function Group({ c, computers, read: given, current, shown, arrow, open, tell, noticed, more }: { c: FilesComputer; computers: FilesComputers; read: PlacesRead | undefined; current: string | undefined; shown: Shown; arrow: Arrow; open: string; tell: (a: Asked) => void; noticed: boolean; more: ReactNode }) {
  const t = useStrings(strings);
  const ts = useStrings(storageStrings);
  const search = useSearch();
  const to = useTo();
  const own = usePlaces(c, computers, given ? 'nothing' : 'all');
  const read = given ?? own;
  const { asked, here, storage } = read;
  // Access rules that keep the Hub out: where the notice stands beside the list, it says so. Once they let it in the storage is read again.
  const [shut] = useShutErrors([storage === 'failed' ? read.error : null], read.retry);
  const said = !!shut && !!given && noticed;
  useEffect(() => tell(asked), [tell, asked]);
  const alike = (p: Place) => p.kind === 'storage' && here.some((x) => x !== p && x.name === p.name);
  const stopped = stateOf(c) === 'stopped';
  return (
    <>
      <SectionMenuList role="group" aria-label={c.name}>
        {here.map((p) => <PlaceRow key={p.key} place={p} c={c} shown={shown} arrow={arrow} open={open} current={current === p.key} tail={alike(p)} />)}
        {storage === 'failed' && !said ? <SectionMenuItem icon="reload" shown={shown} summary={ts('held.check')} onClick={read.retry}>{t('unread', { name: c.name })}</SectionMenuItem> : null}
        {/* Both stand after the storage, so they come with it: a row a person aims at doesn't move down. */}
        {storage === 'reading' ? null : more}
        {storage === 'reading' ? null : <SectionMenuItem {...to(pageHref(searchAt(search, open, c), 'add'))} icon="plus" chevron={arrow} shown={shown} summary={t('add.note')} {...nowAt(current === 'add')}>{t('add')}</SectionMenuItem>}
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
  const pixel: SectionMenuItemProps['pixel'] = p.kind === 'top' ? 'disk' : p.kind === 'home' ? 'homefolder' : p.kind === 'computer' ? 'computer' : undefined;
  const words = p.loud || (tail || p.kind === 'computer' || p.kind === 'shared' || p.why || p.up.moving || p.up.busy ? p.note : '');
  const sign = signOf(p);
  return (
    <SectionMenuItem
      {...to(placeHref(searchAt(search, open, c), c, p))}
      {...(p.kind === 'storage' ? { figure: <StorageMark kind={p.backend?.type ?? ''} size={20} /> } : p.kind === 'shared' ? { figure: <PixelSign name="folder" size={20} /> } : {})}
      {...(pixel ? { pixel } : own ? { monogram: { name: p.name, tintKey: p.tint } } : { icon: p.icon })}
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
