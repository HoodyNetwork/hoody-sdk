// A new skill the person writes: its name, when to use it, its instructions. The one form for it: "Write it yourself" on the
// Skills page and "New skill" in a message's "/" list open the same panel (there with the ways to get a finished one, `onWay`).
// The agent makes a skill in two steps (make.ts): the folder with a placeholder, then the text. Both go out with one press. When
// only the first arrived, the panel says so and keeps the text: the next press writes the text alone. An answer that got lost is
// "may have gone through" and nothing is sent again.
import { useActionLink } from '../../auto/actionLink';
import { alive, capture, refusal } from '@core';
import { Lead, nameOf } from '../../../../kit/calm';
import calmStrings from '../../calm.strings.en.json';
import { Button, ConfirmDialog, Drawer, Outcome, Row, RowNote, SettingGroup, SettingRow, Stack, TextButton, TextField, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import addStrings from './add.strings.en.json';
import { useListBeforeSend } from './beforeSend';
import { type SkillsAt, useSkills } from './data';
import { isSkillLink } from './link';
import linkStrings from './link.strings.en.json';
import type { SkillRow } from './logic';
import { aboutLine, blankSkill, dirOf, readGen, skillFile, skillNameOk, useCreateSkill, useWriteSkill, type MadeAt, type SkillDraft } from './make';
import strings from './new.strings.en.json';
import listStrings from './strings.en.json';

/** A finished skill: its name, and its folder (its row in the list). */
export interface MadeSkill { name: string; id: string }

/** What the panel keeps when a finished one is looked for in between: the words, and a skill made without its text. */
export interface NewSkillKept { draft: SkillDraft; made: MadeAt | null }

export function NewSkill({ at, computer, start, onKeep, onClose, onMade, onOpen, onWay, onLink }: {
  at: SkillsAt;
  /** The computer's name, '' while it is not known. */
  computer: string;
  start?: NewSkillKept;
  /** Told of every change, for a caller that shows another panel in between. */
  onKeep?: (k: NewSkillKept) => void;
  onClose: () => void;
  onMade: (skill: MadeSkill) => void;
  /** Opens a skill that already has the name. */
  onOpen: (id: string) => void;
  /** Offers the finished ones too (the Skill Hub, Claude's and Codex's). */
  onWay?: (way: 'hub' | 'import') => void;
  /** Opens a skill from a link: the one pasted as the name, or '' for one still to paste. */
  onLink: (text: string) => void;
}) {
  const t = useStrings(strings);
  const ts = useStrings(linkStrings);
  const ta = useStrings(addStrings);
  const tl = useStrings(listStrings);
  const tc = useStrings(calmStrings);
  const [typedDraft, setDraft] = useState<SkillDraft>(start?.draft ?? blankSkill());
  const [made, setMade] = useState<MadeAt | null>(start?.made ?? null);
  const keep = useRef(onKeep);
  keep.current = onKeep;
  useEffect(() => { keep.current?.({ draft: typedDraft, made }); }, [typedDraft, made]);
  const list = useSkills(at);
  // Left empty, the name and the line about it come from the person's own text; both stand in their rows before anything is sent.
  const names = useMemo(() => (list.data?.items ?? []).flatMap((r) => [r.name, r.relDir]), [list.data]);
  const suggested = nameOf(typedDraft.text, names);
  const firstLine = aboutLine(typedDraft.text.trim().split(/\n|(?<=[.!?])\s/)[0] ?? '').slice(0, 160);
  const draft: SkillDraft = { ...typedDraft, name: typedDraft.name.trim() || suggested, about: aboutLine(typedDraft.about) || firstLine };
  const { reading, readList } = useListBeforeSend(list);
  const name = draft.name.trim();
  const create = useCreateSkill(at, name);
  const write = useWriteSkill(at, made);
  const [listFailed, setListFailed] = useState(false);
  const [readFailed, setReadFailed] = useState<{ error: unknown } | null>(null);
  const [writing, setWriting] = useState(false);
  const [stop, setStop] = useState<'create' | 'write' | null>(null);
  const sending = useRef(false);
  // The description the last write sent: a lost answer is settled by the list that shows it (core then lets go of the change).
  const [sentAbout, setSentAbout] = useState<string | null>(null);

  const owner: SkillRow | undefined = made || name === '' ? undefined : list.data?.items.find((r) => r.name === name || r.relDir === name);
  const heldCreate = create.outcome?.kind === 'pending';
  const heldWrite = write.outcome?.kind === 'pending';
  const busy = create.busy || write.busy || writing || reading;
  const locked = busy || heldCreate || heldWrite;
  const typed = made !== null || typedDraft.about.trim() !== '' || typedDraft.text.trim() !== '';
  // A link pasted as the name is no name with a fault: it leads to the skill behind it.
  const linked = !made && isSkillLink(name);
  const nameError = name === '' || linked ? '' : !skillNameOk(name) ? t('nameRule') : owner && !heldCreate ? t('nameTaken') : '';
  const missing = (draft.text.trim() === '' && t('need.text')) || (name === '' && t('need.name')) || (linked && ts('get')) || (nameError !== '' && t('need.nameFix')) || (aboutLine(draft.about) === '' && t('need.about')) || '';

  const finished = useRef(false);
  const finish = (m: MadeAt) => {
    if (finished.current) return;
    finished.current = true;
    onMade({ name: m.relDir, id: dirOf(m) });
  };
  const proved = !!made && sentAbout !== null && !write.outcome && !write.busy && list.data?.items.some((r) => r.id === dirOf(made) && r.description === sentAbout) === true;
  const finishNow = useRef(finish);
  finishNow.current = finish;
  useEffect(() => { if (proved && made) finishNow.current(made); }, [proved, made]);

  const set = (key: keyof SkillDraft) => (value: string) => {
    if (locked) return;
    if (!made) create.reset();
    setListFailed(false);
    setDraft((d) => ({ ...d, [key]: value }));
  };
  const writeText = async (m: MadeAt) => {
    setReadFailed(null);
    setWriting(true);
    try {
      const ctx = capture(at.target);
      let gen: number | null = null;
      try { gen = await readGen(at, m); } catch (error) { if (alive(ctx)) setReadFailed({ error }); return; }
      if (!alive(ctx)) return;
      if (gen === null) { setReadFailed({ error: null }); return; }
      const about = aboutLine(draft.about);
      setSentAbout(about);
      const r = await write.run({ ...at, made: m, content: skillFile({ ...draft, name: m.relDir }), about, gen });
      if (alive(ctx) && r.outcome === 'done') finish(m);
    } finally {
      setWriting(false);
    }
  };
  const save = async () => {
    if (sending.current || locked || missing) return;
    sending.current = true;
    // What was suggested is the person's from here on: a list read after the send holds the name, and would suggest another.
    setDraft((d) => ({ ...d, name, about: draft.about }));
    try {
      if (made) { await writeText(made); return; }
      const ctx = capture(at.target);
      setListFailed(false);
      // The name is looked up in a list read after the press, from every root: the agent refuses a name any of them holds.
      const fresh = await readList();
      if (!alive(ctx)) return;
      if (!fresh) { setListFailed(true); return; }
      if (fresh.items.some((r) => r.name === name || r.relDir === name)) return;
      const r = await create.run({ ...at, name });
      if (!alive(ctx) || r.outcome !== 'done') return;
      const m = (r.data ?? null) as MadeAt | null;
      if (!m) return;
      setMade(m);
      await writeText(m);
    } finally {
      sending.current = false;
    }
  };

  const stale = write.outcome?.kind === 'failed' && write.outcome.code === 'revision_conflict';
  const textError = readFailed ? readFailed.error ?? undefined : refusal(write.outcome);
  const outcome = heldCreate
    ? <Outcome /* noDetails: a create whose answer never came has no rejection; Check again reads the skills list. */ wrap outcome={create.outcome} onCheck={create.check} detail={create.elsewhere ? tl('use.heldElsewhere', { name }) : t('heldMake', { name })} />
    : heldWrite
      ? <Outcome /* noDetails: a write whose answer never came has no rejection; Check again reads the skills list. */ wrap outcome={write.outcome} onCheck={write.check} detail={t('heldText', { name: made?.relDir ?? name })} />
      : listFailed
        ? <Outcome /* noDetails: nothing was sent; the list could not be read first. */ wrap outcome={{ kind: 'not_sent' }} detail={tl('add.readFirst')} />
        : made && !busy
          ? <Outcome wrap outcome={{ kind: 'failed' }} detail={stale ? t('changed') : t('made', { name: made.relDir })} error={textError} />
          : create.outcome && create.outcome.kind !== 'done'
            ? <Outcome wrap outcome={create.outcome} error={refusal(create.outcome)} detail={create.outcome.kind === 'failed' && create.outcome.code === 'bad_request' ? t('refused') : undefined} />
            : undefined;
  const held = heldCreate ? 'create' as const : heldWrite ? 'write' as const : null;
  const mine = held === 'create' ? !create.elsewhere : held === 'write' ? !write.elsewhere : false;
  useActionLink('new-skill-', true, (what) => {
    if (what === 'stop' && held && mine) setStop(held);
  }, 'confirm');

  return (
    <>
      <Drawer sign="book"
        overlayId="ai-new-skill"
        resizeKey="ai-new-skill"
        isOpen
        onOpenChange={(open) => { if (!open) onClose(); }}
        title={t('title')}
        why={computer ? t('subtitle', { computer }) : t('subtitleHere')}
        size="md" height="fit"
        busy={busy}
        dirty={typed && !held}
        // Beside a chat its address says the computer and the realm: another one takes the chat and this form with it, so it asks.
        {...(typed && !held && !busy ? { guardParams: ['computer', 'realm', 'win'] } : {})}
        {...(made ? { discardText: t('leave', { name: made.relDir }), discardLabel: t('leaveGo') } : {})}
        reason={!held && missing ? missing : undefined}
        reasonAtField={nameError !== ''}
        primary={held ? undefined : <Button variant="primary" isDisabled={missing !== ''} disabledReason={missing || undefined} busy={busy} onPress={() => void save()}>{t(made ? 'saveText' : 'save')}</Button>}
        secondary={held && mine ? <Button onPress={() => setStop(held)}>{t('stop')}</Button> : undefined}
        outcome={outcome}
      >
        <Lead>
          <TextField label={tc('skill.what')} value={draft.text} onChange={set('text')} placeholder={t('textExample')} multiline rows={6} isDisabled={locked}
            // eslint-disable-next-line jsx-a11y/no-autofocus -- the window asks one thing
            autoFocus />
        </Lead>
        <Stack gap={4}>
          <TextField label={t('name')} prefix="/" value={typedDraft.name} maxLength={2048} onChange={(v) => set('name')(isSkillLink(v) ? v : v.slice(0, 64))} {...(linked && !locked ? { onEnter: () => onLink(name) } : {})} placeholder={suggested || t('nameExample')} errorMessage={nameError || undefined} isDisabled={locked || made !== null} />
          {linked && <Row><Button icon="link" isDisabled={locked} onPress={() => onLink(name)}>{ts('get')}</Button></Row>}
          {owner && !heldCreate && <RowNote><TextButton literal onPress={() => onOpen(owner.id)}>{t('openTaken', { name: owner.name })}</TextButton></RowNote>}
          <TextField label={t('about')} value={typedDraft.about} maxLength={1024} onChange={set('about')} placeholder={firstLine || t('aboutExample')} isDisabled={locked} />
        </Stack>
        {onWay && !made && (
          <SettingGroup title={t('ways')}>
            <SettingRow label={ts('way')} actions={<Button size="sm" isDisabled={locked} aria-label={ts('way')} onPress={() => onLink('')}>{t('open')}</Button>} />
            <SettingRow label={ta('way.hub')} actions={<Button size="sm" isDisabled={locked} aria-label={ta('way.hub')} onPress={() => onWay('hub')}>{t('open')}</Button>} />
            <SettingRow label={ta('way.import')} actions={<Button size="sm" isDisabled={locked} aria-label={ta('way.import')} onPress={() => onWay('import')}>{t('open')}</Button>} />
          </SettingGroup>
        )}
      </Drawer>
      <ConfirmDialog sign="book"
        overlayId="ai-new-skill-stop"
        isOpen={stop !== null && stop === held}
        onOpenChange={(open) => { if (!open) setStop(null); }}
        title={t('stopTitle')}
        body={t('stopBody')}
        confirmLabel={t('stop')}
        onConfirm={() => { const what = stop; setStop(null); void (what === 'create' ? create.dismiss() : write.dismiss()); }}
      />
    </>
  );
}
