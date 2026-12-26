// The Bot's address as the link read proves it, and, only while something is still to do, the steps to share the Bot. Once
// the link is on and a key works there is nothing left to do, so no step is drawn: the address, its state and who may use it.
// Copying an address never proves it was shared.
import { CopyButton, Facts, Icon, PageLinkTo, RowNote, StateRow, useStrings, type Fact, type Tone } from '@kit';
import type { ReactNode } from 'react';
import type { BotLink, LinkOffer } from '../../data';
import { LINK_TONE, previewUrl, propagationBusy } from '../../logic';
import strings from '../../strings.en.json';
import type { LinkReadyState } from '../LinkReady';
import l from '../link.module.css';
import words from './Link.strings.en.json';
import { linkApplying, linkUnsure, visitorsOf } from './visitors';

interface Props {
  link: BotLink | null;
  address?: string;
  offer?: LinkOffer;
  loading?: boolean;
  active?: number;
  checking?: boolean;
  checkingKeys?: boolean;
  fresh?: boolean;
  readyState?: LinkReadyState;
  /** The Copy button has room for its words. */
  wide?: boolean;
  action?: ReactNode;
}

interface StepLine {
  title: string;
  state: ReactNode;
  done: boolean;
}

/** The public link's address row (state, frozen reason with its Support link, who may use it) and the steps still open. */
export function LinkSetup({ link, address, offer, loading = false, active = 0, checking, checkingKeys, fresh, readyState, wide = false, action }: Props) {
  const t = useStrings(strings);
  const w = useStrings(words);
  const preview = !link && !loading && offer && offer.door !== 'off' && offer.suggestedLabel ? previewUrl('', offer.zone, offer.suggestedLabel) : '';
  const applying = link !== null && linkApplying(link, fresh);
  const check = link !== null && linkUnsure(link, checking);
  const enabled = link?.status === 'active' && link.ownerEnabled;
  // The address status, lasting while the link is on and open to visitors: online, getting ready or not working, as the
  // API's own check of the link says (LinkReady). Nothing of the address when it cannot say.
  const addrPending = readyState?.kind === 'pending';
  const addrProblem = readyState?.kind === 'failed' || readyState?.kind === 'stalled';
  const addrWorking = readyState?.kind === 'ready' || readyState?.kind === 'live';
  const missingAddr = Boolean(link && !address);
  const frozen = link?.status === 'frozen';

  const state: { text: string; tone: Tone; live?: boolean } = !link ? { text: loading ? w('loading') : t('link.none'), tone: 'neutral' }
    : missingAddr ? { text: w('problem'), tone: 'warn' }
    : addrProblem ? { text: w('notWorking'), tone: 'warn' }
    : addrPending ? { text: w('gettingReady'), tone: 'info', live: true }
    : addrWorking ? { text: w('working'), tone: 'ok' }
    : { text: link.status === 'active' ? w('on') : link.status === 'disabled' ? w('off') : t(`link.status.${link.status}`), tone: LINK_TONE[link.status] };
  // A change of the link on its way, or one whose outcome is to be checked, beside the state.
  const change = !enabled ? '' : check ? w('check') : applying ? w('applying') : '';

  const facts: Fact[] = [];
  if (link) {
    // Who may use it is the card head's quiet line once everything stands; until then this says what is still in the way.
    const visitors = visitorsOf(link, { active, checking, checkingKeys, fresh });
    if (visitors !== 'open') {
      const says = { off: t('link.visitors.off'), waiting: w('visitorsWaiting'), checking: w('visitorsChecking'), noKeys: w('visitorsNoKeys') };
      facts.push({ label: t('linkGlance.visitors'), value: says[visitors] });
    }
    if (link.propagation && propagationBusy(link.propagation)) {
      const { succeeded, targets } = link.propagation;
      facts.push({ label: t('linkGlance.change'), value: t('link.propagating', { done: succeeded, total: targets, count: targets }) });
    }
  }

  const keyStep = !link ? w('needsLink') : checkingKeys ? w('check') : !link.keysKnown ? w('unknown')
    : active ? w('active', { count: active }) : w(link.keys.length ? 'noActive' : 'todo');
  const steps: StepLine[] = [
    { title: w('step.link'), state: action ?? (enabled ? w('done') : w('blocked')), done: enabled },
    { title: w('step.key'), state: keyStep, done: !checkingKeys && link?.keysKnown === true && active > 0 },
    { title: w('step.address'), state: !link || active === 0 ? w('needsKey') : enabled ? w('private') : w('linkOff'), done: false },
  ];
  // Something for the person to do here: no link yet, a link they turned off, visitors they turned off, or no key that works.
  const toDo = !loading && (!link || link.status === 'disabled' || (enabled && !link.visitors) || (link.keysKnown && active === 0));
  const next = steps.findIndex((x) => !x.done);

  const support = <PageLinkTo page="support" href="/support" variant="inline">{t('link.contactSupport')}</PageLinkTo>;
  const says = (readyState?.kind === 'live' || readyState?.kind === 'fresh' || addrPending) && readyState?.text ? readyState.text : '';

  return (
    <div className={l.setup}>
      <div className={l.address}>
        <StateRow
          icon="link"
          name={address ? <bdi dir="ltr" className={l.url} data-bot-address="">{address}</bdi> : w(preview ? 'preview' : 'address')}
          state={state.text}
          tone={state.tone}
          live={state.live}
          facts={[change]}
        />
        {address && <CopyButton size="md" {...(wide ? { variant: 'secondary' as const, withLabel: true } : {})} text={address} label={w('copy')} />}
      </div>
      <div className={l.notes}>
        {frozen && (
          <div className={l.note}>
            <RowNote>{link.statusReason ? `${link.statusReason} ${t('linkGlance.frozenNext')}` : t('linkGlance.frozenNext')}</RowNote>
            {support}
          </div>
        )}
        {addrProblem && readyState?.text && <div className={l.note}><RowNote>{readyState.text}</RowNote>{support}</div>}
        {preview && offer?.zoneFrom === 'platform' ? (
          // One paragraph: the example is part of the sentence, never the bare address.
          <p><RowNote>{t('link.exampleLead')} <bdi>{t('link.platformPreview', { url: preview })}</bdi></RowNote></p>
        ) : preview && <bdi dir="ltr" className={l.endpoint}>{preview}</bdi>}
        {!link && !loading && !preview && (!offer || offer.door === 'ready') && <RowNote>{t('link.noZone')}</RowNote>}
        {missingAddr && <RowNote>{t('link.any.noAddress')}</RowNote>}
        {says && <RowNote>{says}</RowNote>}
        {facts.length > 0 && <Facts items={facts} layout="line" />}
      </div>
      {toDo && (
        <ol className={l.steps} aria-label={w('steps')}>
          {steps.map((x, i) => (
            <li key={x.title} className={l.step} data-step={x.done ? 'done' : i === next ? 'next' : 'later'}>
              {x.done ? <Icon name="check" size="lg" className={l.stepMark} /> : <span className={l.stepMark} aria-hidden="true">{i + 1}</span>}
              <div>
                <div className={l.stepTitle}>{x.title}</div>
                <div className={l.stepState}>{typeof x.state === 'string' ? <bdi>{x.state}</bdi> : x.state}</div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
