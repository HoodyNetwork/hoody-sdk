// Crew: the agents the running turn started, over the message box: one line, and pressed one line each: whose it is, what it does, how it stands.
// Read from the turn's own steps ("spawn agent", with a kind and a task): the source names no model, start time or words for them, so
// none are shown. One agent alone is a step like any other; from two on they are listed. Gone with the turn.
import { ProviderMark } from '../../pickers/ProviderMark';
import { Icon } from '../../icons';
import { Lamp } from '../../chat/Lamp';
import { useStrings } from '../../strings';
import { useState } from 'react';
import type { ConvSnapshot, StepView } from '../source';
import strings from './slim.strings.en.json';
import s from './slim.module.css';

export interface CrewAgent { id: string; kind: string; task: string; state: StepView['state'] }

/** The kinds that are a provider's own agent, and the mark of each. */
const MARK: Record<string, { id: string; name: string }> = {
  claude: { id: 'claude', name: 'Claude' },
  codex: { id: 'openai', name: 'Codex' },
  openai: { id: 'openai', name: 'OpenAI' },
  google: { id: 'google', name: 'Google' },
  gemini: { id: 'google', name: 'Google' },
  'hoody-free': { id: 'hoody-ai', name: 'Hoody Free' },
};

/** The agents of the turn that runs now, in the order they were started. */
export function crewOf(snap: ConvSnapshot): CrewAgent[] {
  if (!snap.facts.turn) return [];
  const out: CrewAgent[] = [];
  for (let i = snap.blocks.length - 1; i >= 0; i--) {
    const b = snap.blocks[i];
    if (!b || b.k === 'user') break;
    if (b.k !== 'steps') continue;
    const here: CrewAgent[] = [];
    for (const r of b.rows) {
      if (!/^spawn[ _]agent$/i.test(r.verb)) continue;
      const m = /^([\w.-]+)(?: \(background\))?: (.+)$/s.exec(r.summary ?? '');
      here.push({ id: r.id, kind: m?.[1] ?? '', task: m?.[2] ?? r.summary ?? '', state: r.state });
    }
    out.unshift(...here);
  }
  return out;
}

export function Crew({ snapshot }: { snapshot: ConvSnapshot }) {
  const t = useStrings(strings);
  const crew = crewOf(snapshot);
  const [open, setOpen] = useState(false);
  if (crew.length < 2) return null;
  const done = crew.filter((a) => a.state === 'ok').length;
  const failed = crew.some((a) => a.state === 'failed');
  return (
    <section className={s.crew} aria-label={t('crew.label')} data-crew="">
      {/* One line: whose they are and how far they came. The working line above it says that they work. */}
      <button type="button" className={s.crewHead} aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className={s.crewMarks} aria-hidden="true">{crew.slice(0, 6).map((a) => <span key={a.id} className={s.crewMark}><ProviderMark id={MARK[a.kind.toLowerCase()]?.id ?? a.kind} name="" /></span>)}</span>
        <b>{t('crew.progress', { done, n: crew.length })}</b>
        {failed && <span className={s.crewState}><Lamp state="failed" />{t('crew.failed')}</span>}
        <Icon name="chevron-down" size="sm" className={s.crewTurn} />
      </button>
      {open && <ul className={s.crewList}>
        {crew.map((a) => {
          const mark = MARK[a.kind.toLowerCase()];
          return (
            <li key={a.id} className={s.crewRow} data-state={a.state}>
              <span className={s.crewMark}><ProviderMark id={mark?.id ?? a.kind} name={mark?.name ?? a.kind} /></span>
              <span className={s.crewName} translate="no">{mark?.name ?? a.kind}</span>
              <span className={s.crewTask}>{a.task}</span>
              <span className={s.crewState}>
                {a.state === 'running' ? <><Lamp state="working" />{t('crew.running')}</> : a.state === 'ok' ? <><Icon name="check" size="sm" />{t('crew.ok')}</> : a.state === 'failed' ? <><Lamp state="failed" />{t('crew.failed')}</> : t('crew.other')}
              </span>
            </li>
          );
        })}
      </ul>}
    </section>
  );
}
