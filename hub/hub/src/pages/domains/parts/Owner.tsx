// A domain's owner on its Overview, and the owner-email confirmation: who owns it (the registry's record), the
// confirmation's state, and two changes. "Change owner" makes a saved contact the LEGAL owner: the new owner accepts the
// registration agreement, their email must be confirmed again, and unless the person opts out now the domain cannot move
// to another provider for 60 days; it needs the account password (and the two-step code, asked by core's prompt). While
// the API says such changes are not available yet (409 REGISTRANT_CHANGE_UNAVAILABLE) the drawer says so kindly and
// offers the address and phone instead. The same refusal with `reason` transfer_lock_opt_out means only the opt-out cannot
// be honoured (this domain's registry keeps the 60-day lock): nothing changed, the opt-out goes off, the change is open. "Update address" changes only the owner's address and phone (never the legal
// owner): it sends only the fields that changed.
//
// The confirmation email: "Send it again" asks the registry to resend it (at most once every 15 minutes); the Hub never
// opens the link itself, it says to open it in the email.
//
// WHOIS privacy: the owner's choice and where it stands ("On", being applied, "Off", not available for this domain). It
// never says what public WHOIS shows: only that the choice is saved, and that with it off the contact details may be
// shown. Turning it off sends a security email. A change whose answer was lost is held (Check again reads the domain).
import {
  Band, Button, ChoiceCards, CountryFlag, Drawer, Form, FormSection, HeldBand, PageLinkTo, SecretInput, Select, Stack, StateBody, StatusPill, Switch,
  TextField, hubLocale, useDrawerParam, useStrings, useWipeOn, type Tone,
} from '@kit';
import { hostEnv, sendProved } from '@core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { contactLimits, countryChoices, countryName, firstProblem, isCountryCode, mergeProblems, withoutOptionalPostcode } from '../contactChecks';
import { invalidate, useContacts, useMe, useRegistrant, useTlds, useWrite, type OwnerVars, type VerifySendVars, type WhoisPrivacyVars } from '../data';
import { links } from '../links';
import {
  addressChanges, addressFields, contactProblems, registrantShows, tldFor, type ContactField, type ContactFields, type Domain, type RegistrantAnswer, type RegistrantChange, type Verification, type WhoisPrivacy,
} from '../logic';
import strings from '../strings.en.json';
import { About } from './About';
import { AgreementBox } from './agreement';
import { RefusalBand, VERIFY_TONE, formatDay, heldFor, ofDomain, useAcceptance, useRefusal, verifyBand, type T } from './common';
import { Duo, PhoneField } from './ContactForm';

/** Owner-email states in which the address is where the confirmation went (else it is the address on record). */
const SENT_STATES: ReadonlySet<string | null> = new Set(['pending', 'unverified', 'suspended']);
/** States in which the confirmation can be sent again. */
export const RESENDABLE: ReadonlySet<string | null> = new Set(['pending', 'unverified', 'suspended']);

/** Show the registered owner, email verification, privacy and the available changes. */
export function OwnerSection({ d, unset }: { d: Domain; unset: string }) {
  const t = useStrings(strings);
  const [drawer, openDrawer, closeDrawer] = useDrawerParam('owner');
  const set = useWrite<OwnerVars, RegistrantAnswer | null>('registrantSet');
  // A change answered "confirming": the registry has it, the record shows it once confirmed (an owner, or an address).
  const [confirming, setConfirming] = useState<'owner' | 'address' | null>(null);
  // Only the send tells that the owner can't be changed yet; from then on the menu says so before the window opens.
  const [unavailable, setUnavailable] = useState(false);
  const v = d.verification;
  const pending = d.status === 'pending';
  // A registered domain, also in its grace period after expiry (the API takes owner and address changes then too).
  const live = d.status === 'active' || d.status === 'expired';
  const cc = d.registrant?.country ?? null;
  const ccName = countryName(cc, hubLocale());
  const country = cc
    ? [{ label: t('ov.country'), value: <CountryFlag code={cc}>{ccName}</CountryFlag> }]
    : [];
  // The address change answered "confirming": the fields it sent, so a read of the owner that shows them ends the banner.
  const [confirmingSent, setConfirmingSent] = useState<Readonly<Record<string, string | null>> | null>(null);
  const held = heldFor(set as never, ofDomain(d.name));
  const isAddress = (h: { identity: unknown }) => (h.identity as { op?: string } | null)?.op === 'address';
  // A held address change is proved by a read of the owner on record: that read stays mounted while it is held (a reload
  // or a closed drawer leaves no other one for Check again to read), and while an address change is being confirmed.
  const reg = useRegistrant(d.name, held.some(isAddress) || confirming === 'address');
  // An address change now applied (a later one answered so, a read proved a held one): no longer "being confirmed".
  const addressApplied = useCallback(() => {
    setConfirming((c) => (c === 'address' ? null : c));
    setConfirmingSent(null);
  }, []);
  // The latest change as read when "confirming" began: a change that was already over then (an earlier attempt) never
  // ends this one.
  const [changeAtStart, setChangeAtStart] = useState<RegistrantChange | null>(null);
  const [confirmingChangeId, setConfirmingChangeId] = useState<string | null>(null);
  const [addressNotApplied, setAddressNotApplied] = useState(false);
  useEffect(() => {
    if (confirming !== 'address' || !confirmingSent || !reg.data || reg.data.domain !== d.name) return;
    if (registrantShows(reg.data.registrant, confirmingSent)) return addressApplied();
    // The registry did not take it (the old address stays): the banner ends and says so.
    const latest = reg.data.latestChange ?? null;
    // The answer named its change: only that change ends it. Else a change already over when this began never does.
    const ours = confirmingChangeId !== null
      ? latest !== null && latest.id === confirmingChangeId
      : !(changeAtStart !== null && latest !== null && latest.id === changeAtStart.id && changeAtStart.state !== 'confirming');
    if (latest?.state === 'not_applied' && ours) {
      addressApplied();
      setAddressNotApplied(true);
    }
  }, [confirming, confirmingSent, reg.data, d.name, addressApplied, changeAtStart, confirmingChangeId]);
  const busy = held.length > 0 ? t('owner.waiting') : undefined;
  const verifyShown = verifyBand(t, d) !== null;
  const actions = live && d.mode !== 'through_hoody'
    ? {
        secondary: [
          { id: 'address', label: t('owner.address'), icon: 'pen' as const, opens: 'dialog' as const, ...(busy ? { disabledReason: busy } : {}), onPress: () => openDrawer('address') },
        ] as const,
        menu: [
          { id: 'owner', label: t('owner.change'), icon: 'account' as const, opens: true, ...(busy || unavailable ? { isDisabled: true, disabledReason: busy ?? t('owner.notYetTitle') } : {}), onAction: () => openDrawer('change') },
        ],
      }
    : undefined;
  const ownerItems = pending
    ? country
    : v === null
      ? [{ label: t('verify.status'), value: unset }, ...country]
      : [
          ...(d.registrant?.firstName || d.registrant?.lastName ? [{ label: t('owner.name'), value: `${d.registrant.firstName ?? ''} ${d.registrant.lastName ?? ''}`.trim() }] : []),
          ...(d.registrant?.organization ? [{ label: t('owner.org'), value: d.registrant.organization }] : []),
          { label: t('verify.status'), value: v.status === null ? unset : <StatusPill plain dot tone={VERIFY_TONE[v.status] as Tone}>{t(`verify.${v.status}`)}</StatusPill> },
          // The top owner-email band gives the masked recipient, and the deadline while it is still ahead; a paused
          // domain's band names no date, so the deadline stays here.
          ...(v.deadlineAt && (!verifyShown || v.status === 'suspended') ? [{ label: t('verify.deadline'), value: formatDay(v.deadlineAt) }] : []),
          ...(v.emailMasked && (!verifyShown || !SENT_STATES.has(v.status)) ? [{ label: SENT_STATES.has(v.status) ? t('verify.sentTo') : t('verify.onRecord'), value: v.emailMasked }] : []),
          ...country,
        ];
  return (
    // The registry may ask the owner to confirm their details by email, with no state of it reaching Hoody: said in place
    // of the usual note.
    <About
      sign="account"
      title={t('ov.owner')}
      line={[
        [d.registrant?.firstName, d.registrant?.lastName].filter(Boolean).join(' ') || d.registrant?.organization,
        // What is still to confirm goes before the address: the row has room for one of them.
        pending ? '' : v?.status && v.status !== 'verified' ? t(`verify.${v.status}`) : v?.emailMasked,
      ].filter(Boolean).join(', ') || (pending ? t('domain.pendingDetails') : unset)}
      facts={ownerItems}
      // Something the owner has to do may come by email: said on the page, not only behind the dots.
      why={!pending && v?.status === 'not_reported' && live ? t('verify.notReportedNote', { name: d.name }) : undefined}
      description={pending ? t('domain.pendingDetails') : v?.status === 'not_reported' && live ? t('verify.notReportedNote', { name: d.name }) : v?.status === 'verified' ? undefined : t('ov.ownerNote')}
      actions={actions}
    >
      {held.map((h) => (
        <HeldBand
          key={h.hold}
          text={t('held.owner', { name: d.name })}
          readOnly={false}
          onCheck={async () => {
            // A read proved a held address change: the record shows it, so an earlier "being confirmed" is over.
            if ((await set.check(h)) && isAddress(h)) addressApplied();
          }}
          onDismiss={() => set.stop(h)}
          overlayId="domains-owner-held-stop"
          inFlight={set.checking || set.running}
          dismissOnly={(h.identity as { op?: string } | null)?.op === 'owner'}
          attempt={h.hold}
        />
      ))}
      {confirming !== null ? (
        <Band tone="neutral" icon="hourglass" onDismiss={() => setConfirming(null)} /* noDetails: what the change answered, not a failed request */>
          {confirming === 'address' ? t('owner.addressConfirming') : t('owner.confirming')}
        </Band>
      ) : addressNotApplied ? (
        <Band tone="warn" icon="warn" onDismiss={() => setAddressNotApplied(false)} /* noDetails: what the registry answered later, not this page's request */>
          {t('owner.addressNotApplied')}
        </Band>
      ) : null}
      {actions && drawer === 'change' ? (
        <OwnerChangeDrawer
          d={d}
          write={set}
          onClose={closeDrawer}
          onAddress={() => openDrawer('address')}
          onConfirming={() => setConfirming('owner')}
          onUnavailable={() => setUnavailable(true)}
        />
      ) : null}
      {actions && drawer === 'address' ? (
        <AddressDrawer
          d={d}
          write={set}
          onClose={closeDrawer}
          onConfirming={(sent, changeId) => {
            setConfirming('address');
            setConfirmingSent(sent);
            setConfirmingChangeId(changeId);
            setChangeAtStart(reg.data?.latestChange ?? null);
            setAddressNotApplied(false);
          }}
          // A later address change applied at once: an earlier "confirming the new address" no longer holds.
          onApplied={addressApplied}
        />
      ) : null}
    </About>
  );
}

/** Make a saved contact the legal owner. */
function OwnerChangeDrawer({ d, write, onClose, onAddress, onConfirming, onUnavailable }: {
  d: Domain; write: ReturnType<typeof useWrite<OwnerVars, RegistrantAnswer | null>>; onClose: () => void; onAddress: () => void; onConfirming: () => void; onUnavailable: () => void;
}) {
  const t = useStrings(strings);
  const contacts = useContacts();
  const me = useMe();
  const askPassword = me.data?.hasPassword !== false;
  const [pick, setPick] = useState<string | null>(null);
  const [optOut, setOptOut] = useState(false);
  const [password, setPassword] = useState('');
  const [notYet, setNotYet] = useState(false);
  const [lockKept, setLockKept] = useState(false);
  const refusal = useRefusal();
  const wipe = useCallback(() => setPassword(''), []);
  useWipeOn(wipe);
  const saved = (contacts.data ?? []).filter((c) => c.details !== null);
  const chosen = pick ?? saved[0]?.id ?? null;
  // The owner's read names the agreement's address. That read failed: the sentence in words alone, as where none is named.
  const reg = useRegistrant(d.name);
  const agreementUrl = reg.data ? (reg.data.agreementUrl ?? null) : reg.error ? null : undefined;
  const { agreed, can: canAgree, accept } = useAcceptance({ owner: chosen === null ? null : `${chosen}@${saved.find((c) => c.id === chosen)?.updatedAt ?? ''}`, url: agreementUrl, settled: true, kept: write.running });
  const off = notYet ? t('owner.off.notYet')
    : chosen === null ? t('owner.off.contact')
      : !agreed ? t('owner.off.agree')
        : askPassword && password === '' && me.data?.hasPassword === true ? t('owner.off.password')
          : undefined;
  const save = async () => {
    if (off !== undefined || chosen === null) return;
    const r = await write.run({ domain: d.name, kind: 'legal', contactId: chosen, optOutLock: optOut, password: askPassword ? password : '' });
    setPassword('');
    if (r.outcome === 'done') {
      if ((r.data as RegistrantAnswer | null | undefined)?.changeStatus === 'confirming') onConfirming();
      return onClose();
    }
    // The registry keeps the 60-day lock: nothing changed; the opt-out goes off and the change can be sent without it.
    if (r.outcome === 'failed' && r.code === 'REGISTRANT_CHANGE_UNAVAILABLE' && r.refusalData?.reason?.[0] === 'transfer_lock_opt_out') {
      setOptOut(false);
      return setLockKept(true);
    }
    // Not available yet: said kindly, with the change that is (the address and phone).
    if (r.outcome === 'failed' && r.code === 'REGISTRANT_CHANGE_UNAVAILABLE') {
      onUnavailable();
      return setNotYet(true);
    }
    if (r.outcome === 'pending') return onClose();
    refusal.settle(t('owner.failed'), r);
  };
  return (
    <Drawer
      resizeKey="domains-owner"
      overlayId="domains-owner"
      size="md"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={t('owner.changeTitle', { name: d.name })}
      subtitle={notYet ? undefined : t('owner.warning')}
      dirty={!notYet && (agreed || pick !== null)}
      {...(write.running ? {} : { guardParams: ['owner'] })}
      busy={write.running}
      reason={notYet ? undefined : off}
      cancel={notYet ? t('close') : undefined}
      primary={
        notYet ? undefined : (
          <Button variant="primary" busy={write.running} isDisabled={off !== undefined} disabledReason={off} onPress={() => void save()}>
            {t('owner.change')}
          </Button>
        )
      }
    >
      {notYet ? (
        <StateBody
          state={{ kind: 'notHere', icon: 'account', title: t('owner.notYetTitle'), body: t('owner.notYet'), second: { id: 'owner-address', label: t('owner.address'), icon: 'pen', onPress: onAddress } }}
        />
      ) : (
        <Form layout="bare" busy={write.running} onSubmit={() => void save()}>
          <Stack gap={4}>
            {lockKept ? (
              <Band tone="neutral" icon="info" /* noDetails: nothing changed, the change is open again without the opt-out */>
                {t('owner.lockKept')}
              </Band>
            ) : null}
            <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
            <FormSection description={contacts.data !== undefined && saved.length === 0 ? t('owner.noContacts') : undefined}>
              {contacts.data !== undefined && saved.length === 0 ? <PageLinkTo href={links.contacts}>{t('owner.toContacts')}</PageLinkTo> : (
                <Select
                  label={t('owner.newOwnerLabel')}
                  options={saved.map((c) => ({ value: c.id, label: t('buy.owner.option', { label: c.label, who: [`${c.details!.firstName} ${c.details!.lastName}`.trim(), c.details!.organization, c.emailMasked ?? ''].filter((x) => x !== '').join(', ') }) }))}
                  value={chosen ?? undefined}
                  onChange={(v) => setPick(v)}
                  isDisabled={contacts.data === undefined}
                />
              )}
              <ChoiceCards<'lock' | 'optOut'>
                label={t('owner.lockChoiceLabel')}
                value={optOut ? 'optOut' : 'lock'}
                onChange={(v) => setOptOut(v === 'optOut')}
                isDisabled={write.running}
                options={[
                  { value: 'lock', name: t('owner.lockKeep'), line: t('owner.lockKeepLine') },
                  { value: 'optOut', name: t('owner.optOut'), line: t('owner.optOutLine'), isDisabled: lockKept },
                ]}
              />
            </FormSection>
            <FormSection>
              {askPassword ? (
                <SecretInput kind="current-password" label={t('code.password')} reveal={false} value={password} onChange={setPassword} />
              ) : null}
              <AgreementBox who="owner" url={agreementUrl} isSelected={agreed} onChange={accept} isDisabled={!canAgree} />
            </FormSection>
          </Stack>
        </Form>
      )}
    </Drawer>
  );
}

/** The fields an address change asks (never a legal-owner field). */
const ADDRESS_FIELDS: readonly ContactField[] = ['phone', 'address1', 'address2', 'city', 'state', 'postalCode', 'country'];

/** The owner's address and phone. */
function AddressDrawer({ d, write, onClose, onConfirming, onApplied }: {
  d: Domain; write: ReturnType<typeof useWrite<OwnerVars, RegistrantAnswer | null>>; onClose: () => void;
  /** `changeId`: the change the answer named (null when it names none). */
  onConfirming: (sent: Readonly<Record<string, string | null>>, changeId: string | null) => void; onApplied: () => void;
}) {
  const t = useStrings(strings);
  const locale = hubLocale();
  const countries = useMemo(() => countryChoices(locale), [locale]);
  const reg = useRegistrant(d.name);
  // What this domain's registration takes of the owner's details (plain letters, the postal code's shape): the held
  // domain's own rules on its owner read, else the catalogue row's (an ending since taken out of the catalogue has none).
  const ending = tldFor(d.name, useTlds().data)?.contactRules ?? null;
  const rules = reg.data?.rules ?? ending;
  const start = reg.data ? addressFields(reg.data.registrant) : null;
  const [typed, setTyped] = useState<ContactFields | null>(null);
  // What the form showed at the first edit: the change is what the person typed against it, so a later read of another
  // session's edit never turns into fields sent back.
  const [base, setBase] = useState<ContactFields | null>(null);
  const f = typed ?? start;
  const [shown, setShown] = useState(false);
  const refusal = useRefusal();
  // A country without postal codes (Hong Kong, the Emirates, …) needs none.
  const all = f ? mergeProblems(withoutOptionalPostcode(contactProblems(f), f), contactLimits(f, rules)) : {};
  const problems = Object.fromEntries(Object.entries(all).filter(([k]) => ADDRESS_FIELDS.includes(k as ContactField))) as typeof all;
  const fix = Object.keys(problems).length > 0;
  const focus = shown ? firstProblem(problems) : undefined;
  const changes = f && (base ?? start) ? addressChanges((base ?? start)!, f) : {};
  const dirty = Object.keys(changes).length > 0;
  const err = (k: ContactField): string | undefined => {
    const p = shown ? problems[k] : undefined;
    return p ? t(p.key as never, p.vars) : undefined;
  };
  const onField = (k: ContactField) => (v: string) => {
    if (!f) return;
    if (!typed) setBase(f);
    // From the latest typed fields: two edits in one render both stay.
    setTyped((cur) => ({ ...(cur ?? f), [k]: v }));
  };
  const off = !f ? t('owner.off.reading') : !dirty ? t('contact.noChanges') : undefined;
  const save = async () => {
    if (off !== undefined) return;
    setShown(true);
    if (fix) return;
    const r = await write.run({ domain: d.name, kind: 'address', changes });
    // Confirming with the registry: the record still shows the old address until it is done, and the section says so.
    const status = r.outcome === 'done' ? (r.data as RegistrantAnswer | null | undefined)?.changeStatus : undefined;
    if (status === 'confirming') onConfirming(changes, (r.data as RegistrantAnswer | null | undefined)?.changeId ?? null);
    if (status === 'applied') onApplied();
    // May have gone through: a read that proves it (the record shows these fields) means it applied.
    if (r.outcome === 'pending' && r.hold) {
      void sendProved(r.hold).then((proved) => {
        if (proved) onApplied();
      });
    }
    if (r.outcome === 'done' || r.outcome === 'pending') return onClose();
    refusal.settle(t('owner.addressFailed'), r);
  };
  return (
    <Drawer
      resizeKey="domains-address"
      overlayId="domains-address"
      size="md"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={t('owner.addressTitle', { name: d.name })}
      subtitle={t('owner.addressSub')}
      dirty={dirty}
      {...(write.running ? {} : { guardParams: ['owner'] })}
      busy={write.running}
      reason={off ?? (shown && fix ? t('contact.fixFields') : undefined)}
      primary={
        <Button variant="primary" busy={write.running} isDisabled={off !== undefined} disabledReason={off} onPress={() => void save()}>
          {t('renew.save')}
        </Button>
      }
    >
      <Form layout="bare" busy={write.running} onSubmit={() => void save()}>
        <Stack gap={4}>
          <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
          {reg.error ? (
            <Band tone="warn" icon="warn" error={reg.error} actions={<Button size="sm" variant="secondary" icon="reload" busy={reg.isFetching} onPress={() => void reg.refetch()}>{t('tryAgain')}</Button>}>
              {t('owner.readFailed')}
            </Band>
          ) : null}
          {f ? (
            <>
              <FormSection title={t('contact.g.reach')}>
                <PhoneField value={f.phone} onChange={onField('phone')} country={f.country} errorMessage={err('phone')} problem={shown ? problems.phone : undefined} focusOnError={focus === 'phone'} />
              </FormSection>
              <FormSection title={t('contact.g.address')}>
                <TextField label={t('contact.f.address1')} autoComplete="address-line1" value={f.address1} onChange={onField('address1')} errorMessage={err('address1')} focusOnError={focus === 'address1'} />
                <TextField label={t('contact.f.address2')} autoComplete="address-line2" value={f.address2} onChange={onField('address2')} errorMessage={err('address2')} focusOnError={focus === 'address2'} />
                <Duo>
                <TextField label={t('contact.f.city')} autoComplete="address-level2" value={f.city} onChange={onField('city')} errorMessage={err('city')} focusOnError={focus === 'city'} />
                <TextField label={t('contact.f.state')} autoComplete="address-level1" value={f.state} onChange={onField('state')} errorMessage={err('state')} focusOnError={focus === 'state'} />
                <TextField label={t('contact.f.postalCode')} autoComplete="postal-code" value={f.postalCode} onChange={onField('postalCode')} errorMessage={err('postalCode')} focusOnError={focus === 'postalCode'} />
                <Select label={t('contact.f.country')} options={countries} maxRows={countries.length} value={isCountryCode(f.country) ? f.country.trim().toUpperCase() : undefined} onChange={onField('country')} errorMessage={err('country')} />
                </Duo>
              </FormSection>
            </>
          ) : null}
        </Stack>
      </Form>
    </Drawer>
  );
}

/** WHOIS privacy in words: the choice and where it stands, never what public WHOIS shows. */
export function privacyWords(t: T, p: WhoisPrivacy): string {
  if (p.status === 'unavailable') return t('privacy.unavailable');
  if (p.enabled === null || p.status === null || p.status === 'other') return t('notYet');
  if (p.status === 'updating') return p.enabled ? t('privacy.updatingOn') : t('privacy.updatingOff');
  return p.enabled ? t('privacy.on') : t('privacy.off');
}

/** A domain's WHOIS privacy: the row, and the switch (a drawer) while the domain is registered and offers it. */
export function PrivacySection({ d }: { d: Domain }) {
  const t = useStrings(strings);
  const [open, openDrawer, closeDrawer] = useDrawerParam('privacy');
  const write = useWrite<WhoisPrivacyVars, WhoisPrivacy | null>('whoisPrivacy');
  const held = heldFor(write as never, ofDomain(d.name));
  const p = d.whoisPrivacy;
  // The web row says it all in its line: no details behind the dots.
  const web = hostEnv().browserPage === true;
  if (p === null) return null;
  const live = d.status === 'active' || d.status === 'expired';
  const offered = live && p.status !== 'unavailable' && p.enabled !== null;
  const actions = offered
    ? { secondary: [{ id: 'privacy', label: t('privacy.change'), icon: 'eye-off' as const, opens: 'dialog' as const, ...(held.length > 0 ? { disabledReason: t('privacy.waiting') } : {}), onPress: () => openDrawer('1') }] as const }
    : undefined;
  return (
    <About sign="shield" title={t('privacy.title')} line={privacyWords(t, p)} actions={actions} facts={web ? [] : [{ label: t('privacy.label'), value: privacyWords(t, p) }]}>
      {held.map((h) => (
        <HeldBand
          key={h.hold}
          text={t('held.privacy', { name: d.name })}
          readOnly={false}
          onCheck={() => write.check(h)}
          onDismiss={() => write.stop(h)}
          overlayId="domains-privacy-held-stop"
          inFlight={write.checking || write.running}
          attempt={h.hold}
        />
      ))}
      {offered && open ? <PrivacyDrawer d={d} on={p.enabled === true} write={write} onClose={closeDrawer} /> : null}
    </About>
  );
}

/** WHOIS privacy on or off. Off says, before Save, that the contact details may then be shown and a security email goes
 *  out. A refusal keeps the drawer open and says why; a lost answer closes it (the section's band has Check again). */
function PrivacyDrawer({ d, on: start, write, onClose }: { d: Domain; on: boolean; write: ReturnType<typeof useWrite<WhoisPrivacyVars, WhoisPrivacy | null>>; onClose: () => void }) {
  const t = useStrings(strings);
  const [on, setOn] = useState(start);
  const refusal = useRefusal();
  const dirty = on !== start;
  const off = !dirty ? t('contact.noChanges') : undefined;
  const save = async () => {
    if (off !== undefined) return;
    const r = await write.run({ domain: d.name, on, domainId: d.id });
    if (r.outcome === 'done' || r.outcome === 'pending') return onClose();
    // Not offered (or refused for good): the domain is read again, so the section shows where privacy stands now.
    if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_ACTION_NOT_OFFERED') {
      void invalidate(['domain', 'domains']);
      // Refused this time (the earlier setting stays), else not offered for this domain.
      return refusal.show({ title: t('privacy.failed'), r, text: r.refusalData?.reason?.[0] === 'whois_privacy_refused' ? t('privacy.refusedStays') : t('privacy.notOffered') });
    }
    refusal.settle(t('privacy.failed'), r);
  };
  return (
    <Drawer
      resizeKey="domains-privacy"
      overlayId="domains-privacy"
      size="sm"
      height="fit"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={t('privacy.drawerTitle', { name: d.name })}
      dirty={dirty}
      {...(write.running ? {} : { guardParams: ['privacy'] })}
      busy={write.running}
      reason={off}
      primary={
        <Button variant="primary" busy={write.running} isDisabled={off !== undefined} disabledReason={off} onPress={() => void save()}>
          {t('renew.save')}
        </Button>
      }
    >
      <Form layout="bare" busy={write.running} onSubmit={() => void save()}>
        <Stack gap={4}>
          <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
          <FormSection>
            <Switch label={t('privacy.switch')} isSelected={on} onChange={setOn} description={on ? t('privacy.onNote') : t('privacy.offNote')} />
          </FormSection>
        </Stack>
      </Form>
    </Drawer>
  );
}

/** "Send it again" on the owner-email band: the registry sends the confirmation once more (at most once every 15
 *  minutes). Sent: one line says where it went and that the link opens from the email. A lost answer is held with only
 *  Stop tracking (a resend shows nowhere a read can see). The page draws the button and the bands in its banner. */
export function useVerifyResend(d: Domain) {
  const t = useStrings(strings);
  const send = useWrite<VerifySendVars, Verification | null>('verifySend');
  const refusal = useRefusal();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const held = heldFor(send as never, ofDomain(d.name));
  const can = (d.status === 'active' || d.status === 'expired') && RESENDABLE.has(d.verification?.status ?? null);
  const press = async () => {
    const r = await send.run({ domain: d.name });
    if (r.outcome === 'done') {
      refusal.clear();
      return setSentTo((r.data as Verification | null | undefined)?.emailMasked ?? d.verification?.emailMasked ?? '');
    }
    refusal.settle(t('verify.resendFailed'), r);
  };
  return { can, press, send, held, sentTo, clearSent: () => setSentTo(null), refusal };
}
