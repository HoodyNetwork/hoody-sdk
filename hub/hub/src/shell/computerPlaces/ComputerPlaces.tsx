// What stands under an opened computer in the menu: the ways into it, what lives on it, and its settings. The same names,
// signs and order as the general areas; a row opens the general page with this computer's things only.
import { useState, type ReactNode } from 'react';
import { computerHandle, computerSel, type Target } from '@core';
import { lazyPanel } from '@kit/lazyPanel';
import { useStrings } from '@kit/strings';
import own from '../areas.strings.en.json';
import { Part, useMenu, type RowState } from '../AreasRow';
import { shownStateOf, useShellData, type ShellComputer } from '../context';
import { useMenuBots } from '../menuWork';
import { useComputerProgram } from '../openedFrom';
import { usePageLink } from '../pageLinks';
import { useComputerStateWord } from '@kit/data/ComputerRow';
import { useHoldsPage } from './heldPage';
import words from './strings.en.json';
import s from './calm.module.css';

const loadVms = Object.values(import.meta.glob<{ VmsOf: (props: { target: Target; draw: (vms: readonly { name: string; href: string; state: RowState }[] | null) => ReactNode }) => ReactNode }>('../../pages/vms/menu.tsx'))[0];
const VmsOf = loadVms && lazyPanel(loadVms, 'VmsOf', { failed: 'nothing' });
interface Numbers { programs?: number | undefined; programsAtLeast?: boolean | undefined; failed?: boolean | undefined; schedules?: number | undefined; schedulesAtLeast?: boolean | undefined; terminals?: number | undefined }
const loadNumbers = Object.values(import.meta.glob<{ NumbersOf: (props: { target: Target; onNumbers: (n: Numbers) => void }) => ReactNode }>('../../pages/computers/menuNumbers.tsx'))[0];
/** How many there are of what lives on it (pages/computers/menuNumbers.tsx says where each number comes from). */
const NumbersOf = loadNumbers && lazyPanel(loadNumbers, 'NumbersOf', { failed: 'nothing' });
const loadBrowsers = Object.values(import.meta.glob<{ BrowsersOf: (props: { computer: string; onNumber: (n: number | undefined) => void }) => ReactNode }>('../../pages/browsers/menuNumber.tsx'))[0];
const BrowsersOf = loadBrowsers && lazyPanel(loadBrowsers, 'BrowsersOf', { failed: 'nothing' });
const UNKNOWN: Numbers = {};
/** Its VMs, one row for all of them: only where there are some. */
function VmsRow({ count, failed, href, current, choose }: { count: number; failed: boolean; href: string; current: boolean; choose: () => void }) {
  const t = useStrings(words);
  const state = useComputerStateWord();
  useHoldsPage('vms', current);
  return <Part calm sign="vm" name={t('vms')} href={href} count={count} dot={failed ? 'failed' : undefined} word={state('failed')} onPress={choose} current={current} />;
}
function Vms({ computer: c, sel, choose }: { computer: ShellComputer; sel: string; choose: () => void }) {
  const { path } = useMenu();
  const data = useShellData();
  if (!VmsOf || !c.target) return null;
  return <VmsOf target={c.target} draw={(vms) => !!vms?.length
    && <VmsRow count={vms.length} failed={vms.some((v) => v.state === 'failed')} href={'/vms?computer=' + encodeURIComponent(sel)} current={data.computerId === c.id && path.startsWith('/vms')} choose={choose} />} />;
}

/** The places behind the last row, Settings & access: the row of places on the computer's page has each. */
const MANAGE = new Set(['settings', 'storage', 'backups', 'snapshots', 'access', 'connect', 'permissions', 'network']);
export function ComputerPlaces({ computer: c }: { computer: ShellComputer }) {
  const a = useStrings(own);
  const t = useStrings(words);
  const data = useShellData();
  const bots = useMenuBots().filter((b) => b.computer === c.id);
  const served = { bots: usePageLink('bots'), schedules: usePageLink('schedules'), browsers: usePageLink('browsers'), scripts: usePageLink('scripts') };
  const board = usePageLink('board');
  const files = usePageLink('files');
  const { path, search } = useMenu();
  const runs = shownStateOf(c) === 'running';
  const sel = computerSel(c);
  const href = '/computers?sel=' + encodeURIComponent(sel);
  const here = path === '/computers' && search.sel === sel;
  const handle = computerHandle(c);
  const terminal = board && board.href + '/open/' + encodeURIComponent(handle) + '/terminal-1';
  const inFiles = path === '/files' && (search.cid === c.id || search.acid === c.id);
  const opened = useComputerProgram(path);
  const program = opened?.handle === handle ? opened.program : undefined;
  // The terminal and the desktop have a row; every other program is one of its programs.
  const tab = here ? search.tab ?? '' : !program || program === 'terminal' ? '' : program === 'display' ? 'desktop' : 'programs';
  const off = runs ? undefined : a('startFirst', { name: c.name });
  const inScripts = !!(runs && served.scripts) && path === '/scripts' && (search.computer === handle || search.computer === sel);
  useHoldsPage('scripts', inScripts);
  // A part of a computer is about that computer everywhere: the top bar shows the same one.
  const choose = () => { if (data.computerId !== c.id) data.setComputer?.(c.id); };
  const waits = bots.some((b) => b.waiting);
  const state = useComputerStateWord();
  const [read, setRead] = useState(UNKNOWN);
  const [browsers, setBrowsers] = useState<number>();
  // One that has stopped since says nothing about now.
  const n = runs ? read : UNKNOWN;
  return <>
    {runs && NumbersOf && c.target && <NumbersOf target={c.target} onNumbers={setRead} />}
    {runs && served.browsers && BrowsersOf && <BrowsersOf computer={c.id} onNumber={setBrowsers} />}
    {terminal && <Part calm sign="terminal" name={a('terminal')} href={terminal} off={off} count={n.terminals} onPress={choose} current={program === 'terminal'} />}
    <Part calm sign="screen" name={a('desktop')} href={href + '&tab=desktop'} off={off} onPress={choose} current={tab === 'desktop'} />
    {files && <Part calm sign="folder" name={a('filesOf')} href={files.href + '?' + new URLSearchParams({ computer: handle, cid: c.id, path: '/' }).toString()} onPress={choose} current={inFiles} />}
    <li data-aside="" aria-hidden="true" className={s.gap} />
    {/* A list that has not answered looks like an empty one here, so these stand without a number, never with "none". */}
    {runs && served.bots && <Part calm sign="bot" name={t('work')} href={'/bots?view=all&computer=' + encodeURIComponent(c.id)} count={bots.length} dot={waits ? 'waits' : undefined} word={a('browserWaits')} onPress={choose}
      current={path === '/bots' && search.computer === c.id && !search.sel} />}
    {runs && served.schedules && <Part calm sign="schedule" name={t('schedules')} href={'/schedules?computer-name=' + encodeURIComponent(c.id)} count={n.schedules} atLeast={n.schedulesAtLeast} tip={n.schedulesAtLeast ? t('moreSchedules') : undefined} onPress={choose} current={path === '/schedules' && search['computer-name'] === c.id} />}
    {runs && served.browsers && <Part calm sign="window" name={t('browsers')} href={'/browsers?computer=' + encodeURIComponent(c.id)} count={browsers} onPress={choose} current={path === '/browsers' && search.computer === c.id} />}
    <Part calm sign="program" name={t('programs')} href={href + '&tab=programs'} count={n.programs} atLeast={n.programsAtLeast} tip={n.programsAtLeast ? t('morePrograms') : undefined} dot={n.failed ? 'failed' : undefined} word={state('failed')} onPress={choose} current={tab === 'programs' || tab === 'ports'} />
    {runs && <Vms computer={c} sel={sel} choose={choose} />}
    {runs && served.scripts && <Part calm sign="scripts" name={t('scripts')} href={'/scripts?computer=' + encodeURIComponent(sel)} onPress={choose} current={inScripts} />}
    <li data-aside="" aria-hidden="true" className={s.gap} />
    <Part calm sign="settings" name={t('manage')} tip={t('manageTip')} href={href + '&tab=settings'} onPress={choose} current={MANAGE.has(tab)} />
  </>;
}
