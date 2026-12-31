// The words of MessageFrom, for the web and the terminal: the door's name, and the whole sentence.
import { useStrings, type Translate } from '@kit';
import { chatPlace, isChatDoor, type CameFrom } from '../cameFrom';
import strings from '../strings.en.json';
import { useKnownChannels } from './MessageCards';

type T = Translate<typeof strings>;

export function doorWord(t: T, f: CameFrom): string {
  if (f.door === 'other') return f.word || t('sender.other');
  return f.door === 'openai' || f.door === 'anthropic' || f.door === 'mcp' ? t('from.key') : t(`sender.via.${f.door}`);
}

export const useChatPlace = (f: CameFrom): ReturnType<typeof chatPlace> => chatPlace(f, useKnownChannels(isChatDoor(f.door)));

export function useFromWords(f: CameFrom, answer: boolean): string {
  const t = useStrings(strings);
  const place = useChatPlace(f);
  const app = doorWord(t, f), who = f.who || t('from.someone');
  if (isChatDoor(f.door)) {
    if (place?.kind === 'group' && place.name) return answer ? t('from.answer.group', { app, chat: place.name }) : t('from.group', { who, app, chat: place.name });
    if (place?.kind === 'dm') return answer ? t('from.answer.private', { app }) : t('from.private', { who, app });
    return answer ? t('from.answer.app', { app }) : t('from.app', { who, app });
  }
  if (answer) return t('from.answer.app', { app });
  if (f.door === 'twilio') return t('from.call');
  if (f.door === 'voice') return f.key ? t('from.voiceKey', { name: f.who }) : t('from.voice');
  if (f.door === 'tui') return f.own ? t('from.terminalYou') : t('from.app', { who, app });
  if (f.door === 'other') return t('from.other', { door: app });
  return f.key ? t('from.keyNamed', { name: f.who }) : t('from.program');
}
