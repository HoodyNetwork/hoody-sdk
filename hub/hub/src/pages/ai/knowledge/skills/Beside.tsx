// A skill beside a message: what the "/" list of a chat opens without leaving it (parts/slashSkills.tsx). "New skill" is the page's
// own form (NewSkill.tsx) with the page's own ways to a finished one (FromLink.tsx, Hub.tsx, Import.tsx), a pasted link leads straight to the first; a skill that is not trusted, changed or
// cannot be read opens as the page shows it (Detail.tsx), so it is looked at, trusted and turned on right here. One panel at a
// time. It ends with the skill's name, for the message, or with none: one step back, to the list.
import { Button, Drawer, Facts, Stack, StateBody, useStrings, type SectionState } from '@kit';
import { useRef, useState } from 'react';
import { type SkillsIn, useSkills, useSkillsIn } from './data';
import { SkillBody } from './Detail';
import { FromLink } from './FromLink';
import { SkillHub } from './Hub';
import { SkillImport } from './Import';
import { canSwitch, type SkillRow } from './logic';
import { blankSkill, skillNameFrom } from './make';
import { NewSkill, type NewSkillKept } from './NewSkill';
import strings from './new.strings.en.json';
import listStrings from './strings.en.json';

/** What was asked for: a new skill (with the words typed after "/"), the one a pasted link leads to, or a look at one by its name. */
export type SkillAsk = { k: 'new'; name: string } | { k: 'link'; text: string } | { k: 'look'; name: string };
type Step = { k: 'new' } | { k: 'link'; text: string } | { k: 'hub' } | { k: 'import' } | { k: 'look'; id?: string; name?: string };

/** `onDone` ends it: with the skill's name for the message, `fresh` for one just added from elsewhere and not trusted yet. */
export default function SkillBeside({ at, computer, ask, onDone }: { at: SkillsIn; computer: string; ask: SkillAsk; onDone: (name?: string, fresh?: boolean) => void }) {
  const [step, setStep] = useState<Step>(ask);
  const kept = useRef<NewSkillKept>({ draft: blankSkill(ask.k === 'new' ? skillNameFrom(ask.name) : ''), made: null });
  const look = (id: string) => setStep({ k: 'look', id });
  const toNew = (open: boolean) => { if (!open) setStep({ k: 'new' }); };
  if (step.k === 'new') {
    return (
      <NewSkill at={at} computer={computer} start={kept.current} onKeep={(k) => { kept.current = k; }} onClose={() => onDone()} onMade={(m) => onDone(m.name)} onOpen={look} onWay={(way) => setStep({ k: way })} onLink={(text) => setStep({ k: 'link', text })} />
    );
  }
  if (step.k === 'link') {
    // One step back: to the form it was opened from, else to the message.
    return <FromLink at={at} start={step.text} onClose={() => (ask.k === 'link' ? onDone() : setStep({ k: 'new' }))} onAdded={(m) => onDone(m.name, true)} onOpen={look} />;
  }
  if (step.k === 'hub') return <SkillHub at={at} isOpen onOpenChange={toNew} onOpen={look} />;
  if (step.k === 'import') return <SkillImport at={at} isOpen onOpenChange={toNew} onOpen={look} />;
  return <SkillLook at={at} id={step.id} name={step.name} onDone={onDone} />;
}

/** The copy of a name to look at: the one in use, else one that cannot be read, else any. */
const copyOf = (rows: readonly SkillRow[], name: string | undefined): SkillRow | undefined =>
  rows.find((r) => r.name === name && canSwitch(r)) ?? rows.find((r) => r.name === name && r.state === 'broken') ?? rows.find((r) => r.name === name);

function SkillLook({ at, id, name, onDone }: { at: SkillsIn; id: string | undefined; name: string | undefined; onDone: (name?: string) => void }) {
  const t = useStrings(strings);
  const tl = useStrings(listStrings);
  // As the chat's folder sees them; the page's own list too, for a skill just installed that the folder's read does not show yet.
  const inChat = useSkillsIn(at);
  const all = useSkills(at);
  const rows = inChat.data?.items ?? [];
  const more = all.data?.items ?? [];
  const row = id !== undefined ? rows.find((r) => r.id === id) ?? more.find((r) => r.id === id) : copyOf(rows, name) ?? copyOf(more, name);
  const pending = inChat.isPending || all.isPending;
  const error = inChat.error ?? all.error;
  const gone = !row && !pending && !error;
  const state: SectionState = row || gone ? { kind: 'ready' }
    : pending ? { kind: 'loading', rows: 6 }
      : { kind: 'failed', error, onRetry: () => { void inChat.refetch(); void all.refetch(); }, busy: inChat.isFetching || all.isFetching };
  // Never blocked by trust: the agent decides what it runs. The line says what an agent sees until then.
  const why = !row ? '' : row.state === 'broken' ? t('look.broken') : row.state !== 'on' ? t('look.off') : '';
  const says = why || (row && (row.trust === 'untrusted' || row.trust === 'changed') ? tl('use.untrustedOn') : '');
  return (
    <Drawer sign="book"
      overlayId="ai-skill-look"
      resizeKey="ai-skill-look"
      isOpen
      onOpenChange={(open) => { if (!open) onDone(); }}
      title={row?.name ?? name ?? tl('title')}
      size="md"
      why={gone ? tl('detail.notFound') : undefined}
      reason={says || undefined}
      primary={row ? <Button variant="primary" isDisabled={why !== ''} disabledReason={why || undefined} onPress={() => onDone(row.name)}>{t('look.put')}</Button> : undefined}
    >
      <StateBody state={state}>
        {row && (
          <Stack gap={4}>
            {row.description !== '' && <Facts items={[{ label: t('about'), value: row.description, wide: true }]} layout="spec" columns={1} featured={0} />}
            <SkillBody row={row} rows={rows.length ? rows : more} at={at} computer={undefined} />
          </Stack>
        )}
      </StateBody>
    </Drawer>
  );
}
