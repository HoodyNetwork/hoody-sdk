// What the page area shows while the latest chat is being found (lastChat.ts): it says so, and nothing empty shows first.
import { Skeleton } from '@kit/states/States';
import { useStrings } from '@kit/strings';
import strings from './areas.strings.en.json';
import s from './ChatWait.module.css';

export function ChatWait() {
  const t = useStrings(strings);
  return (
    <div className={s.wait} data-hub-chat-wait="">
      <p role="status">{t('chat.opening')}</p>
      <div aria-hidden="true"><Skeleton variant="detail" rows={6} /></div>
    </div>
  );
}
