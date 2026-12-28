// AI → Knowledge → Skills, the ways a skill gets here: one button "Add a skill" with a menu, and the same ways as buttons in
// the empty list. Four open a drawer of this page (NewSkill.tsx, FromLink.tsx, Hub.tsx, Import.tsx). The last starts a new chat with the ready agent that
// writes skills; it is offered only where this computer's agent list, read as New chat reads it, has that agent. While the
// list is being read, or could not be read, the way is left out: a chat cannot be promised with an agent nobody has seen.
import { ActionMenu, Button, LinkButton, useGo, useStrings, type IconName } from '@kit';
import strings from './add.strings.en.json';
import type { SkillsAt } from './data';
import { useAgents } from '../../agents/data';
import { links } from '../../links';

/** Hoody's ready agent for writing skills. */
const WRITER = 'skills-editor';

/** The drawers a way opens. */
export type AddPanel = 'own' | 'link' | 'hub' | 'import';

/** Whether this computer has the agent that writes skills, in this realm (false until its list says so). */
export function useWriter(at: SkillsAt): boolean {
  return useAgents(true, at.realm).rows?.some((a) => a.name === WRITER) ?? false;
}

/** The page's one main button: each way with its icon and one line on what it does. */
export function AddSkill({ writer, onPanel }: { writer: boolean; onPanel: (p: AddPanel) => void }) {
  const t = useStrings(strings);
  const go = useGo();
  const way = (id: AddPanel | 'write', icon: IconName, onAction: () => void) => ({ id, icon, label: t(`way.${id}`), description: t(`way.${id}.line`), onAction });
  return (
    <ActionMenu
      label={t('add')}
      title={t('add')}
      trigger={<Button variant="primary" icon="plus">{t('add')}</Button>}
      items={[
        way('own', 'plus', () => onPanel('own')),
        way('link', 'link', () => onPanel('link')),
        way('hub', 'market', () => onPanel('hub')),
        way('import', 'download', () => onPanel('import')),
        ...(writer ? [way('write', 'pen', () => go(links.newChatWith(WRITER)))] : []),
      ]}
    />
  );
}

/** The empty list's quieter ways, beside its main button: bringing over, and having one written where that can be offered. */
export function OtherWays({ writer, onPanel }: { writer: boolean; onPanel: (p: AddPanel) => void }) {
  const t = useStrings(strings);
  return (
    <>
      <Button variant="secondary" icon="plus" onPress={() => onPanel('own')}>{t('way.own')}</Button>
      <Button variant="secondary" icon="link" onPress={() => onPanel('link')}>{t('way.link')}</Button>
      <Button variant="secondary" icon="download" onPress={() => onPanel('import')}>{t('way.import')}</Button>
      {writer ? <LinkButton variant="secondary" icon="pen" href={links.newChatWith(WRITER)}>{t('way.write')}</LinkButton> : null}
    </>
  );
}
