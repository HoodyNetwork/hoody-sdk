// The programs of a computer in the middle of Home, working, one press away. They are the Board's own: the same addresses
// (useInlineProgramUrls), the same frame with its rights and its login door (Frame), the Boards themselves (BoardHere), so a
// program here is the one a Board tile and its whole page show, by computer and number.
//
//   - The list at the left is the choice. A program starts at the first press on it. The one used last stands there when Home opens:
//     a terminal, desktop or browser is calm until its own press (kit LiveView). At most KEPT stay while something else is shown.
//   - While it starts, its place says so. After the Board's 20 seconds it says that it takes long, with Try again.
import { Button, Drawing, Icon, LiveView, UnsavedIn, Wallpaper, artComputerStarting, cx, useStrings, type IconName } from '@kit';
import { portAddress, useOwnProject, type Target } from '@core';
import { Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { BoardHere, Frame, useBoardAddEntry, useInlineProgramUrls } from '../../board/links';
import { DesktopHere, boardSession } from '../../computers/links';
import { HOME_TOOLS, type HomeTool } from '../logic';
import s from './stage.module.css';
import strings from './strings.en.json';

/** The most programs kept open on Home at a time. Each is a whole page in a frame. */
export const KEPT = 6;
/** The Hub's name of each program, as in a Board tile. */
export const PROGRAM = { terminal: 'terminal', files: 'files', browser: 'browser', code: 'code' } as const;
const TOOL_ICON: Readonly<Record<HomeTool, IconName>> = { terminal: 'terminal', desktop: 'display', files: 'kit-files', browser: 'browser', code: 'kit-code', board: 'hoody-canvas' };
const noop = (): void => undefined;

export type Opened = { readonly tool: 'board' } | { readonly tool: Exclude<HomeTool, 'board'>; readonly name: string; readonly target: Target };
export const openedKey = (o: Opened): string => (o.tool === 'board' ? 'board' : `${o.target.container.id}/${o.tool}`);
/** The kept ones with this one; past KEPT the one opened first is let go. */
export const withOpened = (all: readonly Opened[], next: Opened): readonly Opened[] =>
  all.some((o) => openedKey(o) === openedKey(next)) ? all : [...all, next].slice(-KEPT);

type FrameState = 'loading' | 'loaded' | 'slow' | 'nowhere';
interface ShownProgram {
  target: Target;
  title: string;
  hidden: boolean;
  onState: (s: FrameState) => void;
}
/** A Board program by its number 1. The desktop is not one: its display is shown by the address that starts it (DesktopHere). */
function BoardProgram({ tool, target, title, hidden, onState }: ShownProgram & { tool: keyof typeof PROGRAM }) {
  const urls = useInlineProgramUrls(PROGRAM[tool], 1, target);
  const own = useOwnProject(target.project.id) === true;
  const nowhere = urls === null;
  useEffect(() => { if (nowhere) onState('nowhere'); }, [nowhere, onState]);
  // Keyed on the right to read the clipboard: a frame takes its rights when it loads.
  return urls && <Frame key={own ? 'own' : 'other'} src={urls.url} title={title} clipboardRead={own} inTabOrder={!hidden} onState={onState} register={noop} />;
}

type Tool = Exclude<HomeTool, 'board'>;
interface OneProgram { target: Target; name: string; tool: Tool; hidden: boolean; color?: string | null | undefined; /** Which press in the list asked for it, 0: none. */ pressed: number }

/** A live picture (terminal, desktop, browser) stands in the Hub's frame for those: calm until it is pressed, paused when nobody
 *  looks. Files and the editor are pages that can hold unsaved words: they start as before and are never taken away. */
function Program(p: OneProgram) {
  return (
    <div className={s.program} hidden={p.hidden} data-program={p.tool}>
      {p.tool === 'terminal' || p.tool === 'desktop' || p.tool === 'browser' ? <LiveProgram {...p} tool={p.tool} /> : <Working {...p} />}
    </div>
  );
}

function LiveProgram({ target, name, tool, hidden, color, pressed }: OneProgram & { tool: 'terminal' | 'desktop' | 'browser' }) {
  const t = useStrings(strings);
  const desktop = tool === 'desktop';
  const urls = useInlineProgramUrls(tool === 'browser' ? 'browser' : 'terminal', 1, target);
  const [board] = useBoardAddEntry()(target, { program: desktop ? 'display' : tool, session: boardSession(desktop ? 'screen' : tool) });
  const [opening, setOpening] = useState(true);
  return (
    <LiveView kind={tool} start={pressed ? 'self' : 'press'} presses={pressed} className={s.live} color={color} title={t('mid.of', { program: t(`tool.${tool}`), computer: name })}
      opening={opening} address={(desktop ? portAddress(target.project, target.container, 1, 'desktop') : urls?.shareUrl) || undefined} onBoard={board?.onAction}>
      {() => <Working target={target} name={name} tool={tool} hidden={hidden} onOpening={setOpening} />}
    </LiveView>
  );
}

function Working({ target, name, tool, hidden, onOpening }: Pick<OneProgram, 'target' | 'name' | 'tool' | 'hidden'> & { onOpening?: (is: boolean) => void }) {
  const t = useStrings(strings);
  const [state, setState] = useState<FrameState>('loading');
  const [round, setRound] = useState(0);
  const words = { program: t(`tool.${tool}`), computer: name };
  const shown: ShownProgram = { target, title: t('mid.of', words), hidden, onState: setState };
  useEffect(() => { onOpening?.(state !== 'loaded'); }, [onOpening, state]);
  return (
    <div className={s.working}>
      {tool === 'desktop'
        ? <Suspense fallback={null}><DesktopHere key={round} target={target} title={shown.title} inTabOrder={!hidden} onState={setState} /></Suspense>
        : <BoardProgram key={round} {...shown} tool={tool} />}
      {state !== 'loaded' && (
        <div className={s.starting} data-screen={tool === 'desktop' ? '' : undefined}>
          {tool === 'desktop' ? <Wallpaper bar tone="under" /> : <Drawing art={artComputerStarting} grain={2} />}
          <p role="status">{/* reason: stands over a frame that loads, which no kit state can cover */}{state === 'nowhere' ? t('gone.address', { name }) : t(state === 'slow' ? 'mid.slow' : 'mid.starting', words)}</p>
          {state === 'slow' && <Button variant="secondary" size="toolbar" icon="reload" onPress={() => { setState('loading'); setRound(round + 1); }}>{t('mid.again')}</Button>}
        </div>
      )}
    </div>
  );
}

/** The Boards in the middle, without their one-letter keys: "x" closes a tile on the Board's own page, and a letter pressed on
 *  Home must never change a Board. */
function Boards({ front }: { front: boolean }) {
  const t = useStrings(strings);
  // The Boards draw and listen for their own keys: only while they are in front, or while a page in a tile holds typed
  // words, which would go with it. They then stay as they are behind what is in front.
  const [words, setWords] = useState(0);
  const tell = useCallback(() => {
    setWords((n) => n + 1);
    return () => setWords((n) => n - 1);
  }, []);
  if (!front && words === 0) return null;
  return (
    <div className={cx(s.program, !front && s.behind)} inert={!front} data-program="board">
      <UnsavedIn value={tell}>
        <Suspense fallback={<div className={s.starting}><p role="status">{/* reason: the same line as over a frame, while the Board's own code loads */}{t('mid.boardStarting')}</p></div>}><BoardHere plainKeys={false} behind={!front} /></Suspense>
      </UnsavedIn>
    </div>
  );
}

/** Every program opened so far, the chosen one in front (`front` null: something else is). */
export function Programs({ opened, front, pressed, colorOf }: { opened: readonly Opened[]; front: string | null;
  /** The one the person pressed in the list just now, and which press that was: it starts by itself, also when it stood
   *  there calm or paused. What Home shows on its own waits for a press. */
  pressed: { key: string; nth: number } | null; colorOf: (id: string) => string | null | undefined }) {
  return (
    <>
      {opened.map((o) => {
        const key = openedKey(o);
        if (o.tool !== 'board') return <Program key={key} target={o.target} name={o.name} tool={o.tool} hidden={key !== front} pressed={key === pressed?.key ? pressed.nth : 0} color={colorOf(o.target.container.id)} />;
        return <Boards key={key} front={key === front} />;
      })}
    </>
  );
}

/** The list at the left: what the middle shows. `chosen` null: a website or a new one is there. */
export function ProgramList({ computer, off, chosen, tools, onPick, children }: { computer: string; off: boolean; chosen: HomeTool | null; tools: readonly HomeTool[]; onPick: (tool: HomeTool) => void; children?: ReactNode }) {
  const t = useStrings(strings);
  return (
    // Rows of one list, not buttons on a card: no plate round each (kit Button data-bare-words).
    <div className={s.dock} role="group" data-bare-words="" aria-label={t('tool.list', { computer })}>
      {HOME_TOOLS.filter((tool) => tools.includes(tool)).map((tool) => (
        <Button key={tool} variant="ghost" className={cx(s.tool, chosen === tool && s.toolOn)} aria-pressed={chosen === tool} isDisabled={off && tool !== 'board'} onPress={() => onPick(tool)}>
          <Icon name={TOOL_ICON[tool]} size="lg" />
          <span>{t(`tool.${tool}`)}</span>
        </Button>
      ))}
      {children}
    </div>
  );
}
