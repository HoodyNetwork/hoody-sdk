// The realms the computer's agent may act in: its login can be limited to some. Only what is known counts: until the status is read, and
// where it can't be, nothing is left out here, and the start itself refuses a realm it does not reach.
import { useEffect } from 'react';
import { agentSignInRoutes, defineQuery, hostEnv, parseAgentStatus, useCore, type Target } from '@core';

const statusQ = defineQuery<unknown, unknown, Target | null>(agentSignInRoutes.status, {
  input: (target) => (target ? { target } : {}),
});

/** null: not limited, or not known. */
export function useLoginRealms(target: Target | null): readonly string[] | null {
  const { account } = useCore();
  const { data, refetch } = statusQ.use(target, { enabled: target !== null });
  const login = parseAgentStatus(data, account);
  const limited = login.login === 'ready' && login.restricted;
  // A sign-in with other realms is made in another tab: back here, a limit is read again.
  useEffect(() => {
    if (!limited) return undefined;
    const env = hostEnv();
    return env.onVisibilityChange(() => { if (env.visible()) void refetch(); });
  }, [limited, refetch]);
  return limited ? login.realmIds : null;
}
