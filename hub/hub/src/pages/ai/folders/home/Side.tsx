// Beside a folder's chats: the repository in words with Sync and the files that changed, and what else is at work on its computer.
import { edgeSays, errorInfo } from '@core';
import { LinkButton, Skeleton, useStrings } from '@kit';
import { Face } from '@kit/chat';
import { Area, Rows, ThingRow } from '@kit/look';
import { usePrograms } from '../../../computers/data';
import { links as computers } from '../../../computers/links';
import { links as files } from '../../../files/hrefs';
import { SyncActions, type FolderWrites } from '../Commit';
import { useRepoDiff, useRepoStatus, type FolderAt } from '../data';
import { accountFailureOf, type FileDiff } from '../logic';
import type { AccountComputer } from '../folder';
import folderStrings from '../strings.en.json';
import { useBranchWords, type FolderChats } from './parts';
import strings from './home.strings.en.json';
import s from './home.module.css';

const FILES = 5;

/** The files that changed, staged or not, each once. Null until both answers are in: half a list never reads as the whole change. */
export function useChanged(at: FolderAt, on: boolean): FileDiff[] | null {
  const a = useRepoDiff(at, false, on);
  const b = useRepoDiff(at, true, on);
  if (!a.data || !b.data) return null;
  const by = new Map<string, FileDiff>();
  for (const f of [...a.data.files, ...b.data.files]) {
    const had = by.get(f.path);
    by.set(f.path, had ? { ...f, added: had.added + f.added, removed: had.removed + f.removed } : f);
  }
  return [...by.values()];
}

export function Lines({ added, removed }: { added: number; removed: number }) {
  return <span className={s.lines}>{added ? <span className={s.plus}>+{added}</span> : null}{added && removed ? ' ' : null}{removed ? <span className={s.minus}>−{removed}</span> : null}</span>;
}

export function RepoCard({ at, flow, onOpen }: { at: FolderAt; flow: FolderWrites; onOpen: () => void }) {
  const t = useStrings(strings);
  const tf = useStrings(folderStrings);
  const status = useRepoStatus(at);
  const st = status.data;
  // The agent reads a repository only with a GitHub account: what is wrong with it is said here too, the Repository tab leads on.
  const account = status.error ? accountFailureOf(errorInfo(status.error).code) : null;
  const repo = st?.kind === 'repo' ? st : null;
  const words = useBranchWords();
  const changed = useChanged(at, !!repo);
  const count = repo ? repo.changed + repo.untracked + repo.conflicts : 0;
  // The computer does not run: the line in the place of the chats says it, with Start. No second word here.
  const says = !st && status.error ? edgeSays(errorInfo(status.error).code) : null;
  if (says === 'stopped' || says === 'starting' || says === 'settingUp') return null;
  return (
    <Area title={t('repo')} sign="projects" {...(repo ? { action: <SyncActions flow={flow} /> } : {})}>
      {account ? (
        <>
          <p className={s.quiet}>{tf(account === 'store_unavailable' ? 'account.store_unavailable' : 'account.title')}</p>
          <div><LinkButton size="sm" variant="secondary" href="?tab=repository" onPress={onOpen}>{t('repo.link')}</LinkButton></div>
        </>
      ) : status.error ? <p className={s.quiet}>{t('repo.failed')}</p>
        : !st ? <Skeleton variant="text" rows={3} />
        : !repo ? <p className={s.quiet}>{t('repo.noneWhy')}</p>
        : (
          <>
            <p className={s.branch}><code>{repo.detached ? t('repo.detached') : repo.branch}</code><span>{words(repo)}</span></p>
            {count === 0 ? <p className={s.quiet}>{t('repo.clean')}</p> : (
              <>
                {repo.conflicts > 0 && <p className={s.clash}>{tf('changes.conflicts', { count: repo.conflicts })}</p>}
                <h3 className={s.sub}>{t('repo.changed', { count })}</h3>
                {changed && (
                  <ul className={s.files}>
                    {changed.slice(0, FILES).map((f) => <li key={f.path}><bdi title={f.path}>{f.path}</bdi>{f.binary || f.added + f.removed === 0 ? <span className={s.kind}>{tf(`changes.kind.${f.kind}` as const)}</span> : <Lines added={f.added} removed={f.removed} />}</li>)}
                  </ul>
                )}
                <div><LinkButton size="sm" variant="secondary" href="?tab=repository" onPress={onOpen}>{t('repo.open')}</LinkButton></div>
              </>
            )}
          </>
        )}
    </Area>
  );
}

/** What runs on the folder's computer. A program does not say which folder it is from, so the card names the computer. */
export function useRuns(computer: AccountComputer) {
  const c = computer.target.container;
  const q = usePrograms({ id: computer.id, project_id: computer.target.project.id, ...('server_name' in c && c.server_name ? { server_name: c.server_name } : {}) }, true);
  return (q.data ?? []).filter((p) => !p.system && p.state === 'running');
}

export function HereCard({ at, computer, handle, chats }: { at: FolderAt; computer: AccountComputer; handle: string; chats: FolderChats }) {
  const t = useStrings(strings);
  const runs = useRuns(computer);
  return (
    <Area title={t('here', { computer: computer.name })} sign="computer">
      <Rows label={t('here', { computer: computer.name })}>
        <ThingRow sign="folder" name={t('here.files')} href={files.file(handle, `${at.cwd}/`, computer.id)} />
        {runs.slice(0, 4).map((p) => (
          <ThingRow key={p.id} sign="window" name={p.name} state={{ tone: 'on', label: p.ports[0] ? t('here.port', { port: String(p.ports[0]) }) : t('here.runs') }} href={computers.programs(handle)} />
        ))}
      </Rows>
      {chats.bots.length > 0 && (
        <>
          <h3 className={s.sub}>{t('here.bots')}</h3>
          <ul className={s.bots}>{chats.bots.map((b) => <li key={b}><Face kind="bot" name={b} /><bdi>{b}</bdi></li>)}</ul>
        </>
      )}
    </Area>
  );
}
