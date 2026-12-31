// Shared arrival hero card for Onboarding and Home: milestones, status stat, wait details, and scene artwork.
// The server milestone never measures time in a queue.
import { Fragment, type ReactNode } from 'react';
import {
  Drawing, Icon, RowNote, Stack, StatusPill, Widget, WidgetStat, artComputerOff, artComputerReady, artComputerStarting, artKey, artMailbox,
  artSchedule, artServerCheck, artServerWait, useStrings, type IconName,
} from '@kit';
import { Area } from '@kit/look';
import { hostEnv } from '@core';
import { FirstPicture, firstPicture } from './FirstPicture';
import { shownSteps, stoppedStep, type Stage, type Step } from './logic';
import strings from './strings.en.json';
import s from './arrival.module.css';

/** What each scene draws, never a time or a place in line. `list`, `busy` and `computer` (a server is reserved): the server. */
const ART = {
  list: artServerWait,
  busy: artServerWait,
  invite: artMailbox,
  mail: artMailbox,
  clock: artSchedule,
  check: artServerCheck,
  key: artKey,
  build: artComputerStarting,
  ready: artComputerReady,
  computer: artServerWait,
  muted: artComputerOff,
} as const;
/** `offers`: no picture beside the words, every server on offer below them has its own. */
type Scene = keyof typeof ART | 'offers';
const WAITS: readonly Scene[] = ['list', 'busy', 'invite'];

/** Decorative only: all of the information is in the accompanying text. */
function Art({ scene }: { scene: Scene }) {
  if (scene === 'offers') return null;
  return <div className={WAITS.includes(scene) ? `${s.art} ${s.artWait}` : s.art}><Drawing art={ART[scene]} grain={3} /></div>;
}

type Say = ReturnType<typeof useStrings<typeof strings>>;

/** A step read out: its name and how far it is. "Running" is said of a computer that runs. Until then the last step is what is
 *  still to be done: "Start". One short word, or it stands alone in a second line on a phone. */
const sayStep = (t: Say, id: Step['id'], shown: Step['state'], stopped: Step['id'] | undefined): string =>
  t(id === 'running' && stopped === id ? 'stage.failed' : `stage.${shown}`,
    { label: t(id === 'running' && shown !== 'done' ? 'stage.start' : `stage.${id}`) });

function Milestones({ steps, stage }: { steps: readonly Step[]; stage: Stage }) {
  const t = useStrings(strings);
  const unknown = stage.kind === 'loading' || stage.kind === 'unread';
  const blocked = stage.kind === 'blocked';
  const stopped = stoppedStep(stage);
  return (
    <div role="list" aria-label={t('steps.label')} className={s.stages}>
      {steps.map(({ id, state }, i) => {
        const shown = unknown ? 'next' : state;
        const done = shown === 'done';
        const stopMark = stopped === id;
        const currentServer = !unknown && id === 'server' && blocked && !stopMark && shown === 'next';
        const active = !unknown && !stopMark && (shown === 'now' || shown === 'stuck' || currentServer);
        return (
          <Fragment key={id}>
            {i > 0 && <span className={s.arrow} aria-hidden="true"><Icon name="chevron-right" size="sm" /></span>}
            <div role="listitem" className={s.stage} data-step={id} data-state={shown} aria-current={active || stopMark ? 'step' : undefined}
              aria-label={sayStep(t, id, shown, stopped)}>
              {done || active
                ? (
                  <span className={s.stageHere} data-done={done ? '' : undefined}>
                    <span className={s.stageTile} aria-hidden="true">{done ? <Icon name="check" size="sm" /> : i + 1}</span>
                    <span>{t(id === 'running' && !done ? 'stage.start' : `stage.${id}`)}</span>
                  </span>
                )
                : <StatusPill wrap icon={stopMark ? 'x' : undefined} tone={stopMark ? 'warn' : 'neutral'}>{t(id === 'running' ? 'stage.start' : `stage.${id}`)}</StatusPill>}
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

/** The same steps as a numbered list, one under the other. */
function Path({ steps, stage }: { steps: readonly Step[]; stage: Stage }) {
  const t = useStrings(strings);
  const unknown = stage.kind === 'loading' || stage.kind === 'unread';
  const stopped = stoppedStep(stage);
  return (
    <ol className={s.path} aria-label={t('steps.label')}>
      {steps.map(({ id, state }, i) => {
        const shown = unknown ? 'next' : state;
        const here = !unknown && (shown === 'now' || shown === 'stuck' || (id === 'server' && stage.kind === 'blocked' && shown === 'next'));
        return (
          <li key={id} data-step={id} data-state={shown} data-stopped={stopped === id ? '' : undefined} aria-current={here ? 'step' : undefined}
            aria-label={sayStep(t, id, shown, stopped)}>
            <span className={s.number} aria-hidden="true">{shown === 'done' ? <Icon name="check" size="sm" /> : i + 1}</span>
            <span aria-hidden="true">{t(`step.${id}`)}</span>
          </li>
        );
      })}
    </ol>
  );
}

interface ArrivalProps {
  title: string;
  description: ReactNode;
  stage: Stage;
  polls?: number;
  scene?: Scene;
  setupKind?: string;
  /** `false`: without the row of setup steps, on a page that is not the first run (GetServer.tsx). */
  milestones?: boolean;
  /** The page's own picture in the scene's place, where the scene has one. */
  shot?: ReactNode;
  /** Short facts and the one next step of the state: beside the words where the card is wide, under them where it is not. */
  facts?: ReactNode;
  action?: ReactNode;
  /** A picture at the end of the words and of `under`, the controls below them, where the card is wide; else none. */
  picture?: ReactNode;
  under?: ReactNode;
  children?: ReactNode;
}

/** Draw the arrival hero card with milestones, message, actions, and optional scene art. */
export function Arrival({ title, description, stage, polls = 0, scene, setupKind, milestones = true, shot, facts, action, picture, under, children }: ArrivalProps) {
  const steps = shownSteps(stage, polls);
  const t = useStrings(strings);
  const kind = stage.kind === 'blocked' ? stage.why : stage.kind;
  const first = milestones && kind !== 'expired' && kind !== 'reinstalled';
  // The steps stand numbered beside the words. Beside the paid offers there is no room for them: one line above.
  const web = hostEnv().browserPage === true;
  const path = first && scene !== 'offers' && web;
  const drawn = path ? firstPicture(stage) : null;
  const message = (
    <div aria-live="polite" aria-atomic="true" className={s.message}>
      <WidgetStat words value={title} caption={description} />
    </div>
  );
  const body = (
      <div className={s.frame} data-arrival={kind} data-tour-plate={setupKind ? undefined : ''} data-setup={setupKind}>
        <div className={s.hero} data-art={path ? 'path' : scene} data-pictured={drawn ? '' : undefined}>
          <div className={s.copy}>
            <Stack>
              {first && !path && <Milestones steps={steps} stage={stage} />}
              {web && (facts || action) ? (
                <div className={s.head}>
                  <div className={s.line}>
                    {message}
                    {facts && <div className={s.facts}>{facts}</div>}
                    {action && <div>{action}</div>}
                  </div>
                </div>
              ) : web && picture ? (
                <div className={s.pictured}>
                  <Stack>{message}{under}</Stack>
                  <div className={s.picture} aria-hidden="true">{picture}</div>
                </div>
              ) : <>{message}{facts}{action}{under}</>}
              {children}
            </Stack>
          </div>
          {path ? <><Path steps={steps} stage={stage} />{drawn && <FirstPicture name={drawn} />}</> : scene && (shot && scene !== 'offers' ? <div className={s.art}>{shot}</div> : <Art scene={scene} />)}
        </div>
      </div>
  );
  if (!path) return <Widget size="l" fit tall flush>{body}</Widget>;
  const known = stage.kind !== 'loading' && stage.kind !== 'unread';
  return (
    <Area title={t('first.title')} sign="computer" count={known ? t('first.done', { n: steps.filter((x) => x.state === 'done').length, of: steps.length }) : undefined}>
      {body}
    </Area>
  );
}

/** One icon-led quiet detail line inside the arrival card. */
export function DetailLine({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <div className={s.detail}>
      <RowNote sign={{ icon }}>{children}</RowNote>
    </div>
  );
}

/** Email and timing notes for waiting setup states; no release time is inferred from a clock. */
export function WaitDetails({ mail, time }: { mail?: string; time?: string }) {
  if (!mail && !time) return null;
  const lines = (
    <>
      {mail && <DetailLine icon="mail">{mail}</DetailLine>}
      {time && <DetailLine icon="hourglass">{time}</DetailLine>}
    </>
  );
  // On a web page the card's own place for facts arranges them.
  return hostEnv().browserPage === true ? lines : <Stack gap={1}>{lines}</Stack>;
}

/** Pick the decorative artwork scene matching an arrival stage, or undefined when none applies. */
export function sceneFor(stage: Stage): Scene | undefined {
  if (stage.kind === 'ready') return 'ready';
  if (stage.kind === 'making' || stage.kind === 'planSetup' || stage.kind === 'looking') return 'build';
  if (stage.kind === 'loading') return 'clock';
  if (stage.kind === 'unread' || stage.kind === 'failed' || stage.kind === 'stopped') return 'muted';
  if (stage.kind === 'reserved' || stage.kind === 'choose') return 'computer';
  if (stage.kind !== 'blocked') return undefined;
  switch (stage.why) {
    case 'waiting': return 'list';
    case 'capacity': return 'busy';
    case 'checkWaiting': return 'invite';
    case 'checkPassed': return 'mail';
    case 'held': case 'review': case 'checkReview': case 'emailChange': return 'clock';
    case 'checkRequired': case 'checkAhead': case 'checkPhone': return 'check';
    case 'invite': case 'unclaimed': return 'key';
    case 'reviewDenied': case 'checkRefused': case 'mailbox': case 'expired': case 'reinstalled': return 'muted';
    default: return undefined;
  }
}
