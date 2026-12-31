// What a step looks like in Telegram, Discord or Slack: the kit's drawing with the app's mark and the person's own names.
import { useStrings, type StringKey } from '@kit';
import { AppSketch } from '../../../../kit/steps/AppSketch';
import type { ChannelKind } from '../../data';
import { AppMark } from './AppMark';
import { appOf, glimpse, type GlimpseId, type Names } from './glimpses';
import strings from './guide.strings.en.json';

const NAME: Record<ChannelKind, string> = { telegram: 'Telegram', discord: 'Discord', slack: 'Slack' };

export function GlimpseView({ id, names }: { id: GlimpseId; names: Names }) {
  const t = useStrings(strings);
  const app = appOf(id);
  const g = glimpse(id, names, (k) => t(k as StringKey<typeof strings>));
  return <AppSketch id={id} app={app} name={NAME[app]} mark={<AppMark kind={app} size={16} />} sketch={g} />;
}
