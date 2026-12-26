// The way to sign in: the AI page's accounts, under Models & keys, on the shown computer.
import { followPageLink, useGo, usePageLink } from '@kit';
import { links as aiLinks } from '../ai/links';

/** null where the AI page cannot be opened from here. */
export function useSignIn(): (() => void) | null {
  const go = useGo();
  const ai = usePageLink('ai');
  if (!ai) return null;
  return () => { if (ai.kind === 'hub') go(aiLinks.section('accounts')); else followPageLink(ai, go); };
}
