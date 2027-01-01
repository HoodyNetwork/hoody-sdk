// What opens from the top bar's field: one list at the left, the row that is active read out at the right. Only the look and the
// keys are here; what is listed, and what a row does, comes from CommandPalette.tsx.
import { memo, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react';
import { Autocomplete, Button, Header, Input, Link, MenuSection, SearchField } from 'react-aria-components';
import { CountryFlag, Link as PageLink, PixelSign } from '@kit';
import { Face } from '@kit/chat/Face';
import { Lamp } from '@kit/chat/Lamp';
import { IconButton, cx } from '@kit/controls/Button';
import { joinedTabs } from '@kit/controls/joined';
import { useStripEdges } from '@kit/controls/Tabs';
import { useTabAir } from '@kit/controls/tabAir';
import { Kbd } from '@kit/controls/Kbd';
import { SR_ONLY } from '@kit/controls/SrOnly';
import { ComputerLetter } from '@kit/data/ComputerRow';
import { Icon, type IconName } from '@kit/icons';
import { useMedia } from '@kit/media';
import { ComputerPower } from '@kit/pick/ComputerPower';
import { OneLine } from '@kit/pick/OneLine';
import type { PickBit } from '@kit/pick/pick.pure';
import { useStateBits } from '@kit/pick/useStateBits';
import { useStrings } from '@kit/strings';
import { shownStateOf, useShellData } from '../../context';
import { LongMenu, MenuRow } from '../../LongMenu';
import shell from '../../strings.en.json';
import { Now } from '../ComputerPart';
import strings from '../strings.en.json';
import { SCOPES, nextScope, type Mark, type Scope, type Thing } from './find.pure';
import groupLook from '@kit/overlays/groupHead.module.css';
import mark from '@kit/overlays/rowMark.module.css';
import { FindGuide } from './FindFrame';
import f from './frame.module.css';
import s from './find.module.css';

/** The keys that act on the list while the caret stays in the field. */
const LIST_KEYS = ['Enter', 'ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End'];

/** A row: a thing, or a page, a setting, an action. */
export interface FindRow extends Omit<Thing, 'group' | 'to' | 'mark'> {
  mark: Mark | { kind: 'icon'; icon: IconName };
  /** The word for what a press does, where it is not "Open". */
  act?: string;
  keys?: readonly string[];
  /** Ways into it, at the right (a page's own places). */
  ways?: readonly { label: string; to: string }[];
}
export interface FindSection { id: string; title: string; rows: readonly FindRow[]; look?: 'best' | 'tiles' | 'last' | 'quiet'; count?: number; /** The title of the best match stands above it too: it says what was not found. */ told?: boolean }

function MarkOf({ mark, large }: { mark: FindRow['mark']; large?: boolean }) {
  const size = large ? 32 : 20;
  if (mark.kind === 'bot') return <Face kind="bot" name={mark.name} state={mark.state} size={size} />;
  if (mark.kind === 'agent') return <Face kind="agent" provider="other" state={mark.state} size={size} />;
  if (mark.kind === 'computer') return <ComputerLetter name={mark.name} color={mark.color} />;
  if (mark.kind === 'sign') return <PixelSign name={mark.sign} size={size} />;
  return <Icon name={mark.icon} />;
}

// One sign, one meaning: green works, yellow with "!" needs you, red failed; what is off or starts has its word alone.
const LAMP = { ok: 'working', wait: 'needs', bad: 'failed', off: null } as const;
/** `lit`: the face beside it carries the lamp already. */
function State({ state, lit }: { state: NonNullable<Thing['state']>; lit?: boolean }) {
  const lamp = lit ? null : LAMP[state.tone];
  return <span className={s.state}>{lamp && <Lamp state={lamp} />}{state.word}</span>;
}
const lit = (mark: FindRow['mark']) => mark.kind === 'bot' || mark.kind === 'agent';

/** How the computer of a row is right now, a change that is under way included; none where the row is no computer itself. A place on one
 *  (its Terminal, a port) has the same mark, but a name of its own, and the computer's in its line. */
function useRowBits(row: FindRow): PickBit[] {
  const { computers } = useShellData();
  const bitsOf = useStateBits();
  const c = row.computer && row.mark.kind === 'computer' ? computers.find((x) => x.id === row.computer) : undefined;
  return c && row.name === c.name && row.line !== c.name ? bitsOf(c.id, shownStateOf(c)) : [];
}
/** The same for a place that has a lamp and a word. */
const stateIn = (row: FindRow, [now]: readonly PickBit[]): FindRow['state'] =>
  now ? { word: now.text, tone: now.tone === 'soon' || !now.tone ? 'off' : now.tone } : row.state;

function RowIn({ row, large }: { row: FindRow; large?: boolean }) {
  const t = useStrings(strings);
  const bits = useRowBits(row), state = stateIn(row, bits);
  // A computer itself (not a place on it) stands on one line, as in every list of computers.
  if (!large && bits.length) return <>
    <span className={s.mark}><MarkOf mark={row.mark} /></span>
    <OneLine name={row.name} bits={[...bits, ...(row.line ? [{ text: row.line, ...(row.flag ? { flag: row.flag } : {}) }] : [])]} />
    {row.keys && <span className={s.keys} aria-hidden="true">{row.keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>}
    {row.act && <span className={s.act} aria-hidden="true">{row.act}</span>}
  </>;
  return <>
    <span className={s.mark}><MarkOf mark={row.mark} large={large ?? false} /></span>
    <span className={s.words}>
      <bdi className={s.name}>{row.name}</bdi>
      {(row.line || row.flag) && <span className={s.sub}>{row.flag && <CountryFlag code={row.flag} />}{row.line && <span>{row.line}</span>}</span>}
    </span>
    {state && <State state={state} lit={lit(row.mark)} />}
    {row.keys && <span className={s.keys} aria-hidden="true">{row.keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>}
    {(large || row.act) && <span className={s.act} aria-hidden="true">{row.act ?? t('work.open')}{large && <Kbd>Enter</Kbd>}</span>}
  </>;
}

/** The active row, read out. A computer shows how it is now, with the ways into it; everything else what the Hub knows of it. */
function Detail({ row, follow }: { row: FindRow; follow: () => void }) {
  const t = useStrings(strings);
  const { computers } = useShellData();
  const computer = row.computer ? computers.find((c) => c.id === row.computer) : undefined;
  const state = stateIn(row, useRowBits(row));
  return <aside className={s.detail} aria-label={row.name}>
    <div className={s.detailHead}>
      <span className={s.mark}><MarkOf mark={row.mark} large /></span>
      <span className={s.words}><bdi className={s.name}>{row.name}</bdi>{state ? <State state={state} lit={lit(row.mark)} /> : row.line && <span className={s.sub}><span>{row.line}</span></span>}</span>
    </div>
    {computer ? <><ComputerPower id={computer.id} name={computer.name} shown={shownStateOf(computer)} /><Now computer={computer} /></> : <>
      {row.text && <p>{row.text}</p>}
      {!!row.facts?.length && <dl>{row.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.href ? <PageLink variant="nav" href={f.href} onPress={follow}>{f.value}</PageLink> : f.value}</dd></div>)}</dl>}
      {!!row.ways?.length && <div className={s.ways}><h3>{t('find.inside')}</h3>
        {row.ways.map((w) => <Link key={w.to + w.label} href={w.to} className={cx(s.way, mark.ofList)} onPress={follow}>{w.label}<Icon name="chevron-right" size="sm" /></Link>)}
      </div>}
    </>}
  </aside>;
}

/** The active row's key. The focus stays in the field and only names the row (aria-activedescendant), so no focus event tells it;
 *  watching that name draws no row of the list again. */
function useActive(ref: React.RefObject<HTMLElement | null>): string {
  const [key, setKey] = useState('');
  useEffect(() => {
    const box = ref.current;
    if (!box) return undefined;
    const read = () => {
      const id = box.querySelector('input')?.getAttribute('aria-activedescendant');
      setKey((id && document.getElementById(id)?.dataset.key) || '');
    };
    const watch = new MutationObserver(read);
    watch.observe(box, { subtree: true, attributes: true, attributeFilter: ['aria-activedescendant'] });
    read();
    return () => watch.disconnect();
  }, [ref]);
  return key;
}

/** What is read out at the right. It alone follows the active row, so a step in the list draws no other row again. */
function Beside({ box, rows, follow }: { box: React.RefObject<HTMLElement | null>; rows: readonly FindRow[]; follow: () => void }) {
  const active = useActive(box);
  const shown = rows.find((r) => r.id === active) ?? rows[0];
  return shown ? <Detail key={shown.id} row={shown} follow={follow} /> : null;
}

interface ListProps extends Pick<FindWindowProps, 'sections' | 'listKey' | 'menuRef' | 'none' | 'onClose'> {
  box: React.RefObject<HTMLElement | null>;
  wide: boolean;
  run: (key: string) => void;
}

/** The rows. A letter in the field draws none of them; the list for the new text does. */
const List = memo(function List({ sections, listKey, menuRef, none, onClose, box, wide, run }: ListProps) {
  const h = useStrings(shell);
  return <div className={s.body}>
    <LongMenu ref={menuRef} key={listKey} className={s.list} aria-label={h('palette.results')}
      // eslint-disable-next-line jsx-a11y/no-autofocus -- the active row is virtual: the caret stays in the field
      autoFocus="first"
      renderEmptyState={() => <p className={s.none}>{none}</p>} onAction={(k) => run(String(k))}>
      {sections.map((x) => (
        <MenuSection key={x.id} className={cx(s.section, x.look && s[x.look])} aria-label={x.title}>
          {/* The last rows (the AI panel, more chats) say nothing above themselves, unless nothing stands before them: then the title says that nothing was found. */}
          {(x.look !== 'best' || x.told) && ((x.look !== 'last' && x.look !== 'quiet') || x === sections[0]) && <Header className={cx(groupLook.head, s.head)}>{x.title}{x.count !== undefined && <span className={groupLook.count}>{x.count}</span>}</Header>}
          {x.rows.map((r) => <MenuRow key={r.id} id={r.id} textValue={r.name} className={cx(s.row, mark.ofMenu)}><RowIn row={r} large={x.look === 'best'} /></MenuRow>)}
        </MenuSection>
      ))}
    </LongMenu>
    {wide && <Beside box={box} rows={sections.flatMap((x) => x.rows)} follow={onClose} />}
  </div>;
});

/** So long an Enter waits for computers that are still being read. */
const READ_MS = 3000;

export interface FindWindowProps {
  /** The text the list is for. The field may be some letters ahead of it. */
  query: string;
  /** Counts the changes of the text: each gets a new list, also one that is back at an earlier text. Here the one the list is for. */
  edit: number;
  onQuery: (text: string, edit: number) => void;
  /** Text typed before this window stood: it goes before what the field has. The keys for its list, pressed after it, wait for that list. */
  ahead: { readonly text: string; readonly keys: readonly string[] } | null;
  scope: Scope;
  onScope: (scope: Scope) => void;
  sections: readonly FindSection[];
  /** A new list per text and kind: its first row is the active one. */
  listKey: string;
  menuRef: Ref<HTMLDivElement>;
  onRun: (key: string) => void;
  onClose: () => void;
  /** The computers are still being read and nothing else matches: an Enter waits for them, or it would open the agent instead. */
  reading?: boolean;
  /** Said when the list is empty. */
  none: string;
  children?: ReactNode;
}

export function FindWindow({ query, edit, onQuery, ahead, scope, onScope, sections, listKey, menuRef, onRun, onClose, reading = false, none, children }: FindWindowProps) {
  const t = useStrings(strings);
  const h = useStrings(shell);
  const box = useRef<HTMLDivElement>(null);
  const { ref: scopes, fadeClassName } = useStripEdges<HTMLDivElement>(scope, '[aria-pressed="true"]');
  useTabAir(scopes);
  const wide = useMedia('(width >= 900px)');
  // The letter stands in the field at once. The list, which costs a search and all its rows, follows as soon as there is time, and
  // a further letter makes it start over with the longer text.
  const [text, setText] = useState(query);
  const [had, setHad] = useState(ahead);
  const edits = useRef(0);
  const type = (value: string) => {
    const edit = ++edits.current;
    setText(value);
    // Another text: an Enter that still waits for the computers was for the one before.
    if (reading) setKeys([]);
    startTransition(() => onQuery(value, edit));
  };
  // The computers did not come in time: Enter does what the list on screen says.
  const [late, setLate] = useState(false);
  if (late && !reading) setLate(false);
  // Keys of the list pressed while it was behind the field, in their order.
  const [keys, setKeys] = useState<readonly { key: string; edit: number; first: boolean }[]>([]);
  if (had !== ahead) {
    setHad(ahead);
    setText((ahead?.text ?? '') + text);
    if (ahead?.keys.length && text === '') setKeys(ahead.keys.map((key, i) => ({ key, edit: 0, first: i === 0 })));
  }
  const replaying = useRef(false);
  // One function for good each, so a letter draws no row again: what they do is what the window was last drawn with.
  const last = useRef({ onRun, onClose });
  useLayoutEffect(() => { last.current = { onRun, onClose }; });
  const run = useCallback((key: string) => last.current.onRun(key), []);
  const close = useCallback(() => last.current.onClose(), []);
  const pick = (to: Scope) => { onScope(to); box.current?.querySelector('input')?.focus(); };
  // Tab changes what is searched while the caret is in the field; it never leaves the window (Escape does).
  const onKey = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey || !(e.target instanceof HTMLInputElement)) return;
    // With Shift they mark text in the field.
    if (LIST_KEYS.includes(e.key) && !e.shiftKey && !replaying.current && !e.nativeEvent.isComposing && (keys.length > 0 || edits.current !== edit || (reading && !late && e.key === 'Enter'))) {
      // The list on screen is still the one from before the last change: the key waits for its own, which is made at once.
      e.preventDefault();
      e.stopPropagation();
      const held = { key: e.key, edit: edits.current };
      setKeys((k) => [...k, { ...held, first: k.length === 0 }]);
      onQuery(e.target.value, held.edit);
      return;
    }
    if (e.key !== 'Tab') return;
    e.preventDefault();
    e.stopPropagation();
    onScope(nextScope(scope, e.shiftKey));
  };
  // Only while a key waits, once its list is on screen: one key a time, each on the row the one before it left active.
  const best = sections[0]?.rows[0]?.id;
  useEffect(() => {
    const held = keys[0];
    if (!held || edit < held.edit) return undefined;
    if (reading && !late && held.key === 'Enter') {
      const id = setTimeout(() => setLate(true), READ_MS);
      return () => clearTimeout(id);
    }
    const next = () => setKeys((k) => k.slice(1));
    if (held.key === 'Enter' && held.first) {
      // A new list starts on its first row, but the field is told so only a moment later. An empty field has no best match.
      next();
      if (best !== undefined && query.trim() !== '') run(best);
      return undefined;
    }
    const id = setTimeout(() => {
      next();
      replaying.current = true;
      box.current?.querySelector('input')?.dispatchEvent(new window.KeyboardEvent('keydown', { key: held.key, bubbles: true, cancelable: true }));
      replaying.current = false;
    });
    return () => clearTimeout(id);
  }, [keys, edit, best, query, run, reading, late]);
  return <div ref={box} className={f.find} onKeyDownCapture={onKey}>
    {children}
    <Autocomplete inputValue={text} onInputChange={type}>
      {/* The window exists to be typed into. Escape in a field with text clears it, and closes the window on the same press. */}
      {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
      <SearchField className={f.field} aria-label={t('field.search')} autoFocus onClear={onClose}>
        <Icon name="search" />
        <Input className={f.input} placeholder={t(scope === 'all' ? 'field.search' : `find.in.${scope}`)} />
        <span className={f.close}><IconButton icon="x" label={h('palette.close')} onPress={onClose} /></span>
      </SearchField>
      <div ref={scopes} className={cx(joinedTabs.row, f.scopes, fadeClassName)} role="group" aria-label={t('find.scopes')}>
        {SCOPES.map((x) => <Button key={x} className={cx(joinedTabs.tab, f.scope)} excludeFromTabOrder aria-pressed={x === scope} onPress={() => pick(x)}>{t(`find.scope.${x}`)}</Button>)}
      </div>
      <span className={SR_ONLY} role="status" /* reason: Tab changes what is searched without moving the focus */>{t(`find.scope.${scope}`)}</span>
      <span className={SR_ONLY} role="status" /* reason: Enter now opens the list of computers, and the row alone does not say why */>{sections[0]?.told ? sections[0].title : ''}</span>
      <List sections={sections} listKey={listKey} menuRef={menuRef} none={none} onClose={close} box={box} wide={wide} run={run} />
    </Autocomplete>
    <FindGuide />
  </div>;
}
