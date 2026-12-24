// LoadTour: the learning side of LoadScreen's tour variant (a new account's setup page). What next (only once the
// computer runs: six links wired to the Hoody mark), then the topics: a grid of tabs over one stage that shows one topic
// at a time, a grey ring counting its time down beside one Pause / Play button, and a picture of two chips wired to the
// computer, with the computer's status beside it; on the computer's screen the topic's scene acts out its sentence
// (TourScene). Everything that moves is decoration: the topics only change by themselves while playing and never while
// still (reduced motion, Performance mode), the packets on the wires and the running stripes stop when still, the scene
// moves only while the topic plays (paused or still it shows its end frame), and the hazard stripes never move. The picture and its wires are hidden from
// assistive tech; the topic's title and text are the tab panel.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { mergeProps, useFocusRing, useTab, useTabList } from 'react-aria';
import { Item, useTabListState, type TabListState } from 'react-stately';
import { IconButton, LinkButton, cx } from '../controls/Button';
import { CountryFlag } from '../controls/CountryFlag';
import { Icon, type IconName } from '../icons';
import { Heading, HeadingBelow } from '../layouts/anatomy/Heading';
import { CutFrame } from '../layouts/CutFrame';
import type { LoadCard } from './LoadScreen';
import s from './LoadTour.module.css';
import { TourScene, type TourSceneId } from './TourScene';

/** One chip of a topic's picture: an icon and a short word, wired to the computer. */
export interface TourChip {
  icon?: IconName;
  label: ReactNode;
  /** A short second line (an example address), shown as plain text. */
  detail?: string;
}

/** One topic of the learning stage: a tab, its text, and the two chips of its picture. */
export interface LoadTopic extends LoadCard {
  chips: readonly TourChip[];
  /** The scene the picture's computer acts out for this topic (TourScene); without one the tile shows the computer icon. */
  scene?: TourSceneId;
}

/** The computer in the picture: what the reads proved about it, nothing more. */
export interface TourTile {
  /** The picture's computer is an example, not one of the person's (they have none yet): this short label stands on
   *  the plate in place of a name, muted. A tile with a name never shows it. */
  example?: string;
  name?: string;
  place?: { city?: string; flag?: string; server?: string };
  /** The step the computer is at, in the page's words, and how it reads: under way, done, waiting on the person, or
   *  stopped for good (hazard). */
  status?: { label: string; tone: 'running' | 'complete' | 'attention' | 'hazard' };
  /** The page's link to open it (once it runs): a small neutral LinkButton; the card holds the screen's one accent. */
  open?: ReactNode;
}

/** One action of What next: a link into the page that holds it. */
export interface TourAction {
  id: string;
  label: string;
  href: string;
  icon: IconName;
  /** A visually hidden line that says more than the label (the chat app it means). */
  description?: ReactNode;
}

/**
 * The tour's playback: `checking` (the first read is out: nothing plays yet), `setup` (plays on its own), `halted`
 * (setup stopped and needs the person: it pauses) and `ready` (it pauses; Play starts it again).
 */
export type TourPlay = 'checking' | 'setup' | 'halted' | 'ready';

/** How long a topic stays while playing: --dur-tour-topic. */
export const TOUR_TOPIC_MS = 15_000;

/** The Hoody mark, ink on its yellow plate (ink mark on yellow; never yellow on white or white on yellow).
 *  The plate is the brand yellow in every theme and highlight; the glyph is the brand's own three contours. */
export function OnYellowMark({ className }: { className?: string }) {
  return (
    <svg className={cx(s.onYellow, className)} viewBox="0 0 64 64" aria-hidden="true" focusable="false" data-mark="on-yellow">
      <rect className={s.onYellowGround} width="64" height="64" />
      <path className={s.onYellowGlyph} d="M10 10h8v24h-8zM10 42h8v12h-8zM18 34h36v20h-8V42H18z" />
    </svg>
  );
}

/** A path between two boxes, in the art's own coordinates. */
interface Wire {
  id: string;
  d: string;
  kind: 'source' | 'status';
}

interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}

const boxOf = (el: Element, root: DOMRect): Box => {
  const r = el.getBoundingClientRect();
  return { l: r.left - root.left, t: r.top - root.top, r: r.right - root.left, b: r.bottom - root.top };
};
const round = (n: number): number => Math.round(n * 10) / 10;

/**
 * The wires of a picture, from where its parts are drawn: each `[data-wire-from]` to the one `[data-wire-to]`, and that
 * one to `[data-wire-status]` when there is one. Beside the target a wire runs from the source's nearer edge to the
 * target's facing edge (anchors spread over that edge); above it, from the source's bottom to the target's top. A source
 * that overlaps the target across gets no wire (a phone's list under the mark). Measured again whenever the picture
 * changes size.
 */
export function wiresOf(root: DOMRect, from: readonly Element[], to: Element, status: Element | null): Wire[] {
  const target = boxOf(to, root);
  const tx = (target.l + target.r) / 2;
  const sources = from.map((el) => boxOf(el, root)).filter((b) => b.r > b.l && b.b > b.t);
  const wires: Wire[] = [];
  // Stacked (a phone): every source sits above the target and they overlap it across; else they sit beside it.
  const stacked = sources.length > 0 && sources.every((b) => b.b <= target.t) && Math.min(...sources.map((b) => b.l)) < target.r && Math.max(...sources.map((b) => b.r)) > target.l;
  // Beside: clear of the target across, at any height (a side row that wraps below the mark keeps its wire); a phone's
  // list under the mark spans it across, so it gets none.
  const beside = stacked ? [] : sources.filter((b) => b.r <= target.l || b.l >= target.r);
  const sides = { start: beside.filter((b) => (b.l + b.r) / 2 < tx), end: beside.filter((b) => (b.l + b.r) / 2 >= tx) };
  const above = stacked ? sources : [];
  sources.forEach((b, i) => {
    let d: string | null = null;
    if (above.includes(b)) {
      const k = above.indexOf(b);
      const sx = (b.l + b.r) / 2, sy = b.b;
      const ex = target.l + ((target.r - target.l) * (k + 1)) / (above.length + 1), ey = target.t;
      const dy = (ey - sy) * 0.55;
      d = `M${round(sx)} ${round(sy)}C${round(sx)} ${round(sy + dy)} ${round(ex)} ${round(ey - dy)} ${round(ex)} ${round(ey)}`;
    } else if (beside.includes(b)) {
      const side = sides.start.includes(b) ? sides.start : sides.end;
      const k = side.indexOf(b);
      const toEnd = side === sides.start;
      const sx = toEnd ? b.r : b.l, sy = (b.t + b.b) / 2;
      const ex = toEnd ? target.l : target.r, ey = target.t + ((target.b - target.t) * (k + 1)) / (side.length + 1);
      const dx = (ex - sx) * 0.55;
      d = `M${round(sx)} ${round(sy)}C${round(sx + dx)} ${round(sy)} ${round(ex - dx)} ${round(ey)} ${round(ex)} ${round(ey)}`;
    }
    if (d) wires.push({ id: `w${i}`, d, kind: 'source' });
  });
  if (status) {
    const p = boxOf(status, root);
    if (p.r > p.l) {
      const y = Math.min(Math.max((p.t + p.b) / 2, target.t + 4), target.b - 4);
      const toEnd = (p.l + p.r) / 2 >= tx;
      const sx = toEnd ? target.r : target.l, ex = toEnd ? p.l : p.r;
      wires.push({ id: 'status', d: `M${round(sx)} ${round(y)}H${round(ex)}`, kind: 'status' });
    }
  }
  return wires;
}

/** A picture's measured drawing: its size, its wires, and the inner orbit a packet's arrival pulses. */
interface Geo {
  w: number;
  h: number;
  wires: Wire[];
  ring: { x: number; y: number; r: number } | null;
}

/** Measures a picture's wires (wiresOf) and measures again when it changes size or `key` changes. */
function useWires(root: RefObject<HTMLElement | null>, key: string): Geo | null {
  const [geo, setGeo] = useState<Geo | null>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    let frame = 0;
    const read = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      const to = el.querySelector('[data-wire-to]');
      if (r.width === 0 || r.height === 0 || !to) {
        setGeo(null);
        return;
      }
      const from = Array.from(el.querySelectorAll('[data-wire-from]'));
      const wires = wiresOf(r, from, to, el.querySelector('[data-wire-status]'));
      const orbit = el.querySelector('[data-wire-orbit]')?.getBoundingClientRect();
      const ring = orbit && orbit.width > 0 ? { x: round(orbit.left - r.left + orbit.width / 2), y: round(orbit.top - r.top + orbit.height / 2), r: round(orbit.width / 2) } : null;
      const next: Geo = { w: Math.round(r.width), h: Math.round(r.height), wires, ring };
      const same = (p: Geo) => p.w === next.w && p.h === next.h && p.wires.map((x) => x.d).join() === wires.map((x) => x.d).join() && JSON.stringify(p.ring) === JSON.stringify(ring);
      setGeo((p) => (p && same(p) ? p : next));
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (!frame) frame = requestAnimationFrame(read);
    });
    ro.observe(el);
    el.querySelectorAll('[data-wire-from], [data-wire-to], [data-wire-status]').forEach((x) => ro.observe(x));
    return () => {
      ro.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [root, key]);
  return geo;
}

/** One packet's trip along a wire: the pulse of the orbit it arrives at runs on the same clock (one drawing, one timeline). */
const PACKET_S = 2.4;
const packetBegin = (i: number): string => `-${(i * 0.6).toFixed(1)}s`;

/**
 * The wires of a picture as one decorative drawing: a packet travels each source wire while motion is allowed, and the
 * inner orbit pulses as each one arrives (drawn here, so it keeps time with the packets).
 */
function Wires({ geo, still, segmented }: { geo: Geo | null; still: boolean; segmented: boolean }) {
  if (!geo) return null;
  const ring = geo.ring;
  return (
    <svg className={s.wires} viewBox={`0 0 ${geo.w} ${geo.h}`} width={geo.w} height={geo.h} aria-hidden="true" focusable="false" data-tour-wires="">
      {geo.wires.map((w, i) => (
        <g key={w.id}>
          <path className={cx(s.wire, w.kind === 'status' && s.wireStatus)} d={w.d} strokeDasharray={w.kind === 'status' && segmented ? '4 4' : undefined} />
          {!still && w.kind === 'source' && (
            <>
              <rect className={s.packet} x="-3" y="-3" width="6" height="6" data-tour-packet="">
                <animateMotion path={w.d} dur={`${PACKET_S}s`} begin={packetBegin(i)} repeatCount="indefinite" />
              </rect>
              {ring && (
                <circle className={s.pulseRing} cx={ring.x} cy={ring.y} r={ring.r} strokeDasharray="2 4" opacity="0" data-tour-pulse="">
                  <animate attributeName="opacity" values="1;0;0" keyTimes="0;0.2;1" dur={`${PACKET_S}s`} begin={packetBegin(i)} repeatCount="indefinite" />
                </circle>
              )}
            </>
          )}
        </g>
      ))}
    </svg>
  );
}

/** Two segmented orbits around a center (the tile, the mark), with a few squares on the outer one. Decoration. */
function Orbits() {
  return (
    <svg className={s.orbits} viewBox="0 0 200 200" aria-hidden="true" focusable="false">
      <circle className={s.orbit} cx="100" cy="100" r="82" strokeDasharray="2 4" data-wire-orbit="" />
      <circle className={s.orbit} cx="100" cy="100" r="99" strokeDasharray="1 3" />
      <rect className={s.orbitDot} x="96" y="-2" width="7" height="7" />
      <rect className={s.orbitDot} x="166" y="34" width="6" height="6" />
    </svg>
  );
}

/** The floor in perspective behind a picture: rays from the horizon and lines closing in toward it. Decoration. */
function Floor({ className }: { className?: string }) {
  const rays = Array.from({ length: 17 }, (_, i) => 500 + 160 * (i - 8));
  const rows = [23, 28, 34, 43, 54, 69, 88, 112, 143, 182, 234, 300];
  return (
    <svg className={cx(s.floor, className)} viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {rays.map((x) => (
        <line key={x} className={s.floorLine} x1="500" y1="18" x2={x} y2="300" vectorEffect="non-scaling-stroke" />
      ))}
      {rows.map((y) => (
        <line key={y} className={s.floorLine} x1="0" y1={y} x2="1000" y2={y} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

/** A running step's stripes (two yellows that move), or the hazard stripes (yellow and ink, still). */
export function stripeClass(tone: 'running' | 'hazard'): string {
  return tone === 'running' ? (s.runningStripe as string) : (s.hazardStripe as string);
}

/** What next: the links to the pages that hold each action, wired to the Hoody mark (one column on a phone). */
export function TourNext({ title, label, actions, still }: { title: string; label: string; actions: readonly TourAction[]; still: boolean }) {
  const id = useId();
  const art = useRef<HTMLDivElement>(null);
  const geo = useWires(art, actions.map((a) => a.id).join());
  return (
    <CutFrame className={s.nextFrame} innerClassName={s.nextInner} cut={16} role="group" aria-labelledby={id} data-load-next="" data-tour-next="">
      {/* Wide, the floor lies behind the whole picture; on a phone it lies behind the mark only, above the list. */}
      <Floor className={s.nextFloorWide} />
      <div className={s.nextTitle}>
        <Heading id={id}>{title}</Heading>
      </div>
      <div className={s.nextArt} ref={art}>
        <Wires geo={geo} still={still} segmented={false} />
        <div className={s.nextBand} aria-hidden="true">
          <Floor className={s.nextFloorBand} />
          <span className={s.nextCenter}>
            <Orbits />
            <span className={s.nextMark} data-wire-to="">
              <OnYellowMark className={s.nextMarkSvg} />
            </span>
          </span>
        </div>
        <ul className={s.nextList} aria-label={label}>
          {actions.map((a) => (
            <NextRow key={a.id} action={a} />
          ))}
        </ul>
      </div>
    </CutFrame>
  );
}

function NextRow({ action }: { action: TourAction }) {
  const describe = useId();
  return (
    <li className={s.nextItem} data-wire-from="" data-next={action.id}>
      <LinkButton variant="ghost" data-bare-words="" literal icon={action.icon} iconEnd="chevron-right" href={action.href} className={s.nextRow} aria-describedby={action.description ? describe : undefined}>
        {action.label}
      </LinkButton>
      {action.description && (
        <span id={describe} className={s.srOnly}>
          {action.description}
        </span>
      )}
    </li>
  );
}

interface TabsProps {
  topics: readonly LoadTopic[];
  label: string;
  selected: string;
  onSelect: (id: string) => void;
  panelId: string;
  tabId: (id: string) => string;
}

function TopicTabs({ topics, label, selected, onSelect, panelId, tabId }: TabsProps) {
  const ref = useRef<HTMLDivElement>(null);
  const options = {
    children: topics.map((topic) => <Item key={topic.id} textValue={topic.title}>{topic.title}</Item>),
    selectedKey: selected,
    onSelectionChange: (key: string | number | null) => {
      if (key !== null) onSelect(String(key));
    },
  };
  const state = useTabListState(options);
  const { tabListProps } = useTabList({ ...options, keyboardActivation: 'manual', 'aria-label': label }, state, ref);
  return (
    <div {...tabListProps} ref={ref} className={s.tabs} data-tour-tabs="">
      {topics.map((topic) => (
        <TopicTab key={topic.id} topic={topic} state={state} domId={tabId(topic.id)} panelId={panelId} />
      ))}
    </div>
  );
}

function TopicTab({ topic, state, domId, panelId }: { topic: LoadTopic; state: TabListState<object>; domId: string; panelId: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const { tabProps, isSelected } = useTab({ key: topic.id }, state, ref);
  const { focusProps, isFocusVisible } = useFocusRing();
  return (
    <div {...mergeProps(tabProps, focusProps)} id={domId} aria-controls={panelId} ref={ref} className={cx(s.tab, isSelected && s.tabOn, isFocusVisible && s.tabFocus)} data-topic={topic.id}>
      <Icon name={topic.icon} className={s.tabIcon} />
      <span className={s.tabLabel}>{topic.title}</span>
    </div>
  );
}

/**
 * The topic clock: the topic shown, whether it plays, and the one deadline. A tab jump starts the topic's full time and
 * keeps playing; Pause keeps what is left and Play goes on from there; the next tick moves to the next topic of the play
 * cycle (the topic shown, then `order` without it) and wraps. Setup plays from its first read; Ready and a halted setup stop on the topic shown; still never plays.
 */
export function useTopicClock(ids: readonly string[], play: TourPlay, still: boolean, order: readonly string[] = ids, playKey = '') {
  const [at, setAt] = useState(ids[0] ?? '');
  const [playing, setPlaying] = useState(false);
  const [epoch, setEpoch] = useState(0);
  // What is left of the topic's time while it does not run, and when the running stretch began.
  const left = useRef(TOUR_TOPIC_MS);
  const since = useRef(0);
  const seen = useRef<TourPlay>('checking');
  // The person's Pause holds until their Play, across states; still never starts playback on its own either.
  const paused = useRef(false);
  const stillNow = useRef(still);
  stillNow.current = still;
  // The lists change identity on every render of the page (a poll every 5 s): the timer reads them, never restarts on them.
  const lists = useRef({ ids, order });
  lists.current = { ids, order };
  const current = ids.includes(at) ? at : (ids[0] ?? '');
  const now = useRef(current);
  now.current = current;
  // The play cycle: the topic shown when the order (its contents, or what it was made from) was set, then the order
  // without it. So a promoted topic plays next, never last (the clock opens on the first tab, which the order may have
  // moved down), also when it was already first.
  const cycle = useRef<{ key: string; list: string[] }>({ key: '', list: [] });
  const orderKey = `${playKey}#${order.filter((id) => ids.includes(id)).join('|')}`;
  if (cycle.current.key !== orderKey) cycle.current = { key: orderKey, list: [current, ...order.filter((id) => id !== current && ids.includes(id))] };

  const fresh = useCallback(() => {
    left.current = TOUR_TOPIC_MS;
    setEpoch((e) => e + 1);
  }, []);

  // The playback a state asks for, applied once on its edge: setup plays (once its first read is in) unless the person
  // paused or motion is still, ready and halted stop on the topic shown with its full time. A direct load into ready
  // never plays by itself.
  useEffect(() => {
    const from = seen.current;
    seen.current = play;
    if (play === from) return;
    if (play === 'setup') {
      fresh();
      if (!paused.current && !stillNow.current) setPlaying(true);
    } else if (play === 'ready' || play === 'halted') {
      fresh();
      setPlaying(false);
    }
  }, [play, fresh]);

  // Still (reduced motion, Performance mode): it stops, and stays stopped when motion comes back, until Play.
  useEffect(() => {
    if (!still) return;
    fresh();
    setPlaying(false);
  }, [still, fresh]);

  const running = playing && !still && ids.length > 1;
  const live = useRef(running);
  live.current = running;
  useEffect(() => {
    if (!running) return;
    since.current = performance.now();
    const timer = window.setTimeout(() => {
      const { ids: all } = lists.current;
      const list = cycle.current.list.filter((id) => all.includes(id));
      const i = list.indexOf(now.current);
      setAt(list[(i + 1) % list.length] ?? all[0] ?? '');
      fresh();
    }, left.current);
    return () => window.clearTimeout(timer);
  }, [running, epoch, fresh]);

  /** A tab: that topic at once, with its full time; playing or not stays as it was. */
  const select = useCallback(
    (id: string) => {
      setAt(id);
      fresh();
    },
    [fresh],
  );
  /** Pause keeps what is left of the topic's time; Play goes on from there. */
  const toggle = useCallback(() => {
    if (live.current) {
      left.current = Math.max(0, left.current - (performance.now() - since.current));
      paused.current = true;
      setPlaying(false);
    } else {
      paused.current = false;
      setPlaying(true);
    }
  }, []);
  return { at: current, playing: running, epoch, select, toggle };
}

export interface TourLearnProps {
  /** Label that identifies this control. */
  label: string;
  /** Topics available to explore. */
  topics: readonly LoadTopic[];
  /** Sequence of topics to present. */
  order?: readonly string[];
  /** Stable identity of the active demonstration. */
  playKey?: string;
  /** Playback content for the selected topic. */
  play: TourPlay;
  /** Static preview for paused playback. */
  still: boolean;
  /** Preview of the topic. */
  tile: TourTile;
  /** Accessible name for starting playback. */
  playLabel: string;
  /** Accessible name for pausing playback. */
  pauseLabel: string;
}

/** The learning stage: the topic tabs over one stage (its text, the clock and the picture). */
export function TourLearn({ label, topics, order, playKey, play, still, tile, playLabel, pauseLabel }: TourLearnProps) {
  const instance = useId();
  const panelId = `${instance}-panel`;
  const tabId = (id: string) => `${instance}-tab-${id}`;
  const ids = topics.map((x) => x.id);
  const clock = useTopicClock(ids, play, still, order, playKey);
  const topic = topics.find((x) => x.id === clock.at) ?? topics[0];
  const art = useRef<HTMLDivElement>(null);
  // Every part of the tile that adds or drops a wired element is in the key: a tile that gains its name, place or
  // status is measured again (the observer only sees elements that existed when it started).
  const geo = useWires(art, tileKey(clock.at, tile));
  if (!topic) return null;
  const tone = tile.status?.tone;
  return (
    <div className={s.learn} data-tour-learn="">
      <TopicTabs topics={topics} label={label} selected={topic.id} onSelect={clock.select} panelId={panelId} tabId={tabId} />
      <CutFrame className={s.stageFrame} innerClassName={s.stage} cut={16} data-tour-stage="" data-tour-playing={clock.playing ? 'on' : 'off'}>
        <Floor />
        <div className={s.stageHead}>
          <div id={panelId} role="tabpanel" tabIndex={0} aria-labelledby={tabId(topic.id)} className={s.panel}>
            {/* Every topic's text in one cell, only the shown one visible: the stage keeps the tallest topic's height. */}
            {topics.map((x) => {
              const on = x.id === topic.id;
              return (
                <div key={x.id} className={cx(s.panelItem, !on && s.panelOff)} aria-hidden={on ? undefined : true} data-topic-text={x.id}>
                  <div className={s.topicTitle}>
                    <HeadingBelow level={2}>
                      <Heading>{x.title}</Heading>
                    </HeadingBelow>
                  </div>
                  <p className={s.topicBody}>{x.body}</p>
                </div>
              );
            })}
          </div>
          {!still && (
            <div className={s.clock}>
              <svg className={s.ring} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <circle className={s.ringTrack} cx="8" cy="8" r="6.5" />
                <circle key={clock.epoch} className={cx(s.ringLeft, !clock.playing && s.ringHeld)} cx="8" cy="8" r="6.5" pathLength={1} strokeDasharray="1" />
              </svg>
              <IconButton icon={clock.playing ? 'pause' : 'play'} size="sm" label={clock.playing ? pauseLabel : playLabel} onPress={clock.toggle} />
            </div>
          )}
        </div>
        <div className={s.art} ref={art}>
          {/* The packets go with the topics: paused (or still) they stop with the scene. */}
          <Wires geo={geo} still={still || !clock.playing} segmented={tone !== 'complete'} />
          <div className={s.chips} aria-hidden="true">
            {topic.chips.map((chip, i) => (
              <span key={i} className={s.chip} data-wire-from="">
                {chip.icon && <Icon name={chip.icon} className={s.chipIcon} />}
                <span className={s.chipText}>
                  <span className={s.chipLabel}>{chip.label}</span>
                  {chip.detail && <span className={s.chipDetail}>{chip.detail}</span>}
                </span>
                <span className={s.port} />
              </span>
            ))}
          </div>
          <span className={s.hub} aria-hidden="true">
            <Orbits />
            <span className={s.tile} data-wire-to="">
              {/* Keyed by topic: a new topic's scene starts from its first step. */}
              {topic.scene ? <TourScene key={topic.id} scene={topic.scene} /> : <Icon name="computer" className={s.tileIcon} />}
            </span>
          </span>
          <TilePlate tile={tile} />
        </div>
      </CutFrame>
    </div>
  );
}

/** What the stage's wires depend on besides its size: the topic, and every part of the tile that adds or drops a wired
 *  element (the plate appears with a name or a status; a place, a tone or Open change its size or its wire). */
export const tileKey = (at: string, tile: TourTile): string =>
  `${at}|${tile.name ? 1 : tile.example ? 2 : 0}|${tile.place ? 1 : 0}|${tile.status?.tone ?? ''}|${tile.open ? 1 : 0}`;

/** The computer's plate beside the tile: its name and place when proved (or that it is an example), its step, and Open
 *  once it runs. */
function TilePlate({ tile }: { tile: TourTile }) {
  if (!tile.status && !tile.name && !tile.example) return null;
  const place = tile.place;
  return (
    <span className={s.tilePlate} data-wire-status="" data-tour-example={!tile.name && tile.example ? '' : undefined}>
      {!tile.name && tile.example && (
        <span className={s.plateExample}>
          <Icon name="computer" className={s.plateIcon} />
          <span>{tile.example}</span>
        </span>
      )}
      {tile.name && (
        <span className={s.plateName}>
          <Icon name="computer" className={s.plateIcon} />
          <span>{tile.name}</span>
        </span>
      )}
      {place && (place.city || place.flag || place.server) && (
        <span className={s.platePlace}>
          {place.city ? <CountryFlag code={place.flag}>{place.city}</CountryFlag> : place.flag && <CountryFlag code={place.flag} />}
          {place.server && <bdi className={s.plateServer}>{place.server}</bdi>}
        </span>
      )}
      {tile.status && (
        <span className={s.plateStatus} data-tour-hazard={tile.status.tone === 'hazard' ? '' : undefined} data-tone={tile.status.tone}>
          <span className={cx(s.swatch, tile.status.tone === 'running' && s.runningStripe, tile.status.tone === 'hazard' && s.hazardStripe, tile.status.tone === 'complete' && s.swatchDone, tile.status.tone === 'attention' && s.swatchAttention)} />
          <span>{tile.status.label}</span>
        </span>
      )}
      {tile.open && (
        <span className={s.plateOpen}>{tile.open}</span>
      )}
    </span>
  );
}
