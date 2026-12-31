// The frame every provider's sign-in stands in: one line of three steps, what the step needs, and one quiet line of what goes on.
import { useState, type ReactNode } from 'react';
import { OutLink } from '../controls/OutLink';
import { SR_ONLY } from '../controls/SrOnly';
import { SecretField } from '../forms/Secret';
import { StepTick } from '../data/Track';
import { Row, Stack } from '../layouts/Stack';
import { useStrings } from '../strings';
import strings from './ProviderHead.strings.en.json';
import s from './ProviderHead.module.css';

/** Open the page, do `then` with what it needs, done. `at`: the step one stands on; those before it carry a check, those after are quiet. */
export function SignInSteps({ then, at }: { then: 'enter' | 'paste' | 'address'; at: 1 | 2 | 3 }) {
  const t = useStrings(strings);
  return (
    <ol className={s.steps} aria-label={t('steps')} data-signin-steps={at}>
      {[t('step.open'), t(`step.${then}`), t('step.done')].map((name, i) => {
        const past = i + 1 < at;
        return (
          <li key={name} data-step={past ? 'past' : i + 1 === at ? 'now' : 'next'} aria-current={i + 1 === at ? 'step' : undefined}>
            <span className={s.n} aria-hidden="true">{past ? <StepTick /> : i + 1}</span>
            {name}
            {past && <span className={SR_ONLY}>{t('step.past')}</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** A sign-in by a code that is typed on the provider's page. The code stands large and stays while another tab is open; it still
 *  goes when the Hub locks. `quiet`: how long it works, and that the Hub waits. */
export function DeviceCode({ link, open, gives, code, label, onWipe, more, noLink, quiet }: {
  link: string | null; open: string; gives: string; code: string | null; label: string; onWipe: () => void; more: ReactNode; noLink: string | null; quiet: string;
}) {
  const [taken, setTaken] = useState<string | null>(null);
  return (
    <Stack gap={4}>
      {/* Neither a page nor a word on it: the sign-in was begun elsewhere, and its page is open there. */}
      <SignInSteps then="enter" at={link !== null ? (taken === link ? 2 : 1) : noLink ? 1 : 2} />
      {code && <SecretField className={s.code} label={label} value={code} once={false} startShown onWipe={onWipe} />}
      {link ? <OutLink url={link} more={more} gives={gives} onTaken={() => setTaken(link)}>{open}</OutLink> : <Row wrap>{more}</Row>}
      {noLink && <p className={s.quiet}>{noLink}</p>}
      <p className={s.quiet}>{quiet}</p>
    </Stack>
  );
}
