// Shared arrival hero card for Onboarding and Home: milestones, status stat, wait details, and scene artwork.
// The server milestone never measures time in a queue.
import { Fragment, type ReactNode } from 'react';
import {
  Drawing, Icon, RowNote, Stack, StatusPill, Widget, WidgetStat, artComputerOff, artComputerReady, artComputerStarting, artKey, artMailbox,
  artSchedule, artServerCheck, artServerWait, useStrings, type IconName,
} from '@kit';
import { shownSteps, type Stage, type Step } from './logic';
import strings from './strings.en.json';
import s from './arrival.module.css';

/** What each scene draws, never a time or a place in line. `list`, `busy` and `computer` (a server is reserved): the server,
 *  with the Bot beside it. */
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
/** `offers`: the two paid servers the card sells, as the website shows them (a picture file, arrival.module.css .servers). */
type Scene = keyof typeof ART | 'offers';
const WAITS: readonly Scene[] = ['list', 'busy', 'invite'];

/** Decorative only: all of the information is in the accompanying text. */
function Art({ scene }: { scene: Scene }) {
  if (scene === 'offers') return <div className={`${s.art} ${s.servers}`} aria-hidden="true" />;
  return <div className={WAITS.includes(scene) ? `${s.art} ${s.artWait}` : s.art}><Drawing art={ART[scene]} grain={3} /></div>;
}

const STOPPED_REASONS = new Set(['reviewDenied', 'checkRefused', 'capacity', 'mailbox']);

function Milestones({ steps, stage }: { steps: readonly Step[]; stage: Stage }) {
  const t = useStrings(strings);
  const unknown = stage.kind === 'loading' || stage.kind === 'unread';
  const blocked = stage.kind === 'blocked';
  const stoppedServer = blocked && STOPPED_REASONS.has(stage.why);
  return (
    <div role="list" aria-label={t('steps.label')} className={s.stages}>
      {steps.map(({ id, state }, i) => {
        const shown = unknown ? 'next' : state;
        const done = shown === 'done';
        const isServer = id === 'server';
        const stopMark = !unknown && isServer && stoppedServer;
        const currentServer = !unknown && isServer && blocked && !stopMark && shown === 'next';
        const active = !unknown && !stopMark && (shown === 'now' || shown === 'stuck' || currentServer);
        const label = t(`stage.${id}`);
        return (
          <Fragment key={id}>
            {i > 0 && <span className={s.arrow} aria-hidden="true"><Icon name="chevron-right" size="sm" /></span>}
            <div role="listitem" className={s.stage} data-step={id} data-state={shown} aria-current={active || stopMark ? 'step' : undefined}
              aria-label={t(`stage.${shown}`, { label })}>
              <StatusPill wrap icon={done ? 'check' : stopMark ? 'x' : undefined} dot={active} live={shown === 'now'}
                tone={done ? 'ok' : stopMark ? 'warn' : active ? 'accent' : 'neutral'}>{label}</StatusPill>
            </div>
          </Fragment>
        );
      })}
    </div>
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
  children?: ReactNode;
}

/** Draw the arrival hero card with milestones, message, actions, and optional scene art. */
export function Arrival({ title, description, stage, polls = 0, scene, setupKind, milestones = true, children }: ArrivalProps) {
  const steps = shownSteps(stage, polls);
  const kind = stage.kind === 'blocked' ? stage.why : stage.kind;
  return (
    <Widget size="l" fit tall flush>
      <div className={s.frame} data-arrival={kind} data-tour-plate={setupKind ? undefined : ''} data-setup={setupKind}>
        <div className={s.hero} data-art={scene}>
          <div className={s.copy}>
            <Stack>
              {milestones && kind !== 'expired' && kind !== 'reinstalled' && <Milestones steps={steps} stage={stage} />}
              <div aria-live="polite" aria-atomic="true" className={s.message}>
                <WidgetStat words value={title} caption={description} />
              </div>
              {children}
            </Stack>
          </div>
          {scene && <Art scene={scene} />}
        </div>
      </div>
    </Widget>
  );
}

/** One icon-led quiet detail line inside the arrival card. */
export function DetailLine({ icon, children }: { icon: IconName; children: ReactNode }) {
  return (
    <div className={s.detail}>
      <Icon name={icon} size="sm" />
      <RowNote>{children}</RowNote>
    </div>
  );
}

/** Email and timing notes for waiting setup states; no release time is inferred from a clock. */
export function WaitDetails({ mail, time }: { mail?: string; time?: string }) {
  if (!mail && !time) return null;
  return (
    <Stack gap={1}>
      {mail && <DetailLine icon="mail">{mail}</DetailLine>}
      {time && <DetailLine icon="hourglass">{time}</DetailLine>}
    </Stack>
  );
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
