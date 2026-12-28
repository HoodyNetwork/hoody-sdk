// What a Feed does, said once at the top of it: its Bots ask, a press answers, drafts come of it. The sentence names the Bots of
// this Feed, and each name leads to that Bot. A wide page has the whole sentence under its title; a phone a short one under the
// Feed's name, which counts the Bots where their names do not fit.
import { InfoTip, Link, SrOnly, byLocale, useSearchParam, useStringParts, useStrings } from '@kit';
import { botKeyOf } from '@core';
import { Fragment, useRef, type ReactElement } from 'react';
import { links as botLinks } from '../../bots/links';
import type { FeedBots } from '../bots';
import type { At } from '../data';
import { links } from '../links';
import { useLines, useRoom } from '../room';
import type { Feed } from '../types';
import feedStrings from '../strings.en.json';
import s from '../feed.module.css';
import strings from './What.strings.en.json';
import { Mark } from './Mark';
import { FeedTip } from './Tips';

/** So many Bots are named; of more than that the first two, and how many there are besides, with their names on request. */
const NAMED = 3;
const listed = byLocale((locale) => new Intl.ListFormat(locale, { type: 'conjunction' }));
/** "+2" beside the marks. */
const besides = byLocale((locale) => new Intl.NumberFormat(locale, { signDisplay: 'always' }));

interface Named { key: string; name: string; to: string }

/** "Scout, Support desk and 3 more": each name leads to its Bot, and `rest` stands last. */
function named(all: readonly Named[], marks: boolean, rest: ReactElement | null): ReactElement {
  return (
    <>
      {listed().formatToParts([...all, ...(rest ? [rest] : [])].map((_, i) => String(i))).map((p, i) => {
        if (p.type !== 'element') return <Fragment key={`and-${i}`}>{p.value}</Fragment>;
        const x = all[Number(p.value)];
        if (!x) return <Fragment key="~rest">{rest}</Fragment>;
        return (
          <Link key={x.key} href={x.to} variant="plain">
            <span className={s.whatBot}>{marks && <Mark name={x.name} />}<span data-literal="">{x.name}</span></span>
          </Link>
        );
      })}
    </>
  );
}

/** A tip takes 200 characters (kit InfoTip). */
const NAMES_MOST = 190;

/** The other names, whole ones, as many as a tip takes. */
export function besidesOf(names: readonly string[]): string {
  let out = '';
  for (const n of names) {
    const next = out === '' ? n : `${out}, ${n}`;
    if (next.length > NAMES_MOST) return out === '' ? `${n.slice(0, NAMES_MOST)}…` : `${out}, …`;
    out = next;
  }
  return out;
}

export interface WhatProps {
  at: At;
  feed: Feed;
  bots: FeedBots;
  /** Beside a Bot: nothing in the line leads away from the chat. Settings, where the Bots are chosen, is in the Feed's menu. */
  isBeside?: boolean;
}

export function What({ at, feed, bots, isBeside }: WhatProps) {
  const tp = useStringParts(strings);
  const t = useStrings(strings);
  const f = useStrings(feedStrings);
  const { wide, tiny, flat } = useRoom();
  const words = useRef<HTMLParagraphElement>(null);
  const [list] = useSearchParam('list');
  // Only Bots that are still there are named: one deleted since asks nothing.
  const all = feed.bots.flatMap((id) => {
    const name = bots.nameOf(id);
    if (name === null) return [];
    // From a wide page to the same Feed beside that Bot's conversation: one press there, and one back. Beside a conversation
    // this Feed stays open next to the Bot that is pressed, on a phone too. Where the panel folded the list of Bots away, the list
    // stays folded: a link that brings it back would close the panel.
    const key = botKeyOf(at.target.container.id, at.realm, id);
    return [{ key: id, name, to: isBeside ? `${botLinks.withFeed(key, feed.id)}${list === '0' ? '&list=0' : ''}` : `${wide ? botLinks.withFeed(key, feed.id) : botLinks.item(key)}&from=feed&feed=${encodeURIComponent(feed.id)}` }];
  });
  const settings = links.sheet(feed.id, 'settings');
  const shown = all.length > NAMED ? all.slice(0, 2) : all;
  const others = all.slice(shown.length).map((b) => b.name);
  const rest = others.length > 0 ? <InfoTip subject={f('start.bots')} text={besidesOf(others)} {...(isBeside ? {} :{ link: { href: settings, label: f('set.bots') } })}>{t('more', { count: others.length })}</InfoTip> : null;
  // On a phone it is two lines, as high as the small i beside them: where the names do not fit into them, their number stands
  // there; where that does not fit either, only their marks.
  const shorter = useLines(words, 2, all.map((b) => b.name).join());
  // Hardly any height: the question has all of it.
  if (!wide && (tiny || flat)) return null;
  const count = all.length;
  const said = (): ReturnType<typeof tp> => {
    // Its Bots are not known yet: the line keeps its place, and nothing else is said for a moment.
    if (count === 0 && feed.bots.length > 0 && !bots.read && !bots.failed) return '\u00a0';
    if (count === 0) return tp(wide ? 'nobody' : 'shortNobody');
    if (wide) return tp('bots', { count, bots: named(shown, true, rest) });
    if (shorter === 0) return tp('short', { count, bots: named(shown, false, rest) });
    const short = <><Marks names={all.map((b) => b.name)} />{shorter === 1 ? t('many', { count }) : t('shortNobody')}</>;
    return isBeside ? <span className={s.whatAll}>{short}</span> : <Link href={settings} variant="plain" className={s.whatAll}>{short}</Link>;
  };
  // Behind the last word, also when the sentence takes a second line; on a phone, whose line is measured, beside it.
  return <div className={s.whatLine}><p ref={words} className={s.what} data-feed-what="">{said()}{wide && <>{'\u00a0'}<FeedTip /></>}</p>{!wide && <FeedTip />}</div>;
}

/** The Bots of a Feed beside its name: their marks, and their number for a screen reader. */
export function Faces({ feed, bots }: { feed: Feed; bots: FeedBots }) {
  const t = useStrings(feedStrings);
  const names = feed.bots.flatMap((id) => bots.nameOf(id) ?? []);
  if (names.length === 0) return feed.bots.length > 0 ? <span className={s.small}>{t('top.bots', { count: feed.bots.length })}</span> : null;
  return (
    <span className={s.faces}>
      <SrOnly>{t('top.bots', { count: feed.bots.length })}</SrOnly>
      <Marks names={names} />
    </span>
  );
}

/** The marks of some Bots side by side, and how many more there are. For the eye only: the words beside it say the number. */
function Marks({ names }: { names: readonly string[] }) {
  return (
    <span className={s.faces} aria-hidden="true">
      {names.slice(0, NAMED).map((n, i) => <Mark key={`${n}-${i}`} name={n} />)}
      {names.length > NAMED && <span className={s.small}>{besides().format(names.length - NAMED)}</span>}
    </span>
  );
}
