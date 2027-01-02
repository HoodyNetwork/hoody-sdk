// "Your Bots" on top of the menu: every Bot as a small figure with its name and, at its corner, whether it needs the person or works.
// A press opens it. With many the ones that need the person stand first and one place leads to all of them.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, type PressEvent } from 'react-aria-components';
import { ActionMenu, endHoverCard, Icon, ThingHover, useBotThing, useStrings, type MenuEntry } from '@kit';
import { Figure } from '@kit/chat/Figure';
import { Lamp } from '@kit/chat/Lamp';
import { NewDot, newName, NewSaid } from '@kit/data/Marks';
import { SR_ONLY } from '@kit/controls/SrOnly';
import type { MenuBot } from './list.logic';
import { useNear } from './near';
import strings from './menu.strings.en.json';
import s from './Team.module.css';

/** The places of two rows: six Bots, "All Bots" and "New Bot". */
const PLACES = 6;const ALL = '/bots?view=all';
const NEW = '/bots?drawer=new';

export type TileState = 'needs' | 'working' | 'rest';
export interface TeamTile {
  /** The Bot's key. */
  id: string;
  bot: MenuBot;
  state: TileState;
  /** What it waits for or is there for, on its card beside its state; '' where that says it all. */
  says: string;
  /** Why it needs the person, in a word or two under its name; '' when it does not. */
  short: string;
  /** Its computer, where another one has a Bot of the same name (placeOf); '' else. It stands under the name in place of `short`: its
   *  lamp says that it needs the person, its card why. */
  place: string;
  /** It has written something nobody has seen: the dot, and its name in strong type. */
  fresh: boolean;
  /** Its page is open. */
  opened: boolean;
  /** It carries the mark of the open page: no row below does. */
  current: boolean;
  menu: () => MenuEntry[];
}

/** The ones that stand on top: the first six of many, the open one always among them. `before`: the ones on screen, which stay while
 *  the pointer is on the menu. */
export function tilesOf<T extends { opened: boolean; id: string }>(tiles: readonly T[], before?: readonly string[]): T[] {
  const same = before?.flatMap((id) => tiles.find((x) => x.id === id) ?? []) ?? [];
  if (tiles.length <= PLACES && !same.length) return [...tiles];
  if (same.length && same.length === before?.length && !tiles.some((x) => x.opened && !same.includes(x))) return same;
  if (tiles.length <= PLACES) return [...tiles];
  const few = tiles.slice(0, PLACES);
  const open = tiles.find((x) => x.opened);
  if (open && !few.includes(open)) few[few.length - 1] = open;
  return few;
}

/** What the three lines of a figure's place hold, about: a name of three words, one on each line. */
const HOLDS = 22;
/** How many first letters two names share before they read the same when cut. */
const ALIKE = 13;
/** The name under a figure. One too long for its lines, beside another that begins alike, shows its beginning and its end. */
export function underFigure(name: string, all: readonly string[]): string {
  const letters = [...name];
  if (letters.length <= HOLDS) return name;
  const start = letters.slice(0, ALIKE).join('');
  if (!all.some((x) => x !== name && x.startsWith(start))) return name;
  return `${letters.slice(0, 6).join('')}…${letters.slice(-8).join('')}`;
}

/** `still`: the pointer is on the menu, so the same ones stay in sight. */
export function Team({ tiles, still, go, touch }: { tiles: readonly TeamTile[]; still: boolean; go: (href: string, event: PressEvent) => void; touch: boolean }) {
  const t = useStrings(strings);
  const before = useRef<readonly string[]>([]);
  const few = tilesOf(tiles, still ? before.current : undefined);
  useEffect(() => { before.current = few.map((x) => x.id); });
  // How many need the person among those that do not stand here.
  const behind = tiles.filter((x) => x.state === 'needs' && !few.includes(x)).length;
  const freshBehind = tiles.some((x) => x.fresh && !few.includes(x));
  const names = tiles.map((x) => x.bot.name);
  const words = [...few.map((x) => x.place || x.short), behind ? t('more', { count: behind }) : '', ''];
  // All figures have one height, and always room for these words: what a Bot writes or asks moves no row below.
  const under = (i: number) => <>{words[i] && <span className={SR_ONLY}>, </span>}<span className={s.short}>{words[i]}</span></>;
  return (
    <section className={s.team} aria-label={t('team')}>
      <ul>
        {few.map((x, i) => <Tile key={x.id} tile={x} name={underFigure(x.bot.name, names)} under={under(i)} go={go} touch={touch} />)}
        {/* Always there: its page also has what is ready to be made. The number only when more stand there than here. */}
        <li><Link className={s.tile} href={ALL} data-row="" onPress={(e) => go(ALL, e)}>
          <span className={s.count}>{/* As the page behind it counts: one of another realm is not on it. */}{few.length < tiles.length ? tiles.filter((x) => !x.bot.elsewhere).length : <Icon name="menu" size="sm" />}{behind > 0 && <span className={s.lamp}><Lamp state="needs" size={12} /></span>}{freshBehind && <NewDot at="figure" />}</span>
          {' '}<span className={s.name}>{t('team.all')}</span>{behind > 0 && <span className={SR_ONLY}>, {t('kids.allNeed', { count: behind })}</span>}{freshBehind && <NewSaid label={t('fresh')} />}
          <span className={s.short} aria-hidden="true">{words[few.length]}</span>
        </Link></li>
        <li><Link className={s.tile} href={NEW} data-row="" onPress={(e) => go(NEW, e)}>
          <span className={s.plus}><Icon name="plus" size="sm" /></span><span className={s.name}>{t('team.new')}</span>{under(few.length + 1)}
        </Link></li>
      </ul>
    </section>
  );
}

function Tile({ tile, name, under, go, touch }: { tile: TeamTile; /** As it stands under the figure. */ name: string; under: ReactNode; go: (href: string, event: PressEvent) => void; touch: boolean }) {
  const t = useStrings(strings);
  const { near: hot, on } = useNear();
  const [open, setOpen] = useState(false);
  const card = useBotThing();
  const { bot, state, says, place, fresh, current, menu } = tile;
  const named = `${s.name} ${s.whole} ${newName(fresh, true)}`;
  return (
    <li className={hot || open ? s.hot : undefined} data-line="" {...on}>
      {/* The state is the figure's own: its tasks count too, which the Hub's list of Bots may not know yet. */}
      <ThingHover thing={{ kind: 'bot', name: bot.name, ...card(bot.key), ...(state !== 'rest' ? { state: { tone: state, label: t(state) } } : {}), line: says || undefined }}>
        <Link className={s.tile} href={bot.href} aria-current={current ? 'page' : undefined} data-row="" onPress={(e) => go(bot.href, e)}>
          {/* Beside the figure, where no lamp stands: no word moves when it comes or goes. */}
          <Figure name={bot.name} state={state} lamp={12} fresh={fresh} />
          {name === bot.name ? <bdi className={named}>{name}</bdi> : <><bdi className={named} aria-hidden="true">{name}</bdi><bdi className={SR_ONLY}>{bot.name}</bdi></>}
          {state !== 'rest' && <span className={SR_ONLY}>, {t(state)}</span>}
          {fresh && <NewSaid label={t('fresh')} />}
          {under}
        </Link>
      </ThingHover>
      {/* A finger has no hover: there the Bot's page has these. */}
      {!touch &&<span className={s.dots} data-more=""><ActionMenu label={t('actions', { name: bot.name })} about={{ name: bot.name, mark: <Figure name={bot.name} state={state} />, ...(place ? { fact: place } : {}) }}
        size="sm" items={menu()} isOpen={open} onOpenChange={(on) => { if (on) endHoverCard(); setOpen(on); }} /></span>}
    </li>
  );
}
