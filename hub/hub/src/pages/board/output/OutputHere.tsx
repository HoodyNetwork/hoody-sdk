// A program's own terminal, one press away on the page that waits for it: a row with an arrow, and under it the terminal itself.
// One part for every place that starts something on a computer (an app, a script, an install) and would else send the person
// to another page to read why it takes long.
//
//   - Nothing is asked and nothing is loaded while it is closed. Open, the computer's terminals are read once, then the Board's own
//     frame shows the terminal of that number. Closed again, the frame is gone, and its connection with it.
//   - The number must still be listed: opening a number nobody holds would start a new shell there, which is not the output.
//   - Open or closed is remembered on this browser for the signed-in person, one choice for all places.
//   - What stands above the row never moves: the terminal opens downwards.
import { boardSend, fixtureModeActive, localSetting, useLocalSetting, useOwnProject, type LocalSetting, type Target } from '@core';
import { Button, Icon, IconButton, LinkButton, cx, useStrings } from '@kit';
import { useCallback, useEffect, useId, useState } from 'react';
import { useInlineProgramUrls } from '../links';
import { Frame } from '../parts/Frame';
import { SESSIONS_PATH } from '../termSessions';
import { SampleOutput } from './SampleOutput';
import strings from './output.strings.en.json';
import s from './output.module.css';

const KEY = 'hub.v3.pane.output';
const NONE: LocalSetting = Object.freeze({ key: KEY, get: () => null, set: () => false, subscribe: () => () => undefined });
let setting: LocalSetting | undefined;
function kept(): LocalSetting {
  if (!setting) {
    try { setting = localSetting(KEY); } catch { setting = NONE; }
  }
  return setting;
}
const noop = (): void => undefined;

export interface OutputHereProps {
  target: Target;
  /** The number of the terminal the program runs in. */
  session: number;
  /** The program's name, for the frame's title. */
  name: string;
  /** The terminal's page of its own. */
  href: string;
  /** A few quiet words beside the row's name: why one would open it now. */
  hint?: string | undefined;
  /** 'foot': a bar along the lower edge of the program itself, always closed at first. */
  place?: 'page' | 'foot';
  /** A bar at the foot can be put away. */
  onDismiss?: (() => void) | undefined;
}

export function OutputHere({ target, session, name, href, hint, place = 'page', onDismiss }: OutputHereProps) {
  const t = useStrings(strings);
  const id = useId();
  const [choice, keep] = useLocalSetting(kept());
  // The press counts here at once, also where the browser keeps nothing.
  const [pressed, setPressed] = useState<boolean | null>(null);
  const foot = place === 'foot';
  const open = pressed ?? (!foot && choice === 'open');
  const toggle = () => {
    setPressed(!open);
    if (!foot) keep(open ? null : 'open');
  };
  return (
    <div className={cx(s.output, foot && s.foot)} data-output={open ? 'open' : 'closed'}>
      <div className={s.row}>
        <Button literal variant="ghost" className={s.press} data-bare-words="" aria-expanded={open} aria-controls={open ? id : undefined} onPress={toggle}>
          <span className={s.words}>
            <Icon name="chevron-right" size="sm" className={s.arrow} />
            <Icon name="terminal" size="sm" />
            <span>{t('row')}</span>
            {hint && <span className={s.hint}>{hint}</span>}
          </span>
        </Button>
        <LinkButton variant="ghost" size="sm" href={href} iconEnd="external">{t('whole')}</LinkButton>
        {onDismiss && <IconButton icon="x" size="sm" variant="ghost" label={t('dismiss')} onPress={onDismiss} />}
      </div>
      {open && <div id={id} className={s.panel}><Output target={target} session={session} name={name} /></div>}
    </div>
  );
}

type State = 'loading' | 'loaded' | 'slow' | 'failed' | 'ended';

function Output({ target, session, name }: { target: Target; session: number; name: string }) {
  const [round, setRound] = useState(0);
  const again = useCallback(() => setRound((n) => n + 1), []);
  if (__HUB_FIXTURES__ && fixtureModeActive()) return <SampleOutput />;
  return <Live key={round} target={target} session={session} name={name} onAgain={again} />;
}

function Live({ target, session, name, onAgain }: { target: Target; session: number; name: string; onAgain: () => void }) {
  const t = useStrings(strings);
  const urls = useInlineProgramUrls('terminal', session, target);
  const own = useOwnProject(target.project.id) === true;
  const [state, setState] = useState<State>('loading');
  const [there, setThere] = useState(false);
  const project = target.project.id;
  const computer = target.container.id;
  const server = target.container.server_name;
  useEffect(() => {
    const ac = new AbortController();
    boardSend({ kit: 'terminal', index: 1 }, 'GET', SESSIONS_PATH, { target: { project: { id: project }, container: { id: computer, ...(server ? { server_name: server } : {}) } }, signal: ac.signal }).then(
      (body) => {
        if (ac.signal.aborted) return;
        if (!Array.isArray(body)) setState('failed');
        else if (listed(body, session)) setThere(true);
        else setState('ended');
      },
      () => { if (!ac.signal.aborted) setState('failed'); },
    );
    return () => ac.abort();
  }, [project, computer, server, session]);
  const shown: State = urls ? state : 'failed';
  return (
    <>
      {there && urls && <Frame key={own ? 'own' : 'other'} src={urls.url} title={t('title', { name })} clipboardRead={own} inTabOrder onState={setState} register={noop} />}
      {shown !== 'loaded' && (
        <div className={s.said}>
          <p role="status" /* reason: stands in the place of a frame that loads or cannot */>{t(`say.${shown}`)}</p>
          {shown !== 'loading' && <Button size="sm" variant="secondary" icon="reload" onPress={onAgain}>{t('again')}</Button>}
        </div>
      )}
    </>
  );
}

const listed = (body: readonly unknown[], session: number): boolean => body.some((it) => {
  if (!it || typeof it !== 'object') return false;
  const r = it as { terminal_id?: unknown; id?: unknown };
  return String(r.terminal_id ?? r.id) === String(session);
});
