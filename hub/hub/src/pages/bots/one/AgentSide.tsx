// Beside an agent's chat, where a Bot's page has its tasks: the files this chat changed, where it works, and the computer it
// runs on. Everything here is in the open chat's own snapshot; nothing is asked for this column.
import { computerHandle } from '@core';
import { cx, IconButton, TextButton, useGo, usePageLink, useStrings, type ConvSnapshot } from '@kit';
import { PathMark, pressable } from '@kit/agent/PathMark';
import type { ConvMeta } from '@kit/agent/source';
import { Area, Rows, ThingRow } from '@kit/look';
import { ComputerSide } from '@kit/thing';
import type { HomeComputer } from '../parts/place/BotSide';
import { UpdateSide, type Update } from '../parts/place/UpdateSide';
import { links as files } from '../../files/hrefs';
import desk from '../parts/place/desk.module.css';
import strings from './one.strings.en.json';

const FILES = 5;
const fileOf = (path: string): string => path.split('/').pop() || path;
/** The folder a path lies in, short: the home folder as "~". */
const folderOf = (path: string): string => path.slice(0, Math.max(0, path.lastIndexOf('/'))).replace(/^\/home\/[^/]+/, '~');

interface Props {
  edits: NonNullable<ConvSnapshot['edits']>;
  more: number;
  meta: ConvMeta | undefined;
  /** The chat's own computer, once it is found. */
  computer: HomeComputer | undefined;
  onReview: () => void;
  /** The update that computer waits for: the first thing here. */
  update: Update | null;
}

export function AgentSide({ update, edits, more, meta, computer, onReview }: Props) {
  const t = useStrings(strings);
  const go = useGo();
  const page = usePageLink('files');
  const left = edits.length - FILES + more;
  // The chat says where a file is (ask/source.ts); a file of another computer, or one that is gone, has no way there.
  const at = page?.kind === 'hub' && computer?.state === 'running' ? computerHandle(computer) : null;
  const whole = (path: string): boolean => path.startsWith('/');
  // The one menu of a path, where the row holds the whole of it.
  const wayTo = (e: Props['edits'][number]) => (at && e.open && e.verb !== 'deleted'
    ? pressable(e.path) ? <PathMark target={e.path} exact dots /> : <IconButton size="sm" icon="files" label={t('inFiles', { name: fileOf(e.path) })} onPress={() => go(e.open!)} /> : undefined);
  return (
    <aside className={cx(desk.side, update && desk.updates)} aria-label={t('side')}>
      {update && <UpdateSide update={update} />}
      <Area
        yields title={t('changed')} sign="list" count={edits.length + more || undefined}
        action={edits.length > 0 ? <TextButton onPress={onReview}>{t('review')}</TextButton> : undefined}
      >
        {edits.length === 0 ? <p className={desk.quiet}>{t('changedNone')}</p> : (
          <Rows label={t('changed')}>
            {edits.slice(0, FILES).map((e) => <ThingRow key={e.id} sign="list" name={fileOf(e.path)} line={<bdi>{folderOf(e.path)}</bdi>} end={e.meta} actions={wayTo(e)} onPress={onReview} />)}
          </Rows>
        )}
        {left > 0 && <p className={desk.quiet}>{t('changedMore', { count: left })}</p>}
        {(meta?.folder || meta?.agent) && (
          <div className={desk.group}>
            <div className={desk.groupHead}><h3>{t('works')}</h3></div>
            <Rows label={t('works')}>
              {meta.folder && <ThingRow sign="folder" name={fileOf(meta.folder)} line={<bdi>{folderOf(meta.folder)}</bdi>} {...(at && whole(meta.folder) ? { href: files.at(at, meta.folder) } : {})} {...(at && pressable(meta.folder) ? { actions: <PathMark target={meta.folder} exact dots /> } : {})} />}
              {meta.agent && <ThingRow sign="terminal" name={meta.agent} line={t('agent')} {...(meta.agentHref ? { href: meta.agentHref } : {})} />}
            </Rows>
          </div>
        )}
      </Area>
      {computer && <Area title={t('lives')} sign="home"><ComputerSide id={computer.id} name={computer.name} color={computer.color} state={computer.state} /></Area>}
    </aside>
  );
}
