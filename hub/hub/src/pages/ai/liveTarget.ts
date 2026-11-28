// A target bound to one computer (its project and container ids) whose routing node is read when each call is made:
// that computer's latest accepted node (core routing.ts routingOf, by its own id, whichever computer is shown); with none
// accepted, the shown computer's node while it is the one shown, else the node it was made with. A store kept for one
// computer (its pause, a stop run, a chat's usage or turn calls, a kept Automations change, a settings session) keeps its
// outstanding attempts under the same ids and still reaches the computer after core moves it to another node; a store
// frozen on the old node would only have its calls refused unsent (core routing.ts).
import { capture, routingOf, type Target } from '@core';

export function liveTarget(t: Target): Target {
  const pid = t.project.id, cid = t.container.id, own = t.container.server_name;
  return {
    project: { id: pid },
    container: {
      id: cid,
      get server_name(): string | undefined {
        // A withheld node ('') keeps the one it was made with: core refuses every new request to the computer then.
        const known = routingOf(cid);
        if (known) return known;
        const cur = capture().target;
        return cur && cur.project.id === pid && cur.container.id === cid ? cur.container.server_name : own;
      },
    },
  };
}
