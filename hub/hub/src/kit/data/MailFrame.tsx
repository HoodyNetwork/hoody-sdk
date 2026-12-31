// MailFrame: an email's formatted view, drawn by the Hoody API on its own origin and shown in a locked frame.
//
// - The frame is `<iframe sandbox="allow-popups allow-popups-to-escape-sandbox" referrerPolicy="no-referrer" allow="">`:
//   no scripts, no same-origin, no forms, no top navigation, no device features; a link the email holds opens in a new
//   tab, outside the sandbox. the string is pinned by MailFrame.test.tsx. Never loosen it and never
//   share it with another frame (a note's frame allows scripts).
// - Each link is good for one load. `mint` asks for a new one: once per mount (a remount, React's double mount in
//   development, or a reopen mints again; a link is never reused), once per Try again, and once per "Open in a new
//   tab" press (the frame's own link was used by its load). The fresh link is opened only by a press made once it is
//   ready ("Open it"): by the time a link comes back the first press may no longer allow a new tab, and a tab the
//   browser blocked can look opened, so the tab is never opened late on its own.
// - States: loading (a status line over the white paper), slow (after SLOW_MS still loading: the line says so and
//   offers Try again), failed (the link could not be made: ErrorState with the error's words and Try again), loaded.
// - The framed view (making the link, loading, loaded) takes the free height of the DetailPage it is in
//   (`data-detail-fill`: the body grows down to the footer and gives the frame what the other parts leave), at least
//   MIN_BLOCK, and the email scrolls inside the frame, on the paper token (`--hx-paper`, white in both themes, as the
//   sender drew it for). A failed link, the text part and a text-only email keep their own height. With `fit` (an
//   email in a conversation) the frame takes no free height: it is as tall as its text suggests, capped, with Show more.
// - The one-file Hub cannot frame the API's page (its frame sources are the computers' only), so there it shows the
//   text part (links made clickable) and "Open formatted view in a new tab"; it mints nothing until that press.
// - The terminal draws the text part and a hand-off (MailFrame.term.tsx).
import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { alive, capture, isStandalone } from '@core';
import { Button } from '../controls/Button';
import { ExtLink, webAddress } from '../controls/Link';
import { ErrorState, Spinner } from '../states/States';
import { StatusLine } from '../states/StatusLine';
import { openOutside } from '../states/openOutside';
import { showErrorToast } from '../states/Toast';
import { useStrings } from '../strings';
import { fitHeight } from './MailFrame.pure';
import strings from './MailFrame.strings.en.json';
import s from './MailFrame.module.css';

export { fitHeight } from './MailFrame.pure';

/** The frame's sandbox: popups (and their escape, so a link opens as a normal tab) and nothing else. */
const MAIL_FRAME_SANDBOX = 'allow-popups allow-popups-to-escape-sandbox';
/** How long a load may take before the line says it is slow and offers Try again. */
const MAIL_FRAME_SLOW_MS = 4000;

export interface MailFrameProps {
  /** Makes a new single-load link to the email's formatted view (an https address on the Hoody API). Called once per
   *  mount, per Try again and per "Open in a new tab"; a rejection is shown with its error words. */
  mint: () => Promise<string>;
  /** The frame's name for assistive tech (the email's subject, or "Email from …"). */
  title: string;
  /** The email's plain text part: shown in the one-file Hub and the terminal, where the frame cannot be. */
  text?: string;
  /** The kit opens the new tab itself (with a fresh link); a caller has nothing to pass. */
  onOpenTab?: never;
  /** The email has no formatted part: its text is shown as written, with no frame, no link made and no hand-off. */
  plain?: boolean;
  /** The frame's phase as it changes (what `data-mail-frame` says): making the link, loading it, loaded, or the first
   *  link failed (its error is drawn in the frame; a failed new-tab link is a toast and never reported here). Only the
   *  framed view reports: the plain and text views have no phase. */
  onPhase?: (phase: MailFramePhase) => void;
  /**
   * Sized to the email rather than to the page (a conversation of several emails): the frame takes no free height
   * (`data-detail-fill` is left out), and its height is guessed from `text` and the frame's width (the frame's own
   * document is another origin and is never read), between FIT_MIN and a cap, with Show more / Show less (or Expand view
   * for a short guess) under it. `remote`: the email has pictures (at least FIT_PICTURES tall). `clipped`: the formatted
   * part was shortened (the cap at once).
   */
  fit?: { readonly remote?: boolean; readonly clipped?: boolean };
}

/** The framed view's phase (MailFrame `onPhase`). */
export type MailFramePhase = 'minting' | 'loading' | 'loaded' | 'failed';

type Phase = { kind: 'minting' } | { kind: 'loading'; url: string } | { kind: 'loaded'; url: string } | { kind: 'failed'; error: unknown };

/** Lay out the folder, message list and reading panes. */
export function MailFrame({ mint, title, text, plain, onPhase, fit }: MailFrameProps): ReactElement {
  const standalone = isStandalone();
  if (plain) return <PlainPart text={text} />;
  return standalone ? <TextPart mint={mint} text={text} /> : <Framed mint={mint} title={title} onPhase={onPhase} fit={fit} text={text} />;
}

/** MailFrame `fit`: the frame's height bounds in px, for a frame at least FIT_NARROW wide and for a narrower one (the
 *  floors FIT_MIN and FIT_PICTURES and the guess itself, fitHeight, are in MailFrame.pure.ts). */
const FIT_NARROW = 480;
const FIT_CAP = { wide: 384, narrow: 320 } as const;
const FIT_MORE = { wide: 640, narrow: 520 } as const;

/** The width of `ref`'s box, followed as it changes (0 until measured; never measured when `on` is false). */
function useBoxWidth(ref: { current: HTMLElement | null }, on: boolean): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    setWidth(el.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width;
      if (w !== undefined) setWidth(w);
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, [ref, on]);
  return width;
}

/** "Open in a new tab": a fresh link each press; once it is ready, "Open it" opens it outside under that press. A
 *  refusal or a blocked tab says so. */
function useOpenTab(mint: () => Promise<string>) {
  const t = useStrings(strings);
  const live = useRef(true);
  const [opening, setOpening] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [ready, setReady] = useState<string | null>(null);
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  const open = () => {
    if (opening) return;
    setOpening(true);
    setBlocked(false);
    setReady(null);
    const from = capture();
    mint().then(
      (url) => {
        if (live.current) { setOpening(false); setReady(url); }
      },
      (error: unknown) => {
        if (live.current) setOpening(false);
        // After a switch of realm the email is gone from the page, and a link that did come would not be shown either (`live`). A read
        // under way is refused because of the switch itself, so nothing went wrong and nothing is said.
        if (!alive(from)) return;
        showErrorToast(t('openFailed'), error, { retry: { from, label: t('tryAgain'), onAction: open }, change: false });
      },
    );
  };
  // The link is good for one load: pressed once, it is gone.
  const openReady = () => {
    if (ready === null) return;
    const opened = openOutside(ready);
    setReady(null);
    setBlocked(!opened);
  };
  return { open, opening, blocked, ready: ready !== null, openReady };
}

/** The new-tab control: the press that makes a link, then the press that opens it. `quiet`: a secondary "Open it" too
 *  (a conversation, whose one accent is its Reply). */
function OpenTabButton({ tab, labelKey, quiet = false }: { tab: ReturnType<typeof useOpenTab>; labelKey: 'openTab' | 'openFormatted'; quiet?: boolean }): ReactElement {
  const t = useStrings(strings);
  return tab.ready
    ? <Button variant={quiet ? 'secondary' : 'primary'} size="sm" icon="external" onPress={tab.openReady}>{t('openNow')}</Button>
    : <Button variant="secondary" size="sm" icon="external" busy={tab.opening} onPress={tab.open}>{t(labelKey)}</Button>;
}

function Framed({ mint, title, onPhase, fit, text }: { mint: () => Promise<string>; title: string; onPhase?: (phase: MailFramePhase) => void; fit?: MailFrameProps['fit']; text?: string | undefined }): ReactElement {
  const t = useStrings(strings);
  const rootRef = useRef<HTMLDivElement>(null);
  const width = useBoxWidth(rootRef, fit !== undefined);
  const [more, setMore] = useState(false);
  // The frame's own width: the root's less the paper's mat and edge (about 18 px); 640 until measured.
  const frameWidth = width > 0 ? width - 18 : 640;
  const size = frameWidth < FIT_NARROW ? 'narrow' : 'wide';
  const guess = fit ? fitHeight(text, frameWidth, FIT_CAP[size], fit) : 0;
  const capped = fit !== undefined && guess >= FIT_CAP[size];
  const fitStyle = fit ? ({ '--mail-fit-h': `${more ? FIT_MORE[size] : guess}px` } as CSSProperties) : undefined;
  const mintRef = useRef(mint);
  mintRef.current = mint;
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: 'minting' });
  // The caller hears each phase once, after it is drawn (the latest callback, so an inline one never re-reports).
  const phaseRef = useRef(onPhase);
  phaseRef.current = onPhase;
  useEffect(() => {
    phaseRef.current?.(phase.kind);
  }, [phase.kind]);
  const [slow, setSlow] = useState(false);
  const tab = useOpenTab(mint);

  // One link per mount and per attempt; an answer for an attempt left behind (unmounted, retried) is dropped.
  useEffect(() => {
    let current = true;
    setPhase({ kind: 'minting' });
    setSlow(false);
    const timer = setTimeout(() => { if (current) setSlow(true); }, MAIL_FRAME_SLOW_MS);
    mintRef.current().then(
      (url) => { if (current) setPhase({ kind: 'loading', url }); },
      (error: unknown) => { if (current) { clearTimeout(timer); setPhase({ kind: 'failed', error }); } },
    );
    return () => { current = false; clearTimeout(timer); };
  }, [attempt]);

  const retry = () => setAttempt((n) => n + 1);

  if (phase.kind === 'failed') {
    return (
      <div ref={rootRef} className={s.root} data-mail-frame="failed">
        <ErrorState size="sm" title={t('failed')} error={phase.error} onRetry={retry} />
      </div>
    );
  }

  const waiting = phase.kind !== 'loaded';
  const url = phase.kind === 'minting' ? null : phase.url;
  // Only the load decides where the bar is: above the paper while the email loads (its status and Try again), under it,
  // as the sheet's own action, once it is loaded, and there it stays through opening, ready and blocked. One bar in one
  // place, so the pressed "Open in a new tab" is the same button that becomes "Open it" (focus stays), the status line
  // stays mounted (its change is announced) and the paper does not move.
  const quiet = !waiting;
  // Fit: the height toggle leads the bar under the frame (Show more for a capped guess, Expand view for a short one).
  const toggle = fit && quiet ? (
    <Button variant="ghost" size="sm" icon={more ? 'chevron-up' : 'chevron-down'} aria-expanded={more} onPress={() => setMore((v) => !v)}>
      {t(more ? 'showLess' : capped ? 'showMore' : 'expandView')}
    </Button>
  ) : null;
  const bar = (
    <div className={quiet ? s.barAfter : s.bar}>
      <div className={s.status}>
        {toggle}
        <StatusLine>{waiting ? <span className={s.line}><Spinner />{slow ? t('slow') : t('loading')}</span> : tab.ready ? t('openReady') : tab.blocked ? t('blocked') : null}</StatusLine>
        {waiting && slow && <Button variant="ghost" size="sm" icon="reload" onPress={retry}>{t('tryAgain')}</Button>}
      </div>
      <OpenTabButton tab={tab} labelKey="openTab" quiet={fit !== undefined} />
    </div>
  );
  return (
    <div ref={rootRef} className={fit ? `${s.root} ${s.fit}` : s.root} style={fitStyle} data-mail-frame={phase.kind} {...(fit ? {} : { 'data-detail-fill': '' })}>
      {!quiet && bar}
      <div className={waiting ? `${s.paper} ${s.paperWaiting}` : s.paper} aria-busy={waiting || undefined}>
        {url !== null && (
          <iframe
            key={url}
            className={s.frame}
            src={url}
            title={title}
            sandbox={MAIL_FRAME_SANDBOX}
            referrerPolicy="no-referrer"
            allow=""
            onLoad={() => setPhase((p) => (p.kind === 'loading' && p.url === url ? { kind: 'loaded', url } : p))}
          />
        )}
      </div>
      {quiet && bar}
    </div>
  );
}

/** A web address in an email's text: http or https up to the first space, quote or square/curly bracket. Round
 *  brackets stay in the link while they pair up (…/wiki/Foo_(bar)); closing punctuation and an unpaired closing
 *  bracket at the end stay text. An address longer than 2048 characters stays text whole: a link to only its start
 *  would go somewhere other than the text says. */
const MAIL_URL = /\bhttps?:\/\/[^\s<>"'\[\]{}]{1,2048}/gi;
const URL_CHAR = /[^\s<>"'\[\]{}]/;
const TRAILING = new Set(['.', ',', ';', ':', '!', '?']);

/** One pass from the end, so a sender's long run of brackets or dots costs no more than its length. */
function trimUrl(raw: string): string {
  let open = 0;
  let close = 0;
  for (let i = 0; i < raw.length; i++) {
    const c = raw.charCodeAt(i);
    if (c === 40) open++;
    else if (c === 41) close++;
  }
  let end = raw.length;
  for (;;) {
    while (end > 0 && TRAILING.has(raw[end - 1]!)) end--;
    if (end > 0 && raw[end - 1] === ')' && open < close) {
      close--;
      end--;
    } else return raw.slice(0, end);
  }
}

/** An email's text as written, with only its http(s) addresses as links. Nothing else in it is read: an id, a host or
 *  a name in the email's words stays the email's own text, never a Hub link and never masked as a whole. */
function mailText(body: string): ReactNode {
  const out: ReactNode[] = [];
  let at = 0;
  // The end of an address too long to link: nothing inside it becomes a link either.
  let longEnd = 0;
  for (const m of body.matchAll(MAIL_URL)) {
    const start = m.index ?? 0;
    if (start < longEnd) continue;
    let stop = start + m[0].length;
    if (stop < body.length && URL_CHAR.test(body[stop]!)) {
      while (stop < body.length && URL_CHAR.test(body[stop]!)) stop++;
      longEnd = stop;
      continue;
    }
    const url = trimUrl(m[0]);
    if (!webAddress(url)) continue;
    if (start > at) out.push(body.slice(at, start));
    // A link the email's text masks still shows where it goes: its host before the bullets.
    out.push(<ExtLink key={start} url={url} inText showHost />);
    at = start + url.length;
  }
  if (out.length === 0) return body;
  if (at < body.length) out.push(body.slice(at));
  return out.map((n, i) => <Fragment key={i}>{n}</Fragment>);
}

/** An email with only a text part: its words as written, wrapped. */
function PlainPart({ text }: { text?: string | undefined }): ReactElement {
  const t = useStrings(strings);
  const body = text?.trim() ? text : null;
  return (
    <div className={s.root} data-mail-frame="plain">
      {body !== null ? <div className={s.text} dir="auto">{mailText(body)}</div> : <p className={s.none}>{t('noText')}</p>}
    </div>
  );
}

function TextPart({ mint, text }: { mint: () => Promise<string>; text?: string | undefined }): ReactElement {
  const t = useStrings(strings);
  const tab = useOpenTab(mint);
  const body = text?.trim() ? text : null;
  return (
    <div className={s.root} data-mail-frame="text">
      <div className={s.bar}>
        <div className={s.status}>
          <StatusLine>{tab.ready ? t('openReady') : tab.blocked ? t('blocked') : t('fileNote')}</StatusLine>
        </div>
        <OpenTabButton tab={tab} labelKey="openFormatted" />
      </div>
      {body !== null ? <div className={s.text} dir="auto">{mailText(body)}</div> : <p className={s.none}>{t('noText')}</p>}
    </div>
  );
}
