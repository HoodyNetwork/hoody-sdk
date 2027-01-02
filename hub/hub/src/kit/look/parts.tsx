// The shared look of a Hoody page. README.md has every part with an example.
import { Fragment, isValidElement, useCallback, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { BotMark } from '../BotMark';
import { ComputerLink } from '../controls/ComputerLink';
import { CountryFlag } from '../controls/CountryFlag';
import { Link } from '../controls/Link';
import { Button, IconButton } from '../controls/Button';
import { ComputerSign } from '../data/ComputerSign';
import { FigureWords } from '../data/FigureWords';
import { QuestionsSlot } from '../layouts/headQuestions';
import { toolbarSizeProps } from '../layouts/PageHeader';
import { rowContentSig, useMedia, useRowFit } from '../media';
import helpWords from '../overlays/headHelp.strings.en.json';
import { useHoverTip } from '../overlays/hoverTip';
import { InfoTip, plainText } from '../overlays/InfoTip';
import { HeadNameMenu, MarkOpens, NameMenuScope, NameOpens, useFoldedMenu, useHasNamedMenu, useLendHelp } from '../overlays/NameMenu';
import { Popover } from '../overlays/Popover';
import overlayWords from '../overlays/strings.en.json';
import { useStrings } from '../strings';
import { Illustration, type IllusName } from '../illus/Illustration';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { PointSign } from '../PointSign';
import { Icon } from '../icons';
import { useNamesPage } from './pageName';
import { PagePlacesContext, WayBackContext, type WayBack } from './places';
import type { SceneName } from './sceneNames';
import type { Tone } from './Lit';
import lit from './Lit.module.css';
import s from './look.module.css';
import joined from '../controls/joined.module.css';

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

/** The page itself: gutter 24, 28 between its parts. `isFileZone`: a file dropped anywhere on it goes to its message box (kit/drop).
 *  `form`: the page is one form. Title and parts stand on one centred column of --flow-block-max. Not for lists, tables and chats. */
export function LookPage({ children, className, isFileZone, form }: { children: ReactNode; className?: string; isFileZone?: boolean; form?: boolean }) {
  return <div className={cx(s.page, form && s.form, className)} data-page-body="" data-file-zone={isFileZone ? '' : undefined}>{children}</div>;
}

/** Areas beside each other, starting and ending at the same height; below each other where it is narrow.
 *  `1`: one column at every width, for a place where an area comes and goes while the others stay the same elements. */
export function Areas({ split = '2-1', children }: { split?: '2-1' | '1-2' | '1-1' | '1-1-1' | '1'; children: ReactNode }) {
  return <div className={s.areas} data-split={split}>{children}</div>;
}

/** The sign of a page, by its scene name: the one its menu entry has. */
const SIGNS: Record<SceneName, PixelSignName> = {
  computers: 'computer', bots: 'bot', ai: 'chat', files: 'folder', notes: 'book', mail: 'mail', vault: 'lock', schedules: 'schedule', scripts: 'scripts', domains: 'web', programs: 'program', vms: 'vm',
  board: 'board', browsers: 'browser', api: 'plug', guide: 'guide', support: 'headset', billing: 'wallet', referrals: 'referrals', account: 'account', feed: 'feed', home: 'home',
};

export interface PageLeadProps {
  title: string;
  /** The same words with the sign before a computer's name in them (`useStringParts` with a ComputerLink). */
  signed?: ReactNode;
  /** One short sentence, one line: what this is and what you can do here. */
  why?: ReactNode;
  /** The sentence has to be read before anything here is used (what it costs, what can't be undone): it stands under the title
   *  on a phone too. Without it a phone has the sentence behind the "?". */
  must?: boolean;
  /** The ONE yellow button. */
  action?: ReactNode;
  /** One short word for `action` ("New", "Share"), translated: a phone shows it where the button's own words don't fit, before
   *  it leaves only the sign. The button keeps its full name for a screen reader. */
  short?: string;
  /** For a button whose sign alone says nothing (an arrow): it never goes below `short`, and the title gives way instead. */
  shortStays?: boolean;
  /** Quiet buttons before it. The "..." of the one thing the page is about is a `NamedMenu` (kit/overlays/NameMenu): the title and
   *  its sign open it too. */
  more?: ReactNode;
  /** The page's views, on a line of their own. */
  tabs?: ReactNode;
  /** The page's name; gives the sign before the title. */
  scene?: SceneName;
  /** Another sign than the one of `scene`. */
  sign?: PixelSignName;
  /** Instead of a sign, 24 px: the face of an opened Bot. */
  mark?: ReactNode;
  /** 56 px, everything in one line: only for a page that shows one thing in full height (Notes, an opened chat, Board). */
  low?: boolean;
  /** One 44 px field under the sentence, `action` beside it. Not in the low form. */
  children?: ReactNode;
}

/** Whether the page head is the phone's one: for what waits in its place (the loading page) or chooses it (layouts/FrameHead). */
export const usePhoneHead = (): boolean => useMedia('(width < 768px)');

/** The one page head of the Hub: 72 px, or 56 px with `low`. */
export function PageLead(props: PageLeadProps) {
  useNamesPage();
  const phone = usePhoneHead();
  return <HeadNameMenu>{phone ? <PhoneLead {...props} /> : <WideLead {...props} />}</HeadNameMenu>;
}

const HOLD_MS = 450;

/** The arrow of a phone's head: a press goes back to where one came from, holding it shows the last places. A head of its
 *  own (an open chat) draws it too; without a way back it draws nothing. */
export function BackArrow() {
  const way = useContext(WayBackContext);
  return way && <Arrow way={way} />;
}

function Arrow({ way }: { way: WayBack }) {
  const t = useStrings(overlayWords);
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const held = useRef(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const label = t('back', { title: way.name });
  const button = (
    <AriaButton className={s.back} aria-label={label} data-phone-back=""
      onPressStart={() => {
        window.clearTimeout(timer.current);
        if (way.list) timer.current = window.setTimeout(() => { held.current = true; setOpen(true); }, HOLD_MS);
      }}
      // The press that ends the holding comes right after this: it neither goes back nor closes the list.
      onPressEnd={() => { window.clearTimeout(timer.current); window.setTimeout(() => { held.current = false; }); }}
      {...(way.list ? {} : { onPress: way.back })}>
      <Icon name="arrow-left" size="md" />
    </AriaButton>
  );
  if (!way.list) return button;
  return (
    <Popover label={label} flush isOpen={open} trigger={button}
      onOpenChange={(next) => {
        if (held.current) return;
        if (next) way.back(); else setOpen(false);
      }}>
      {(close) => way.list?.(close)}
    </Popover>
  );
}

/** What of a page's sentence can be said in a small window: its plain words and a computer's name in them. Another link, a tag or
 *  a value beside them stays out. */
const wordsOf = (why: ReactNode): string => {
  const parts: unknown = isValidElement<{ children?: ReactNode }>(why) && why.type === Fragment ? why.props.children : why;
  return (Array.isArray(parts) ? parts : [parts]).map((x: unknown) => (isValidElement<{ name: string }>(x) && x.type === ComputerLink ? x.props.name : x))
    .filter((x): x is string => typeof x === 'string').join('').trim();
};

const openWindows = () => [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="tooltip"]')];

/** A press on one of the buttons behind "..." closes their window, except where it opened something (a question, a menu, an
 *  explanation: it may live in this window and would go with it) or is off. Listened to on the way down, since a kit button
 *  keeps its click to itself on the way up; pressed by a key it makes no click, and acts when the key comes up. What was opened
 *  stands over this window (`under`), which closes once all of that is gone. */
function closeAfter(e: ReactMouseEvent<HTMLElement> | ReactKeyboardEvent<HTMLElement>, close: () => void, under: () => void) {
  const key = 'key' in e, sheet = e.currentTarget;
  const on = (e.target as Element).closest(key ? 'button' : 'button, a');
  if ((key && (e.repeat || (e.key !== 'Enter' && e.key !== ' '))) || !on || !sheet.contains(on) || on.closest('[aria-haspopup]:not([aria-haspopup="dialog"]), [aria-disabled="true"]')) return;
  // Which ones, not how many: a tooltip goes at the press that opens a question.
  const before = new Set(openWindows());
  const more = () => openWindows().some((x) => !before.has(x));
  const after = () => window.setTimeout(() => {
    if (!sheet.isConnected) return;
    if (!more()) { if (!on.closest('[aria-haspopup]')) close(); return; }
    under();
    const seen = new MutationObserver(() => {
      if (sheet.isConnected && more()) return;
      seen.disconnect();
      if (sheet.isConnected) close();
    });
    seen.observe(document.body, { childList: true, subtree: true });
  });
  if (!key) { after(); return; }
  const up = (k: KeyboardEvent) => {
    if (k.key !== e.key) return;
    drop();
    // Let go anywhere else, the press was taken back; unless it opened something, which has the focus now (a tooltip never has).
    const at = k.target as Node;
    if (on.contains(at) || openWindows().some((x) => !before.has(x) && x.contains(at))) after();
  };
  // The key may come up in another program: then no press ends here.
  const drop = () => { document.removeEventListener('keyup', up, true); window.removeEventListener('blur', drop); };
  document.addEventListener('keyup', up, true);
  window.addEventListener('blur', drop);
}

/** About nine letters of a phone's title (20 px): a name that would break with less in a line takes the room of the "?". */
const NAME_LEAST = 92;

/** What a phone's row needs: its scroll width; at the last step also what a broken or cut name lacks of NAME_LEAST. */
function phoneNeed(row: HTMLElement): number {
  const title = row.dataset.step === '2' ? row.querySelector('h1') : null;
  if (!title) return row.scrollWidth;
  const words = title.querySelector<HTMLElement>('[data-name-words], button > span') ?? title;
  const whole = words.clientHeight <= 30 && words.scrollHeight <= words.clientHeight + 2;
  return Math.max(row.scrollWidth, whole ? 0 : row.clientWidth + NAME_LEAST - words.clientWidth);
}

/** On a phone: ONE line of 52 px under the 52 px bar, the same on every page. The title keeps its words: first the quiet
 *  buttons go behind "...", then the yellow button goes down to its `short` word, then to its sign; a name still too narrow
 *  sends the "?" behind the "..." as Help. The sentence is behind the "?": the questions say it where the page has
 *  some, else a button of its own. One that must be known (`must`) stands under the title. */
function PhoneLead({ title, signed, why, must, action, short, shortStays, more, tabs, mark, children }: PageLeadProps) {
  const t = useStrings(overlayWords);
  const th = useStrings(helpWords);
  const behind = (!must && wordsOf(why)) || undefined;
  const [asked, setAsked] = useState(false);
  /** Something opened from behind the "..." stands over its window. */
  const [under, setUnder] = useState(false);
  const row = useRef<HTMLDivElement>(null);
  // One sign alone (the page's own "...") never goes behind another "...".
  const quiet = useRef<HTMLDivElement>(null);
  const [single, setSingle] = useState(false);
  useLayoutEffect(() => {
    if (quiet.current) setSingle(quiet.current.offsetWidth <= 48);
  });
  // The "?" can go behind the "..." only where a page's questions stand in it and there is a "..." that takes the row Help.
  const named = useHasNamedMenu();
  const mayTuck = asked && Boolean(more) && (!single || named);
  const last = short ? 3 : 2;
  const found = useRowFit(row, mayTuck ? last + 1 : last, title, true, phoneNeed, rowContentSig);
  const tucked = found > last;
  const fit = Math.min(found, last);
  const help = useCallback(() => row.current?.querySelector<HTMLElement>('[data-head-questions] button')?.click(), []);
  // The step of the short word is one of its own between "1" and the last, "2".
  const step = short && fit > 1 ? fit - 1 : fit;
  const keeps = Boolean(short) && shortStays === true && step === 2;
  const brief = Boolean(short) && (fit === 2 || keeps);
  const places = useContext(PagePlacesContext);
  const take = places?.take;
  useLayoutEffect(() => take?.(), [take]);
  const folded = step > 0 && !single;
  // Folded, the head's own window has the button Help.
  useLendHelp(tucked && !folded ? help : null);
  /** The window behind the "...": opened by the dots, or by the name (then it stands under the name). */
  const [sheet, setSheet] = useState<'dots' | 'name' | null>(null);
  if (sheet && !folded) setSheet(null);
  const nameAt = useFoldedMenu(folded, sheet !== null, () => setSheet('name'));
  return (
    <header className={cx(s.phoneLead, tabs ? joined.host : undefined)} data-phone-lead="">
      <div ref={row} className={s.phoneRow} data-step={step} data-keeps={keeps ? '' : undefined} data-tucked={tucked ? '' : undefined}>
        <BackArrow />
        {mark != null && <MarkOpens className={s.leadMark}>{mark}</MarkOpens>}
        <h1 className={s.title} tabIndex={-1} data-hub-title="">
          {places?.open ? (
            <AriaButton className={s.titleDoor} aria-haspopup="dialog" onPress={places.open}><span>{title}</span><Icon name="chevron-down" size="sm" /></AriaButton>
          ) : places ? (
            <Popover label={places.label} trigger={<AriaButton className={s.titleDoor}><span>{title}</span><Icon name="chevron-down" size="sm" /></AriaButton>}>
              {(close) => <div className={s.places} onClick={(e) => { if ((e.target as Element).closest('a')) close(); }}>{places.list}</div>}
            </Popover>
          ) : <NameOpens>{signed ?? title}</NameOpens>}
        </h1>
        {more && (!folded ? <div ref={quiet} className={s.phoneMore}>{more}</div> : (
          <Popover label={t('more')} placement={sheet === 'name' ? 'bottom start' : 'bottom end'} width="sm" underDialog={under} {...(sheet === 'name' && nameAt ? { anchor: nameAt } : {})}
            isOpen={sheet !== null} onOpenChange={(next) => { setUnder(false); setSheet(next ? 'dots' : null); }} trigger={<IconButton icon="dots" label={t('more')} />}>
            {(close) => (
              // The page's menu in here has its own "..." only: the name opens this window.
              <NameMenuScope off>
                <div className={s.phoneSheet} onClickCapture={(e) => closeAfter(e, close, () => setUnder(true))} onKeyDownCapture={(e) => closeAfter(e, close, () => setUnder(true))}>{more}{tucked && <Button icon="help" aria-haspopup="dialog" onPress={help}>{th('help')}</Button>}</div>
              </NameMenuScope>
            )}
          </Popover>
        ))}
        {/* The "?": always mounted, its questions lend it their button from below. Out of sight (`tucked`) it is what Help presses. */}
        {behind && !asked && <InfoTip subject={title} text={behind} />}
        <QuestionsSlot about={behind} onFilled={setAsked} />
        {action && <div className={s.phoneMain} data-short={brief ? short : undefined} style={brief ? { '--short': JSON.stringify(short) } as CSSProperties : undefined}>{action}</div>}
      </div>
      {must && why && <p className={s.why}>{why}</p>}
      {children && <div className={s.field}>{children}</div>}
      {tabs && <TabsOnPage>{tabs}</TabsOnPage>}
    </header>
  );
}

/** The page's tabs, joined to the page: the open one and everything under the row have one ground. */
function TabsOnPage({ children }: { children: ReactNode }) {
  return <><div className={cx(s.tabs, s.joined)}>{children}</div><span className={joined.sheet} aria-hidden="true" data-page-sheet="" /></>;
}

function WideLead({ title, signed, why, action, more, tabs, scene, sign, mark, low, children }: PageLeadProps) {
  const shown = sign ?? (scene && SIGNS[scene]);
  const beside = Boolean(children) && !low;
  // The "?" stands first; its place is always there, and a group that holds nothing is not drawn (look.module.css).
  const buttons = <div className={cx(s.acts, s.leadActs)}><QuestionsSlot />{more}{!beside && action}</div>;
  const name = (
    <div className={s.leadName}>
      {mark != null ? <MarkOpens className={s.leadMark}>{mark}</MarkOpens> : shown && <MarkOpens><PixelSign name={shown} size={32} /></MarkOpens>}
      <h1 className={s.title} tabIndex={-1} data-hub-title=""><NameOpens>{signed ?? title}</NameOpens></h1>
    </div>
  );
  const sentence = why ? <p className={s.why}>{why}</p> : null;
  if (low) {
    return (
      <header className={s.slim}>
        {name}
        {tabs && <div className={s.tabs}>{tabs}</div>}
        {sentence}
        {buttons}
      </header>
    );
  }
  return (
    <header className={cx(s.lead, tabs ? joined.host : undefined)}>
      <div className={s.leadBody}>{name}{sentence}{buttons}</div>
      {beside && <div className={s.leadField}><div className={s.field}>{children}</div>{action && <div className={s.acts}>{action}</div>}</div>}
      {tabs && <TabsOnPage>{tabs}</TabsOnPage>}
    </header>
  );
}

export interface AreaProps {
  /** Words. A part of them may be a small choice ("Ask [an agent] about atlas"). */
  title: ReactNode;
  /** The title as it is read aloud, where a choice stands in it. */
  name?: string;
  /** The same words with the sign before a computer's name in them, as in PageLead. */
  signed?: ReactNode;
  /** The title opens this page; its whole head presses. Browser only: a terminal shows the title alone. */
  href?: string;
  sign?: PixelSignName;
  /** Its head stands out: yellow for what waits for the person, green for what runs. The same as Lit inside a card. */
  tone?: Tone | undefined;
  count?: ReactNode;
  /** One sentence at most, under the title. */
  note?: ReactNode;
  /** One quiet action at the right of the head. */
  action?: ReactNode;
  /** The action stays beside a long title, which wraps first. Browser only. */
  actionStays?: boolean;
  /** A small view switch in the head, before the action. */
  tools?: ReactNode;
  /** A last line inside the area. */
  foot?: ReactNode;
  /** The body runs to the edges (a table, an editor, a terminal). */
  flush?: boolean;
  /** Where its place has less height than it needs, its body scrolls under its head. Browser only: a terminal's page scrolls. */
  yields?: boolean;
  /** It holds the page's own list: in the terminal that list has the keys as soon as the page opens. One per page. */
  mainList?: boolean;
  id?: string;
  className?: string;
  children?: ReactNode;
}

/** The card alone, without a head and without padding, for a thing that brings its own head (one email of a thread). */
export function Surface({ label, id, className, children }: { label?: string; id?: string; className?: string; children?: ReactNode }) {
  return <section id={id} aria-label={label} className={cx(s.surface, className)}><span className={s.ground} />{children}</section>;
}

export function Area({ title, name, signed, href, sign, tone, count, note, action, actionStays, tools, foot, flush, yields, id, className, children }: AreaProps) {
  const own = useId();
  const words = signed ?? title;
  return (
    <section id={id} aria-labelledby={own} className={cx(s.surface, s.area, tone && lit.tone, className)} data-lit={tone}>
      <span className={s.ground} />
      <div className={s.areaHead} data-both={tools && action ? '' : undefined} data-stays={actionStays ? '' : undefined}>
        <div className={s.headName}>
          {sign && <span className={s.headMark}><PixelSign name={sign} size={20} /></span>}
          <h2 id={own} aria-label={name} className={s.areaTitle} data-opens={href === undefined ? undefined : ''}>{href === undefined ? words : <Link variant="plain" href={href}><bdi>{words}</bdi></Link>}</h2>
          {count != null && <span className={s.headCount}><span className={tone ? lit.count : s.count}>{count}</span></span>}
        </div>
        {(tools || action) && <div className={s.acts} {...toolbarSizeProps('32')}>{tools}{action}</div>}
      </div>
      {note && <p className={s.note}>{note}</p>}
      <div className={s.areaBody} data-flush={flush ? '' : undefined} data-yields={yields ? '' : undefined}>{children}</div>
      {foot && <div className={s.foot}>{foot}</div>}
    </section>
  );
}

export interface ReadingProps {
  value: ReactNode;
  /** What the figure counts: read on from it as one phrase ("7 Signed up"). */
  label: ReactNode;
  /** The limit the figure is part of, said right after it ("of 100"). */
  of?: ReactNode;
  /** What the figure means, a few words: "ready to spend". */
  means?: ReactNode;
  tone?: 'good' | 'warn' | 'bad';
  /** `quiet`: a line of text beside a larger one ("Fewer than 3 paying"). */
  size?: 'md' | 'lg' | 'quiet';
}

/** Readings side by side, in even columns. `line`: one after the other on one line of text. */
export function Readings({ children, line }: { children: ReactNode; line?: boolean }) {
  return <div className={s.readings} data-line={line ? '' : undefined}>{children}</div>;
}

export function Reading({ value, label, of, means, tone, size = 'md' }: ReadingProps) {
  return (
    <div className={s.reading}>
      <FigureWords value={value} words={label} size={size === 'lg' ? 'lead' : size} {...(of !== undefined ? { of } : {})} {...(tone ? { tone } : {})} />
      {means && <span className={s.means}>{means}</span>}
    </div>
  );
}

/** What stands before a name. Give one of them. */
export interface ThingMark {
  /** A computer: its colour. */
  colour?: string | null;
  /** A Bot: its name, which gives its face. */
  bot?: string;
  sign?: PixelSignName;
  /** Anything else, 24 px at most (a program's BrandMark). */
  mark?: ReactNode;
}

function Mark({ colour, bot, sign, mark }: ThingMark) {
  if (mark != null) return <span className={s.mark}>{mark}</span>;
  if (bot !== undefined) return <span className={cx(s.mark, s.face)}><BotMark name={bot} size="rail" /></span>;
  if (sign) return <span className={s.mark}><PointSign><PixelSign name={sign} size={22} /></PointSign></span>;
  if (colour === undefined) return null;
  return <span className={s.mark}><ComputerSign color={colour} size={24} /></span>;
}

/** Where a press on the whole row or tile leads: an address or something to do. */
export interface ThingOpens {
  href?: string;
  onPress?: () => void;
  selected?: boolean;
}

/** <bdi>: a name, a question or a path keeps its own direction in a page that reads from right to left. Its title is drawn only where
 *  the words are cut (kit/overlays/titleTips.ts). `quiet`: the row has a hover of its own. */
function Name({ name, href, onPress, selected, quiet }: { name: string; quiet?: boolean } & ThingOpens) {
  const words = <bdi title={quiet ? undefined : name}>{name}</bdi>;
  if (href !== undefined) return <Link href={href} variant="plain" className={cx(s.name, s.open)} aria-current={selected ? 'true' : undefined}>{words}</Link>;
  if (onPress) return <AriaButton className={cx(s.name, s.open)} onPress={onPress} aria-current={selected ? 'true' : undefined}>{words}</AriaButton>;
  return <span className={s.name}>{words}</span>;
}

export interface ThingState {
  /** on: works. wait: needs the person. bad: failed. off: paused, stopped, closed. soon: comes by itself. unsure: not known. */
  tone: 'on' | 'wait' | 'bad' | 'off' | 'soon' | 'unsure';
  label: ReactNode;
}

export function StateWord({ tone, label }: ThingState) {
  return <span className={s.state} data-tone={tone}><span className={s.dot} aria-hidden="true" />{label}</span>;
}

/** The list around ThingRow: its rows share their columns. */
export function Rows({ children, label }: { children: ReactNode; label?: string }) {
  return <div className={s.rowsBox}><ul className={s.rows} aria-label={label}>{children}</ul></div>;
}

export interface ThingRowProps extends ThingMark, ThingOpens {
  name: string;
  /** Its full or technical name, on hover, where `name` is a plain one ("Agent sign-in"). Only what nobody needs to go on. */
  hint?: string;
  /** Second line: what it does now, its address. */
  line?: ReactNode;
  state?: ThingState;
  /** Country code and the name of the place. */
  place?: { country?: string | null; name: ReactNode };
  /** A number or time at the right edge. */
  end?: ReactNode;
  /** Quiet buttons at the right edge; they keep their own press. */
  actions?: ReactNode;
}

export function ThingRow({ name, hint, line, state, place, end, actions, href, onPress, selected, ...mark }: ThingRowProps) {
  const more = useHoverTip<HTMLSpanElement>(hint);
  return (
    <li className={s.row} data-two={line ? '' : undefined} data-opens={href !== undefined || onPress ? '' : undefined} data-selected={selected ? '' : undefined}>
      <Mark {...mark} />
      <span className={s.words} {...more.on}>
        <Name name={name} href={href} onPress={onPress} selected={selected} quiet={!!hint} />
        {line && <span className={s.line}>{typeof line === 'string' ? <bdi title={hint ? undefined : line}>{line}</bdi> : line}</span>}
      </span>
      {more.tip}
      {state && <StateWord {...state} />}
      {place && <span className={s.place}><CountryFlag code={place.country}>{place.name}</CountryFlag></span>}
      {end != null && <span className={s.end}>{end}</span>}
      {actions && <span className={s.rowActs}>{actions}</span>}
    </li>
  );
}

export interface ThingTile extends ThingMark, ThingOpens {
  id: string;
  name: string;
  /** Three to five words. */
  words?: ReactNode;
}

export function ThingTiles({ items, label }: { items: readonly ThingTile[]; label?: string }) {
  return (
    <ul className={s.tiles} aria-label={label}>
      {items.map(({ id, name, words, href, onPress, selected, ...mark }) => (
        <li key={id} className={s.tile} data-opens={href !== undefined || onPress ? '' : undefined} data-selected={selected ? '' : undefined}>
          <Mark {...mark} />
          <span className={s.tileWords}>
            <Name name={name} href={href} onPress={onPress} selected={selected} />
            {words && <span className={s.line}>{words}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** A word with a dotted line under it; its explanation (200 characters at most) opens on hover or a press. */
export function Term({ children, tip }: { children: ReactNode; tip: string }) {
  return <InfoTip text={tip} subject={plainText(children)}>{children}</InfoTip>;
}

/** The illustration of an empty page, by its scene name. */
const EMPTY: Record<SceneName, IllusName> = {
  computers: 'computer', bots: 'newbot', ai: 'agent', files: 'files', notes: 'notes', mail: 'mail', vault: 'vault', schedules: 'schedule', scripts: 'script', domains: 'web', programs: 'apps', vms: 'server',
  board: 'board', browsers: 'browsers', api: 'tunnel', guide: 'notes', support: 'support', billing: 'wallet', referrals: 'people', account: 'people', feed: 'feed', home: 'newbot',
};

/** Nothing here yet: the illustration, one sentence, the one button. Goes into a flush Area or stands on a working page. `picture`: another
 *  illustration than the one of its `scene`. */
export function EmptyScene({ scene, picture, title, why, action }: { scene: SceneName; picture?: IllusName; title: string; why?: ReactNode; action?: ReactNode }) {
  return (
    <div className={cx(s.empty, s.world)}>
      <Illustration name={picture ?? EMPTY[scene]} px={96} className={s.emptyPicture} empty />
      <div className={s.emptyWords}>
        <h2 className={s.emptyTitle}>{title}</h2>
        {why && <p className={s.why}>{why}</p>}
        {action && <div className={s.acts}>{action}</div>}
      </div>
    </div>
  );
}
