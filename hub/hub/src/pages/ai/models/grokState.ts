// Whether the Grok sign-in stored on this computer still holds, for its tile under Accounts: it has ended, or it belongs to the
// computer this one was copied from. Read only where the agent lists Grok's sign-in, and again whenever the page's accounts were.
import { providers } from '@core';
import { useEffect, useRef, useState } from 'react';
import { readAuth } from '../flows-oauth';
import { useAi } from '../parts/ctx';

export type GrokProblem = ReturnType<typeof providers.grokSignInProblem>;

/** null while nothing is wrong, or nothing is known. */
export function useGrokProblem(): GrokProblem {
  const { m, api } = useAi();
  const row = m.cat?.byId[providers.XAI];
  const offered = row?.custom !== true && row?.status?.methods?.includes('signin') === true;
  const [problem, setProblem] = useState<GrokProblem>(null);
  // Each read bumps it: an older answer, or one for another computer, is dropped.
  const gen = useRef(0);
  const at = m.bundle.ended;
  useEffect(() => {
    const g = ++gen.current;
    if (!offered) return setProblem(null);
    void readAuth(api, providers.XAI).then((r) => {
      if (g === gen.current && r.state !== 'stale') setProblem(r.state === 'ok' ? providers.grokSignInProblem(r.auth) : null);
    });
    return () => { gen.current += 1; };
  }, [api, offered, at]);
  return offered ? problem : null;
}
