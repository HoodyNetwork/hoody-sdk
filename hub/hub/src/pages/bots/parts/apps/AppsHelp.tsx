// The (?) beside "Speak to this Bot via chat apps": what it means, what holds in all three apps, and each app's guide.
import { useStrings } from '@kit';
import { HelpPop } from '../../../../kit/calm/HelpPop';
import botStrings from '../../strings.en.json';

const GUIDE = 'https://docs.hoody.com/bots';

export function AppsHelp() {
  const b = useStrings(botStrings);
  return (
    <HelpPop
      label={b('apps.help.label')}
      title={b('apps.help.title')}
      facts={[b('apps.help.text'), b('apps.help.news'), b('apps.help.who'), b('apps.help.on')]}
      more={{ label: b('apps.help.how'), links: (['telegram', 'slack', 'discord'] as const).map((k) => ({ href: `${GUIDE}/${k}/`, name: b(`chan.kind.${k}`) })) }}
    >
      {b('apps.desc')}
    </HelpPop>
  );
}
