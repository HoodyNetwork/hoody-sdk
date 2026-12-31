// Knowledge's three shelves over each of its screens: Skills, Instructions and Memory as tiles with a drawing, the open one framed.
// A tile leads to its screen. Its line says how much stands there, once that is read; a read that failed or is still out says
// nothing here (the screen itself says why). They read what the screens read, through the same queries, and never ask twice.
import { Link, formatNumber, usePathname, useSearchParam, useStrings } from '@kit';
import { hostEnv } from '@core';
import { useId } from 'react';
import { links } from '../../links';
import pane from '../../parts/Pane.strings.en.json';
import { useMemoryAt, useMemoryStatus, useProjects, useShowsGlobal } from '../memory/data';
import { keptIn, libraryState } from '../memory/logic';
import { useSkills, useSkillsAt } from '../skills/data';
import { KNOWLEDGE_KINDS } from './kinds';
import { ShelfDrawing } from './ShelfDrawing';
import strings from './shelves.strings.en.json';
import s from './shelves.module.css';

export function Shelves() {
  if (hostEnv().browserPage !== true) return null;
  return <Tiles />;
}

function Tiles() {
  const t = useStrings(pane);
  const path = usePathname(), id = useId();
  const skills = useSkillLine();
  return (
    <ul aria-label={t('knowledge.label')} className={s.shelves}>
      {KNOWLEDGE_KINDS.map((k) => (
        <li key={k}>
          <Link href={links[k]} variant="plain" className={s.shelf} aria-label={t(`knowledge.${k}`)} aria-describedby={`${id}${k}`} {...(path.startsWith(links[k]) ? { 'aria-current': 'page' as const } : {})}>
            <ShelfDrawing kind={k} className={s.drawing} />
            <span className={s.name}>{t(`knowledge.${k}`)}</span>
            <span id={`${id}${k}`} className={s.line}>{k === 'skills' ? skills : k === 'memory' ? <MemoryLine /> : <InstructionsLine />}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function useSkillLine(): string {
  const t = useStrings(strings);
  const n = useSkills(useSkillsAt()).data?.items.length;
  return n === undefined ? '' : n === 0 ? t('skills.none') : t('skills', { count: n });
}

const InstructionsLine = () => <>{useStrings(strings)('instructions.one')}</>;

/** The store the Memory screen shows: the realm's, or Global while that screen has it open. */
function MemoryLine() {
  const [asked] = useSearchParam('realm');
  const at = useMemoryAt(useShowsGlobal(asked));
  return at ? <MemoryKept at={at} /> : null;
}

function MemoryKept({ at }: { at: NonNullable<ReturnType<typeof useMemoryAt>> }) {
  const t = useStrings(strings);
  const status = useMemoryStatus(at, undefined);
  const state = libraryState(status);
  const projects = useProjects(at, state === 'ready');
  if (state === 'off') return <>{t(status.data?.enabled ? 'memory.none' : 'memory.off')}</>;
  if (state !== 'ready' || !projects.data) return null;
  const n = projects.data.reduce((sum, p) => sum + keptIn(p), 0);
  return <>{n === 0 ? t('memory.none') : t('memory.kept', { count: n, n: formatNumber(n) })}</>;
}
