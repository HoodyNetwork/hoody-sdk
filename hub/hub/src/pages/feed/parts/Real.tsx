// The card shows a small preview of the real thing. A single preview shares the header's "Look at it" action.
// When choosing between versions each preview opens separately and the words below it answer.
import { SrOnly, TextButton, useDocumentTheme, useStrings } from '@kit';
import { keyWithin } from '@kit/keyWithin';
import { hostEnv } from '@core';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useContent, useFile, useMakingText, type FileAt, type FileRead } from '../data';
import { canMeasure } from '../measured';
import { LOOK_RIGHTS, pictureOf, thingAt } from '../outcome';
import { halfOf, keepHalf } from '../own';
import { useBox } from '../room';
import type { Card, Made, Making, OutcomeFile, Ready, Show } from '../types';
import { MeasureFrame } from './DraftFrame';
import { canDraw, hasDarkForm, hasGap, isSheet, pictureOfPage, type Written } from './paper';
import strings from './Run.strings.en.json';
import s from './Run.module.css';
import { Sheet } from './Sheet';

/** Show at least one screen of each version, including what comes after a shared header. */
const SCREEN = { w: 960, h: 640 };

/** `text`: the words or the page itself, for a picture its data, for `web` the address. '': it is still being read. What the page
 *  writes on a sheet stands beside it. */
export interface Thing extends Pick<Written, 'answer' | 'isGrowing'> {
  kind: Show['kind'] | 'web';
  text: string;
  gap?: number | undefined;
  /** The file changed again since the card was made. */
  hasChanged?: boolean;
}

/** Measure the same viewport the picture uses. A remote site never reports its height to the Hub. */
function Small({ kind, text, version }: { kind: 'page' | 'web'; text: string; version: boolean }) {
  const t = useStrings(strings);
  const box = useRef<HTMLDivElement>(null);
  const { w, h } = useBox(box);
  const wide = version && h > 0 ? Math.max(SCREEN.w, Math.ceil(w * SCREEN.h / h)) : SCREEN.w;
  const scale = w / wide;
  const high = scale > 0 ? Math.ceil(h / scale) : 0;
  const style = { inlineSize: wide, blockSize: high, scale: String(scale) };
  const isDark = useDocumentTheme() === 'dark';
  const src = useMemo(() => kind === 'page' && high > 0 ? pictureOfPage(text, { w: wide, h: high, wide, window: high, isDark }) : '', [text, kind, wide, high, isDark]);
  const [measured, setMeasured] = useState<{ text: string; wide: number; high: number; cut: boolean }>();
  const known = measured && measured.text === text && measured.wide === wide && measured.high === high ? measured : null;
  return (
    <div ref={box} className={s.window} data-cut={known?.cut ? 'below' : undefined}>
      {high > 0 && (kind === 'web'
        ? <iframe title={t('card.picture')} tabIndex={-1} aria-hidden="true" sandbox={LOOK_RIGHTS} referrerPolicy="no-referrer" allow="" src={text} style={style} />
        : <img src={src} alt="" decoding="sync" style={style} data-feed-page="" />)}
      {src && !known && canMeasure() && (
        <MeasureFrame key={`${wide} ${high} ${text}`} html={text} page={{ w: wide, h: high }}
          onSaid={(found) => setMeasured({ text, wide, high, cut: (found?.size?.h ?? 0) > high })} />
      )}
    </div>
  );
}

/** Whether this is a sheet of paper; any other page keeps its own way. */
export const useIsSheet = (thing: Thing | null): boolean => {
  const html = thing?.kind === 'page' ? thing.text : '';
  return useMemo(() => isSheet(html), [html]);
};

/** A page that cannot be drawn is nothing to show. */
function useDrawn(thing: Thing | null): Thing | null {
  const html = thing?.kind === 'page' ? thing.text : '';
  const isDrawn = useMemo(() => html === '' || canDraw(html), [html]);
  return isDrawn ? thing : null;
}

/** A text on a card, in whole lines (Run.module.css). Where more of it follows, a word under the last line says so. */
function Text({ text, opens }: { text: string; opens: boolean }) {
  const t = useStrings(strings);
  const box = useRef<HTMLDivElement>(null);
  const { w, h } = useBox(box);
  const [isCut, setIsCut] = useState(false);
  useLayoutEffect(() => {
    const el = box.current;
    setIsCut(el !== null && el.scrollHeight > el.clientHeight + 1);
  }, [w, h, text]);
  return <><div ref={box} className={s.lines} data-literal="">{text}</div>{isCut && opens && <div className={s.goesOn} data-feed-goes-on="">{t('card.showAll')}</div>}</>;
}

export interface RealProps {
  show: Thing;
  /** The card it is on, and whether that is the one on the screen (Sheet.tsx). */
  card?: string | undefined;
  isHere?: boolean | undefined;
  /** What can stand in its gap with the next press. */
  ahead?: readonly string[] | undefined;
  /** One of the small ones in a row. */
  isTile?: boolean | undefined;
  /** The words under this picture are a separate button that chooses the version. */
  version?: { describedBy: string; open: (trigger: HTMLElement) => void };
  onOpen?: (() => void) | undefined;
}
export function Real({ show, card, isHere, ahead, isTile = false, version, onOpen }: RealProps) {
  const t = useStrings(strings);
  const { kind, text } = show;
  const isPaper = useIsSheet(show);
  /** It stays whole on its table: nothing on it is to come closer to. */
  const isWhole = useMemo(() => isPaper && show.gap === undefined && !hasGap(text), [isPaper, show.gap, text]);
  const box = useRef<HTMLDivElement>(null);
  // A single picture has a separate "Look at it" button in the card header.
  const opens = useRef(onOpen);
  useEffect(() => { opens.current = onOpen; });
  /** A picture the browser cannot draw is none, and leaves no frame behind. */
  const [broken, setBroken] = useState('');
  const isGone = useDrawn(show) === null || (kind === 'picture' && text !== '' && broken === text);
  useEffect(() => {
    const el = box.current;
    const press = (): void => opens.current?.();
    el?.addEventListener('click', press);
    return () => el?.removeEventListener('click', press);
  }, [isGone]);
  /** In the dark a page keeps its own colours; one without a dark form lies in a dark frame, a little dimmed (Run.module.css). */
  const isBright = useDocumentTheme() === 'dark' && !isPaper && (kind === 'web' || (kind === 'page' && !hasDarkForm(text)));
  if (isGone) return null;
  const picture = text === '' ? null
    : isPaper ? <Sheet html={text} title={t('card.picture')} fit={isTile ? 'tile' : 'table'} gap={show.gap} answer={show.answer} isGrowing={show.isGrowing} card={card} isHere={isHere} ahead={ahead} />
    : kind === 'page' || kind === 'web' ? <Small kind={kind} text={text} version={!!version} />
    : kind === 'picture' ? <img className={s.picture} src={text} alt="" onError={() => setBroken(text)} />
    : <Text text={text} opens={onOpen !== undefined} />;
  if (version) return (
    <div className={s.real} data-real={kind} data-opens="" data-bright={isBright ? '' : undefined} {...keyWithin}>
      {picture}
      <TextButton className={s.over!} aria-describedby={version.describedBy} onPress={(event) => version.open(event.target as HTMLElement)}>
        <SrOnly>{t('card.look')}</SrOnly>
      </TextButton>
    </div>
  );
  return <div ref={box} className={s.real} data-real={kind} data-tile={isTile ? '' : undefined} data-sheet={isWhole ? '' : undefined} data-opens={onOpen ? '' : undefined} data-bright={isBright ? '' : undefined} aria-hidden="true">{picture}</div>;
}

/** A file, as it was read. null: it is gone, or there is nothing to show after all: then no picture, and never an empty frame. */
function thingOf(asked: OutcomeFile['kind'] | Show['kind'], { data, isError }: FileRead): Thing | null {
  const kindOf = (kind: OutcomeFile['kind'] | Show['kind']): Show['kind'] => (kind === 'page' || kind === 'picture' ? kind : asked === 'terminal' ? asked : 'text');
  if (!data) return isError ? null : { kind: kindOf(asked), text: '' };
  const text = data.kind === 'picture' ? pictureOf(data) : data.content;
  return text.trim() === '' ? null : { kind: kindOf(data.kind), text, hasChanged: !data.same };
}
/** What came with its text. That of a picture is its address, or the drawing itself. */
export const sentOf = ({ kind, text, gap }: Pick<Show, 'kind' | 'text' | 'gap'>): Thing =>
  ({ kind, text: kind === 'picture' && !/^data:image\//i.test(text) ? pictureOf({ path: '.svg', kind, encoding: 'utf-8', content: text, same: true }) : text, ...(gap === undefined ? {} : { gap }) });
/** The sheet of a question. One that is newer than the question is the right one all the same, and nothing is said about it. */
const askedOf = (show: Show, read: FileRead): Thing | null => {
  if (!show.at) return sentOf(show);
  const thing = thingOf(show.kind, read);
  return thing && { kind: thing.kind, text: thing.text, ...(show.gap === undefined ? {} : { gap: show.gap }) };
};

/** What this card is about, to look at: what the agent sent with it or names by its `sum`, or the finished thing, read when its card is about to be seen
 *  (the agent counts a draft as looked at from then on). What a draft is stands in what was read: the list of made things can come
 *  later than the card. null: there is nothing to show, and the card is smaller. `open`: which of several results. */
export const useThing = (card: Card, made: Made | undefined, off: boolean, open: number): Thing | null => useDrawn(useShown(card, made, off, open));
function useShown(card: Card, made: Made | undefined, off: boolean, open: number): Thing | null {
  const isMade = card.made !== '' && !card.show;
  const draft = useContent(card.feed, card.made, isMade && !off);
  const outcome = card.outcomes?.[open];
  const at = outcome ? thingAt(outcome, hostEnv().pageAddress?.origin ?? '') : null;
  const sheet = !outcome && card.show?.at;
  const file: FileAt | null = outcome && at?.is === 'file' ? { feed: card.feed, card: card.id, point: outcome.point, n: at.n, sum: at.file.sum }
    : sheet ? { feed: card.feed, card: card.id, ...sheet } : null;
  const read = useFile(file, !off, Boolean(sheet));
  if (at?.is === 'link') return { kind: 'web', text: off ? '' : at.url };
  if (at) return thingOf(at.file.kind, read);
  if (!isMade) return card.show ? askedOf(card.show, read) : null;
  if (draft.isError && !draft.data) return null;
  const kind = draft.data?.made.kind ?? made?.kind ?? 'page';
  return draft.data?.content.trim() === '' ? null : { kind: kind === 'page' ? 'page' : 'text', text: draft.data?.content ?? '' };
}

/** One of the finished things in the row "Ready so far". null: it could not be read. */
export function useReady(feed: string, { card, file, outcome }: Ready): Thing | null {
  const at = outcome.files[file]!;
  return useDrawn(thingOf(at.kind, useFile({ feed, card, point: outcome.point, n: file, sum: at.sum })));
}

/** What is being made, as far as it is. This is the one place that knows where its text comes from: it stands in the Feed itself, or it
 *  is read, once per `sum`. Whatever was seen of it last stays until something newer is there, for as long as it is the same thing.
 *  null: there is nothing to look at yet, or it could not be read. */
export function useMakingThing(feed: string, making: Making | undefined): Thing | null {
  const show = making?.show ?? null;
  const point = making?.point ?? 0;
  const read = useMakingText(show && show.text === '' ? { feed, point, sum: show.sum } : null);
  const now = show && (show.text === '' ? thingOf(show.kind, read) : sentOf(show));
  const kind = now?.kind === 'web' ? 'page' : now?.kind ?? 'page';
  const text = now?.text ?? '';
  useEffect(() => { if (text !== '') keepHalf(feed, { point, kind, text }); }, [feed, point, kind, text]);
  const seen = text === '' ? halfOf(feed, point) ?? now : { kind, text };
  return useDrawn(seen && { kind: seen.kind, text: seen.text, isGrowing: true });
}
