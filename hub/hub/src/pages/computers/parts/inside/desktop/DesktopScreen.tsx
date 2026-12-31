// The place Desktop of an opened computer, in the browser: one calm bar, and the desktop as large as the page allows.
// Desktop.tsx composes it (which desktop, a new one, its environment, stopping it).
//
// DesktopFrame: until the frame's load event the screen is dark and says that it opens (a cross-origin frame cannot be read, so
// "loaded" means only that something loaded); with no load event in 20 s it says so and offers the new tab. A frame holding
// focus keeps the keys (Hub shortcuts and Esc included), so Leave desktop is the first tool of its bar (kit LiveView).
import { noteComputerOpened } from '@core';
import { InfoTip, LinkButton, LiveView, type LiveViewProps, OutcomeBanner, ProgramDoor, StatusPill, WaitingScreen, Wallpaper, useStrings, type PickerAdd, type SelectProps, type Tone } from '@kit';
import { PlainPick } from '@kit/pick';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { DESKTOP_FRAME_SANDBOX, DESKTOP_SLOW_MS } from '../../../desktop';
import strings from '../../../strings.en.json';
import d from './desktop.module.css';
import { SampleDesktop } from './Sample';

type FrameState = 'loading' | 'loaded' | 'slow' | 'asks';
const FRAME_WORD = { loading: 'desktop.state.opening', loaded: 'desktop.state.open', slow: 'desktop.state.slow', asks: 'desktop.state.asks' } as const satisfies Record<FrameState, string>;
/** How the frame inside a window tells it how it is. Outside a window nobody listens. */
const FrameReport = createContext<(s: FrameState) => void>(() => undefined);

export interface DesktopWindowProps {
  /** The desktop's name ("Desktop 2"): stands where there is no switcher. */
  name: string;
  /** What the place is for, in one sentence: behind the "?", while no desktop is shown. */
  lead: string;
  /** How the desktop is, as a word and its tone; 'frame' when a frame is shown, which says it itself. */
  state: { word: string; tone: Tone } | 'frame';
  /** The desktop picker (DesktopPick), in the name's place: only when the computer lists several. */
  switcher?: ReactNode;
  /** The environment picker (EnvPick), right beside the desktop's name. */
  env?: ReactNode;
  /** The way out: Open in a new tab. */
  open?: ReactNode;
  reload?: ReactNode;
  board?: ReactNode;
  more?: ReactNode;
  /** Bands about what could not be read, between the bar and the screen. */
  notes?: ReactNode;
  /** The bands say only that the computer asks for a login. The frame's place says that itself, with Sign in, so they stand
   *  only over a desktop that opened, or takes long to. */
  frameSays?: boolean;
  /** The body holds the frame: it fills the window edge to edge. */
  fill?: boolean;
  children: ReactNode;
}

export function DesktopWindow({ name, lead, state, switcher, env, open, reload, board, more, notes, frameSays = false, fill = false, children }: DesktopWindowProps) {
  const t = useStrings(strings);
  const [frame, setFrame] = useState<FrameState>('loading');
  const shown = state === 'frame' ? { word: t(FRAME_WORD[frame]), tone: (frame === 'loaded' ? 'ok' : frame === 'slow' ? 'warn' : 'neutral') as Tone } : state;
  return (
    <div className={d.window}>
      <div className={d.bar}>
        <div className={d.ident}>
          {switcher ?? <strong className={d.name}>{name}</strong>}
          {env}
          {/* A desktop that is shown says how it is in its own bar, once it stands. The state and its sign break together. */}
          <span className={d.icons}>
            {state === 'frame' && frame === 'loaded' ? null : <StatusPill tone={shown.tone} dot plain>{shown.word}</StatusPill>}
            {/* Shown live, it says only where the keys go: both texts and a long computer name are more than a tip takes. */}
            <InfoTip text={fill ? t('desktop.keys') : lead} subject="" />
          </span>
        </div>
        <div className={d.tools}>
          {/* The same tools stand at the foot of a desktop that is shown (LiveView). */}
          {!fill && (reload || board || more) ? <span className={d.icons}>{reload}{board}{more}</span> : null}
          {fill ? null : open}
        </div>
      </div>
      {notes && !(frameSays && state === 'frame' && (frame === 'loading' || frame === 'asks')) ? <div className={d.notes}>{notes}</div> : null}
      <div className={d.body} data-fill={fill ? '' : undefined}>
        <FrameReport.Provider value={setFrame}>{children}</FrameReport.Provider>
      </div>
    </div>
  );
}

/** What stands in the screen's place when no frame is shown and the words are short (stopped, stopping): centred. */
export function DesktopStage({ children }: { children: ReactNode }) {
  return <WaitingScreen className={d.stage}>{children}</WaitingScreen>;
}

/** The environment has a visible label. The desktop switcher names itself; `add` is its last row, "New desktop". */
export function DesktopPick({ label, bare = false, placeholder, add, ...rest }: Pick<SelectProps<string>, 'value' | 'placeholder' | 'isDisabled' | 'onChange' | 'options'> & { label: string; bare?: boolean; add?: PickerAdd | undefined }) {
  const field = <PlainPick<string> label={label} size="toolbar" {...(placeholder ? { placeholder } : {})} {...(add ? { add } : {})} {...rest} />;
  if (bare) return field;
  return (
    <span className={d.field}>
      <span className={d.fieldLabel} aria-hidden="true">{label}</span>
      {field}
    </span>
  );
}

export interface DesktopFrameProps {
  url: string;
  allow: string;
  title: string;
  /** What goes on until it stands, for a desktop that was made just now. */
  says?: string | undefined;
  /** What its bar offers beside pause, full size and the new tab, and its colour. `address`: what the new tab opens, where that is not
   *  the frame's own (another environment runs by now). */
  view?: Pick<LiveViewProps, 'address' | 'color' | 'last' | 'onBoard' | 'boardOff' | 'onPicture' | 'onPause' | 'more' | 'moreLabel'>;
}

/** The desktop in the Hub's frame for live views. This place is opened to see it, so it starts by itself. */
export function DesktopFrame({ view, ...frame }: DesktopFrameProps) {
  const t = useStrings(strings);
  const [state, setState] = useState<FrameState>('loading');
  const leave = useRef<HTMLDivElement | null>(null);
  const report = useContext(FrameReport);
  const tell = useCallback((s: FrameState) => { setState(s); report(s); }, [report]);
  return (
    <div ref={leave} tabIndex={-1} className={d.out}>
      <LiveView {...view} kind="desktop" start="self" className={d.live} title={frame.title} address={view?.address ?? frame.url} opening={state !== 'loaded'}
        onPause={state === 'loaded' ? view?.onPause : undefined} leave={t('desktop.leave')} onLeave={() => leave.current?.focus()}>
        {() => <Shown {...frame} report={tell} />}
      </LiveView>
    </div>
  );
}

/** The frame itself, and how it is until it stands. */
function Shown({ url, allow, title, says, report }: Omit<DesktopFrameProps, 'view'> & { report: (s: FrameState) => void }) {
  const t = useStrings(strings);
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  /** The computer asks for a login the Hub does not have: Sign in stands in the frame's place (kit ProgramDoor). */
  const [asks, setAsks] = useState(false);
  useEffect(() => {
    if (loaded || asks) return;
    const id = setTimeout(() => setSlow(true), DESKTOP_SLOW_MS);
    return () => clearTimeout(id);
  }, [loaded, asks]);
  useEffect(() => {
    report(loaded ? 'loaded' : asks ? 'asks' : slow ? 'slow' : 'loading');
  }, [report, loaded, asks, slow]);
  // Paused, the bar says how it is: nothing is opening any more.
  useEffect(() => () => report('loaded'), [report]);
  return (
    <div className={d.shown}>
      {slow && !loaded ? (
        <div className={d.slow}>
          <OutcomeBanner
            // noDetails: nothing failed that the Hub can read; a cross-origin frame gives no error, only no load event
            kind="stale"
            title={t('desktop.slow')}
            body={
              <span className={d.row}>
                {t('desktop.slow.body')}
                <LinkButton size="sm" href={url} iconEnd="external">{t('desktop.open')}</LinkButton>
              </span>
            }
          />
        </div>
      ) : null}
      <div className={d.screen} data-desktop={loaded ? 'loaded' : asks ? 'asks' : 'loading'}>
        {/* The bar says "Opening…" in words: the dark screen shows only that something moves. */}
        {loaded || asks ? null : <span className={d.cover}><Wallpaper bar tone="under" />{says ? <span className={d.says} role="status">{says}</span> : null}<span className={d.dots} aria-hidden="true"><i /><i /><i /></span></span>}
        <ProgramDoor href={url} onAsks={setAsks}>
          <iframe
            className={d.frame}
            src={url}
            title={title}
            sandbox={DESKTOP_FRAME_SANDBOX}
            allow={allow}
            referrerPolicy="no-referrer"
            onLoad={() => { setLoaded(true); noteComputerOpened(url); }}
          />
        </ProgramDoor>
        {__HUB_FIXTURES__ && loaded ? <SampleDesktop url={url} /> : null}
      </div>
    </div>
  );
}
