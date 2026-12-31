// Billing > Documents: the billing details editor, in place in their card (?details=edit). The draft lives here only (never stored); a save
// sends only what changed, against the revision the drawer opened on, with its own change reference. A revision that moved
// meanwhile (another tab, another device) is a conflict, never an overwrite: the drawer compares the details saved now with
// the draft, and the person either takes the saved details or keeps their changes over them (only the fields they changed;
// another writer's other fields stay). Save is off while the details are read again; a read that fails or shows no newer
// revision compares nothing and offers Try again, which only reads. A save whose answer is lost
// closes the drawer and becomes the view's held band (Check again reads; never resent).
import { FormPick } from '../parts/FormPick';
import { FormTiles } from '../parts/FormTiles';
import { Band, Button, Facts, Form, FormSection, LeaveGuard, MoreSettings, Row, RowNote, Stack, TextField, flagged, hubLocale, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import strings from '../strings.en.json';
import { kitSpeaks, useSaveProfile } from './data';
import {
  COUNTRY_CODES, type Draft, type FieldProblem, type ProfileField, type ProfileView, PROFILE_MAX,
  compareDraft, draftOf, draftProblems, newChangeRef, saveBody,
} from './logic';

const names = new Map<string, Intl.DisplayNames | null>();
function countryName(code: string, locale: string): string {
  if (!names.has(locale)) {
    try {
      names.set(locale, new Intl.DisplayNames([locale], { type: 'region' }));
    } catch {
      names.set(locale, null);
    }
  }
  try {
    return names.get(locale)?.of(code) ?? code;
  } catch {
    return code;
  }
}

/** Every country as a choice, "Portugal (PT)" in the Hub's language with its flag, sorted by name. */
export function countryChoices(locale: string): { value: string; label: string }[] {
  return COUNTRY_CODES.map((c) => ({ value: c, name: `${countryName(c, locale)} (${c})` }))
    .sort((a, b) => a.name.localeCompare(b.name, locale))
    .map(({ value, name }) => ({ value, label: flagged(value, name) }));
}

/** A country's name for a summary ("Portugal"), else its code. */
export const countryLabel = (code: string): string => countryName(code, hubLocale());

const FIELD_KEY = {
  buyer_type: 'doc.f.buyer_type', legal_name: 'doc.f.legal_name', attention: 'doc.f.attention', address_line1: 'doc.f.address_line1',
  address_line2: 'doc.f.address_line2', city: 'doc.f.city', region: 'doc.f.region', postal_code: 'doc.f.postal_code',
  country_code: 'doc.f.country_code', tax_id: 'doc.f.tax_id', invoice_email: 'doc.f.invoice_email',
} as const satisfies Record<ProfileField, string>;
const PROBLEM_KEY = { required: 'doc.problem.required', tooLong: 'doc.problem.tooLong', invalid: 'doc.problem.invalid' } as const satisfies Record<FieldProblem, string>;

export interface ProfileDrawerProps {
  /** The billing details as last read (the drawer opens on them; a later read is what a conflict compares with). */
  view: ProfileView;
  onClose: () => void;
  /** Reads the billing details again (after a conflict): what the read answered, and whether it failed. */
  onReload: () => Promise<{ data: ProfileView | undefined; isError: boolean; error: unknown }>;
  /** A reason nothing may be saved now (a save already held, a suspended account); none: saving is open. */
  off?: string;
}

export function ProfileDrawer({ view, onClose, onReload, off }: ProfileDrawerProps) {
  const t = useStrings(strings);
  const save = useSaveProfile();
  // The revision the draft is made against: the one the drawer opened on, until the person settles a conflict.
  const [base, setBase] = useState<ProfileView>(view);
  const [draft, setDraft] = useState<Draft>(() => draftOf(view.profile));
  const [shown, setShown] = useState(false);
  const [conflict, setConflict] = useState<ProfileView | null>(null);
  const [failed, setFailed] = useState<{ error: unknown; code?: string } | null>(null);
  // After a refused save: the revision it was refused against while the details are read again (Save is off), and a read
  // that failed or showed no newer revision (Save stays off; Try again only reads).
  const [refusedAt, setRefusedAt] = useState<number | null>(null);
  const [reloading, setReloading] = useState(false);
  const [reloadFailed, setReloadFailed] = useState<{ error: unknown } | null>(null);
  // The fields the person changed: Keep my changes lays only these over the details saved now.
  const [touched, setTouched] = useState<ReadonlySet<ProfileField>>(() => new Set());
  const countries = useMemo(() => countryChoices(hubLocale()), []);
  const problems = draftProblems(draft);
  const dirty = compareDraft(base.profile, draft).length > 0;
  // Save stays pressable while fields have problems (a press names them); it is off only when nothing could be sent.
  const blocked = off ?? (reloading ? t('doc.profile.reading') : reloadFailed ? t('doc.profile.failed') : conflict ? t('doc.edit.resolveFirst') : !dirty ? t('doc.edit.nothing') : undefined);
  const set = (f: ProfileField) => (v: string) => {
    setDraft((d) => ({ ...d, [f]: f === 'country_code' || f === 'buyer_type' ? v : v.slice(0, PROFILE_MAX[f] + 40) }));
    setTouched((s) => (s.has(f) ? s : new Set(s).add(f)));
    setFailed(null);
  };
  const err = (f: ProfileField): string | undefined => (shown && problems[f] ? t(PROBLEM_KEY[problems[f]!], { max: PROFILE_MAX[f] }) : undefined);
  const first = shown ? (Object.keys(problems)[0] as ProfileField | undefined) : undefined;
  const reason = blocked ?? (shown && Object.keys(problems).length ? t('doc.edit.fixFields') : undefined);

  const onSave = async () => {
    setShown(true);
    if (blocked || Object.keys(problems).length) return;
    const b = saveBody(base, draft, newChangeRef());
    if (!b) return;
    const r = await save.run({ body: b });
    if (r.outcome === 'done' || r.outcome === 'pending') {
      setSaved(true);
      // The card behind the form shows what was read last: it is read again first, so the old details never come back.
      if (r.outcome === 'done') await onReload().catch(() => undefined);
      return onClose();
    }
    if (r.code === 'BILLING_PROFILE_CHANGED') {
      // Someone else saved since: read the details now and compare; nothing is sent again by itself. Save is off from here
      // (the same tick the send settled) until that read settles.
      setRefusedAt(base.version);
      return reload(base.version);
    }
    if (!r.cancelled) setFailed({ error: r.error ?? r, ...(r.code !== undefined ? { code: r.code } : {}) });
  };

  // Reads the details again (GET only). Only a fresh read of a newer revision than the refused one is compared; a failed
  // read, or one still at that revision, keeps Save off with Try again.
  const reload = async (refused: number) => {
    setReloading(true);
    setReloadFailed(null);
    try {
      const now = await onReload();
      if (now.isError || !now.data || now.data.version <= refused) return setReloadFailed({ error: now.isError ? now.error : undefined });
      setRefusedAt(null);
      setConflict(now.data);
    } catch (e) {
      setReloadFailed({ error: e });
    } finally {
      setReloading(false);
    }
  };

  const keepMine = () => {
    if (!conflict) return;
    // The details saved now, with only the fields this person changed laid over them: another writer's change to a field
    // this person never touched is kept, never undone.
    const next = draftOf(conflict.profile);
    for (const f of touched) next[f] = draft[f];
    setBase(conflict);
    setDraft(next);
    setConflict(null);
  };
  const takeSaved = () => {
    if (!conflict) return;
    setBase(conflict);
    setDraft(draftOf(conflict.profile));
    setTouched(new Set());
    setConflict(null);
  };
  const company = draft.buyer_type === 'company';
  // Opened by a press or a link: the first field to fill in has the keyboard.
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => box.current?.querySelector<HTMLInputElement>('input:not([type=radio])')?.focus(), []);
  // Saved: nothing is left to lose, so the way out asks nothing.
  const [saved, setSaved] = useState(false);

  return (
    <div ref={box} role="group" aria-label={t(base.profile ? 'doc.edit.title' : 'doc.edit.titleNew')} data-details-form="">
      <LeaveGuard active={dirty && !saved} saving={save.running} params={['details', 'view']} />
      <Form layout="bare" busy={save.running || saved} onSubmit={() => void onSave()}>
        <Stack gap={4}>
          {conflict || failed ? (
            // One notice: a revision conflict (its comparison follows) or a save the API refused.
            <Band
              tone={conflict ? 'warn' : 'danger'}
              /* noDetails: a revision conflict is no failed request (its comparison follows); a refused save passes its error */
              error={conflict ? undefined : failed?.error}
              actions={
                conflict ? (
                  <>
                    <Button size="sm" variant="secondary" onPress={takeSaved}>{t('doc.conflict.takeSaved')}</Button>
                    <Button size="sm" variant="ghost" onPress={keepMine}>{t('doc.conflict.keepMine')}</Button>
                  </>
                ) : undefined
              }
            >
              {conflict ? t('doc.conflict.text') : kitSpeaks(failed?.code) ? undefined : t(failed?.code === 'BILLING_PROFILE_INVALID' ? 'doc.edit.invalid' : 'doc.edit.failed')}
            </Band>
          ) : reloadFailed ? (
            // The details moved and could not be read again: nothing to compare yet, nothing sent; Try again only reads.
            <Band
              tone="warn"
              /* noDetails: a read that answered no newer revision is no failed request; a failed read passes its error */
              error={reloadFailed.error}
              actions={
                <Button size="sm" variant="secondary" icon="reload" busy={reloading} onPress={() => void (refusedAt !== null ? reload(refusedAt) : undefined)}>
                  {t('action.tryAgain')}
                </Button>
              }
            >
              {t('doc.profile.failed')}
            </Band>
          ) : null}
          {conflict ? (
            <Facts
              label={t('doc.conflict.compare')}
              items={compareDraft(conflict.profile, draft).map((c) => ({
                label: t(FIELD_KEY[c.field]),
                value: t('doc.conflict.pair', { saved: c.saved || t('doc.none'), yours: c.yours || t('doc.none') }),
                wide: true,
              }))}
            />
          ) : null}
          <FormSection title={t('doc.edit.g.identity')}>
            <FormTiles
              label={t('doc.f.buyer_type')}
              showLabel
              options={[{ value: 'company', name: t('doc.buyer.company') }, { value: 'individual', name: t('doc.buyer.individual') }]}
              value={draft.buyer_type === 'individual' ? 'individual' : 'company'}
              onChange={set('buyer_type')}
            />
            <TextField label={t(company ? 'doc.f.legal_name' : 'doc.f.full_name')} autoComplete={company ? 'organization' : 'name'} value={draft.legal_name} onChange={set('legal_name')} errorMessage={err('legal_name')} focusOnError={first === 'legal_name'} isRequired />
            <TextField label={t('doc.f.attention')} description={t('doc.f.attentionHint')} value={draft.attention} onChange={set('attention')} errorMessage={err('attention')} focusOnError={first === 'attention'} />
          </FormSection>
          <FormSection title={t('doc.edit.g.address')}>
            <TextField label={t('doc.f.address_line1')} autoComplete="address-line1" value={draft.address_line1} onChange={set('address_line1')} errorMessage={err('address_line1')} focusOnError={first === 'address_line1'} isRequired />
            <TextField label={t('doc.f.address_line2')} autoComplete="address-line2" value={draft.address_line2} onChange={set('address_line2')} errorMessage={err('address_line2')} focusOnError={first === 'address_line2'} />
            <TextField label={t('doc.f.city')} autoComplete="address-level2" value={draft.city} onChange={set('city')} errorMessage={err('city')} focusOnError={first === 'city'} isRequired />
            <TextField label={t('doc.f.region')} autoComplete="address-level1" value={draft.region} onChange={set('region')} errorMessage={err('region')} focusOnError={first === 'region'} />
            <TextField label={t('doc.f.postal_code')} autoComplete="postal-code" value={draft.postal_code} onChange={set('postal_code')} errorMessage={err('postal_code')} focusOnError={first === 'postal_code'} />
            <FormPick label={t('doc.f.country_code')} options={countries} value={draft.country_code || undefined} onChange={set('country_code')} errorMessage={err('country_code')} isRequired />
          </FormSection>
          <FormSection title={t('doc.edit.g.tax')}>
            <TextField label={t('doc.f.tax_id')} description={t('doc.f.taxHint')} value={draft.tax_id} onChange={set('tax_id')} errorMessage={err('tax_id')} focusOnError={first === 'tax_id'} />
          </FormSection>
          <MoreSettings title={t('doc.edit.g.contact')}>
            <TextField label={t('doc.f.invoice_email')} description={t('doc.f.emailHint')} type="email" autoComplete="email" value={draft.invoice_email} onChange={set('invoice_email')} errorMessage={err('invoice_email')} focusOnError={first === 'invoice_email'} />
          </MoreSettings>
          <RowNote>{reason ?? t('doc.edit.note')}</RowNote>
          <Row>
            <Button variant="primary" busy={save.running || saved} isDisabled={blocked !== undefined} disabledReason={blocked} onPress={() => void onSave()}>{t('doc.edit.save')}</Button>
            <Button variant="ghost" isDisabled={save.running || saved} onPress={onClose}>{t('action.cancel')}</Button>
          </Row>
        </Stack>
      </Form>
    </div>
  );
}
