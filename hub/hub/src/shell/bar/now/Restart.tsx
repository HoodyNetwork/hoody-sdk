// Restart of a computer that failed, in its row: the kit's own journey with its question and its guards (RestartComputer), so it is the
// same one here, on the computer's page and wherever else it is asked for.
import { useMemo } from 'react';
import { useRestartComputer } from '@kit';
import type { ChatAt } from './useNow';
import { useServer } from './useServer';
import s from './now.module.css';

export function RestartHere({ at }: { at: ChatAt['at'] }) {
  const { id, name, project } = at;
  const { server } = useServer(at);
  const target = useMemo(() => (server ? { project: { id: project }, container: { id, server_name: server } } : null), [id, project, server]);
  const says = useRestartComputer({ computer: { id, name }, target, look: 'text' });
  // While it goes on the kit's sentence promises that something opens afterwards; here nothing does, so only what goes on is said.
  const line = says.at === 'working' ? says.before ?? says.title : says.line;
  if (line === null && says.action === null) return null;
  return <>{says.at !== 'working' && says.action !== null && <span className={s.end}>{says.action}</span>}{line !== null && <span className={s.below} role="status">{line}</span>}</>;
}
