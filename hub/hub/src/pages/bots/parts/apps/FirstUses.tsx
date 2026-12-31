// A Bot that has no chat app yet, under the apps to set up: who may write to it and what that costs, then an example chat and what one
// can do there, three parts with a picture and a few words each. Only what holds with the settings an app starts with: it answers its
// owner alone until the owner lets others in, a group needs the owner's yes, and its news goes to the owner's chat. A new Bot has
// "Allow everything" on and pushes without asking, so the example names the owner's rule: what a rule asks is asked then too. A message from a chat app takes the same way into the Bot as one written here, so it costs the same. Chat
// apps carry text only, so nothing here shows a file.
// The card in the example is the real one: its words (`try.asks` to `try.deny`) are the agent's own, letter for letter, in the
// languages it has, and English in the others (its messages/<language>.json: card_approval, card_wants_command, card_approve, card_deny).
import { artBotHello, artPeople, artTodo, Drawing, useStrings } from '@kit';
import { CardFacts, PictureParts } from '@kit/calm/ThingCards';
import { AppSketch } from '@kit/steps/AppSketch';
import { AppMark } from './AppMark';
import strings from './apps.strings.en.json';

const USES = [
  { id: 'phone', art: artBotHello },
  { id: 'group', art: artPeople },
  { id: 'done', art: artTodo },
] as const;
const FACTS = ['who', 'cost'] as const;
/** What it wants to run in the example: a command, never translated. Its space does not break, so the marked words stay on one line. */
const COMMAND = 'git\u00a0push';

export function FirstUses({ name }: { /** The Bot's. */ name: string }) {
  const t = useStrings(strings);
  const chat = (
    <AppSketch
      id="first.example"
      app="telegram"
      name="Telegram"
      mark={<AppMark kind="telegram" size={16} />}
      caption={t('try.title')}
      sketch={{
        kind: 'chat',
        with: name,
        lines: [
          { by: 'me', text: t('try.you') },
          { by: 'them', head: t('try.asks'), text: `${t('try.wants')} ${COMMAND}`, mark: COMMAND },
          { by: 'keys', keys: [t('try.once'), t('try.deny')], on: t('try.once') },
        ],
      }}
    />
  );
  return (
    <>
      <CardFacts facts={FACTS.map((id) => ({ id, name: t(`facts.${id}`), say: t(`facts.${id}.say`) }))} />
      <PictureParts title={t('uses.title')} example={chat} items={USES.map(({ id, art }) => ({ id, picture: <Drawing art={art} />, name: t(`uses.${id}`), line: t(`uses.${id}.say`) }))} />
    </>
  );
}
