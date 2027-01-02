// A sign-in step left while its job ran (the drawer closed, Back, the Key choice): the step sends
// the job's cancel, and its answer is read here, never dropped. Cancelled, or a job whose end says it saved nothing or
// signed in, leaves nothing to say: a stored sign-in shows on the next read of the provider. Neither known (the cancel's
// answer lost and the job's end unreadable, or the job still open after it) leaves the unknown-outcome toast, whose Check
// again only reads the job's end (never a start or a second cancel) and closes once that end is known. It all belongs
// to the scope the step ran in (account, realm, computer): once that ends nothing shows, and an open toast closes.
// Kit-internal (OpenRouterSetup, CodeStep).
import { providers } from '@core';
import formStrings from '../forms/forms.strings.en.json';
import { closeToast, showToast } from '../states/Toast';
import { makeT, type Translate } from '../strings';
import strings from './ProviderSetup.strings.en.json';

type Cancel = () => Promise<{ state: 'cancelled' | 'complete' | 'not_confirmed' | 'stale' }>;
type End = () => Promise<{ state: 'complete' | 'signed_out' | 'pending' | 'not_confirmed' | 'stale' }>;

// Built on use, not at load: kit modules do nothing when imported (kit/kitpure.conformance.test.ts).
const t: Translate<typeof strings> = (key, vars) => makeT(strings)(key, vars);
const tf: Translate<typeof formStrings> = (key, vars) => makeT(formStrings)(key, vars);

/** The toast in a caller's own words. */
export interface LeftWords {
  title: string;
  body: string;
  check: string;
}

/** Sends the cancel of the job a step left (`provider`: the sign-in's name in the toast) and says what it cannot prove.
 *  `onSigned`: told when the sign-in turns out finished (it won the race, or Check again reads it), in the step's scope. */
export async function leaveSignIn(sc: providers.StepScope, provider: string, cancel: Cancel, end: End, { words, onSigned }: { words?: LeftWords; onSigned?: () => void } = {}): Promise<void> {
  const r = await cancel();
  if (!providers.stepScopeLive(sc)) return;
  if (r.state === 'complete') return onSigned?.();
  if (r.state !== 'not_confirmed') return;
  const e = await end();
  if (!providers.stepScopeLive(sc)) return;
  if (e.state === 'complete') return onSigned?.();
  if (e.state !== 'pending' && e.state !== 'not_confirmed') return;
  let off = () => {};
  const id = showToast({
    tone: 'unknown',
    title: words?.title ?? t('left.title', { provider }),
    body: words?.body ?? t('left.body'),
    action: {
      label: words?.check ?? tf('outcome.check'),
      // Known (complete or ended): the toast closes. Unreadable: "couldn't check". Still open: as it was.
      onAction: async () => {
        const x = await end();
        if (!providers.stepScopeLive(sc) || x.state === 'stale') return undefined;
        if (x.state === 'complete' || x.state === 'signed_out') {
          off();
          if (x.state === 'complete') onSigned?.();
          return true;
        }
        return x.state === 'pending' ? undefined : false;
      },
    },
  });
  off = providers.watchStepScope(sc, () => closeToast(id));
}
