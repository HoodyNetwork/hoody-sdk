// Contacts: the owner details a domain is registered with. List, add, edit, make one the default, delete. A domain
// already registered keeps its own copy, so editing or deleting a contact never changes a domain.
import {
  ActionMenu, AnatomySection, Band, Button, Checkbox, ConfirmDialog, DataTable, Drawer, EmptyState, Form, FormSection, HeldBand, Monogram, RowNote, Stack, StatusPill, TextField,
  createColumnHelper, flagged, hubLocale, useDataView, useDrawerParam, useStrings,
} from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { hostEnv, newKey } from '@core';
import { Area, Rows, ThingRow } from '@kit/look';
import { Frame, Surface } from './Frame';
import { contactLimits, countryName, firstProblem, mergeProblems, withoutOptionalPostcode } from '../contactChecks';
import { invalidate, useContacts, useLimits, useWrite, type ContactAddVars, type ContactIdVars, type ContactSetVars } from '../data';
import { EMPTY_CONTACT, byHandle, contactChanges, contactHandle, contactProblems, type Contact, type ContactField, type ContactFields } from '../logic';
import strings from '../strings.en.json';
import { HeldWrites, RefusalBand, heldEntries, heldFor, useRefusal, useViews } from './common';
import { ListSort } from './Collection';
import { OwnerFields, useOwnerPrefill, usePrefillEmpty, withPrefill } from './ContactForm';
import d from './Domains.module.css';

const col = createColumnHelper<Contact>();
/** This page's address without the contact (the palette's "Domain contacts") counts as leaving its form. */
const OWN_GUARD = ['contact'] as const;
const person = (r: Contact) => r.details ? `${r.details.firstName} ${r.details.lastName}` : '';
const locationName = (r: Contact, locale: string) => r.country ? flagged(r.country, countryName(r.country, locale)) : '';

/** Manage saved owner details and the default contact for registration. */
export function Contacts() {
  const t = useStrings(strings);
  const locale = hubLocale();
  const views = useViews('contacts');
  const list = useContacts();
  const limits = useLimits();
  const [editing, openEdit, closeEdit] = useDrawerParam('contact');
  const add = useWrite<ContactAddVars>('contactAdd');
  const set = useWrite<ContactSetVars>('contactSet');
  const remove = useWrite<ContactIdVars>('contactRemove');
  const makeDefault = useWrite<ContactIdVars>('contactDefault');
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const refusal = useRefusal();
  const rows = list.data;
  // A held add never names a contact a read could find: its band says how to retry (the same details give the same contact).
  const held = heldEntries([
    { write: add as never, text: t('held.contactAddOnly') },
    { write: set as never, text: t('held.contactSet') },
    { write: remove as never, text: t('held.contactRemove') },
    { write: makeDefault as never, text: t('held.contactDefault') },
  ]);
  // A held change of one contact holds that contact only: its row actions and its form, never another contact's.
  const ofContact = (id: string) => (identity: unknown): boolean => (identity as { c?: unknown } | null)?.c === id;
  const heldOn = (id: string): boolean => [set, remove, makeDefault].some((w) => heldFor(w as never, ofContact(id)).length > 0);
  // The delete dialog is bound to its contact: it closes when the contact leaves the list or a change of it is held.
  const deletingLost = deleting !== null && (!rows?.some((c) => c.id === deleting.id) || heldOn(deleting.id));
  useEffect(() => {
    if (deletingLost) setDeleting(null);
  }, [deletingLost]);
  const columns = useMemo(
    () => [
      col.display({ id: 'mark', meta: { list: 'lead', table: false }, cell: ({ row }) => <Monogram size="md" name={row.original.label} tintKey={row.original.label} /> }),
      col.accessor('label', {
        header: t('col.label'),
        meta: { pinned: true, list: 'primary', listWraps: true },
      }),
      col.display({
        id: 'identity', meta: { list: 'meta', table: false, listWraps: true },
        cell: ({ row: { original: r } }) => (
          <RowNote>{[person(r), r.details?.email ?? r.emailMasked, locationName(r, locale)].filter(Boolean).join(' · ')}</RowNote>
        ),
      }),
      col.accessor((r) => (r.isDefault ? 0 : 1), {
        id: 'default',
        header: t('col.default'),
        meta: { size: 'fit', fitText: (r) => (r.isDefault ? t('contact.default') : ''), priority: 1, list: 'status' },
        cell: (c) => (c.row.original.isDefault ? <StatusPill plain dot tone="ok">{t('contact.default')}</StatusPill> : ''),
      }),
      col.accessor(person, { id: 'person', header: t('col.person'), meta: { priority: 2, list: false } }),
      col.accessor((r) => r.details?.email ?? r.emailMasked ?? '', { id: 'email', header: t('col.email'), meta: { minWidth: 220, priority: 3, list: false } }),
      // The country as its flag (the code in a terminal) and its name in the Hub's language.
      col.accessor((r) => locationName(r, locale), { id: 'country', header: t('col.country'), meta: { size: 'fit', priority: 4, list: false } }),
    ],
    [t, locale],
  );
  const view = useDataView<Contact>({
    rows,
    columns,
    getRowId: (r) => r.id,
    search: (r) => [r.label, r.details?.firstName ?? '', r.details?.lastName ?? '', r.details?.email ?? r.emailMasked ?? ''],
    sort: 'default',
    pageSize: 25,
    isLoading: list.isPending,
    error: list.error ?? undefined,
  });
  const cap = limits.data?.contacts;
  const full = cap && cap.max !== null && cap.used !== null && cap.used >= cap.max ? t('contact.full', { max: cap.max }) : undefined;
  // A held add does not stop a new press: pressing Add contact again with the same details is how it is retried.
  const addOff = full;
  const none = rows !== undefined && rows.length === 0;
  // The open contact rides the address as a short handle (its label and the last four of its id), never its id.
  const found = editing && editing !== 'new' ? (byHandle(rows, editing, (c) => contactHandle(c, rows)) ?? undefined) : undefined;
  // The form is pinned to the contact it opened for: a read that drops the row (deleted, or renamed, somewhere else) keeps
  // the form and what was typed, and the form says the contact is gone.
  const [pin, setPin] = useState<{ handle: string; contact: Contact } | null>(null);
  useEffect(() => {
    if (!editing || editing === 'new') {
      if (pin) setPin(null);
      return;
    }
    if (pin?.handle === editing) return;
    if (found?.details) setPin({ handle: editing, contact: found });
    else if (pin) setPin(null);
  }, [editing, found, pin]);
  const current = pin && pin.handle === editing ? pin.contact : found;
  const currentGone = current !== undefined && rows !== undefined && !rows.some((c) => c.id === current.id);
  /** A refusal for a contact that is gone: the list is read again, so the row leaves. */
  const afterRefusal = (r: { code?: string }) => {
    if (r.code === 'DOMAIN_CONTACT_NOT_FOUND') void list.refetch();
  };
  const doDefault = async (c: Contact) => {
    const r = await makeDefault.run({ id: c.id });
    refusal.settle(t('contact.defaultFailed'), r);
    afterRefusal(r);
  };
  const doDelete = async () => {
    const c = deleting;
    if (!c) return;
    const r = await remove.run({ id: c.id });
    setDeleting(null);
    refusal.settle(t('contact.deleteFailed'), r);
    afterRefusal(r);
  };
  const rowActions = (c: Contact) => [
    { id: 'edit', label: t('contact.editMenu'), icon: 'pen' as const, onAction: () => openEdit(contactHandle(c, rows)), isDisabled: c.details === null, disabledReason: c.details === null ? t('contact.fenced') : undefined },
    {
      id: 'default',
      label: t('contact.makeDefault'),
      icon: 'check' as const,
      onAction: () => void doDefault(c),
      isDisabled: c.isDefault || makeDefault.running || heldOn(c.id),
      disabledReason: c.isDefault ? t('contact.isDefault') : makeDefault.running ? t('contact.settingDefault') : t('contact.waiting'),
    },
    '-' as const,
    { id: 'delete', label: t('contact.deleteMenu'), icon: 'trash' as const, tone: 'danger' as const, onAction: () => setDeleting(c), isDisabled: heldOn(c.id), disabledReason: t('contact.waiting') },
  ];
  // Up to five on the web: plain large rows, with nothing to search, sort or page.
  const few = hostEnv().browserPage === true && rows && rows.length > 0 && rows.length <= 5 && !list.error
    ? [...rows].sort((x, y) => Number(y.isDefault) - Number(x.isDefault)) : null;
  return (
    <>
      <Frame
        title={t('contacts.title')}
        why={t('contacts.subtitle')}
        primary={none ? undefined : { label: t('contact.add'), icon: 'plus', onPress: () => openEdit('new'), isDisabled: addOff !== undefined, disabledReason: addOff }}
        views={views}
        notice={
          <>
            {Array.from(held).map((h) => (
              <HeldBand key={h.key} text={h.text} readOnly={false} onCheck={h.check} onDismiss={h.stop} overlayId="domains-contacts-held-stop" inFlight={h.checking} dismissOnly={h.only} attempt={h.key} />
            ))}
            <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
          </>
        }
      >
        {few ? (
          <Area sign="account" title={t('contacts.listTitle')}><Rows label={t('contacts.listTitle')}>
            {few.map((c) => (
              <ThingRow
                key={c.id}
                sign="account"
                name={c.label}
                line={<span className={d.whole}>{[person(c), c.details?.email ?? c.emailMasked, locationName(c, locale)].filter(Boolean).join(' · ')}</span>}
                state={c.isDefault ? { tone: 'on', label: t('contact.default') } : undefined}
                onPress={c.details ? () => openEdit(contactHandle(c, rows)) : undefined}
                actions={<ActionMenu label={t('about.more', { part: c.label })} about={{ sign: 'account', name: c.label }} items={rowActions(c)} />}
              />
            ))}
          </Rows></Area>
        ) : <Surface title={t('contacts.title')} sign="account"><AnatomySection id="domains-contacts" headless title={t('contacts.listTitle')} state={{ kind: 'ready' }} flush>
          <DataTable
            label={t('contacts.listTitle')}
            columns={columns}
            view={view}
            presentation="list"
            railLayout={{ standalone: true }}
            toolbarSize="32"
            toolbarEnd={<ListSort view={view} fields={{ default: t('col.default'), label: t('col.label'), person: t('col.person'), email: t('col.email'), country: t('col.country') }} />}
            onRetry={() => void list.refetch()}
            onRefresh={() => void list.refetch()}
            noMatch={t('noMatch')}
            countLabel={(n) => t('contacts.count', { count: n })}
            onRowAction={(c) => { if (c.details) openEdit(contactHandle(c, rows)); }}
            actions={rowActions}
            storageKey="domains-contacts"
            empty={
              <EmptyState
                icon="account"
                title={t('contacts.empty.title')}
                body={t('contacts.empty.body')}
                action={
                  <Button variant="primary" icon="plus" onPress={() => openEdit('new')} isDisabled={addOff !== undefined} disabledReason={addOff}>
                    {t('contact.add')}
                  </Button>
                }
              />
            }
          />
        </AnatomySection></Surface>}
      </Frame>
      {/* Opened once the list read settled (a reload or a link may open it first): whether this is the first contact sets its
          default box. */}
      {editing === 'new' && (rows !== undefined || list.error) && <ContactDrawer key="new" onClose={closeEdit} add={add} first={none} full={full} />}
      {current && current.details && <ContactDrawer key={current.id} onClose={closeEdit} set={set} contact={current} onGone={afterRefusal} gone={currentGone} />}
      <ConfirmDialog
        overlayId="domains-contact-delete"
        tone="danger"
        isOpen={deleting !== null}
        onOpenChange={(o) => (o ? undefined : setDeleting(null))}
        title={t('contact.deleteTitle', { label: deleting?.label ?? '' })}
        body={deleting?.isDefault ? t('contact.deleteBodyDefault') : t('contact.deleteBody')}
        confirmLabel={t('contact.delete')}
        busy={remove.running}
        onConfirm={() => void doDelete()}
      />
    </>
  );
}

/** A held send of a new contact (its identity names no contact yet). */
const isNewContact = (identity: unknown): boolean => (identity as { c?: unknown } | null)?.c === 'new';

/** Add or edit one contact. Every field the API needs is asked for; the API checks again and names a field it refuses. */
function ContactDrawer({ onClose, add, set, contact, first, onGone, gone = false, full }: {
  onClose: () => void; add?: ReturnType<typeof useWrite<ContactAddVars>>; set?: ReturnType<typeof useWrite<ContactSetVars>>; contact?: Contact; first?: boolean;
  onGone?: (r: { code?: string }) => void; gone?: boolean; full?: string;
}) {
  const t = useStrings(strings);
  // What the form opened with: an edit sends only the fields changed since (a change made elsewhere to another field stays).
  const [start] = useState<ContactFields>(() => contact?.details ?? EMPTY_CONTACT);
  const [f, setF] = useState<ContactFields>(start);
  // A new contact starts with the account's email and the browser's country, in empty fields only; an edit never does.
  const prefill = useOwnerPrefill();
  usePrefillEmpty(add !== undefined, prefill, setF);
  // A new contact whose first try is held is sent again as it was: its default flag too (the details are typed again).
  const heldAdds = add ? heldFor(add as never, isNewContact) : [];
  const retryOf = heldAdds.length > 0 ? heldAdds[heldAdds.length - 1]! : null;
  const [startDefault] = useState(() => (retryOf?.identity as { def?: boolean } | undefined)?.def ?? first === true);
  const [isDefault, setIsDefault] = useState(startDefault);
  const [shown, setShown] = useState(false);
  // Each press of Save: a band that appears at the top on a press brings the body back to the top.
  const [presses, setPresses] = useState(0);
  const refusal = useRefusal();
  const write = add ?? set!;
  // The page's first checks, then the API's own (the longest values, the phone's calling code and digits, an assigned country).
  const problems = mergeProblems(withoutOptionalPostcode(contactProblems(f), f), contactLimits(f));
  const fix = Object.keys(problems).length > 0;
  // Once Save was pressed, the first field with a problem takes the focus.
  const focus = shown ? firstProblem(problems) : undefined;
  const changes = contactChanges(start, f);
  // An edit counts as changed only by what it would send: a trailing space or a lower-case code is no change.
  // A new contact holding only what it started with (the prefill included) is no change either.
  const dirty = add
    ? (JSON.stringify(f) !== JSON.stringify(start) && JSON.stringify(f) !== JSON.stringify(withPrefill(start, prefill))) || isDefault !== startDefault
    : Object.keys(changes).length > 0;
  const set1 = (k: ContactField) => (v: string) => setF((cur) => ({ ...cur, [k]: v }));
  const err = (k: ContactField): string | undefined => {
    const p = shown ? problems[k] : undefined;
    return p ? t(p.key as never, p.vars) : undefined;
  };
  // A new contact whose answer was lost: its key is core's (kept with the hold, across a reload and other tabs). The next
  // press sends that key again: with the same details the API answers the contact the first try made, never a second.
  const [firstTry, setFirstTry] = useState<string | null>(null);
  const saveNew = async (w: NonNullable<typeof add>) => {
    const key = retryOf?.key ?? newKey();
    const r = await w.run({ fields: f, isDefault, key, press: newKey() });
    const sameKey = heldAdds.filter((h) => h.key === key);
    if (r.outcome === 'done') {
      // The key answered: every held try sent with it is settled (the contact is the one it made).
      for (const h of sameKey) await w.settle(h);
      return onClose();
    }
    // The key was used by a first try that did make a contact: with other details (422), or one deleted since (404).
    // That try is settled, the form stays, and the next press is a new contact with a new key.
    if (r.outcome === 'failed' && retryOf && (r.code === 'IDEMPOTENCY_KEY_REUSED' || r.code === 'DOMAIN_CONTACT_NOT_FOUND')) {
      for (const h of sameKey) await w.settle(h);
      void invalidate(['contacts', 'limits']);
      refusal.clear();
      return setFirstTry(r.code === 'IDEMPOTENCY_KEY_REUSED' ? t('contact.firstTryMade') : t('contact.firstTryGone'));
    }
    // The contact cap: the count, not the moment, is the reason, so the sentence says how to make room.
    if (r.outcome === 'failed' && !r.cancelled && r.code === 'DOMAIN_LIMIT_REACHED') {
      refusal.show({ title: t('contact.addFailed'), r, text: full ?? t('contact.fullGeneric') });
      return;
    }
    // A refusal keeps the form open and says why; may have gone through keeps it open too, with its band.
    refusal.settle(t('contact.addFailed'), r);
  };
  // Only this contact's held change holds this form (another contact's never does).
  const mine = (identity: unknown): boolean => (identity as { c?: unknown } | null)?.c === (contact?.id ?? 'new');
  const waits = !add && heldFor(write as never, mine).length > 0;
  // An edit waits for its held change; a new contact never does (its retry is the next press, with the held key).
  const off = gone ? t('contact.off.gone')
    : waits ? t('contact.waiting')
      : add && full ? t('contact.off.full')
        : !dirty ? (add ? t('contact.fillIn') : t('contact.noChanges'))
          : undefined;
  const save = async () => {
    if (off !== undefined) return;
    setShown(true);
    setPresses((n) => n + 1);
    // A field to fix: the text fields focus the first one themselves (focusOnError); the reason line says where to look.
    if (fix) return;
    setFirstTry(null);
    if (add) return saveNew(add);
    const r = await set!.run({ id: contact!.id, changes });
    onGone?.(r);
    // A refused field (DOMAIN_CONTACT_INVALID) is named only in the answer's data, which this page cannot keep: its
    // sentence says which fields to look at. Done, or may have gone through (the band over the list shows it, with
    // Check again): the form closes. A refusal keeps it open with what was typed and says why.
    if (refusal.settle(t('contact.saveFailed'), r) || r.outcome === 'pending') onClose();
  };
  const heldText = add ? t('held.contactAddRetry') : t('held.contactSet');
  // One note over the fields: the contact is gone, the contact cap is reached, or what the first try of an add did.
  const note = gone ? t('contact.gone') : add && full ? full : firstTry;
  return (
    <Drawer
      resizeKey="domains-contact"
      overlayId="domains-contact"
      size="md"
      isOpen
      onOpenChange={(o) => (o ? undefined : onClose())}
      title={add ? t('contact.addTitle') : t('contact.editTitle', { label: contact?.label ?? '' })}
      subtitle={add ? t('contact.drawerSub') : t('contact.editSub')}
      dirty={dirty}
      busy={write.running}
      // Only while there is something to lose: a save on its way is kept by the page, as before.
      {...(dirty && !write.running ? { guardParams: OWN_GUARD } : {})}
      reason={off ?? (shown && fix ? t('contact.fixFields') : undefined)}
      topNote={refusal.shown || firstTry !== null || gone ? presses : null}
      primary={
        <Button variant="primary" busy={write.running} isDisabled={off !== undefined} disabledReason={off} onPress={() => void save()}>
          {add ? t('contact.add') : t('contact.save')}
        </Button>
      }
    >
      {/* The fields rest while a save is on its way, and while an edit's last save may have gone through. */}
      <Form layout="bare" busy={write.running} locked={waits} onSubmit={() => void save()}>
        <Stack gap={4}>
          <HeldWrites write={write} text={heldText} match={mine} unprovable={t('held.contactAddRetry')} />
          <RefusalBand refused={refusal.shown} onDismiss={refusal.clear} />
          {note !== null ? (
            <Band tone={gone ? 'warn' : 'neutral'} icon={gone ? 'warn' : 'info'} /* noDetails: a state of the form, not a failed request */>
              {note}
            </Band>
          ) : null}
          <FormSection>
            <TextField label={t('contact.f.label')} value={f.label} onChange={set1('label')} errorMessage={err('label')} focusOnError={focus === 'label'} />
            {add && <Checkbox isSelected={isDefault} onChange={setIsDefault} label={t('contact.f.default')} />}
          </FormSection>
          <OwnerFields f={f} onField={set1} err={err} problem={(k) => (shown ? problems[k] : undefined)} focus={focus} />
        </Stack>
      </Form>
    </Drawer>
  );
}
