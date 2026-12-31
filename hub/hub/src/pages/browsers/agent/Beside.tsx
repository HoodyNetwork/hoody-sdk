// At the side of the opened browser: the chat of the agent that works in it, or the place to give it a task. The chat is the shared one,
// with everything it has on its own page; its steps in the browser read as a person would say them (ai/parts/browserSteps.ts).
import { Button, Skeleton, useGo, usePageLink, useStrings } from '@kit';
import { EmptyChat } from '@kit/chat';
import { Surface } from '@kit/look';
import { computerSel } from '@core';
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { links as computerLinks } from '../../computers/links';
import { doingOf, type Item } from '../logic';
import { AskAgent } from './AskAgent';
import { GoOn } from './Control';
import { useChatRealm } from './realm';
import { useTaskWords } from './taskWords';
import { useWorkers } from './workers';
import strings from './strings.en.json';
import s from './agent.module.css';

const PanelChat = lazy(() => import('../../ai/parts/PanelChat').then((m) => ({ default: m.PanelChat })));
const EXAMPLES = ['ex.1', 'ex.2'] as const;

export function Beside({ at, children }: { at: Item | undefined; children: ReactNode }) {
  const t = useStrings(strings);
  // Nothing to give a task to: no such browser, or its computer is off.
  if (!at?.available) return children;
  return (
    <div className={s.pair}>
      {children}
      <Surface className={s.side} label={t('side')}><div className={s.fill}><Side at={at} /></div></Surface>
    </div>
  );
}

function Side({ at }: { at: Item }) {
  const go = useGo();
  const worker = useWorkers().of(at);
  const [fresh, setFresh] = useState(false);
  if (!worker || fresh) return <Ask at={at} back={worker ? () => setFresh(false) : undefined} />;
  const again = () => setFresh(true);
  return (
    <Suspense fallback={<div className={s.ask}><Skeleton variant="text" rows={5} /></div>}>
      <GoOn at={at} worker={worker} />
      <PanelChat chat={{ sid: worker.sid, computer: worker.computer, realm: worker.realm, id: worker.id }}
        onList={again} onNew={again} onOpen={() => undefined} onFull={go} onClose={again} />
    </Suspense>
  );
}

function Ask({ at, back }: { at: Item; back: (() => void) | undefined }) {
  const t = useStrings(strings);
  const { words, setWords, onSending } = useTaskWords(at.id);
  const { computer } = at;
  const go = useGo();
  const computers = usePageLink('computers');
  const realm = useChatRealm(computer.id);
  // The same word as the browser's own head: at work there is never an idle browser here, and no example invites a second agent.
  const busy = doingOf(at) === 'works';
  const toAgent = back && <Button size="sm" variant="ghost" onPress={back}>{t('back')}</Button>;
  return (
    <div className={s.ask}>
      <AskAgent draft={at.id} rows={[at]} at={{ id: computer.id, name: computer.name, project: computer.project_id, server: computer.server_name }} realm={realm} words={words} setWords={setWords} onSending={onSending}
        {...(back ? { onStarted: back } : {})} {...(busy ? {} : { examples: EXAMPLES.map((id) => t(id)) })}
        off={(why) => (
          <div className={s.off}>
            <EmptyChat title={t('offTitle')} text={why} />
            {toAgent || (computers?.kind === 'hub' && <Button size="sm" onPress={() => go(computerLinks.item(computerSel(computer)))}>{t('openComputer', { computer: computer.name })}</Button>)}
          </div>
        )}>
        <EmptyChat title={t(busy ? 'busyTitle' : 'askTitle')} text={t(busy ? 'someone' : 'askWhy', { computer: computer.name })} />
        {toAgent}
      </AskAgent>
    </div>
  );
}
