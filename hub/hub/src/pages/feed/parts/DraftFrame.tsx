// A page a model wrote, shown safely, after the pattern of the kit's MailFrame (kit/data/MailFrame.tsx).
//
// Two walls, each enough on its own: the frame's `sandbox` is empty, so no script runs, no form is sent, no tab opens
// and it has an origin of its own; and a content policy, put in front of everything the model wrote, lets nothing be
// loaded from outside: only its own styles and pictures that are part of the text. Never loosen either.
// The Hub's own policy counts in them too, and a served Hub lets no style of a page count there. So a page is shown as a picture of itself
// (paper.ts pictureOfPage), and a sheet of paper as one until a frame has said that styles do count. The websites a page links to are
// opened from the list under it (draftLinks.ts finds them).
//
// Every frame of the Feed that is filled with a text stands in this file. One of them is never shown and has a script: MeasureFrame.
import { useEffect, useMemo, useRef, useState } from 'react';
import { hostEnv, newKey } from '@core';
import { Disclosure, ExtLink, Skeleton, Stack, useDocumentTheme, useStrings } from '@kit';
import { measuredOf, noteBare, type Measured } from '../measured';
import { useBox, type Box } from '../room';
import strings from '../strings.en.json';
import own from './DraftFrame.strings.en.json';
import { draftLinks } from './draftLinks';
import measureScript from './measure.js?url&no-inline';
import { PAPER, pictureOfPage, toLookOver } from './paper';
import s from '../feed.module.css';

const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; form-action 'none'; base-uri 'none'";

/** The policy stands before the first byte of the draft: a policy later in the text would come after what it must stop. */
const behind = (policy: string, html: string): string => `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer">${html}`;
export const framedDraft = (html: string): string => behind(POLICY, html);

export interface LockedFrameProps {
  title: string;
  /** What framedDraft made. */
  text: string;
  /** Only to look at: the words around it say what it is. */
  isPicture?: boolean | undefined;
  /** A sheet of paper: it never scrolls. `isFront`: the one of several that is seen. */
  isSheet?: boolean | undefined;
  isFront?: boolean | undefined;
  onLoad?: (() => void) | undefined;
}
/** The frame with its two walls. */
export function LockedFrame({ title, text, isPicture, isSheet, isFront, onLoad }: LockedFrameProps) {
  return (
    <iframe data-front={isFront ? '' : undefined} title={title} {...(isPicture || isSheet ? { tabIndex: -1 } : {})} {...(isPicture ? { 'aria-hidden': true } : {})}
      {...(isSheet ? { scrolling: 'no' } : {})} sandbox="" referrerPolicy="no-referrer" allow="" srcDoc={text} onLoad={onLoad} />
  );
}

/** The window an opened page is laid out in is so high. */
const WINDOW = 800;
/** Nobody could say how high the page is: so many times its width. */
const HIGH = 3;

/** A page, opened: a picture of all of it, as wide as its place, for no style of a page counts in the frames of a served Hub. How high it
 *  is a frame out of sight finds out first. Below it the websites it links to, for in a picture nothing can be pressed. `className`:
 *  the place of the picture. */
export function DraftFrame({ title, html, className }: { title: string; html: string; className?: string | undefined }) {
  const t = useStrings(strings);
  const to = useStrings(own);
  const web = useMemo(() => draftLinks(html, () => '').web, [html]);
  const box = useRef<HTMLDivElement>(null);
  const { w } = useBox(box);
  const [size, setSize] = useState({ of: '', wide: 0, w: 0, h: 0 });
  const isKnown = size.of === html && size.wide === w;
  // While its place becomes wider or narrower, the last picture stays.
  const isDark = useDocumentTheme() === 'dark';
  const src = useMemo(() => (size.of === html && size.w > 0 ? pictureOfPage(html, { ...size, window: WINDOW, isDark }) : ''), [html, size, isDark]);
  return (
    <Stack gap={2}>
      <div ref={box} className={className} data-feed-page="">
        {src === '' ? <Skeleton variant="detail" rows={6} /> : <img className={s.pagePicture} src={src} alt={t('made.frame', { title })} />}
        {w > 0 && !isKnown && <MeasureFrame key={`${w} ${html}`} html={html} page={{ w, h: WINDOW }} onSaid={(found) => setSize({ of: html, wide: w, ...(found?.size ?? { w, h: w * HIGH }) })} />}
      </div>
      {web.length > 0 && (
        <Disclosure title={to('web')} aside={String(web.length)}>
          <Stack gap={2} align="start">{web.map((url) => <ExtLink key={url} url={url} look="nav" />)}</Stack>
        </Disclosure>
      )}
    </Stack>
  );
}

// ── the frame that looks a sheet over ─────────────────────────────────────────────

/** Asked and not answered for so long: not measured. */
const NO_ANSWER_MS = 2500;
/** A small box of our own, by which the script sees that the sheet is laid out and that its styles count (measure.js). */
const ourBox = (w: number): string => `<style>#our-box{position:absolute;left:0;top:0;width:${w}px;height:7px}</style>`;

/** The sheet as that frame gets it. Only the one script may run there: it lies beside the Hub's own files, and has a word only this
 *  frame knows. `words`: asks for the gap, and how large each of them stands in it, instead of the faults.
 *  `wide`: it is no sheet but a page, laid out so wide, and only its size is asked. */
export function measuredText(html: string, script: string, nonce: string, words?: readonly string[], wide?: number): string {
  const asks = wide !== undefined ? ` data-wide="${wide}"` : words ? ` data-words="${JSON.stringify(words).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"` : '';
  return behind(`${POLICY}; script-src 'nonce-${nonce}'`, `${ourBox(wide ?? PAPER.w)}<script nonce="${nonce}" src="${script}"${asks}></script>${html}`);
}

/** Looks one sheet over, out of sight, and says once what it found; null: nobody could say. For another sheet or other words it needs
 *  another `key`. The frame has an origin of its own and may do nothing but run that script. */
export function MeasureFrame({ html, words, page, onSaid }: { html: string; words?: readonly string[] | undefined; page?: Box; onSaid: (found: Measured | null) => void }) {
  const t = useStrings(strings);
  const [text] = useState(() => {
    const [sheet, here] = [toLookOver(html), hostEnv().pageAddress?.origin];
    return sheet === '' || !URL.canParse(measureScript, here) ? '' : measuredText(sheet, new URL(measureScript, here).href, newKey(), words, page?.w);
  });
  const frame = useRef<HTMLIFrameElement>(null);
  const said = useRef(onSaid);
  useEffect(() => { said.current = onSaid; });
  useEffect(() => {
    let isOver = false;
    const end = (found: Measured | null): void => {
      if (isOver) return;
      isOver = true;
      said.current(found);
    };
    // Only what comes from this very frame counts, and only as numbers and text.
    const hear = (e: MessageEvent): void => {
      if (e.source === null || e.source !== frame.current?.contentWindow) return;
      const found = measuredOf(e.data);
      if (found) noteBare(found.isBare);
      end(found);
    };
    window.addEventListener('message', hear);
    const timer = setTimeout(() => end(null), text === '' ? 0 : NO_ANSWER_MS);
    return () => {
      window.removeEventListener('message', hear);
      clearTimeout(timer);
      isOver = true;
    };
  }, [text]);
  return text === '' ? null : <iframe ref={frame} className={s.measure} data-feed-measure="" title={t('title')} tabIndex={-1} aria-hidden="true" sandbox="allow-scripts" referrerPolicy="no-referrer" allow="" srcDoc={text} style={{ inlineSize: page?.w ?? PAPER.w, blockSize: page?.h ?? PAPER.h }} />;
}
