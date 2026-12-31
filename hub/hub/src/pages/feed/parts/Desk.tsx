// The parts around the card on the Feed's own page: who asks, what is being made, and the last answers with what became of each.
// Run.tsx knows the state and hands it in; nothing here asks the agent.
import { BotMark, PixelSign, formatTime, useStrings } from '@kit';
import { useRef, type ReactNode } from 'react';
import { Rows, StateWord, ThingRow, type ThingState } from '../../../kit/look';
import { ProviderMark } from '../../../kit/pickers/ProviderMark';
import { rowsOf } from '../models';
import { useBox } from '../room';
import type { Feed, ItemState, Made, Working } from '../types';
import { hasText } from '../versions';
import strings from '../strings.en.json';
import { markOfRef } from './SettingsModels';
import s from './Desk.module.css';

export interface TrailRow { key: string; question: string; value: string; state?: ThingState | undefined; onPress: () => void }
/** How an answer looks that the Bot was sent. */
export const TONE_OF: Record<ItemState, ThingState['tone']> = {
  waits: 'off', sent: 'off', working: 'on', done: 'on', not_done: 'wait', question: 'wait', said: 'on', noted: 'off', later: 'off', ignored: 'off', over: 'wait',
};
/** As high as a row of two lines (look.module.css). */
const ROW = 56;
/** The word over the rows. */
const HEAD = 20;
/** Two rows and the sentence below them. */
const FIRST = 2 * ROW + 56;

/** Whether a draft is made anew while the one before it lies there ready, under the same title. An agent names the older one by its id,
 *  or the new one, which says itself what it takes the place of. */
export const isNewVersion = ({ kind, made: id }: Working, made: readonly Made[]): boolean =>
  kind === 'draft' && made.some((m) => m.id === id && (hasText(m) || made.some((x) => x.id === m.before && hasText(x))));

/** What is being made, each with its name and since when. */
function useJobs(running: readonly Working[], made: readonly Made[] = []): { key: string; name: string; line: string | undefined }[] {
  const t = useStrings(strings);
  return running.map((job) => {
    const isNew = isNewVersion(job, made);
    return {
      key: `${job.kind}.${job.made}.${job.since}`,
      name: job.kind === 'cards' ? t('desk.writing') : job.title || t('led.startedPlain'),
      line: job.since > 0 ? t(isNew ? 'now.newVersionSince' : 'now.since', { time: formatTime(job.since) }) : isNew ? t('now.newVersion') : undefined,
    };
  });
}

/** The same work where no "Your Bot" stands beside the card. `made`: what is there already. */
export function InWork({ running, made }: { running: readonly Working[]; made: readonly Made[] | undefined }) {
  const t = useStrings(strings);
  const jobs = useJobs(running, made);
  if (jobs.length === 0) return null;
  return (
    <div className={s.soFar}>
      <h3>{t('desk.running')}</h3>
      <Rows label={t('desk.running')}>{jobs.map(({ key, name, line }) => <ThingRow key={key} name={name} line={line} end={<StateWord tone="on" label={t('desk.running')} />} />)}</Rows>
    </div>
  );
}

/** What is being made, then the last answers with what became of each: as many whole rows as there is room for. `children`: what the
 *  Bot works on, for as long as there is nothing to tell yet. `isMaking`: the Bot is at something, which its own line above says. */
export function Trail({ running, made, rows, isMaking, children }: { running: readonly Working[]; made: readonly Made[] | undefined; rows: readonly TrailRow[]; isMaking: boolean; children?: ReactNode }) {
  const t = useStrings(strings);
  const box = useRef<HTMLDivElement>(null);
  const { h } = useBox(box);
  const jobs = useJobs(running, made);
  const fits = h > 0 ? Math.max(1, Math.floor((h - HEAD) / ROW)) : rows.length + jobs.length;
  return (
    <div ref={box} className={s.trail}>
      {h > 0 && h < HEAD + ROW ? null : rows.length + jobs.length === 0 ? <>{children}{!isMaking && (h === 0 || h >= FIRST) && <p className={s.quiet}>{t('now.first')}</p>}</> : (<>
        <h3>{t(jobs.length > 0 ? 'desk.running' : 'desk.answers')}</h3>
        <Rows label={t('desk.answers')}>
          {jobs.slice(0, fits).map(({ key, name, line }) => <ThingRow key={key} name={name} line={line} end={<StateWord tone="on" label={t('desk.running')} />} />)}
          {rows.slice(0, Math.max(0, fits - jobs.length)).map((r) => <ThingRow key={r.key} name={r.value} line={r.question} end={r.state && <StateWord {...r.state} />} onPress={r.onPress} />)}
        </Rows>
        {fits >= rows.length + jobs.length + 2 && h > 0 && children}
      </>)}
    </div>
  );
}

/** Who asks, as in the list of Bots and agents: a Bot has its own coloured sign; without one an agent asks, with the mark of the
 *  provider whose model writes the questions, and a small folder. */
export function Face({ bot, feed }: { bot: string | null; feed: Feed }) {
  if (bot !== null) return <BotMark name={bot} size="rail" />;
  const { models } = feed.settings;
  const mark = models && markOfRef(rowsOf(models).small);
  return <span className={s.agent}>{mark ? <ProviderMark id={mark} name={mark} size="md" /> : <PixelSign name="bolt" size={20} />}{mark && <span className={s.agentFolder}><PixelSign name="folder" size={16} /></span>}</span>;
}