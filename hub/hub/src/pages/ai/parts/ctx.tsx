// What every section reads: the read model, the Api, the Env and a few page-level actions.
import { capture, type providers } from '@core';
import { createContext, useContext, useState } from 'react';
import type { Api, Env } from '../api';
import type { AiModel } from './model';

export interface AiCtx {
  m: AiModel;
  api: Api;
  env: Env;
  /** Refetch everything the page reads. */
  reload: () => void;
  /** Opens the connect drawer, optionally at one provider, at the endpoint form, or at the list of all providers. */
  connect: (providerId?: string, o?: { endpoint?: boolean; all?: boolean }) => void;
  /** Jumps to a section. */
  goto: (id: string) => void;
}

const Ctx = createContext<AiCtx | null>(null);
export const AiProvider = Ctx.Provider;

export function useAi(): AiCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAi outside the ai page');
  return c;
}

/** The provider calls of a sign-in step, kept on the computer the step opened on. The page's own go to the computer shown
 *  at each call: a step left by choosing another computer would send its job's cancel there. */
export function useStepApi(): providers.ProvidersApi {
  const { api } = useAi();
  const [own] = useState<providers.ProvidersApi>(() => api.stepOn?.(capture()) ?? api);
  return own;
}
