// The list of emails on the web: the full width, one line per email. Above it one search field with its filters inside, then
// one toolbar: tick all, read again, more, the actions for the ticked ones, and which emails of the folder are in sight.
// MailList.tsx owns what is read, ticked and written; a terminal keeps the kit's table.
import { hostEnv } from '@core';
import { Button, Checkbox, DateField, Faq, TextField, Icon, IconButton, PixelSign, Popover, PopoverBody, SrOnly, Stack, formatDate, formatNumber, useStrings, usePageShortcuts, byLocale, formatTime, When, type DataView, type IconName, type PixelSignName, type ViewFilter } from '@kit';
import { ListSearch } from '@kit/data/ListSearch';
import { QuestionsSlot } from '@kit/layouts/headQuestions';
import { memo, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { PageLead, Surface } from '@kit/look';
import { pageFaq } from '../faq';
import type { MessageRow } from '../logic';
import strings from '../strings.en.json';
import { Select } from './Choose';
import s from './Inbox.module.css';

/** Archive's sign, everywhere on the web. */
export const ARCHIVE_ICON: IconName = 'file-archive';

/** What a row, the toolbar or an open email can do: an icon with its words. */
export interface Act { id: string; icon: IconName; label: string; run: () => void; isDisabled?: boolean | undefined; disabledReason?: string | undefined }

const short = byLocale((locale) => new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }));
/** Today's emails by the clock, this year's by the day, older ones by the date. */
export function shortTime(at: number, now: number): string {
  const d = new Date(at), n = new Date(now);
  if (d.toDateString() === n.toDateString()) return formatTime(d);
  return d.getFullYear() === n.getFullYear() ? short().format(d) : formatDate(d);
}

const ANY = '__any';
/** What the server is asked beside the list's own filters: a part of the sender's name or address, the first and the last day. */
export interface MoreAsked { from: string; since: string; until: string; set: (key: 'from' | 'since' | 'until', value: string) => void; clear: () => void }

/** The first second of a day (YYYY-MM-DD) where the person is, `plus` days later; undefined for anything that is no day. */
export function dayStart(day: string | undefined, plus = 0): number | undefined {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day ?? '');
  if (!m) return undefined;
  const at = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + plus).getTime();
  return Number.isNaN(at) || at < 0 ? undefined : Math.floor(at / 1000);
}

/** The sender's field: asked once the typing rests. */
function SenderField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useStrings(strings);
  const [text, setText] = useState(value);
  const ask = useRef(onChange);
  ask.current = onChange;
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text.trim() === value) return;
    const id = window.setTimeout(() => ask.current(text.trim()), 400);
    return () => window.clearTimeout(id);
  }, [text]); // eslint-disable-line react-hooks/exhaustive-deps -- only typing starts the wait
  return <TextField label={t('inbox.from')} placeholder={t('inbox.fromHint')} value={text} onChange={setText} />;
}

/** The search with its filters in one field: the filters open from its end, the ones that are on stand in it. */
function FindField({ view, filters, label, asks, onClear }: { view: DataView<MessageRow>; filters: readonly ViewFilter<MessageRow>[]; label: string; asks: MoreAsked; onClear: () => void }) {
  const t = useStrings(strings);
  const on = view.query.filters;
  const set = (id: string, value: string | undefined) => view.setFilter(id, value === undefined ? undefined : { kind: 'single', value });
  // The mailbox stands in the menu and in the title: it is no filter that somebody forgot.
  const chips = filters.filter((f) => f.id !== 'mb' && on[f.id]);
  const day = (d: string) => formatDate((dayStart(d) ?? 0) * 1000);
  const more = ([['from', asks.from], ['since', asks.since && t('inbox.sinceDay', { day: day(asks.since) })], ['until', asks.until && t('inbox.untilDay', { day: day(asks.until) })]] as const).filter(([, words]) => words);
  return (
    <div className={s.find}>
      <ListSearch view={view} label={label} size="md" className={s.search} />
      {chips.map((f) => (
        <Button key={f.id} size="sm" variant="secondary" icon="x" chip={false} aria-label={t('inbox.filterOff', { name: f.options?.find((o) => o.value === on[f.id])?.label ?? f.label })} onPress={() => set(f.id, undefined)}>
          {f.options?.find((o) => o.value === on[f.id])?.label ?? f.label}
        </Button>
      ))}
      {more.map(([k, words]) => (
        <Button key={k} size="sm" variant="secondary" icon="x" chip={false} aria-label={t('inbox.filterOff', { name: words })} onPress={() => asks.set(k, '')}>{words}</Button>
      ))}
      <Popover label={t('inbox.filters')} title={t('inbox.filters')} placement="bottom end" trigger={<IconButton icon="sliders" label={t('inbox.filters')} />}>
        <PopoverBody label={t('inbox.filters')}>
          <Stack gap={4}>
            <SenderField value={asks.from} onChange={(v) => asks.set('from', v)} />
            <DateField label={t('inbox.since')} value={asks.since} onChange={(v) => asks.set('since', v)} {...(asks.until ? { maxValue: asks.until } : {})} />
            <DateField label={t('inbox.until')} value={asks.until} onChange={(v) => asks.set('until', v)} {...(asks.since ? { minValue: asks.since } : {})} />
            {filters.map((f) => ((f.options?.length ?? 0) === 1 ? (
              <Checkbox key={f.id} label={f.options![0]!.label} isSelected={on[f.id] === f.options![0]!.value} onChange={(x) => set(f.id, x ? f.options![0]!.value : undefined)} />
            ) : (
              <Select key={f.id} label={f.label} value={on[f.id] ?? ANY} onChange={(v: string) => set(f.id, v === ANY ? undefined : v)} description={typeof f.anyDescription === 'string' ? f.anyDescription : undefined}
                options={[{ value: ANY, label: t('inbox.any') }, ...(f.options ?? []).map((o) => ({ value: o.value, label: String(o.label) }))]} />
            )))}
            {(view.isFiltered || more.length > 0) && <Button variant="ghost" size="sm" onPress={onClear}>{t('inbox.clear')}</Button>}
          </Stack>
        </PopoverBody>
      </Popover>
    </div>
  );
}

/** Which emails of the folder are in sight, and the arrows to the newer and the older ones. */
export function Range({ text, newer, older, labels }: { text: string; newer: (() => void) | undefined; older: (() => void) | undefined; labels: readonly [string, string] }) {
  return (
    <span className={s.range}>
      {text && <span>{text}</span>}
      <IconButton icon="chevron-left" label={labels[0]} isDisabled={!newer} onPress={() => newer?.()} />
      <IconButton icon="chevron-right" label={labels[1]} isDisabled={!older} onPress={() => older?.()} />
    </span>
  );
}

export interface InboxProps {
  title: string;
  /** The folder's sign, as the menu draws it. */
  sign: PixelSignName;
  /** Under the title: only what changes what one can do here. */
  note?: string | undefined;
  /** At the title's end: Compose, where no menu carries it. */
  lead?: ReactNode;
  /** The folders, where no menu beside the page lists them. */
  folders?: ReactNode;
  rows: readonly MessageRow[];
  /** Read, and there is no email: nothing to tick. */
  nothing: boolean;
  /** In place of the rows: loading, empty, failed. */
  state: ReactNode;
  view: DataView<MessageRow>;
  filters: readonly ViewFilter<MessageRow>[];
  asks: MoreAsked;
  onClear: () => void;
  searchLabel: string;
  rowKey: (r: MessageRow) => string;
  /** Who wrote it, and how many more ("+2"): a long name is cut, the number never. */
  who: (r: MessageRow) => { name: string; more?: string | undefined };
  subject: (r: MessageRow) => string;
  /** What stands before the time: the +tag, the delivery. */
  marks: (r: MessageRow) => ReactNode;
  /** All that `marks` reads for this email beside the email itself: its row is drawn again when one of these changes. */
  marksFrom: (r: MessageRow) => readonly unknown[];
  star: (r: MessageRow) => { on: boolean; press: () => void } | null;
  acts: (r: MessageRow) => readonly Act[];
  menu: ReactNode;
  /** The actions for the ticked emails. */
  bulk: readonly Act[];
  mayTick: boolean;
  onRefresh: () => void;
  refreshing: boolean;
  range: { from: number; to: number; total: number | undefined; newer: (() => void) | undefined; older: (() => void) | undefined };
  openId: string | undefined;
  onOpen: (r: MessageRow) => void;
  /** Beside an open email: two lines per email. */
  beside: boolean;
  now: number;
  /** Where the list was left, and which email was opened from it. */
  place: RefObject<{ top: number; id: string | undefined }>;
}

/** What a row's presses do, as the list stands at the press. */
interface RowPresses {
  tick: (r: MessageRow, on: boolean) => void;
  star: (r: MessageRow) => void;
  act: (r: MessageRow, id: string) => void;
  open: (r: MessageRow) => void;
}
interface EmailRowProps {
  t: ReturnType<typeof useStrings<typeof strings>>;
  r: MessageRow;
  id: string;
  on: boolean;
  open: boolean;
  mayTick: boolean;
  /** Undefined: it takes no star. */
  star: boolean | undefined;
  who: { name: string; more?: string | undefined };
  subject: string;
  marks: ReactNode;
  marksFrom: readonly unknown[];
  time: string;
  acts: readonly Act[];
  live: RefObject<RowPresses>;
}
const sameActs = (a: readonly Act[], b: readonly Act[]) => a.length === b.length
  && a.every((x, i) => { const y = b[i]!; return x.id === y.id && x.icon === y.icon && x.label === y.label && !x.isDisabled === !y.isDisabled && x.disabledReason === y.disabledReason; });
/** The same email, read again: once one has left the list, every later one comes as a new object with the same content. */
const sameEmail = (a: MessageRow, b: MessageRow) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** Whether a row would look the same: its presses are looked up at the press (`live`), so new functions alone change nothing. */
function sameRow(a: EmailRowProps, b: EmailRowProps): boolean {
  return a.t === b.t && sameEmail(a.r, b.r) &&a.id === b.id && a.on === b.on && a.open === b.open && a.mayTick === b.mayTick && a.star === b.star && a.who.name === b.who.name && a.who.more === b.who.more
    && a.subject === b.subject && a.time === b.time && a.live === b.live && a.marksFrom.length === b.marksFrom.length && a.marksFrom.every((x, i) => Object.is(x, b.marksFrom[i])) && sameActs(a.acts, b.acts);
}
/** One email. Drawn again only when something of its own changes, so a press on one never waits for all the others. */
const EmailRow = memo(function EmailRow({ t, r, id, on, open, mayTick, star, who, subject, marks, time, acts, live }: EmailRowProps) {
  const count = r.count ?? 1;
  return (
    <li data-row-id={id} data-unread={r.unread ? '' : undefined} data-ticked={on ? '' : undefined} data-open={open ? '' : undefined}>
      {mayTick && <Checkbox className={s.tick!} aria-label={t('inbox.tick', { subject })} isSelected={on} onChange={(x) => live.current.tick(r, x)} />}
      <span className={s.star}>{star !== undefined && <IconButton size="sm" icon="star" label={t(star ? 'inbox.starOff' : 'inbox.starOn')} pressed={star} onPress={() => live.current.star(r)} />}</span>
      <button type="button" className={s.email} data-email={id} aria-current={open ? 'true' : undefined} onClick={() => live.current.open(r)}>
        <span className={s.who}>{r.unread && <SrOnly>{t('col.unreadMark')} </SrOnly>}<bdi data-tip={who.name}>{who.name}</bdi>{who.more && <span>{who.more}</span>}</span>
        <span className={s.what}><bdi className={s.subject} data-tip={subject}>{subject}</bdi>{r.snippet && <bdi className={s.first}>{r.snippet}</bdi>}</span>
        <span className={s.marks}>{marks}{r.attachments && <Icon name="paperclip" size="sm" label={t('col.attMark')} />}</span>
        <span className={s.count}>{count > 1 && <><span aria-hidden="true">{formatNumber(count)}</span><SrOnly>{t('reader.count', { count })}</SrOnly></>}</span>
        <span className={s.time}><When at={r.at} text={time} /></span>
      </button>
      <span className={s.acts}>{acts.map((a) => <IconButton key={a.id} size="sm" icon={a.icon} label={a.label} isDisabled={a.isDisabled} disabledReason={a.disabledReason} onPress={() => live.current.act(r, a.id)} />)}</span>
    </li>
  );
}, sameRow);

export function Inbox(p: InboxProps) {
  const t = useStrings(strings);
  const phone = !useIsWide(768);
  const { rows, view, rowKey, range } = p;
  const box = useRef<HTMLDivElement>(null);
  const ticked = rows.filter((r) => view.selected.has(rowKey(r)));
  const tick = (r: MessageRow, on: boolean) => {
    const next = new Set(view.selected);
    if (on) next.add(rowKey(r)); else next.delete(rowKey(r));
    view.setSelected(next);
  };
  const live = useRef<RowPresses>(null!);
  live.current = {
    tick,
    star: (r) => p.star(r)?.press(),
    act: (r, id) => { const a = p.acts(r).find((x) => x.id === id); if (a && !a.isDisabled) a.run(); },
    open: (r) => { p.place.current = { top: box.current?.scrollTop ?? 0, id: rowKey(r) }; p.onOpen(r); },
  };
  const presses = () => [...(box.current?.querySelectorAll<HTMLElement>('[data-email]') ?? [])];
  const at = () => presses().findIndex((x) => x.closest('li')?.contains(document.activeElement));
  const step = (by: number) => {
    const all = presses(), i = at();
    all[i < 0 ? 0 : Math.max(0, Math.min(all.length - 1, i + by))]?.focus();
  };
  const here = () => rows[at()];
  const act = (id: string) => { const r = here(); const a = r && p.acts(r).find((x) => x.id === id); if (a && !a.isDisabled) a.run(); };
  usePageShortcuts([
    { key: 'j', label: t('key.next'), palette: false, run: () => step(1) },
    { key: 'k', label: t('key.prev'), palette: false, run: () => step(-1) },
    { key: 'ArrowDown', label: t('key.next'), palette: false, run: () => step(1) },
    { key: 'ArrowUp', label: t('key.prev'), palette: false, run: () => step(-1) },
    { key: 'x', label: t('key.tick'), palette: false, enabled: p.mayTick, run: () => { const r = here(); if (r) tick(r, !view.selected.has(rowKey(r))); } },
    { key: 'e', label: t('reader.archive'), palette: false, enabled: !p.beside, run: () => act('archive') },
  ]);
  // Back from an email: the same place, on the email that was open.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.scrollTop = p.place.current.top;
    const was = p.beside ? undefined : presses().find((x) => x.dataset.email === p.place.current.id);
    was?.focus({ preventScroll: true });
    was?.scrollIntoView?.({ block: 'nearest' });
    p.place.current.id = undefined;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, as the list comes back
  // Another page starts at its top.
  const from = useRef(range.from);
  useEffect(() => {
    if (from.current !== range.from && box.current) box.current.scrollTop = 0;
    from.current = range.from;
  }, [range.from]);
  const text = range.to === 0 ? '' : range.from === range.to && range.total !== undefined ? t('inbox.oneOf', { at: formatNumber(range.from), total: formatNumber(range.total) }) : range.total !== undefined
    ? t('inbox.rangeOf', { from: formatNumber(range.from), to: formatNumber(range.to), total: formatNumber(range.total) })
    // The server says no total: that there are more is said, never a number that nobody counted.
    : t(range.older ? 'inbox.rangeMany' : 'inbox.range', { from: formatNumber(range.from), to: formatNumber(range.to) });
  return (
    <section className={s.inbox} data-beside={p.beside ? '' : undefined} aria-label={p.title}>
      {phone ? (
        // A phone: the Hub's one 52 px head, whose title opens the other places of Email.
        <div className={s.phoneTop}>
          <PageLead title={p.title} action={p.lead} />
          {p.note && <p>{p.note}</p>}
          <FindField view={view} filters={p.filters} label={p.searchLabel} asks={p.asks} onClear={p.onClear} />
        </div>
      ) : (
        <header className={s.top}>
          <div className={s.names}><PixelSign name={p.sign} size={24} /><h1 tabIndex={-1} data-hub-title="">{p.title}</h1>{p.note && <p>{p.note}</p>}</div>
          <FindField view={view} filters={p.filters} label={p.searchLabel} asks={p.asks} onClear={p.onClear} />
          <QuestionsSlot />
          {p.lead}
        </header>
      )}
      <Faq faq={{ items: pageFaq(t).items }} />
      {p.folders && <div className={s.folders}>{p.folders}</div>}
      <Surface className={s.sheet!}>
      <div className={s.bar} role="toolbar" aria-label={t('inbox.toolbar')}>
        {p.mayTick && !p.nothing && (
          <Checkbox className={s.tick!} aria-label={t('inbox.tickAll')} isDisabled={rows.length === 0} isSelected={rows.length > 0 && ticked.length === rows.length} isIndeterminate={ticked.length > 0 && ticked.length < rows.length}
            onChange={(on) => view.setSelected(new Set(on && ticked.length === 0 ? rows.map(rowKey) : []))} />
        )}
        {ticked.length > 0 ? (
          <>
            <span className={s.many}>{t('inbox.ticked', { count: ticked.length })}</span>
            {p.bulk.map((a) => <IconButton key={a.id} icon={a.icon} label={a.label} isDisabled={a.isDisabled} disabledReason={a.disabledReason} onPress={a.run} />)}
          </>
        ) : (
          <>
            <IconButton icon="reload" label={t('inbox.refresh')} busy={p.refreshing} onPress={p.onRefresh} />
            {p.menu}
          </>
        )}
        {text && <Range text={text} newer={range.newer} older={range.older} labels={[t('inbox.newer'), t('inbox.older')]} />}
      </div>
      <div className={s.scroll} ref={box} onScroll={(e) => { p.place.current.top = e.currentTarget.scrollTop; }}>
        {p.state ?? (
          <ul className={s.rows}>
            {rows.map((r) => {
              const id = rowKey(r);
              return (
                <EmailRow key={id} t={t} r={r} id={id} on={view.selected.has(id)} open={id === p.openId} mayTick={p.mayTick} star={p.star(r)?.on} who={p.who(r)} subject={p.subject(r)}
                  marks={p.marks(r)} marksFrom={p.marksFrom(r)} time={shortTime(r.at, p.now)} acts={p.acts(r)} live={live} />
              );
            })}
          </ul>
        )}
      </div>
      </Surface>
    </section>
  );
}

/** The narrow window: the list alone, or the email alone. */
export function useIsWide(min: number): boolean {
  const web = hostEnv().browserPage === true;
  const [wide, setWide] = useState(() => web && window.innerWidth >= min);
  useEffect(() => {
    if (!web) return;
    const see = () => setWide(window.innerWidth >= min);
    window.addEventListener('resize', see);
    return () => window.removeEventListener('resize', see);
  }, [web, min]);
  return wide;
}
