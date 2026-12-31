// One vault entry: its facts, its metadata, its value on an explicit press only, Replace value and Delete.
//
// Layout: unframed sections separated by headings and rhythm inside the one detail pane — facts (with Encrypt… folded
// into the Encryption row when unencrypted), optional user metadata, and the secret ValuePanel ending in one closed Why.
//
// The value: one kit SecretField with `load`. While it is masked this page holds no copy of the plain value. Its eye
// reads the value once (data.ts readValue) into a HeldSecret bound to the context and shows it; its eye-off drops every
// held copy. Copy on the unread box reads, copies and drops in one press, never showing it (kit copyWhenRead). An
// encrypted value replaces the masked value in place with its password prompt; decrypt runs here and the plaintext is
// held the same way, or with "Open and copy" goes only to the clipboard; the password field is cleared right after,
// whatever happened. Every exit (eye-off, the tab going to the background, Cancel, closing the entry, another entry, a
// partition change) bumps one read generation and aborts the attempt in flight, so a read or decrypt that answers later
// keeps nothing; a realm switch and sign-out drop every held copy through core.
import {
  Band,
  Button,
  copyWhenRead,
  ConfirmDialog,
  ActionMenu,
  IconButton,
  Disclosure,
  FaqLink,
  Facts,
  Form,
  SettingRow,
  Tag,
  Row,
  RowNote,
  SecretField,
  SecretInput,
  Stack,
  SubSection,
  TextButton,
  When,
  Why,
  formatBinaryBytes,
  showToast,
  useLiveLocation,
  useMedia,
  useStrings,
  useWindow,
  type CopyAttempt,
  type Fact,
} from '@kit';
import { Area } from '@kit/look';
import { useContentNarrow } from '@kit/media';
import { alive, capture, holdSecret, hostEnv, type Ctx, type HeldSecret } from '@core';
import { useEffect, useRef, useState } from 'react';
import { decrypt, VaultCryptoError } from '../crypto';
import { pageFaq } from '../faq';
import { deleteEntry, readValue, type Change, type Problem, type VaultHold } from '../data';
import { ALIAS_KEY, isHoodyKey, looksEncrypted, metadataValueText, userMetadata, type Partition, type SeenEncrypted, type VaultRow } from '../logic';
import strings from '../strings.en.json';
import { Readers } from './Readers';
import { UseIt } from './UseIt';
import { Holds } from './Holds';
import { changeText, entryName, problemText, rateUntil, useCountdown } from './words';

/** The context still lives and its view is still the one shown (core/secret.ts keeps a held value by the same rule). */
const inView = (ctx: Ctx): boolean => alive(ctx) && capture().vgen === ctx.vgen;

export interface EntryProps {
  row: VaultRow;
  deleteOpen?: boolean;
  partition: Partition;
  partitionName: string;
  seen: SeenEncrypted;
  /** Held changes about this entry (shown as compact status rows at the top of the detail). */
  holds: readonly VaultHold[];
  nameOf: (partition: string) => string;
  /** A value was read: the entry, the read answer's own version and whether the value is an envelope. */
  onValueRead: (key: string, version: string, encrypted: boolean) => void;
  onReplace: () => void;
  /** Replace value, opened with "Encrypt with a password" already selected (nothing is sent by opening it). */
  onEncrypt: () => void;
  onDeleted: () => void;
  onClose: () => void;
  /** The page's title already is the entry's name (a phone): the card doesn't say it again. */
  named?: boolean;
}

/** A metadata value longer than this shows cut, with an ellipsis (the API allows 256 KB). */
const META_SHOWN = 500;
const cut = (s: string | null, deep: string): string => (s === null ? deep : s.length > META_SHOWN ? `${s.slice(0, META_SHOWN)}…` : s);

/** Detail pane for a single vault entry. */
export function Entry({ row, deleteOpen = false, partition, partitionName, seen, holds, nameOf, onValueRead, onReplace, onEncrypt, onDeleted, onClose, named = false }: EntryProps) {
  const [narrowRef, narrow] = useContentNarrow(560);
  // A phone's head has the arrow back to the list.
  const phone = useMedia('(width < 768px)');
  const t = useStrings(strings);
  const hoody = isHoodyKey(row.key);
  const encrypted = looksEncrypted(row, seen);
  const own = userMetadata(row.metadata);
  const others = Object.keys(own);
  const del = useDelete(row, partition, onDeleted, deleteOpen);
  const delText = del.result ? changeText(t, del.result, del.left) : null;
  const rateOver = del.result?.outcome === 'failed' && del.result.problem.kind === 'rate' && del.left === 0;
  // Only include facts the vault supplies.
  const facts: Fact[] = [
    // A tool reads it by its stored name: said here where the title is another one.
    ...(entryName(t, row.key) !== row.key ? [{ label: t('fact.stored'), value: row.key }] : []),
    { label: t('fact.partition'), value: partitionName },
    { label: t('fact.size'), value: formatBinaryBytes(row.size_bytes) },
    ...(row.updated_at ? [{ label: t('fact.updated'), value: <When at={row.updated_at} /> }] : []),
    ...(row.created_at ? [{ label: t('fact.created'), value: <When at={row.created_at} /> }] : []),
  ];
  return (
    <>
      <Area
        sign="lock"
        title={named ? t('detail.pane') : entryName(t, row.key)}
        {...(hoody ? { count: <Tag tip={t('detail.hoodyNote')}>{t('detail.hoodyMeta')}</Tag> } : {})}
        action={
          <Row gap={1} align="center">
            <span ref={narrowRef} hidden />
            {!hoody && (narrow ? <IconButton icon="pen" label={t('action.replace')} onPress={onReplace} /> : <Button icon="pen" onPress={onReplace}>{t('action.replace')}</Button>)}
            <ActionMenu
              label={t('action.entryMore')}
              items={[
                // Here, with its words: beside the value's own copy sign a second one could be either.
                { id: 'copy', label: t('action.copyName'), icon: 'copy', copy: row.key, onAction: () => undefined },
                ...(!hoody && !encrypted ? [{ id: 'encrypt', label: t('action.encrypt'), icon: 'lock' as const, opens: true, onAction: onEncrypt }, '-' as const] : []),
                {
                  id: 'delete',
                  label: t('action.delete'),
                  icon: 'trash',
                  tone: 'danger',
                  opens: true,
                  isDisabled: del.busy || del.left > 0,
                  disabledReason: del.left > 0 ? t('problem.rateButton', { seconds: del.left }) : t('notSent.busy'),
                  onAction: () => del.setOpen(true),
                },
              ]}
            />
            {!(named && phone) && <IconButton icon="x" label={t('detail.back')} onPress={onClose} />}
          </Row>
        }
      >
        <Stack gap={3}>
          {delText && !rateOver && (
            <Band tone="warn" error={del.result?.outcome === 'failed' ? del.result.error : undefined} /* noDetails: only a failed delete carries a rejection; held and stale have none */>
              {delText}
            </Band>
          )}
          {holds.length > 0 && <Holds compact holds={holds} nameOf={nameOf} />}
          {/* The value first: it is what the entry is opened for, and its field names itself. */}
          <ValuePanel key={`${partition}\u0000${row.key}\u0000${row.updated_at ?? ''}`} partition={partition} entryKey={row.key} onValueRead={onValueRead} />
          <SettingRow
            fact
            label={t('fact.lock')}
            actions={!hoody && !encrypted ? <TextButton onPress={onEncrypt}>{t('action.encrypt')}</TextButton> : undefined}
          >
            {encrypted ? t('lock.yes') : t('lock.noLong')}
          </SettingRow>
        </Stack>
      </Area>
      <Readers partition={partition} name={partitionName} sealed={encrypted} />
      <UseIt name={row.key} partition={partition} />
      <Area sign="list" title={t('detail.facts')}>
        <Stack gap={3}>
          <Facts layout="spec" columns={2} items={facts} label={t('detail.facts')} />
          {others.length > 0 && (
            <SubSection title={t('detail.metadata')} {...(others.length > 1 ? { description: t('fact.metaCount', { count: others.length }) } : {})}>
              {/* The person's own details, as stored: not secret (never encrypted), shown in full up to a long cut. */}
              <Facts layout="spec" columns={1} items={others.map((k) => ({ label: k, value: cut(metadataValueText(own[k]), t('fact.metaTooDeep')), mono: true }))} label={t('detail.metadata')} />
            </SubSection>
          )}
        </Stack>
      </Area>
      <DeleteConfirms row={row} partitionName={partitionName} del={del} />
    </>
  );
}

/** A read value: its stored form, and the plaintext once an encrypted one is opened. `copy`: read for Copy, its
 *  password row offers "Open and copy" (the plaintext then goes only to the clipboard). */
type Shown = { env: HeldSecret; encrypted: boolean; ctx: Ctx; plain: HeldSecret | null; copy: boolean };

function ValuePanel({ partition, entryKey, onValueRead }: { partition: Partition; entryKey: string; onValueRead: (key: string, version: string, encrypted: boolean) => void }) {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const [reading, setReading] = useState(false);
  const [shown, setShown] = useState<Shown | null>(null);
  const [problem, setProblem] = useState<Problem | { kind: 'empty' } | { kind: 'stale' } | null>(null);
  // The rejection behind a failed read, for the band's Details.
  const [readError, setReadError] = useState<unknown>(undefined);
  const [password, setPassword] = useState('');
  const [opening, setOpening] = useState(false);
  const [cryptoErr, setCryptoErr] = useState<string | null>(null);
  // Open pressed with no password: say so in the field and put the caret there (Open never sits disabled unexplained).
  const [needPw, setNeedPw] = useState(false);
  const pwBox = useRef<HTMLDivElement | null>(null);
  const [envShown, setEnvShown] = useState(false);
  // How the last "Open and copy" went (null: none yet, or nothing was there to copy). Keyed to its attempt so a slower
  // earlier one never overwrites a later one.
  const [rowCopy, setRowCopy] = useState<'copied' | 'refused' | null>(null);
  const rowTry = useRef(0);
  // Every held copy this panel made.
  const helds = useRef(new Set<HeldSecret>());
  // One read generation for every attempt (read, decrypt, copy), with the attempt's abort: an exit bumps and aborts,
  // whether or not anything is held yet, so an answer that comes later is dropped unseen.
  const gen = useRef(0);
  const abort = useRef<AbortController | null>(null);
  const keep = (h: HeldSecret): HeldSecret => {
    helds.current.add(h);
    return h;
  };
  const begin = () => {
    abort.current?.abort();
    abort.current = new AbortController();
    return { mine: ++gen.current, signal: abort.current.signal };
  };
  /** Bump the generation, abort the attempt in flight and drop every held copy. */
  const fence = useRef(() => undefined as void);
  const fencing = useRef(false);
  fence.current = () => {
    gen.current++;
    abort.current?.abort();
    abort.current = null;
    if (fencing.current) return;
    fencing.current = true;
    try {
      for (const h of [...helds.current]) h.drop();
      helds.current.clear();
    } finally {
      fencing.current = false;
    }
  };
  const exit = () => {
    fence.current();
    setReading(false);
    setOpening(false);
    setShown(null);
    setEnvShown(false);
    setPassword('');
    setCryptoErr(null);
    setNeedPw(false);
    setProblem(null);
    setReadError(undefined);
  };
  const exitRef = useRef(exit);
  exitRef.current = exit;
  // Closing the entry (unmount) and the tab going to the background (owned here, not only by the field) are exits.
  useEffect(() => {
    const f = fence;
    const env = hostEnv();
    const offVis = env.onVisibilityChange(() => { if (!env.visible()) exitRef.current(); });
    return () => {
      offVis();
      f.current();
    };
  }, []);

  /** One read of the value under a fresh attempt; null when it was fenced or failed (the band says why). */
  const read = async (forCopy: boolean): Promise<{ held: HeldSecret; encrypted: boolean; ctx: Ctx; mine: number } | null> => {
    const { mine, signal } = begin();
    setReading(true);
    setProblem(null);
    setReadError(undefined);
    rowTry.current++;
    setRowCopy(null);
    try {
      const r = await readValue(partition, entryKey, signal);
      if (mine !== gen.current) {
        if (r.ok) r.held.drop();
        return null;
      }
      if (!r.ok) {
        setProblem(r.problem);
        setReadError(r.error);
        return null;
      }
      keep(r.held);
      // The observation follows this read's own answer (its version), never the list row's.
      onValueRead(entryKey, r.version, r.encrypted);
      if (r.encrypted) {
        r.held.onDrop(() => {
          fence.current();
          setOpening(false);
          setReading(false);
          setShown((s) => (s && s.env === r.held ? null : s));
        });
        // A drop between the read's hold and here ran that listener at once: the value is gone, so no password row.
        if (r.held.dropped) return null;
        setShown({ env: r.held, encrypted: true, ctx: r.ctx, plain: null, copy: forCopy });
      }
      return { held: r.held, encrypted: r.encrypted, ctx: r.ctx, mine };
    } finally {
      if (mine === gen.current) setReading(false);
    }
  };

  const show = async () => {
    const r = await read(false);
    if (!r || r.encrypted) return;
    r.held.onDrop(() => setShown((s) => (s && s.env === r.held ? null : s)));
    setShown({ env: r.held, encrypted: false, ctx: r.ctx, plain: null, copy: false });
  };

  // Copy on the unread box: read, copy, drop. An encrypted value opens the password row with "Open and copy" instead.
  const copy = () => {
    let ctx: Ctx | null = null;
    let mine = -1;
    return copyWhenRead(async () => {
      const r = await read(true);
      if (!r || r.encrypted) return null;
      ctx = r.ctx;
      mine = r.mine;
      const v = r.held.reveal(r.ctx);
      r.held.drop();
      helds.current.delete(r.held);
      return v;
    }, () => ctx !== null && mine === gen.current && inView(ctx));
  };

  /** The plaintext of the encrypted value with the typed password, or null (fenced, wrong password: the row says so). */
  const decryptNow = async (s: Shown, pw: string): Promise<string | null> => {
    const { mine } = begin();
    setOpening(true);
    setCryptoErr(null);
    try {
      const env = s.env.reveal(s.ctx);
      if (env === null) {
        setShown(null);
        return null;
      }
      const text = await decrypt(env, pw);
      return mine === gen.current && !s.env.dropped && alive(s.ctx) ? text : null;
    } catch (e) {
      if (mine === gen.current) setCryptoErr(t(`crypto.${e instanceof VaultCryptoError ? e.kind : 'unavailable'}`));
      return null;
    } finally {
      if (mine === gen.current) setOpening(false);
    }
  };

  /** The password, taken and cleared; null (and the field says so) when none was typed. */
  const takePassword = (): string | null => {
    if (!password) {
      setCryptoErr(null);
      setNeedPw(true);
      pwBox.current?.querySelector('input')?.focus();
      return null;
    }
    const pw = password;
    setPassword('');
    return pw;
  };

  const open = async () => {
    if (!shown) return;
    const pw = takePassword();
    if (pw === null) return;
    const s = shown;
    const text = await decryptNow(s, pw);
    if (text === null || s.env.dropped || !inView(s.ctx)) return;
    const plain = holdSecret(text, s.ctx);
    if (!plain) {
      setShown(null);
      return;
    }
    keep(plain);
    setShown((cur) => (cur && cur.env === s.env ? { ...cur, plain } : cur));
  };

  // "Open and copy": the clipboard write starts inside this press; the plaintext goes only to the clipboard, then every
  // held copy is dropped and the field is back to unread, showing how the copy went.
  const openAndCopy = () => {
    if (!shown) return;
    const pw = takePassword();
    if (pw === null) return;
    const s = shown;
    const mine = ++rowTry.current;
    setRowCopy(null);
    void copyWhenRead(
      async () => {
        const text = await decryptNow(s, pw);
        return text === null || s.env.dropped ? null : text;
      },
      () => {
        const ok = !s.env.dropped && inView(s.ctx);
        exitRef.current();
        return ok;
      },
    ).then((a: CopyAttempt) => {
      if (mine === rowTry.current) setRowCopy(a.wrote ? 'copied' : a.reason === 'refused' ? 'refused' : null);
    });
  };

  const plainHeld = shown ? (shown.encrypted ? shown.plain : shown.env) : null;
  // When an encrypted value awaits its password, the password field takes the masked value's place (one field, not three).
  const rowOpen = !!shown && shown.encrypted && !shown.plain;
  return (
    <Stack gap={shown ? 3 : 1}>
      {problem && problem.kind !== 'empty' && <Band tone="warn" error={readError}>{problem.kind === 'forbidden' ? t('problem.forbiddenRead') : problemText(t, problem)}</Band>}
      {rowOpen ? (
        <Stack gap={2}>
          <div ref={pwBox}>
            {/* A form: Enter opens, as the button does, and the field is locked while the open is out. */}
            <Form layout="bare" busy={opening} onSubmit={shown.copy ? openAndCopy : () => void open()}>
              <SecretInput
                focusOnError
                // eslint-disable-next-line jsx-a11y/no-autofocus -- mounts only after asking to read an encrypted value
                autoFocus
                label={t('value.password')}
                description={t('value.encryptedNote')}
                value={password}
                onChange={(v) => {
                  setPassword(v);
                  setNeedPw(false);
                }}
                errorMessage={cryptoErr ?? (needPw ? t('value.passwordFirst') : undefined)}
                reveal={false}
              />
            </Form>
          </div>
          <Row gap={2}>
            <Button variant="secondary" icon={shown.copy ? 'copy' : undefined} onPress={shown.copy ? openAndCopy : () => void open()} isDisabled={opening}>
              {opening ? t('value.opening') : shown.copy ? t('value.openCopy') : t('value.open')}
            </Button>
            <Button variant="ghost" onPress={exit}>
              {t('value.cancel')}
            </Button>
          </Row>
        </Stack>
      ) : (
        <SecretField
          label={t('value.field')}
          held={plainHeld}
          ctx={shown?.ctx}
          once={false}
          format="text"
          json
          dropOnHide
          emptyText={problem?.kind === 'empty' ? t('value.empty') : undefined}
          onRead={() => void show()}
          onReadCopy={copy}
          isReading={reading}
          showLabel={t('value.showEye')}
          hideLabel={t('value.hideEye')}
          copyLabel={t('value.copy')}
          readingLabel={t('value.showing')}
          onWipe={exit}
        />
      )}
      {rowCopy && (
        <Band tone={rowCopy === 'copied' ? 'neutral' : 'warn'} /* noDetails: a clipboard refusal is the browser's answer, with no error object */>{rowCopy === 'copied' ? t('value.openCopied') : t('value.openCopyRefused')}</Band>
      )}
      {shown?.encrypted && (
        <Disclosure title={t('value.envelope')}>
          <SecretField
            label={t('value.envelope')}
            held={envShown ? shown.env : null}
            ctx={shown.ctx}
            once={false}
            format="text"
            onRead={() => setEnvShown(true)}
            onReadCopy={() => {
              const at = shown;
              return copyWhenRead(
                async () => (at.env.dropped ? null : at.env.reveal(at.ctx)),
                () => !at.env.dropped && inView(at.ctx),
              );
            }}
            showLabel={t('value.copyEnvelope')}
          />
        </Disclosure>
      )}
      {!shown && hostEnv().browserPage === true && <RowNote sign={{ pixel: 'shield' }}>{t('value.desc')}</RowNote>}
      <Why question={t('value.why.q')} faq={{ item: byId.showValue, label: t('value.more') }}>
        {t('value.why.a')}
        <FaqLink item={byId.encrypt}>{t('value.encryptedMore')}</FaqLink>
      </Why>
    </Stack>
  );
}

/** Delete…: one confirm naming the entry and its partition; a hoody.* entry asks a second time, saying what breaks. */
function useDelete(row: VaultRow, partition: Partition, onDeleted: () => void, open: boolean) {
  const t = useStrings(strings);
  const location = useLiveLocation();
  const [, setOpen] = useWindow('vault-delete');
  const [warning, setWarning] = useWindow('vault-delete-hoody');
  // The second question requires a fresh first confirmation for this exact entry.
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    if (!warning) setConfirmed(false);
  }, [warning]);
  const warn = () => {
    setConfirmed(true);
    if (!warning) setWarning(true);
  };
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Change | null>(null);
  const [until, setUntil] = useState<number | null>(null);
  const left = useCountdown(until);
  const run = async () => {
    const opened = location();
    setBusy(true);
    try {
      const c = await deleteEntry(partition, row.key);
      setResult(c);
      setUntil(rateUntil(c));
      // Back can leave this confirmation while the answer is out. Keep the new address intact.
      const here = location();
      if (opened.pathname !== here.pathname || opened.searchStr !== here.searchStr) return;
      setOpen(false);
      if (c.outcome === 'done') {
        showToast({ tone: 'ok', title: t('done.deleted') });
        onDeleted();
      }
    } finally {
      setBusy(false);
    }
  };
  return { open: open && left === 0, setOpen, confirmed: warning && confirmed, warn, busy, result, left, run };
}

function DeleteConfirms({ row, partitionName, del }: { row: VaultRow; partitionName: string; del: ReturnType<typeof useDelete> }) {
  const t = useStrings(strings);
  const hoody = isHoodyKey(row.key);
  return (
    <>
      <ConfirmDialog
        overlayId="vault-delete"
        sign="lock"
        isOpen={del.open && !del.confirmed}
        onOpenChange={del.setOpen}
        tone="danger"
        title={t('delete.title', { key: row.key })}
        body={t('delete.body', { key: row.key, partition: partitionName })}
        confirmIcon="trash"
        confirmLabel={t('delete.confirm')}
        busy={del.busy}
        onConfirm={() => (hoody ? del.warn() : void del.run())}
      />
      <ConfirmDialog
        overlayId="vault-delete-hoody"
        sign="lock"
        why={t('delete.title', { key: row.key })}
        isOpen={del.open && del.confirmed}
        onOpenChange={del.setOpen}
        tone="danger"
        title={t('delete.hoodyTitle')}
        body={row.key === ALIAS_KEY ? t('delete.aliasBody') : t('delete.hoodyBody', { key: row.key })}
        confirmIcon="trash"
        confirmLabel={t('delete.hoodyConfirm')}
        busy={del.busy}
        onConfirm={() => void del.run()}
      />
    </>
  );
}
