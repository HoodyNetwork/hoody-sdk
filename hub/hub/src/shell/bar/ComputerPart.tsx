// The computer in the bar: the Hub's one dropdown (kit/pick), and beside its rows how the computer under the pointer is now.
// Those readings live in the opened list only, so a closed bar asks for nothing.
import { useEffect, useId, useState } from 'react';
import { Button, Link } from 'react-aria-components';
import { computerHref, computerSel } from '@core';
import { Button as KitButton } from '@kit/controls/Button';
import { ComputerLetter } from '@kit/data/ComputerRow';
import { useComputerStateSays } from '@kit/data/ComputerRow.pure';
import { Icon } from '@kit/icons';
import { Lamp } from '@kit/chat/Lamp';
import { useGo, usePathname, useSearch } from '@kit/nav';
import { useStrings } from '@kit/strings';
import { HoverCard, PixelSign, type PixelSignName } from '@kit';
import { HoverWords } from '@kit/overlays/HoverCard';
import { Pick, type PickBit, type PickRow } from '@kit/pick';
import { ComputerPower } from '@kit/pick/ComputerPower';
import { useComputerPower } from '@kit/pick/useComputerPower';
import { useStateBits } from '@kit/pick/useStateBits';
import { shownStateOf, useComputerLight, useShellData, type ShellComputer } from '../context';
import { useGetComputerLink, useGetServerLink, useSwitcherOpener } from '../Switchers';
import shell from '../strings.en.json';
import { Glance, type GlanceNow } from './glance';
import { segment } from '../pageLinks';
import { SignalBars } from '@kit/pick/SignalBars';
import { SignalCard, useSignal, useSignalCard } from './SignalBars';
import { useSwitchMark } from './switchMark';
import { useNamedHere, useSwitchHere } from '../way/way';
import { listsAll } from '../way/way.pure';
import strings from './strings.en.json';
import s from './bar.module.css';

const WAYS: Record<GlanceNow['ways'][number]['id'], PixelSignName> = { terminal: 'terminal', screen: 'screen', browser: 'browser', files: 'folder' };
const STATES = { failed: 'state.failed', ended: 'state.ended', restarting: 'state.restarting' } as const;
/** A change under way, as the state it is. */
const GOING = { start: 'starting', resume: 'starting', restart: 'restarting', stop: 'stopping' } as const;

const pct = (v: number | null | undefined) => (v == null ? undefined : `${Math.round(v)}%`);
const part = (v: { used: number; total: number } | null | undefined) => (v && v.total > 0 ? pct((v.used / v.total) * 100) : undefined);

/** How one computer is now, and the ways into it. What changes it stands above, under its name (ComputerPower). */
export function Now({ computer: c }: { computer: ShellComputer }) {
  const t = useStrings(strings);
  const going = useComputerPower().going(c.id, shownStateOf(c));
  const running = shownStateOf(c) === 'running';
  return <Glance id={c.id}>{(now) => {
    const size = [(c.location ?? '').split(' · ').slice(1).join(' '), now?.cores && t('computer.cores', { count: now.cores }), now?.memoryGb && t('computer.ram', { count: now.memoryGb })].filter(Boolean).join(', ');
    const reading = (label: string, value: string | undefined) => <div><dt>{label}</dt><dd>{value ?? (now === undefined || now?.loading ? <span className={s.bone} /> : '—')}</dd></div>;
    return <div className={s.now}>
      {size && <p>{size}</p>}
      {going ? null : !running ? <p className={s.quiet}>{t('now.stopped', { name: c.name })}</p> : <>
        <dl className={s.readings}>
          {reading(t('now.cpu'), pct(now?.usage?.cpu))}
          {reading(t('now.memory'), part(now?.usage?.mem))}
          {reading(t('now.disk'), part(now?.usage?.disk))}
          {reading(t('now.up'), now?.up)}
        </dl>
        {(now === null || now?.failed) && <p className={s.quiet}>{t('now.unread')}{now && <> <KitButton size="sm" variant="ghost" onPress={now.retry}>{t('now.retry')}</KitButton></>}</p>}
        <div className={s.ways}>
          {(Object.keys(WAYS) as (keyof typeof WAYS)[]).map((id) => {
            const open = now?.ways.find((w) => w.id === id)?.open;
            return <Button key={id} className={s.way} isDisabled={!open} onPress={() => open?.()} aria-label={t('now.openOn', { what: t(`way.${id}`), name: c.name })}>
              <PixelSign name={WAYS[id]} size={22} /><span>{t(`way.${id}`)}</span>
            </Button>;
          })}
        </div>
        {now?.look.slice(0, 2).map((p) => <Link key={p.id} className={s.line} href={now.programsHref(computerSel(c))}>
          <Lamp state="failed" /><bdi>{p.name}</bdi><small>{t(p.state in STATES ? STATES[p.state as keyof typeof STATES] : 'state.unknown')}</small>
        </Link>)}
        {now?.programs !== undefined && <Link className={s.line} href={now.programsHref(computerSel(c))}>{t('now.programs', { count: now.programs })}<Icon name="chevron-right" size="sm" /></Link>}
      </>}
      <Link className={s.line} href={computerHref(computerSel(c))}>{t('now.settings', { name: c.name })}<Icon name="chevron-right" size="sm" /></Link>
    </div>;
  }}</Glance>;
}

/** On a page that shows every computer at once (listsAll) the bar says so. The chosen computer stays chosen, is marked in the
 *  list, and is named again on the next page. */
export function ComputerPart() {
  const t = useStrings(strings);
  const h = useStrings(shell);
  const go = useGo();
  const data = useShellData();
  const path = usePathname();
  const search = useSearch();
  const [picked, setPicked] = useState<string>();
  useEffect(() => setPicked(undefined), [path]);
  // A link in the detail leads to another page (Logs, everything about it): the list doesn't stay open over it.
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path, search]);
  const switching = useSwitchHere();
  const named = useNamedHere();
  const get = useGetComputerLink();
  const server = useGetServerLink();
  const bitsOf = useStateBits();
  const says = useComputerStateSays();
  const lightOf = useComputerLight();
  const mark = useSwitchMark('computer', 'Alt+C');
  const power = useComputerPower();
  // The realm whose list Try again last read again from here.
  const [retriedIn, setRetriedIn] = useState<string>();
  const known = data.computers.length > 0;
  const read = known ? undefined : data.computersRead;
  // Over with that read: a later one that nobody asked for here is a plain load again.
  useEffect(() => (read === 'loading' ? () => setRetriedIn(undefined) : undefined), [read]);
  // One picked on such a page is named there too: a press that changed nothing to see would look broken. The way back knows
  // which was picked, so a step back says "All computers" again; `picked` is for the one that was chosen already (no step).
  const everywhere = known && listsAll(segment(path), search) && !named && picked !== segment(path);
  const here = data.computers.find((c) => c.id === data.computerId);
  // Measured only while it is to be seen: in the bar, or in the open list.
  const [near, setNear] = useState(false);
  const signal = useSignal(everywhere && !open ? undefined : here, near);
  const card = useSignalCard(signal);
  const cardWords = useId();
  const shows = known || !!get || (!!read && !!data.retryComputers);
  useSwitcherOpener(shows);
  if (!shows) return null;
  const stateBits = (c: ShellComputer | undefined): PickBit[] => bitsOf(c?.id, shownStateOf(c));
  // The tip stands alone over the bar, so it says what it is about.
  const tipOf = (c: ShellComputer | undefined) => {
    const shown = shownStateOf(c), going = c && power.going(c.id, shown), state = going ? GOING[going] : lightOf(shown, c?.id);
    return state && says(state);
  };
  // While it runs and was measured, the bars stand in the place of its dot, and its word says both.
  const hereBits = stateBits(here), measured = hereBits[0]?.tone === 'ok' ? signal : undefined;
  const barBits = measured ? hereBits.map((b) => ({ ...b, text: measured.said(b.text), mark: <SignalBars lit={measured.bars} /> })) : hereBits;
  const inBar = everywhere ? undefined : measured;
  const rows: PickRow[] = data.computers.map((c) => {
    const city = (c.location ?? '').split(' · ')[0], state = shownStateOf(c), way = power.way(c.id, state);
    return {
      id: c.id, name: c.name, mark: <ComputerLetter name={c.name} color={c.color} />, sign: 'computer',
      bits: [...stateBits(c), ...(measured && c === here ? [{ text: measured.figure, mark: <SignalBars lit={measured.bars} />, keep: true }] : []), ...(city ? [{ text: city, ...(c.flag ? { flag: c.flag } : {}) }] : [])], flat: true,
      acts: <ComputerPower id={c.id} name={c.name} shown={state} />, busy: !!power.going(c.id, state), ...(way ? { way } : {}),
      more: <Now computer={c} />,
    };
  });
  const all: PickRow = { id: 'all', name: h('top.computerAll'), mark: <PixelSign name="computer" size={20} /> };
  // A list that is not known is never "No computers yet". Try again stays, busy, through the read it started, so the keyboard
  // keeps its place; a read nobody asked for here has none.
  const unread = read === 'unknown' || (read === 'loading' && retriedIn === data.realmId);
  const retry = () => { setRetriedIn(data.realmId); void data.retryComputers?.(); };
  const empty = h(!known ? 'top.computerNoneYet' : data.computerId ? 'top.computerUnlisted' : 'top.computerAll');
  // A press opens the list and closes the card, and none comes while the list stands.
  return <HoverCard over under card={inBar && !open ? () => <SignalCard signal={inBar} /> : null} {...(inBar ? { describedBy: cardWords } : {})}><span ref={mark} className={s.computer} onPointerEnter={() => setNear(true)} onPointerLeave={() => setNear(false)} onFocus={() => setNear(true)} onBlur={() => setNear(false)} title={inBar ? undefined : tipOf(here && !everywhere ? here : undefined)}>
    <Pick label={h('top.computer')} className={s.pick} sign="computer" memory="computer" isOpen={open} onOpenChange={setOpen} at={data.realmId} rows={read ? undefined : rows}
      value={data.computerId} {...(everywhere ? { fieldRow: all } : {})}
      onRow={(r) => { if (r.id === data.computerId) setPicked(segment(path)); return false; }}
      onChange={(id) => { switching(() => data.setComputer?.(id)); setPicked(named === undefined ? segment(path) : undefined); }} placeholder={empty} emptyText={h('top.computerNoneYet')} searchPlaceholder={t('computer.search')}
      fieldBits={here && !everywhere ? barBits : []}
      loadingText={h('top.computerLoading')} status={unread ? { error: new Error(h('top.computerNotLoaded')), retrying: read === 'loading', ...(data.retryComputers ? { onRetry: retry } : {}) } : undefined}
      add={get ? { label: h('top.getComputer'), onPress: () => go(get.href) } : undefined}
      foot={(known && data.clearComputer) || server ? (close) => <>
        {known && data.clearComputer && <Button className={s.footButton} onPress={() => { close(); if (data.computerId) switching(() => data.clearComputer?.()); }}>{h('top.computerAll')}</Button>}
        {server && <Link className={s.footButton} href={server.href} onPress={close}>{t('computer.getServer')}</Link>}
      </> : undefined} />
    {inBar && card && <HoverWords id={cardWords} text={`${card.route && `${card.route}. `}${card.text}`} />}
  </span></HoverCard>;
}
