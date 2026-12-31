import { useEffect, useMemo, useRef, useState } from 'react';
import { BOARD_BROWSER_IDS, fixtureModeActive, useComputersAll, useCore } from '@core';
import {
  Button, ComputerRequired, Dialog, Drawer, ErrorState, Faq, FormSection, FreePlanAvailability, Notice, NumberField, RowNote,
  Skeleton, TextButton, formatElapsed, noServerYet, useComputerChoice, useGo, usePageLink, useSearchParam, useServerStep, useStrings, useWindow, type ComputerChoice,
} from '@kit';
import { Area, Areas, LookPage, PageLead, Term } from '@kit/look';
import { ComputerPick, PickField } from '../../kit/pick';
import type { ComputerChoiceRow } from '../../kit/pickers/computerChoice';
import { BrowserStartForm } from '../board/browserShare';
import { useStoredBoards } from '../board/data';
import { isProgramTile } from '../board/model/boards';
import { links } from '../computers/links';
import { usePitched } from '../noserver/links';
import { BrowserPitch } from './BrowserPitch';
import { check, checkAll, glanceAll, useShelf } from './data';
import { useLooks } from './farm';
import { pageFaq } from './faq';
import { address, byDoing, doingOf, keyOf, machine, numbersToAsk, selection, validIndex, type Address, type Item, type Machine, type OnBoard } from './logic';
import { useStanding } from './standing';
import { StartMany } from './StartMany';
import { Wall } from './Wall';
import { browserLink } from './links';
import { BrowserRows } from './BrowserRows';
import { About, Inside, Stage, Say } from './Stage';
import { RowWindows } from './RowWindows';
import { Beside } from './agent/Beside';
import strings from './strings.en.json';
import s from './browser.module.css';

/** The page asks at most this many addresses by itself; Reload asks the same ones again. */
const FIRST_READS = 96;
/** A browser's number is its name: 7500, never 7,500. */
const PLAIN = { useGrouping: false, maximumFractionDigits: 0 } as const;
const NO_ROWS: readonly Item[] = [];

/** The computer list's own row where it names itself, for its place and colour; else what this page knows of the computer. */
function listed(raw: object | undefined, computer: { id: string; name: string }): ComputerChoiceRow {
  return raw && 'id' in raw && typeof raw.id === 'string' && 'name' in raw && typeof raw.name === 'string' ? raw as ComputerChoiceRow : computer;
}

function countryOf(raw: object | undefined): string | null {
  const server = raw && 'server' in raw ? raw.server : null;
  return server && typeof server === 'object' && 'country' in server && typeof server.country === 'string' ? server.country : null;
}

export default function Browsers() {
  const { gen } = useCore();
  return <BrowsersPage key={gen} />;
}

function BrowsersPage() {
  const t = useStrings(strings);
  const go = useGo();
  const computers = useComputersAll();
  const choice = useComputerChoice();
  const current = useCore().target?.container.id;
  const standing = useStanding(computers);
  const machines = useMemo(() => computers.rows?.flatMap(machine) ?? [], [computers.rows]);
  const shelf = useShelf();
  const boards = useStoredBoards();
  const [sel] = useSearchParam('sel');
  // Reached from one computer, the page shows that one's browsers. A computer that is not in the list limits nothing.
  const [onlyId, setOnly] = useSearchParam('computer');
  const only = sel ? undefined : machines.find(c => c.id === onlyId);
  const [win, setWin] = useSearchParam('win');
  const [start, setStart] = useWindow('start');
  const [lookup, setLookup] = useWindow('number');
  const computerLink = usePageLink('computers');
  // No server in the account and none on its way: the page's one button is the way to a server.
  const pitched = usePitched();
  const noServer = noServerYet(useServerStep()?.mode) || pitched !== null;
  const [withOptions, setWithOptions] = useState(false);
  useEffect(() => { if (!start) setWithOptions(false); }, [start]);

  // The browser numbers the saved Boards hold, with the first Board each stands on.
  const onBoards = useMemo(() => {
    const map = new Map<string, { index: number; board: OnBoard }[]>();
    for (const board of boards?.boards ?? []) for (const tile of Object.values(board.tiles)) {
      if (!isProgramTile(tile) || tile.program !== 'browser' || !validIndex(tile.session)) continue;
      const list = map.get(tile.computer) ?? [];
      if (!list.some(row => row.index === tile.session)) list.push({ index: tile.session, board: { id: board.id, name: board.name } });
      map.set(tile.computer, list);
    }
    return map;
  }, [boards]);

  const rows = useMemo(() => machines.flatMap((computer): Item[] => {
    const raw = computers.rows?.find(row => row.id === computer.id);
    const host = choice(listed(raw, computer));
    const boardsOf = onBoards.get(computer.id) ?? [];
    const known = new Map([...shelf.values()].flatMap(entry => entry.computer.id === computer.id
      ? [[entry.index, entry.session?.state === 'stopped' ? 'off' : entry.session ? 'on' : undefined] as const] : []));
    // The sample answers every number of a computer alike, so there one number is one browser.
    const numbers = new Set([...(fixtureModeActive() ? [1] : numbersToAsk(n => known.get(n))), ...boardsOf.map(row => row.index), ...known.keys()]);
    const wanted = Number(sel?.split(':').at(-1));
    if (validIndex(wanted) && selection({ computer, index: wanted }) === sel) numbers.add(wanted);
    return [...numbers].sort((a, b) => a - b).map(index => {
      const at = { computer, index };
      const available = computer.status === 'running' && standing.has(computer.id) && !!computer.server_name;
      const entry = available ? shelf.get(keyOf(at)) : undefined;
      const session = entry?.error ? undefined : entry?.session;
      // A computer that doesn't run says what it does instead: starting, paused and failed are not "off".
      const [tone, word, rank] = !available ? [host.shown === 'failed' ? 'bad' : host.shown === 'starting' ? 'soon' : 'off', 'unavailable', 5] as const
        : entry?.hold ? ['unsure', 'unknown', 0] as const
        : session?.handoff ? ['wait', session.handoff.challenge ? 'captcha' : 'person', 0] as const
        : entry?.error ? ['unsure', 'unread', 2] as const
        : session ? [session.state === 'running' ? 'on' : session.state === 'stopped' ? 'off' : 'soon', session.state, session.state === 'stopped' ? 3 : 1] as const
        : ['off', 'checking', 2] as const;
      return {
        ...at, id: selection(at), host, country: countryOf(raw), entry, available, tone, rank, state: !available && computer.status !== 'running' && host.state ? host.state : t(word),
        site: entry?.tabs?.find(tab => tab.active)?.site ?? '',
        time: session?.state === 'running' && session.seconds != null ? formatElapsed(session.seconds) : '',
        board: boardsOf.find(row => row.index === index)?.board,
      };
    });
  }).sort((a, b) => a.rank - b.rank), [machines, computers.rows, standing, shelf, onBoards, sel, choice, t]);

  // Read once, when an address first shows. A passive read: it never starts a browser.
  const asked = useRef(new Set<string>());
  useEffect(() => {
    const next: Address[] = [];
    for (const row of rows) {
      const key = keyOf(row);
      if (!row.available || asked.current.has(key) || (asked.current.size >= FIRST_READS && row.id !== sel)) continue;
      asked.current.add(key);
      if (!row.entry) next.push(row);
    }
    if (next.length) void glanceAll(next);
  }, [rows, sel]);

  const on = rows.filter(row => row.available);
  const here = (row: Item) => !only || row.computer.id === only.id;
  const reading = on.some(row => !row.entry && here(row));
  // The wall: what runs, what waits for the person first. A number where nothing runs is no browser.
  const live = on.filter(row => row.entry && doingOf(row) !== 'off' && here(row)).sort(byDoing);
  // What the page knows beside it: a number that stands on a Board, was opened, or the first of a computer.
  const rest = rows.filter(row => here(row) && !live.includes(row) && (row.index === 1 || row.board || row.id === sel));
  // Not under an open window: it works on the browser as it was when it opened, and its lists would load again.
  useLooks(win ? NO_ROWS : live);
  const shownId = sel;
  const selected = rows.find(row => row.id === shownId);
  // Opened large, a browser shows its tabs and name too. Asking them counts as use, so only then. After an answer that failed
  // the person asks again ("Check again"), else this would ask without end.
  const bare = selected?.available && selected.entry?.session?.state === 'running' && (!selected.entry.tabs || selected.entry.name === undefined) && !selected.entry.session.handoff
    && !selected.entry.session.attached && !selected.entry.reading && !selected.entry.partial && !selected.entry.error ? selected : undefined;
  const bareKey = bare && keyOf(bare);
  useEffect(() => {
    if (bare) void check(bare);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each browser opened without its tabs
  }, [bareKey]);

  // A window belongs to one browser and one run of it. Another choice or a restart closes it.
  const rowWindow = win && win !== 'start' && win !== 'number' ? win : undefined;
  const generation = selected?.entry?.session?.generation ?? undefined;
  const bound = useRef<{ window: string; key: string; generation: string | undefined } | null>(null);
  useEffect(() => {
    if (!rowWindow) { bound.current = null; return; }
    const prior = bound.current;
    const key = shownId ?? '';
    if (prior?.window === rowWindow && ((prior.key && prior.key !== key) || (prior.generation && prior.generation !== generation))) {
      bound.current = null;
      setWin(undefined, { replace: true, gone: true });
      return;
    }
    bound.current = { window: rowWindow, key, generation };
  }, [rowWindow, shownId, generation, setWin]);

  const openWindow = (name: string) => {
    if (selected) go(browserLink(selected.id) + '&win=' + name);
  };
  const reload = () => {
    computers.retry();
    void (selected?.available ? checkAll([selected]) : glanceAll(on.slice(0, FIRST_READS)));
  };
  const running = machines.filter(c => c.status === 'running' && c.server_name && standing.has(c.id));
  // An opened browser has its own yellow button once it waits for the person (agent/Control.tsx).
  const newBrowser = <Button variant={sel ? 'secondary' : 'primary'} icon="plus" onPress={() => setStart(true)} isDisabled={!running.length} disabledReason={t('needsComputer')}>{t('start')}</Button>;
  const toComputers = computerLink?.kind === 'hub' ? <Button onPress={() => go(links.list)}>{t('computers')}</Button> : undefined;

  const { items } = pageFaq(t);
  const loading = !computers.rows && !computers.error;
  let body;
  if (computers.error && !computers.rows) body = <Area title={t('all')} sign="web"><ErrorState error={computers.error} onRetry={computers.retry} /></Area>;
  else if (loading) body = <Areas><Area title={t('title')} sign="web"><Skeleton rows={8} /></Area><Area title={t('all')} sign="list"><Skeleton rows={4} /></Area></Areas>;
  else if (!on.length && !sel) body = <BrowserPitch before={<Area title={t('title')} sign="web" flush>{machines.length
    ? <FreePlanAvailability icon="programs" title={t('needsComputer')} body={t('intro')}><Say picture title={t('needsComputer')} why={t('empty')} action={toComputers} /></FreePlanAvailability>
    : <ComputerRequired inline state="none" title={t('needsComputer')} />}</Area>} />;
  else if (!sel) body = (
    <>
      <Wall key={only?.id ?? 'all'} rows={live} reading={reading} on={only ? running.find(c => c.id === only.id) : running.find(c => c.id === current) ?? running[0]}lookup={() => setLookup(true)} reload={reload} />
      {rest.length > 0 && !reading && <BrowserRows rows={rest} selected={undefined} lookup={() => setLookup(true)} reload={reload} reading={false} />}
    </>
  );
  else body = (
    <>
      <Beside key={selected?.id ?? 'none'} at={selected}><Stage at={selected} missing={!!sel && !selected && !computers.loading} openWindow={openWindow} start={() => setStart(true)} /></Beside>
      {selected && <Inside at={selected} openWindow={openWindow} />}
      {selected && <About at={selected} />}
    </>
  );
  return (
    <LookPage>
      <PageLead title={t('title')} why={<>{t('farmWhyNone')} <Term tip={t('endsWhy')}>{t('ends')}</Term></>} sign="window"
        more={sel ? <Button icon="arrow-left" chip={false} onPress={() => go('/browsers')}>{t('toWall')}</Button>
          : only ? <Button icon="x" chip={false} aria-label={t('onlyOff', { name: only.name })} onPress={() => setOnly(undefined, { gone: true })}>{t('only', { name: only.name })}</Button> : undefined} action={noServer ? undefined : newBrowser} />
      {computers.failed && computers.rows && <Notice level="warn">{t('listOld')} <TextButton onPress={computers.retry}>{t('again')}</TextButton></Notice>}
      {body}
      <Faq faq={{ items }} titleLevel={2} />
      {selected && rowWindow && <RowWindows key={selected.id + rowWindow} at={selected} window={rowWindow}
        sources={rows.flatMap(row => row.entry && row.id !== selected.id ? [row.entry] : [])} />}
      {start && !withOptions && running.length > 0 && <StartMany machines={running} rows={rows} initial={only?.id ?? current} close={() => setStart(false)} options={() => setWithOptions(true)} />}
      {/* With no server the page itself says what is needed: a window over it could start nothing. */}
      {!noServer && ((start && (withOptions || !running.length)) || lookup) && <Choose key={start ? 'start' : 'number'} start={start} machines={running} choices={machines.map(c => choice(listed(computers.rows?.find(row => row.id === c.id), c)))}
        initial={selected?.computer.id ?? only?.id ?? current} close={start ? setStart : setLookup} />}
    </LookPage>
  );
}

function Choose({ start, machines, choices, initial, close }: {
  start: boolean; machines: Machine[]; choices: ComputerChoice[]; initial: string | undefined; close: (open: boolean) => void;
}) {
  const t = useStrings(strings);
  const go = useGo();
  const shelf = useShelf();
  const [picked, pick] = useState<string>();
  const [dirty, setDirty] = useState(false);
  const [number, setNumber] = useState(1);
  const id = picked ?? (machines.some(c => c.id === initial) ? initial : machines[0]?.id);
  useEffect(() => {
    if (id && !picked) pick(id);
  }, [id, picked]);
  const computer = machines.find(c => c.id === id);
  const choose = <PickField label={t('computer')}>{field => <ComputerPick {...field} value={computer?.id} isDisabled={dirty} onChange={pick}
    computers={choices.map(c => machines.some(m => m.id === c.id) ? c : { ...c, disabledReason: c.running === false && c.state ? c.state : t('unavailable') })} />}</PickField>;
  const open = (index: number) => {
    if (!computer || !validIndex(index)) return;
    const at = { computer, index };
    void check(at);
    go(browserLink(selection(at)), { replace: true, gone: true });
  };
  const taken = [...shelf.values()].flatMap(row => row.computer.id === id && (row.hold || row.session?.state !== 'stopped') ? [row.index] : []);
  if (!start) return (
    <Dialog isOpen onOpenChange={close} overlayId="browsers-number" title={t('number')} sign="web" why={t('numberWhy')}
      primaryLabel={t('open')} onPrimary={() => open(number)} primaryDisabled={!computer || !validIndex(number)}>
      <FormSection>
        {choose}
        <NumberField label={t('index')} width="sm" value={number} onChange={setNumber} minValue={BOARD_BROWSER_IDS[0]} maxValue={BOARD_BROWSER_IDS[1]} formatOptions={PLAIN} />
        <RowNote>{t('indexHelp', { address: address(number) })}</RowNote>
        {!computer && <Notice>{t('needsComputer')}</Notice>}
      </FormSection>
    </Dialog>
  );
  return (
    <Drawer isOpen onOpenChange={close} resizeKey="browsers-start" overlayId="browsers-start" size="md" title={t('start')}
      sign="web" why={t('startWhy')} dirty={dirty} guardParams={['sel', 'win']}>
      <FormSection>{choose}</FormSection>
      {computer ? <div className={s.start}><BrowserStartForm key={computer.id} computer={computer} taken={taken} max={BOARD_BROWSER_IDS[1]}
        onDirty={setDirty} onBack={() => close(false)} onPick={tile => { if ('session' in tile && typeof tile.session === 'number') open(tile.session); }} /></div> :
        <RowNote>{t('needsComputer')}</RowNote>}
    </Drawer>
  );
}
