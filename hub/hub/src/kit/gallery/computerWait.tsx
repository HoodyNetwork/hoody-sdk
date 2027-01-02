// A computer somebody waits for: every step and every end as a card, as a row and as one line on a phone, then once in a list and once in the middle of a page.
import type { ReactNode } from 'react';
import { Button } from '../controls/Button';
import { Row, Stack } from '../layouts/Stack';
import { ComputerWait } from '../states/ComputerWait';
import restartStrings from '../states/RestartComputer.strings.en.json';
import type { Waiting } from '../states/waiting.pure';
import kitStrings from '../strings.en.json';
import { useStrings } from '../strings';
import s from './kit2.module.css';

const STEPS: readonly Waiting[] = [
  { step: 'reach', since: null, sentAt: null },
  { step: 'restart', since: null, sentAt: null },
  { step: 'programs', since: null, sentAt: null },
  { step: 'done', since: null, sentAt: null, current: true },
  { step: 'notSent', since: null, sentAt: null, passed: 0 },
  { step: 'slow', since: null, sentAt: null, passed: 1 },
  { step: 'refused', since: null, sentAt: null, passed: 1 },
];
const NAME = 'atlas';

export function ComputerWaitSpecimen() {
  const t = useStrings(kitStrings);
  const ts = useStrings(restartStrings);
  const again = <Button variant="secondary" size="sm">{ts('again')}</Button>;
  const ways: Partial<Record<Waiting['step'], ReactNode>> = {
    reach: <Button variant="secondary" size="sm" chip={false}>{t('action.cancel')}</Button>,
    notSent: <Button variant="secondary" size="sm">{t('action.retry')}</Button>,
    slow: again, refused: again,
  };
  return (
    <Stack gap={4}>
      <Row gap={4} wrap>{STEPS.map((w) => <ComputerWait key={w.step} form="block" className={s.waitDemo} name={NAME} wait={w} action={ways[w.step]} />)}</Row>
      {STEPS.map((w) => <ComputerWait key={w.step} form="row" name={NAME} wait={w} action={ways[w.step]} />)}
      {STEPS.map((w) => <ComputerWait key={w.step} form="short" className={s.waitDemo} name={NAME} wait={w} action={ways[w.step]} />)}
      <ComputerWait form="line" name={NAME} wait={STEPS[0]!} action={ways.reach} />
      <ComputerWait form="page" name={NAME} wait={STEPS[1]!} />
    </Stack>
  );
}
