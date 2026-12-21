// The path reports what the link read proves. Copying an address never proves it was shared.
import { CopyButton, Facts, Icon, PageLinkTo, RowNote, StatusPill, TextButton, focusSection, useStrings, type Fact } from '@kit';
import type { ReactNode } from 'react';
import type { BotLink, LinkOffer } from '../../data';
import { KEYS_MAX, LINK_TONE, previewUrl, propagationBusy } from '../../logic';
import strings from '../../strings.en.json';
import type { LinkReadyState } from '../LinkReady';
import l from '../link.module.css';
import words from './Link.strings.en.json';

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
  action?: ReactNode;
}

function Step({ n, title, state, done = false }: { n: number; title: string; state: ReactNode; done?: boolean }) {
  return (
    <li className={l.step}>
      <b className={l.number} aria-hidden="true">{n}</b>
      <div className={l.instruction}>
        <b className={l.stepTitle}>{title}</b>
        <div className={done ? l.complete : l.progress}>
          {done && <Icon name="check" size="sm" />}
          {typeof state === 'string' ? <bdi>{state}</bdi> : state}
        </div>
      </div>
    </li>
  );
}

/** Public link header, unified status (including frozen reason + Support link at the top), and 3-step sharing path. */
export function LinkSetup({ link, address, offer, loading, active = 0, checking, checkingKeys, fresh, readyState, action }: Props) {
  const t = useStrings(strings);
  const w = useStrings(words);
  const preview = !link && !loading && offer && offer.door !== 'off' && offer.suggestedLabel ? previewUrl('', offer.zone, offer.suggestedLabel) : '';
  const applying = link && (fresh || propagationBusy(link.propagation));
  const check = checking || link?.propagation?.state === 'failed' || link?.propagation?.state === 'unknown';
  const enabled = link?.status === 'active' && link.ownerEnabled;
  // The address status beside the address, lasting while the link is on and open to visitors: online, getting ready or
  // not working, as the API's own check of the link says (LinkReady). Nothing of the address when it cannot say.
  const addrPending = readyState?.kind === 'pending';
  const addrProblem = readyState?.kind === 'failed' || readyState?.kind === 'stalled';
  const addrWorking = readyState?.kind === 'ready' || readyState?.kind === 'live';
  const missingAddr = Boolean(link && !address);
  const frozen = link?.status === 'frozen';
  const frozenText = frozen ? (link.statusReason ? `${link.statusReason} ${t('linkGlance.frozenNext')}` : t('linkGlance.frozenNext')) : '';

  const first = !enabled ? w('blocked')
    : check ? w('check') : applying ? w('applying') : w('done');
  const second = !link ? w('needsLink') : checkingKeys ? w('check') : !link.keysKnown ? w('unknown')
    : active ? w('active', { count: active }) : w(link.keys.length ? 'noActive' : 'todo');

  const gateBlocked: ReactNode = !link ? w('needsKey')
    : missingAddr ? w('unavailable')
    : !enabled ? (link.status === 'disabled' ? w('linkOff') : t(`link.status.${link.status}`))
    : addrProblem && readyState?.text ? (
      <span className={l.stepNote}>
        <span>{readyState.text}</span>
        <PageLinkTo page="support" href="/support" variant="inline">{t('link.contactSupport')}</PageLinkTo>
      </span>
    )
    : addrPending && readyState?.text ? readyState.text
    : null;
  const readyBlocked: ReactNode = check || checkingKeys ? w('check')
    : applying ? w('applying')
    : !link?.visitors ? w('private')
    : !link.keysKnown ? w('unknown')
    : !active ? w('needsKey')
    : null;
  const blocked = gateBlocked ?? readyBlocked;

  const statusPill = link ? (
    missingAddr ? (
      <StatusPill tone="warn" dot wrap>{w('problem')}</StatusPill>
    ) : addrProblem ? (
      <StatusPill tone="warn" dot wrap>{w('notWorking')}</StatusPill>
    ) : addrPending ? (
      <StatusPill tone="info" dot live wrap>{w('gettingReady')}</StatusPill>
    ) : addrWorking ? (
      <StatusPill tone="ok" dot wrap>{w('working')}</StatusPill>
    ) : (
      <StatusPill tone={LINK_TONE[link.status]} dot wrap>
        {link.status === 'active' ? w('on') : link.status === 'disabled' ? w('off') : t(`link.status.${link.status}`)}
      </StatusPill>
    )
  ) : (
    <StatusPill wrap>{loading ? w('loading') : t('link.none')}</StatusPill>
  );

  const details: Fact[] = [];
  if (link) {
    const count = link.keys.length;
    details.push({
      label: t('linkGlance.keys'),
      value: link.keysKnown ? t('linkGlance.keysValue', { count, max: KEYS_MAX }) : t('linkGlance.cantTell'),
      meter: link.keysKnown ? { value: (Math.min(count, KEYS_MAX) / KEYS_MAX) * 100, label: t('linkGlance.keysMeter', { count, max: KEYS_MAX }) } : undefined,
    });
    details.push({
      label: t('linkGlance.visitors'),
      value: !link.visitors ? t('link.visitors.off') : !enabled ? w('visitorsWaiting')
        : check || applying || checkingKeys || !link.keysKnown ? w('visitorsChecking')
        : active === 0 ? w('visitorsNoKeys') : t('link.visitors.on'),
    });
    if (link.propagation && propagationBusy(link.propagation)) {
      const { succeeded, targets } = link.propagation;
      details.push({ label: t('linkGlance.change'), value: t('link.propagating', { done: succeeded, total: targets, count: targets }) });
    }
  }

  return (
    <div className={l.setup}>
      <div className={l.banner}>
        <div className={l.caption}>
          <Icon name="link" />
          <b>{w(preview ? 'preview' : 'address')}</b>
          {statusPill}
        </div>
        {address && <CopyButton className={l.copy} size="md" variant="secondary" withLabel text={address} label={w('copy')} />}
        {frozen && (
          <div className={l.bannerNote}>
            <RowNote>{frozenText}</RowNote>
            <PageLinkTo page="support" href="/support" variant="inline">{t('link.contactSupport')}</PageLinkTo>
          </div>
        )}
        {preview && offer?.zoneFrom === 'platform' ? (
          // One paragraph: the example is part of the sentence, never the bare address.
          <p className={l.caveat}><RowNote>{t('link.exampleLead')} <bdi>{t('link.platformPreview', { url: preview })}</bdi></RowNote></p>
        ) : (address || preview) && <bdi dir="ltr" className={l.url}>{address || preview}</bdi>}
        {!link && !loading && !preview && (!offer || offer.door === 'ready') && <div className={l.caveat}><RowNote>{t('link.noZone')}</RowNote></div>}
        {missingAddr && <div className={l.caveat}><RowNote>{t('link.any.noAddress')}</RowNote></div>}
        {(readyState?.kind === 'live' || readyState?.kind === 'fresh') && readyState.text && (
          <div className={l.caveat}><RowNote>{readyState.text}</RowNote></div>
        )}
      </div>
      <ol className={l.steps} aria-label={w('steps')}>
        <Step n={1} title={w('step.link')} state={action ?? first} done={enabled && !applying && !check} />
        <Step n={2} title={w('step.key')} state={second} done={!checkingKeys && link?.keysKnown && active > 0} />
        <Step n={3} title={w('step.address')} state={blocked ?? (
          <TextButton literal icon="arrow-down" onPress={() => focusSection('bot-link-addresses')}>{w('choose')}</TextButton>
        )} />
      </ol>
      {details.length > 0 && <div className={l.details}><Facts items={details} layout="line" /></div>}
    </div>
  );
}
