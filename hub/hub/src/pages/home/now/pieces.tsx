// The parts the first page is made of: a section with its title, one kind of row (sign, name, its own words, what to press right behind
// them).
import { ActionMenu, Button, ComputerLink, Link, PixelSign, SR_ONLY, cx, useShellData, useStringParts, useStrings, type PixelSignName } from '@kit';
import { hostEnv } from '@core';
import { formatAge } from '@kit/pure';
import { Face } from '@kit/chat/Face';
import { useMedia } from '@kit/media';
import { startsAs, ThingHover, useBotThing } from '@kit/thing';
import { createContext, Suspense, useCallback, useContext, useId, useState, type ReactNode } from 'react';
import { StopHere } from '../../bots/links';
import type { AwayKind } from '../away/rows';
import awayStrings from '../away/strings.en.json';
import homeStrings from '../strings.en.json';
import type { Done, Talk } from './facts';
import strings from './strings.en.json';
import s from './now.module.css';

/** The computer in use, by its id: what is on it does not say so, only what is somewhere else does. */
export const Here = createContext<string | undefined>(undefined);

/** A part of the page: its title, how many, and the one way to all of them. `atLeast`: not everything was heard, there may be more. */
export function Sect({ title, count, atLeast = false, way, note, lit = false, className, children }: { /** None: the part is there but not seen. */ title: string | undefined; count?: number; atLeast?: boolean; way?: ReactNode; note?: string; lit?: boolean; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={cx(s.sect, className)} aria-labelledby={title ? id : undefined} data-lit={lit ? '' : undefined}>
      {title && (
        <header className={s.head}>
          <h2 id={id}>{title}</h2>
          {count !== undefined && count > 0 && <span className={s.count}>{count}{atLeast && '+'}</span>}
          {note && <span className={s.note}>{note}</span>}
          {way && <span className={s.way}>{way}</span>}
        </header>
      )}
      {children}
    </section>
  );
}

// What a window has room for, by its height alone: known before anything is read, so nothing moves later. Each number is the longest page there
// can be with it (every list as long as before its "Show 3 more"), so what is added never makes the page scroll.
/** The drawing over the message box (Band.tsx), with eight lines of what waits. */
export const useBand = (): boolean => useMedia('(height >= 1120px)');
/** Five lines instead of three in the lists of the panel. */
export const useTall = (): boolean => useMedia('(height >= 1140px)');
/** Eleven lines of what waits, under the drawing. */
export const useHigh = (): boolean => useMedia('(height >= 1290px)');

/** The first `most` lines, the others behind one press that says how many they are. `last`: what always stands under them, above that press. */
export function Few({ most, last, children }: { most: number; last?: ReactNode; children: readonly ReactNode[] }) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  const rest = Math.max(0, children.length - most);
  return (
    <>
      {children.length > 0 && <ul className={s.rows}>{open || rest === 0 ? children : children.slice(0, most)}</ul>}
      {last}
      {rest > 0 && <Button variant="ghost" size="xs" className={s.more} aria-expanded={open} iconEnd={open ? 'chevron-up' : 'chevron-down'} onPress={() => setOpen(!open)}>{open ? t('less') : t('more', { count: rest })}</Button>}
    </>
  );
}

/** A sign that is no face stands in a square of the same size. */
export const Tile = ({ children }: { children: ReactNode }) => <span className={s.tile}>{children}</span>;

/** A line of a shell, not a sentence. */
export const isCode = (text: string | undefined): boolean => !!text && /(&&|^\$ |^(npm|npx|git|bun|pnpm|docker|curl|sudo|rm|python3?) )/.test(text);

/** A computer's name in a line of words: its sign before it, and the way to it. `plain`: inside a link. Where only the name is known and
 *  two computers have it, it leads to neither of them. */
export function At({ name, id, plain = false }: { name: string; id?: string; plain?: boolean }) {
  const same = useShellData().computers.filter((c) => c.name === name);
  const home = id ?? (same.length === 1 ? same[0]?.id : undefined);
  return <ComputerLink variant="quiet" dots={false} plain={plain} name={name} {...(home ? { id: home } : {})} />;
}
startsAs.set(At, ComputerLink);

/** The one row of the page, the same in every list: a sign in its square, the name, one grey line under it, and one thing at the end (a time or a
 *  press). `where`: its computer. `need`:
 *  what waits, by its key. `spoken`: what only its sign shows, for who hears the page. `named`: the name as it is drawn, where it has a sign.
 *  Name and words each have the direction of their own language, so it is always their end that is cut. `ours`: the words are a sentence of the
 *  Hub, which can begin with a name in another writing and still runs the way of the page. `whole`: the words have two lines, and all they need where
 *  there is no tip. */
export function Line({ mark, name, named = <bdi>{name}</bdi>, title, href, where, when, says, ours = false, tip, code = false, whole = false, end, below, tone, hover, spoken, need }: { whole?: boolean; mark: ReactNode; name: string; named?: ReactNode; /** The name with a link in it, in place of a name that is one link. */ title?: ReactNode; href?: string; where?: ReactNode; when?: string; spoken?: string; says?: ReactNode; ours?: boolean; /** All of `says`, where a narrow line cuts it. */ tip?: string; code?: boolean; end?: ReactNode; /** Opened under the line, as wide as the list. */ below?: ReactNode; tone?: 'waits' | 'bad'; hover?: (link: ReactNode) => ReactNode; need?: string }) {
  const Words = ours ? 'span' : 'bdi';
  const link = title ? <span className={s.name}>{title}</span> : href ? <Link variant="plain" className={s.name} href={href}>{named}</Link> : <span className={s.name}>{named}</span>;
  return (
    <li className={s.row} data-tone={tone} data-need={need}>
      <span className={s.mark} aria-hidden="true">{mark}</span>
      <span className={s.words}>
        <span className={s.top}>{hover ? hover(link) : link}{spoken && <span className={SR_ONLY}>{spoken}</span>}</span>
        {(where || says) && <span className={s.detail} data-code={code ? '' : undefined} data-whole={whole ? '' : undefined} data-tip={tip}>{says && <Words className={s.says}>{says}</Words>}{where && says ? ' ' : null}{where && <span className={s.at}>{where}</span>}</span>}
      </span>
      {when && <span className={s.when}>{when}</span>}
      {end && <span className={s.end} data-act="">{end}</span>}
      {below && <div className={s.below}>{below}</div>}
    </li>
  );
}

/** Somebody one talks with, who works now. Its Stop comes up where one points or stands with the keys; under a finger it is in the menu
 *  of its line. It always asks first. */
export function TalkLine({ talk, now }: { talk: Talk; now: number }) {
  const [stops, setStops] = useState(false);
  const close = useCallback(() => setStops(false), []);
  const web = hostEnv().browserPage === true;
  const finger = useMedia('(hover: none)');
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const h = useStrings(homeStrings);
  const card = useBotThing()(talk.key || undefined);
  const here = useContext(Here);
  const says = talk.tasks > 0 ? t('works.tasks', { count: talk.tasks }) : talk.role;
  // That it works is said by the lamp on its face; it is read out with the name.
  return (
    <Line
      name={talk.name} href={talk.href} says={says} spoken={h('yard.working')} when={talk.at === null ? undefined : formatAge(Math.min(talk.at, now), now)}
      where={talk.on && (!says || talk.computer !== here) ? tp('on', { name: <At name={talk.on} id={talk.computer} /> }) : undefined}
      mark={talk.kind === 'bot' ? <Face kind="bot" name={talk.name} state="working" /> : <Face kind="agent" bare provider={talk.provider ?? 'other'} state="working" />}
      hover={card && ((link) => <ThingHover thing={card}>{link}</ThingHover>)}
      end={web && <>
        {finger
          ? <ActionMenu label={t('acts', { name: talk.name })} about={{ name: talk.name }} size="sm" items={[{ id: 'stop', icon: 'stop', label: t('stop'), opens: true, onAction: () => setStops(true) }]} />
          : <span className={s.stop}><Button variant="ghost" size="xs" aria-label={t('stop.of', { name: talk.name })} onPress={() => setStops(true)}>{t('stop')}</Button></span>}
        {stops && <Suspense fallback={null}><StopHere who={talk.ref} on={talk.computer} onClose={close} /></Suspense>}
      </>}
    />
  );
}

const SIGN: Readonly<Record<Exclude<AwayKind, 'said' | 'chat'>, PixelSignName>> = { mail: 'mail', linkNew: 'web', linkOn: 'web', stopped: 'computer', started: 'computer', failed: 'computer', runDone: 'clock', runFailed: 'clock', runLost: 'clock', ended: 'terminal' };

export function DoneLine({ done, now, hereName, words, large = false }: { done: Done; now: number; /** In the desk, not in the panel beside it. */ large?: boolean; /** The name of the computer in use. */ hereName?: string; /** What a chat said last: read after the line stood. */ words?: string }) {
  const tp = useStringParts(strings);
  const ap = useStringParts(awayStrings);
  const { kind } = done, time = formatAge(Math.min(done.at, now), now);
  // Where nothing else is known of it, the grey line says where it is.
  const on = done.on && (kind === 'said' || kind === 'chat') && (done.on !== hereName || !(done.says || words)) ? tp('on', { name: <At name={done.on} id={done.home} /> }) : undefined;
  const ran = done.on && (kind === 'runDone' || kind === 'runFailed' || kind === 'runLost' || kind === 'ended') ? ap(kind, { computer: <At name={done.on} />, exit: done.exit ?? 0 }) : undefined;
  return (
    <Line
      tone={done.bad ? 'bad' : undefined} name={done.who} href={done.href} where={on} when={time} says={ran ?? (done.says || (words && <span className={s.late}>{words}</span>))} ours={kind !== 'said' && kind !== 'chat'} tip={ran ? undefined : done.says || words}
      named={kind === 'stopped' || kind === 'started' || kind === 'failed' ? <At plain name={done.who} /> : undefined}
      mark={done.kind === 'said' ? <Face kind="bot" size={large ? 32 : 20} name={done.who} /> : done.kind === 'chat' ? <Face kind="agent" bare={!large} size={large ? 32 : 20} provider={done.provider ?? 'other'} /> : <Tile><PixelSign name={SIGN[done.kind]} size={large ? 22 : 18} /></Tile>}
    />
  );
}
