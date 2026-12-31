// One night of a sample Bot, for the examples of BotPitch: the game it built, open in a browser at its own address, the agent that built
// it, and the message on the phone in the morning. Looked at only: ServerPitch marks it as an example and takes press and focus away.
import { useStrings } from '@kit';
import { CHAT_GROUND } from '@kit/chat/chatGround';
import { Figure } from '@kit/chat/Figure';
import { Desk, DeskWindow, screens } from '../../noserver/links';
import s from './NightWork.module.css';
import strings from './pitch.strings.en.json';
import game from './sample-game.webp';

/** Names of the example that no language changes: the game's address and the app the message comes in. */
const ADDRESS = 'space-duel.hoody.link';
const APP = 'Telegram';

/** `band`: a low cut of the picture, above the list. */
export function GameWindow({ band = false }: { band?: boolean }) {
  return (
    <div className={s.game} data-band={band ? '' : undefined} aria-hidden="true">
      <div className={s.bar}><i /><i /><i /><bdi>{ADDRESS}</bdi></div>
      <img src={game} alt="" width={1120} height={630} />
    </div>
  );
}

function Phone() {
  const t = useStrings(strings);
  return (
    <div className={s.phone}>
      <div className={s.who}><Figure name={t('bot')} /><span><b>{t('bot')}</b><small>{APP}</small></span></div>
      <div className={`${CHAT_GROUND} ${s.talk}`}>
        <div data-reply=""><div data-prose="" dir="auto">{t('phone.text')}</div></div>
        <span className={s.answer}>{t('phone.yes')}</span>
        <span className={s.answer}>{t('phone.show')}</span>
        <div className={s.mine} data-mine=""><span dir="auto">{t('phone.yes')}</span></div>
      </div>
    </div>
  );
}

/** The computer with the game and the agent on it. `phone`: with the message beside it. */
export function NightDesk({ phone = false }: { phone?: boolean }) {
  return (
    <Desk sky>
      <div className={s.night} data-phone={phone ? '' : undefined}>
        <GameWindow />
        <div className={s.agent}><DeskWindow screen={screens.GAME_BUILT} /></div>
        {phone && <Phone />}
      </div>
    </Desk>
  );
}
