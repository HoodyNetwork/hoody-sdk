// The server a computer's calls go to, by its technical name: from its row in the list (core routingNode), else from the top bar's own
// target. '' while neither says it: then nothing is sent, because a call with a server's shown name reaches nobody.
import { routingNode, useComputersAll, useCurrentComputer } from '@core';

export function useServer({ id, project }: { id: string; project: string }): { server: string; reading: boolean } {
  const target = useCurrentComputer();
  const list = useComputersAll({ throughId: id });
  const row = list.rows?.find((r) => r.id === id && r.project_id === project);
  return {
    server: routingNode(row) || (target?.container.id === id ? target.container.server_name ?? '' : ''),
    reading: list.loading || list.more || list.refreshing,
  };
}
