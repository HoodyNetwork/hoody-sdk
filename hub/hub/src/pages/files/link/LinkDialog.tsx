// Download from a link: the window. A link (or several, one per line) goes in first, with the keyboard in it; the site is asked for the
// name and the size before anything starts (peek.ts); then the place and the name; Download. The rarer wishes are closed under More
// options. The computer downloads by itself (data.ts send), so it goes on after the page is closed; what is wished for afterwards
// (after.ts) starts from this tab, and the window says so. It stays open after a press: the downloads of the computer stand under the
// fields (LinkList.tsx).
// A link is never prefilled, kept or shown again: it lives in this window's field and in the tab's memory for a resend with the same id.
// A link to a Hoody computer's programs is refused (copies between computers have their own way), and the action is off on an older
// Hoody Kit (`download_client_id` missing from /api/v1/version).
import { computerSel, proxyDomain, useRooms } from '@core';
import { Band, Checkbox, Dialog, Disclosure, Row, RowNote, Select, Stack, TextButton, TextField, formatBinaryBytes, formatBytes, useGo, useStrings } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { PathNameField } from '../../../kit/path/PlaceLine';
import { sideDisk } from '@kit/thing/sideDisk';
import { handCommand, links as schedulesLinks } from '../../schedules/links';
import { openableArchive } from '../archive';
import { freshListing, useCanChange, useFolder, type FilesComputer } from '../data';
import { displayName, joinPath, nameIn } from '../logic';
import { signOf } from '../places/FolderPath';
import { rootOf, useRootsOn } from '../places/frame';
import { usePlaceChoice } from '../places/placeChoice';
import { WherePick } from '../places/WherePick';
import { useDisk } from '../storage/data';
import { followUp } from './after';
import { forget, send, useKitReady, type SendResult } from './data';
import { LinkList } from './LinkList';
import { MAX_LINKS, defaultName, hasSignIn, linkCommand, linkName, linkProblem, linksIn, sumOf, usableName, type Taken } from './logic';
import { usePeeks } from './peek';
import { unsentWords } from './unsent';
import strings from './link.strings.en.json';

const STARTED_NOTHING: ReadonlySet<SendResult['state']> = new Set(['refused', 'busy', 'notSent']);

/** `c` and `folder`: the place it opens with; another one can be chosen in it. */
export function LinkDialog({ c: first, folder: start, onClose }: { c: FilesComputer; folder: string; onClose: () => void }) {
  const t = useStrings(strings);
  const go = useGo();
  const canChange = useCanChange();
  const at = usePlaceChoice(first, start);
  const { c, folder, off } = at;
  const kit = useKitReady(c, true);
  const [text, setText] = useState('');
  const [several, setSeveral] = useState(false);
  const [name, setName] = useState('');
  const [named, setNamed] = useState(false);
  const [more, setMore] = useState(false);
  const [taken, setTaken] = useState<Taken>('both');
  const [unpack, setUnpack] = useState(false);
  const [sum, setSum] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [skipped, setSkipped] = useState(0);
  const [sent, setSent] = useState(false);
  const [toPlan, setToPlan] = useState(false);
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);

  const links = several ? linksIn(text) : text.trim() ? [text.trim()] : [];
  const one = several ? undefined : links[0];
  const domain = proxyDomain();
  const wrong = links.findIndex((l) => linkProblem(l, domain) !== null);
  const why = wrong < 0 ? null : t(`bad.${linkProblem(links[wrong]!, domain)!}`);
  const problem = links.length > MAX_LINKS ? t('bad.many', { max: MAX_LINKS }) : why && several ? t('bad.line', { line: wrong + 1, why }) : why;

  // A link with a sign-in in it is never sent to be looked at: it goes out once, for the download.
  const peeks = usePeeks(c, problem ? [] : links.filter((l) => !hasSignIn(l)), canChange && kit.ready === true && !busy);
  const nameOf = (link: string): string | null => { const p = peeks.get(link); return (p?.state === 'ok' ? p.name : null) ?? linkName(link); };
  /** The name it is asked to have; null: the site gives it one. Where a taken name matters, there is always one. */
  const wanted = (link: string): string | null => (link === one && named ? name || null : nameOf(link)) ?? (taken === 'both' ? null : defaultName(link));
  const shownName = one ? (named ? name : wanted(one) ?? '') : named ? name : '';
  const nameBad = !several && !!shownName && !usableName(shownName);

  const looks = links.map((l) => peeks.get(l));
  const sizes = looks.map((p) => (p?.state === 'ok' ? p.size : null));
  const total = sizes.reduce<number>((n, x) => n + (x ?? 0), 0);
  // The same figure as the folder's side card: the disk is the server's, and what others use of it counts. Nothing is said of a cloud
  // storage or another computer's folder: the file does not lie on this disk.
  const root = rootOf(useRootsOn(c.id), c.id, folder);
  const onDisk = !root || ['disk', 'homefolder'].includes(signOf(root));
  const disk = useDisk(c, canChange && !at.waiting && onDisk);
  const serverRoom = useRooms().find((r) => r.computers.includes(c.id));
  const side = onDisk && disk !== 'reading' && disk !== undefined ? sideDisk(disk, serverRoom) : null;
  const free = side ? side.free : null;
  const tooBig = free !== null && total > free;

  const listing = useFolder(c, folder, !at.waiting && off === null);
  const clash = !!one && !!shownName && !nameBad && !!listing.data?.entries.some((e) => e.name === shownName);

  const sumRead = sum.trim() ? sumOf(sum) : null;
  const sumBad = !several && !!sum.trim() && !sumRead;
  const archive = unpack && (several || !one || !shownName || openableArchive(shownName));
  const later = taken === 'replace' || archive || (!several && !!sumRead);
  const ready = canChange && off === null && !at.waiting && kit.ready === true && links.length > 0 && !problem && !nameBad && !sumBad && !busy;

  const clear = (rest: readonly string[]) => {
    setText(rest.join('\n'));
    if (rest.length > 0) return;
    setSeveral(false); setName(''); setNamed(false); setSum('');
  };
  const press = async () => {
    if (!ready) return;
    setBusy(true); setFailed(null); setSkipped(0);
    const jobs = links.map((link) => ({ link, name: wanted(link) }));
    const left: string[] = [], came = new Set<string>();
    let said: string | null = null, skips = 0, went = 0;
    // Of several links only a name that stood there before the first one went may be replaced: any other is a download of this press,
    // also one that waits under a number (big-1.iso) for its own turn to replace. A name that the listing cannot vouch for (the top
    // folder's never is whole) goes without a replace: were it taken after all, the download keeps a number.
    const now = taken === 'skip' || (taken === 'replace' && jobs.length > 1) ? await freshListing(c, folder) : null;
    for (const { link, name: want } of jobs) {
      const shown = want ?? defaultName(link);
      let stood = true;
      if (now) {
        const there = now === 'failed' ? 'unknown' : nameIn(now, shown);
        if (there === 'unknown' && (now === 'failed' || taken === 'skip')) { said = t('sent.unread', { folder: displayName(folder) }); left.push(link); continue; }
        stood = there !== 'absent' && there !== 'unknown';
        if (stood && taken === 'skip') { skips += 1; continue; }
      }
      const r = await send(c, folder, link, shown, want !== null);
      if (STARTED_NOTHING.has(r.state)) {
        // Said here: its line would only say it a second time. With the window gone meanwhile (a switch), that line says it.
        if (r.id && open.current) forget(r.id);
        said ??= unsentWords(t, r, c.name);
        left.push(link);
        continue;
      }
      went += 1;
      // Two links with one name: the second never takes the place of the first, it keeps the number it gets.
      if (r.id) void followUp(c, r.id, { sum: several ? null : sumRead, replace: taken === 'replace' && stood && !came.has(shown) ? shown : null, unpack });
      came.add(shown);
      // The page's own line follows only the downloads of the computer it shows: for another place each end is said here.
      if (jobs.length === 1) at.said(shown, r.state === 'accepted' ? 'going' : r.state === 'waiting' ? 'waits' : 'unsure');
    }
    if (!open.current) return;
    setBusy(false); setFailed(said); setSkipped(skips);
    if (went > 0) setSent(true);
    clear(left);
  };

  // What came of a press belongs to the place it went to.
  useEffect(() => { setFailed(null); setSkipped(0); }, [c.id, folder]);
  // Several links pasted into the one line: each gets its own.
  const write = (v: string) => {
    setFailed(null); setSkipped(0);
    const found = several ? [] : linksIn(v);
    if (found.length > 1) { setSeveral(true); setText(found.join('\n')); } else setText(v);
  };

  const command = one && !problem && !nameBad && !hasSignIn(one) ? linkCommand(one, joinPath(folder, shownName || defaultName(one))) : null;
  // First the window lets go of what was typed, then the page changes: else leaving would ask about it.
  useEffect(() => {
    if (!toPlan) return;
    onClose();
    go(schedulesLinks.createOn(computerSel(c)));
  }, [toPlan]); // eslint-disable-line react-hooks/exhaustive-deps

  // One notice at a time, what matters most first: why Download is off (changes turned off in this session, the Hoody Kit check), then
  // the sign-in in a link, then the files left out by the last press.
  const notice = !canChange ? <Band size="table">{t('result.CHANGES_OFF')}</Band>
    : kit.ready === false ? <Band tone="warn" size="table" /* noDetails: the read succeeded; this Hoody Kit simply lists no download id. */>{t('kit.old', { computer: c.name })}</Band>
      : kit.ready === undefined ? <Band size="table">{t('kit.reading', { computer: c.name })}</Band>
        : kit.ready === 'failed' ? <Band tone="warn" size="table" error={kit.error} actions={<TextButton onPress={kit.retry}>{t('kit.retry')}</TextButton>}>{t('kit.failed', { computer: c.name })}</Band>
          : links.some(hasSignIn) && !problem ? <Band tone="warn" size="table" /* noDetails: said before anything is sent */>{t('signIn', { computer: c.name })}</Band>
            : skipped > 0 ? <Band size="table">{t('sent.skipped', { count: skipped })}</Band>
              : null;

  const look = one ? peeks.get(one) : undefined;
  // Before a link is there: the free disk alone, so the line under the field is never empty.
  const room = side ? t(side.sure ? 'found.free' : 'found.freeMost', { free: formatBinaryBytes(side.free) }) : '';
  const found = links.length === 0 || problem ? room
    : looks.some((p) => p?.state === 'reading') ? t('found.reading')
      : look?.state === 'missing' ? t('found.missing')
        : look?.state === 'locked' ? t('found.locked')
          : tooBig ? t('found.tooBig', { size: formatBinaryBytes(total), computer: c.name, free: formatBinaryBytes(free) })
            : [
                several ? (total > 0 ? t(sizes.includes(null) ? 'found.manyLeast' : 'found.many', { size: formatBytes(total), count: links.length }) : '')
                  : look?.state === 'ok' ? (look.size === null ? t('found.noSize') : t('found.size', { size: formatBytes(look.size) })) : '',
                room,
              ].filter(Boolean).join(' · ');
  const field = {
    value: text, onChange: write, isDisabled: busy, mono: true, autoComplete: 'off', placeholder: t('field.example'),
    ...(problem ? { errorMessage: problem } : {}),
  } as const;

  return (
    <Dialog sign="folder" size="lg" centered primaryIcon="link" why={t(later ? 'lede.later' : 'lede', { computer: c.name })}
      overlayId="files-link-download"
      isOpen
      onOpenChange={(is) => { if (!is) onClose(); }}
      title={t('title')}
      primaryLabel={t('send')}
      onPrimary={() => void press()}
      primaryDisabled={!ready}
      {...(sent ? { cancelLabel: t('close') } : {})}
      busy={busy}
      guardParams={['win', 'asel', 'bsel', 'ap', 'bp', 'a', 'b', 'acid', 'bcid', 'place', 'tab']}
      dirty={!toPlan && (!!text.trim() || (named && !!name))}
      outcome={failed ? { kind: 'failed', message: failed } : undefined}
    >
      <Stack gap={1}>
        <div data-dialog-first="">
          {several
            ? <TextField key="several" label={t('field.links')} multiline rows={4} {...field} description={t('field.linksHint', { max: MAX_LINKS })} />
            : <TextField key="one" label={t('field.link')} type="url" {...field} />}
        </div>
        <Row gap={3} justify="between" wrap>
          <span role="status">{found ? <RowNote>{found}</RowNote> : null}</span>
          <TextButton isDisabled={busy} onPress={() => { if (several) setText(links[0] ?? ''); setSeveral(!several); }}>{t(several ? 'field.single' : 'field.several')}</TextButton>
        </Row>
      </Stack>
      {notice}
      <WherePick at={at} isDisabled={busy} />
      {several ? null : (
        <PathNameField
          label={t('field.name')}
          value={shownName}
          placeholder={t('field.nameSite')}
          onChange={(v) => { setNamed(true); setName(v); setFailed(null); }}
          isDisabled={busy}
          folder={displayName(folder)}
          shown={displayName(shownName)}
          {...(clash ? { hint: t(`taken.${taken}`, { name: displayName(shownName) }) } : {})}
          errorMessage={nameBad ? t('bad.name') : undefined}
        />
      )}
      <Disclosure title={t('more')} isExpanded={more} onExpandedChange={setMore}>
        <Stack gap={3}>
          <Select<Taken>
            label={t('opt.taken')} value={taken} onChange={setTaken} isDisabled={busy} width="full"
            options={(['both', 'replace', 'skip'] as const).map((value) => ({ value, label: t(`opt.${value}`) }))}
          />
          <Checkbox label={t('opt.unpack')} description={t('opt.unpackHint')} isSelected={unpack} onChange={setUnpack} isDisabled={busy} />
          {several ? null : (
            <TextField
              label={t('opt.sum')} value={sum} onChange={setSum} isDisabled={busy} mono autoComplete="off"
              description={t('opt.sumHint')} {...(sumBad ? { errorMessage: t('opt.sumBad') } : {})}
            />
          )}
          {several ? null : (
            <Row><TextButton isDisabled={busy || !command} onPress={() => { if (!command) return; handCommand(command); setToPlan(true); }}>{t('opt.plan')}</TextButton></Row>
          )}
        </Stack>
      </Disclosure>
      {later ? <RowNote>{t('opt.open')}</RowNote> : null}
      <LinkList c={c} isDisabled={busy} onLeave={onClose} />
    </Dialog>
  );
}
