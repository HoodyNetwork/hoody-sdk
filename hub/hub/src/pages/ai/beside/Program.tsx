// A program of the chat's computer beside the talk: the Board's own frame, address and rights (as on Home). It starts at the first
// look at its tab and then stays as it is.
import { Suspense, useEffect, useState } from 'react';
import { fixtureModeActive, portAddress, useOwnProject, type Target } from '@core';
import { Button, Drawing, LiveView, Wallpaper, artComputerStarting, useStrings, type BesideNote } from '@kit';
import { Frame, useBoardAddEntry, useInlineProgramUrls } from '../../board/links';
import { DesktopHere, boardSession } from '../../computers/links';
import { NoteBeside } from '../../notes/links';
import { SampleDesktop, SamplePage, SampleTerminal } from './Sample';
import strings from '@kit/chat/side/side.strings.en.json';
import s from '@kit/chat/side/side.module.css';

type State = 'loading' | 'loaded' | 'slow' | 'nowhere';
const noop = (): void => undefined;

function BoardProgram({ program, n, target, title, hidden, onState }: { program: 'terminal' | 'browser'; n: number; target: Target; title: string; hidden: boolean; onState: (s: State) => void }) {
  const urls = useInlineProgramUrls(program, n, target, true);
  const own = useOwnProject(target.project.id) === true;
  const nowhere = urls === null;
  useEffect(() => { if (nowhere) onState('nowhere'); }, [nowhere, onState]);
  return urls && <Frame key={own ? 'own' : 'other'} src={urls.url} title={title} clipboardRead={own} inTabOrder={!hidden} onState={onState} register={noop} />;
}

interface ProgramProps { program: 'terminal' | 'browser' | 'desktop'; n?: number; target: Target; computer: string; hidden: boolean }

/** `n`: which of the computer's terminals or browsers. Its tab was opened to see it, so it starts by itself; behind another tab it
 *  pauses (kit LiveView), and what runs in it goes on. */
export function Program({ program, n = 1, target, computer, hidden }: ProgramProps) {
  const t = useStrings(strings);
  const desktop = program === 'desktop';
  const urls = useInlineProgramUrls(program === 'browser' ? 'browser' : 'terminal', n, target);
  const [board] = useBoardAddEntry()(target, { program: desktop ? 'display' : program, session: desktop ? boardSession('screen') : n });
  const [opening, setOpening] = useState(true);
  return (
    <div className={s.program} hidden={hidden}>
      <LiveView kind={program} start="self" className={s.live} title={t('program.title', { program: t(`tab.${program}`), computer })} opening={opening}
        address={(desktop ? portAddress(target.project, target.container, 1, 'desktop') : urls?.shareUrl) || undefined} onBoard={board?.onAction}>
        {() => <Shown program={program} n={n} target={target} computer={computer} hidden={hidden} onOpening={setOpening} />}
      </LiveView>
    </div>
  );
}

function Shown({ program, n = 1, target, computer, hidden, onOpening }: ProgramProps & { onOpening: (is: boolean) => void }) {
  const t = useStrings(strings);
  const [state, setState] = useState<State>('loading');
  const [round, setRound] = useState(0);
  const sample = __HUB_FIXTURES__ && fixtureModeActive();
  useEffect(() => { onOpening(state !== 'loaded' && !sample); }, [onOpening, state, sample]);
  if (sample) return <div className={s.shown}>{program === 'desktop' ? <SampleDesktop computer={computer} /> : program === 'terminal' ? <SampleTerminal computer={computer} folder={n === 1 ? '~' : '~/projects/relay-cli'} n={n} /> : <SamplePage />}</div>;
  const words = { program: t(`tab.${program}`), computer };
  const title = t('program.title', words);
  return (
    <div className={s.shown}>
      {program === 'desktop'
        ? <Suspense fallback={null}><DesktopHere key={round} target={target} title={title} inTabOrder={!hidden} onState={setState} /></Suspense>
        : <BoardProgram key={round} program={program} n={n} target={target} title={title} hidden={hidden} onState={setState} />}
      {state !== 'loaded' && (
        <div className={s.starting} data-screen={program === 'desktop' ? '' : undefined}>
          {program === 'desktop' ? <Wallpaper bar tone="under" /> : <Drawing art={artComputerStarting} grain={2} />}
          <p role="status" /* reason: stands over a frame that loads */>{t(state === 'nowhere' ? 'program.nowhere' : state === 'slow' ? 'program.slow' : 'program.starting', words)}</p>
          {state === 'slow' && <Button size="sm" variant="secondary" icon="reload" onPress={() => { setState('loading'); setRound(round + 1); }}>{t('again')}</Button>}
        </div>
      )}
    </div>
  );
}

/** A note the talk names, as its own Notes shows it. */
export function Note({ note, hidden }: { note: BesideNote; hidden: boolean }) {
  return (
    <div className={`${s.program} ${s.note}`} hidden={hidden}>
      <Suspense fallback={null}><NoteBeside computer={note.computer} notebook={note.notebook} id={note.id} name={note.name} /></Suspense>
    </div>
  );
}

/** A public address the agent named in this chat: a page, never a Hoody program (no clipboard, no keys to the Hub). */
export function Page({ url, hidden }: { url: string; hidden: boolean }) {
  const t = useStrings(strings);
  const [state, setState] = useState<State>('loading');
  if (__HUB_FIXTURES__ && fixtureModeActive()) return <div className={s.program} hidden={hidden}><SamplePage /></div>;
  return (
    <div className={s.program} hidden={hidden}>
      <Frame src={url} title={t('preview.title', { url })} foreign page inTabOrder={!hidden} onState={setState} register={noop} />
      {state !== 'loaded' && <div className={s.starting}><Drawing art={artComputerStarting} grain={2} /><p role="status" /* reason: stands over a frame that loads */>{t(state === 'slow' ? 'preview.slow' : 'preview.starting')}</p></div>}
    </div>
  );
}
