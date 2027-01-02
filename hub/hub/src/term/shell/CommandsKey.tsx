// `:` opens the commands of the message box on the screen while `/` is a search field's: one key never promises two things. The
// box itself (kit/agent/Composer.term.tsx) names the key on its button and says so here (prim/searchPresence).
// Mounted beside the router (app/App.tsx), so a page drawn without the shell has the key too.
import { useStrings } from '@kit/strings';
import agentStrings from '@kit/agent/Conversation.strings.en.json';
import { usePageShortcuts } from '../../shell/pageShortcuts';
import { openCommands, useCommandsKeyNamed } from '../prim/searchPresence';

export function CommandsKey(): null {
  const t = useStrings(agentStrings);
  usePageShortcuts([{ key: ':', label: t('agent.slash'), enabled: useCommandsKeyNamed(), run: () => { openCommands(); } }]);
  return null;
}
