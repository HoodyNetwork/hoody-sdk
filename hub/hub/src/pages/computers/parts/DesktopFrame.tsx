// The Desktop tab's window and the desktop's frame inside it (Desktop.tsx composes them).
//
// The window shares one wrapping toolbar across the picker, status and actions.
//
// DesktopFrame: until the frame's load event a skeleton covers it (a cross-origin frame cannot be read, so "loaded"
// means only that something loaded); with no load event in 20 s it says so and offers the new tab. A frame holding focus
// keeps the keys (Hub shortcuts and Esc included), so a Leave desktop button sits right after it. The frame tells its
// window how it is (opening, open, slow), which the head shows as the state.
//
// Their own file so a terminal, which cannot draw a frame or this window, can put a hand-off and a plain row of the
// same controls in their place (DesktopFrame.term.tsx).
import { noteComputerOpened } from '@core';
import { Button, IconMark, InfoTip, LinkButton, OutcomeBanner, Row, Select, Skeleton, StatusPill, useStrings, type SelectProps, type Tone } from '@kit';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { DESKTOP_FRAME_SANDBOX, DESKTOP_SLOW_MS } from '../desktop';
import strings from '../strings.en.json';
import d from './Desktop.module.css';

type FrameState = 'loading' | 'loaded' | 'slow';
/** How the frame inside a window tells it how it is. Outside a window nobody listens. */
const FrameReport = createContext<(s: FrameState) => void>(() => undefined);

export interface DesktopWindowProps {
  /** The desktop's name ("Desktop 2"): the title when there is no switcher. */
  name: string;
  /** What the tab is for, in one sentence. */
  lead: string;
  /** How the desktop is, as a word and its tone; 'frame' when a frame is shown, which says it itself. */
  state: { word: string; tone: Tone } | 'frame';
  /** The desktop picker (DesktopPick), in the title's place: only when the computer lists several. */
  switcher?: ReactNode;
  /** The environment picker (DesktopPick). */
  env?: ReactNode;
  /** The one way out, in the head: Open in a new tab. */
  open?: ReactNode;
  reload?: ReactNode;
  board?: ReactNode;
  more?: ReactNode;
  /** Bands about what could not be read, between the tools and the body. */
  notes?: ReactNode;
  /** The body holds the frame: it fills the window edge to edge. */
  fill?: boolean;
  children: ReactNode;
}

/** Group desktop status and controls above the screen. */
export function DesktopWindow({ name, lead, state, switcher, env, open, reload, board, more, notes, fill = false, children }: DesktopWindowProps) {
  const t = useStrings(strings);
  const [frame, setFrame] = useState<FrameState>('loading');
  const shown = state === 'frame' ? { word: t(frame === 'loaded' ? 'desktop.state.open' : frame === 'slow' ? 'desktop.state.slow' : 'desktop.state.opening'), tone: (frame === 'loaded' ? 'ok' : frame === 'slow' ? 'warn' : 'neutral') as Tone } : state;
  const tools = env || reload || board || more || open;
  return (
    <div className={d.window}>
      {/* One bar: which desktop and how it is on one side (the sentence of what this is behind the ?), every tool and
          the way out on the other. It wraps to two lines only when the window is too narrow for one. */}
      <div className={d.head}>
        <IconMark icon="display" size="md" tone={shown.tone === 'ok' ? 'ok' : shown.tone === 'warn' ? 'warn' : 'neutral'} />
        <div className={d.ident}>
          {switcher ?? <span className={d.title}>{name}</span>}
          <StatusPill className={d.state} tone={shown.tone} dot plain live={state === 'frame' && frame === 'loaded'}>
            {shown.word}
          </StatusPill>
          <InfoTip text={lead} subject="" />
        </div>
        {tools ? (
          <div className={d.headTools}>
            {env}
            {reload || board || more ? <Row gap={1}>{reload}{board}{more}</Row> : null}
            {open}
          </div>
        ) : null}
      </div>
      {notes ? <div className={d.notes}>{notes}</div> : null}
      <div className={d.body} data-fill={fill ? '' : undefined}>
        <FrameReport.Provider value={setFrame}>{children}</FrameReport.Provider>
      </div>
    </div>
  );
}

/** What stands in the screen's place when no frame is shown and the words are short (stopped, stopping): centred. */
export function DesktopStage({ children }: { children: ReactNode }) {
  return <div className={d.stage}>{children}</div>;
}

/** The environment has a visible label. The desktop switcher names itself. */
export function DesktopPick({ label, bare = false, ...rest }: Pick<SelectProps<string>, 'value' | 'placeholder' | 'isDisabled' | 'onChange' | 'options'> & { label: string; bare?: boolean }) {
  const field = <Select<string> aria-label={label} size="toolbar" {...rest} />;
  if (bare) return field;
  return (
    <span className={d.field}>
      <span className={d.fieldLabel} aria-hidden="true">
        {label}
      </span>
      {field}
    </span>
  );
}

/** Report frame readiness and provide a focus target outside the desktop. */
export function DesktopFrame({ url, allow, title }: { url: string; allow: string; title: string }) {
  const t = useStrings(strings);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const leave = useRef<HTMLDivElement | null>(null);
  const report = useContext(FrameReport);
  useEffect(() => {
    if (loaded) return;
    const id = setTimeout(() => setSlow(true), DESKTOP_SLOW_MS);
    return () => clearTimeout(id);
  }, [loaded]);
  useEffect(() => {
    report(loaded ? 'loaded' : slow ? 'slow' : 'loading');
  }, [report, loaded, slow]);
  return (
    <>
      {slow && !loaded ? (
        <div className={d.slow}>
          <OutcomeBanner
            // noDetails: nothing failed that the Hub can read; a cross-origin frame gives no error, only no load event
            kind="stale"
            title={t('desktop.slow')}
            body={
              <span className={d.row}>
                {t('desktop.slow.body')}
                <LinkButton size="sm" href={url} iconEnd="external">
                  {t('desktop.open')}
                </LinkButton>
              </span>
            }
          />
        </div>
      ) : null}
      <div className={d.screen} data-desktop={loaded ? 'loaded' : 'loading'}>
        {loaded ? null : <Skeleton variant="detail" immediate className={d.cover} />}
        <iframe
          className={d.frame}
          src={url}
          title={title}
          sandbox={DESKTOP_FRAME_SANDBOX}
          allow={allow}
          referrerPolicy="no-referrer"
          onLoad={() => { setLoaded(true); noteComputerOpened(url); }}
        />
      </div>
      <div ref={leave} tabIndex={-1} className={d.foot}>
        <Button size="sm" variant="ghost" onPress={() => leave.current?.focus()}>
          {t('desktop.leave')}
        </Button>
        <span className={d.keys}>{t('desktop.keys')}</span>
      </div>
    </>
  );
}
