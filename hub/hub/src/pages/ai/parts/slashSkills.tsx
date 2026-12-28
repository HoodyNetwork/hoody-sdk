// What a chat's "/" list opens beside the message for the person's skills: "New skill", and a look at one that is not trusted or
// cannot be read (knowledge/skills/Beside.tsx, loaded when first asked for). The panel is bound to the place it was opened at, the
// chat with its computer and realm: shown another chat, it is gone, and its end never writes into another chat's message.
import { lazyPanel, showToast, useGo, useStrings, type ComposerProps } from '@kit';
import { useMemo, useState } from 'react';
import type { SkillAsk } from '../knowledge/skills/Beside';
import type { SkillsIn } from '../knowledge/skills/data';
import strings from './Conversation.strings.en.json';
import type { SkillDoors } from './slashCommands';

type End = NonNullable<NonNullable<ComposerProps['slash']>['end']>[number];
type SlashBack = Parameters<End['onPick']>[1];
interface Open { place: string; at: SkillsIn; ask: SkillAsk; back: SlashBack }
/** What is open beside the message, and what ends it. */
export interface SkillShown { at: SkillsIn; computer: string; ask: SkillAsk; onDone: (name?: string, fresh?: boolean) => void }

/** How long the line about a skill just added stays: there is something to decide. */
const ADDED_MS = 15000;
const SkillBeside = lazyPanel(() => import('../knowledge/skills/Beside'), 'default');

/** `place` names the chat; `at` where its skills are read (null: nowhere, nothing opens). `manage`: the address of all skills, with
 *  the way back ('' for none). `doors` goes to useSlashCommands, `shown` to the SkillPanel beside the composer. */
export function useSkillBeside(place: string, at: SkillsIn | null, computer: string, manage: string): { doors: SkillDoors; shown: SkillShown | null } {
  const go = useGo();
  const t = useStrings(strings);
  const [open, setOpen] = useState<Open | null>(null);
  const target = at?.target, realm = at?.realm ?? '', cwd = at?.cwd ?? null;
  const doors = useMemo<SkillDoors>(() => {
    const show = (ask: SkillAsk, back: SlashBack) => {
      if (target) setOpen({ place, at: { target, realm, cwd }, ask, back });
    };
    return {
      make: (name, back) => show({ k: 'new', name }, back),
      look: (name, back) => show({ k: 'look', name }, back),
      link: (text, back) => show({ k: 'link', text }, back),
      ...(manage ? { manage: () => go(manage) } : {}),
    };
  }, [place, target, realm, cwd, manage, go]);
  const shown = open && open.place === place ? open : null;
  const end = (o: Open) => (name?: string, fresh?: boolean) => {
    setOpen(null);
    o.back(name);
    if (name === undefined || fresh !== true) return;
    // It stands in the message, but agents see only its name: the way to trust it, while it is news. The look over it writes nothing
    // into the message, where the name already is.
    showToast({
      id: 'ai-skill-added',
      title: t('slash.added', { name }),
      body: t('slash.addedBody'),
      action: { label: t('slash.addedReview'), onAction: () => setOpen({ ...o, ask: { k: 'look', name }, back: () => o.back() }) },
    }, ADDED_MS);
  };
  return { doors, shown: shown && { at: shown.at, computer, ask: shown.ask, onDone: end(shown) } };
}

/** The panel over the message, while something is open. */
export function SkillPanel({ shown }: { shown: SkillShown | null }) {
  if (!shown) return null;
  return <SkillBeside at={shown.at} computer={shown.computer} ask={shown.ask} onDone={shown.onDone} />;
}
