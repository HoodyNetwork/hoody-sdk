// Home's stage: the person's computers on top, the chosen one open under them with its programs working in the middle, what waits
// beside it, their websites, apps and Bots below. Everything on it is a read of its own source (data.ts, ../away), or the part
// of the page that owns it (the Board's frames, the Computers page's Start and desktop). A press on a computer chooses it for
// the whole Hub, as the top bar does.
import { useBotActivity } from '@core';
import { Button, ContentRegion, CopyButton, Drawing, Icon, IconButton, Link, LinkButton, Panel, Skeleton, Splitter, WaitingScreen, artBotPeek, artComputerDown, artComputerNone, artComputerOff, artComputerReady, artComputerStarting, cellMetrics, cx, textWidth, useIsPhone, usePaneWidth, useShellData, useStrings, type DrawingProps, type PaneRange } from '@kit';
import { Suspense, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { links as board, programViewPath } from '../../board/links';
import { BotAsk } from '../../bots/links';
import { WakeUp, links as computerPages } from '../../computers/links';
import { WhileAway } from '../away/WhileAway';
import { useAway } from '../away/read';
import type { Overview } from '../data';
import { HOME_TOOLS, contextState, type HomeTool } from '../logic';
import { useHomeTool } from '../parts/useWidgetPrefs';
import { usePageTarget } from '../parts/usePageTarget';
import homeStrings from '../strings.en.json';
import { Frame as WebFrame } from '../widgets/UrlFrame';
import { useBotAsks, useSites, useStageComputers, type BotAskRef, type Site, type StageComputer, type Stand } from './data';
import { BotsHere, Sites, spoken, useSiteWord } from './Lists';
import { NewSite, useSiteAsk } from './NewSite';
import { PROGRAM, ProgramList, Programs, openedKey, withOpened, type Opened } from './Programs';
import s from './stage.module.css';
import strings from './strings.en.json';

export { NowLine } from './NowLine';

/** How high the middle is: enough to work in, and the websites begin above the fold of a laptop. The person can pull it. */
const RANGE: PaneRange = { min: 320, max: 1000, def: 430 };
const TALLER = 760;
/** The most computers that stand on the page; the rest are one press away. */
const SHELF = 6;
const PHONE_SHELF = 3;

const ART: Readonly<Record<Stand, DrawingProps['art']>> = { running: artComputerReady, lost: artComputerReady, stopped: artComputerOff, paused: artComputerOff, starting: artComputerStarting, failed: artComputerDown, look: artComputerDown };
const LAMP: Readonly<Record<Stand, 'on' | 'off' | 'down' | 'starting'>> = { running: 'on', lost: 'off', stopped: 'off', paused: 'off', starting: 'starting', failed: 'down', look: 'down' };

/** What stands on the shelf: the first ones, and always the chosen one. */
export function shelfOf<T extends { id: string }>(all: readonly T[], chosen: string | undefined, most: number): readonly T[] {
  const first = all.slice(0, most);
  const own = all.find((c) => c.id === chosen);
  return !own || first.includes(own) ? first : [...first.slice(0, most - 1), own];
}

/** As many of them as `fits` says, one at least. */
export function shelfIn<T extends { id: string }>(all: readonly T[], chosen: string | undefined, most: number, fits: (shown: readonly T[]) => boolean): readonly T[] {
  let n = Math.min(most, all.length);
  while (n > 1 && !fits(shelfOf(all, chosen, n))) n--;
  return shelfOf(all, chosen, n);
}

/** The letters a computer has room for: its name, of a long one twelve, and the smaller word under it. */
export const lettersOf = (name: string, word: string): number => Math.max(Math.min(12, name.length), Math.ceil(word.length * 0.6) + 1);

/** The shelf's own width inside its inset, and what stage.module.css asks for on it at this width of the page, in pixels. */
interface Room { readonly width: number; readonly bare: number; readonly letter: number; readonly gap: number; readonly all: number; readonly another: number }
/** Whether these computers fit side by side, with the link to all of them (its words are `link` wide) or, without one, the place
 *  for another one at their end. `all` is 0 where the link has a line of its own. */
export const fitsIn = (room: Room, letters: readonly number[], link: number): boolean =>
  letters.reduce((sum, n) => sum + room.bare + n * room.letter + room.gap, link > 0 ? room.all && room.all + link : room.another) <= room.width;

/** Null until it is measured, before the first paint. */
function useRoom(ref: RefObject<HTMLElement | null>): Room | null {
  const [room, setRoom] = useState<Room | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const css = getComputedStyle(el);
      const px = (name: string) => parseFloat(css.getPropertyValue(name)) || 0;
      const next: Room = { width: el.clientWidth - (parseFloat(css.paddingInlineStart) || 0) - (parseFloat(css.paddingInlineEnd) || 0), bare: px('--bare'), letter: px('--letter'), gap: parseFloat(css.columnGap) || 0, all: px('--all'), another: px('--another') };
      if (next.width > 0) setRoom((was) => (was && JSON.stringify(was) === JSON.stringify(next) ? was : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return room;
}

const WHY = {
  stopped: ['gone.stopped', 'gone.kept'],
  paused: ['gone.paused', 'gone.kept'],
  starting: ['gone.starting', 'gone.startingBody'],
  failed: ['gone.failed', 'gone.failedBody'],
  look: ['gone.look', 'gone.lookBody'],
  lost: ['gone.lost', 'gone.lostBody'],
  // It runs, and only its address is missing.
  running: ['gone.lost', 'gone.address'],
  bare: ['gone.bare', 'gone.bareBody'],
} as const satisfies Readonly<Record<Stand | 'bare', readonly [string, string]>>;

/** Why the chosen computer shows no program, as far as it is known, and the one press that helps. */
function Gone({ computer, onAgain }: { computer: StageComputer; onAgain: () => void }) {
  const t = useStrings(strings);
  const page = usePageTarget('computers', computerPages.item(computer.handle));
  const { name, stand } = computer;
  const [title, body] = WHY[stand === 'running' && computer.bare ? 'bare' : stand];
  const bare = stand === 'running' && computer.bare;
  const words = (
    <div className={cx(s.place, s.gone)} data-on-screen={bare ? undefined : ''}>
      {/* On its screen the wallpaper alone would look as if it ran: the computer itself stands before it. */}
      <Drawing art={ART[stand]} grain={bare ? 3 : 2} />
      <h2>{t(title, { name })}</h2>
      <p>{t(body, { name })}</p>
      <div className={s.goneDo}>
        {(stand === 'stopped' || stand === 'paused') && <Suspense fallback={null}><WakeUp key={computer.id} id={computer.id} name={name} paused={stand === 'paused'} /></Suspense>}
        {stand === 'lost' && <Button variant="secondary" size="toolbar" icon="reload" onPress={onAgain}>{t('mid.again')}</Button>}
        {page && <LinkButton variant={stand === 'stopped' || stand === 'paused' ? 'ghost' : 'secondary'} size="toolbar" href={page.href}>{t('gone.page')}</LinkButton>}
      </div>
    </div>
  );
  // One made without the Hoody Kit has no desktop, so no screen of it stands here.
  return bare ? words : <WaitingScreen className={s.waits}>{words}</WaitingScreen>;
}

/** One of the websites, itself, in the sandboxed frame of Home's web cards. */
function OneSite({ site }: { site: Site }) {
  const t = useStrings(strings);
  return (
    <div className={cx(s.fill, s.site)}>
      <WebFrame key={site.id} url={site.url} name={spoken(site.url)} />
      <p className={s.quiet}>{t('sites.refuses')}</p>
    </div>
  );
}

type Front = { readonly k: 'program' } | { readonly k: 'site'; readonly id: string } | { readonly k: 'new' };

/** The Bots' own questions, one open, on a card beside the open computer. It stays after the last answer, to say what was decided. */
function Question({ asks }: { asks: readonly BotAskRef[] }) {
  const t = useStrings(strings);
  const [met, setMet] = useState(false);
  if (asks.length > 0 && !met) setMet(true);
  if (!met) return null;
  return (
    <ContentRegion>
      <Suspense fallback={<Skeleton rows={3} />}>
        <BotAsk asks={asks} words={{ next: t('ask.next'), open: t('ask.open'), unread: t('ask.unread') }} />
      </Suspense>
    </ContentRegion>
  );
}

/** Over the person's cards, under the stage: what they are, and the one press that opens or closes them. */
export function CardsHead({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const t = useStrings(strings);
  return (
    <section className={s.cards}>
      <h2>{t('cards.title')}</h2>
      <p className={s.quiet}>{t('cards.body')}</p>
      <Button variant="secondary" size="sm" iconEnd={open ? 'chevron-up' : 'chevron-down'} aria-expanded={open} onPress={onToggle}>{t(open ? 'cards.hide' : 'cards.show')}</Button>
    </section>
  );
}

export function Stage({ ov, ask, needs, canAsk }: {
  ov: Overview;
  /** The Ask box; quiet while a Bot's question holds the one main button. */
  ask: (quiet: boolean) => ReactNode;
  /** What else needs the person, beside this many Bots that ask here. */
  needs: (asked: number) => ReactNode;
  /** The agent can be asked now, on the Hub's current computer. */
  canAsk: boolean;
}) {
  const t = useStrings(strings);
  const h = useStrings(homeStrings);
  const phone = useIsPhone();
  const setComputer = useShellData().setComputer;
  const asks = useBotAsks();
  const read = useStageComputers(ov.computers);
  const sitesRead = useSites(ov.computers, ov.listWhole);
  const away = useAway(ov.computers, ov.listWhole);
  const activity = useBotActivity();
  const wordOf = useSiteWord();
  const shelf = useRef<HTMLDivElement>(null);
  const machines = useRef<HTMLUListElement>(null);
  const room = useRoom(machines);
  const card = useRef<HTMLDivElement>(null);
  const [lastTool, keepTool] = useHomeTool();
  const onBoard = usePageTarget('board', board.board) !== null;
  const computersTarget = usePageTarget('computers', computerPages.list);
  const createTarget = usePageTarget('computers', computerPages.create);
  const computersPage = computersTarget !== null && !computersTarget.asPage;

  // The Hub's current computer is the chosen one. A press shows here at once, until the Hub has moved: from then on only the
  // Hub's own choice counts, also when the top bar goes back to the computer the press left.
  const [pressed, setPressed] = useState<{ id: string; was: string | undefined } | null>(null);
  if (pressed && pressed.was !== ov.pickedId) setPressed(null);
  const chosenId = pressed && pressed.was === ov.pickedId ? pressed.id : ov.pickedId;
  const computer = read.computers.find((c) => c.id === chosenId);
  const itemTarget = usePageTarget('computers', computer ? computerPages.item(computer.handle) : computerPages.list);
  const [front, setFront] = useState<Front>({ k: 'program' });
  const siteAsk = useSiteAsk(computer?.id);
  const [height, setHeight] = usePaneWidth('home', 'height', RANGE);
  const [pulling, setPulling] = useState(false);

  // A whole program page is the Board's; without the Board in this load its own tile is left out too.
  const tools = HOME_TOOLS.filter((x) => x !== 'board' || onBoard);
  const tool: HomeTool = lastTool && tools.includes(lastTool) ? lastTool : 'terminal';
  const site = front.k === 'site' ? sitesRead.sites.find((x) => x.id === front.id) : undefined;
  const placing = front.k === 'new' && canAsk && computer?.stand === 'running';

  // Kept open once shown, while its computer runs: put on the list while drawing, so its frame is there with the first paint.
  const [kept, setKept] = useState<readonly Opened[]>([]);
  const alive = kept.filter((o) => o.tool === 'board' || read.computers.some((c) => c.id === o.target.container.id && c.target));
  const opensHere = computer?.target !== undefined && !computer.bare;
  const isOpen = (x: Exclude<HomeTool, 'board'>) => alive.some((o) => o.tool === x && o.target.container.id === computer?.id);
  const now: Opened | null = tool === 'board' ? { tool }
    : computer?.target && opensHere && (computer.stand === 'running' || isOpen(tool)) ? { tool, name: computer.name, target: computer.target } : null;
  const inFront = !site && !placing && now !== null;
  const list = inFront ? withOpened(alive, now) : alive;
  if (list.length !== kept.length || list.some((o, i) => o !== kept[i])) setKept(list);

  const turnTo = (next: Front) => {
    setFront(next);
    if (next.k === 'new') siteAsk.begin();
    // The place it opens in is above the lists on most screens.
    if (next.k !== 'program') shelf.current?.scrollIntoView({ block: 'start', behavior: 'auto' });
  };
  const [asked, setAsked] = useState<{ key: string; nth: number } | null>(null);
  const pickTool = (next: HomeTool) => { setFront({ k: 'program' }); setAsked((was) => (computer ? { key: `${computer.id}/${next}`, nth: (was?.nth ?? 0) + 1 } : was)); keepTool(next); };
  const pick = (id: string) => {
    setPressed({ id, was: ov.pickedId });
    setFront({ k: 'program' });
    if (id !== ov.pickedId) setComputer?.(id);
  };
  const pull = (to: number) => setHeight(Math.min(RANGE.max, Math.max(RANGE.min, Math.round(to))));
  const drawn = () => card.current?.getBoundingClientRect();
  const tall = height > RANGE.def;

  const whole = !computer ? undefined
    : tool === 'board' ? board.board
    : tool === 'desktop' ? (computersPage ? computerPages.desktop(computer.handle) : undefined)
    : onBoard ? programViewPath({ handle: computer.handle, program: PROGRAM[tool], session: 1 }) : undefined;
  const taller = <IconButton variant="ghost" size="sm" icon={tall ? 'minimize' : 'maximize'} label={t(tall ? 'mid.lower' : 'mid.higher')} onPress={() => pull(tall ? RANGE.def : TALLER)} />;
  const back = <Button literal variant="ghost" size="sm" icon="arrow-left" onPress={() => setFront({ k: 'program' })}>{t('mid.back', { program: t(`tool.${tool}`) })}</Button>;
  const place = computer && [computer.server, computer.flag].filter(Boolean).join(' ');
  const gone = computer && !inFront && !site && !placing;
  const standWord = (c: StageComputer) => (c.stand === 'lost' ? t('shelf.lost') : h(contextState(c.displayState).key));
  const lettersFor = (c: StageComputer) => lettersOf(c.name, standWord(c));
  const allLink = (shown: readonly StageComputer[]) => shown.length < read.computers.length || !ov.listWhole || ov.shared;
  const allWidth = textWidth([t('shelf.all')], cellMetrics('group'));
  const shelved = shelfIn(read.computers, chosenId, phone ? PHONE_SHELF : SHELF, (shown) => room === null || fitsIn(room, shown.map(lettersFor), allLink(shown) ? allWidth : 0));
  const waits = asks.length > 0;

  return (
    <div className={s.wrap} data-home-stage="">
      <div className={s.shelf} ref={shelf}>
        <ul className={s.machines} ref={machines} data-one={read.computers.length === 1 ? '' : undefined} aria-label={t('shelf')}>
          {shelved.map((c) => {
            const chosen = c.id === chosenId;
            return (
              <li key={c.id} style={{ '--letters': lettersFor(c) } as CSSProperties}>
                <Button literal variant="ghost" className={s.machine} data-chosen={chosen ? '' : undefined} aria-pressed={chosen} onPress={() => pick(c.id)}>
                  <span className={s.art} data-up={LAMP[c.stand]}><Drawing art={ART[c.stand]} /></span>
                  <span className={s.label}><strong dir="auto">{c.name}</strong><span className={s.lamp} data-lamp={LAMP[c.stand]}>{standWord(c)}</span></span>
                </Button>
              </li>
            );
          })}
          {computersPage && (
            <li className={s.more} data-all={allLink(shelved) ? '' : undefined}>
              {allLink(shelved) ? (
                <Link variant="nav" className={s.allOf} href={computersTarget.href}>{t('shelf.all')}</Link>
              ) : (
                <LinkButton literal variant="ghost" href={(createTarget ?? computersTarget).href} className={s.machine}>
                  <span className={s.art}><Drawing art={artComputerNone} /></span>
                  <span className={s.label}>{t('shelf.more')}</span>
                </LinkButton>
              )}
            </li>
          )}
        </ul>
        {waits && <div className={s.bot} aria-hidden="true"><Drawing art={artBotPeek} grain={3} /></div>}
      </div>
      <div className={s.stage}>
        <div className={s.main} ref={card} data-pulling={pulling ? '' : undefined} style={{ '--middle': `${height}px` } as CSSProperties}>
          <Panel className={s.card} flush>
            <div className={s.inside} data-bare={computer ? undefined : ''}>
              {/* With a Board in front the others stay pressable: one of them says how the computer stands, with its Start. */}
              {computer && (
                <ProgramList computer={computer.name} off={tool !== 'board' && (!opensHere || (computer.stand !== 'running' && computer.stand !== 'lost'))} chosen={inFront ? tool : null} tools={tools} onPick={pickTool}>
                  {canAsk && (
                    <Button variant="ghost" className={cx(s.tool, s.put, placing && s.toolOn)} aria-pressed={placing} isDisabled={computer.stand !== 'running'} onPress={() => turnTo({ k: placing ? 'program' : 'new' })}>
                      <Icon name="plus" size="lg" />
                      <span>{t('tool.site')}</span>
                    </Button>
                  )}
                </ProgramList>
              )}
              {!computer && (
                <div className={cx(s.place, s.gone)}>
                  <h2>{h('pick.title')}</h2>
                  <p>{h('pick.body')}</p>
                  {computersTarget && <div className={s.goneDo}><LinkButton literal variant="ghost" size="toolbar" href={computersTarget.href}>{h('intro.openPage')}</LinkButton></div>}
                </div>
              )}
              {gone && <Gone computer={computer} onAgain={read.again} />}
              {placing && computer && <NewSite ask={siteAsk} name={computer.name} />}
              {/* One place in the tree for all of them, so a frame is never drawn anew by what stands in front of it. */}
              <div className={s.holds} hidden={!inFront && !site}>
                <div className={s.middle}>
                  <div className={s.midHead}>
                    <h2>{site ? <bdi dir="ltr">{site.name || spoken(site.url)}</bdi> : t(`tool.${tool}`)}</h2>
                    <span className={s.midWhat}>
                      {site ? <><bdi dir="ltr">{spoken(site.url)}</bdi> {wordOf(site).word}</>
                        : tool === 'board' ? t('mid.board')
                        : computer && <>{itemTarget ? <Link variant="nav" href={itemTarget.href}>{t('sites.on', { computer: computer.name })}</Link> : t('sites.on', { computer: computer.name })} {place}</>}
                    </span>
                    <div className={s.open}>
                      {site ? <>{back}<CopyButton label={t('sites.copy')} text={site.url} /><LinkButton variant="secondary" size="sm" href={site.url} iconEnd="external">{t('mid.open')}</LinkButton></>
                        : whole !== undefined && <LinkButton variant="secondary" size="sm" href={whole} aria-label={t('mid.openThis', { what: tool === 'board' ? t('tool.board') : t('mid.of', { program: t(`tool.${tool}`), computer: computer?.name ?? '' }) })}>{t('mid.open')}</LinkButton>}
                      {!phone && taller}
                    </div>
                  </div>
                  <div className={s.screen}>
                    <Programs opened={list} front={inFront ? openedKey(now) : null} pressed={asked} colorOf={(id) => read.computers.find((c) => c.id === id)?.color} />
                    {site && <OneSite site={site} />}
                  </div>
                </div>
              </div>
            </div>
          </Panel>
          {computer && !phone && (
            <Splitter
              orientation="horizontal"
              className={s.pull}
              label={t('mid.pull')}
              value={(100 * (height - RANGE.min)) / (RANGE.max - RANGE.min)}
              onStep={(d) => pull(Math.max(height, drawn()?.height ?? 0) + 8 * d)}
              onEqualise={() => pull(RANGE.def)}
              onDragStart={() => setPulling(true)}
              onDrag={(_x, y) => { const at = drawn(); if (at) pull(y - at.top); }}
              onDragEnd={() => setPulling(false)}
            />
          )}
        </div>
        <div className={s.side}>
          {waits && <div className={s.peek} aria-hidden="true"><Drawing art={artBotPeek} grain={1} /></div>}
          {/* The side has a phone's width: what stands in a ContentRegion draws itself as it does there (Question has its own). */}
          <div className={s.question}><Question asks={asks} /></div>
          <ContentRegion><div className={s.asks}>{ask(waits)}{needs(asks.length)}</div></ContentRegion>
          <div className={s.away}><WhileAway read={away} computers={ov.computers} most={waits ? 3 : 5} /></div>
        </div>
        <div className={s.online}><Sites read={sitesRead} stage={read} shown={site?.id ?? null} onShow={(id) => turnTo({ k: 'site', id })} /></div>
        <div className={s.bots}><BotsHere activity={activity} nameOf={(id) => ov.computers.find((c) => c.id === id)?.name} allRun={ov.listWhole && ov.computers.every((c) => c.running)} /></div>
      </div>
    </div>
  );
}
