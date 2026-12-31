// The menu's area "Files": the computers with their places below them, moving files, and the files last used in a chat. The
// places are the Files page's own list (pages/files/menu.tsx), read only while this area is shown and their computer is open.
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { computerHandle, useCore } from '@core';
import { lazyPanel, maskId, PixelSign, useGo, type PixelSignName } from '@kit';
import { AreaGroup } from '@kit/layouts/AreaGroup';
import { readChooserMemory, watchChooserMemory } from '@kit/pickers/fileChooser';
import { AlikeName } from '@kit/data/AlikeName';
import { useComputerStateSays } from '@kit/data/ComputerRow.pure';
import { StorageMark } from '@kit/data/StorageMark';
import { usePagesOf } from '@kit/pick/usePagesOf';
import { useStrings } from '@kit/strings';
import type { FilePlacesProps, MenuPlace } from '../pages/files/menu';
import { THINGS_MAX } from './areas';
import { isFailed, rowStateOf, Square } from './AreasComputers';
import { loadsWith } from './areaPreload';
import { Few } from './AreasNew';
import { Group, Quiet, Row, useMenu } from './AreasRow';
import { shownStateOf, useComputerLight, useShellData, type ShellComputer } from './context';
import { ComputerHover } from './rowActions/ComputerHover';
import { useDots } from './rowActions/useDots';
import menuWords from './areas.strings.en.json';
import own from './areasThings.strings.en.json';
import strings from './strings.en.json';
import s from './AreasMenu.module.css';

const FILES = '/files';
/** About how many letters of a computer's name have room beside its flag, lamp and arrow. */
const HOLDS = 15;

// Each chooser keeps its own newest-first list, without timestamps across choosers.
function useChosen(source: string) {
  const [files, setFiles] = useState(() => readChooserMemory(source).files);
  useEffect(() => {
    const stop = watchChooserMemory(source, (memory) => setFiles(memory.files));
    setFiles(readChooserMemory(source).files);
    return stop;
  }, [source]);
  return files;
}

/** The files last given to a chat or a Bot, on computers the shell still lists. */
function useLastFiles() {
  const core = useCore();
  const { computers } = useShellData();
  const ai = useChosen('ai-attach');
  const bots = useChosen('bot-attach');
  if (!core.account || core.loggingOut) return [];
  const seen = new Set<string>();
  const mixed = ai.flatMap((file, i) => (bots[i] ? [file, bots[i]] : [file])).concat(bots.slice(ai.length));
  return mixed.flatMap(({ computer, path }) => {
    const c = computers.find((row) => row.id === computer?.id);
    const cut = path.lastIndexOf('/');
    const file = path.slice(cut + 1);
    if (!c || !file || /[\uD800-\uDFFF]/u.test(path)) return [];
    const at = cut > 0 ? '/' + path.slice(0, cut) : '/';
    const params = new URLSearchParams({ computer: computerHandle(c), cid: c.id, path: at });
    const folder = FILES + '?' + params.toString();
    params.set('select', file);
    params.set('open', 'preview');
    const href = FILES + '?' + params.toString();
    if (seen.has(href)) return [];
    seen.add(href);
    return [{ href, folder, file, at, cid: c.id, on: c.name, name: file.replace(/[0-9a-f]{24}/gi, maskId) }];
  }).slice(0, THINGS_MAX);
}

/** Nothing used yet: no group at all. */
function LastUsed() {
  const t = useStrings(strings);
  const a = useStrings(own);
  const { path, search } = useMenu();
  const files = useLastFiles();
  const pages = usePagesOf();
  const go = useGo();
  if (!files.length) return null;
  return (
    <Group title={a('used')}>
      {files.map((f) => (
        <Row key={f.href} id={'file/' + f.href} name={f.name} sub={f.on} card={{ kind: 'file', name: f.name, line: f.at.replace(/[0-9a-f]{24}/gi, maskId), facts: [{ label: a('card.computer'), value: f.on, href: pages.computer({ id: f.cid, name: f.on }) }] }} href={f.href} face={<PixelSign name="folder" size={20} />}
          current={path === FILES && search.cid === f.cid && search.path === f.at && search.select === f.file}
          menu={[
            { id: 'folder', label: t('nav.folder'), icon: 'files', onAction: () => go(f.folder) },
            { id: 'copy', label: a('files.copyPath'), icon: 'copy', copy: (f.at === '/' ? '/' : f.at + '/') + f.file, onAction: () => undefined },
          ]} />
      ))}
    </Group>
  );
}

const SIGN: Readonly<Record<MenuPlace['kind'], PixelSignName>> = { home: 'homefolder', top: 'disk', storage: 'drive', shared: 'folder', computer: 'computer', page: 'share', add: 'folder', transfers: 'signal', pc: 'laptop' };
const NO_SEARCH: Readonly<Record<string, string>> = {};
const load = Object.values(import.meta.glob<{ FilePlaces: (props: FilePlacesProps) => ReactNode }>('../pages/files/menu.tsx'))[0];
// A part the menu is whole without: Files' own page says it when its code does not arrive.
const Places = load && lazyPanel(load, 'FilePlaces', { failed: 'nothing' });
if (Places) loadsWith('files', Places.preload);
/** What stands below a computer. */
const ON_IT: readonly MenuPlace['kind'][] = ['home', 'top', 'storage', 'shared', 'page', 'add'];

/** Tells the parent that its rows are in sight. */
function InSight({ say }: { say: (on: boolean) => void }) {
  useLayoutEffect(() => {
    say(true);
    return () => say(false);
  }, [say]);
  return null;
}

/** A computer as a parent: its name leads to its files, its arrow folds its places. The open one starts open; what the person
 *  folded or opened stays so. The mark of the open page is on the place, and on the parent while that is folded away. */
function Parent({ computer: c, href, first, marked, children }: { computer: ShellComputer; href: string; first: boolean; marked: boolean; children: ReactNode }) {
  const m = useStrings(menuWords);
  const menu = useMenu();
  const says = useComputerStateSays();
  const [seen, setSeen] = useState(false);
  const shown = shownStateOf(c);
  const runs = shown === 'running';
  const light = useComputerLight()(shown, c.id);
  const face = <Square color={c.color} off={!!shown && !runs} />;
  const dots = useDots(c.id, c.name, face);
  const { computers } = useShellData();
  return (
    <AreaGroup id={'menu.files.' + c.id} name={c.name} shown={<AlikeName name={c.name} all={computers.map((x) => x.name)} holds={HOLDS} />} face={face} flag={c.flag} asList first={first} dots={dots}
      around={(head) => <ComputerHover id={c.id} name={c.name}>{head}</ComputerHover>}
      lamp={light === 'running' ? 'working' : isFailed(c) ? 'failed' : undefined} lampLabel={light && says(light)}
      mark={light === 'silent' ? <span className={s.state} data-state="unsure" role="img" aria-label={says(light)} /> : undefined}
      link={{ href, onPress: (e) => menu.go(href, e), current: marked && !seen, arrow: m('partsOf', { name: c.name }) }}>
      <InSight say={setSeen} />
      {children}
    </AreaGroup>
  );
}

export function FilesArea() {
  const a = useStrings(own);
  const { path, search } = useMenu();
  const here = path === FILES;
  const { computers, computersRead } = useShellData();
  const says = useComputerStateSays();
  const at = here ? search : NO_SEARCH;
  const of = (places: readonly MenuPlace[], on: string, kinds = ON_IT) => places.filter((p) => kinds.includes(p.kind)).map((p) => (p.kind === 'add' ? <Quiet key={p.key} name={p.name} href={p.href} current={here && p.current} /> :
    <Row key={p.key} id={'place/' + on + '/' + p.key} name={p.name} href={p.href}
      face={p.service ? <StorageMark kind={p.service} size={20} /> : <PixelSign name={SIGN[p.kind]} size={20} />}
      current={here && p.current} state={p.loud ? 'waits' : undefined} word={p.loud} tip={p.loud ?? p.note} more={p.more} />
  ));
  // With no computer, in the account or in this realm, there is no place to list: one sentence, so the column is not only a title.
  if (!computersRead && !computers.length) return <Group none={a('files.none')} />;
  if (!Places) return <LastUsed />;
  return <>
    <Places search={at} draw={(places, _, openId) => {
      const others = places.filter((p) => p.kind === 'computer');
      const move = <Group title={a('files.move')}>{of(places, '', ['transfers', 'pc'])}</Group>;
      // One computer: nothing to tell apart, so its places stand alone.
      if (!others.length) return <><Group>{of(places, openId)}</Group>{move}</>;
      const mine = places.filter((p) => ON_IT.includes(p.kind));
      // In the Hub's own order, so a computer stays where it is when another one is opened. One that does not run has nothing
      // to open: it is a row without an arrow, after the others.
      const rows = computers.flatMap((c) => {
        const open = c.id === openId;
        const p = open ? { href: mine[0]?.href ?? FILES, current: mine.some((x) => x.current) } : others.find((x) => x.key === 'c:' + c.id);
        return p ? [{ c, open, href: p.href, current: here && p.current, parent: open || shownStateOf(c) === 'running' }] : [];
      });
      const off = rows.filter((r) => !r.parent);
      return <>
        <div className={s.tree} data-places="">{rows.filter((r) => r.parent).map(({ c, open, href, current }) => (
          <Parent key={c.id} computer={c} href={href} first={open} marked={current}>
            {open ? of(places, c.id) : <Places search={at} other={c.id} draw={(theirs, _name, id) => (id === c.id ? of(theirs, id) : null)} />}
          </Parent>
        ))}</div>
        {off.length > 0 && <Group><Few rows={off} open={(r) => r.current}>{({ c, href, current }) => {
          const shown = shownStateOf(c);
          return <Row key={c.id} id={'place/c:' + c.id} computer={c.id} name={c.name} shown={<AlikeName name={c.name} all={computers.map((x) => x.name)} holds={HOLDS} />} href={href} face={<Square color={c.color} off={!!shown} />} flag={c.flag} place={c.place} state={rowStateOf(c)} word={shown && says(shown)} current={current} />;
        }}</Few></Group>}
        {move}
      </>;
    }} />
    <LastUsed />
  </>;
}