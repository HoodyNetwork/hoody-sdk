// AI & Bots for an account with no server: a piece of a Bot's chat as the chat draws it, and the way to a server (noserver
// ServerPitch). `chat`: the page New, where the person may want a Bot or one agent: there the list of a Bot and its agents. Both tell
// the same night: a game from one sentence, online, played, repaired and watched (NightWork.tsx).
import { useStrings } from '@kit';
import { CHAT_GROUND } from '@kit/chat/chatGround';
import { Figure } from '@kit/chat/Figure';
import { Rows, ThingRow } from '@kit/look';
import type { ReactNode } from 'react';
import { ServerPitch } from '../../noserver/links';
import picture from './bot-at-work.webp';
import s from './BotPitch.module.css';
import { GameWindow, NightDesk } from './NightWork';
import strings from './pitch.strings.en.json';

/** A report of the sample Bot and the person's answer. */
function Words({ big = false }: { big?: boolean }) {
  const t = useStrings(strings);
  return (
    <>
      <div className={s.who}><Figure name={t('bot')} big={big} /><span><strong>{t('bot')}</strong> · {t('talk.job')}</span></div>
      <div data-reply=""><div data-prose="" dir="auto">{t('talk.report')}</div></div>
      <div className={s.mine} data-mine=""><span dir="auto">{t('talk.answer')}</span></div>
    </>
  );
}

function Talk() {
  return (
    <>
      <GameWindow band />
      <div className={s.scene} data-tall="">
        <div className={`${CHAT_GROUND} ${s.talk}`}><Words /></div>
        <img className={s.picture} src={picture} alt="" width={560} height={380} />
      </div>
    </>
  );
}

function Agents() {
  const t = useStrings(strings);
  return (
    <div className={s.night} data-tall=""><Rows label={t('list')}>
      <ThingRow bot={t('bot')} name={t('bot')} line={t('bot.line')} state={{ tone: 'on', label: t('bot.state') }} />
      <ThingRow sign="web" name={t('one')} line={t('one.line')} state={{ tone: 'on', label: t('one.state') }} />
      <ThingRow sign="window" name={t('two')} line={t('two.line')} state={{ tone: 'off', label: t('two.state') }} />
      <ThingRow sign="terminal" name={t('three')} line={t('three.line')} state={{ tone: 'wait', label: t('three.state') }} />
      <ThingRow sign="code" name={t('four')} line={t('four.line')} state={{ tone: 'on', label: t('four.state') }} />
      <ThingRow sign="pulse" name={t('five')} line={t('five.line')} state={{ tone: 'on', label: t('five.state') }} />
    </Rows></div>
  );
}

/** On a wide page: the chat, and beside it the computer the work was done on. */
function TalkWide() {
  return (
    <div className={s.split}>
      <div className={`${CHAT_GROUND} ${s.talk} ${s.pane}`}>
        <Words big />
        <img className={s.picture} src={picture} alt="" width={560} height={380} />
      </div>
      <NightDesk />
    </div>
  );
}

/** On a wide page: the Bot with its agents, the computer with what they made, and the message in the morning. */
function AgentsWide() {
  return (
    <div className={s.split} data-grows="">
      <div className={`${s.pane} ${s.agents}`}><Agents /></div>
      <NightDesk phone />
    </div>
  );
}

/** `more`: the ready-made Bots of the Bots page. A person can look through them all without a server. */
export function BotPitch({ chat = false, more, claimable, before }: { chat?: boolean; more?: ReactNode; claimable?: boolean; before: ReactNode }) {
  const t = useStrings(strings);
  return (
    <ServerPitch
      title={t(chat ? 'new.title' : 'title')}
      why={t(chat ? 'new.why' : 'why')}
      fact="computers"
      more={more}
      now={more ? ['mail', 'domain', 'board', 'vault'] : ['ready', 'mail', 'domain', 'board']}
      {...(claimable !== undefined && { claimable })}
      before={before}
      example={chat ? <><GameWindow band /><Agents /></> : <Talk />}
      wide={chat ? <AgentsWide /> : <TalkWide />}
    />
  );
}
