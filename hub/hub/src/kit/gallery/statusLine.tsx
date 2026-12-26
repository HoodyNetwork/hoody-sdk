// The kit StatusLine (kit/states/StatusLine) in the gallery (/_kit?tab=overlays #status-line): one
// line that stays mounted while Next step walks it from empty through three words and back to empty, so a screen
// reader hears each change; Start over sits after it, so the spec can see that the empty line leaves no gap. Under them the
// same steps as a chat's working row (StatusSlot with useSteadyPhase): the row's slot opens, holds each line long enough to be
// read, and closes. overlays.tsx mounts it; kit/states/statusline.spec.ts reads it.
// Beside it, a conversation's ActivityLine (kit/agent/ActivityLine, #activity-line): Next state walks it from empty
// through a message on its way, the agent at work with a count after the words and Stop at the end, something that waits
// on the person, and a lost connection, and back to empty; the line keeps its height in every state. Above it a picture in the
// kit's LiveMark: its pixels walk while the agent is at work. Under it the time a task still takes (kit/agent/live/LiveTime), with
// where that comes from behind a press.
import { useState } from 'react';
import { ActivityLine, type ActivityTone } from '../agent/ActivityLine';
import liveStrings from '../agent/live/LiveStatus.strings.en.json';
import { LiveTime } from '../agent/live/LiveTime';
import { LiveMark } from '../agent/LiveMark';
import { StatusSlot } from '../agent/StatusSlot';
import { useSteadyPhase } from '../agent/steadyPhase';
import { Button } from '../controls/Button';
import { IconMark } from '../data/Marks';
import { AnatomySection } from '../layouts/anatomy/Section';
import { Stack } from '../layouts/Stack';
import { PanelHint } from '../states/PanelSummary';
import { StatusLine } from '../states/StatusLine';
import { useStrings } from '../strings';
import strings from './statusLine.strings.en.json';

const STEPS = [null, 's.starting', 's.reading', 's.done'] as const;

export function StatusLinePieces() {
  const t = useStrings(strings);
  const [i, setI] = useState(0);
  const step = STEPS[i % STEPS.length];
  const row = useSteadyPhase(step ? { k: step } : null, (p) => t(p.k));
  return (
    <AnatomySection id="status-line" title={t('title')} state={{ kind: 'ready' }}>
      <Stack gap={2}>
        <Button variant="secondary" onPress={() => setI((n) => n + 1)}>
          {t('next')}
        </Button>
        <StatusLine>{step ? t(step) : null}</StatusLine>
        <Button variant="secondary" onPress={() => setI(0)}>
          {t('again')}
        </Button>
        {row.phase ? (
          <StatusSlot leaving={row.leaving} data-status-slot="">
            <PanelHint>{t(row.phase.k)}</PanelHint>
          </StatusSlot>
        ) : null}
      </Stack>
    </AnatomySection>
  );
}

const LINE_STATES = ['empty', 'sending', 'working', 'waiting', 'offline'] as const;

export function ActivityLinePieces() {
  const t = useStrings(strings);
  const live = useStrings(liveStrings);
  const [i, setI] = useState(0);
  const k = LINE_STATES[i % LINE_STATES.length];
  const tone: ActivityTone = k === 'waiting' ? 'wait' : k === 'offline' ? 'warn' : 'busy';
  return (
    <AnatomySection id="activity-line" title={t('a.title')} state={{ kind: 'ready' }}>
      <Stack gap={2}>
        <Button variant="secondary" onPress={() => setI((n) => n + 1)}>
          {t('a.next')}
        </Button>
        <LiveMark on={k === 'working'} size="md"><IconMark icon="logo" tone="verdict" /></LiveMark>
        <ActivityLine
          words={k === 'sending' ? t('a.sending') : k === 'working' ? t('a.working') : k === 'waiting' ? t('a.waiting') : k === 'offline' ? t('a.offline') : null}
          tone={tone}
          meta={k === 'working' ? t('a.meta') : null}
          end={k === 'working' || k === 'waiting' ? <Button size="sm" variant="ghost" data-bare-words="" onPress={() => setI(0)}>{t('a.stop')}</Button> : undefined}
        />
        <PanelHint><LiveTime eta={{ running: '', left: live('left.late'), why: live('why.guess') }} /></PanelHint>
      </Stack>
    </AnatomySection>
  );
}
