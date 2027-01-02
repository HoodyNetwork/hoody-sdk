// The drawers behind the Link and keys tab: Give it a link, New key / Edit key, Limits and
// websites, and Re-point. Each says its outcome in words and never resends an unknown send.
import { Band, Button, ChoiceCards, ComputerLetter, useComputerChoice, useComputerStateWord, ConfirmDialog, DateField, Disclosure, EmptyState, FormSection, IconButton, OutcomeBanner, RowNote, SecretField, SettingGroup, SettingRow, SettingSwitch, NumberTextField, Stack, TextButton, TextField, Drawer, Why, flagged, useDrawerParam, useStrings } from '@kit';
import { hostEnv, parseAllowlist } from '@core';
import { Lead, Pair, Shown, SetRow, SetRows } from '../../../kit/calm';
import { useEffect, useRef, useState } from 'react';
import { heldAttempt, holderNoteTooLong, keyNotesTooLong, type BotLink, type BotView, type Change, type Computer, type EditKeyFields, type KeyAccess, type KeyAccessCap, type KeyFields, type LinkKey, type LinkOffer, type MintResult } from '../data';
import { LIMITS, MINT_LOCKED, expiryFromDate, followFields, followLimits, freeKeyName, keyNameOk, keyNameTaken, keyStateOf, labelProblem, limitProblem, parseBotKey, previewUrl, sameLimit, settleField, settleLimit, type FieldsDraft, type LimitName } from '../logic';
import { pageFaq } from '../faq';
import strings from '../strings.en.json';
import { useAnotherName, type RenewOffer } from './anotherName';
import accessWords from './link/Access.strings.en.json';
import { KeyAccessField, KeyAccessMeans, KeyFilesField,KeyOpens, MadeAccess } from './link/KeyAccess';
import words from './link/Link.strings.en.json';
import calmStrings from './link/calm.strings.en.json';
import reachWords from './place/reach.strings.en.json';
import { DrawerFooter, dialogOutcome } from './Bits';
import { botComputerChoice } from './computerRow';
import { IpField } from './IpField';
import { KeyShare, issueKey } from './KeyShare';
import s from './pane.module.css';
import { livePreview } from './textBits';

// ── Give it a link ──────────────────────────────────────────────────────────────────

export function GiveLinkDrawer({
  open,
  onClose,
  bot,
  offer,
  renewOffer,
  create,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  bot: BotView;
  offer: LinkOffer | undefined;
  /** Reads the offer again, for another suggested name; without it the field has no button for one. */
  renewOffer?: RenewOffer;
  create: Change<BotLink, { label: string; cors: boolean }>;
  /** Called in place of onClose once the create is done (never on a failed or unknown one): the page decides where to go. */
  onDone?: () => void;
}) {
  const t = useStrings(strings);
  const tc = useStrings(calmStrings);
  const tr = useStrings(reachWords);
  const { byId } = pageFaq(t);
  // What the person typed; null while the suggested name stands in the field.
  const [typed, setTyped] = useState<string | null>(null);
  const another = useAnotherName(offer, renewOffer);
  const [cors, setCors] = useState(true);
  // The name the last Create link of this opening was sent with: a refusal of the name is said at the field until the name
  // changes.
  const [sent, setSent] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setTyped(null);
    another.drop();
    setSent(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- each opening starts afresh, once
  }, [open]);
  const problem = typed ? labelProblem(typed) : null;
  // A field emptied by hand stands for the suggested name the preview shows, and that name is sent: without one the API
  // would pick another, and the link would get a different address than the one shown here.
  const name = typed || another.suggested;
  // The API's own refusals of a name that passes the rule here (409): taken (names are permanent), or reserved.
  const refusedLabel = create.outcome === 'failed' && (create.code === 'BOT_LABEL_TAKEN' || create.code === 'BOT_LABEL_RESERVED') ? create.code : null;
  const labelRefused = refusedLabel !== null && sent === name;
  // While a create runs or may have gone through, the address is the one it was sent with: the suggestion is another one by
  // then (the next link's). A form opened over such a create does not know that name, and shows none.
  const unsure = create.running || create.outcome === 'pending';
  const suggested = unsure ? sent ?? '' : another.suggested;
  const preview = offer ? previewUrl(unsure ? '' : typed ?? '', offer.zone, suggested) : '';
  const ready = offer?.door === 'ready';
  return (
    <Drawer sign="web" overlayId="bots-give-link-drawer" resizeKey="bots-give-link"
      isOpen={open}
      onOpenChange={(o) => !o && onClose()}
      size="sm" height="fit"
      title={t('giveLink.title')}
      subtitle={t('giveLink.desc', { name: bot.name })}
      dirty={Boolean(typed)}
      // In these drawers the footer reports the running write, and the page stays free to leave during one.
      {...(create.running ? {} : { guardParams: ['drawer'] })}
      footer={
        <DrawerFooter
          cancelLabel={t('ui.cancel')}
          submitLabel={t('giveLink.create')}
          busy={create.running}
          pending={create.outcome === 'pending'}
          isDisabled={!ready || problem !== null || create.outcome === 'pending'}
          onSubmit={() => {
            if (typed) another.drop();
            else another.hold();
            setSent(name);
            void create.run({ label: name, cors }).then((r) => {
              // It may have been made with this name: once that is dismissed, the form is for the next link.
              if (r.outcome === 'pending') another.drop();
              if (r.outcome === 'done') (onDone ?? onClose)();
            });
          }}
          note={
            <>
              {create.outcome === 'pending' && <OutcomeBanner kind="pending" title={t('giveLink.maybe')} body={t('giveLink.maybeBody')} attempt={heldAttempt(create)} onCheck={() => create.readBack()} onDismiss={() => create.dismiss()} />}
              {create.outcome === 'failed' && <OutcomeBanner kind="failed" title={t('giveLink.failed')} body={refusedLabel ? t(refusedLabel === 'BOT_LABEL_TAKEN' ? 'label.err.taken' : 'label.err.reserved') : create.code === 'BOT_URL_OWNER_ONLY' ? tr('notYours') : create.code === 'SERVER_BOT_URL_LIMIT' ? tr('full') : undefined} />}
            </>
          }
        />
      }
    >
      <Stack gap={4}>
        {/* No offer (its read is still on its way, or failed): Create link waits on it, so the same band says so. */}
        {offer?.door !== 'ready' && <Band size="table">{offer ? t(`link.door.${offer.door}`) : t('giveLink.unread')}</Band>}
        {offer?.door !== 'off' && (
          <Lead>
            <div role="group" aria-label={t('giveLink.previewLabel')} className={s.field}>
              <Shown>
                {/* The address follows the name in the field: a change is announced, never interrupting. */}
                {livePreview(offer?.zoneFrom === 'platform' && preview ? t('link.platformPreview', { url: preview }) : preview || t('link.noZone'))}
              </Shown>
              <RowNote>{t('giveLink.keyNext')}</RowNote>
            </div>
          </Lead>
        )}
        <SetRows label={t('giveLink.title')}>
          <SetRow id="name" label={tc('name')} value={unsure ? suggested : typed || suggested} problem={problem !== null || labelRefused || (another.none && ready)}>
            <TextField
              aria-label={t('giveLink.labelField')}
              description={t(another.none && ready ? 'giveLink.noOther' : 'giveLink.labelHelp')}
              placeholder={suggested || undefined}
              // The name that is sent, always: locked on it while a create runs or may have gone through.
              value={unsure ? suggested : typed ?? suggested}
              onChange={(v) => { another.drop(); setTyped(v); }}
              // Left empty, the field takes the suggested name back.
              onBlur={() => { if (typed === '') setTyped(null); }}
              isDisabled={unsure}
              mono
              suffix={renewOffer && <IconButton icon="reload" size="sm" variant="ghost" label={t('newBot.reroll')} busy={another.asking} isDisabled={unsure || !ready} onPress={() => another.ask(name, () => setTyped(null))} />}
              errorMessage={problem ? t(`label.err.${problem}`) : labelRefused ? t(refusedLabel === 'BOT_LABEL_TAKEN' ? 'label.err.taken' : 'label.err.reserved') : undefined}
            />
          </SetRow>
          <SetRow id="cors" label={tc('sites')} value={tc(cors ? 'on' : 'off')}>
            <SettingSwitch label={t('giveLink.cors')} help={t('giveLink.corsHelp')} isSelected={cors} onChange={setCors} />
            <Why question={t('giveLink.corsWhy')} faq={{ item: byId.corsLimits, label: t('limits.more') }}>
              {t('giveLink.corsWhyText')}
            </Why>
          </SetRow>
        </SetRows>
      </Stack>
    </Drawer>
  );
}

// ── New key / Edit key ──────────────────────────────────────────────────────────────

/** The same addresses, in any order: an allowlist the person did not change is not sent. */
const sameList = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && [...a].sort().join('\n') === [...b].sort().join('\n');

/** The key form's fields, as text. */
type KeyField = 'name' | 'access' | 'files' | 'ips' | 'expiry' | 'notes' | 'holder';
/** `word`: the field's name is in the words of what a key can do (link/Access.strings). */
const KEY_FIELDS: ReadonlyArray<{ name: KeyField; label: 'keyForm.name' | 'ip.label' | 'keyForm.expires' | 'keyForm.notes' | 'keyForm.holderNote'; word?: undefined } | { name: KeyField; label?: undefined; word: 'title' | 'files' }> = [
  { name: 'name', label: 'keyForm.name' },
  { name: 'access', word: 'title' },
  { name: 'files', word: 'files' },
  { name: 'ips', label: 'ip.label' },
  { name: 'expiry', label: 'keyForm.expires' },
  { name: 'notes', label: 'keyForm.notes' },
  { name: 'holder', label: 'keyForm.holderNote' },
];
/** A key as the form shows it (the expiry as its day; its right, and whether it can send files, as '' when the answer does not say it). */
const keyFormOf = (k: LinkKey): Record<KeyField, string> => ({ name: k.name, access: k.access ?? '', files: k.files === undefined ? '' : k.files ? 'on' : 'off', ips: k.allowlist.join('\n'), expiry: k.expiresAt ? k.expiresAt.slice(0, 10) : '', notes: k.notes ?? '', holder: k.holderNote ?? '' });
/** Two texts of a key field that say the same: the address list as a set when both read whole (a text holding an
 *  address that does not read, one half typed, equals only itself), the rest as typed. */
const sameKeyField = (name: KeyField, a: string, b: string): boolean => {
  if (a === b) return true;
  if (name !== 'ips') return false;
  const x = parseAllowlist(a);
  const y = parseAllowlist(b);
  return x.errors.length === 0 && y.errors.length === 0 && sameList(x.entries, y.entries);
};

export function KeyDrawer({
  open,
  onClose,
  editing,
  editId,
  known = true,
  linkId,
  mint,
  edit,
  url,
  taken = [],
  keyIds,
  rights = false,
  accessCap,
  filesOffered = false,
  computerId,
}: {
  /** The Bot's computer: the one to restart when it is too old for a key that can only chat. */
  computerId?: string | undefined;
  open: boolean;
  onClose: () => void;
  editing: LinkKey | null;
  /** The id the drawer was opened for (`?drawer=key:<id>`); none opens New key. A drawer opened for an id only ever
   *  edits that key: while the key is not in the list (revoked elsewhere, the link gone) or the list is not read, it
   *  says so and sends nothing. It never turns into New key. */
  editId?: string;
  /** The link's keys are read (the link's own key list, not only its answer): an unread list never reads as a gone key. */
  known?: boolean;
  /** The link the drawer works on now. The drawer is bound to the link it opened on: once the link is replaced (deleted and
   *  made again), it says so and sends nothing; a New key never goes to the replacement. */
  linkId?: string;
  /** The names of the link's other keys: a key name is unique on its link, whatever the case. */
  taken?: readonly string[];
  /** The link's address, offered beside a fresh key. */
  url?: string;
  /** The ids of the link's keys when its key list is read: a mint carries them, so a lost answer can be proved by a new
   *  key the press did not see (parts/proofs.ts mintKey). */
  keyIds?: readonly string[];
  /** The API knows what a key can do (BotLink.keyAccess): the form asks for it and sends it. Off, it does neither. */
  rights?: boolean;
  /** Whether this Bot's computer takes a key that can only chat. */
  accessCap?: KeyAccessCap;
  /** The API knows whether a key can send files and this Bot's computer takes them: the form shows the switch. */
  filesOffered?: boolean;
  mint: Change<MintResult, KeyFields & { knownKeyIds?: readonly string[] }>;
  edit: Change<LinkKey, { keyId: string; action: 'pause' | 'resume' | 'revoke' | 'edit'; fields?: EditKeyFields }>;
}) {
  const t = useStrings(strings);
  const w = useStrings(words);
  const a = useStrings(accessWords);
  const tc = useStrings(calmStrings);
  // The link this opening is bound to: the first link it sees while open (a deep link may open before the link is read:
  // it stays unbound until then), null while closed or unbound. A later link change is what the binding detects.
  const [openedOn, setOpenedOn] = useState<string | null>(null);
  useEffect(() => {
    if (!open) setOpenedOn(null);
    else if (linkId) setOpenedOn((was) => was ?? linkId);
  }, [open, linkId]);
  const replaced = open && openedOn !== null && (linkId ?? '') !== openedOn;
  const [name, setName] = useState('default');
  // The name the form opened on: a new key's is the first free one (New Bot already made "default").
  const [startName, setStartName] = useState('default');
  // What the key can do: a new one can only chat until the person picks otherwise. '' = the key's answer does not say it.
  const [access, setAccess] = useState<string>('chat');
  // The right a new key's form opened on: full access where the computer's agent is known to refuse a key that can only chat.
  // Settled once per new key (`settled`): neither an answer that comes later nor a link that goes away and returns, which
  // seeds the form again, ever changes a new key's choice under the person's hands.
  const [startAccess, setStartAccess] = useState<KeyAccess>('chat');
  const settled = useRef(false);
  // Whether whoever holds the key can send files: 'on', 'off', or '' where the key's answer does not say it.
  const [files, setFiles] = useState<string>('off');
  const [ips, setIps] = useState('');
  const [expiry, setExpiry] = useState('');
  const [notes, setNotes] = useState('');
  const [holder, setHolder] = useState('');
  // A mint whose answer was lost, proved made by a read-back (core's own right after the lost answer, or Check again):
  // its one-time secret was only in that answer.
  const madeLost = mint.proved === true;
  // Opened for a key: an edit, whether or not that key is in hand. Only a drawer opened for no key makes one.
  const forKey = editId !== undefined || editing !== null;
  // Closed, or shown for a key (also one that is not in hand): the next new key starts afresh. Runs before the seeding below.
  useEffect(() => { if (!open || forKey) settled.current = false; }, [open, forKey]);
  const lost = replaced ? 'replaced' : editId !== undefined && !editing ? (known ? 'gone' : 'unread') : null;
  // A New key before this opening is bound to a link that is read (a deep link opened first): nothing to send it to.
  const unbound = !forKey && (openedOn === null || openedOn === '' || (linkId ?? '') !== openedOn);
  // An edit's baseline: the key's values each field's edit started from, and the fields a fresh read of the same key
  // changed under the person's edit (`theirs`: settled before a Save; logic.ts followFields).
  const [base, setBase] = useState<{ id: string; vals: Record<KeyField, string> } | null>(null);
  const [theirs, setTheirs] = useState<Partial<Record<KeyField, string>>>({});
  const editingNow = useRef(editing);
  editingNow.current = editing;
  const formNow = useRef({ cur: { name, access, files, ips, expiry, notes, holder }, base, theirs });
  formNow.current = { cur: { name, access, files, ips, expiry, notes, holder }, base, theirs };
  const put = (v: Record<KeyField, string>, keepAccess = false): void => {
    setName(v.name);
    if (!keepAccess) {
      setAccess(v.access);
      setFiles(v.files);
    }
    setIps(v.ips);
    setExpiry(v.expiry);
    setNotes(v.notes);
    setHolder(v.holder);
  };
  // The key the form is seeded for: it is seeded when the drawer opens and when it shows another key, never by a fresh
  // read of the same key (what is being typed stays).
  const seedFor = !open || lost ? null : (editing?.id ?? '');
  useEffect(() => {
    // A key that is not in hand (gone mid-edit, or not read yet) leaves the form and any outcome of its edit as they are.
    if (seedFor === null) return;
    const k = editingNow.current;
    const start = k?.name ?? freeKeyName(taken);
    const startRight: KeyAccess = accessCap === false ? 'full' : 'chat';
    const keep = !k && settled.current;
    put(k ? keyFormOf(k) : { name: start, access: startRight, files: 'off', ips: '', expiry: '', notes: '', holder: '' }, keep);
    setStartName(start);
    if (!keep) setStartAccess(startRight);
    settled.current = !k;
    setBase(k ? { id: k.id, vals: keyFormOf(k) } : null);
    setTheirs({});
    mint.reset();
    edit.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedFor]);
  // A fresh read of the key being edited: each field the person left alone follows it; one they edited keeps its text,
  // and when the read changed that same field to something else the form says so and holds Save until they pick.
  const freshKey = editing ? JSON.stringify(keyFormOf(editing)) : '';
  useEffect(() => {
    const k = editingNow.current;
    const f = formNow.current;
    if (seedFor === null || !k || !f.base || f.base.id !== k.id) return;
    const m = followFields<KeyField>({ cur: f.cur, base: f.base.vals, theirs: f.theirs }, keyFormOf(k), sameKeyField);
    put(m.cur);
    setStartName(k.name);
    setTheirs(m.theirs);
    setBase({ id: k.id, vals: m.base });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [freshKey]);
  const settleKey = (field: KeyField, pick: 'mine' | 'theirs'): void => {
    if (!base) return;
    const m: FieldsDraft<KeyField> = settleField({ cur: { name, access, files, ips, expiry, notes, holder }, base: base.vals, theirs }, field, pick);
    put(m.cur);
    setTheirs(m.theirs);
    setBase({ id: base.id, vals: m.base });
  };
  const keyConflicts = forKey && !lost ? KEY_FIELDS.filter((f) => theirs[f.name] !== undefined) : [];
  const parsed = parseAllowlist(ips);
  const exp = expiryFromDate(expiry);
  // The day the form showed when it opened: only a date the person changed is sent on an edit (the stored time is kept otherwise).
  const expiryTouched = expiry !== (editing?.expiresAt ? editing.expiresAt.slice(0, 10) : '');
  const expiryPast = expiryTouched && typeof exp === 'string' && Date.parse(exp) <= Date.now();
  // What saving this end date does beyond the date itself: an expired key opens the link again (a paused one stays shut), and a
  // key without a date lives on until somebody revokes it.
  const revives = !!editing?.enabled && keyStateOf(editing, Date.now()) === 'expired';
  const endSays = !editing || !expiryTouched || exp === undefined || expiryPast ? null
    : exp === null ? (revives ? 'keyForm.againNever' : 'keyForm.expiresNever')
      : revives ? 'keyForm.again' : null;
  const nameBad = !keyNameOk(name);
  const nameTaken = !nameBad && keyNameTaken(name, taken);
  const holderBad = holderNoteTooLong(holder.trim());
  const notesBad = keyNotesTooLong(notes);
  const bad = nameBad || nameTaken || notesBad || parsed.errors.length > 0 || parsed.tooMany || exp === undefined || expiryPast || holderBad;
  // A new key's secret is shown here until the drawer closes; closing wipes it.
  const secret = !forKey && mint.outcome === 'done' && mint.data?.secret ? mint.data : undefined;
  // Made, but the answer carried no secret: the key exists and its one-time credential is lost (rotate it for one).
  const noSecret = !forKey && mint.outcome === 'done' && !mint.data?.secret;
  const act = forKey ? edit : mint;
  // The right as the form may show and send it: only where the API knows rights, and for an edit only when the key's own was read.
  // Once shown it stays for this opening, also if a later read no longer says that the API knows it: a picked right is then sent
  // and refused, never dropped in silence (an older API would make a key with full access).
  const [offered, setOffered] = useState(false);
  useEffect(() => { setOffered((was) => open && (was || rights)); }, [open, rights]);
  const right: KeyAccess | undefined = (rights || offered) && (access === 'chat' || access === 'full') ? access : undefined;
  const rightEdited = right !== undefined && right !== (editing ? editing.access : startAccess);
  // The switch shows where it does something, and on a key that has files on, so that it can always be turned off. Once shown it
  // stays for this opening. An edit shows it only when the key's own answer says whether it can.
  const [filesSeen, setFilesSeen] = useState(false);
  const filesAsk = open && (filesOffered || editing?.files === true);
  useEffect(() => { setFilesSeen((was) => open && (was || filesAsk)); }, [open, filesAsk]);
  const sends: boolean | undefined = (filesAsk || filesSeen) && files !== '' ? files === 'on' : undefined;
  const filesEdited = sends !== undefined && sends !== (editing ? editing.files === true : false);
  const close = () => {
    mint.reset();
    edit.reset();
    onClose();
  };
  return (
    <Drawer sign="key" overlayId="bots-link-key-drawer" resizeKey="bots-link-key"
      isOpen={open}
      onOpenChange={(o) => !o && close()}
      size="md" height="fit"
      title={secret ? t('secret.title', { name }) : forKey ? t('keyForm.editTitle') : t('keyForm.newTitle')}
      // "One key per person" would sound like a chat of one's own where KeyOpens says that all keys share one conversation.
      subtitle={secret ? w('reveal') : rights || offered ? t('keyForm.desc') : undefined}
      dirty={!lost && (Boolean(secret) || name !== startName || rightEdited || filesEdited || ips !== (editing?.allowlist.join('\n') ?? '') || expiryTouched || notes !== (editing?.notes ?? '') || holder !== (editing?.holderNote ?? ''))}
      {...(act.running ? {} : { guardParams: ['drawer'] })}
      discardText={secret ? t('secret.closeAsk') : undefined}
      discardLabel={secret ? t('secret.closeNow') : undefined}
      footer={
        secret ? (
          <DrawerFooter cancelLabel={t('ui.close')} submitLabel={t('secret.done')} onSubmit={close} />
        ) : (
          <DrawerFooter
            cancelLabel={t('ui.cancel')}
            submitLabel={forKey ? t('ui.save') : t('keyForm.create')}
            busy={act.running}
            pending={act.outcome === 'pending'}
            isDisabled={bad || lost !== null || unbound || keyConflicts.length > 0 || act.outcome === 'pending' || (!forKey && (madeLost || noSecret))}
            onSubmit={() => {
              // Bound to the link it opened on: a replaced link gets nothing from this form.
              if (lost !== null) return;
              // A New key goes only to the link this opening is bound to, read and still the one shown (a deep link can
              // open before any link is read: nothing is sent to no link).
              if (unbound) return;
              // A field changed elsewhere under the person's edit is settled first: nothing is sent over it unseen.
              if (keyConflicts.length > 0) return;
              if (editing) {
                // Only what the person changed goes: the form's copy of a field changed elsewhere since it opened (an address
                // list another person restricted, a note) must never overwrite the newer value.
                const fields: EditKeyFields = {
                  ...(name !== editing.name ? { name } : {}),
                  ...(rightEdited ? { access: right } : {}),
                  ...(filesEdited ? { files: sends } : {}),
                  ...(!sameList(parsed.entries, editing.allowlist) ? { allowlist: parsed.entries } : {}),
                  ...(expiryTouched ? { expiresAt: exp ?? null } : {}),
                  ...(notes !== (editing.notes ?? '') ? { notes } : {}),
                  ...(holder !== (editing.holderNote ?? '') ? { holderNote: holder.trim() } : {}),
                };
                if (Object.keys(fields).length === 0) return close();
                void edit.run({ keyId: editing.id, action: 'edit', fields }).then((r) => r.outcome === 'done' && close());
              } else if (!forKey) {
                const fields: KeyFields = { name, ...(right ? { access: right } : {}), ...(sends ? { files: true } : {}), allowlist: parsed.entries, expiresAt: exp ?? null, notes, ...(holder !== '' ? { holderNote: holder.trim() } : {}) };
                void mint.run({ ...fields, ...(keyIds ? { knownKeyIds: keyIds } : {}) });
              }
            }}
            note={
              <>
                {/* Said beside Save, never only at the field. */}
                {endSays && lost === null && act.outcome !== 'pending' && <Band tone="warn" size="table" /* noDetails: no refusal: what saving the changed end date does */>{t(endSays)}</Band>}
                {act.outcome === 'pending' && <OutcomeBanner kind="pending" title={t(forKey ? 'keyForm.editMaybe' : 'keyForm.maybe')} body={t(forKey ? 'keyForm.editMaybeBody' : 'keyForm.maybeBody')} attempt={heldAttempt(act)} onCheck={() => act.readBack()} onDismiss={() => act.dismiss()} />}
                {!forKey && (madeLost || noSecret) && act.outcome !== 'pending' && <Band tone="warn" /* noDetails: a proved mint has no rejection; the words say what to do */>{t('keyForm.madeLost')}</Band>}
                {act.outcome === 'failed' && <OutcomeBanner kind="failed" title={t(forKey ? 'keyForm.editFailed' : 'keyForm.failed')} body={act.code === MINT_LOCKED ? t('keyForm.locked') : act.code === 'BOT_KEY_NAME_TAKEN' ? t('keyForm.nameTaken') : undefined} />}
              </>
            }
          />
        )
      }
    >
      {secret ? (
        <Stack gap={4}>
          <SecretField label={t('keyForm.keyLabel')} value={secret.secret} description={t('secret.note')} onWipe={() => mint.reset()} />
          <MadeAccess access={secret.key.access} cap={accessCap} computerId={computerId} />
          <KeyShare key={issueKey(secret)} secret={secret.secret} url={url} />
        </Stack>
      ) : (
        <Stack gap={4}>
          {lost ? (
            <Band size="table">{t(lost === 'replaced' ? 'keyForm.replaced' : lost === 'gone' ? 'keyForm.gone' : 'keyForm.unread')}</Band>
          ) : (
            <>
              {keyConflicts.map((f) => (
                <Band
                  key={f.name}
                  tone="warn"
                  size="table" /* noDetails: no refusal: a fresh read changed a field the person is editing; the words name it and both picks */
                  actions={
                    <>
                      <TextButton onPress={() => settleKey(f.name, 'theirs')}>{t('keyForm.conflictTheirs')}</TextButton>
                      <TextButton onPress={() => settleKey(f.name, 'mine')}>{t('keyForm.conflictMine')}</TextButton>
                    </>
                  }
                >
                  {t('keyForm.conflict', { name: f.word ? a(f.word) : t(f.label) })}
                </Band>
              ))}
              {!rights && !offered && <KeyOpens form />}
              {right && <KeyAccessField value={right} was={editing?.access} cap={accessCap} computerId={computerId} onChange={setAccess} locked={act.running} />}
              <TextField label={t('keyForm.name')} description={t('keyForm.nameHelp')} value={name} onChange={setName} errorMessage={nameBad ? t('keyForm.nameBad') : nameTaken ? t('keyForm.nameTaken') : undefined} />
              {/* A new key needs none of these; a key being changed is opened for one of them. */}
              <Disclosure key={editing?.id ?? 'new'} title={tc('more')} description={tc('moreWhat')} defaultExpanded={forKey}>
              <SetRows label={t('keyForm.sec.access')}>
                {right && hostEnv().browserPage === true && <SetRow id="means" label={tc('means')} value={a(right)}><KeyAccessMeans value={right} /></SetRow>}
                {sends !== undefined && (
                  <SetRow id="files" label={a('files.title')} value={tc(sends ? 'files.yes' : 'files.no')}>
                    <KeyFilesField value={sends} onChange={(v) => setFiles(v ? 'on' : 'off')} locked={act.running} />
                  </SetRow>
                )}
                <SetRow id="where" label={tc('where')} problem={parsed.errors.length > 0 || parsed.tooMany || exp === undefined || expiryPast}
                  value={`${parsed.entries.length > 0 ? tc('ips', { count: parsed.entries.length }) : tc('anyIp')}, ${expiry ? tc('until', { date: expiry }) : tc('never')}`}>
                  <RowNote>{t('keyForm.sec.accessHelp')}</RowNote>
                  <IpField value={ips} onChange={setIps} locked={act.running} />
                  <DateField label={t('keyForm.expires')} description={t('keyForm.expiresHelpNew')} value={expiry} onChange={setExpiry} errorMessage={exp === undefined ? t('keyForm.expiresBad') : expiryPast ? t('keyForm.expiresPast') : undefined} />
                </SetRow>
                <SetRow id="notes" label={tc('notes')} value={tc(notes.trim() || holder.trim() ? 'written' : 'none')} problem={notesBad || holderBad}>
                  <TextField label={t('keyForm.notes')} description={t('keyForm.notesHelp')} multiline rows={2} value={notes} onChange={setNotes} errorMessage={notesBad ? t('keyForm.notesBad') : undefined} />
                  <TextField label={t('keyForm.holderNote')} description={t('keyForm.holderNoteHelp')} multiline rows={2} value={holder} onChange={setHolder} errorMessage={holderBad ? t('keyForm.holderBad') : undefined} />
                </SetRow>
              </SetRows>
              </Disclosure>
            </>
          )}
        </Stack>
      )}
    </Drawer>
  );
}

// ── Limits and websites ─────────────────────────────────────────────────────────────

/** The agent's limits where a link gives none. */
const LIMIT_DEFAULTS: Record<LimitName, number> = { key_rpm: 60, bot_rpm: 120, key_concurrency: 4, bot_concurrency: 8 };
/** A link's limits as the form's text, with the agent's defaults where it gave none. */
const limitsOf = (link: BotLink): Record<LimitName, string> => ({
  key_rpm: String(link.limits.key_rpm ?? LIMIT_DEFAULTS.key_rpm),
  bot_rpm: String(link.limits.bot_rpm ?? LIMIT_DEFAULTS.bot_rpm),
  key_concurrency: String(link.limits.key_concurrency ?? LIMIT_DEFAULTS.key_concurrency),
  bot_concurrency: String(link.limits.bot_concurrency ?? LIMIT_DEFAULTS.bot_concurrency),
});

/** Whether the form differs from the link it shows (a closing then asks first): compared as numbers, so an empty or
 *  unreadable field counts as changed. */
function limitsEdited(link: BotLink | null, cors: boolean, lim: Record<LimitName, string>): boolean {
  if (!link) return false;
  if (cors !== link.cors) return true;
  for (const { name } of LIMITS) if (lim[name].trim() === '' || Number(lim[name]) !== (link.limits[name] ?? LIMIT_DEFAULTS[name])) return true;
  return false;
}

export function LimitsDrawer({
  open,
  onClose,
  link,
  patch,
  remove,
}: {
  open: boolean;
  onClose: () => void;
  link: BotLink | null;
  patch: Change<BotLink, { enabled?: boolean; cors?: boolean; limits?: BotLink['limits'] }>;
  remove: Change<unknown, { action: 'deleteLink' }>;
}) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const [cors, setCors] = useState(true);
  const [lim, setLim] = useState<Record<LimitName, string>>({ key_rpm: '', bot_rpm: '', key_concurrency: '', bot_concurrency: '' });
  // The delete confirm holds the id of the link it was opened over: a link deleted and made again elsewhere has another
  // id, and a delete sent then would remove that new link and burn its label for good.
  const [question, askDelete, closeDelete] = useDrawerParam('win');
  const deleting = open && question?.startsWith('bot-delete-link:') ? question.slice('bot-delete-link:'.length) : null;
  const deletingGone = deleting !== null && deleting !== link?.id;
  useEffect(() => {
    // Once no delete of its own is running, a confirm whose link is gone or replaced closes; Confirm sends nothing meanwhile.
    if (deletingGone && link && !remove.running) closeDelete();
  }, [deletingGone, link, remove.running, closeDelete]);
  // A Save this opening sent that was refused (the change is shared with the tab's Turn link on and off: only this
  // drawer's own Save is said here). Forgotten when the drawer closes.
  const [refused, setRefused] = useState<{ code: string | undefined } | null>(null);
  useEffect(() => {
    if (!open) {
      setRefused(null);
    }
  }, [open]);
  // The form takes the link's values when the drawer opens, or when it shows another link. A refreshed read of the same
  // link never overwrites what is being typed; each field the person left alone follows it, so a Save
  // never sends back a value another change has replaced since. `base` is the value each field's edit started from: an
  // edited field keeps it across reads, so a read that changed that same field is seen as a conflict (`theirs`) and the
  // person picks one before a Save (logic.ts followLimits). Fields are compared by value: "060" is an untouched 60.
  const linkId = open && link ? (link.id ?? '') : null;
  const linkNow = useRef(link);
  linkNow.current = link;
  const [base, setBase] = useState<{ id: string; cors: boolean; lim: Record<LimitName, string> } | null>(null);
  const [theirs, setTheirs] = useState<Partial<Record<LimitName, string>>>({});
  const form = useRef({ cors, lim, base, theirs });
  form.current = { cors, lim, base, theirs };
  useEffect(() => {
    const l = linkNow.current;
    setTheirs({});
    if (linkId === null || !l) return setBase(null);
    setCors(l.cors);
    setLim(limitsOf(l));
    setBase({ id: l.id ?? '', cors: l.cors, lim: limitsOf(l) });
  }, [linkId]);
  const fresh = link ? JSON.stringify([link.cors, limitsOf(link)]) : '';
  useEffect(() => {
    const l = linkNow.current;
    const f = form.current;
    // Another link is seeded above (in this same commit the form still holds the last link's draft: never merged into it).
    if (linkId === null || !l || !f.base || f.base.id !== (l.id ?? '')) return;
    // The switch has two values: an edited one the read changed too now says what the person chose (no conflict).
    if (f.cors === f.base.cors) setCors(l.cors);
    const m = followLimits({ lim: f.lim, base: f.base.lim, theirs: f.theirs }, limitsOf(l));
    setLim(m.lim);
    setTheirs(m.theirs);
    setBase({ id: f.base.id, cors: l.cors, lim: m.base });
    // Only a fresh read of the same link moves the untouched fields (another link re-seeds above).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fresh]);
  const settle = (name: LimitName, pick: 'mine' | 'theirs'): void => {
    if (!base) return;
    const m = settleLimit({ lim, base: base.lim, theirs }, name, pick);
    setLim(m.lim);
    setTheirs(m.theirs);
    setBase({ id: base.id, cors: base.cors, lim: m.base });
  };
  // What a Save sends: only what the person changed. The API replaces the whole limits object, so a changed limit sends
  // all four (the untouched ones as the newest read gave them); an untouched CORS switch is left out.
  const corsEdited = base !== null && cors !== base.cors;
  const limEdited = base !== null && LIMITS.some(({ name }) => !sameLimit(lim[name], base.lim[name]));
  // A limit the person edited and a fresh read changed as well: no Save until each is settled.
  const conflicts = LIMITS.filter(({ name }) => theirs[name] !== undefined);
  const problems = LIMITS.map((l) => limitProblem(l.name, lim[l.name]));
  const bad = problems.some((p) => p !== null);
  return (
    <Drawer sign="shield" overlayId="bots-link-limits-drawer" resizeKey="bots-link-limits"
      isOpen={open && link !== null}
      onOpenChange={(o) => !o && onClose()}
      dirty={limitsEdited(link, cors, lim)}
      {...(patch.running ? {} : { guardParams: ['drawer'] })}
      size="sm" height="fit"
      title={t('linkSet.title')}
      subtitle={t('linkSet.desc')}
      footer={
        <DrawerFooter
          cancelLabel={t('ui.cancel')}
          submitLabel={t('ui.save')}
          busy={patch.running}
          pending={patch.outcome === 'pending'}
          isDisabled={bad || conflicts.length > 0 || patch.outcome === 'pending'}
          onSubmit={() => {
            // A field changed elsewhere under the person's edit is settled first: nothing is sent over it unseen.
            if (conflicts.length > 0) return;
            setRefused(null);
            // Nothing changed: nothing to send.
            if (!corsEdited && !limEdited) return onClose();
            void patch
              .run({ ...(corsEdited ? { cors } : {}), ...(limEdited ? { limits: { key_rpm: Number(lim.key_rpm), bot_rpm: Number(lim.bot_rpm), key_concurrency: Number(lim.key_concurrency), bot_concurrency: Number(lim.bot_concurrency) } } : {}) })
              .then((r) => {
                if (r.outcome === 'done') onClose();
                else if (r.outcome === 'failed') setRefused({ code: r.code });
              });
          }}
          note={
            patch.outcome === 'pending' ? (
              <OutcomeBanner kind="pending" attempt={heldAttempt(patch)} onCheck={() => patch.readBack()} onDismiss={() => patch.dismiss()} />
            ) : refused && patch.outcome === 'failed' ? (
              <OutcomeBanner kind="failed" error={{ outcome: 'failed', code: refused.code }} />
            ) : undefined
          }
        />
      }
    >
      <Stack gap={2}>
        <SettingGroup title={t('linkSet.browser')}>
          <SettingSwitch label={t('giveLink.cors')} help={t('giveLink.corsHelp')} isSelected={cors} onChange={setCors} />
        </SettingGroup>
        {/* The limits stay text fields: what is typed is what is judged and shown, a value outside its range is named
            under its field and never changed to the nearest allowed one. */}
        {conflicts.map((l) => (
          <Band
            key={l.name}
            tone="warn"
            size="table" /* noDetails: no refusal: a fresh read changed a limit the person is editing; the words name it and both picks */
            actions={
              <>
                <TextButton literal onPress={() => settle(l.name, 'theirs')}>{t('linkSet.conflictTheirs', { value: theirs[l.name] ?? '' })}</TextButton>
                <TextButton onPress={() => settle(l.name, 'mine')}>{t('linkSet.conflictMine')}</TextButton>
              </>
            }
          >
            {t('linkSet.conflict', { name: t(`linkSet.lim.${l.name}`), value: theirs[l.name] ?? '' })}
          </Band>
        ))}
        <SettingGroup variant="field" title={t('linkSet.limits')}>
          <Pair>
            {LIMITS.map((l, i) => (
              <NumberTextField
                key={l.name}
                label={t(`linkSet.lim.${l.name}`)}
                description={t('linkSet.range', { min: l.min, max: l.max })}
                minValue={l.min}
                maxValue={l.max}
                value={lim[l.name]}
                onChange={(v) => setLim((cur) => ({ ...cur, [l.name]: v }))}
                errorMessage={problems[i] ? t('linkSet.rangeBad', { min: l.min, max: l.max }) : undefined}
              />
            ))}
          </Pair>
        </SettingGroup>
        <Why question={t('linkSet.why')} faq={{ item: byId.corsLimits, label: t('limits.more') }}>
          {t('linkSet.whyText')}
        </Why>
        <SettingGroup tone="danger" label={t('linkSet.delete')}>
          <SettingRow
            label={t('linkSet.deleteGo')}
            help={t('linkSet.deleteHelp')}
            tone="danger"
            actions={
              <Button tone="danger" icon="trash" busy={remove.running} onPress={() => { if (link) askDelete(`bot-delete-link:${link.id}`); }}>
                {t('linkSet.deleteGo')}
              </Button>
            }
          />
        </SettingGroup>
        <ConfirmDialog sign="web"
          overlayId="bots-link-limits-delete"
          isOpen={deleting !== null && (!deletingGone || remove.running)}
          onOpenChange={(o) => !o && closeDelete()}
          title={t('linkSet.deleteTitle')}
          body={t('linkSet.deleteBody')}
          consequences={[t('linkSet.deletePairs')]}
          confirmLabel={t('linkSet.deleteGo')}
          tone="danger"
          busy={remove.running}
          outcome={dialogOutcome(remove)}
          onCheck={() => remove.readBack()}
          onConfirm={() => { if (deleting !== null && deleting === link?.id) void remove.run({ action: 'deleteLink' }).then((r) => r.outcome === 'done' && onClose()); }}
        />
      </Stack>
    </Drawer>
  );
}

// ── Re-point ────────────────────────────────────────────────────────────────────────

export function RepointDrawer({
  open,
  onClose,
  bot,
  computers,
  repoint,
}: {
  open: boolean;
  onClose: () => void;
  bot: BotView;
  computers: readonly Computer[];
  repoint: Change<BotLink, { computerId: string }>;
}) {
  const t = useStrings(strings);
  const choice = useComputerChoice();
  const stateWord = useComputerStateWord();
  const currentId = parseBotKey(bot.key)?.computerId ?? '';
  const running = computers.filter((c) => c.state === 'running' && c.listState !== 'other_realm');
  const [picked, setTarget] = useState<string | undefined>(undefined);
  // A pick that stopped, left this realm, or matches the current computer is no pick: it cannot be sent.
  const target = picked !== undefined && picked !== currentId && running.some((c) => c.id === picked) ? picked : undefined;
  useEffect(() => {
    if (open) setTarget(undefined);
  }, [open]);
  return (
    <Drawer sign="computer" overlayId="bots-link-repoint-drawer" resizeKey="bots-link-repoint"
      isOpen={open}
      onOpenChange={(o) => !o && onClose()}
      size="sm" height="fit"
      title={t('repoint.title')}
      subtitle={t('repoint.desc', { name: bot.name })}
      footer={
        <DrawerFooter
          cancelLabel={t('ui.cancel')}
          submitLabel={t('repoint.go')}
          busy={repoint.running}
          pending={repoint.outcome === 'pending'}
          isDisabled={target === undefined || repoint.outcome === 'pending'}
          onSubmit={() => target && void repoint.run({ computerId: target }).then((r) => r.outcome === 'done' && onClose())}
          note={
            <>
              {repoint.outcome === 'pending' && <OutcomeBanner kind="pending" attempt={heldAttempt(repoint)} onCheck={() => repoint.readBack()} onDismiss={() => repoint.dismiss()} />}
              {repoint.outcome === 'failed' && <OutcomeBanner kind="failed" title={t('repoint.failed')} />}
            </>
          }
        />
      }
    >
      <FormSection title={t('picker.computer.label')} description={t('repoint.what')}>
        {running.length === 0 ? (
          <EmptyState size="compact" icon="computer" title={t('repoint.noComputers')} />
        ) : (
          <ChoiceCards
            label={t('picker.computer.label')}
            value={target}
            onChange={setTarget}
            options={running.map((c) => {
              const isCurrent = c.id === currentId;
              const row = botComputerChoice(choice, c);
              return {
                value: c.id,
                name: c.name,
                flag: <ComputerLetter name={c.name} color={c.color} />,
                line: [row.place && flagged(c.flag, row.place), row.shown && stateWord(row.shown)].filter(Boolean).join(' · '),
                cue: isCurrent ? t('repoint.current') : undefined,
                isDisabled: isCurrent,
                detail: (
                  <Stack gap={2}>
                    <RowNote>{t('repoint.what')}</RowNote>
                    <RowNote>{t('repoint.pairs')}</RowNote>
                  </Stack>
                ),
              };
            })}
          />
        )}
      </FormSection>
    </Drawer>
  );
}
