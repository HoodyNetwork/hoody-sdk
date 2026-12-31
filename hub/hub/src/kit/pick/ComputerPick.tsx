// ComputerPick: the one way to choose a computer, wherever the Hub asks for one. Beside every row: state, place with its flag,
// server, cores, memory, disk, system, project and realm, as far as the caller knows them. Takes the props of the older
// ComputerPicker as they are. ComputersPick is the same list for several at once.
import { shownStateOf, useComputerLight, useShellData } from '../../shell/context';
import { ComputerLetter } from '../data/ComputerRow';
import { useComputerStateWord, type ComputerLight } from '../data/ComputerRow.pure';
import { formatMemory, formatStorage } from '../format';
import type { ComputerChoice } from '../pickers/ComputerPicker';
import { arrangeComputers } from '../pickers/ComputerPicker.pure';
import type { PickerAdd } from '../pickers/AddRow';
import type { ListMore, ReadFailed } from '../pickers/pickerLogic';
import { useStrings, type Translate } from '../strings';
import { ComputerPower } from './ComputerPower';
import { Pick } from './Pick';
import type { PickBit, PickFact, PickRow, PickTone } from './pick.pure';
import { useComputerPower } from './useComputerPower';
import { usePagesOf, type PagesOf } from './usePagesOf';
import { STATE_TONE, useStateBits } from './useStateBits';
import strings from './strings.en.json';

/** A ComputerPicker row, and what the detail side can tell besides. Leave out what isn't known: nothing is guessed. */
export interface PickComputer extends ComputerChoice {
  /** The server's name for people ("Swift Otter"). Without it the part of `place` after the city counts. */
  server?: string;
  country?: string;
  cores?: number | null;
  memoryGb?: number | null;
  diskGb?: number | null;
  hardware?: 'shared' | 'metal';
  project?: { name: string; color?: string };
  /** The size of its files, where a copy is made of it. */
  filesGb?: number | null;
}

interface Shared {
  label: string;
  computers: readonly PickComputer[] | undefined;
  placeholder?: string;
  /** Given only where they could not be read. */
  status?: ReadFailed | undefined;
  more?: ListMore | undefined;
  /** The list opens or closes: what only an open list needs can be read then. */
  onOpenChange?: ((open: boolean) => void) | undefined;
  /** "New computer" (pages/computers/links.ts useNewComputer). */
  add?: PickerAdd | undefined;
  /** The one the top bar shows, marked "Current". By default the shell's own. */
  current?: string;
  recent?: readonly string[];
  /** What choosing a computer means here ("Opens a terminal on atlas"). */
  note?: (computer: PickComputer) => string | undefined;
  /** Starts a stopped or resumes a paused computer that can't be picked: "Start it" stands in its row, the list stays open. */
  onStart?: (computer: PickComputer) => void;
  isDisabled?: boolean;
  isInvalid?: boolean;
  'aria-describedby'?: string;
  className?: string;
  size?: 'md' | 'toolbar';
}

export interface ComputerPickProps extends Shared {
  value: string | undefined;
  onChange: (id: string) => void;
}

export interface ComputersPickProps extends Shared {
  values: readonly string[];
  onChange: (ids: string[]) => void;
}

/** What every kind of row says of a computer it belongs to (a program's, a folder's, a Bot's). `light`: shell useComputerLight. `pages`:
 *  its server and its realm lead to their pages. */
export function computerFacts(c: PickComputer, t: Translate<typeof strings>, word: (s: ComputerLight) => string, light: ComputerLight | undefined, pages: PagesOf): { state?: PickBit; place?: PickBit; facts: PickFact[] } {
  const said = light ? word(light) : c.state;
  const tone: PickTone = light ? STATE_TONE[light] : c.running ? 'ok' : 'off';
  const parts = (c.place ?? '').split(' · ');
  const city = c.city ?? parts[0] ?? '';
  const server = c.server ?? (parts.length > 1 ? parts.slice(1).join(' ') : undefined);
  const flag = c.country ?? c.flag;
  const hardware = [c.cores != null && c.hardware !== 'metal' && c.hardware ? t('vcpu', { n: c.cores }) : c.cores != null ? t(c.hardware === 'metal' ? 'dedicated' : 'cores', { count: c.cores }) : null].filter((x): x is string => !!x);
  return {
    ...(said ? { state: { text: said, tone } } : {}),
    ...(city ? { place: { text: city, ...(flag ? { flag } : {}) } } : {}),
    facts: [
      ...(said ? [{ label: t('f.state'), value: said, tone }] : []),
      ...(city ? [{ label: t('f.place'), value: city, ...(flag ? { flag } : {}) }] : []),
      ...(server ? [{ label: t('f.server'), value: server, href: pages.server(c.computer ?? c.id, c.serverId) }] : []),
      ...hardware.map((value) => ({ label: t('f.cores'), value, big: true })),
      ...(c.memoryGb != null ? [{ label: t('f.memory'), value: formatMemory(c.memoryGb), big: true }] : []),
      ...(c.diskGb != null ? [{ label: t('f.disk'), value: formatStorage(c.diskGb), big: true }] : []),
      ...(c.filesGb != null ? [{ label: t('computer.files'), value: formatStorage(c.filesGb) }] : []),
      ...(c.hardware ? [{ label: t('f.hardware'), value: t(c.hardware), tip: t('tip.hardware') }] : []),
      { label: t('f.system'), value: t('linux') },
      ...(c.project ? [{ label: t('f.project'), value: c.project.name, tip: t('tip.project') }] : []),
      ...(c.realm ? [{ label: t('f.realm'), value: c.realm.name, tip: t('tip.realm'), href: pages.realm(c.realm) }] : []),
    ],
  };
}

/** The rows in the Hub's one order: the shown realm first, running before stopped, then under "Needs attention" what failed or whose state isn't known. */
function useRows({ computers, current, note, onStart }: Shared): PickRow[] | undefined {
  const t = useStrings(strings);
  const word = useComputerStateWord();
  const lightOf = useComputerLight();
  const power = useComputerPower();
  const stateBits = useStateBits();
  const shell = useShellData();
  const pages = usePagesOf();
  const now = current ?? shell.computerId;
  const realm = shell.realms.find((r) => r.id === shell.realmId)?.name;
  return computers && arrangeComputers(computers, realm, { notRunning: t('computer.attention'), noRealm: t('computer.noRealm') }).map(({ c: choice, group, groupLabel }) => {
    const c = choice as PickComputer;
    const id = c.computer ?? c.id;
    const { state: is, place, facts } = computerFacts(c, t, word, lightOf(c.shown, id), pages);
    const shown = c.shown ?? shownStateOf(shell.computers.find((x) => x.id === id));
    // What was pressed is seen here at once; the page's own list learns of it later.
    const going = power.going(id, shown);
    const states = going || c.shown ? stateBits(id, shown) : is ? [is] : [];
    // Enter takes the way of a row that is off. One that is off for another reason than its state may stay so: its Start is beside it only.
    const way = !c.disabledReason || c.disabledReason === c.state ? power.way(id, shown) : undefined;
    const says = note?.(c);
    const flag = c.country ?? c.flag;
    return {
      id: c.id, name: c.name, mark: <ComputerLetter name={c.name} color={c.color} />, sign: 'computer',
      bits: [...states, ...(place ? [place] : [])], flat: true, facts: going ? facts.filter((f) => !f.tone) : facts,
      acts: <ComputerPower id={id} name={c.name} shown={shown} />, busy: !!going, ...(way ? { way } : {}),
      ...(c.id === now ? { tag: t('current') } : {}), ...(flag ? { place: flag } : {}), ...(says ? { note: says } : {}),
      ...(group ? { group, groupLabel: groupLabel ?? group } : {}), ...(c.disabledReason ? { disabledReason: c.disabledReason } : {}),
      ...(onStart && c.disabledReason && !going && (c.shown === 'stopped' || c.shown === 'paused') ? { way: { label: t(c.shown === 'paused' ? 'computer.resume' : 'computer.start'), onPress: () => onStart(c), stays: true } } : {}),
    };
  });
}

const useWords = (placeholder: string | undefined) => {
  const t = useStrings(strings);
  return { sign: 'computer', memory: 'computer', placeholder: placeholder ?? t('computer.pick'), searchPlaceholder: t('computer.search'), emptyText: t('computer.empty'), loadingText: t('computer.loading') } as const;
};

/** Choose one computer. */
export function ComputerPick(props: ComputerPickProps) {
  const { computers: _, current: _c, note: _n, onStart: _s, placeholder, ...rest } = props;
  return <Pick {...rest} {...useWords(placeholder)} rows={useRows(props)} />;
}

/** Choose several computers. */
export function ComputersPick(props: ComputersPickProps) {
  const { computers: _, current: _c, note: _n, onStart: _s, placeholder, onChange, ...rest } = props;
  return <Pick {...rest} {...useWords(placeholder)} multiple onChangeMany={onChange} rows={useRows(props)} />;
}
