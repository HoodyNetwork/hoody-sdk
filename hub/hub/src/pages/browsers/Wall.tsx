// The wall: every running browser as a tile, what waits for the person first. A tile shows a still picture of the page
// (stills.ts); a press on it opens the browser large, with its real window. Only the tiles in sight get pictures.
import { useState, type ReactNode } from 'react';
import { fixtureModeActive } from '@core';
import { ActionMenu, Button, Checkbox, ConfirmDialog, CopyButton, IconButton, PixelSign, SegmentedControl, Skeleton, Wallpaper, formatElapsed, formatTime, showErrorToast, showToast, useGo, useIsPhone, useSearchParam, useStrings } from '@kit';
import { Surface, SurfaceBar, useRoom } from '@kit/look';
import { Lamp } from '../../kit/chat/Lamp';
import { EmptyPicture } from '../../kit/states/EmptyPicture';
import { openAgain, stopAll } from './data';
import { GiveTask } from './agent/GiveTask';
import { useTileAgent } from './agent/TileAgent';
import { addressesOf, LAMP, useDoing, useTitle } from './farm';
import { Signs } from './Signs';
import { Where } from './Where';
import { browserLink } from './links';
import { Firefox } from './Firefox';
import { doingOf, isIdle, type Doing, type Item, type Machine } from './logic';
import { SampleScreen } from './SampleScreen';
import { openedAgain, useKeptPrivate, useOnScreen, useStill, useStills } from './stills';
import strings from './strings.en.json';
import { useAct } from './useAct';
import { wallColumns, type WallSize } from './wallColumns';
import s from './wall.module.css';

const SIZES: readonly WallSize[] = ['4', '9', '16'];
const KINDS = ['all', 'waits', 'works', 'free'] as const;

/** `stopped`: all that were asked for have stopped, or have their agent. */
export function useBulk(stopped: () => void) {
  const t = useStrings(strings);
  const title = useTitle();
  const [stopping, setStopping] = useState<readonly Item[]>();
  const [task, setTask] = useState<readonly Item[]>();
  const [busy, setBusy] = useState(false);
  const stop = async () => {
    const rows = stopping ?? [];
    setBusy(true);
    const done = await stopAll(rows.flatMap(row => row.entry ?? []));
    setBusy(false);
    setStopping(undefined);
    if (done === rows.length) stopped();
    showToast({ tone: done === rows.length ? 'ok' : 'warn', title: done === rows.length ? t('stoppedN', { count: done }) : t('stoppedSome', { done, of: rows.length }) });
  };
  const dialog = task?.length ? <GiveTask rows={task} close={() => setTask(undefined)} given={stopped} /> : stopping && <ConfirmDialog isOpen onOpenChange={open => { if (!open && !busy) setStopping(undefined); }} overlayId="browsers-stop-many"
    title={t('stopN', { count: stopping.length })} confirmLabel={t('stopN', { count: stopping.length })} tone="danger" busy={busy}
    body={<>
      <ul className={s.stopping}>{stopping.map(row => <li key={row.id}><strong>{title(row)}</strong><Where at={row} /></li>)}</ul>
      <p>{t('whyStopMany', { count: stopping.length })}</p>
    </>}
    onConfirm={() => { void stop().catch(error => showErrorToast(t('changeError'), error)); }} />;
  return { hand: setTask, askStop: setStopping, dialog };
}

/** What is done with the ticked browsers. */
export function Picked({ rows, all, clear, bulk }: { rows: readonly Item[]; all?: (() => void) | undefined; clear: () => void; bulk: ReturnType<typeof useBulk> }) {
  const t = useStrings(strings);
  const reachable = rows.filter(row => row.entry?.session?.cdp).length;
  return (
    <div className={s.bar} data-picked="">
      <span className={s.acts}>
        <strong>{rows.length ? t('picked', { count: rows.length }) : t('pickedNone')}</strong>
        {all && <Button size="sm" variant="ghost" onPress={all}>{t('chooseAll')}</Button>}
      </span>
      <span className={s.acts}>
        <Button size="sm" isDisabled={!rows.length} onPress={() => bulk.hand(rows)}>{t('hand')}</Button>
        <CopyButton variant="secondary" secret label={reachable ? t('copyN', { count: reachable }) : t('copyAll')} isDisabled={!reachable} getValue={() => addressesOf(rows)} />
        <Button size="sm" isDisabled={!rows.length} onPress={() => bulk.askStop(rows)}>{t('stopPicked')}</Button>
        <IconButton icon="x" size="sm" label={t('unpick')} onPress={clear} />
      </span>
    </div>
  );
}

export function FarmMenu({ rows, bulk, lookup, reload, choose }: { rows: readonly Item[]; bulk: ReturnType<typeof useBulk>; lookup: () => void; reload: () => void; choose?: (() => void) | undefined }) {
  const t = useStrings(strings);
  const idle = rows.filter(isIdle);
  return <ActionMenu label={t('more')} title={t('title')} size="sm" items={[
    ...(choose ? [{ id: 'choose', label: t('chooseSome'), icon: 'check' as const, isDisabled: !rows.length, onAction: choose }] : []),
    { id: 'idle', label: t('stopIdle', { count: idle.length }), icon: 'stop', isDisabled: !idle.length, disabledReason: t('noIdle'), onAction: () => bulk.askStop(idle) },
    { id: 'number', label: t('number'), icon: 'search', onAction: lookup },
    { id: 'reload', label: t('refresh'), icon: 'reload', onAction: reload },  ]} />;
}

/** `on`: the computer an app would open on, for the line to Firefox. */
export function Wall({ rows, reading, on, lookup, reload }: { rows: readonly Item[]; reading: boolean; on: Machine | undefined; lookup: () => void; reload: () => void }) {
  const t = useStrings(strings);
  const phone = useIsPhone();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [kindParam] = useSearchParam('show');
  const [sizeParam, setSizeParam] = useSearchParam('wall');
  const kind = KINDS.find(id => id === kindParam) ?? 'all';
  const size = SIZES.find(id => id === sizeParam) ?? '9';
  const [page, setPage] = useState(0);
  const count = (id: Doing) => rows.filter(row => doingOf(row) === id).length;
  const shown = rows.filter(row => kind === 'all' || doingOf(row) === kind);
  const pages = Math.max(1, Math.ceil(shown.length / Number(size)));
  const at = Math.min(page, pages - 1);
  const here = shown.slice(at * Number(size), (at + 1) * Number(size));
  const [pointed, setPointed] = useState<string>();
  const paused = useStills(here, pointed);
  const picked = rows.filter(row => ticked.has(row.id));
  // The ticks stay out of sight until the person points at a tile or wants several.
  const [choosing, setChoosing] = useState(false);
  const several = choosing || picked.length > 0;
  const unpick = () => { setTicked(new Set()); setChoosing(false); };
  const bulk = useBulk(unpick);
  const tick = (id: string, on: boolean) => setTicked(old => {
    const next = new Set(old);
    if (on) next.add(id); else next.delete(id);
    return next;
  });
  return (
    <section aria-label={t('wall')} className={s.wall}>
      {several ? <Picked rows={picked} all={picked.length < shown.length ? () => setTicked(new Set(shown.map(row => row.id))) : undefined}
        clear={unpick} bulk={bulk} /> : (
        <div className={s.bar}>
          <SegmentedControl label={t('show')} param="show" items={KINDS.map(id => ({ id, label: t(`show.${id}`), count: id === 'all' ? rows.length : count(id) }))} />
          <span className={s.acts}>
            {phone ? <CopyButton secret label={t('copyAll')} isDisabled={!addressesOf(shown)} getValue={() => addressesOf(shown)} /> : <>
              <span className={s.sizeWord} aria-hidden="true">{t('tilesOn')}</span>
              <SegmentedControl label={t('tilesOn')} value={size} onChange={id => setSizeParam(id === '9' ? undefined : id, { replace: true })} items={SIZES.map(id => ({ id, label: id }))} />
              <CopyButton variant="secondary" secret label={t('copyAll')} isDisabled={!addressesOf(shown)} getValue={() => addressesOf(shown)} />
              <Button size="sm" isDisabled={!rows.length} onPress={() => setChoosing(true)}>{t('chooseSome')}</Button>
            </>}
            <FarmMenu rows={rows} bulk={bulk} lookup={lookup} reload={reload} choose={phone ? () => setChoosing(true) : undefined} />
          </span>
        </div>
      )}
      {paused && here.length > 0 && <p className={s.paused} role="status">{t('paused')}</p>}
      {!rows.length && reading && <Skeleton rows={8} />}
      {!shown.length && !(reading && !rows.length) && <div className={s.none}>{!rows.length && <EmptyPicture icon="programs" name="browsers" size="md" />}<strong>{t(rows.length ? 'noneShown' : 'noneRun')}</strong>{!rows.length && <><span>{t('noneRunWhy')}</span><Firefox on={on} /></>}</div>}
      {here.length > 0 && <Tiles count={here.length} size={size} several={several}>
        {here.map(row => <Tile key={row.id} row={row} ticked={ticked.has(row.id)} tick={on => tick(row.id, on)} hand={() => bulk.hand([row])} small={size === '16'} several={several} point={setPointed} />)}
      </Tiles>}
      {pages > 1 && <nav className={s.pages} aria-label={t('pages')}>
        <IconButton icon="arrow-left" size="sm" label={t('pageBack')} isDisabled={at === 0} onPress={() => setPage(at - 1)} />
        <span>{t('pageOf', { n: at + 1, of: pages })}</span>
        <IconButton icon="arrow-right" size="sm" label={t('pageNext')} isDisabled={at === pages - 1} onPress={() => setPage(at + 1)} />
      </nav>}
      {bulk.dialog}
    </section>
  );
}

/** The tiles in full rows. Until the room is measured, and without a layout, the columns are those of a full page (wall.module.css). */
function Tiles({ count, size, several, children }: { count: number; size: WallSize; several: boolean; children: ReactNode }) {
  const [box, room] = useRoom<HTMLUListElement>();
  const style = room && { gridTemplateColumns: `repeat(${wallColumns(room.width, count, size, room.gap)}, minmax(0, 1fr))` };
  return <ul ref={box} className={s.tiles} data-size={size} data-several={several || undefined} style={style}>{children}</ul>;
}

/** `several`: the person is choosing, so a press on the picture ticks the tile. */
export function Tile({ row, ticked, tick, hand, small, point, several = false }: { row: Item; ticked: boolean; tick: (on: boolean) => void; hand: () => void; small: boolean; /** The tile the person looks at. */ point: (id: string | undefined) => void; several?: boolean }) {
  const t = useStrings(strings);
  const title = useTitle()(row);
  const go = useGo();
  const { act, locked, running } = useAct(row);
  const { doing, words } = useDoing()(row);
  const { entry } = row;
  const session = entry?.error ? undefined : entry?.session;
  const name = t('address', { computer: row.host.name, n: row.index });
  const lamp = LAMP[doing];
  const cdp = session?.cdp;
  const unused = session?.use?.unused ?? 0;
  const agent = useTileAgent(row);
  const still = useStill(row);
  const privately = useKeptPrivate(row);
  const onScreen = useOnScreen(row.id);
  const [opening, setOpening] = useState(false);
  const press = () => { if (several) tick(!ticked); else go(browserLink(row.id)); };
  // The program shows no picture of a page the person had to themselves until its address is opened anew.
  const again = async () => {
    if (!session?.generation) return;
    setOpening(true);
    const done = await openAgain(row, session.generation).catch(() => false);
    setOpening(false);
    if (done) openedAgain(row); else showToast({ tone: 'warn', title: t('stillAgainNot') });
  };
  return (
    <li ref={onScreen} className={s.tile} data-doing={doing} data-ticked={ticked || undefined}
      onPointerEnter={() => point(row.id)} onPointerLeave={() => point(undefined)} onFocus={() => point(row.id)} onBlur={() => point(undefined)}><Surface className={s.card}>
      {/* Pressed anywhere, as the picture is; for the keyboard and a reader the box and the picture do the same. */}
      <SurfaceBar onPress={press} isPicked={ticked}><div className={s.head}>
        <span className={s.lead}>
          {lamp ? <Lamp state={lamp} size={small ? 8 : 12} /> : <span className={s.rest} aria-hidden="true" />}
          <Checkbox className={s.tick} aria-label={t('pick', { name })} isSelected={ticked} onChange={tick} />
        </span>
        <strong className={s.site} title={title}>{title}</strong>
        <span className={s.place}><Where at={row} link /></span>
        <Signs at={row} slim={small} />
      </div></SurfaceBar>
      <div className={s.screen}>
        <div className={s.live} inert>
          {!running || !entry || entry.hold ? <p className={s.say} data-screen=""><Wallpaper tone={row.available ? 'rest' : 'off'} /></p>
            : still && !session?.handoff ? <><img src={still.url} alt="" data-old={still.old || undefined} />{still.old && <p className={s.say}><strong>{t('stillWait')}</strong></p>}</>
            : __HUB_FIXTURES__ && fixtureModeActive() && session?.visible ? <SampleScreen captcha={!!session.handoff?.challenge} approval={!!session.handoff?.approval} site={row.site} />
            : !session?.handoff && !session?.visible ? <p className={s.say}><PixelSign name="terminal" size={small ? 24 : 36} /><strong>{t('noScreen')}</strong>{!small && <span>{t('noScreenWhy')}</span>}</p>
            : <p className={s.say}><strong>{t(session.handoff ? 'stillYours' : privately ? 'stillTaken' : 'stillNone')}</strong>{!small && <span>{t(session.handoff ? 'stillYoursWhy' : privately ? 'stillKept' : 'stillNoneWhy')}</span>}</p>}
        </div>
        <button type="button" className={s.cover} aria-label={t(several ? 'pick' : 'openLarge', { name })} {...(several ? { 'aria-pressed': ticked } : {})}
          onClick={press} />
        {still && !still.old && !session?.handoff && Date.now() - still.at > 60_000 && <span className={s.age}>{t('stillFrom', { time: formatTime(still.at) })}</span>}
        {privately && !still && !small && !several && running && !session?.handoff && <span className={s.again}>
          <Button size="sm" isDisabled={locked} busy={opening} onPress={() => { void again(); }}>{t('stillAgain')}</Button></span>}
      </div>
      <div className={s.foot}>
        <span className={s.who}>
          <strong>{session?.handoff ? t('until', { time: formatTime(session.handoff.expires) }) : doing === 'free' ? t('free') : words}</strong>
          {agent.name && !small ? <span>{agent.name}</span>
            : entry?.name && entry.name !== title && !small ? <span title={entry.name}>{entry.name}</span>
            : doing === 'free' && unused >= 60 && <span>{t('forTime', { time: formatElapsed(unused) })}</span>}
        </span>
        {cdp && !small && doing !== 'waits' && <CopyButton secret label={t('cdp')} getValue={() => cdp} />}
        {doing === 'waits' ? <Button size="sm" onPress={() => go(browserLink(row.id))}>{t(session?.handoff?.challenge ? 'solve' : session?.handoff?.approval ? 'decide' : 'goOn')}</Button>
          : agent.free ? <Button size="sm" onPress={hand}>{agent.ask}</Button>
          : doing === 'works' && session?.visible ? <Button size="sm" isDisabled={locked} onPress={() => { act('take'); go(browserLink(row.id)); }}>{t('takeOver')}</Button>
          : <Button size="sm" onPress={() => go(browserLink(row.id))}>{t('look')}</Button>}
      </div>
    </Surface></li>
  );
}
