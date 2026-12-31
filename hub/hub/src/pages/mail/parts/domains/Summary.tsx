// The top of a domain's page: one plate that says whether the domain works and what is next, with one bar segment per
// setup step and the same count in words (colour is never the only signal); then how many addresses are on it, when it
// was checked and when Hoody checks it again by itself. Its sentences are the states the API names (docs: Domain states and DNS checks).
// A lost or paused domain has its own danger band and no plate; a realm-limited view (no records) none either.
import { Verdict, formatRelative, useStrings } from '@kit';
import { Surface } from '@kit/look';
import type { Domain } from '../../logic';
import mailStrings from '../../strings.en.json';
import { when } from '../common';
import lane from '../Lanes.module.css';
import strings from './Domains.strings.en.json';
import { segmentOf, stepRows, type StepId } from './summary';

const STEP_NAME: Record<StepId, 'domain.step.prove' | 'domain.step.sign' | 'domain.step.receive' | 'domain.step.send'> = {
  prove: 'domain.step.prove', sign: 'domain.step.sign', receive: 'domain.step.receive', send: 'domain.step.send',
};

/** `manage`: this view may press Check now (the last step's words name it only then). `addresses`: how many are on the
 *  domain; undefined says nothing about them (not read yet, the read failed, or it is too long to be read whole). */
export function DomainSummary({ d, manage, addresses }: { d: Domain; manage: boolean; addresses: number | undefined }) {
  const t = useStrings(strings);
  const tm = useStrings(mailStrings);
  if (d.reduced || d.state === 'lost' || d.state === 'suspended' || d.state === 'other') return null;
  const rows = stepRows(d);
  const failing = d.state === 'failing';
  const done = rows.filter((r) => r.state === 'done').length;
  const next = rows.findIndex((r) => r.state === 'now');
  const sentence =
    d.state === 'active' ? t('verdict.active')
    : d.state === 'pending_proof' ? t('verdict.proof')
    : d.state === 'review' ? tm('domain.review')
    : failing ? tm('domain.failing', { date: when(d.lastCheckAt ?? null) })
    // Verified: proved, setup not done. Mail arrives once the MX records are found; after that only signing is left.
    : d.mxState !== 'ok' ? tm('domain.verifiedBand')
    : d.dkimState !== 'ok' ? tm('domain.verifiedSignBand')
    : tm(manage ? 'domain.verifiedAllFound' : 'domain.verifiedAllFoundWait');
  const nextLine = next < 0 ? undefined : t(failing ? 'verdict.nextFix' : 'verdict.next', { n: next + 1, step: tm(STEP_NAME[rows[next]!.id]) });
  const checkMeta = [
    t('verdict.count', { done, total: rows.length }),
    addresses === undefined ? '' : t('addr.count', { count: addresses }),
    !failing ? `${t('checks.last')}: ${d.lastCheckAt ? formatRelative(d.lastCheckAt) : t('checks.never')}` : '',
    d.nextCheckAt && d.nextCheckAt > Date.now() ? `${t('checks.next')}: ${formatRelative(d.nextCheckAt)}` : '',
  ].filter((part) => part !== '');
  return (
    <Surface className={lane.plate}>
      <Verdict
        framed={false}
        label={t('verdict.label')}
        count={checkMeta}
        segments={rows.map((r) => segmentOf(r.state, failing))}
        next={nextLine}
      >
        {sentence}
      </Verdict>
    </Surface>
  );
}
