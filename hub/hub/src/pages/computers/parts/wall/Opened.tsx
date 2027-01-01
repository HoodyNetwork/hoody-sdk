// An opened computer in the browser: the Hub's one page head, then its tabs over the whole width. It takes what the kit's
// DetailPage takes, so DetailView describes the computer once and the terminal keeps the kit's own page.
import { Button, LinkButton, Tabs, useGo, useMedia, useSearchParam, useStrings, type DetailPage } from '@kit';
import { PageLead } from '@kit/look';
import { NamedMenu } from '@kit/overlays/NameMenu';
import { createContext, useContext, useEffect, type ComponentProps } from 'react';
import { arrangeTabs, keepSlot } from '../../../../kit/layouts/annotate';
import { PLACES, placeOf, type PlaceId } from '../inside/places';
import strings from '../../strings.en.json';
import s from './wall.module.css';

/** What the opened computer has beside its places: a desktop, the address of its files on the Files page, its state in a word. */
export const OpenedThings = createContext<{ desktop: boolean; files: string | null; state?: string | undefined }>({ desktop: false, files: null });

export function Opened({ header, menu, menuLabel, notice, arrangement, blocks, tabs, tabParam = 'tab' }: ComponentProps<typeof DetailPage>) {
  const t = useStrings(strings);
  const things = useContext(OpenedThings);
  const go = useGo();
  const name = typeof header.title === 'string' ? header.title : '';
  const main = header.primary;
  const narrow = useMedia('(width < 768px)');
  const [tab, setTab] = useSearchParam(tabParam);
  const place = placeOf(tab);
  const words = { overview: t('tab.overview'), programs: t('place.programs'), access: t('place.access'), storage: t('place.storage'), settings: t('place.settings'), desktop: t('tab.desktop') };
  const all = arrangeTabs(tabs, arrangement) ?? [];
  const took = place === 'desktop' ? ['desktop'] : PLACES.find((p) => p.id === place)?.took ?? [];
  const open = all.find((x) => took.includes(x.id));
  // An address from before (?tab=run, ports, backups) becomes its place's own, so the menu marks the right row.
  const old = tab === 'run' || tab === 'ports' || tab === 'backups';
  useEffect(() => {
    if (old) setTab(place === 'overview' ? undefined : place, { replace: true });
  }, [old, place, setTab]);
  const items = [
    ...PLACES.map(({ id, took: ids }) => {
      const warn = all.find((x) => ids.includes(x.id) && x.warn)?.warn;
      return { id: id as PlaceId | 'desktop', label: words[id], ...(warn ? { warn } : {}) };
    }),
  ];
  // The menu has the desktop and the files as rows of their own. This row stands only where the menu shows none, so it has
  // them too: the desktop right after the Overview, Files as a link at the end. It leads on to the Files page, and as a tab
  // the arrow keys on their way to the next place would open it.
  const own = things.desktop || place === 'desktop' ? [{ id: 'desktop' as const, label: words.desktop }] : [];
  const row = [...items.slice(0, 1), ...own, ...items.slice(1)];
  const press = (id: string) => setTab(id === 'overview' ? undefined : id);
  // On a phone the row has no room for it: there Files is the first entry of the computer's "...".
  const { files } = things;
  const entries = [...(files && narrow ? [{ id: 'files', label: t('goto.files'), icon: 'files' as const, onAction: () => go(files) }] : []), ...(menu ?? [])];
  // The keyboard reaches a piece that had no room, and the line shows it then; when the focus leaves, its start is back.
  const line = <span className={s.line} data-press-room="" onBlur={(e) => { e.currentTarget.scrollTop = 0; }}>{header.meta}{header.subtitle}</span>;
  // The press that opened it is gone with the list: the keyboard goes on at the name, never at the page's top.
  useEffect(() => {
    if (document.activeElement === null || document.activeElement === document.body) document.querySelector<HTMLElement>('[data-hub-title]')?.focus({ preventScroll: true });
  }, [name]);
  return (
    <>
      <PageLead
        title={name}
        mark={header.leading}
        why={line}
        more={
          <>
            {/* On a phone the menu stands alone here: beside anything else the head folds both behind a second "...". */}
            {narrow && !main ? null : header.actions}
            {entries.length ? <NamedMenu items={entries} label={menuLabel} about={{ name, sign: 'computer', ...(things.state ? { fact: things.state } : {}) }} /> : null}
          </>
        }
        short={main?.icon === 'terminal' ? t('program.terminal') : main?.label} shortStays
        action={main ? (
          <Button
            variant={header.primaryQuiet ? 'secondary' : 'primary'}
            {...(main.icon ? { icon: main.icon } : {})}
            busy={main.busy ?? false}
            isDisabled={main.isDisabled ?? false}
            {...(main.isDisabled && main.disabledReason ? { disabledReason: main.disabledReason } : {})}
            onPress={main.onPress}
          >
            {main.label}
          </Button>
        ) : narrow ? header.actions : undefined}
      />
      {narrow ? <div className={s.phoneLine}>{line}</div> : null}
      {keepSlot(notice, 'notice', arrangement, blocks)}
      {/* The five places, also where the left menu has rows for some of them. */}
      <div className={s.placeTabs}>
        <Tabs onPage items={row} value={place} onChange={press} label={name} sticky end={things.files && !narrow ? <LinkButton size="sm" variant="ghost" href={things.files}>{t('goto.files')}</LinkButton> : undefined} />
      </div>
      <div className={s.tabBody} role="region" aria-label={words[place]} data-head-main="" key={open?.id}>{open?.content}</div>
    </>
  );
}
